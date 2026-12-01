import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocsFromCache,
  getDocsFromServer,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  Timestamp,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { cacheCompleteKey, db } from '@/lib/firebase';
import { SYNC_FIELD, type ReferenceCollection } from '@/utils/crmDerived';
import { syncAtMillis, type ReferenceSource } from '@/utils/referenceSync';

const toRecord = <T>(snapshot: QueryDocumentSnapshot): T => {
  const { syncAt, ...rest } = snapshot.data();
  const millis = syncAtMillis(syncAt);
  const record = { ...rest, id: snapshot.id };
  return (millis === undefined ? record : { ...record, syncAt: millis }) as T;
};

// Single-record reads also fill the cache, so only this marker says it holds the whole collection.
const isMarkedComplete = (key: string): boolean => {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
};

/** Builds the Firestore adapter that `startReferenceSync` reads a reference collection through. */
export function referenceSource<T extends { id: string; syncAt?: number }>(
  name: ReferenceCollection,
): ReferenceSource<T> {
  const ref = collection(db, name);
  const completeKey = cacheCompleteKey(name);
  return {
    async readCached() {
      if (!isMarkedComplete(completeKey)) return [];
      try {
        const snapshot = await getDocsFromCache(ref);
        return snapshot.docs.map((d) => toRecord<T>(d));
      } catch {
        return [];
      }
    },
    async readAll() {
      const snapshot = await getDocsFromServer(ref);
      return snapshot.docs.map((d) => toRecord<T>(d));
    },
    async countOnServer() {
      return (await getCountFromServer(ref)).data().count;
    },
    markComplete() {
      try {
        localStorage.setItem(completeKey, new Date().toISOString());
      } catch {
        // Without the marker the next visit reads the collection in full again, which is safe.
      }
    },
    listenChanged(sinceMs, onChange, onError) {
      const delta = query(ref, orderBy(SYNC_FIELD), startAfter(Timestamp.fromMillis(sinceMs)));
      return onSnapshot(
        delta,
        { includeMetadataChanges: true },
        (snapshot) => {
          const changed: T[] = [];
          const removedIds: string[] = [];
          for (const change of snapshot.docChanges()) {
            if (change.type === 'removed') removedIds.push(change.doc.id);
            else changed.push(toRecord<T>(change.doc));
          }
          onChange(changed, removedIds, snapshot.metadata.fromCache);
        },
        onError,
      );
    },
  };
}

/** Fetches one reference record directly, for a page that needs it before the synced store has loaded. */
export async function getReferenceRecord<T>(
  name: ReferenceCollection,
  id: string,
): Promise<T | undefined> {
  const snapshot = await getDoc(doc(db, name, id));
  return snapshot.exists() ? toRecord<T>(snapshot) : undefined;
}
