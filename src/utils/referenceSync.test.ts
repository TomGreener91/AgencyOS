import { describe, expect, it } from 'vitest';
import { syncAtMillis } from '@/utils/referenceSync';

describe('syncAtMillis', () => {
  it('converts timestamp-like values', () => expect(syncAtMillis({ toMillis: () => 42 })).toBe(42));
  it('keeps numbers', () => expect(syncAtMillis(7)).toBe(7));
  it('ignores anything else', () => expect(syncAtMillis('x')).toBeUndefined());
});
