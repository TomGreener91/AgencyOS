// Allocations and timesheets through their routes. Every test makes its own ids, so none depends on
// another or on file order.
import { eq } from 'drizzle-orm';
import type { Request } from 'firebase-functions/v2/https';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Allocation } from '@/types';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import { allocationsQuery } from '../../src/db/records/delivery';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  viewer: { uid: 'uid_viewer', email: 'viewer@agency.com' },
  planner: { uid: 'uid_planner', email: 'planner@agency.com' },
  legacy: { uid: 'uid_legacy', email: 'legacy@agency.com' },
};

vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: (token: string) => {
      const account = TOKENS[token];
      return account ? Promise.resolve(account) : Promise.reject(new Error('bad token'));
    },
  }),
}));

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await freshDb());
  await seedSample(db);
  await db.insert(t.permission).values([
    {
      id: 'perm_rviewer',
      name: 'Resourcing viewer',
      access: { resources: { enabled: true, actions: { view: true } } },
    },
    {
      id: 'perm_planner',
      name: 'Planner',
      access: {
        resources: { enabled: true, actions: { view: true, manage_allocations: true } },
      },
    },
    {
      id: 'perm_legacy',
      name: 'Legacy manager',
      access: { resources: { enabled: true, actions: { view: true, manage: true } } },
    },
  ]);
  await db.insert(t.staff).values([
    { id: 'st_viewer', fullName: 'View Only', email: 'viewer@agency.com' },
    { id: 'st_planner', fullName: 'Planner', email: 'planner@agency.com' },
    { id: 'st_legacy', fullName: 'Legacy', email: 'legacy@agency.com' },
  ]);
  await db.insert(t.staffPermission).values([
    { staffId: 'st_viewer', permissionId: 'perm_rviewer' },
    { staffId: 'st_planner', permissionId: 'perm_planner' },
    { staffId: 'st_legacy', permissionId: 'perm_legacy' },
  ]);
}, 60_000);
afterAll(() => close());

const call = async (
  method: string,
  path: string,
  body?: unknown,
  token = 'ron',
  query: Record<string, string> = {},
) => {
  const reply: { status?: number; body?: unknown } = {};
  await handleApiRequest(
    {
      method,
      path,
      query,
      body,
      headers: { authorization: `Bearer ${token}` },
    } as unknown as Request,
    {
      status: (code) => ({
        json: (json) => {
          reply.status = code;
          reply.body = json;
        },
      }),
    },
    () => db,
  );
  return reply;
};

let counter = 0;
const nextId = (prefix: string): string => `${prefix}_${++counter}`;

/** Inserts a project and a staff member that no other test shares. */
const makeOwners = async (): Promise<{ projectId: string; staffId: string }> => {
  const projectId = nextId('prj_al');
  const staffId = nextId('st_al');
  await db.insert(t.project).values({
    id: projectId,
    organisationId: 'cl_tech',
    name: 'Allocation test project',
    status: 'Active',
    defaultUpliftMultiplier: 1.6,
    createdAt: '2026-03-01T09:00:00.000Z',
  });
  await db
    .insert(t.staff)
    .values({ id: staffId, fullName: 'Allocated', email: `${staffId}@agency.com` });
  return { projectId, staffId };
};

const newAllocation = (
  owners: { projectId: string; staffId: string },
  o: Partial<Allocation> = {},
) =>
  ({
    id: nextId('al_t'),
    ...owners,
    hours: 37.5,
    startDate: '2026-05-04',
    endDate: '2026-05-29',
    status: 'Provisional',
    billableType: 'Productive',
    notes: 'Build the thing',
    ...o,
  }) satisfies Allocation;

const allocationsOf = async (filter: Record<string, string> = {}): Promise<Allocation[]> =>
  (
    (await call('GET', '/allocations', undefined, 'viewer', filter)).body as {
      allocations: Allocation[];
    }
  ).allocations;

describe('allocations', () => {
  it('an allocation round-trips through create, update and delete', async () => {
    const owners = await makeOwners();
    const alloc = newAllocation(owners);

    const created = await call('POST', '/allocations', { allocation: alloc });
    expect(created.status).toBe(200);
    expect(await allocationsOf({ projectId: owners.projectId })).toEqual([alloc]);

    const { notes, ...moved } = {
      ...alloc,
      status: 'Confirmed' as const,
      billableType: 'Investment' as const,
      startDate: '2026-06-01',
      endDate: '2026-06-30',
      hours: 12.25,
    };
    expect(notes).toBeDefined();
    const updated = await call('PUT', `/allocations/${alloc.id}`, { allocation: moved });
    expect(updated.status).toBe(200);
    expect(updated.body).toEqual({ allocation: moved });
    expect(await allocationsOf({ projectId: owners.projectId })).toEqual([moved]);

    expect((await call('DELETE', `/allocations/${alloc.id}`)).status).toBe(204);
    expect(await allocationsOf({ projectId: owners.projectId })).toEqual([]);
  });

  it('posting an id that exists replaces it, and updating one that does not exist answers 404', async () => {
    const owners = await makeOwners();
    const alloc = newAllocation(owners);
    await call('POST', '/allocations', { allocation: alloc });

    await call('POST', '/allocations', { allocation: { ...alloc, hours: 8 } });
    expect(await allocationsOf({ projectId: owners.projectId })).toEqual([{ ...alloc, hours: 8 }]);

    const missing = newAllocation(owners);
    expect((await call('PUT', `/allocations/${missing.id}`, { allocation: missing })).status).toBe(
      404,
    );
    expect((await call('DELETE', `/allocations/${missing.id}`)).status).toBe(204);
  });

  it("an internal allocation with projectId '' stores null and reads back ''", async () => {
    const owners = await makeOwners();
    const alloc = newAllocation({ projectId: '', staffId: owners.staffId });

    expect((await call('POST', '/allocations', { allocation: alloc })).status).toBe(200);

    const [row] = await db.select().from(t.allocation).where(eq(t.allocation.id, alloc.id));
    expect(row?.projectId).toBeNull();
    expect(await allocationsOf({ staffId: owners.staffId })).toEqual([alloc]);
  });

  it('filters by project and by staff', async () => {
    const a = await makeOwners();
    const b = await makeOwners();
    const mine = newAllocation(a);
    const sameProjectOtherStaff = newAllocation({ projectId: a.projectId, staffId: b.staffId });
    const elsewhere = newAllocation(b);
    for (const alloc of [mine, sameProjectOtherStaff, elsewhere])
      await call('POST', '/allocations', { allocation: alloc });

    expect((await allocationsOf({ projectId: a.projectId })).map((x) => x.id)).toEqual(
      [mine.id, sameProjectOtherStaff.id].sort(),
    );
    expect((await allocationsOf({ staffId: b.staffId })).map((x) => x.id)).toEqual(
      [sameProjectOtherStaff.id, elsewhere.id].sort(),
    );
    expect(await allocationsOf({ projectId: 'prj_nothing_here' })).toEqual([]);
    expect(await allocationsOf({ projectId: a.projectId, staffId: b.staffId })).toEqual([
      sameProjectOtherStaff,
    ]);
    expect((await allocationsOf()).length).toBeGreaterThanOrEqual(3);

    const internal = newAllocation({ projectId: '', staffId: b.staffId });
    await call('POST', '/allocations', { allocation: internal });
    expect(await allocationsOf({ projectId: '', staffId: b.staffId })).toEqual([internal]);

    await expectIndexScan(db, allocationsQuery({ projectId: a.projectId }), 'allocation');
    await expectIndexScan(db, allocationsQuery({ staffId: b.staffId }), 'allocation');
  });

  it('a status or billable type outside the app values is refused with 400', async () => {
    const alloc = newAllocation(await makeOwners());

    for (const bad of [{ status: 'Maybe' }, { billableType: 'Free' }, { hours: 'ten' }]) {
      const reply = await call('POST', '/allocations', { allocation: { ...alloc, ...bad } });
      expect(reply.status).toBe(400);
    }
    expect(await allocationsOf({ staffId: alloc.staffId })).toEqual([]);
  });

  it('an allocation for a project that does not exist answers 409', async () => {
    const owners = await makeOwners();
    const alloc = newAllocation({ ...owners, projectId: 'prj_missing' });

    expect((await call('POST', '/allocations', { allocation: alloc })).status).toBe(409);
  });

  it('a staff member without manage_allocations gets 403 on POST, PUT and DELETE but may read', async () => {
    const alloc = newAllocation(await makeOwners());
    await call('POST', '/allocations', { allocation: alloc });

    expect((await call('POST', '/allocations', { allocation: alloc }, 'viewer')).status).toBe(403);
    expect(
      (await call('PUT', `/allocations/${alloc.id}`, { allocation: alloc }, 'viewer')).status,
    ).toBe(403);
    expect((await call('DELETE', `/allocations/${alloc.id}`, undefined, 'viewer')).status).toBe(
      403,
    );
    expect((await call('GET', '/allocations', undefined, 'viewer')).status).toBe(200);
    expect((await call('GET', '/timesheets', undefined, 'viewer')).status).toBe(200);
  });

  it("manage_allocations, and the legacy 'manage' action the project screen honours, may write", async () => {
    const owners = await makeOwners();
    const first = newAllocation(owners);
    const second = newAllocation(owners);

    expect((await call('POST', '/allocations', { allocation: first }, 'planner')).status).toBe(200);
    expect((await call('POST', '/allocations', { allocation: second }, 'legacy')).status).toBe(200);
    expect((await call('DELETE', `/allocations/${first.id}`, undefined, 'legacy')).status).toBe(
      204,
    );
  });
});

describe('timesheets', () => {
  it('lists every entry with dates and hours as the app holds them', async () => {
    const owners = await makeOwners();
    const entry = {
      id: nextId('ts_t'),
      ...owners,
      date: '2026-05-06',
      hoursLogged: 7.5,
    };
    await db.insert(t.timesheet).values(entry);

    const reply = await call('GET', '/timesheets', undefined, 'viewer');

    expect(reply.status).toBe(200);
    expect((reply.body as { timesheets: unknown[] }).timesheets).toContainEqual(entry);
  });
});
