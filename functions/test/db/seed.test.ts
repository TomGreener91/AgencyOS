import { eq, is, sql } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as data from '@/data/initialData';
import type { Db } from '../../src/db/client';
import * as t from '../../src/db/schema';
import { SeedRefusedError, seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await freshDb());
});
afterAll(() => close());

describe('seedSample', () => {
  it('loads every sample record, with every reference resolving', async () => {
    const counts = await seedSample(db);

    expect(counts).toMatchObject({
      organisation: data.ORGANISATIONS.length,
      person: data.PEOPLE.length,
      touchpoint: data.TOUCHPOINTS.length,
      action: data.ACTIONS.length,
      project: data.PROJECTS.length,
    });
  });

  it('loads every sample record of every module', async () => {
    const counts = await seedSample(db);

    expect(counts).toMatchObject({
      team: data.TEAMS.length,
      office: data.OFFICES.length,
      role: data.ROLES.length,
      leave_request: data.LEAVE_REQUESTS.length,
      leave_allowance: data.STAFF.flatMap((s) => s.leaveAllowances ?? []).length,
      hardware: data.HARDWARE.length,
      quote_group: new Set(data.QUOTES.map((q) => q.quoteGroupId)).size,
      quote_version: data.QUOTES.length,
      quote_template: data.QUOTE_TEMPLATES.length,
      project_expense: data.PROJECT_EXPENSES.length,
      staff_rate: data.STAFF_HISTORY.length,
      staff: data.STAFF.length,
      permission: data.PERMISSIONS.length,
      sector: data.SECTORS.length,
      region: data.REGIONS.length,
      allocation: data.ALLOCATIONS.length,
      timesheet: data.TIMESHEETS.length,
      project_tag: data.PROJECTS.flatMap((p) => p.tagIds ?? []).length,
    });
  });

  it("keeps a quote version's content as one snapshot", async () => {
    await seedSample(db);
    const source = data.QUOTES.find((q) => (q.sections?.length ?? 0) > 0 && q.items.length > 0);
    if (!source) throw new Error('No sample quote with sections and items.');

    const [row] = await db.select().from(t.quoteVersion).where(eq(t.quoteVersion.id, source.id));

    expect(row?.groupId).toBe(source.quoteGroupId);
    expect(row?.version).toBe(source.version);
    expect(row?.content).toEqual({
      sections: source.sections ?? [],
      items: source.items,
      percentageItems: source.percentageItems,
      expenses: source.expenses,
      config: source.config,
    });
  });

  it('can run again over its own data', async () => {
    const counts = await seedSample(db);
    expect(counts.person).toBe(data.PEOPLE.length);
  });

  it('leaves exactly the seed rows when reseeding over data created since the last seed', async () => {
    const seeded = await seedSample(db);
    const countOf = async (): Promise<Record<string, number>> => {
      const tables = Object.values(t as Record<string, unknown>).filter(
        (v): v is PgTable => typeof v === 'object' && v !== null && is(v, PgTable),
      );
      const counts: Record<string, number> = {};
      for (const table of tables) {
        const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(table);
        counts[getTableConfig(table).name] = row?.n ?? 0;
      }
      return counts;
    };
    const baseline = await countOf();

    const [project] = await db.select().from(t.project).limit(1);
    const [member] = await db.select().from(t.staff).limit(1);
    const [organisation] = await db.select().from(t.organisation).limit(1);
    const [version] = await db.select().from(t.quoteVersion).limit(1);
    const [allocation] = await db.select().from(t.allocation).limit(1);
    const [person] = await db.select().from(t.person).limit(1);
    if (!project || !member || !organisation || !version || !allocation || !person) {
      throw new Error('No seed rows.');
    }
    await db.insert(t.staff).values({
      id: 'extra-staff',
      fullName: 'Extra',
      email: 'extra@example.test',
      lineManagerId: member.id,
    });
    await db
      .insert(t.project)
      .values({ ...project, id: 'extra-project', leadStaffId: 'extra-staff' });
    await db.insert(t.allocation).values({
      ...allocation,
      id: 'extra-allocation',
      projectId: 'extra-project',
      staffId: 'extra-staff',
    });
    await db.insert(t.timesheet).values({
      id: 'extra-timesheet',
      projectId: 'extra-project',
      staffId: 'extra-staff',
      date: '2026-01-05',
      hoursLogged: 2,
    });
    await db.insert(t.quoteGroup).values({ id: 'extra-group', projectId: 'extra-project' });
    await db
      .insert(t.quoteVersion)
      .values({ ...version, id: 'extra-version', groupId: 'extra-group' });
    await db.insert(t.person).values({ ...person, id: 'extra-person', ownerId: 'extra-staff' });

    expect(await countOf()).not.toEqual(baseline);
    const reseeded = await seedSample(db);

    expect(reseeded).toEqual(seeded);
    expect(await countOf()).toEqual(baseline);
    expect(await db.select().from(t.staff).where(eq(t.staff.id, 'extra-staff'))).toEqual([]);
  });
});

describe('seedSample on a database that is not sample data', () => {
  it('refuses to empty it, and leaves it as it was', async () => {
    await seedSample(db);
    await db.delete(t.sampleData);
    const [before] = await db.select({ n: sql<number>`count(*)::int` }).from(t.staff);

    await expect(seedSample(db)).rejects.toBeInstanceOf(SeedRefusedError);

    const [after] = await db.select({ n: sql<number>`count(*)::int` }).from(t.staff);
    expect(after?.n).toBe(before?.n);
  });

  it('empties it when told to replace real data, and marks it as sample data', async () => {
    await db.delete(t.sampleData);

    await seedSample(db, { replaceRealData: true });

    expect(await db.select().from(t.sampleData)).toHaveLength(1);
  });

  it('seeds an empty database', async () => {
    const fresh = await freshDb();
    try {
      await seedSample(fresh.db);
      expect(await fresh.db.select().from(t.sampleData)).toHaveLength(1);
    } finally {
      await fresh.close();
    }
  });
});
