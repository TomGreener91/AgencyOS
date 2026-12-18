// The session route: a signed-in staff member learns who they are, every permission set and their allowances.
import type { Request } from 'firebase-functions/v2/https';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as data from '@/data/initialData';
import type { Permission, Staff } from '@/types';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  stranger: { uid: 'uid_stranger', email: 'stranger@example.com' },
  gone: { uid: 'uid_gone', email: 'gone@agency.com' },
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
  await db.insert(t.permission).values({ id: 'perm_old', name: 'Old', access: {}, archived: true });
  await db
    .insert(t.staff)
    .values({ id: 'st_gone', fullName: 'Gone', email: 'gone@agency.com', archived: true });
});
afterAll(() => close());

const callMe = async (token: string) => {
  const reply: { status?: number; body?: unknown } = {};
  await handleApiRequest(
    {
      method: 'GET',
      path: '/me',
      query: {},
      headers: { authorization: `Bearer ${token}` },
    } as unknown as Request,
    {
      status: (code) => ({
        json: (body) => {
          reply.status = code;
          reply.body = body;
        },
      }),
    },
    () => db,
  );
  return reply;
};

describe('GET /me', () => {
  it("returns the caller's staff record, every permission set and their allowances", async () => {
    const reply = await callMe('ron');
    const body = reply.body as {
      staff: Staff;
      permissions: Permission[];
      leaveAllowances: unknown[];
      features: Record<string, boolean>;
    };
    const ron = data.STAFF.find((s) => s.email === 'ron@agency.com');

    expect(reply.status).toBe(200);
    expect(body.staff.id).toBe(ron?.id);
    expect(body.staff.permissionIds).toEqual([...(ron?.permissionIds ?? [])].sort());
    expect(body.staff).not.toHaveProperty('leaveStats');
    expect(body.staff).not.toHaveProperty('leaveRequests');
    expect(body.staff).not.toHaveProperty('leaveAllowances');
    expect(body.permissions.map((p) => p.id)).toEqual(
      [...data.PERMISSIONS.map((p) => p.id), 'perm_old'].sort(),
    );
    expect(body.leaveAllowances).toEqual(ron?.leaveAllowances);
    expect(body.features).toEqual({});
    const [row] = await db
      .select()
      .from(t.staff)
      .where(eq(t.staff.id, ron?.id ?? ''));
    expect(row?.authUid).toBe('uid_ron');
  });

  it('refuses an archived staff member with the archived message', async () => {
    const reply = await callMe('gone');

    expect(reply.status).toBe(403);
    expect(reply.body).toEqual({
      error: 'Your staff account has been archived. Please contact an administrator.',
    });
  });

  it('refuses an email that is not on the staff list', async () => {
    const reply = await callMe('stranger');

    expect(reply.status).toBe(403);
    expect(reply.body).toEqual({
      error:
        'Your account is not registered as an authorized agency staff member. Please contact an administrator.',
    });
  });

  it('reads archived on a permission set', async () => {
    const reply = await callMe('ron');
    const { permissions } = reply.body as { permissions: Permission[] };

    expect(permissions.find((p) => p.id === 'perm_old')?.archived).toBe(true);
    expect(permissions.find((p) => p.id === 'perm_admin')?.archived).toBeUndefined();
  });
});
