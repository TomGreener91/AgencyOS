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
  ]);
  await db.insert(t.staff).values([
    { id: 'st_ann', fullName: 'Ann Data', email: 'ann@agency.com' },
    { id: 'st_bob', fullName: 'Bob Leave', email: 'bob@agency.com' },
    { id: 'st_hal', fullName: 'Hal Kit', email: 'hal@agency.com' },
    { id: 'st_ivy', fullName: 'Ivy Page', email: 'ivy@agency.com' },
  ]);
  await db.insert(t.staffPermission).values([
    { staffId: 'st_ann', permissionId: 'perm_mydata' },
    { staffId: 'st_bob', permissionId: 'perm_leave' },
    { staffId: 'st_hal', permissionId: 'perm_kit' },
    { staffId: 'st_ivy', permissionId: 'perm_leave_page' },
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

describe('indexes', () => {
  it('reads leave by staff and hardware by assignee through their indexes', async () => {
    await expectIndexScan(db, leaveQuery(db, 'st_ann').getSQL(), 'leave_request');
    await expectIndexScan(db, hardwareQuery(db, 'st_ann').getSQL(), 'hardware');
  });
});
