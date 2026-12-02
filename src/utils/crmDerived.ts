import { CONFIG_LISTS } from '@/config/configLists';
import type { ActionItem, Organisation, Touchpoint, Project, Person } from '@/types';
import type { ConfigItem, CustomFieldDefinition, CustomFieldValues } from '@/types/config';
import { readAttr } from '@/utils/configItems';
import { resolveFieldValues } from '@/utils/customFields';
import { ancestorsOf, type OrgIndex } from '@/utils/orgTree';

/** The CRM collections whose documents carry values derived by Cloud Functions. */
export type CrmCollection = 'touchpoints' | 'actions' | 'people' | 'organisations' | 'projects';

/** The collections that touchpoints and actions point at, whose derived fields trigger maintains. */
export const REFERENCE_COLLECTIONS = ['organisations', 'people', 'projects'] as const;

export type ReferenceCollection = (typeof REFERENCE_COLLECTIONS)[number];

/** Fields only triggers may write, so a change touching just these is never a user edit. */
export const TRIGGER_OWNED_FIELDS: Record<CrmCollection, readonly string[]> = {
  touchpoints: ['scopeIds', 'unitIds', 'hasOpenActions', 'fieldValueKeys'],
  actions: ['scopeIds', 'unitIds', 'touchpointSubject'],
  people: ['lastTouchpointAt', 'nextStepDueAt', 'firstTouchpointAt', 'firstMeetingAt'],
  organisations: ['lastTouchpointAt'],
  projects: ['influenced', 'approvedRevenue'],
};

/** The timestamp field triggers stamp on every derived write. */
export const SYNC_FIELD = 'syncAt';

/** Normalises a stored sync stamp (Firestore timestamp or number) to epoch milliseconds, so stamps can be compared. */
export function syncAtMillis(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return undefined;
}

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
  personUnit: (personId: string) => string | undefined;
  ancestorIds: (unitId: string) => string[];
};

const sortedUnique = (ids: Iterable<string>): string[] => [...new Set(ids)].sort();

/** Derives the units a touchpoint or action belongs to and the wider scope that includes their ancestors. */
export function scopeFieldsFor(
  record: { organisationId?: string; personIds?: string[] },
  ctx: ScopeContext,
): { unitIds: string[]; scopeIds: string[] } {
  const units: string[] = [];
  if (record.organisationId) units.push(record.organisationId);
  for (const personId of record.personIds ?? []) {
    const unit = ctx.personUnit(personId);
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
  people: ReadonlyMap<string, Pick<Person, 'organisationId'>>,
): ScopeContext {
  return {
    personUnit: (personId) => people.get(personId)?.organisationId,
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
  personId: string,
  touchpoints: ReadonlyArray<Pick<Touchpoint, 'date' | 'typeId' | 'personIds'>>,
  actions: ReadonlyArray<Pick<ActionItem, 'dueDate' | 'completedAt' | 'personIds'>>,
  isMeetingType: (typeId?: string) => boolean,
): PersonActivity {
  let lastTouchpointAt: string | undefined;
  let firstTouchpointAt: string | undefined;
  let firstMeetingAt: string | undefined;
  let nextStepDueAt: string | undefined;
  for (const touchpoint of touchpoints) {
    if (!touchpoint.personIds?.includes(personId)) continue;
    const { date } = touchpoint;
    if (!lastTouchpointAt || date > lastTouchpointAt) lastTouchpointAt = date;
    if (!firstTouchpointAt || date < firstTouchpointAt) firstTouchpointAt = date;
    if (isMeetingType(touchpoint.typeId) && (!firstMeetingAt || date < firstMeetingAt)) {
      firstMeetingAt = date;
    }
  }
  for (const action of actions) {
    if (action.completedAt || !action.personIds?.includes(personId)) continue;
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

const nonEmptySorted = (...lists: Array<readonly (string | undefined)[]>): string[] =>
  sortedUnique(lists.flat().filter((id): id is string => !!id));

/** Lists the people and units a touchpoint write affects, so triggers recompute only those. */
export function touchpointEffects(
  before?: Touchpoint,
  after?: Touchpoint,
  afterUnitIds: readonly string[] = [],
): { personIds: string[]; unitIds: string[]; subjectChanged: boolean } {
  const beforeUnits = before ? (before.unitIds ?? [before.organisationId]) : [];
  return {
    personIds: nonEmptySorted(before?.personIds ?? [], after?.personIds ?? []),
    unitIds: nonEmptySorted(beforeUnits, afterUnitIds),
    subjectChanged: !!before && !!after && before.subject !== after.subject,
  };
}

/** Lists the people and linked touchpoints an action write affects. */
export function actionEffects(
  before?: ActionItem,
  after?: ActionItem,
): { personIds: string[]; touchpointIds: string[] } {
  return {
    personIds: nonEmptySorted(before?.personIds ?? [], after?.personIds ?? []),
    touchpointIds: nonEmptySorted([before?.touchpointId, after?.touchpointId]),
  };
}

/** Whether an action was completed on or before its due day, stored because a query can't compare two fields. */
export function isCompletedOnTime(action: Pick<ActionItem, 'completedAt' | 'dueDate'>): boolean {
  return Boolean(action.completedAt) && (action.completedAt ?? '').slice(0, 10) <= action.dueDate;
}

/** What a touchpoint's answer keys are worked out from: its people's answers, else its unit's. */
export type FieldValueContext = {
  people: ReadonlyMap<string, Pick<Person, 'fields'>>;
  unitValues: (unitId: string, field: CustomFieldDefinition) => string[];
  fields: readonly CustomFieldDefinition[];
};

/** The fields a touchpoint carries answer keys for: those answered by people or organisations. */
export function isAnswerKeyField(field: Pick<CustomFieldDefinition, 'appliesTo'>): boolean {
  return field.appliesTo.includes('person') || field.appliesTo.includes('organisation');
}

/** Builds the `fieldId:value` token Insights counts a touchpoint's answer by; an empty value means none. */
export const fieldValueKey = (fieldId: string, value = ''): string => `${fieldId}:${value}`;

/**
 * Lists a touchpoint's answer to every people or organisation field as `fieldId:value` tokens, with
 * `fieldId:` when it has none. The answer is its people's, or failing that its unit's, as Insights has it.
 */
export function fieldValueKeysFor(
  e: Pick<Touchpoint, 'organisationId' | 'personIds'>,
  ctx: FieldValueContext,
): string[] {
  const keys: string[] = [];
  for (const field of ctx.fields) {
    if (!isAnswerKeyField(field)) continue;
    const fromPeople = (e.personIds ?? []).flatMap(
      (id) => ctx.people.get(id)?.fields?.[field.id] ?? [],
    );
    const values = fromPeople.length ? fromPeople : ctx.unitValues(e.organisationId, field);
    if (values.length === 0) keys.push(fieldValueKey(field.id));
    else for (const value of values) keys.push(fieldValueKey(field.id, value));
  }
  return sortedUnique(keys);
}

/** Adapts the org index and people lookup into a FieldValueContext for browser-side derivation. */
export function fieldValueKeysFromIndex(
  index: OrgIndex,
  people: ReadonlyMap<string, Pick<Person, 'fields'>>,
  fields: readonly CustomFieldDefinition[],
): FieldValueContext {
  return {
    people,
    unitValues: (unitId, field) => resolveFieldValues(unitId, field, index).values,
    fields,
  };
}

/** A unit's parent and answers, as the server reads them up the chain. */
export type UnitAnswers = { parentId?: string; fields?: CustomFieldValues };

/** Resolves a unit's answer from a parent map, inheriting from the nearest ancestor as resolveFieldValues does. */
export function unitValuesFromChain(
  units: ReadonlyMap<string, UnitAnswers>,
): FieldValueContext['unitValues'] {
  return (unitId, field) => {
    const own = units.get(unitId)?.fields?.[field.id] ?? [];
    if (own.length || !field.inheritInTree) return own;
    const parents = new Map([...units].map(([id, unit]) => [id, unit.parentId]));
    const ancestor = ancestorIdsFrom(parents, unitId)
      .reverse()
      .find((id) => (units.get(id)?.fields?.[field.id] ?? []).length > 0);
    return ancestor ? (units.get(ancestor)?.fields?.[field.id] ?? []) : [];
  };
}

const answeredOnly = (fields?: CustomFieldValues): CustomFieldValues =>
  Object.fromEntries(Object.entries(fields ?? {}).filter(([, values]) => values.length > 0));

/** Detects a person's or unit's custom-field answers changing, which changes their touchpoints' answer keys. */
export function fieldsChanged(
  before?: { fields?: CustomFieldValues },
  after?: { fields?: CustomFieldValues },
): boolean {
  // A new record has no touchpoints yet; a deleted one takes its answers with it.
  return !!before && !sameValue(answeredOnly(before.fields), answeredOnly(after?.fields));
}

/** Detects a field definition change that alters every touchpoint's answer keys. */
export function fieldDefinitionChanged(
  before?: CustomFieldDefinition,
  after?: CustomFieldDefinition,
): boolean {
  const keyed = (def?: CustomFieldDefinition) => !!def && isAnswerKeyField(def);
  if (keyed(before) !== keyed(after)) return true;
  return keyed(after) && !!before?.inheritInTree !== !!after?.inheritInTree;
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
  before?: Pick<Person, 'organisationId'>,
  after?: Pick<Person, 'organisationId'>,
): boolean {
  return !!before && !!after && before.organisationId !== after.organisationId;
}

/** Detects a unit being re-parented, which changes its ancestors' scope. */
export function movedParent(before?: Organisation, after?: Organisation): boolean {
  return !!before && !!after && (before.parentId ?? undefined) !== (after.parentId ?? undefined);
}

/** Detects project edits that change whether it counts as influenced. */
export function influenceInputsChanged(before?: Project, after?: Project): boolean {
  if (!after) return false;
  if (!before) return true;
  if (before.involvedAt !== after.involvedAt) return true;
  const was = new Set(before.personIds ?? []);
  const now = new Set(after.personIds ?? []);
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
