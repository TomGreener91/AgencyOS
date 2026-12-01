import { CONFIG_LISTS } from '@/config/configLists';
import type {
  ActionItem,
  Client,
  Engagement,
  LevelHistoryEntry,
  Project,
  Stakeholder,
} from '@/types';
import type { ConfigItem, CustomFieldValues } from '@/types/config';
import { readAttr } from '@/utils/configItems';
import { ancestorsOf, type OrgIndex } from '@/utils/orgTree';
import { syncAtMillis } from '@/utils/referenceSync';

/** The CRM collections whose documents carry values derived by Cloud Functions. */
export type CrmCollection = 'engagements' | 'actions' | 'stakeholders' | 'clients' | 'projects';

/** The collections that touchpoints and actions point at, whose derived fields trigger maintains. */
export const REFERENCE_COLLECTIONS = ['clients', 'stakeholders', 'projects'] as const;

export type ReferenceCollection = (typeof REFERENCE_COLLECTIONS)[number];

/** Fields only triggers may write, so a change touching just these is never a user edit. */
export const TRIGGER_OWNED_FIELDS: Record<CrmCollection, readonly string[]> = {
  engagements: ['scopeIds', 'unitIds', 'hasOpenActions'],
  actions: ['scopeIds', 'unitIds', 'touchpointSubject'],
  stakeholders: ['lastTouchpointAt', 'nextStepDueAt', 'firstTouchpointAt', 'firstMeetingAt'],
  clients: ['lastTouchpointAt'],
  projects: ['influenced', 'approvedRevenue'],
};

/** The timestamp field triggers stamp on every derived write. */
export const SYNC_FIELD = 'syncAt';

type Equatable = { isEqual: (other: unknown) => boolean };

const hasIsEqual = (value: unknown): value is Equatable =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { isEqual?: unknown }).isEqual === 'function';

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/** Deep-compares Firestore-shaped values so the loop guard can tell a real change from a rewrite. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (hasIsEqual(a) && hasIsEqual(b)) return a.isEqual(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => sameValue(item, b[index]))
    );
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key]))
    );
  }
  return false;
}

/** Marks a derived field that must be removed from the stored document, for the writer to map to a delete. */
export const REMOVE: unique symbol = Symbol('crmDerived.remove');

/** Diffs derived values against the stored document so a recompute writes only what actually changed. */
export function changedFields(
  current: Record<string, unknown>,
  next: Record<string, unknown>,
): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined) {
      if (current[key] !== undefined) changes[key] = REMOVE;
    } else if (!sameValue(current[key], value)) {
      changes[key] = value;
    }
  }
  return changes;
}

/** Tells a trigger whether a write only touched derived fields, so it can skip and avoid looping. */
export function isDerivedOnlyChange(
  collection: CrmCollection,
  before?: Record<string, unknown>,
  after?: Record<string, unknown>,
): boolean {
  if (!before || !after) return false;
  const ignored = new Set<string>([...TRIGGER_OWNED_FIELDS[collection], SYNC_FIELD]);
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    if (ignored.has(key)) continue;
    if (!sameValue(before[key], after[key])) return false;
  }
  return true;
}

/** Resolves the organisation units a record belongs to, so scope can be derived without the index. */
export type ScopeContext = {
  personUnit: (stakeholderId: string) => string | undefined;
  ancestorIds: (unitId: string) => string[];
};

const sortedUnique = (ids: Iterable<string>): string[] => [...new Set(ids)].sort();

/** Derives the units a touchpoint or action belongs to and the wider scope that includes their ancestors. */
export function scopeFieldsFor(
  record: { clientId?: string; stakeholderIds?: string[] },
  ctx: ScopeContext,
): { unitIds: string[]; scopeIds: string[] } {
  const units: string[] = [];
  if (record.clientId) units.push(record.clientId);
  for (const stakeholderId of record.stakeholderIds ?? []) {
    const unit = ctx.personUnit(stakeholderId);
    if (unit) units.push(unit);
  }
  const scope = new Set(units);
  for (const unit of units) for (const ancestor of ctx.ancestorIds(unit)) scope.add(ancestor);
  return { unitIds: sortedUnique(units), scopeIds: sortedUnique(scope) };
}

/** Walks a parent map up from a unit, root first and excluding the unit, stopping on a cycle. */
export function ancestorIdsFrom(
  parents: ReadonlyMap<string, string | undefined>,
  unitId: string,
): string[] {
  const result: string[] = [];
  const visited = new Set([unitId]);
  let parent = parents.get(unitId);
  while (parent && parents.has(parent) && !visited.has(parent)) {
    visited.add(parent);
    result.unshift(parent);
    parent = parents.get(parent);
  }
  return result;
}

/** Adapts the org index and a people lookup into a ScopeContext for browser-side derivation. */
export function scopeContextFromIndex(
  index: OrgIndex,
  people: ReadonlyMap<string, Pick<Stakeholder, 'clientId'>>,
): ScopeContext {
  return {
    personUnit: (stakeholderId) => people.get(stakeholderId)?.clientId,
    ancestorIds: (unitId) => ancestorsOf(unitId, index).map((unit) => unit.id),
  };
}

/** The activity dates derived for one person from their touchpoints and actions. */
export type PersonActivity = {
  lastTouchpointAt?: string;
  nextStepDueAt?: string;
  firstTouchpointAt?: string;
  firstMeetingAt?: string;
};

/** Derives a person's first/last touchpoint, first meeting and earliest open action due date. */
export function derivePersonActivity(
  stakeholderId: string,
  touchpoints: ReadonlyArray<Pick<Engagement, 'date' | 'typeId' | 'stakeholderIds'>>,
  actions: ReadonlyArray<Pick<ActionItem, 'dueDate' | 'completedAt' | 'stakeholderIds'>>,
  isMeetingType: (typeId?: string) => boolean,
): PersonActivity {
  let lastTouchpointAt: string | undefined;
  let firstTouchpointAt: string | undefined;
  let firstMeetingAt: string | undefined;
  let nextStepDueAt: string | undefined;
  for (const touchpoint of touchpoints) {
    if (!touchpoint.stakeholderIds?.includes(stakeholderId)) continue;
    const { date } = touchpoint;
    if (!lastTouchpointAt || date > lastTouchpointAt) lastTouchpointAt = date;
    if (!firstTouchpointAt || date < firstTouchpointAt) firstTouchpointAt = date;
    if (isMeetingType(touchpoint.typeId) && (!firstMeetingAt || date < firstMeetingAt)) {
      firstMeetingAt = date;
    }
  }
  for (const action of actions) {
    if (action.completedAt || !action.stakeholderIds?.includes(stakeholderId)) continue;
    if (!nextStepDueAt || action.dueDate < nextStepDueAt) nextStepDueAt = action.dueDate;
  }
  return {
    ...(lastTouchpointAt ? { lastTouchpointAt } : {}),
    ...(nextStepDueAt ? { nextStepDueAt } : {}),
    ...(firstTouchpointAt ? { firstTouchpointAt } : {}),
    ...(firstMeetingAt ? { firstMeetingAt } : {}),
  };
}

/** Collects the touchpoint type ids whose countsAsMeeting attribute reads as true. */
export function meetingTypeIds(types: readonly ConfigItem[]): Set<string> {
  const ids = new Set<string>();
  for (const type of types) {
    if (readAttr<boolean>(type, CONFIG_LISTS.touchpointTypes, 'countsAsMeeting') === true) {
      ids.add(type.id);
    }
  }
  return ids;
}

/** Cuts an ISO date or timestamp down to the day a digest document is keyed by. */
export function dayKeyOf(value: string): string {
  return value.slice(0, 10);
}

/** Gives a record's digest day, or none when its date is missing, so a malformed record never throws. */
export function optionalDayKeyOf(value?: string): string | undefined {
  return typeof value === 'string' && value ? dayKeyOf(value) : undefined;
}

/** Which day-keyed digest document a row is written to and which it must leave. */
export type DigestMove = { upsertDay?: string; removeDay?: string };

/** Works out the digest document to upsert into and the stale one to remove from after a write. */
export function digestMove(beforeDay?: string, afterDay?: string): DigestMove {
  return {
    ...(afterDay ? { upsertDay: afterDay } : {}),
    ...(beforeDay && beforeDay !== afterDay ? { removeDay: beforeDay } : {}),
  };
}

const nonEmptySorted = (...lists: Array<readonly (string | undefined)[]>): string[] =>
  sortedUnique(lists.flat().filter((id): id is string => !!id));

/** Lists the people, units and digest day a touchpoint write affects, so triggers recompute only those. */
export function touchpointEffects(
  before?: Engagement,
  after?: Engagement,
  afterUnitIds: readonly string[] = [],
): { personIds: string[]; unitIds: string[]; subjectChanged: boolean; digest: DigestMove } {
  const beforeUnits = before ? (before.unitIds ?? [before.clientId]) : [];
  return {
    personIds: nonEmptySorted(before?.stakeholderIds ?? [], after?.stakeholderIds ?? []),
    unitIds: nonEmptySorted(beforeUnits, afterUnitIds),
    subjectChanged: !!before && !!after && before.subject !== after.subject,
    digest: digestMove(optionalDayKeyOf(before?.date), optionalDayKeyOf(after?.date)),
  };
}

/** Lists the people, linked touchpoints and digest day an action write affects. */
export function actionEffects(
  before?: ActionItem,
  after?: ActionItem,
): { personIds: string[]; touchpointIds: string[]; digest: DigestMove } {
  return {
    personIds: nonEmptySorted(before?.stakeholderIds ?? [], after?.stakeholderIds ?? []),
    touchpointIds: nonEmptySorted([before?.touchpointId, after?.touchpointId]),
    digest: digestMove(optionalDayKeyOf(before?.dueDate), optionalDayKeyOf(after?.dueDate)),
  };
}

/** The kinds of day-keyed digest document that Insights reads. */
export type DigestKind = 'touchpoints' | 'actions' | 'levelHistory';

/** Names the digest document for a kind and day. */
export function digestDocId(kind: DigestKind, day: string): string {
  return `${kind}_${day}`;
}

const withoutUndefined = <T extends Record<string, unknown>>(row: T): T =>
  Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined)) as T;

/** Slims a touchpoint to the fields Insights needs, leaving out free text and undefined values. */
export function touchpointDigestRow(
  e: Engagement,
): Pick<
  Engagement,
  'id' | 'date' | 'clientId' | 'typeId' | 'stakeholderIds' | 'internalAttendeeIds'
> {
  return withoutUndefined({
    id: e.id,
    date: e.date,
    clientId: e.clientId,
    typeId: e.typeId,
    stakeholderIds: e.stakeholderIds,
    internalAttendeeIds: e.internalAttendeeIds,
  });
}

/** Slims an action to the fields Insights needs, leaving out free text and undefined values. */
export function actionDigestRow(
  a: ActionItem,
): Pick<ActionItem, 'id' | 'dueDate' | 'completedAt' | 'ownerId' | 'clientId' | 'stakeholderIds'> {
  return withoutUndefined({
    id: a.id,
    dueDate: a.dueDate,
    completedAt: a.completedAt,
    ownerId: a.ownerId,
    clientId: a.clientId,
    stakeholderIds: a.stakeholderIds,
  });
}

/** Keeps a level history entry whole for its digest, dropping undefined values Firestore rejects. */
export function levelHistoryDigestRow(h: LevelHistoryEntry): LevelHistoryEntry {
  return withoutUndefined({ ...h });
}

/** Lists which custom fields have an answer and which have several, for filtering without reading values. */
export function fieldAnswerIds(fields?: CustomFieldValues): {
  answeredFieldIds: string[];
  multiValuedFieldIds: string[];
} {
  const entries = Object.entries(fields ?? {}).filter(([, values]) => values.length > 0);
  return {
    answeredFieldIds: sortedUnique(entries.map(([id]) => id)),
    multiValuedFieldIds: sortedUnique(entries.filter(([, v]) => v.length > 1).map(([id]) => id)),
  };
}

/** Detects a person moving to another unit, which changes both units' roll-ups. */
export function movedUnit(
  before?: Pick<Stakeholder, 'clientId'>,
  after?: Pick<Stakeholder, 'clientId'>,
): boolean {
  return !!before && !!after && before.clientId !== after.clientId;
}

/** Detects a unit being re-parented, which changes its ancestors' scope. */
export function movedParent(before?: Client, after?: Client): boolean {
  return !!before && !!after && (before.parentId ?? undefined) !== (after.parentId ?? undefined);
}

/** Detects project edits that change whether it counts as influenced. */
export function influenceInputsChanged(before?: Project, after?: Project): boolean {
  if (!after) return false;
  if (!before) return true;
  if (before.involvedAt !== after.involvedAt) return true;
  const was = new Set(before.stakeholderIds ?? []);
  const now = new Set(after.stakeholderIds ?? []);
  return was.size !== now.size || [...now].some((id) => !was.has(id));
}

/** Detects a touchpoint type gaining or losing its countsAsMeeting flag. */
export function meetingFlagChanged(before?: ConfigItem, after?: ConfigItem): boolean {
  const flag = (item?: ConfigItem) =>
    !!item && readAttr<boolean>(item, CONFIG_LISTS.touchpointTypes, 'countsAsMeeting') === true;
  return flag(before) !== flag(after);
}

/** Tells a trigger whether a reference write is a user edit that left its sync stamp unchanged, missing or malformed. */
export function needsSyncStamp(
  collection: ReferenceCollection,
  before?: Record<string, unknown>,
  after?: Record<string, unknown>,
): boolean {
  if (!after) return false;
  if (isDerivedOnlyChange(collection, before, after)) return false;
  // The stamp itself changes syncAt to a timestamp, so the event it fires never stamps again.
  return (
    syncAtMillis(after[SYNC_FIELD]) === undefined ||
    sameValue(before?.[SYNC_FIELD], after[SYNC_FIELD])
  );
}
