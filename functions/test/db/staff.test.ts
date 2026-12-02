// Staff through the staff routes: a save writes the profile, permission sets, allowances and rate rows
// in one transaction; rates are full rows on the day the browser sends; photos are limited to their owner.
import type { Request } from 'firebase-functions/v2/https';
import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { LeaveAllowance, Staff, StaffHistory } from '@/types';
import type { StaffLeaveAllowanceRecord } from '@/services/types';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  ann: { uid: 'uid_ann', email: 'ann@agency.com' },
  bob: { uid: 'uid_bob', email: 'bob@agency.com' },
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
  await db.insert(t.permission).values({
    id: 'perm_avatar',
    name: 'Photo only',
    access: { my_data: { enabled: true, actions: { view: true, edit_avatar: true } } },
  });
  await db.insert(t.staff).values([
    { id: 'st_ann', fullName: 'Ann Photo', email: 'ann@agency.com' },
    { id: 'st_bob', fullName: 'Bob Photo', email: 'bob@agency.com' },
  ]);
  await db.insert(t.staffPermission).values([
    { staffId: 'st_ann', permissionId: 'perm_avatar' },
    { staffId: 'st_bob', permissionId: 'perm_avatar' },
  ]);
}, 60_000);
afterAll(() => close());

const call = async (method: string, path: string, body?: unknown, token = 'ron', query = {}) => {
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

const member = (overrides: Partial<Staff> = {}): Staff => ({
  id: 'st_new',
  fullName: 'New Starter',
  email: 'new@agency.com',
  teamId: '',
  officeId: '',
  jobTitle: 'Designer',
  workingDays: [1, 2, 3, 4, 5],
  startDate: '2026-02-02',
  permissionIds: ['perm_avatar'],
  leaveAllowances: [{ year: 2026, base: 200, brought: 8, sold: 0, carryOver: 0 }],
  ...overrides,
});

const config = { hourlyRate: 40, weeklyCapacity: 37.5, targetUtilization: 0.8 };

const ratesOf = async (staffId: string): Promise<StaffHistory[]> =>
  (
    (await call('GET', '/staff/rates', undefined, 'ron', { staffId })).body as {
      rates: StaffHistory[];
    }
  ).rates;

const save = (method: 'POST' | 'PUT', staff: Staff, effectiveDate: string, next = config) =>
  call(method, method === 'POST' ? '/staff' : `/staff/${staff.id}`, {
    staff,
    config: next,
    effectiveDate,
  });

describe('staff', () => {
  it('creates a staff member with permissions, allowances and a starting rate', async () => {
    const reply = await save('POST', member(), '2026-12-02');
    expect(reply.status, JSON.stringify(reply.body)).toBe(200);
    const stored = (reply.body as { staff: Staff }).staff;
    expect(stored).toMatchObject({ id: 'st_new', permissionIds: ['perm_avatar'], teamId: '' });

    const allowances = (
      (await call('GET', '/staff/allowances', undefined, 'ron', { staffId: 'st_new' })).body as {
        allowances: StaffLeaveAllowanceRecord[];
      }
    ).allowances;
    expect(allowances).toEqual([
      { staffId: 'st_new', year: 2026, base: 200, brought: 8, sold: 0, carryOver: 0 },
    ]);

    const [rate, ...rest] = await ratesOf('st_new');
    expect(rest).toEqual([]);
    expect(rate).toMatchObject({ effectiveDate: '2026-02-02', ...config });
    expect(
      ((await call('GET', '/staff')).body as { staff: Staff[] }).staff.map((s) => s.id),
    ).toContain('st_new');
  });

  it('an update with an unchanged config writes no rate row', async () => {
    const reply = await save('PUT', member({ jobTitle: 'Senior Designer' }), '2026-12-02');
    expect(reply.status).toBe(200);
    expect(await ratesOf('st_new')).toHaveLength(1);
    const [row] = await db.select().from(t.staff).where(eq(t.staff.id, 'st_new'));
    expect(row?.jobTitle).toBe('Senior Designer');
  });

  it('an update with a new hourly rate writes one full row on the sent effectiveDate', async () => {
    const reply = await save('PUT', member(), '2026-03-30', { ...config, hourlyRate: 55 });
    expect(reply.status).toBe(200);
    const rates = await ratesOf('st_new');
    expect(rates).toHaveLength(2);
    expect(rates[1]).toMatchObject({
      staffId: 'st_new',
      effectiveDate: '2026-03-30',
      hourlyRate: 55,
      weeklyCapacity: 37.5,
      targetUtilization: 0.8,
    });
  });

  it('a second change on the same date updates that row', async () => {
    await save('PUT', member(), '2026-03-30', { ...config, hourlyRate: 60, weeklyCapacity: 30 });
    const rates = await ratesOf('st_new');
    expect(rates).toHaveLength(2);
    expect(rates[1]).toMatchObject({ hourlyRate: 60, weeklyCapacity: 30, targetUtilization: 0.8 });
  });

  it("lineManagerId '' and endDate '' store null", async () => {
    await save('PUT', member({ lineManagerId: '', endDate: '' }), '2026-12-02', {
      ...config,
      hourlyRate: 60,
      weeklyCapacity: 30,
    });
    const [row] = await db.select().from(t.staff).where(eq(t.staff.id, 'st_new'));
    expect(row?.lineManagerId).toBeNull();
    expect(row?.endDate).toBeNull();
    const [kept] = await db.select().from(t.staff).where(eq(t.staff.id, 'st_new'));
    expect(kept?.teamId).toBeNull();
  });

  it('replaces permission sets and upserts an allowance by year', async () => {
    await save('PUT', member({ permissionIds: [] }), '2026-12-02', {
      ...config,
      hourlyRate: 60,
      weeklyCapacity: 30,
    });
    const links = await db
      .select()
      .from(t.staffPermission)
      .where(eq(t.staffPermission.staffId, 'st_new'));
    expect(links).toEqual([]);

    const allowance: LeaveAllowance = { year: 2026, base: 210, brought: 0, sold: 2, carryOver: 1 };
    const reply = await call('PUT', '/staff/st_new/allowances/2026', { allowance });
    expect(reply.status).toBe(204);
    const rows = await db
      .select()
      .from(t.leaveAllowance)
      .where(eq(t.leaveAllowance.staffId, 'st_new'))
      .orderBy(asc(t.leaveAllowance.year));
    expect(rows).toEqual([{ staffId: 'st_new', ...allowance }]);
    expect((await call('PUT', '/staff/st_new/allowances/2027', { allowance })).status).toBe(400);
  });

  it("editing only my own avatar is allowed; another staff member's is 403", async () => {
    const own = await call('PUT', '/staff/st_ann/avatar', { avatarUrl: 'https://x/a.png' }, 'ann');
    expect(own.status).toBe(204);
    const other = await call(
      'PUT',
      '/staff/st_bob/avatar',
      { avatarUrl: 'https://x/b.png' },
      'ann',
    );
    expect(other.status).toBe(403);
    const [bob] = await db.select().from(t.staff).where(eq(t.staff.id, 'st_bob'));
    expect(bob?.avatarUrl).toBeNull();
    const byManager = await call('PUT', '/staff/st_bob/avatar', { avatarUrl: 'https://x/c.png' });
    expect(byManager.status).toBe(204);
  });

  it('a staff member without admin manage_staff cannot save staff', async () => {
    const denied = await call(
      'PUT',
      '/staff/st_new',
      { staff: member(), config, effectiveDate: '2026-12-02' },
      'ann',
    );
    expect(denied.status).toBe(403);
  });

  it('archiving sets archived and keeps the row', async () => {
    const reply = await call('DELETE', '/staff/st_new');
    expect(reply.status).toBe(204);
    const [row] = await db.select().from(t.staff).where(eq(t.staff.id, 'st_new'));
    expect(row?.archived).toBe(true);
    expect(await ratesOf('st_new')).toHaveLength(2);
    expect((await call('DELETE', '/staff/st_gone')).status).toBe(404);
  });

  it('reads rates and allowances by staff through their indexes', async () => {
    await expectIndexScan(
      db,
      sql`select * from staff_rate where staff_id = 'st_new' order by effective_date`,
      'staff_rate',
    );
    await expectIndexScan(
      db,
      sql`select * from leave_allowance where staff_id = 'st_new' order by year`,
      'leave_allowance',
    );
  });
});
