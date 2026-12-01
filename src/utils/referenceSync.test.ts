import { describe, expect, it, vi } from 'vitest';
import {
  arraySink,
  deltaCursor,
  mergeChanged,
  startReferenceSync,
  SYNC_OVERLAP_MS,
  syncAtMillis,
  type ReferenceSink,
  type ReferenceSource,
} from '@/utils/referenceSync';

describe('syncAtMillis', () => {
  it('converts timestamp-like values', () => expect(syncAtMillis({ toMillis: () => 42 })).toBe(42));
  it('keeps numbers', () => expect(syncAtMillis(7)).toBe(7));
  it('ignores anything else', () => expect(syncAtMillis('x')).toBeUndefined());
});

type Doc = { id: string; name: string; syncAt?: number };
type Listener = {
  sinceMs: number;
  onChange: (changed: Doc[], removedIds: string[], fromCache: boolean) => void;
  onError: (err: unknown) => void;
};

const doc = (id: string, syncAt?: number, name = id): Doc =>
  syncAt === undefined ? { id, name } : { id, name, syncAt };

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** A sink backed by mergeChanged, standing in for the store's arrays. */
function createSink() {
  let docs: Doc[] = [];
  return {
    replace: vi.fn((next: Doc[]) => {
      docs = [...next];
    }),
    merge: vi.fn((changed: Doc[], removedIds: string[]) => {
      docs = mergeChanged(docs, changed, removedIds);
    }),
    count: () => docs.length,
    docs: () => docs,
  } satisfies ReferenceSink<Doc> & { docs: () => Doc[] };
}

/** A source whose server holds `server` (the cache by default) and whose count is `serverCount`. */
function createSource(setup: { cached?: Doc[]; server?: Doc[]; serverCount?: number } = {}) {
  const server = setup.server ?? setup.cached ?? [];
  const listeners: Listener[] = [];
  const unsubscribe = vi.fn();
  const source = {
    readCached: vi.fn(() => Promise.resolve(setup.cached ?? [])),
    readAll: vi.fn(() => Promise.resolve(server)),
    countOnServer: vi.fn(() => Promise.resolve(setup.serverCount ?? server.length)),
    markComplete: vi.fn(),
    listenChanged: vi.fn(
      (sinceMs: number, onChange: Listener['onChange'], onError: Listener['onError']) => {
        listeners.push({ sinceMs, onChange, onError });
        return unsubscribe;
      },
    ),
  } satisfies ReferenceSource<Doc>;
  const listener = (): Listener => {
    const [first] = listeners;
    if (!first) throw new Error('the sync is not listening');
    return first;
  };
  return { source, unsubscribe, listener };
}

describe('startReferenceSync', () => {
  it('emits cached docs first, then merges changes from the listener', async () => {
    const { source, listener } = createSource({ cached: [doc('a', 1), doc('b', 2)] });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    expect(sink.docs()).toEqual([doc('a', 1), doc('b', 2)]);
    expect(source.readAll).not.toHaveBeenCalled();

    listener().onChange([doc('a', 3, 'renamed')], [], false);
    expect(sink.docs()).toEqual([doc('a', 3, 'renamed'), doc('b', 2)]);
    await expect(sync.settled).resolves.toEqual({ cached: 2, changed: 1, resynced: false });
  });

  it('reads everything from the server when the cache is empty', async () => {
    const server = [doc('a', 5_000), doc('b', 7_000)];
    const { source, listener } = createSource({ server });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    expect(source.readAll).toHaveBeenCalledOnce();
    expect(sink.docs()).toEqual(server);
    expect(listener().sinceMs).toBe(7_000 - SYNC_OVERLAP_MS);

    listener().onChange([], [], false);
    await expect(sync.settled).resolves.toEqual({ cached: 0, changed: 0, resynced: false });
    expect(source.readAll).toHaveBeenCalledOnce();
  });

  it('listens from the newest cached syncAt less the overlap', async () => {
    const { source, listener } = createSource({
      cached: [doc('a', 5_000_000), doc('b', 10_000_000), doc('c')],
    });
    const sync = startReferenceSync(source, createSink(), vi.fn());

    await sync.ready;
    expect(listener().sinceMs).toBe(10_000_000 - SYNC_OVERLAP_MS);
  });

  it('listens from 0 when no document is stamped', async () => {
    const { source, listener } = createSource({ cached: [doc('a'), doc('b')] });
    const sync = startReferenceSync(source, createSink(), vi.fn());

    await sync.ready;
    expect(listener().sinceMs).toBe(0);
  });

  it('re-reads in full when the server count differs', async () => {
    const server = [doc('a', 1), doc('b', 2)];
    const { source, listener } = createSource({
      cached: [...server, doc('deleted', 3)],
      server,
      serverCount: 2,
    });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    listener().onChange([], [], false);
    await expect(sync.settled).resolves.toEqual({ cached: 3, changed: 0, resynced: true });
    expect(source.readAll).toHaveBeenCalledOnce();
    expect(sink.docs()).toEqual(server);
  });

  it('does not re-read when counts match', async () => {
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('b', 2)],
      serverCount: 3,
    });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    listener().onChange([doc('c', 3)], [], false);
    await expect(sync.settled).resolves.toEqual({ cached: 2, changed: 1, resynced: false });
    expect(source.countOnServer).toHaveBeenCalledOnce();
    expect(source.readAll).not.toHaveBeenCalled();
    expect(sink.docs()).toEqual([doc('a', 1), doc('b', 2), doc('c', 3)]);
  });

  it('merge keeps records the sink already holds', async () => {
    const { source, listener } = createSource({ cached: [doc('a', 1)], serverCount: 2 });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    sink.merge([doc('optimistic')], []);
    listener().onChange([doc('a', 2, 'renamed')], [], false);
    await expect(sync.settled).resolves.toMatchObject({ resynced: false });
    expect(sink.docs()).toEqual([doc('a', 2, 'renamed'), doc('optimistic')]);
  });

  it('only merges later callbacks, without another count check', async () => {
    const { source, listener } = createSource({ cached: [doc('a', 1)] });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    listener().onChange([], [], false);
    await sync.settled;
    listener().onChange([doc('b', 2)], [], false);
    await flush();
    expect(sink.docs()).toEqual([doc('a', 1), doc('b', 2)]);
    expect(source.countOnServer).toHaveBeenCalledOnce();
    expect(source.readAll).not.toHaveBeenCalled();
  });

  it('checks counts only after the first callback from the server', async () => {
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('b', 2)],
      serverCount: 3,
    });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());
    let isSettled = false;
    void sync.settled.then(() => {
      isSettled = true;
    });

    await sync.ready;
    listener().onChange([doc('a', 1), doc('b', 2)], [], true);
    await flush();
    expect(sink.merge).toHaveBeenCalledOnce();
    expect(source.countOnServer).not.toHaveBeenCalled();
    expect(isSettled).toBe(false);

    listener().onChange([doc('c', 3)], [], false);
    await expect(sync.settled).resolves.toEqual({ cached: 2, changed: 1, resynced: false });
    expect(source.countOnServer).toHaveBeenCalledOnce();
    expect(source.readAll).not.toHaveBeenCalled();
    expect(sink.docs()).toEqual([doc('a', 1), doc('b', 2), doc('c', 3)]);
  });

  it('waits offline without counting, settling or reporting', async () => {
    const { source, listener } = createSource({ cached: [doc('a', 1)] });
    const onError = vi.fn();
    const sink = createSink();
    const sync = startReferenceSync(source, sink, onError);
    let isSettled = false;
    void sync.settled.then(() => {
      isSettled = true;
    });

    await sync.ready;
    listener().onChange([doc('a', 1)], [], true);
    listener().onChange([doc('b', 2)], [], true);
    await flush();
    expect(sink.docs()).toEqual([doc('a', 1), doc('b', 2)]);
    expect(source.countOnServer).not.toHaveBeenCalled();
    expect(isSettled).toBe(false);
    expect(onError).not.toHaveBeenCalled();
  });

  it('applies removals from the listener', async () => {
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('b', 2)],
      serverCount: 1,
    });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    listener().onChange([], ['b'], false);
    await expect(sync.settled).resolves.toEqual({ cached: 2, changed: 0, resynced: false });
    expect(sink.docs()).toEqual([doc('a', 1)]);
  });

  it('stop() unsubscribes', async () => {
    const { source, unsubscribe, listener } = createSource({ cached: [doc('a', 1)] });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    sync.stop();
    expect(unsubscribe).toHaveBeenCalledOnce();

    listener().onChange([doc('b', 2)], [], false);
    expect(sink.merge).not.toHaveBeenCalled();
    await expect(sync.settled).resolves.toEqual({ cached: 1, changed: 0, resynced: false });
  });

  it('treats an unreadable cache as empty', async () => {
    const server = [doc('a', 1)];
    const { source } = createSource({ server });
    source.readCached.mockRejectedValueOnce(new Error('no cache'));
    const onError = vi.fn();
    const sink = createSink();
    const sync = startReferenceSync(source, sink, onError);

    await sync.ready;
    expect(sink.docs()).toEqual(server);
    expect(onError).not.toHaveBeenCalled();
  });

  it('still resolves ready, reports, and listens from 0 when the first full read fails', async () => {
    const failure = new Error('offline');
    const { source, listener } = createSource();
    source.readAll.mockRejectedValueOnce(failure);
    const onError = vi.fn();
    const sink = createSink();
    const sync = startReferenceSync(source, sink, onError);

    await sync.ready;
    expect(onError).toHaveBeenCalledWith(failure);
    expect(sink.replace).not.toHaveBeenCalled();
    expect(listener().sinceMs).toBe(0);
  });

  it('reports a failed count check and settles without a re-read', async () => {
    const failure = new Error('count failed');
    const { source, listener } = createSource({ cached: [doc('a', 1)] });
    source.countOnServer.mockRejectedValueOnce(failure);
    const onError = vi.fn();
    const sync = startReferenceSync(source, createSink(), onError);

    await sync.ready;
    listener().onChange([doc('b', 2)], [], false);
    await expect(sync.settled).resolves.toEqual({ cached: 1, changed: 1, resynced: false });
    expect(onError).toHaveBeenCalledWith(failure);
    expect(source.readAll).not.toHaveBeenCalled();
  });

  it('reports a listener failure and settles before any callback', async () => {
    const failure = new Error('permission denied');
    const { source, listener } = createSource({ cached: [doc('a', 1)] });
    const onError = vi.fn();
    const sync = startReferenceSync(source, createSink(), onError);

    await sync.ready;
    listener().onError(failure);
    await expect(sync.settled).resolves.toEqual({ cached: 1, changed: 0, resynced: false });
    expect(onError).toHaveBeenCalledWith(failure);
    expect(source.countOnServer).not.toHaveBeenCalled();
  });

  it('reports a failed re-read and keeps what the sink holds', async () => {
    const failure = new Error('offline');
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('b', 2)],
      serverCount: 1,
    });
    source.readAll.mockRejectedValueOnce(failure);
    const onError = vi.fn();
    const sink = createSink();
    const sync = startReferenceSync(source, sink, onError);

    await sync.ready;
    listener().onChange([], [], false);
    await expect(sync.settled).resolves.toEqual({ cached: 2, changed: 0, resynced: false });
    expect(onError).toHaveBeenCalledWith(failure);
    expect(sink.docs()).toEqual([doc('a', 1), doc('b', 2)]);
  });

  it('leaves the sink alone when stopped while the cache is read', async () => {
    const cache = deferred<Doc[]>();
    const { source } = createSource();
    source.readCached.mockReturnValueOnce(cache.promise);
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    sync.stop();
    cache.resolve([doc('a', 1)]);
    await sync.ready;
    await expect(sync.settled).resolves.toEqual({ cached: 0, changed: 0, resynced: false });
    await flush();
    expect(sink.replace).not.toHaveBeenCalled();
    expect(source.listenChanged).not.toHaveBeenCalled();
  });

  it('leaves the sink alone, and stays quiet, when stopped during a re-read', async () => {
    const reread = deferred<Doc[]>();
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('b', 2)],
      serverCount: 1,
    });
    source.readAll.mockReturnValueOnce(reread.promise);
    const onError = vi.fn();
    const sink = createSink();
    const sync = startReferenceSync(source, sink, onError);

    await sync.ready;
    listener().onChange([], [], false);
    await vi.waitFor(() => expect(source.readAll).toHaveBeenCalledOnce());
    sync.stop();
    reread.reject(new Error('cancelled'));
    await expect(sync.settled).resolves.toEqual({ cached: 2, changed: 0, resynced: false });
    await flush();
    expect(sink.replace).toHaveBeenCalledOnce();
    expect(sink.docs()).toEqual([doc('a', 1), doc('b', 2)]);
    expect(onError).not.toHaveBeenCalled();
  });

  it('applies a re-read that lands before stop', async () => {
    const server = [doc('a', 1)];
    const reread = deferred<Doc[]>();
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('b', 2)],
      server,
      serverCount: 1,
    });
    source.readAll.mockReturnValueOnce(reread.promise);
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    listener().onChange([], [], false);
    await vi.waitFor(() => expect(source.readAll).toHaveBeenCalledOnce());
    reread.resolve(server);
    await expect(sync.settled).resolves.toEqual({ cached: 2, changed: 0, resynced: true });
    expect(sink.docs()).toEqual(server);
  });

  it('keeps a newer listener version that arrives during a full re-read', async () => {
    const reread = deferred<Doc[]>();
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('b', 2)],
      serverCount: 1,
    });
    source.readAll.mockReturnValueOnce(reread.promise);
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    listener().onChange([], [], false);
    await vi.waitFor(() => expect(source.readAll).toHaveBeenCalledOnce());
    listener().onChange([doc('a', 5, 'newer')], [], false);
    expect(sink.docs()).toEqual([doc('a', 1), doc('b', 2)]);

    reread.resolve([doc('a', 1)]);
    await expect(sync.settled).resolves.toEqual({ cached: 2, changed: 0, resynced: true });
    expect(sink.docs()).toEqual([doc('a', 5, 'newer')]);
  });

  it('replays buffered changes in order after the re-read, then merges directly again', async () => {
    const reread = deferred<Doc[]>();
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('b', 2), doc('gone', 3)],
      serverCount: 2,
    });
    source.readAll.mockReturnValueOnce(reread.promise);
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    listener().onChange([], [], false);
    await vi.waitFor(() => expect(source.readAll).toHaveBeenCalledOnce());
    listener().onChange([doc('c', 4)], [], false);
    listener().onChange([doc('c', 5, 'renamed')], ['a'], false);

    reread.resolve([doc('a', 1), doc('b', 2)]);
    await sync.settled;
    expect(sink.docs()).toEqual([doc('b', 2), doc('c', 5, 'renamed')]);

    listener().onChange([doc('d', 6)], [], false);
    expect(sink.docs()).toEqual([doc('b', 2), doc('c', 5, 'renamed'), doc('d', 6)]);
  });

  it('marks the cache complete after a full read', async () => {
    const { source } = createSource({ server: [doc('a', 1)] });
    const sink = createSink();
    const sync = startReferenceSync(source, sink, vi.fn());

    await sync.ready;
    expect(source.markComplete).toHaveBeenCalledOnce();
    expect(sink.replace.mock.invocationCallOrder[0]).toBeLessThan(
      source.markComplete.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it('marks the cache complete after a re-read that a count mismatch started', async () => {
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('gone', 2)],
      server: [doc('a', 1)],
      serverCount: 1,
    });
    const sync = startReferenceSync(source, createSink(), vi.fn());

    await sync.ready;
    expect(source.markComplete).not.toHaveBeenCalled();
    listener().onChange([], [], false);
    await expect(sync.settled).resolves.toMatchObject({ resynced: true });
    expect(source.markComplete).toHaveBeenCalledOnce();
  });

  it('marks the cache complete after a matching count', async () => {
    const { source, listener } = createSource({ cached: [doc('a', 1)], serverCount: 2 });
    const sync = startReferenceSync(source, createSink(), vi.fn());

    await sync.ready;
    expect(source.markComplete).not.toHaveBeenCalled();
    listener().onChange([doc('b', 2)], [], false);
    await expect(sync.settled).resolves.toMatchObject({ resynced: false });
    expect(source.markComplete).toHaveBeenCalledOnce();
  });

  it('does not mark the cache complete after a failed full read', async () => {
    const { source } = createSource();
    source.readAll.mockRejectedValueOnce(new Error('offline'));
    const sync = startReferenceSync(source, createSink(), vi.fn());

    await sync.ready;
    await flush();
    expect(source.markComplete).not.toHaveBeenCalled();
  });

  it('does not mark the cache complete when the re-read after a count mismatch fails', async () => {
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('gone', 2)],
      serverCount: 1,
    });
    source.readAll.mockRejectedValueOnce(new Error('offline'));
    const sync = startReferenceSync(source, createSink(), vi.fn());

    await sync.ready;
    listener().onChange([], [], false);
    await expect(sync.settled).resolves.toMatchObject({ resynced: false });
    expect(source.markComplete).not.toHaveBeenCalled();
  });

  it('replays buffered changes when the re-read fails', async () => {
    const reread = deferred<Doc[]>();
    const { source, listener } = createSource({
      cached: [doc('a', 1), doc('b', 2)],
      serverCount: 1,
    });
    source.readAll.mockReturnValueOnce(reread.promise);
    const onError = vi.fn();
    const sink = createSink();
    const sync = startReferenceSync(source, sink, onError);

    await sync.ready;
    listener().onChange([], [], false);
    await vi.waitFor(() => expect(source.readAll).toHaveBeenCalledOnce());
    listener().onChange([doc('a', 5, 'newer')], ['b'], false);

    reread.reject(new Error('offline'));
    await expect(sync.settled).resolves.toEqual({ cached: 2, changed: 0, resynced: false });
    expect(onError).toHaveBeenCalledOnce();
    expect(sink.docs()).toEqual([doc('a', 5, 'newer')]);
  });
});

describe('deltaCursor', () => {
  it('is null when no document is stamped', () => {
    expect(deltaCursor([])).toBeNull();
    expect(deltaCursor([{}, {}])).toBeNull();
  });
  it('takes the newest stamp less the overlap', () =>
    expect(deltaCursor([{ syncAt: 4_000_000 }, {}, { syncAt: 10_000_000 }])).toBe(
      10_000_000 - SYNC_OVERLAP_MS,
    ));
  it('accepts a custom overlap', () => expect(deltaCursor([{ syncAt: 1_000 }], 100)).toBe(900));
  it('uses a five-minute overlap', () => expect(SYNC_OVERLAP_MS).toBe(300_000));
});

describe('mergeChanged', () => {
  const current = [doc('a', 1), doc('b', 2), doc('c', 3)];

  it('replaces records by id in place', () =>
    expect(mergeChanged(current, [doc('b', 9, 'renamed')])).toEqual([
      doc('a', 1),
      doc('b', 9, 'renamed'),
      doc('c', 3),
    ]));
  it('appends new records', () =>
    expect(mergeChanged(current, [doc('d', 4)])).toEqual([...current, doc('d', 4)]));
  it('drops removed records, ignoring unknown ids', () =>
    expect(mergeChanged(current, [], ['a', 'missing'])).toEqual([doc('b', 2), doc('c', 3)]));
  it('leaves its inputs untouched', () => {
    const before = [...current];
    const merged = mergeChanged(current, [doc('a', 5)], ['b']);
    expect(merged).not.toBe(current);
    expect(current).toEqual(before);
  });
});

describe('arraySink', () => {
  const holder = (docs: Doc[]) => ({ value: docs });

  it('replaces the held array', () => {
    const held = holder([doc('a', 1)]);
    const next = [doc('b', 2)];
    arraySink(held).replace(next);
    expect(held.value).toEqual([doc('b', 2)]);
  });
  it('merges into a new array', () => {
    const before = [doc('a', 1), doc('b', 2)];
    const held = holder(before);
    arraySink(held).merge([doc('a', 5), doc('c', 3)], ['b']);
    expect(held.value).not.toBe(before);
    expect(held.value).toEqual([doc('a', 5), doc('c', 3)]);
    expect(before).toEqual([doc('a', 1), doc('b', 2)]);
  });
  it('keeps the same array when a batch carries no changes', () => {
    const before = [doc('a', 1)];
    const held = holder(before);
    arraySink(held).merge([], []);
    expect(held.value).toBe(before);
  });
  it('counts the held records', () => {
    const held = holder([doc('a', 1), doc('b', 2)]);
    const sink = arraySink(held);
    expect(sink.count()).toBe(2);
    held.value = [];
    expect(sink.count()).toBe(0);
  });
});
