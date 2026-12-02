// Teams, locations, sectors, roles and permission sets through the admin routes: each record
// round-trips, "delete" archives, a missing region is refused and only managers may save.
import type { Request } from 'firebase-functions/v2/https';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Office, Permission, Region, Sector, StaffRole, Team } from '@/types';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  viewer: { uid: 'uid_viewer', email: 'viewer@agency.com' },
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
    id: 'perm_crm_viewer',
    name: 'CRM viewer',
    access: { crm: { enabled: true, actions: { view: true } } },
  });
  await db
    .insert(t.staff)
    .values({ id: 'st_viewer', fullName: 'View Only', email: 'viewer@agency.com' });
  await db
    .insert(t.staffPermission)
    .values({ staffId: 'st_viewer', permissionId: 'perm_crm_viewer' });
});
afterAll(() => close());

const call = async (method: string, path: string, body?: unknown, token = 'ron') => {
  const reply: { status?: number; body?: unknown } = {};
  await handleApiRequest(
    {
      method,
      path,
      query: {},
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

const listOf = async <T>(path: string, key: string): Promise<T[]> =>
  ((await call('GET', path)).body as Record<string, T[]>)[key] ?? [];

describe('admin lists', () => {
  it('round-trips a team, a region, an office and a sector through PUT then GET', async () => {
    const team: Team = { id: 'team_new', name: 'Brand new' };
    const region: Region = { id: 'reg_new', name: 'Far away' };
    const office: Office = { id: 'off_new', name: 'Outpost', regionId: 'reg_new' };
    const sector: Sector = { id: 'sec_new', name: 'Space' };
    for (const [path, item] of [
      ['teams', team],
      ['regions', region],
      ['offices', office],
      ['sectors', sector],
    ] as const) {
      const saved = await call('PUT', `/admin/${path}/${item.id}`, { item });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      expect(
        (await listOf<{ id: string }>(`/admin/${path}`, path)).find((i) => i.id === item.id),
      ).toEqual(item);
    }
  });

  it('round-trips a role with its rates', async () => {
    const role: StaffRole = {
      id: 'role_new',
      roleName: 'Illustrator',
      band: 'Senior',
      hourlyRate: 75,
      dailyRate: 540,
      effectiveDate: '2026-03-01',
    };
    expect((await call('PUT', '/admin/roles/role_new', { item: role })).status).toBe(200);
    expect(
      (await listOf<StaffRole>('/admin/roles', 'roles')).find((r) => r.id === 'role_new'),
    ).toEqual(role);
    const noDaily = { ...role, dailyRate: undefined };
    await call('PUT', '/admin/roles/role_new', { item: noDaily });
    const [again] = (await listOf<StaffRole>('/admin/roles', 'roles')).filter(
      (r) => r.id === 'role_new',
    );
    expect(again).not.toHaveProperty('dailyRate');
  });

  it("a permission set's access map and archived flag round-trip", async () => {
    const permission: Permission = {
      id: 'perm_new',
      name: 'Hardware only',
      access: { hardware: { enabled: true, actions: { view: true, edit: false } } },
      archived: true,
    };
    expect((await call('POST', '/admin/permissions', { item: permission })).status).toBe(200);
    const found = (await listOf<Permission>('/admin/permissions', 'permissions')).find(
      (p) => p.id === 'perm_new',
    );
    expect(found).toEqual(permission);
  });

  it('archives instead of deleting, so a team still used by a staff member is kept', async () => {
    const [member] = await db.select().from(t.staff).where(eq(t.staff.email, 'ron@agency.com'));
    const teamId = member?.teamId;
    if (!teamId) throw new Error('sample staff member has no team');
    const reply = await call('DELETE', `/admin/teams/${teamId}`);
    expect(reply.status).toBe(204);
    const team = (await listOf<Team>('/admin/teams', 'teams')).find((x) => x.id === teamId);
    expect(team?.archived).toBe(true);
    expect((await call('DELETE', '/admin/teams/team_gone')).status).toBe(404);
  });

  it('answers 409 and saves nothing when an office points at a region that does not exist', async () => {
    const reply = await call('PUT', '/admin/offices/off_bad', {
      item: { id: 'off_bad', name: 'Nowhere', regionId: 'reg_missing' },
    });
    expect(reply.status).toBe(409);
    expect(
      (await listOf<Office>('/admin/offices', 'offices')).some((o) => o.id === 'off_bad'),
    ).toBe(false);
  });

  it('a staff member without admin manage_teams gets 403 on PUT /admin/teams/:id', async () => {
    const item: Team = { id: 'team_denied', name: 'Denied' };
    expect((await call('PUT', '/admin/teams/team_denied', { item }, 'viewer')).status).toBe(403);
    expect((await call('GET', '/admin/teams', undefined, 'viewer')).status).toBe(200);
    expect((await listOf<Team>('/admin/teams', 'teams')).some((x) => x.id === 'team_denied')).toBe(
      false,
    );
  });
});
