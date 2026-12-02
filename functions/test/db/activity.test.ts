// Activity reads must give the answers the Firestore code gave: the same scope rule
// (`scopeFieldsFor`), the same derived flags and the same order, worked out here from the seed arrays.
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as data from '@/data/initialData';
import type { ActionItem, Touchpoint } from '@/types';
import {
  ancestorIdsFrom,
  fieldAnswerIds,
  isCompletedOnTime,
  scopeFieldsFor,
  type ScopeContext,
} from '@/utils/crmDerived';
import { INSIGHTS_OVERDUE_CAP, OWN_OVERDUE_CAP, type TimelineSubject } from '@/utils/crmActivity';
import type { Db } from '../../src/db/client';
import {
  actionsForTouchpoints,
  countFieldUsage,
  countOpenOverdueActions,
  countOwnOpenActions,
  countOwnOverdueActions,
  countTimeline,
  overdueActionsQuery,
  overdueActions,
  ownOverdueActions,
  timelineIdsQuery,
  timelinePage,
  unitSubtree,
} from '../../src/db/queries/activity';
import { loadActions, loadTouchpoints } from '../../src/db/records/activity';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';

const TODAY = '2026-11-15';

// A touchpoint logged against another organisation that involves one of Riverside's people.
const CROSS: Touchpoint = {
  id: 'tp_cross',
  date: '2026-11-30',
  subject: 'Joint call',
  notes: '',
  organisationId: 'cl_tech',
  personIds: ['pp_riv_1'],
  internalAttendeeIds: [],
  externalAttendeeNames: [],
};

// Enough overdue actions to pass the Insights cap, all owned by Ron at Tech.
const EXTRA_OVERDUE: ActionItem[] = Array.from({ length: INSIGHTS_OVERDUE_CAP + 5 }, (_, i) => ({
  id: `act_extra_${String(i).padStart(3, '0')}`,
  text: `Extra ${i}`,
  dueDate: `2026-0${1 + (i % 9)}-1${i % 10}`,
  ownerId: 'st_10',
  organisationId: 'cl_tech',
  personIds: [],
  createdAt: '2026-01-05T09:00:00.000Z',
  createdBy: 'st_10',
}));

const TOUCHPOINTS = [...data.TOUCHPOINTS, CROSS];
const ACTIONS = [...data.ACTIONS, ...EXTRA_OVERDUE];

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await freshDb());
  await seedSample(db);
  await db.insert(t.touchpoint).values({
    id: CROSS.id,
    date: CROSS.date,
    subject: CROSS.subject,
    organisationId: CROSS.organisationId,
  });
  await db.insert(t.touchpointPerson).values({ touchpointId: CROSS.id, personId: 'pp_riv_1' });
  await db.insert(t.action).values(
    EXTRA_OVERDUE.map((a) => ({
      id: a.id,
      text: a.text,
      dueDate: a.dueDate,
      ownerId: a.ownerId,
      organisationId: a.organisationId ?? '',
      createdBy: a.createdBy,
      createdAt: a.createdAt,
      updatedAt: a.createdAt,
    })),
  );
});
afterAll(() => close());

// The browser's scope rule, over the seed arrays.
const people = new Map(data.PEOPLE.map((p) => [p.id, p]));
const parents = new Map(data.ORGANISATIONS.map((o) => [o.id, o.parentId]));
const scope: ScopeContext = {
  personUnit: (id) => people.get(id)?.organisationId,
  ancestorIds: (unit) => ancestorIdsFrom(parents, unit),
};

const inSubject = (
  record: { organisationId?: string; personIds?: string[] },
  subject: TimelineSubject,
): boolean => {
  if (subject.kind === 'person') return (record.personIds ?? []).includes(subject.id);
  const { unitIds, scopeIds } = scopeFieldsFor(record, scope);
  return (subject.includeSubUnits ? scopeIds : unitIds).includes(subject.id);
};

const newestFirst = (a: { date: string; id: string }, b: { date: string; id: string }) =>
  b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
const earliestFirst = (a: ActionItem, b: ActionItem) =>
  a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id);

const expectedTimeline = (subject: TimelineSubject, range?: { from: string; to: string }) =>
  TOUCHPOINTS.filter(
    (e) => inSubject(e, subject) && (!range || (e.date >= range.from && e.date <= range.to)),
  ).sort(newestFirst);

const isOverdue = (a: ActionItem) => !a.completedAt && a.dueDate < TODAY;

const pageAll = async (subject: TimelineSubject, pageSize: number) => {
  const seen: Touchpoint[] = [];
  let after: { date: string; id: string } | undefined;
  do {
    const page = await timelinePage(db, subject, { pageSize, after });
    expect(page.items.length).toBeLessThanOrEqual(pageSize);
    seen.push(...page.items);
    after = page.next;
  } while (after);
  return seen;
};

const unit = (id: string, includeSubUnits: boolean): TimelineSubject => ({
  kind: 'unit',
  id,
  includeSubUnits,
});

describe('loaders', () => {
  it('loads touchpoints as the app stored them, with whether an action is still open', async () => {
    const loaded = new Map((await loadTouchpoints(db)).map((e) => [e.id, e]));
    expect(loaded.size).toBe(TOUCHPOINTS.length);
    for (const e of data.TOUCHPOINTS) {
      const got = loaded.get(e.id);
      expect(got, e.id).toBeDefined();
      expect(got?.personIds).toEqual([...(e.personIds ?? [])].sort());
      expect(got?.internalAttendeeIds).toEqual([...e.internalAttendeeIds].sort());
      expect(got?.projectIds).toEqual([...(e.projectIds ?? [])].sort());
      expect(got?.shownProjectIds).toEqual([...(e.shownProjectIds ?? [])].sort());
      expect(got?.tagIds).toEqual([...(e.tagIds ?? [])].sort());
      expect(got?.fields ?? {}).toEqual(
        Object.fromEntries(
          Object.entries(e.fields ?? {})
            .filter(([, ids]) => ids.length > 0)
            .map(([id, ids]) => [id, [...ids].sort()]),
        ),
      );
      expect([got?.date, got?.subject, got?.organisationId]).toEqual([
        e.date,
        e.subject,
        e.organisationId,
      ]);
      expect(got?.hasOpenActions, e.id).toBe(
        data.ACTIONS.some((a) => a.touchpointId === e.id && !a.completedAt),
      );
    }
  });

  it('loads actions with their open, on-time and touchpoint subject values', async () => {
    const loaded = new Map((await loadActions(db)).map((a) => [a.id, a]));
    expect(loaded.size).toBe(ACTIONS.length);
    const subjects = new Map(TOUCHPOINTS.map((e) => [e.id, e.subject]));
    for (const a of data.ACTIONS) {
      const got = loaded.get(a.id);
      expect(got, a.id).toMatchObject({
        text: a.text,
        dueDate: a.dueDate,
        ownerId: a.ownerId,
        personIds: [...a.personIds].sort(),
        open: !a.completedAt,
        completedOnTime: isCompletedOnTime(a),
      });
      expect(got?.touchpointId).toBe(a.touchpointId);
      expect(got?.touchpointSubject).toBe(
        a.touchpointId ? subjects.get(a.touchpointId) : undefined,
      );
      expect(got?.completedAt).toBe(
        a.completedAt ? new Date(a.completedAt).toISOString() : undefined,
      );
    }
  });

  it('loads only the ids asked for', async () => {
    expect((await loadTouchpoints(db, ['tp_cross'])).map((e) => e.id)).toEqual(['tp_cross']);
    expect(await loadActions(db, [])).toEqual([]);
  });
});

describe('timelines', () => {
  it("pages a unit's timeline including sub-units and people elsewhere, newest first", async () => {
    for (const subject of [
      unit('cl_acme', true),
      unit('cl_acme_uk', true),
      unit('cl_acme_uk', false),
      unit('cl_riverside', true),
      unit('cl_riverside_flood', false),
    ]) {
      const expected = expectedTimeline(subject);
      expect(expected.length, subject.id).toBeGreaterThan(0);
      expect(
        (await pageAll(subject, 4)).map((e) => e.id),
        JSON.stringify(subject),
      ).toEqual(expected.map((e) => e.id));
    }
    expect(expectedTimeline(unit('cl_riverside_flood', false)).map((e) => e.id)).toContain(
      'tp_cross',
    );
  });

  it("pages a person's timeline with a stable cursor", async () => {
    const subject: TimelineSubject = { kind: 'person', id: 'pp_riv_1' };
    const expected = expectedTimeline(subject);
    expect(expected.length).toBeGreaterThan(2);
    expect((await pageAll(subject, 2)).map((e) => e.id)).toEqual(expected.map((e) => e.id));

    const first = await timelinePage(db, subject, { pageSize: 2 });
    const again = await timelinePage(db, subject, { pageSize: 2, after: first.next });
    expect(again.items.map((e) => e.id)).toEqual(expected.slice(2, 4).map((e) => e.id));
  });

  it('counts a timeline within a range', async () => {
    const range = { from: '2026-10-01', to: '2026-12-31' };
    for (const subject of [
      unit('cl_acme', true),
      unit('cl_acme_uk', false),
      { kind: 'person', id: 'pp_riv_1' } as const,
    ]) {
      expect(await countTimeline(db, subject)).toBe(expectedTimeline(subject).length);
      expect(await countTimeline(db, subject, range)).toBe(expectedTimeline(subject, range).length);
    }
  });

  it('ends the sub-unit query when the tree has a loop', async () => {
    const fresh = await freshDb();
    try {
      await seedSample(fresh.db);
      await fresh.db
        .update(t.organisation)
        .set({ parentId: 'cl_acme_uk_water' })
        .where(eq(t.organisation.id, 'cl_acme_uk'));

      const result: unknown = await fresh.db.execute(
        sql`select id from ${unitSubtree('cl_acme_uk')} as units(id) order by id`,
      );
      const ids = (result as { rows: Array<{ id: string }> }).rows.map((r) => r.id);
      expect(ids).toEqual([...new Set(ids)]);
      expect(ids).toContain('cl_acme_uk');
      expect(ids).toContain('cl_acme_uk_water');

      const page = await timelinePage(fresh.db, unit('cl_acme_uk', true), { pageSize: 500 });
      const pageIds = page.items.map((e) => e.id);
      expect(pageIds).toEqual([...new Set(pageIds)]);
      expect(await countTimeline(fresh.db, unit('cl_acme_uk_water', true))).toBe(pageIds.length);
    } finally {
      await fresh.close();
    }
  });
});

describe('actions', () => {
  it('lists the actions of the given touchpoints', async () => {
    const ids = data.TOUCHPOINTS.slice(0, 10).map((e) => e.id);
    const got = await actionsForTouchpoints(db, ids);
    expect(got.map((a) => a.id).sort()).toEqual(
      data.ACTIONS.filter((a) => a.touchpointId && ids.includes(a.touchpointId))
        .map((a) => a.id)
        .sort(),
    );
  });

  it('counts and lists overdue actions in a scope, earliest first, with the total beyond the cap', async () => {
    const all = ACTIONS.filter(isOverdue).sort(earliestFirst);
    expect(all.length).toBeGreaterThan(INSIGHTS_OVERDUE_CAP + 1);
    const everywhere = await overdueActions(db, TODAY);
    expect(everywhere.total).toBe(all.length);
    expect(everywhere.items.map((a) => a.id)).toEqual(
      all.slice(0, INSIGHTS_OVERDUE_CAP + 1).map((a) => a.id),
    );

    for (const s of [
      { unitId: 'cl_acme', includeSubUnits: true },
      { unitId: 'cl_acme_uk', includeSubUnits: false },
      { unitId: 'cl_riverside', includeSubUnits: true },
    ]) {
      const subject = unit(s.unitId, s.includeSubUnits);
      const expected = ACTIONS.filter((a) => isOverdue(a) && inSubject(a, subject)).sort(
        earliestFirst,
      );
      expect(await countOpenOverdueActions(db, s, TODAY)).toBe(expected.length);
      const listed = await overdueActions(db, TODAY, s);
      expect(listed.total).toBe(expected.length);
      expect(listed.items.map((a) => a.id)).toEqual(expected.map((a) => a.id));
    }
  });

  it('scopes an action with no organisation by its people only', async () => {
    const fresh = await freshDb();
    try {
      await seedSample(fresh.db);
      await fresh.db.insert(t.action).values({
        id: 'act_no_org',
        text: 'Unlinked follow-up',
        dueDate: '2026-01-02',
        ownerId: 'st_10',
        createdAt: '2026-01-01T09:00:00.000Z',
        updatedAt: '2026-01-01T09:00:00.000Z',
      });
      await fresh.db
        .insert(t.actionPerson)
        .values({ actionId: 'act_no_org', personId: 'pp_riv_1' });
      const [person] = await fresh.db
        .select({ organisationId: t.person.organisationId })
        .from(t.person)
        .where(eq(t.person.id, 'pp_riv_1'));
      const home = person?.organisationId ?? '';

      const own = await overdueActions(fresh.db, TODAY, { unitId: home, includeSubUnits: false });
      const elsewhere = await overdueActions(fresh.db, TODAY, {
        unitId: 'cl_acme',
        includeSubUnits: true,
      });
      const everywhere = await overdueActions(fresh.db, TODAY);

      expect(own.items.map((a) => a.id)).toContain('act_no_org');
      expect(elsewhere.items.map((a) => a.id)).not.toContain('act_no_org');
      expect(everywhere.items.map((a) => a.id)).toContain('act_no_org');
      expect(
        await countOpenOverdueActions(fresh.db, { unitId: home, includeSubUnits: false }, TODAY),
      ).toBe(own.total);
      const [loaded] = await loadActions(fresh.db, ['act_no_org']);
      expect(loaded).not.toHaveProperty('organisationId');
    } finally {
      await fresh.close();
    }
  });

  it("counts one staff member's open and overdue actions", async () => {
    for (const staffId of ['st_1', 'st_9', 'st_10']) {
      const own = ACTIONS.filter((a) => a.ownerId === staffId && !a.completedAt);
      const overdue = own.filter(isOverdue).sort(earliestFirst);
      expect(await countOwnOpenActions(db, staffId)).toBe(own.length);
      expect(await countOwnOverdueActions(db, staffId, TODAY)).toBe(overdue.length);
      expect((await ownOverdueActions(db, staffId, TODAY)).map((a) => a.id)).toEqual(
        overdue.slice(0, OWN_OVERDUE_CAP).map((a) => a.id),
      );
    }
  });
});

describe('countFieldUsage', () => {
  it('counts touchpoints answering a field and those with several answers', async () => {
    for (const field of data.CUSTOM_FIELDS) {
      const answered = data.TOUCHPOINTS.map((e) => fieldAnswerIds(e.fields));
      const expected = {
        records: answered.filter((a) => a.answeredFieldIds.includes(field.id)).length,
        multiValued: answered.filter((a) => a.multiValuedFieldIds.includes(field.id)).length,
      };
      expect(await countFieldUsage(db, field.id), field.id).toEqual(expected);
    }
    expect(await countFieldUsage(db, 'no_such_field')).toEqual({ records: 0, multiValued: 0 });
  });
});

describe('indexes', () => {
  it('reads a person’s timeline through touchpoint_person and touchpoint indexes', async () => {
    const query = timelineIdsQuery({ kind: 'person', id: 'pp_riv_1' });
    await expectIndexScan(db, query, 'touchpoint_person');
    await expectIndexScan(db, query, 'touchpoint');
  });

  it('reads a unit’s timeline through touchpoint and touchpoint_person indexes', async () => {
    const query = timelineIdsQuery(unit('cl_acme', true));
    await expectIndexScan(db, query, 'touchpoint');
    await expectIndexScan(db, query, 'touchpoint_person');
  });

  it('reads overdue actions through action indexes', async () => {
    await expectIndexScan(db, overdueActionsQuery(TODAY), 'action');
    await expectIndexScan(
      db,
      overdueActionsQuery(TODAY, { unitId: 'cl_acme', includeSubUnits: true }),
      'action',
    );
    await expectIndexScan(db, overdueActionsQuery(TODAY, undefined, 'st_10'), 'action');
  });

  it('reads the overdue list in due order from the open actions index, not a whole-index walk', async () => {
    const result: unknown = await db.transaction(async (tx) => {
      await tx.execute(sql`set local enable_seqscan = off`);
      return tx.execute(
        sql`explain ${overdueActionsQuery(TODAY, undefined, undefined, INSIGHTS_OVERDUE_CAP + 1)}`,
      );
    });
    const plan = (result as { rows: Array<{ 'QUERY PLAN': string }> }).rows
      .map((r) => r['QUERY PLAN'])
      .join('\n');
    expect(plan).toContain('action_open_due_date_index');
  });
});
