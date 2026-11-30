import type { DocumentSnapshot } from 'firebase-admin/firestore';
import type { ConfigItem } from '@/types/config';
import { ancestorIdsFrom, meetingTypeIds, type ScopeContext } from '@/utils/crmDerived';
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

/** Reads the people and unit ancestry a batch of records needs, so scope is derived without loading the org tree. */
export async function loadScopeContext(
  records: ReadonlyArray<{ clientId?: string; stakeholderIds?: string[] }>,
): Promise<ScopeContext> {
  const personIds = [
    ...new Set(records.flatMap((record) => record.stakeholderIds ?? []).filter((id) => !!id)),
  ];
  const personUnits = new Map<string, string>();
  for (const person of await getDocs('stakeholders', personIds)) {
    const unitId = stringField(person, 'clientId');
    if (person.exists && unitId) personUnits.set(person.id, unitId);
  }

  const parents = new Map<string, string | undefined>();
  const requested = new Set<string>();
  let level = [
    ...new Set(
      [...records.map((record) => record.clientId), ...personUnits.values()].filter(
        (id): id is string => !!id,
      ),
    ),
  ];
  while (level.length > 0) {
    for (const id of level) requested.add(id);
    const nextLevel = new Set<string>();
    for (const unit of await getDocs('clients', level)) {
      if (!unit.exists) continue;
      const parentId = stringField(unit, 'parentId');
      parents.set(unit.id, parentId);
      if (parentId && !requested.has(parentId)) nextLevel.add(parentId);
    }
    level = [...nextLevel];
  }

  return {
    personUnit: (stakeholderId) => personUnits.get(stakeholderId),
    ancestorIds: (unitId) => ancestorIdsFrom(parents, unitId),
  };
}

/** Reads which touchpoint types count as meetings, for deriving a person's first meeting. */
export async function loadMeetingTypeIds(): Promise<Set<string>> {
  const types = await db.collection('configurations/master/touchpointTypes').get();
  return meetingTypeIds(types.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as ConfigItem));
}
