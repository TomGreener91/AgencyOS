// The Actions list's filter predicate and Firestore query plan, shared by the browser and the
// `queryActions` callable. Scope reads the trigger-stamped `scopeIds` / `unitIds`, and search
// matches people by the ids the browser resolved from their names (`nameMatches`).
import type { ActionItem } from '@/types';
import type { ActionFilters } from '@/utils/actionFilters';
import { residualOf, type QueryClause, type QueryPlan } from '@/utils/queryPlan';
import { normaliseSearchText } from '@/utils/text';

/** What matching an action needs beyond the filters: today's date key, the caller and name matches. */
export type ActionMatchContext = {
  today: string;
  staffId?: string;
  /** For each search word, the ids of people whose names contain it. */
  nameMatches?: string[][];
};

type CheckKey = 'status' | 'mine' | 'owners' | 'scope' | 'q';
type Check = (a: ActionItem) => boolean;

/** Splits a search into the normalised words that `nameMatches` lines up with. */
export const searchWords = (q: string | undefined): string[] =>
  normaliseSearchText(q ?? '')
    .split(' ')
    .filter(Boolean);

/** Most people ids sent per search word. */
export const NAME_MATCH_CAP = 200;

/** For each search word, the ids of people whose names contain it, at most `NAME_MATCH_CAP`. */
export const resolveNameMatches = (
  q: string | undefined,
  people: readonly { id: string; fullName: string }[],
): string[][] | undefined => {
  const words = searchWords(q);
  if (!words.length) return undefined;
  const names = people.map((p) => ({ id: p.id, name: normaliseSearchText(p.fullName) }));
  return words.map((word) =>
    names
      .filter((p) => p.name.includes(word))
      .slice(0, NAME_MATCH_CAP)
      .map((p) => p.id),
  );
};

/** Builds the request body's search part, leaving `nameMatches` out (never null) when there are no search words. */
export const buildActionsQuery = (
  filters: Partial<ActionFilters>,
  people: readonly { id: string; fullName: string }[],
): { filters: Partial<ActionFilters>; nameMatches?: string[][] } => {
  const nameMatches = resolveNameMatches(filters.q, people);
  return nameMatches ? { filters, nameMatches } : { filters };
};

const actionChecks = (
  f: Partial<ActionFilters>,
  ctx: ActionMatchContext,
): Partial<Record<CheckKey, Check>> => {
  const checks: Partial<Record<CheckKey, Check>> = {};
  const status = f.status ?? 'open';
  if (status === 'done') checks.status = (a) => Boolean(a.completedAt);
  if (status === 'open') checks.status = (a) => !a.completedAt;
  if (status === 'overdue') checks.status = (a) => !a.completedAt && a.dueDate < ctx.today;
  if (f.mine) checks.mine = (a) => a.ownerId === ctx.staffId;
  const owners = f.ownerIds;
  if (owners?.length) checks.owners = (a) => owners.includes(a.ownerId);
  const scope = f.scope;
  if (scope) {
    checks.scope = (a) => (f.subUnits === false ? a.unitIds : a.scopeIds)?.includes(scope) ?? false;
  }
  const words = searchWords(f.q);
  if (words.length) {
    checks.q = (a) => {
      const text = normaliseSearchText(`${a.text} ${a.touchpointSubject ?? ''}`);
      return words.every(
        (word, i) =>
          text.includes(word) || a.personIds.some((id) => ctx.nameMatches?.[i]?.includes(id)),
      );
    };
  }
  return checks;
};

/** Whether an action passes every set filter of the Actions list. */
export const matchesAction = (
  a: ActionItem,
  f: Partial<ActionFilters>,
  ctx: ActionMatchContext,
): boolean => Object.values(actionChecks(f, ctx)).every((check) => check(a));

/**
 * Plans the Actions list query: scope, owner and status in Firestore (status through the organisation-set
 * `open`), due date ascending or done by `completedAt` descending; search and extra owners residual.
 */
export const planActionQuery = (
  f: Partial<ActionFilters>,
  ctx: ActionMatchContext,
): QueryPlan<ActionItem> => {
  const status = f.status ?? 'open';
  const checks = actionChecks(f, ctx);
  const inQuery = new Set<CheckKey>(['status']);
  const where: QueryClause[] = [];

  if (f.scope) {
    where.push({
      field: f.subUnits === false ? 'unitIds' : 'scopeIds',
      op: 'array-contains',
      value: f.scope,
    });
    inQuery.add('scope');
  }
  if (f.mine) {
    where.push({ field: 'ownerId', op: '==', value: ctx.staffId ?? '' });
    inQuery.add('mine');
  } else if (f.ownerIds?.length === 1) {
    where.push({ field: 'ownerId', op: '==', value: f.ownerIds[0] });
    inQuery.add('owners');
  }
  if (status !== 'all') where.push({ field: 'open', op: '==', value: status !== 'done' });
  if (status === 'overdue') where.push({ field: 'dueDate', op: '<', value: ctx.today });

  const left = (Object.entries(checks) as [CheckKey, Check][])
    .filter(([key]) => !inQuery.has(key))
    .map(([, check]) => check);

  return {
    where,
    orderBy: [
      status === 'done' ? { field: 'completedAt', dir: 'desc' } : { field: 'dueDate', dir: 'asc' },
    ],
    residual: residualOf(left),
    exact: left.length === 0,
  };
};
