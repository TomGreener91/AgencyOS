// The session's in-memory cache of activity reads (timeline pages, counts, touchpoints, actions).
// Entries expire after a TTL, and an entry stored with a version misses once the caller's version
// changes (a person's or unit's `syncAt`), so a page never outlives the data it was read from.

/** How long a cached activity read stays fresh: five minutes. */
export const ACTIVITY_CACHE_TTL_MS = 300_000;

type Entry<T> = { value: T; version?: string | number; storedAt: number };

/** A keyed cache of activity reads with a TTL and optional version check. */
export type ActivityCache<T> = {
  get(key: string, version?: string | number): T | undefined;
  set(key: string, value: T, version?: string | number): void;
  delete(key: string): void;
  deleteWhere(match: (key: string) => boolean): void;
  clear(): void;
};

/** Creates an activity cache; `now` is injectable so tests can move the clock. */
export const createActivityCache = <T>(
  opts: { ttlMs?: number; now?: () => number } = {},
): ActivityCache<T> => {
  const ttlMs = opts.ttlMs ?? ACTIVITY_CACHE_TTL_MS;
  const now = opts.now ?? Date.now;
  const entries = new Map<string, Entry<T>>();

  return {
    get(key, version) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (now() - entry.storedAt >= ttlMs || entry.version !== version) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value, version) {
      entries.set(key, { value, version, storedAt: now() });
    },
    delete(key) {
      entries.delete(key);
    },
    deleteWhere(match) {
      for (const key of [...entries.keys()]) if (match(key)) entries.delete(key);
    },
    clear() {
      entries.clear();
    },
  };
};
