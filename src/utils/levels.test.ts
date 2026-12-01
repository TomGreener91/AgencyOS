import { describe, expect, it } from 'vitest';
import type { ConfigItem } from '@/types';
import { levelLabel, levelOptions } from '@/utils/levels';

const names: ConfigItem[] = [
  { id: 'rl_0', name: 'None', order: 0 },
  { id: 'rl_5', name: 'Trusted Advisor', order: 5 },
  { id: 'rl_3', name: '', order: 3 },
];

describe('levelLabel', () => {
  it('uses the admin name for a level', () => expect(levelLabel(5, names)).toBe('Trusted Advisor'));
  it('falls back to the number when a level has no name', () => {
    expect(levelLabel(3, names)).toBe('3');
    expect(levelLabel(2, names)).toBe('2');
  });
  it('says when a level is not set', () => expect(levelLabel(undefined, names)).toBe('Not set'));
});

describe('levelOptions', () => {
  it('lists 0–5 with names where set', () =>
    expect(levelOptions(names).map((o) => o.label)).toEqual([
      '0 · None',
      '1',
      '2',
      '3',
      '4',
      '5 · Trusted Advisor',
    ]));
});
