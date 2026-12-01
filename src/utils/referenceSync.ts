/** Normalises a stored sync stamp (Firestore timestamp or number) to epoch milliseconds, so delta sync can compare it. */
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

/** How far before the newest held stamp the delta listener starts, so writes stamped just earlier aren't missed. */
export const SYNC_OVERLAP_MS = 300_000;

/** Where the delta listener starts: the newest stamp less the overlap, or null when nothing is stamped. */
export function deltaCursor(
  docs: ReadonlyArray<{ syncAt?: number }>,
  overlapMs = SYNC_OVERLAP_MS,
): number | null {
  let newest: number | null = null;
  for (const { syncAt } of docs) {
    if (syncAt !== undefined && Number.isFinite(syncAt) && (newest === null || syncAt > newest)) {
      newest = syncAt;
    }
  }
  return newest === null ? null : newest - overlapMs;
}

/** Applies a listener batch to held records: replaces by id in place, appends new ones and drops removed ones. */
export function mergeChanged<T extends { id: string }>(
  current: readonly T[],
  changed: readonly T[],
  removedIds: readonly string[] = [],
): T[] {
  const removed = new Set(removedIds);
  const updates = new Map(changed.map((record) => [record.id, record]));
  const merged: T[] = [];
  const held = new Set<string>();
  for (const record of current) {
    held.add(record.id);
    if (!removed.has(record.id)) merged.push(updates.get(record.id) ?? record);
  }
  for (const record of updates.values()) {
    if (!held.has(record.id) && !removed.has(record.id)) merged.push(record);
  }
  return merged;
}

/** Where a reference collection's documents come from: the local cache, the server, and a live delta query. */
export type ReferenceSource<T> = {
  /** Resolves `[]` unless `markComplete` has recorded that the cache holds the whole collection. */
  readCached(): Promise<T[]>;
  readAll(): Promise<T[]>;
  countOnServer(): Promise<number>;
  /** Records that the cache now holds the whole collection, after a full read or a matching count. */
  markComplete?(): void;
  /**
   * Listens for documents stamped after `sinceMs`. Each `onChange` call carries:
   * - `changed`: the documents added to or modified in the result set
   * - `removedIds`: the ids of documents that left the result set, which is usually a delete
   * - `fromCache`: true while the batch comes from the local cache. The source must raise a
   *   `fromCache: false` callback once the server has answered, even when nothing changed.
   *   With Firestore, listen with `{ includeMetadataChanges: true }`; otherwise `settled` never
   *   resolves and the count check never runs.
   */
  listenChanged(
    sinceMs: number,
    onChange: (changed: T[], removedIds: string[], fromCache: boolean) => void,
    onError: (err: unknown) => void,
  ): () => void;
};

/** The holder of a reference collection's records; it owns the truth, since the store's own saves upsert into it. */
export type ReferenceSink<T> = {
  replace(docs: T[]): void;
  merge(changed: T[], removedIds: string[]): void;
  count(): number;
};

/** A sink over a held array that swaps in a new array per change, so a shallow ref sees each one. */
export function arraySink<T extends { id: string }>(held: { value: T[] }): ReferenceSink<T> {
  return {
    replace(docs) {
      held.value = docs;
    },
    merge(changed, removedIds) {
      if (changed.length === 0 && removedIds.length === 0) return;
      held.value = mergeChanged(held.value, changed, removedIds);
    },
    count: () => held.value.length,
  };
}

/** What the first catch-up did: documents loaded from cache, documents in the first server delta, and whether it re-read in full. */
export type ReferenceSyncSummary = { cached: number; changed: number; resynced: boolean };

/** A running reference sync: `ready` once the sink holds data, `settled` after the first server delta and count check. */
export type ReferenceSync = {
  ready: Promise<void>;
  settled: Promise<ReferenceSyncSummary>;
  stop: () => void;
};

/** Loads a reference collection from cache (or the server), then keeps it current with a delta listener and a count check. */
export function startReferenceSync<T extends { id: string; syncAt?: number }>(
  source: ReferenceSource<T>,
  sink: ReferenceSink<T>,
  onError: (err: unknown) => void,
): ReferenceSync {
  let stopped = false;
  let unsubscribe: (() => void) | undefined;
  let caughtUp = false;
  let cached = 0;
  let changed = 0;
  let inFlightChanges: { changed: T[]; removedIds: string[] }[] | undefined;

  let resolveReady!: () => void;
  let resolveSettled!: (summary: ReferenceSyncSummary) => void;
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });
  const settled = new Promise<ReferenceSyncSummary>((resolve) => {
    resolveSettled = resolve;
  });
  const settle = (resynced: boolean) => resolveSettled({ cached, changed, resynced });

  const report = (err: unknown) => {
    if (!stopped) onError(err);
  };

  const readAllReported = async (): Promise<T[] | undefined> => {
    try {
      return await source.readAll();
    } catch (err) {
      report(err);
      return undefined;
    }
  };

  const mergeOrBuffer = (docs: T[], removedIds: string[]) => {
    if (inFlightChanges) inFlightChanges.push({ changed: docs, removedIds });
    else sink.merge(docs, removedIds);
  };

  const replaceFromServer = async (): Promise<T[] | undefined> => {
    const buffered: { changed: T[]; removedIds: string[] }[] = [];
    inFlightChanges = buffered;
    const all = await readAllReported();
    inFlightChanges = undefined;
    if (stopped) return undefined;
    if (all) {
      sink.replace(all);
      source.markComplete?.();
    }
    for (const batch of buffered) sink.merge(batch.changed, batch.removedIds);
    return all;
  };

  const catchUp = async (docs: T[], removedIds: string[]): Promise<boolean> => {
    sink.merge(docs, removedIds);
    const serverCount = await source.countOnServer();
    if (stopped) return false;
    if (serverCount === sink.count()) {
      source.markComplete?.();
      return false;
    }
    return (await replaceFromServer()) !== undefined;
  };

  const onChange = (docs: T[], removedIds: string[], fromCache: boolean) => {
    if (stopped) return;
    if (caughtUp || fromCache) {
      mergeOrBuffer(docs, removedIds);
      return;
    }
    caughtUp = true;
    changed = docs.length;
    catchUp(docs, removedIds).then(settle, (err: unknown) => {
      report(err);
      settle(false);
    });
  };

  const onListenError = (err: unknown) => {
    report(err);
    if (!caughtUp) settle(false);
  };

  const start = async () => {
    let cachedDocs: T[] = [];
    try {
      cachedDocs = await source.readCached();
    } catch {
      // An unreadable cache counts as an empty one; the full read below recovers.
    }
    if (stopped) return;
    cached = cachedDocs.length;
    let docs: T[] | undefined = cachedDocs;
    if (cachedDocs.length > 0) sink.replace(cachedDocs);
    else docs = await replaceFromServer();
    if (stopped) return;
    resolveReady();
    const unlisten = source.listenChanged(deltaCursor(docs ?? []) ?? 0, onChange, onListenError);
    if (stopped) unlisten();
    else unsubscribe = unlisten;
  };

  start().catch((err: unknown) => {
    report(err);
    resolveReady();
    settle(false);
  });

  const stop = () => {
    if (stopped) return;
    stopped = true;
    unsubscribe?.();
    unsubscribe = undefined;
    resolveReady();
    settle(false);
  };

  return { ready, settled, stop };
}
