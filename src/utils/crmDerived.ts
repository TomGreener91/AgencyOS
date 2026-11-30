import { CONFIG_LISTS } from '@/config/configLists';
import type { ActionItem, Engagement, Stakeholder } from '@/types';
import type { ConfigItem } from '@/types/config';
import { readAttr } from '@/utils/configItems';
import { ancestorsOf, type OrgIndex } from '@/utils/orgTree';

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
