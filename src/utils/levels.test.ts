import { describe, expect, it } from 'vitest';
import type { ConfigItem } from '@/types';
import { levelLabel, levelOptions, planLevelHistory } from '@/utils/levels';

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

describe('planLevelHistory', () => {
  let seq = 0;
  const meta = {
    subjectType: 'stakeholder' as const,
    subjectId: 'p1',
    changedBy: 'st_1',
    now: '2026-11-28T10:00:00.000Z',
    newId: () => `lh${(seq += 1)}`,
  };

  it('records each level that changed, with its previous value', () =>
    expect(
      planLevelHistory(
        { relationshipLevel: 2, importanceLevel: 4 },
        { relationshipLevel: 3, importanceLevel: 4 },
        meta,
      ),
    ).toEqual([
      {
        id: 'lh1',
        subjectType: 'stakeholder',
        subjectId: 'p1',
        level: 'relationship',
        from: 2,
        to: 3,
        direction: 'up',
        changedAt: meta.now,
        changedBy: 'st_1',
      },
    ]));
  it('stamps direction up, down and set', () =>
    expect(
      [
        ...planLevelHistory({ relationshipLevel: 2 }, { relationshipLevel: 4 }, meta),
        ...planLevelHistory({ relationshipLevel: 4 }, { relationshipLevel: 1 }, meta),
        ...planLevelHistory(undefined, { relationshipLevel: 3 }, meta),
      ].map((e) => e.direction),
    ).toEqual(['up', 'down', 'set']));
  it('records first-time values without a previous value', () =>
    expect(
      planLevelHistory(undefined, { relationshipLevel: 1, importanceLevel: 5 }, meta).map((e) => [
        e.level,
        e.from,
        e.to,
      ]),
    ).toEqual([
      ['relationship', undefined, 1],
      ['importance', undefined, 5],
    ]));
  it('ignores levels left unset or unchanged', () =>
    expect(planLevelHistory({ relationshipLevel: 2 }, { relationshipLevel: 2 }, meta)).toEqual([]));
});
