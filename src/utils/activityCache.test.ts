import { describe, expect, it } from 'vitest';
import { ACTIVITY_CACHE_TTL_MS, createActivityCache } from '@/utils/activityCache';

const clock = () => {
  let t = 0;
  return { now: () => t, advance: (ms: number) => (t += ms) };
};

describe('createActivityCache', () => {
  it('hits within the TTL with the same version', () => {
    const c = clock();
    const cache = createActivityCache<string>({ now: c.now });
    cache.set('k', 'v', 3);
    c.advance(ACTIVITY_CACHE_TTL_MS - 1);
    expect(cache.get('k', 3)).toBe('v');
  });

  it('misses once the version differs', () => {
    const cache = createActivityCache<string>();
    cache.set('k', 'v', 3);
    expect(cache.get('k', 4)).toBeUndefined();
    expect(cache.get('k', 3)).toBeUndefined();
  });

  it('misses after the TTL', () => {
    const c = clock();
    const cache = createActivityCache<string>({ now: c.now });
    cache.set('k', 'v');
    c.advance(ACTIVITY_CACHE_TTL_MS);
    expect(cache.get('k')).toBeUndefined();
  });

  it('deleteWhere removes only matching keys', () => {
    const cache = createActivityCache<number>();
    cache.set('timeline:a', 1);
    cache.set('timeline:b', 2);
    cache.deleteWhere((key) => key.endsWith(':a'));
    expect(cache.get('timeline:a')).toBeUndefined();
    expect(cache.get('timeline:b')).toBe(2);
  });

  it('clear empties the cache', () => {
    const cache = createActivityCache<number>();
    cache.set('a', 1);
    cache.clear();
    expect(cache.get('a')).toBeUndefined();
  });
});
