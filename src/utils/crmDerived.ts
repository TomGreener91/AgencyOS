import { CONFIG_LISTS } from '@/config/configLists';
import type { ActionItem, Touchpoint, Person } from '@/types';
import type { ConfigItem, CustomFieldDefinition, CustomFieldValues } from '@/types/config';
import { readAttr } from '@/utils/configItems';
import { resolveFieldValues } from '@/utils/customFields';
import { ancestorsOf, type OrgIndex } from '@/utils/orgTree';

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
