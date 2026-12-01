// The `crmInsights` callable (spec §6): the Insights activity figures, exact and straight from the
// source records. The read mode comes from insightsReadMode (src/utils/insightsActivity.ts): count()
// queries with no filter, one bounded read of the scope's touchpoints under a unit scope, or one
// bounded read of the matching people's activity when people filters are set.
import { HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import type { Query, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import type { ActionItem, Engagement, LevelHistoryEntry } from '@/types';
import {
  activityFromRecords,
  countedTypeIds,
  fieldCountKeys,
  insightsReadMode,
  rangeBounds,
  touchpointFigures,
  withTypeTotals,
  type InsightsActivity,
  type InsightsActivityInput,
} from '@/utils/insightsActivity';
import { requirePageAccess, type Usage } from './access';
import { db } from './admin';

// The Insights page's permission id (src/router/index.ts).
const INSIGHTS_PAGE_ID = 'crm';
/** Most documents one call reads, across its collections, before it reports `truncated`. */
export const INSIGHTS_READ_CAP = 30_000;
const READ_BATCH = 1000;
// Firestore's cap on the values one `in` or array-contains-any filter may list.
const IN_LIMIT = 30;
const MAX_IDS = 10_000;

/** Test seams: a lower read cap. */
export type InsightsOptions = { readCap?: number };

type Bounds = ReturnType<typeof rangeBounds>;

const invalid = (message: string): HttpsError => new HttpsError('invalid-argument', message);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

const dateKey = (value: unknown, name: string): string => {
  if (typeof value !== 'string' || !DATE_KEY.test(value))
    throw invalid(`${name} must be a date key.`);
  return value;
};

const idList = (value: unknown, name: string): string[] => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((v) => typeof v === 'string' && v.length > 0)) {
    throw invalid(`${name} must be a list of ids.`);
  }
  if (value.length > MAX_IDS) throw invalid(`${name} lists more than ${MAX_IDS} ids.`);
  return [...new Set(value as string[])];
};

const readInput = (data: unknown): InsightsActivityInput => {
  if (!isRecord(data) || !isRecord(data.range)) throw invalid('Expected { range, ... }.');
  const scope = data.scope;
  if (
    scope !== undefined &&
    (!isRecord(scope) || typeof scope.unitId !== 'string' || !scope.unitId)
  ) {
    throw invalid('scope must be { unitId, includeSubUnits }.');
  }
  const fields = data.fields ?? [];
  if (!Array.isArray(fields) || !fields.every((f) => isRecord(f) && typeof f.id === 'string')) {
    throw invalid('fields must be a list of { id, values }.');
  }
  return {
    range: { from: dateKey(data.range.from, 'range.from'), to: dateKey(data.range.to, 'range.to') },
    today: dateKey(data.today, 'today'),
    ...(isRecord(scope)
      ? {
          scope: {
            unitId: scope.unitId as string,
            includeSubUnits: scope.includeSubUnits !== false,
          },
        }
      : {}),
    ...(data.personIds !== undefined ? { personIds: idList(data.personIds, 'personIds') } : {}),
    scopePersonIds: idList(data.scopePersonIds, 'scopePersonIds'),
    typeIds: idList(data.typeIds, 'typeIds'),
    introductionTypeIds: idList(data.introductionTypeIds, 'introductionTypeIds'),
    staffIds: idList(data.staffIds, 'staffIds'),
    fields: (fields as Array<Record<string, unknown>>).map((f) => ({
      id: f.id as string,
      values: idList(f.values, `fields.${String(f.id)}.values`),
    })),
  };
};

const chunks = <T>(items: readonly T[], size: number): T[][] => {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size)
    result.push(items.slice(start, start + size));
  return result;
};

const sum = (values: readonly number[]): number => values.reduce((total, n) => total + n, 0);

const inRange = (query: Query, field: string, bounds: Bounds): Query =>
  query.where(field, '>=', bounds.from).where(field, '<', bounds.toExclusive);

const count = async (query: Query, usage: Usage): Promise<number> => {
  const n = (await query.count().get()).data().count;
  // An aggregation costs one read per 1,000 index entries, and at least one.
  usage.reads += 1 + Math.floor(n / 1000);
  return n;
};

// One call's read budget, shared by every bounded read it makes.
type Reader = { usage: Usage; remaining: number; truncated: boolean };

// Reads a query's documents in range, ordered by the range field, until the end or the budget runs out.
const readInRange = async <T>(
  query: Query,
  field: string,
  bounds: Bounds,
  reader: Reader,
): Promise<T[]> => {
  const ordered = inRange(query, field, bounds).orderBy(field);
  const records: T[] = [];
  let last: QueryDocumentSnapshot | undefined;
  for (;;) {
    if (reader.remaining <= 0) {
      reader.truncated = true;
      return records;
    }
    const want = Math.min(READ_BATCH, reader.remaining);
    const page = await (last ? ordered.startAfter(last) : ordered).limit(want).get();
    reader.usage.reads += Math.max(1, page.size);
    reader.remaining -= page.size;
    records.push(...page.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as T));
    if (page.size < want) return records;
    last = page.docs.at(-1);
  }
};

// Runs one read per id chunk and joins the results; the caller de-duplicates by id.
const readByIds = async <T>(
  ids: readonly string[],
  read: (chunk: string[], reader: Reader) => Promise<T[]>,
  reader: Reader,
): Promise<T[]> => (await Promise.all(chunks(ids, IN_LIMIT).map((c) => read(c, reader)))).flat();

const engagements = () => db.collection('engagements');
const actions = () => db.collection('actions');
const levelHistory = () => db.collection('levelHistory');

const scopeField = (scope: NonNullable<InsightsActivityInput['scope']>): string =>
  scope.includeSubUnits ? 'scopeIds' : 'unitIds';

const relationshipMoves = (): Query =>
  levelHistory().where('subjectType', '==', 'stakeholder').where('level', '==', 'relationship');

/** Counts every touchpoint figure with one count() each, over all touchpoints in the range. */
const countTouchpointFigures = async (
  input: InsightsActivityInput,
  bounds: Bounds,
  usage: Usage,
) => {
  const inPeriod = inRange(engagements(), 'date', bounds);
  const typeIds = countedTypeIds(input);
  const [total, typeCounts, staffCounts, fieldCounts] = await Promise.all([
    count(inPeriod, usage),
    Promise.all(typeIds.map((id) => count(inPeriod.where('typeId', '==', id), usage))),
    Promise.all(
      input.staffIds.map(async (staffId) => {
        const theirs = inPeriod.where('internalAttendeeIds', 'array-contains', staffId);
        const touchpoints = await count(theirs, usage);
        const introductions =
          touchpoints === 0
            ? 0
            : sum(
                await Promise.all(
                  chunks(input.introductionTypeIds, IN_LIMIT).map((c) =>
                    count(theirs.where('typeId', 'in', c), usage),
                  ),
                ),
              );
        return { staffId, touchpoints, introductions };
      }),
    ),
    Promise.all(
      input.fields.map(async (field) => {
        const counts = await Promise.all(
          fieldCountKeys(field).map(
            async ({ valueId, key }) =>
              [
                valueId,
                await count(inPeriod.where('fieldValueKeys', 'array-contains', key), usage),
              ] as const,
          ),
        );
        return [field.id, Object.fromEntries(counts.filter(([, n]) => n > 0))] as const;
      }),
    ),
  ]);
  const byType = Object.fromEntries(
    typeIds.map((id, i) => [id, typeCounts[i] ?? 0]).filter(([, n]) => (n as number) > 0),
  ) as Record<string, number>;
  return {
    ...withTypeTotals(total, byType, input.introductionTypeIds),
    byStaff: Object.fromEntries(
      staffCounts
        .filter((s) => s.touchpoints > 0)
        .map((s) => [s.staffId, { touchpoints: s.touchpoints, introductions: s.introductions }]),
    ),
    byField: Object.fromEntries(fieldCounts),
  };
};

/** Counts the next steps due in the range, and on time, across everything or a unit scope. */
const countSteps = async (
  input: InsightsActivityInput,
  bounds: Bounds,
  usage: Usage,
): Promise<InsightsActivity['steps']> => {
  let base: Query = actions();
  if (input.scope) base = base.where(scopeField(input.scope), 'array-contains', input.scope.unitId);
  const due = inRange(base, 'dueDate', bounds);
  const [dueCount, onTime] = await Promise.all([
    count(due, usage),
    count(due.where('completedOnTime', '==', true), usage),
  ]);
  return { due: dueCount, onTime };
};

/** Counts relationship moves up and down, across everyone or the scope's people in chunks. */
const countLevels = async (
  input: InsightsActivityInput,
  bounds: Bounds,
  usage: Usage,
): Promise<InsightsActivity['levels']> => {
  const moves = (direction: 'up' | 'down'): Promise<number> => {
    const base = inRange(
      relationshipMoves().where('direction', '==', direction),
      'changedAt',
      bounds,
    );
    if (!input.scope) return count(base, usage);
    // Each entry has one subject, so the chunk counts never overlap.
    return Promise.all(
      chunks(input.scopePersonIds ?? [], IN_LIMIT).map((c) =>
        count(base.where('subjectId', 'in', c), usage),
      ),
    ).then(sum);
  };
  const [up, down] = await Promise.all([moves('up'), moves('down')]);
  return { up, down };
};

/** Reads the matching people's touchpoints, actions and level history in the range. */
const readPeopleActivity = async (
  input: InsightsActivityInput,
  bounds: Bounds,
  reader: Reader,
): Promise<InsightsActivity> => {
  const people = input.personIds ?? [];
  const [touchpoints, steps, history] = await Promise.all([
    readByIds<Engagement>(
      people,
      (c, r) =>
        readInRange(
          engagements().where('stakeholderIds', 'array-contains-any', c),
          'date',
          bounds,
          r,
        ),
      reader,
    ),
    readByIds<ActionItem>(
      people,
      (c, r) =>
        readInRange(
          actions().where('stakeholderIds', 'array-contains-any', c),
          'dueDate',
          bounds,
          r,
        ),
      reader,
    ),
    readByIds<LevelHistoryEntry>(
      people,
      (c, r) =>
        readInRange(relationshipMoves().where('subjectId', 'in', c), 'changedAt', bounds, r),
      reader,
    ),
  ]);
  return activityFromRecords(touchpoints, steps, history, input);
};

/** Serves the Insights activity figures for the filters, to a caller with access to the page. */
export async function handleCrmInsights(
  callerEmail: string | undefined,
  data: unknown,
  opts: InsightsOptions = {},
): Promise<InsightsActivity> {
  const started = Date.now();
  const usage: Usage = { reads: 0 };
  await requirePageAccess(callerEmail, INSIGHTS_PAGE_ID, usage);
  const input = readInput(data);
  const bounds = rangeBounds(input.range);
  const mode = insightsReadMode(input);
  const reader: Reader = { usage, remaining: opts.readCap ?? INSIGHTS_READ_CAP, truncated: false };

  let activity: InsightsActivity;
  if (mode === 'readPeople') {
    activity = await readPeopleActivity(input, bounds, reader);
  } else {
    const [touchpointPart, steps, levels] = await Promise.all([
      input.scope
        ? readInRange<Engagement>(
            engagements().where(scopeField(input.scope), 'array-contains', input.scope.unitId),
            'date',
            bounds,
            reader,
          ).then((records) => touchpointFigures(records, input))
        : countTouchpointFigures(input, bounds, usage),
      countSteps(input, bounds, usage),
      countLevels(input, bounds, usage),
    ]);
    activity = { ...touchpointPart, steps, levels, truncated: false };
  }
  activity.truncated = reader.truncated;

  logger.info('[crm] crmInsights', {
    reads: usage.reads,
    ms: Date.now() - started,
    mode,
    truncated: reader.truncated,
  });
  return activity;
}
