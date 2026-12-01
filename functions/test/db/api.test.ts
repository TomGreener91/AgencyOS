import type { Request } from 'firebase-functions/v2/https';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

// Sign-in tokens the fake Auth accepts, mapped to the account they prove.
const TOKENS: Record<string, { uid: string; email?: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  stranger: { uid: 'uid_stranger', email: 'stranger@example.com' },
  noCrm: { uid: 'uid_nocrm', email: 'nocrm@agency.com' },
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
});
afterAll(() => close());

const call = async (path: string, token?: string, query: Record<string, string> = {}) => {
  const reply: { status?: number; body?: unknown } = {};
  const req = {
    method: 'GET',
    path,
    query,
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

  it('serves people to staff with CRM access, and remembers their sign-in id', async () => {
    const reply = await call('/crm/people', 'ron', { limit: '5' });

    expect(reply.status).toBe(200);
    expect((reply.body as { people: unknown[] }).people).toHaveLength(5);
    const [ron] = await db.select().from(t.staff).where(eq(t.staff.email, 'ron@agency.com'));
    expect(ron?.authUid).toBe('uid_ron');
  });

  it('rejects input outside the rules with a 400', async () => {
    expect((await call('/crm/people', 'ron', { limit: '9999' })).status).toBe(400);
  });

  it('pages an organisation’s activity', async () => {
    const reply = await call('/crm/organisations/cl_acme/activity', 'ron', { limit: '3' });

    expect(reply.status).toBe(200);
    const page = reply.body as { touchpoints: unknown[]; total: number; next?: unknown };
    expect(page.touchpoints).toHaveLength(3);
    expect(page.next).toBeDefined();
    expect(page.total).toBeGreaterThan(3);
  });

  it('answers 404 for an unknown route', async () => {
    expect((await call('/nope', 'ron')).status).toBe(404);
  });
});
