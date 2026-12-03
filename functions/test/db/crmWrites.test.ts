// CRM saves go through the PUT routes: each replaces a record's join sets in one transaction and
// answers with the record as the loaders read it back.
import type { Request } from 'firebase-functions/v2/https';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Organisation, Person, Project } from '@/types';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import { loadProjects, loadOrganisations, loadPeople } from '../../src/db/records/crm';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  viewer: { uid: 'uid_viewer', email: 'viewer@agency.com' },
  projectsOnly: { uid: 'uid_po', email: 'po@agency.com' },
  nobody: { uid: 'uid_nobody', email: 'nobody@agency.com' },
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
  await db.insert(t.permission).values([
    {
      id: 'perm_po',
      name: 'Projects only',
      access: { projects: { enabled: true, actions: { view: true } } },
    },
    {
      id: 'perm_none',
      name: 'Leave only',
      access: { leave: { enabled: true, actions: { view_own: true } } },
    },
  ]);
  await db.insert(t.staff).values([
    { id: 'st_po', fullName: 'Projects Only', email: 'po@agency.com' },
    { id: 'st_nobody', fullName: 'No Access', email: 'nobody@agency.com' },
  ]);
  await db.insert(t.staffPermission).values([
    { staffId: 'st_po', permissionId: 'perm_po' },
    { staffId: 'st_nobody', permissionId: 'perm_none' },
  ]);
});
afterAll(() => close());

const put = async (path: string, body: unknown, token = 'ron') => {
  const reply: { status?: number; body?: unknown } = {};
  await handleApiRequest(
    {
      method: 'PUT',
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

const get = async (path: string, token: string) => {
  const reply: { status?: number; body?: unknown } = {};
  await handleApiRequest(
    {
      method: 'GET',
      path,
      query: {},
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

const organisation = async (id: string): Promise<Organisation> => {
  const [record] = await loadOrganisations(db, [id]);
  if (!record) throw new Error(`no organisation ${id}`);
  return record;
};
const person = async (id: string): Promise<Person> => {
  const [record] = await loadPeople(db, [id]);
  if (!record) throw new Error(`no person ${id}`);
  return record;
};
const project = async (id: string): Promise<Project> => {
  const [record] = await loadProjects(db, [id]);
  if (!record) throw new Error(`no project ${id}`);
  return record;
};

describe('crm writes', () => {
  it('saves an organisation with blank references as nulls', async () => {
    const stored = await organisation('cl_tech');

    const reply = await put('/crm/organisations/cl_tech', {
      organisation: { ...stored, sectorId: '', regionId: '', parentId: '' },
    });

    expect(reply.status).toBe(200);
    const [row] = await db.select().from(t.organisation).where(eq(t.organisation.id, 'cl_tech'));
    expect(row).toMatchObject({ sectorId: null, regionId: null, parentId: null });
    const saved = (reply.body as { organisation: Organisation }).organisation;
    expect(saved.sectorId).toBe('');
    expect(saved.regionId).toBeUndefined();
    expect(saved.parentId).toBeUndefined();
  });

  it('creates an organisation that does not exist yet', async () => {
    const stored = await organisation('cl_retail');

    const reply = await put('/crm/organisations/cl_brand_new', {
      organisation: { ...stored, id: 'cl_brand_new', name: 'Brand New' },
    });

    expect(reply.status).toBe(200);
    expect((await organisation('cl_brand_new')).name).toBe('Brand New');
  });

  it("replaces an organisation's owners, tags and answers", async () => {
    const stored = await organisation('cl_retail');
    expect(stored.ownerIds.length).toBeGreaterThan(1);

    const reply = await put('/crm/organisations/cl_retail', {
      organisation: {
        ...stored,
        ownerIds: ['st_9', 'st_9'],
        tagIds: [],
        fields: { market: ['mkt_ie'] },
        lastTouchpointAt: '1999-01-01',
        syncAt: 5,
      },
    });

    expect(reply.status).toBe(200);
    const saved = await organisation('cl_retail');
    expect(saved.ownerIds).toEqual(['st_9']);
    expect(saved.fields).toEqual({ market: ['mkt_ie'] });
    expect(saved.lastTouchpointAt).toBe(stored.lastTouchpointAt);
    expect((reply.body as { organisation: Organisation }).organisation).toEqual(saved);
  });

  it('updates only the named person fields', async () => {
    const people = await loadPeople(db);
    const stored = people.find((p) => p.tagIds.length > 0 && p.fields !== undefined);
    if (!stored) throw new Error('the sample has no person with tags and answers');

    const reply = await put(`/crm/people/${stored.id}`, {
      person: { ...stored, jobTitle: 'Chief of Staff', tagIds: [], fields: {} },
      fields: ['jobTitle'],
    });

    expect(reply.status).toBe(200);
    const saved = await person(stored.id);
    expect(saved.jobTitle).toBe('Chief of Staff');
    expect(saved.tagIds).toEqual(stored.tagIds);
    expect(saved.fields).toEqual(stored.fields);
    expect(saved.email).toBe(stored.email);
  });

  it('creates a person in full, ignoring named fields', async () => {
    const stored = await person('pp_riv_1');

    const reply = await put('/crm/people/pp_new', {
      person: {
        ...stored,
        id: 'pp_new',
        fullName: 'Nia New',
        connections: [{ personId: 'pp_riv_1', type: 'works_with' }],
        createdBy: 'st_9',
      },
      fields: ['jobTitle'],
    });

    expect(reply.status).toBe(200);
    const saved = await person('pp_new');
    expect(saved.fullName).toBe('Nia New');
    expect(saved.connections).toEqual([{ personId: 'pp_riv_1', type: 'works_with' }]);
    expect(saved.createdBy).toBe('st_9');
  });

  it('lets projects-only staff read organisation names, and refuses staff with no related access', async () => {
    expect((await get('/crm/organisations', 'projectsOnly')).status).toBe(200);
    expect((await get('/crm/organisations/cl_tech', 'projectsOnly')).status).toBe(200);
    expect((await get('/crm/organisations', 'viewer')).status).toBe(200);
    expect((await get('/crm/organisations', 'nobody')).status).toBe(403);
    expect((await get('/crm/organisations/cl_tech', 'nobody')).status).toBe(403);
    expect((await get('/crm/people', 'projectsOnly')).status).toBe(403);
  });

  it('refuses an organisation save from staff without edit rights', async () => {
    const stored = await organisation('cl_tech');

    const reply = await put('/crm/organisations/cl_tech', { organisation: stored }, 'viewer');

    expect(reply.status).toBe(403);
  });

  it('refuses a project relationship save from staff without edit rights', async () => {
    const stored = await project('prj_1');

    const reply = await put('/crm/projects/prj_1/relationship', { project: stored }, 'viewer');

    expect(reply.status).toBe(403);
  });

  it('refuses a person save from staff without contact rights', async () => {
    const stored = await person('pp_riv_1');

    const reply = await put('/crm/people/pp_riv_1', { person: stored }, 'viewer');

    expect(reply.status).toBe(403);
  });

  it('rejects a person in an organisation that does not exist with a 409', async () => {
    const stored = await person('pp_riv_1');

    const reply = await put('/crm/people/pp_riv_1', {
      person: { ...stored, organisationId: 'cl_missing' },
    });

    expect(reply.status).toBe(409);
    expect((await person('pp_riv_1')).organisationId).toBe(stored.organisationId);
  });

  it('rejects a body whose id differs from the path', async () => {
    const stored = await person('pp_riv_1');

    expect((await put('/crm/people/pp_other', { person: stored })).status).toBe(400);
  });

  it("saves a project's relationship without touching its budget or status", async () => {
    const stored = await project('prj_1');

    const reply = await put('/crm/projects/prj_1/relationship', {
      project: {
        id: 'prj_1',
        personIds: ['pp_riv_1'],
        involvedAt: '',
        strategicValue: 'high',
        leadStaffId: 'st_9',
        tagIds: [],
        fields: {},
        status: 'Closed',
        estimatedBudgetValue: 1,
        influenced: true,
      },
    });

    expect(reply.status).toBe(200);
    const saved = await project('prj_1');
    expect(saved).toMatchObject({
      personIds: ['pp_riv_1'],
      strategicValue: 'high',
      leadStaffId: 'st_9',
      status: stored.status,
      estimatedBudgetValue: stored.estimatedBudgetValue,
      influenced: false,
    });
    expect(saved.involvedAt).toBeUndefined();
    expect((reply.body as { project: Project }).project).toEqual(saved);
  });

  it('answers 404 for the relationship of a project that does not exist', async () => {
    const reply = await put('/crm/projects/prj_missing/relationship', {
      project: { id: 'prj_missing' },
    });

    expect(reply.status).toBe(404);
  });
});
