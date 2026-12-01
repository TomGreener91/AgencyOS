import type { DocumentSnapshot } from 'firebase-admin/firestore';
import type { Person } from '@/types';
import type { ConfigItem, CustomFieldDefinition, CustomFieldValues } from '@/types/config';
import {
  ancestorIdsFrom,
  meetingTypeIds,
  unitValuesFromChain,
  type FieldValueContext,
  type ScopeContext,
  type UnitAnswers,
} from '@/utils/crmDerived';
import { db } from './admin';

/** Reads a non-empty string field, treating a missing document or any other value as absent. */
export function stringField(snap: DocumentSnapshot, field: string): string | undefined {
  const value: unknown = snap.get(field);
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

const getDocs = (collection: string, ids: readonly string[]): Promise<DocumentSnapshot[]> =>
  ids.length === 0
    ? Promise.resolve([])
    : db.getAll(...ids.map((id) => db.collection(collection).doc(id)));

const answersOf = (snap: DocumentSnapshot): CustomFieldValues | undefined => {
  const value: unknown = snap.get('fields');
  return typeof value === 'object' && value !== null ? (value as CustomFieldValues) : undefined;
};

type RecordGraph = {
  people: Map<string, { organisationId?: string; fields?: CustomFieldValues }>;
  units: Map<string, UnitAnswers>;
};

// Reads the records' people, then their units and the units' ancestors level by level.
const loadRecordGraph = async (
  records: ReadonlyArray<{ organisationId?: string; personIds?: string[] }>,
): Promise<RecordGraph> => {
  const personIds = [
    ...new Set(records.flatMap((record) => record.personIds ?? []).filter((id) => !!id)),
  ];
  const people: RecordGraph['people'] = new Map();
  for (const person of await getDocs('people', personIds)) {
    if (person.exists) {
      people.set(person.id, {
        organisationId: stringField(person, 'organisationId'),
        fields: answersOf(person),
      });
    }
  }

  const units: RecordGraph['units'] = new Map();
  const requested = new Set<string>();
  let level = [
    ...new Set(
      [
        ...records.map((record) => record.organisationId),
        ...[...people.values()].map((p) => p.organisationId),
      ].filter((id): id is string => !!id),
    ),
  ];
  while (level.length > 0) {
    for (const id of level) requested.add(id);
    const nextLevel = new Set<string>();
    for (const unit of await getDocs('organisations', level)) {
      if (!unit.exists) continue;
      const parentId = stringField(unit, 'parentId');
      units.set(unit.id, { parentId, fields: answersOf(unit) });
      if (parentId && !requested.has(parentId)) nextLevel.add(parentId);
    }
    level = [...nextLevel];
  }
  return { people, units };
};

const scopeContextOf = ({ people, units }: RecordGraph): ScopeContext => {
  // Only units that exist become keys, so ancestorIdsFrom stops at a missing parent.
  const parents = new Map([...units].map(([id, unit]) => [id, unit.parentId]));
  return {
    personUnit: (personId) => people.get(personId)?.organisationId,
    ancestorIds: (unitId) => ancestorIdsFrom(parents, unitId),
  };
};

/** Reads the people and unit ancestry a batch of records needs, so scope is derived without loading the org tree. */
export async function loadScopeContext(
  records: ReadonlyArray<{ organisationId?: string; personIds?: string[] }>,
): Promise<ScopeContext> {
  return scopeContextOf(await loadRecordGraph(records));
}

/** Reads every custom field definition, archived ones included, so answer keys stay stable. */
export async function loadCustomFields(): Promise<CustomFieldDefinition[]> {
  const defs = await db.collection('configurations/master/customFields').get();
  return defs.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as CustomFieldDefinition);
}

/**
 * Reads what a touchpoint's derived fields need in one pass: its people and unit chain for scope,
 * and the same people's and units' answers with the field definitions for its answer keys.
 */
export async function loadTouchpointContext(record: {
  organisationId?: string;
  personIds?: string[];
}): Promise<{ scope: ScopeContext; fields: FieldValueContext }> {
  const [graph, fields] = await Promise.all([loadRecordGraph([record]), loadCustomFields()]);
  const people = new Map<string, Pick<Person, 'fields'>>(
    [...graph.people].map(([id, person]) => [id, { fields: person.fields }]),
  );
  return {
    scope: scopeContextOf(graph),
    fields: { people, unitValues: unitValuesFromChain(graph.units), fields },
  };
}

/** Reads which touchpoint types count as meetings, for deriving a person's first meeting. */
export async function loadMeetingTypeIds(): Promise<Set<string>> {
  const types = await db.collection('configurations/master/touchpointTypes').get();
  return meetingTypeIds(types.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as ConfigItem));
}
