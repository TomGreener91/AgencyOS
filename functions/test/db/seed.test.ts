import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as data from '@/data/initialData';
import type { Db } from '../../src/db/client';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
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
});
