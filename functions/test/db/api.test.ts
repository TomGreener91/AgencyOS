import type { Request } from 'firebase-functions/v2/https';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import * as data from '@/data/initialData';
import { handleApiRequest } from '../../src/api';
import { defineRoutes, type Route } from '../../src/api/router';
import type { Db } from '../../src/db/client';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

// Sign-in tokens the fake Auth accepts, mapped to the account they prove.
const TOKENS: Record<string, { uid: string; email?: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  stranger: { uid: 'uid_stranger', email: 'stranger@example.com' },
  noCrm: { uid: 'uid_nocrm', email: 'nocrm@agency.com' },
  bindFirst: { uid: 'uid_bind', email: 'bind@agency.com' },
  bindTwin: { uid: 'uid_bind_twin', email: 'Bind@Agency.com' },
  dual: { uid: 'uid_dual', email: 'dual-a@agency.com' },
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
  await db.insert(t.permission).values({ id: 'perm_none', name: 'No CRM', access: {} });
  await db
    .insert(t.staff)
    .values({ id: 'st_nocrm', fullName: 'No Crm', email: 'nocrm@agency.com' });
  await db.insert(t.staffPermission).values({ staffId: 'st_nocrm', permissionId: 'perm_none' });
  await db.insert(t.staff).values([
    { id: 'st_bind', fullName: 'Bind', email: 'bind@agency.com' },
    { id: 'st_dual_a', fullName: 'Dual A', email: 'dual-a@agency.com' },
    { id: 'st_dual_b', fullName: 'Dual B', email: 'dual-b@agency.com', authUid: 'uid_dual' },
  ]);
});
afterAll(() => close());

const call = async (
  path: string,
  token?: string,
  query: Record<string, string> = {},
  options: { method?: string; body?: unknown; routes?: ReturnType<typeof defineRoutes> } = {},
) => {
  const reply: { status?: number; body?: unknown } = {};
  const req = {
    method: options.method ?? 'GET',
    path,
    query,
    body: options.body,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  } as unknown as Request;
  await handleApiRequest(
    req,
    {
      status: (code) => ({
        json: (body) => {
          reply.status = code;
          reply.body = body;
        },
      }),
    },
    () => db,
    options.routes,
  );
  return reply;
};

describe('api', () => {
  it('refuses a request without a sign-in token', async () => {
    expect((await call('/crm/people')).status).toBe(401);
  });

  it('refuses a token Firebase Auth rejects', async () => {
    expect((await call('/crm/people', 'forged')).status).toBe(401);
  });

  it('refuses a signed-in account that is not on the staff list', async () => {
    expect((await call('/crm/people', 'stranger')).status).toBe(403);
  });

  it('refuses staff whose permissions leave out the CRM', async () => {
    expect((await call('/crm/people', 'noCrm')).status).toBe(403);
  });

  it("'staff' access lets any staff member through whatever their permissions", async () => {
    const route: Route<undefined> = {
      method: 'GET',
      pattern: /^\/open$/,
      access: 'staff',
      run: () => Promise.resolve({ ok: true }),
    };
    const routes = defineRoutes([route]);

    expect((await call('/open', 'noCrm', {}, { routes })).status).toBe(200);
    expect((await call('/open', 'stranger', {}, { routes })).status).toBe(403);
  });

  describe('sign-in matching', () => {
    const whoAmI = defineRoutes([
      {
        method: 'GET',
        pattern: /^\/who$/,
        access: 'staff',
        run: ({ caller }) => Promise.resolve({ staffId: caller.staffId }),
      } satisfies Route<undefined>,
    ]);
    const who = (token: string) => call('/who', token, {}, { routes: whoAmI });
    const boundUid = async (id: string) =>
      (await db.select().from(t.staff).where(eq(t.staff.id, id)))[0]?.authUid;

    it('binds a staff row to the uid on first sign-in and accepts that uid again', async () => {
      expect(await boundUid('st_bind')).toBeNull();
      expect((await who('bindFirst')).status).toBe(200);
      expect(await boundUid('st_bind')).toBe('uid_bind');
      expect((await who('bindFirst')).status).toBe(200);
      expect(await boundUid('st_bind')).toBe('uid_bind');
    });

    it('refuses another uid with the same email once the row is bound, and keeps the binding', async () => {
      await who('bindFirst');

      const reply = await who('bindTwin');

      expect(reply.status).toBe(403);
      expect((reply.body as { error?: string }).error ?? JSON.stringify(reply.body)).toContain(
        'not registered as an authorized agency staff member',
      );
      expect(await boundUid('st_bind')).toBe('uid_bind');
    });

    it('prefers the row bound to the uid over one that matches by email', async () => {
      const reply = await who('dual');

      expect(reply.status).toBe(200);
      expect((reply.body as { staffId: string }).staffId).toBe('st_dual_b');
      expect(await boundUid('st_dual_a')).toBeNull();
    });
  });

  it('serves people to staff with CRM access, and remembers their sign-in id', async () => {
    const reply = await call('/crm/people', 'ron');

    expect(reply.status).toBe(200);
    expect((reply.body as { people: unknown[] }).people).toHaveLength(data.PEOPLE.length);
    const [ron] = await db.select().from(t.staff).where(eq(t.staff.email, 'ron@agency.com'));
    expect(ron?.authUid).toBe('uid_ron');
  });

  it('serves only the people asked for, by a comma list or repeated ids', async () => {
    const listed = await call('/crm/people', 'ron', { ids: 'pp_riv_2,pp_riv_1' });
    const repeated = await call('/crm/people', 'ron', {
      ids: ['pp_riv_1', 'pp_riv_2'],
    } as unknown as Record<string, string>);

    for (const reply of [listed, repeated]) {
      expect(reply.status).toBe(200);
      expect((reply.body as { people: Array<{ id: string }> }).people.map((p) => p.id)).toEqual([
        'pp_riv_1',
        'pp_riv_2',
      ]);
    }
  });

  it('serves only the projects asked for', async () => {
    const reply = await call('/crm/projects', 'ron', { ids: 'prj_2,prj_1' });

    expect(reply.status).toBe(200);
    expect((reply.body as { projects: Array<{ id: string }> }).projects.map((p) => p.id)).toEqual([
      'prj_1',
      'prj_2',
    ]);
  });

  it('rejects input outside the rules with a 400', async () => {
    expect((await call('/crm/people', 'ron', { ids: 'not an id!' })).status).toBe(400);
  });

  it.each([
    ['/crm/organisations/cl_tech', 'organisation'],
    ['/crm/people/pp_riv_1', 'person'],
    ['/crm/projects/prj_1', 'project'],
  ])('serves one record at %s', async (path, key) => {
    const reply = await call(path, 'ron');

    expect(reply.status).toBe(200);
    expect((reply.body as Record<string, { id: string }>)[key]?.id).toBe(path.split('/').at(-1));
  });

  it.each(['/crm/organisations/cl_none', '/crm/people/pp_none', '/crm/projects/prj_none'])(
    'answers 404 for a record that does not exist at %s',
    async (path) => {
      expect((await call(path, 'ron')).status).toBe(404);
    },
  );

  it.each(['/crm/organisations', '/crm/projects'])('serves every record at %s', async (path) => {
    const reply = await call(path, 'ron');
    const [list] = Object.values(reply.body as Record<string, unknown[]>);

    expect(reply.status).toBe(200);
    expect(list?.length).toBeGreaterThan(0);
  });

  it('pages a unit’s timeline and follows its cursor', async () => {
    const subject = { kind: 'unit', id: 'cl_acme', includeSubUnits: 'true', pageSize: '3' };
    const first = await call('/crm/activity/timeline', 'ron', subject);

    expect(first.status).toBe(200);
    const page = first.body as {
      items: Array<{ id: string }>;
      next?: { date: string; id: string };
    };
    expect(page.items).toHaveLength(3);
    expect(page.next).toBeDefined();
    const second = await call('/crm/activity/timeline', 'ron', {
      ...subject,
      afterDate: page.next?.date ?? '',
      afterId: page.next?.id ?? '',
    });
    const ids = (second.body as { items: Array<{ id: string }> }).items.map((e) => e.id);
    expect(ids.some((id) => page.items.some((e) => e.id === id))).toBe(false);
  });

  it('counts a timeline and refuses half a range or half a cursor', async () => {
    const person = { kind: 'person', id: 'pp_riv_1' };
    const reply = await call('/crm/activity/timeline/count', 'ron', person);

    expect(reply.status).toBe(200);
    expect((reply.body as { count: number }).count).toBeGreaterThan(0);
    expect(
      (await call('/crm/activity/timeline/count', 'ron', { ...person, from: '2026-01-01' })).status,
    ).toBe(400);
    expect(
      (await call('/crm/activity/timeline', 'ron', { ...person, afterDate: '2026-01-01' })).status,
    ).toBe(400);
  });

  it('answers the caller’s own counts, whatever staff id the browser sends', async () => {
    const reply = await call('/crm/activity/mine/counts', 'ron', {
      today: '2026-11-15',
      staffId: 'st_1',
    });
    const own = data.ACTIONS.filter((a) => a.ownerId === 'st_10' && !a.completedAt);

    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({
      open: own.length,
      overdue: own.filter((a) => a.dueDate < '2026-11-15').length,
    });
  });

  it('pages the Touchpoints list by POST and follows its cursor', async () => {
    const list = (body: unknown) =>
      call('/crm/lists/touchpoints', 'ron', {}, { method: 'POST', body });
    const first = await list({ filters: {}, pageSize: 2, today: '2026-11-15' });
    const firstBody = first.body as {
      items: { id: string }[];
      nextCursor?: unknown;
      total: number;
    };
    const second = await list({
      filters: {},
      pageSize: 2,
      today: '2026-11-15',
      cursor: firstBody.nextCursor,
    });

    expect(first.status).toBe(200);
    expect(firstBody.total).toBe(data.TOUCHPOINTS.length);
    expect(firstBody.items).toHaveLength(2);
    expect(second.status).toBe(200);
    expect((second.body as { items: { id: string }[] }).items[0]?.id).not.toBe(
      firstBody.items[1]?.id,
    );
  });

  it('answers mine on the Actions list for the caller, whatever staff id it sends', async () => {
    const reply = await call(
      '/crm/lists/actions',
      'ron',
      {},
      {
        method: 'POST',
        body: {
          filters: { mine: true, status: 'all' },
          pageSize: 50,
          today: '2026-11-15',
          staffId: 'st_1',
          callerStaffId: 'st_1',
          nameMatches: [['pp_riv_1']],
        },
      },
    );
    const own = data.ACTIONS.filter((a) => a.ownerId === 'st_10');

    expect(reply.status).toBe(200);
    expect((reply.body as { total: number }).total).toBe(own.length);
    expect((reply.body as { items: { ownerId: string }[] }).items.map((a) => a.ownerId)).toEqual(
      own.map(() => 'st_10'),
    );
  });

  it('counts the Insights activity by POST, and refuses a bad body or a caller without CRM', async () => {
    const insights = (body: unknown, token = 'ron') =>
      call('/crm/insights/activity', token, {}, { method: 'POST', body });
    const ok = {
      range: { from: '2026-01-01', to: '2026-12-31' },
      today: '2026-11-15',
      scope: { unitId: 'cl_acme', includeSubUnits: true },
      typeIds: [],
      introductionTypeIds: [],
      staffIds: [],
      fields: [],
    };
    const reply = await insights(ok);

    expect(reply.status).toBe(200);
    expect(reply.body).toMatchObject({ byType: {}, byStaff: {}, byField: {} });
    expect((reply.body as { touchpoints: number }).touchpoints).toBeGreaterThan(0);
    for (const body of [
      { ...ok, range: { from: 'x', to: 'y' } },
      { ...ok, today: '2026-02-30' },
      { ...ok, typeIds: undefined },
      { ...ok, staffIds: Array.from({ length: 501 }, (_, i) => `st_${i}`) },
      { ...ok, fields: [{ id: 'market', values: ['bad value'] }] },
      { ...ok, scope: { unitId: 'cl_acme' } },
    ]) {
      expect((await insights(body)).status).toBe(400);
    }
    expect((await insights(ok, 'noCrm')).status).toBe(403);
  });

  it('refuses a list request with a bad page size, cursor or date', async () => {
    const list = (path: string, body: unknown) => call(path, 'ron', {}, { method: 'POST', body });
    const ok = { filters: {}, pageSize: 25, today: '2026-11-15' };

    for (const body of [
      { ...ok, pageSize: 0 },
      { ...ok, pageSize: 201 },
      { ...ok, today: '2026-02-30' },
      { ...ok, cursor: { sortValue: 'nonsense', id: 'eng_1' } },
      { ...ok, cursor: { sortValue: '2026-02-30|2026-01-01T00:00:00.000000Z', id: 'eng_1' } },
      { ...ok, filters: { from: 'soon' } },
    ]) {
      expect((await list('/crm/lists/touchpoints', body)).status).toBe(400);
    }
    expect(
      (await list('/crm/lists/actions', { ...ok, cursor: { sortValue: 'open|later', id: 'a' } }))
        .status,
    ).toBe(400);
    expect((await list('/crm/lists/actions', { ...ok, filters: { status: 'late' } })).status).toBe(
      400,
    );
    expect(
      (await call('/crm/lists/actions', 'noCrm', {}, { method: 'POST', body: ok })).status,
    ).toBe(403);
  });

  it('lists overdue actions everywhere or in a unit, and refuses a bad date', async () => {
    const everywhere = await call('/crm/activity/overdue', 'ron', { today: '2026-11-15' });
    const scoped = await call('/crm/activity/overdue', 'ron', {
      today: '2026-11-15',
      unitId: 'cl_acme',
      includeSubUnits: 'true',
    });

    expect(everywhere.status).toBe(200);
    expect(scoped.status).toBe(200);
    expect((scoped.body as { total: number }).total).toBeLessThanOrEqual(
      (everywhere.body as { total: number }).total,
    );
    expect((await call('/crm/activity/overdue', 'ron', { today: '15/11/2026' })).status).toBe(400);
  });

  it('serves the actions of the given touchpoints', async () => {
    const [linked] = data.ACTIONS.filter((a) => a.touchpointId);
    const reply = await call('/crm/activity/actions', 'ron', {
      touchpointIds: `${linked?.touchpointId ?? ''},tp_none`,
    });

    expect(reply.status).toBe(200);
    expect((reply.body as { actions: Array<{ id: string }> }).actions.map((a) => a.id)).toContain(
      linked?.id,
    );
  });

  it.each([['/crm/activity/touchpoints/tp_none'], ['/crm/activity/actions/act_none']])(
    'answers 404 for missing activity at %s',
    async (path) => {
      expect((await call(path, 'ron')).status).toBe(404);
    },
  );

  it('refuses activity to staff whose permissions leave out the CRM', async () => {
    expect((await call('/crm/activity/mine/counts', 'noCrm', { today: '2026-11-15' })).status).toBe(
      403,
    );
  });

  it('answers 404 for an unknown route', async () => {
    expect((await call('/nope', 'ron')).status).toBe(404);
  });

  describe('write routes', () => {
    const echo: Route<{ name: string }> = {
      method: 'PUT',
      pattern: /^\/test\/echo$/,
      access: [['crm', 'edit']],
      body: z.object({ name: z.string().min(1) }),
      run: ({ body, caller }) => Promise.resolve({ name: body.name, by: caller.email }),
    };
    const testRoutes = defineRoutes(
      [echo],
      [
        {
          method: 'GET',
          pattern: /^\/test\/either$/,
          access: [
            ['admin', 'view'],
            ['crm', 'view'],
          ],
          run: () => Promise.resolve({ ok: true }),
        },
        {
          method: 'POST',
          pattern: /^\/test\/orphan$/,
          access: [['crm', 'view']],
          run: async ({ db: database }) => {
            await database
              .insert(t.staffPermission)
              .values({ staffId: 'st_missing', permissionId: 'perm_none' });
          },
        },
      ],
    );

    it('runs a PUT route with a validated JSON body', async () => {
      const reply = await call(
        '/test/echo',
        'ron',
        {},
        {
          method: 'PUT',
          body: { name: 'Acme' },
          routes: testRoutes,
        },
      );

      expect(reply.status).toBe(200);
      expect(reply.body).toEqual({ name: 'Acme', by: 'ron@agency.com' });
    });

    it('answers 400 when the body breaks its schema', async () => {
      const reply = await call(
        '/test/echo',
        'ron',
        {},
        {
          method: 'PUT',
          body: { name: '' },
          routes: testRoutes,
        },
      );

      expect(reply.status).toBe(400);
    });

    it("lets in a caller who has any one of the route's permissions", async () => {
      expect((await call('/test/either', 'ron', {}, { routes: testRoutes })).status).toBe(200);
      expect((await call('/test/either', 'noCrm', {}, { routes: testRoutes })).status).toBe(403);
    });

    it('answers 409 with a readable message on a foreign-key violation', async () => {
      const reply = await call('/test/orphan', 'ron', {}, { method: 'POST', routes: testRoutes });

      expect(reply.status).toBe(409);
      expect(reply.body).toEqual({
        error: 'Something this refers to no longer exists. Refresh and try again.',
      });
    });

    it('hides the dev seed route outside the emulator', async () => {
      vi.stubEnv('FUNCTIONS_EMULATOR', '');
      const reply = await call('/dev/seed', 'ron', {}, { method: 'POST' });
      vi.unstubAllEnvs();

      expect(reply.status).toBe(404);
    });
  });
});
