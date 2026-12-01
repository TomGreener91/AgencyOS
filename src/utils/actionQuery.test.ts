import { describe, expect, it } from 'vitest';
import type { ActionItem } from '@/types';
import type { ActionFilters } from '@/utils/actionFilters';
import {
  buildActionsQuery,
  matchesAction,
  NAME_MATCH_CAP,
  planActionQuery,
  resolveNameMatches,
  searchWords,
} from '@/utils/actionQuery';

describe('resolveNameMatches', () => {
  const people = [
    { id: 'p1', fullName: 'Ann Lee' },
    { id: 'p2', fullName: 'Joanne Ng' },
    { id: 'p3', fullName: 'Zoë Smith' },
  ];
  it('lists, per search word, the people whose names contain it', () =>
    expect(resolveNameMatches('ann zoe', people)).toEqual([['p1', 'p2'], ['p3']]));
  it('returns undefined without a search', () =>
    expect(resolveNameMatches('  ', people)).toBeUndefined());
  it('caps the ids per word', () => {
    const many = Array.from({ length: 250 }, (_, i) => ({ id: `p${i}`, fullName: 'Sam' }));
    expect(resolveNameMatches('sam', many)?.[0]).toHaveLength(NAME_MATCH_CAP);
  });
});

describe('buildActionsQuery', () => {
  const people = [{ id: 'p1', fullName: 'Ann Lee' }];
  it('omits nameMatches entirely without search words', () => {
    const body = buildActionsQuery({ mine: true, status: 'open' }, people);
    expect(body).toEqual({ filters: { mine: true, status: 'open' } });
    expect('nameMatches' in body).toBe(false);
  });
  it('includes one id list per search word', () =>
    expect(buildActionsQuery({ q: 'ann' }, people).nameMatches).toEqual([['p1']]));
});

const action = (id: string, extra: Partial<ActionItem> = {}): ActionItem => ({
  id,
  text: `Action ${id}`,
  dueDate: '2026-11-20',
  ownerId: 'st_1',
  stakeholderIds: [],
  createdAt: '',
  createdBy: '',
  open: true,
  unitIds: ['uk'],
  scopeIds: ['grp', 'uk'],
  ...extra,
});

const ctx = { today: '2026-11-27', staffId: 'st_1' };

describe('matchesAction', () => {
  it('matches each status', () => {
    const done = action('d', { completedAt: '2026-11-21T10:00:00.000Z', open: false });
    const due = action('f', { dueDate: '2026-11-27' });
    expect(matchesAction(action('o'), { status: 'overdue' }, ctx)).toBe(true);
    expect(matchesAction(due, { status: 'overdue' }, ctx)).toBe(false);
    expect(matchesAction(due, {}, ctx)).toBe(true);
    expect(matchesAction(done, {}, ctx)).toBe(false);
    expect(matchesAction(done, { status: 'done' }, ctx)).toBe(true);
    expect(matchesAction(done, { status: 'all' }, ctx)).toBe(true);
  });

  it('applies mine and owners together', () => {
    expect(matchesAction(action('a'), { mine: true }, ctx)).toBe(true);
    expect(matchesAction(action('a'), { mine: true }, { today: ctx.today })).toBe(false);
    expect(matchesAction(action('a'), { mine: true, ownerIds: ['st_2'] }, ctx)).toBe(false);
  });

  it('scopes through scopeIds, or unitIds when sub-units are off', () => {
    expect(matchesAction(action('a'), { scope: 'grp' }, ctx)).toBe(true);
    expect(matchesAction(action('a'), { scope: 'grp', subUnits: false }, ctx)).toBe(false);
  });

  it('matches search words by text, touchpoint subject or person name ids', () => {
    const a = action('a', {
      text: 'Send bid',
      touchpointSubject: 'Kick-off',
      stakeholderIds: ['p1'],
    });
    const words = searchWords('  Kick-off   ANN ');
    expect(words).toEqual(['kick-off', 'ann']);
    expect(matchesAction(a, { q: 'kick-off ann' }, { ...ctx, nameMatches: [[], ['p1']] })).toBe(
      true,
    );
    expect(matchesAction(a, { q: 'kick-off ann' }, { ...ctx, nameMatches: [[], ['p2']] })).toBe(
      false,
    );
    // A name match counts only for its own word.
    expect(matchesAction(a, { q: 'ann kick-off' }, { ...ctx, nameMatches: [[], ['p1']] })).toBe(
      false,
    );
    expect(matchesAction(a, { q: 'send' }, ctx)).toBe(true);
  });
});

describe('planActionQuery', () => {
  it('queries my open actions in scope by due date, exactly', () => {
    const plan = planActionQuery({ mine: true, scope: 'uk' }, ctx);
    expect(plan.where).toEqual([
      { field: 'scopeIds', op: 'array-contains', value: 'uk' },
      { field: 'ownerId', op: '==', value: 'st_1' },
      { field: 'open', op: '==', value: true },
    ]);
    expect(plan.orderBy).toEqual([{ field: 'dueDate', dir: 'asc' }]);
    expect(plan.exact).toBe(true);
  });

  it('adds the due-date bound for overdue, on unitIds without sub-units', () => {
    expect(planActionQuery({ status: 'overdue', scope: 'uk', subUnits: false }, ctx).where).toEqual(
      [
        { field: 'unitIds', op: 'array-contains', value: 'uk' },
        { field: 'open', op: '==', value: true },
        { field: 'dueDate', op: '<', value: '2026-11-27' },
      ],
    );
  });

  it('orders done actions by completion, newest first', () => {
    const plan = planActionQuery({ status: 'done' }, ctx);
    expect(plan.where).toEqual([{ field: 'open', op: '==', value: false }]);
    expect(plan.orderBy).toEqual([{ field: 'completedAt', dir: 'desc' }]);
  });

  it('runs no status clause for all, ordered by due date', () => {
    const plan = planActionQuery({ status: 'all' }, ctx);
    expect(plan.where).toEqual([]);
    expect(plan.exact).toBe(true);
  });

  it('queries one owner and leaves several, or owners beside mine, to the residual', () => {
    expect(planActionQuery({ ownerIds: ['st_2'] }, ctx)).toMatchObject({
      where: [
        { field: 'ownerId', op: '==', value: 'st_2' },
        { field: 'open', op: '==', value: true },
      ],
      exact: true,
    });
    const several = planActionQuery({ ownerIds: ['st_2', 'st_3'] }, ctx);
    expect(several.exact).toBe(false);
    expect(several.residual(action('a', { ownerId: 'st_3' }))).toBe(true);
    expect(several.residual(action('a'))).toBe(false);
    expect(planActionQuery({ mine: true, ownerIds: ['st_2'] }, ctx).exact).toBe(false);
  });

  it('leaves search to the residual, with the name matches', () => {
    const f: Partial<ActionFilters> = { q: 'ann' };
    const plan = planActionQuery(f, { ...ctx, nameMatches: [['p1']] });
    expect(plan.exact).toBe(false);
    expect(plan.residual(action('a', { stakeholderIds: ['p1'] }))).toBe(true);
    expect(plan.residual(action('a'))).toBe(false);
  });
});
