// Staff through the staff routes: a save writes the profile, permission sets, allowances and rate rows
// in one transaction; rates are full rows on the day the browser sends; photos and teams have their own gates.
// Every test makes its own staff member, so none depends on another or on file order.
import type { Request } from 'firebase-functions/v2/https';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { LeaveAllowance, Staff, StaffHistory } from '@/types';
import type { StaffFinancialConfig, StaffLeaveAllowanceRecord } from '@/services/types';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import { allowancesQuery, staffRatesQuery } from '../../src/db/records/staff';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  ann: { uid: 'uid_ann', email: 'ann@agency.com' },
  bob: { uid: 'uid_bob', email: 'bob@agency.com' },
  teamer: { uid: 'uid_teamer', email: 'teamer@agency.com' },
};

// Emails the fake Auth already holds a sign-in for.
const EXISTING_SIGN_INS = new Set(['taken@agency.com']);

vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: (token: string) => {
      const account = TOKENS[token];
      return account ? Promise.resolve(account) : Promise.reject(new Error('bad token'));
    },
    createUser: ({ email }: { email: string }) =>
      EXISTING_SIGN_INS.has(email)
        ? Promise.reject(Object.assign(new Error('exists'), { code: 'auth/email-already-exists' }))
        : Promise.resolve({ uid: `uid_${email}` }),
  }),
}));

let db: Db;
let close: () => Promise<void>;
let teamId: string;

const photo = (name: string) =>
  `https://firebasestorage.googleapis.com/v0/b/test.appspot.com/o/profile_pictures%2F${name}?alt=media`;

beforeAll(async () => {
  vi.stubEnv('STORAGE_BUCKET', 'test.appspot.com');
  ({ db, close } = await freshDb());
  await seedSample(db);
  await db.insert(t.permission).values([
    {
      id: 'perm_avatar',
      name: 'Photo only',
      access: { my_data: { enabled: true, actions: { view: true, edit_avatar: true } } },
    },
    {
      id: 'perm_teams',
      name: 'Team manager',
      access: { admin: { enabled: true, actions: { view: true, manage_teams: true } } },
    },
  ]);
  await db.insert(t.staff).values([
    { id: 'st_ann', fullName: 'Ann Photo', email: 'ann@agency.com' },
    { id: 'st_bob', fullName: 'Bob Photo', email: 'bob@agency.com' },
    { id: 'st_teamer', fullName: 'Tina Teams', email: 'teamer@agency.com' },
  ]);
  await db.insert(t.staffPermission).values([
    { staffId: 'st_ann', permissionId: 'perm_avatar' },
    { staffId: 'st_bob', permissionId: 'perm_avatar' },
    { staffId: 'st_teamer', permissionId: 'perm_teams' },
  ]);
  const [team] = await db.select().from(t.team).limit(1);
  if (!team) throw new Error('sample data has no team');
  teamId = team.id;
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

const START = '2026-02-02';
const BASE: StaffFinancialConfig = { hourlyRate: 40, weeklyCapacity: 37.5, targetUtilization: 0.8 };
const ALLOWANCE: LeaveAllowance = { year: 2026, base: 200, brought: 8, sold: 0, carryOver: 0 };

let counter = 0;
const member = (overrides: Partial<Staff> = {}): Staff => {
  counter += 1;
  return {
    id: `st_new${counter}`,
    fullName: 'New Starter',
    email: `new${counter}@agency.com`,
    teamId: '',
    officeId: '',
    jobTitle: 'Designer',
    workingDays: [1, 2, 3, 4, 5],
    startDate: START,
    permissionIds: ['perm_avatar'],
    leaveAllowances: [ALLOWANCE],
    ...overrides,
  };
};

const save = (
  method: 'POST' | 'PUT',
  staff: Staff,
  effectiveDate: string,
  config: StaffFinancialConfig = BASE,
  token = 'ron',
) =>
  call(
    method,
    method === 'POST' ? '/staff' : `/staff/${staff.id}`,
    { staff, config, effectiveDate },
    token,
  );

/** Creates a fresh staff member on the base rate and returns it. */
const created = async (overrides: Partial<Staff> = {}): Promise<Staff> => {
  const staff = member(overrides);
  const reply = await save('POST', staff, '2026-12-02');
  expect(reply.status, JSON.stringify(reply.body)).toBe(200);
  return staff;
};

const ratesOf = async (staffId: string): Promise<StaffHistory[]> =>
  (
    (await call('GET', '/staff/rates', undefined, 'ron', { staffId })).body as {
      rates: StaffHistory[];
    }
  ).rates;

const allowancesOf = async (staffId: string): Promise<StaffLeaveAllowanceRecord[]> =>
  (
    (await call('GET', '/staff/allowances', undefined, 'ron', { staffId })).body as {
      allowances: StaffLeaveAllowanceRecord[];
    }
  ).allowances;

const permissionsOf = async (staffId: string): Promise<string[]> =>
  (await db.select().from(t.staffPermission).where(eq(t.staffPermission.staffId, staffId))).map(
    (l) => l.permissionId,
  );

const rowOf = async (staffId: string) =>
  (await db.select().from(t.staff).where(eq(t.staff.id, staffId)))[0];

describe('creating staff', () => {
  it('creates a staff member with permissions, allowances and a starting rate', async () => {
    const staff = member();
    const reply = await save('POST', staff, '2026-12-02');
    expect(reply.status, JSON.stringify(reply.body)).toBe(200);
    expect((reply.body as { staff: Staff }).staff).toMatchObject({
      id: staff.id,
      permissionIds: ['perm_avatar'],
      teamId: '',
    });
    expect(await allowancesOf(staff.id)).toEqual([{ staffId: staff.id, ...ALLOWANCE }]);
    const [rate, ...rest] = await ratesOf(staff.id);
    expect(rest).toEqual([]);
    expect(rate).toMatchObject({ effectiveDate: START, ...BASE });
    const listed = ((await call('GET', '/staff')).body as { staff: Staff[] }).staff;
    expect(listed.map((s) => s.id)).toContain(staff.id);
  });

  it('answers 409 for a duplicate email and writes nothing', async () => {
    const first = await created();
    const second = member({ email: first.email });
    const reply = await save('POST', second, '2026-12-02');
    expect(reply.status).toBe(409);
    expect(await rowOf(second.id)).toBeUndefined();
    expect(await ratesOf(second.id)).toEqual([]);
  });

  it('rolls everything back when a permission set does not exist', async () => {
    const staff = member({ permissionIds: ['perm_missing'] });
    expect((await save('POST', staff, '2026-12-02')).status).toBe(409);
    expect(await rowOf(staff.id)).toBeUndefined();
    expect(await allowancesOf(staff.id)).toEqual([]);
    expect(await ratesOf(staff.id)).toEqual([]);
  });
});

describe('creating staff with a sign-in', () => {
  const createWith = (staff: Staff, password: string) =>
    call('POST', '/staff', { staff, config: BASE, effectiveDate: '2026-12-02', password });

  it('creates the sign-in and links it to the new row', async () => {
    const staff = member();

    const reply = await createWith(staff, 'first-pass');

    expect(reply.status, JSON.stringify(reply.body)).toBe(200);
    expect((reply.body as { signIn?: unknown }).signIn).toEqual({ status: 'created' });
    expect((await rowOf(staff.id))?.authUid).toBe(`uid_${staff.email}`);
  });

  it('leaves an existing sign-in for the email to link at its first sign-in', async () => {
    const staff = member({ email: 'taken@agency.com' });

    const reply = await createWith(staff, 'first-pass');

    expect(reply.status, JSON.stringify(reply.body)).toBe(200);
    expect((reply.body as { signIn?: unknown }).signIn).toEqual({ status: 'exists' });
    expect((await rowOf(staff.id))?.authUid).toBeNull();
  });

  it('refuses a password under 8 characters and writes nothing', async () => {
    const staff = member();

    expect((await createWith(staff, 'short')).status).toBe(400);
    expect(await rowOf(staff.id)).toBeUndefined();
  });

  it('answers without a sign-in when no password is sent', async () => {
    const staff = member();

    const reply = await save('POST', staff, '2026-12-02');

    expect(reply.body).not.toHaveProperty('signIn');
    expect((await rowOf(staff.id))?.authUid).toBeNull();
  });
});

describe('updating staff', () => {
  it('answers 404 for an unknown id and writes nothing', async () => {
    const staff = member();
    const reply = await save('PUT', staff, '2026-12-02');
    expect(reply.status).toBe(404);
    expect(await rowOf(staff.id)).toBeUndefined();
    expect(await ratesOf(staff.id)).toEqual([]);
  });

  it('an update with an unchanged config writes no rate row', async () => {
    const staff = await created();
    const reply = await save('PUT', { ...staff, jobTitle: 'Senior Designer' }, '2026-12-02');
    expect(reply.status).toBe(200);
    expect(await ratesOf(staff.id)).toHaveLength(1);
    expect((await rowOf(staff.id))?.jobTitle).toBe('Senior Designer');
  });

  it('an update with a new hourly rate writes one full row on the sent effectiveDate', async () => {
    const staff = await created();
    await save('PUT', staff, '2026-03-30', { ...BASE, hourlyRate: 55 });
    const rates = await ratesOf(staff.id);
    expect(rates).toHaveLength(2);
    expect(rates[1]).toMatchObject({
      staffId: staff.id,
      effectiveDate: '2026-03-30',
      hourlyRate: 55,
      weeklyCapacity: 37.5,
      targetUtilization: 0.8,
    });
  });

  it('a change to only the weekly capacity writes a full row', async () => {
    const staff = await created();
    await save('PUT', staff, '2026-03-30', { ...BASE, weeklyCapacity: 30 });
    const rates = await ratesOf(staff.id);
    expect(rates).toHaveLength(2);
    expect(rates[1]).toMatchObject({ hourlyRate: 40, weeklyCapacity: 30, targetUtilization: 0.8 });
  });

  it('a change to only the target utilisation writes a full row', async () => {
    const staff = await created();
    await save('PUT', staff, '2026-03-30', { ...BASE, targetUtilization: 0.6 });
    const rates = await ratesOf(staff.id);
    expect(rates).toHaveLength(2);
    expect(rates[1]).toMatchObject({
      hourlyRate: 40,
      weeklyCapacity: 37.5,
      targetUtilization: 0.6,
    });
  });

  it('a second change on the same date updates that row', async () => {
    const staff = await created();
    await save('PUT', staff, '2026-03-30', { ...BASE, hourlyRate: 55 });
    await save('PUT', staff, '2026-03-30', { ...BASE, hourlyRate: 60, weeklyCapacity: 30 });
    const rates = await ratesOf(staff.id);
    expect(rates).toHaveLength(2);
    expect(rates[1]).toMatchObject({ hourlyRate: 60, weeklyCapacity: 30, targetUtilization: 0.8 });
  });

  it('changing and then reverting on the same day leaves the earlier values in force', async () => {
    const staff = await created();
    await save('PUT', staff, '2026-03-30', { ...BASE, hourlyRate: 55 });
    await save('PUT', staff, '2026-03-30', BASE);
    const rates = await ratesOf(staff.id);
    expect(rates).toHaveLength(2);
    expect(rates[1]).toMatchObject({ effectiveDate: '2026-03-30', ...BASE });
    const inForce = (await call('GET', '/staff/rates', undefined, 'ron', { staffId: staff.id }))
      .body as { rates: StaffHistory[] };
    expect(inForce.rates.at(-1)).toMatchObject(BASE);
  });

  it('a change dated before a later row inserts at the sent date and leaves the later row alone', async () => {
    const staff = await created();
    await save('PUT', staff, '2026-09-01', { ...BASE, hourlyRate: 70 });
    const [, later] = await ratesOf(staff.id);
    await save('PUT', staff, '2026-05-01', { ...BASE, hourlyRate: 50 });
    const rates = await ratesOf(staff.id);
    expect(rates.map((r) => [r.effectiveDate, r.hourlyRate])).toEqual([
      [START, 40],
      ['2026-05-01', 50],
      ['2026-09-01', 70],
    ]);
    expect(rates[2]).toEqual(later);
  });

  it("lineManagerId '' and endDate '' store null", async () => {
    const staff = await created();
    await save('PUT', { ...staff, lineManagerId: '', endDate: '' }, '2026-12-02');
    const row = await rowOf(staff.id);
    expect(row?.lineManagerId).toBeNull();
    expect(row?.endDate).toBeNull();
    expect(row?.teamId).toBeNull();
  });

  it('replaces permission sets and upserts an allowance by year', async () => {
    const staff = await created();
    await save('PUT', { ...staff, permissionIds: [] }, '2026-12-02');
    expect(await permissionsOf(staff.id)).toEqual([]);

    const allowance: LeaveAllowance = { year: 2026, base: 210, brought: 0, sold: 2, carryOver: 1 };
    expect(await call('PUT', `/staff/${staff.id}/allowances/2026`, { allowance })).toMatchObject({
      status: 204,
    });
    const rows = await db
      .select()
      .from(t.leaveAllowance)
      .where(eq(t.leaveAllowance.staffId, staff.id))
      .orderBy(asc(t.leaveAllowance.year));
    expect(rows).toEqual([{ staffId: staff.id, ...allowance }]);
    expect((await call('PUT', `/staff/${staff.id}/allowances/2027`, { allowance })).status).toBe(
      400,
    );
  });

  it('an update without permissionIds or leaveAllowances leaves both alone', async () => {
    const staff = await created();
    const { permissionIds: _p, leaveAllowances: _l, ...bare } = staff;
    const reply = await save('PUT', { ...bare, jobTitle: 'Lead' }, '2026-12-02');
    expect(reply.status, JSON.stringify(reply.body)).toBe(200);
    expect(await permissionsOf(staff.id)).toEqual(['perm_avatar']);
    expect(await allowancesOf(staff.id)).toEqual([{ staffId: staff.id, ...ALLOWANCE }]);
    expect((await rowOf(staff.id))?.jobTitle).toBe('Lead');
  });

  it('rolls everything back when a permission set does not exist', async () => {
    const staff = await created();
    const before = await rowOf(staff.id);
    const reply = await save(
      'PUT',
      {
        ...staff,
        jobTitle: 'Changed',
        permissionIds: ['perm_missing'],
        leaveAllowances: [{ ...ALLOWANCE, base: 999 }],
      },
      '2026-12-02',
      { ...BASE, hourlyRate: 99 },
    );
    expect(reply.status).toBe(409);
    expect(await rowOf(staff.id)).toEqual(before);
    expect(await permissionsOf(staff.id)).toEqual(['perm_avatar']);
    expect(await allowancesOf(staff.id)).toEqual([{ staffId: staff.id, ...ALLOWANCE }]);
    expect(await ratesOf(staff.id)).toHaveLength(1);
  });

  it('a staff member without admin manage_staff cannot save staff', async () => {
    const staff = await created();
    expect(
      (await save('PUT', { ...staff, jobTitle: 'Nope' }, '2026-12-02', BASE, 'ann')).status,
    ).toBe(403);
    expect((await rowOf(staff.id))?.jobTitle).toBe('Designer');
  });
});

describe('avatar, team and archive', () => {
  it("editing only my own avatar is allowed; another staff member's is 403", async () => {
    const own = await call('PUT', '/staff/st_ann/avatar', { avatarUrl: photo('a') }, 'ann');
    expect(own.status).toBe(204);
    const other = await call(
      'PUT',
      '/staff/st_bob/avatar',
      { avatarUrl: photo('b') },
      'ann',
    );
    expect(other.status).toBe(403);
    expect((await rowOf('st_bob'))?.avatarUrl).toBeNull();
    const byManager = await call('PUT', '/staff/st_bob/avatar', { avatarUrl: photo('c') });
    expect(byManager.status).toBe(204);
    expect((await rowOf('st_bob'))?.avatarUrl).toBe(photo('c'));
  });

  it.each([
    'https://evil.example/a.png',
    'https://firebasestorage.googleapis.com/v0/b/other.appspot.com/o/profile_pictures%2Fa',
    'https://firebasestorage.googleapis.com/v0/b/testxappspot.com/o/profile_pictures%2Fa',
    'https://firebasestorage.googleapis.com/v0/b/test.appspot.com/o/elsewhere%2Fa',
    'https://firebasestorage.googleapis.com/v0/b/test.appspot.com/o/profile_pictures%2F..%2Fa',
    'http://firebasestorage.googleapis.com/v0/b/test.appspot.com/o/profile_pictures%2Fa',
    'not a url',
  ])('refuses the photo address %s', async (avatarUrl) => {
    const staff = await created();
    expect((await call('PUT', `/staff/${staff.id}/avatar`, { avatarUrl })).status).toBe(400);
    expect((await save('PUT', { ...staff, avatarUrl }, '2026-12-02')).status).toBe(400);
    expect((await rowOf(staff.id))?.avatarUrl).toBeNull();
  });

  it('a profile save keeps a photo address stored before the check', async () => {
    const staff = await created();
    const avatarUrl = 'https://old.example/a.png';
    await db.update(t.staff).set({ avatarUrl }).where(eq(t.staff.id, staff.id));
    expect((await save('PUT', { ...staff, avatarUrl }, '2026-12-02')).status).toBe(200);
  });

  it('a team manager can move staff between teams but cannot save the profile', async () => {
    const staff = await created({ jobTitle: 'Keeper' });
    const moved = await call('PUT', `/staff/${staff.id}/team`, { teamId }, 'teamer');
    expect(moved.status).toBe(204);
    const row = await rowOf(staff.id);
    expect(row?.teamId).toBe(teamId);
    expect(row?.jobTitle).toBe('Keeper');
    expect(await permissionsOf(staff.id)).toEqual(['perm_avatar']);
    expect(await allowancesOf(staff.id)).toEqual([{ staffId: staff.id, ...ALLOWANCE }]);
    expect(await ratesOf(staff.id)).toHaveLength(1);

    const denied = await save('PUT', { ...staff, jobTitle: 'Nope' }, '2026-12-02', BASE, 'teamer');
    expect(denied.status).toBe(403);

    const removed = await call('PUT', `/staff/${staff.id}/team`, { teamId: '' }, 'teamer');
    expect(removed.status).toBe(204);
    expect((await rowOf(staff.id))?.teamId).toBeNull();
    expect((await call('PUT', '/staff/st_gone/team', { teamId }, 'teamer')).status).toBe(404);
    expect((await call('PUT', `/staff/${staff.id}/team`, { teamId }, 'bob')).status).toBe(403);
  });

  it('archiving sets archived and keeps the row', async () => {
    const staff = await created();
    const reply = await call('DELETE', `/staff/${staff.id}`);
    expect(reply.status).toBe(204);
    expect((await rowOf(staff.id))?.archived).toBe(true);
    expect(await ratesOf(staff.id)).toHaveLength(1);
    expect((await call('DELETE', '/staff/st_gone')).status).toBe(404);
  });
});

describe('indexes', () => {
  it('reads rates and allowances by staff through their indexes', async () => {
    await expectIndexScan(db, staffRatesQuery(db, 'st_ann').getSQL(), 'staff_rate');
    await expectIndexScan(db, allowancesQuery(db, 'st_ann').getSQL(), 'leave_allowance');
  });
});
