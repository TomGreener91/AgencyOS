// Leave requests and hardware through their routes. Every test makes its own records and ids, so
// none depends on another or on file order.
import { eq } from 'drizzle-orm';
import type { Request } from 'firebase-functions/v2/https';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { HardwareItem, LeaveRequest } from '@/types';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import { hardwareQuery, leaveQuery } from '../../src/db/records/people-ops';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  ann: { uid: 'uid_ann', email: 'ann@agency.com' },
  bob: { uid: 'uid_bob', email: 'bob@agency.com' },
  hal: { uid: 'uid_hal', email: 'hal@agency.com' },
  ivy: { uid: 'uid_ivy', email: 'ivy@agency.com' },
  cat: { uid: 'uid_cat', email: 'cat@agency.com' },
  dan: { uid: 'uid_dan', email: 'dan@agency.com' },
  max: { uid: 'uid_max', email: 'max@agency.com' },
  eve: { uid: 'uid_eve', email: 'eve@agency.com' },
  kim: { uid: 'uid_kim', email: 'kim@agency.com' },
  al: { uid: 'uid_al', email: 'al@agency.com' },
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
      id: 'perm_mydata',
      name: 'My Data only',
      access: { my_data: { enabled: true, actions: { view: true } } },
    },
    {
      id: 'perm_leave',
      name: 'Leave requester',
      access: {
        my_data: { enabled: true, actions: { view: true } },
        leave: { enabled: true, actions: { view_own: true, request_own: true } },
      },
    },
    {
      id: 'perm_leave_page',
      name: 'Leave page only',
      access: { leave: { enabled: true, actions: {} } },
    },
    {
      id: 'perm_kit',
      name: 'Hardware viewer',
      access: { hardware: { enabled: true, actions: { view: true } } },
    },
    {
      id: 'perm_leave_own',
      name: 'Own leave',
      access: {
        leave: { enabled: true, actions: { view_own: true, request_own: true, edit_own: true } },
      },
    },
    {
      id: 'perm_leave_mgr',
      name: 'Line manager',
      access: {
        leave: {
          enabled: true,
          actions: { view_own: true, request_own: true, edit_own: true, approve_reports: true },
        },
      },
    },
    {
      id: 'perm_leave_all',
      name: 'Approves everyone',
      access: { leave: { enabled: true, actions: { approve_everyone: true } } },
    },
    {
      id: 'perm_kit_user',
      name: 'Hardware borrower',
      access: { hardware: { enabled: true, actions: { checkout: true, checkin: true } } },
    },
    {
      id: 'perm_kit_alloc',
      name: 'Hardware allocator',
      access: { hardware: { enabled: true, actions: { allocate: true } } },
    },
  ]);
  await db.insert(t.staff).values([
    { id: 'st_ann', fullName: 'Ann Data', email: 'ann@agency.com' },
    { id: 'st_bob', fullName: 'Bob Leave', email: 'bob@agency.com' },
    { id: 'st_hal', fullName: 'Hal Kit', email: 'hal@agency.com' },
    { id: 'st_ivy', fullName: 'Ivy Page', email: 'ivy@agency.com' },
    { id: 'st_max', fullName: 'Max Manager', email: 'max@agency.com' },
    { id: 'st_eve', fullName: 'Eve Everyone', email: 'eve@agency.com' },
    { id: 'st_dan', fullName: 'Dan Other', email: 'dan@agency.com' },
    { id: 'st_kim', fullName: 'Kim Borrower', email: 'kim@agency.com' },
    { id: 'st_al', fullName: 'Al Allocator', email: 'al@agency.com' },
  ]);
  await db.insert(t.staff).values({
    id: 'st_cat',
    fullName: 'Cat Report',
    email: 'cat@agency.com',
    lineManagerId: 'st_max',
  });
  await db.insert(t.staffPermission).values([
    { staffId: 'st_ann', permissionId: 'perm_mydata' },
    { staffId: 'st_bob', permissionId: 'perm_leave' },
    { staffId: 'st_hal', permissionId: 'perm_kit' },
    { staffId: 'st_ivy', permissionId: 'perm_leave_page' },
    { staffId: 'st_cat', permissionId: 'perm_leave_own' },
    { staffId: 'st_dan', permissionId: 'perm_leave_own' },
    { staffId: 'st_max', permissionId: 'perm_leave_mgr' },
    { staffId: 'st_eve', permissionId: 'perm_leave_all' },
    { staffId: 'st_kim', permissionId: 'perm_kit_user' },
    { staffId: 'st_al', permissionId: 'perm_kit_alloc' },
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

const leave = (overrides: Partial<LeaveRequest> = {}): LeaveRequest => ({
  id: nextId('lv'),
  staffId: 'st_bob',
  startDate: '2026-07-06',
  endDate: '2026-07-07',
  totalHours: 15,
  leaveType: 'Annual',
  status: 'Pending',
  ...overrides,
});

const kit = (overrides: Partial<HardwareItem> = {}): HardwareItem => ({
  id: nextId('hw'),
  name: 'Test laptop',
  serialNumber: nextId('SN'),
  type: 'Laptop',
  officeId: 'off_lon',
  condition: 'Good',
  ...overrides,
});

const leaveOf = async (staffId: string, token = 'ron'): Promise<LeaveRequest[]> =>
  (
    (await call('GET', '/leave/requests', undefined, token, { staffId })).body as {
      requests: LeaveRequest[];
    }
  ).requests;

const hardwareOf = async (query: Record<string, string> = {}): Promise<HardwareItem[]> =>
  ((await call('GET', '/hardware', undefined, 'ron', query)).body as { hardware: HardwareItem[] })
    .hardware;

describe('leave requests', () => {
  it('creates, approves and lists a request exactly as the app holds it', async () => {
    const request = leave({ staffId: 'st_ann' });
    const created = await call('POST', '/leave/requests', { request });
    expect(created.status, JSON.stringify(created.body)).toBe(200);
    expect(created.body).toEqual({ request });

    const approved = { ...request, status: 'Approved' as const, totalHours: 7.5 };
    const updated = await call('PUT', `/leave/requests/${request.id}`, { request: approved });
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(await leaveOf('st_ann')).toEqual([approved]);
  });

  it('lists everyone requests when no staff member is named', async () => {
    const request = leave();
    await call('POST', '/leave/requests', { request });
    const reply = await call('GET', '/leave/requests');
    expect((reply.body as { requests: LeaveRequest[] }).requests).toContainEqual(request);
  });

  it('a leave request for an unknown staff member answers 409', async () => {
    const reply = await call('POST', '/leave/requests', {
      request: leave({ staffId: 'st_nobody' }),
    });
    expect(reply.status).toBe(409);
  });

  it('updating a request that does not exist answers 404', async () => {
    const request = leave();
    const reply = await call('PUT', `/leave/requests/${request.id}`, { request });
    expect(reply.status).toBe(404);
  });

  it('deleting a leave request removes only that request', async () => {
    const keep = leave({ staffId: 'st_hal', startDate: '2026-08-03', endDate: '2026-08-03' });
    const drop = leave({ staffId: 'st_hal' });
    await call('POST', '/leave/requests', { request: keep });
    await call('POST', '/leave/requests', { request: drop });
    const reply = await call('DELETE', `/leave/requests/${drop.id}`);
    expect(reply.status).toBe(204);
    expect(await leaveOf('st_hal')).toEqual([keep]);
  });

  it('lets My Data read the caller own leave but not anyone else', async () => {
    const own = leave({ staffId: 'st_ann' });
    await call('POST', '/leave/requests', { request: own });
    expect(await leaveOf('st_ann', 'ann')).toContainEqual(own);
    const other = await call('GET', '/leave/requests', undefined, 'ann', { staffId: 'st_bob' });
    expect(other.status).toBe(403);
    expect((await call('GET', '/leave/requests', undefined, 'ann')).status).toBe(403);
  });

  it('a staff member with Leave enabled and no actions can list their own leave', async () => {
    const own = leave({ staffId: 'st_ivy' });
    await call('POST', '/leave/requests', { request: own });
    const reply = await call('GET', '/leave/requests', undefined, 'ivy', { staffId: 'st_ivy' });
    expect(reply.status, JSON.stringify(reply.body)).toBe(200);
    expect((reply.body as { requests: LeaveRequest[] }).requests).toEqual([own]);
  });

  it('refuses leave changes from someone with no leave action', async () => {
    const request = leave();
    expect((await call('POST', '/leave/requests', { request }, 'bob')).status).toBe(200);
    expect((await call('POST', '/leave/requests', { request: leave() }, 'ann')).status).toBe(403);
    const withdrawn = await call('DELETE', `/leave/requests/${request.id}`, undefined, 'ann');
    expect(withdrawn.status).toBe(403);
    expect(await leaveOf('st_bob')).toContainEqual(request);
  });
});

describe('hardware', () => {
  it('round-trips an item through check-out and check-in', async () => {
    const item = kit({ purchaseDate: '2026-01-05' });
    const created = await call('POST', '/hardware', { item });
    expect(created.status, JSON.stringify(created.body)).toBe(200);
    expect(created.body).toEqual({ item });

    const out = { ...item, assignedUserId: 'st_ann' };
    expect((await call('PUT', `/hardware/${item.id}`, { item: out })).status).toBe(200);
    expect(await hardwareOf({ staffId: 'st_ann' })).toContainEqual(out);

    const back = { ...out } as HardwareItem;
    delete back.assignedUserId;
    expect((await call('PUT', `/hardware/${item.id}`, { item: back })).status).toBe(200);
    expect(await hardwareOf({ staffId: 'st_ann' })).not.toContainEqual(back);
    expect(await hardwareOf()).toContainEqual(back);
  });

  it('stores a blank serial number as none and reads it back blank', async () => {
    const item = kit({ serialNumber: '' });
    await call('POST', '/hardware', { item });
    const [row] = await db.select().from(t.hardware).where(eq(t.hardware.id, item.id));
    expect(row?.serialNumber).toBeNull();
    expect(await hardwareOf()).toContainEqual(item);
  });

  it('an unknown office or assignee answers 409', async () => {
    const office = await call('POST', '/hardware', { item: kit({ officeId: 'off_nowhere' }) });
    expect(office.status).toBe(409);
    const assignee = await call('POST', '/hardware', {
      item: kit({ assignedUserId: 'st_nobody' }),
    });
    expect(assignee.status).toBe(409);
  });

  it('delete archives the item and keeps it listed', async () => {
    const item = kit();
    await call('POST', '/hardware', { item });
    const reply = await call('DELETE', `/hardware/${item.id}`);
    expect(reply.status).toBe(204);
    expect(await hardwareOf()).toContainEqual({ ...item, archived: true });
    expect((await call('DELETE', '/hardware/hw_missing')).status).toBe(404);
  });

  it('My Data can list only the caller own hardware', async () => {
    const mine = kit({ assignedUserId: 'st_ann' });
    const theirs = kit({ assignedUserId: 'st_bob' });
    await call('POST', '/hardware', { item: mine });
    await call('POST', '/hardware', { item: theirs });

    const own = await call('GET', '/hardware', undefined, 'ann', { staffId: 'st_ann' });
    expect(own.status).toBe(200);
    expect((own.body as { hardware: HardwareItem[] }).hardware).toContainEqual(mine);
    expect((own.body as { hardware: HardwareItem[] }).hardware).not.toContainEqual(theirs);
    const other = await call('GET', '/hardware', undefined, 'ann', { staffId: 'st_bob' });
    expect(other.status).toBe(403);
    expect((await call('GET', '/hardware', undefined, 'ann')).status).toBe(403);
  });

  it('lets a hardware viewer read everything but not change anything', async () => {
    expect((await call('GET', '/hardware', undefined, 'hal')).status).toBe(200);
    expect((await call('POST', '/hardware', { item: kit() }, 'hal')).status).toBe(403);
  });
});

const storedLeave = async (id: string): Promise<LeaveRequest | undefined> =>
  (await leaveOf('')).find((r) => r.id === id);

const seedLeave = async (overrides: Partial<LeaveRequest> = {}): Promise<LeaveRequest> => {
  const request = leave(overrides);
  const reply = await call('POST', '/leave/requests', { request });
  expect(reply.status, JSON.stringify(reply.body)).toBe(200);
  return request;
};

const putLeave = (request: LeaveRequest, token: string) =>
  call('PUT', `/leave/requests/${request.id}`, { request }, token);

const withdraw = (request: LeaveRequest, token: string) =>
  call('DELETE', `/leave/requests/${request.id}`, undefined, token);

describe('leave row rules', () => {
  it('a requester creates, edits and withdraws their own pending request', async () => {
    const request = leave({ staffId: 'st_cat' });
    expect((await call('POST', '/leave/requests', { request }, 'cat')).status).toBe(200);
    const edited = await putLeave({ ...request, totalHours: 7.5 }, 'cat');
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    expect((await withdraw(request, 'cat')).status).toBe(204);
    expect(await storedLeave(request.id)).toBeUndefined();
  });

  it('a requester cannot create leave for someone else or create it already approved', async () => {
    const forOther = leave({ staffId: 'st_dan' });
    expect((await call('POST', '/leave/requests', { request: forOther }, 'cat')).status).toBe(403);
    const approved = leave({ staffId: 'st_cat', status: 'Approved' });
    expect((await call('POST', '/leave/requests', { request: approved }, 'cat')).status).toBe(403);
    expect(await storedLeave(forOther.id)).toBeUndefined();
    expect(await storedLeave(approved.id)).toBeUndefined();
  });

  it('a requester cannot approve their own request', async () => {
    const request = await seedLeave({ staffId: 'st_cat' });
    expect((await putLeave({ ...request, status: 'Approved' }, 'cat')).status).toBe(403);
    expect((await storedLeave(request.id))?.status).toBe('Pending');
  });

  it("a requester cannot edit or withdraw someone else's request", async () => {
    const request = await seedLeave({ staffId: 'st_dan' });
    expect((await putLeave({ ...request, totalHours: 1 }, 'cat')).status).toBe(403);
    expect((await withdraw(request, 'cat')).status).toBe(403);
    expect(await storedLeave(request.id)).toEqual(request);
  });

  it('a requester cannot edit, withdraw or re-post their own request once it is approved', async () => {
    const request = await seedLeave({ staffId: 'st_cat', status: 'Approved' });
    expect((await putLeave({ ...request, totalHours: 1 }, 'cat')).status).toBe(403);
    expect((await withdraw(request, 'cat')).status).toBe(403);
    const repost = { ...request, status: 'Pending' as const };
    expect((await call('POST', '/leave/requests', { request: repost }, 'cat')).status).toBe(403);
    expect(await storedLeave(request.id)).toEqual(request);
  });

  it("a line manager approves a report's request but not anyone else's", async () => {
    const report = await seedLeave({ staffId: 'st_cat' });
    const ok = await putLeave({ ...report, status: 'Approved' }, 'max');
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await storedLeave(report.id))?.status).toBe('Approved');

    const other = await seedLeave({ staffId: 'st_dan' });
    expect((await putLeave({ ...other, status: 'Approved' }, 'max')).status).toBe(403);
    expect((await storedLeave(other.id))?.status).toBe('Pending');
  });

  it('a reviewer cannot change the dates or hours while approving', async () => {
    const report = await seedLeave({ staffId: 'st_cat' });
    expect((await putLeave({ ...report, status: 'Approved', totalHours: 1 }, 'max')).status).toBe(
      403,
    );
    expect(await storedLeave(report.id)).toEqual(report);
  });

  it('a manager cannot approve their own request; approve-everyone can', async () => {
    const own = await seedLeave({ staffId: 'st_max' });
    const approved = { ...own, status: 'Approved' as const };
    expect((await putLeave(approved, 'max')).status).toBe(403);
    const byEve = await putLeave(approved, 'eve');
    expect(byEve.status, JSON.stringify(byEve.body)).toBe(200);
  });

  it('a request that is already decided cannot be reviewed again', async () => {
    const request = await seedLeave({ staffId: 'st_dan', status: 'Approved' });
    expect((await putLeave({ ...request, status: 'Rejected' }, 'eve')).status).toBe(403);
  });

  it('approve-everyone may create leave for someone else', async () => {
    const reply = await call(
      'POST',
      '/leave/requests',
      { request: leave({ staffId: 'st_dan' }) },
      'eve',
    );
    expect(reply.status, JSON.stringify(reply.body)).toBe(200);
  });

  it('an update cannot move a request to another staff member', async () => {
    const request = await seedLeave({ staffId: 'st_dan' });
    expect((await putLeave({ ...request, staffId: 'st_cat' }, 'ron')).status).toBe(409);
    expect(await storedLeave(request.id)).toEqual(request);
  });

  it("a create that reuses another staff member's request id answers 409", async () => {
    const request = await seedLeave({ staffId: 'st_dan' });
    const stolen = { ...request, staffId: 'st_cat', totalHours: 1 };
    expect((await call('POST', '/leave/requests', { request: stolen }, 'cat')).status).toBe(409);
    expect((await call('POST', '/leave/requests', { request: stolen })).status).toBe(409);
    expect(await storedLeave(request.id)).toEqual(request);
  });

  it("own-leave actions read only the caller's own leave; managers read everyone's", async () => {
    const list = (token: string, query: Record<string, string> = {}) =>
      call('GET', '/leave/requests', undefined, token, query);
    expect((await list('cat')).status).toBe(403);
    expect((await list('bob')).status).toBe(403);
    expect((await list('cat', { staffId: 'st_dan' })).status).toBe(403);
    expect((await list('cat', { staffId: 'st_cat' })).status).toBe(200);
    expect((await list('max')).status).toBe(200);
    expect((await list('eve')).status).toBe(200);
  });
});

const seedKit = async (overrides: Partial<HardwareItem> = {}): Promise<HardwareItem> => {
  const item = kit(overrides);
  const reply = await call('POST', '/hardware', { item });
  expect(reply.status, JSON.stringify(reply.body)).toBe(200);
  return item;
};

const storedKit = async (id: string): Promise<HardwareItem | undefined> =>
  (await hardwareOf()).find((h) => h.id === id);

const putKit = (item: HardwareItem, token: string) =>
  call('PUT', `/hardware/${item.id}`, { item }, token);

const unassigned = (item: HardwareItem, officeId = item.officeId): HardwareItem => {
  const back = { ...item, officeId };
  delete back.assignedUserId;
  return back;
};

describe('hardware row rules', () => {
  it('a borrower checks an available item out to themselves and back in to another office', async () => {
    const item = await seedKit();
    const out = { ...item, assignedUserId: 'st_kim' };
    const checkedOut = await putKit(out, 'kim');
    expect(checkedOut.status, JSON.stringify(checkedOut.body)).toBe(200);
    const back = unassigned(out, 'off_man');
    const checkedIn = await putKit(back, 'kim');
    expect(checkedIn.status, JSON.stringify(checkedIn.body)).toBe(200);
    expect(await storedKit(item.id)).toEqual(back);
  });

  it('a borrower cannot check an item out to someone else or take one already out', async () => {
    const item = await seedKit();
    expect((await putKit({ ...item, assignedUserId: 'st_dan' }, 'kim')).status).toBe(403);
    const taken = await seedKit({ assignedUserId: 'st_dan' });
    expect((await putKit({ ...taken, assignedUserId: 'st_kim' }, 'kim')).status).toBe(403);
    expect(await storedKit(taken.id)).toEqual(taken);
  });

  it("a borrower cannot check in someone else's item", async () => {
    const item = await seedKit({ assignedUserId: 'st_dan' });
    expect((await putKit(unassigned(item), 'kim')).status).toBe(403);
    expect(await storedKit(item.id)).toEqual(item);
  });

  it('a borrower cannot rewrite, archive, create or delete an item', async () => {
    const item = await seedKit();
    const renamed = { ...item, assignedUserId: 'st_kim', name: 'Mine now' };
    expect((await putKit(renamed, 'kim')).status).toBe(403);
    expect((await putKit({ ...item, condition: 'Poor' }, 'kim')).status).toBe(403);
    expect((await putKit({ ...item, archived: true }, 'kim')).status).toBe(403);
    expect((await putKit({ ...item, officeId: 'off_man' }, 'kim')).status).toBe(403);
    expect((await call('DELETE', `/hardware/${item.id}`, undefined, 'kim')).status).toBe(403);
    const replaced = { ...item, name: 'Replaced' };
    expect((await call('POST', '/hardware', { item: replaced }, 'kim')).status).toBe(403);
    expect(await storedKit(item.id)).toEqual(item);
  });

  it('a borrower cannot check out an archived item', async () => {
    const item = await seedKit({ archived: true });
    expect((await putKit({ ...item, assignedUserId: 'st_kim' }, 'kim')).status).toBe(403);
  });

  it("an allocator assigns an item to anyone and checks in anyone's, but cannot rewrite it", async () => {
    const item = await seedKit();
    const out = { ...item, assignedUserId: 'st_dan' };
    const assigned = await putKit(out, 'al');
    expect(assigned.status, JSON.stringify(assigned.body)).toBe(200);
    expect((await putKit(unassigned(out), 'al')).status).toBe(200);
    expect((await putKit({ ...item, name: 'Renamed' }, 'al')).status).toBe(403);
  });
});

describe('indexes', () => {
  it('reads leave by staff and hardware by assignee through their indexes', async () => {
    await expectIndexScan(db, leaveQuery(db, 'st_ann').getSQL(), 'leave_request');
    await expectIndexScan(db, hardwareQuery(db, 'st_ann').getSQL(), 'hardware');
  });
});
