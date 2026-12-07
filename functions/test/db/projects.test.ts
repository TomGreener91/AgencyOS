// Projects and their actual expenses through their routes. Every test makes its own ids and
// records, so none depends on another or on file order.
import { eq } from 'drizzle-orm';
import type { Request } from 'firebase-functions/v2/https';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as data from '@/data/initialData';
import type { Project, ProjectExpense } from '@/types';
import { calculateApprovedProjectBudget } from '@/utils/project';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import { projectsQuery } from '../../src/db/records/crm';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  viewer: { uid: 'uid_viewer', email: 'viewer@agency.com' },
  quoter: { uid: 'uid_quoter', email: 'quoter@agency.com' },
  mydata: { uid: 'uid_mydata', email: 'mydata@agency.com' },
  financier: { uid: 'uid_financier', email: 'financier@agency.com' },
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
      id: 'perm_crm_viewer',
      name: 'CRM viewer',
      access: { crm: { enabled: true, actions: { view: true } } },
    },
    {
      id: 'perm_quoter',
      name: 'Quote writer',
      access: { projects: { enabled: true, actions: { create_quote: true } } },
    },
    {
      id: 'perm_mydata',
      name: 'My Data only',
      access: { my_data: { enabled: true, actions: { view: true } } },
    },
    {
      id: 'perm_financier',
      name: 'Financials reader',
      access: { projects: { enabled: true, actions: { view: true, view_financials: true } } },
    },
  ]);
  await db.insert(t.staff).values([
    { id: 'st_viewer', fullName: 'View Only', email: 'viewer@agency.com' },
    { id: 'st_quoter', fullName: 'Quote Writer', email: 'quoter@agency.com' },
    { id: 'st_mydata', fullName: 'My Data', email: 'mydata@agency.com' },
    { id: 'st_financier', fullName: 'Financier', email: 'financier@agency.com' },
  ]);
  await db.insert(t.staffPermission).values([
    { staffId: 'st_viewer', permissionId: 'perm_crm_viewer' },
    { staffId: 'st_quoter', permissionId: 'perm_quoter' },
    { staffId: 'st_mydata', permissionId: 'perm_mydata' },
    { staffId: 'st_financier', permissionId: 'perm_financier' },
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

const newProject = (overrides: Partial<Project> = {}): Project => ({
  id: nextId('prj_t'),
  organisationId: 'cl_tech',
  name: 'Test project',
  description: 'A test',
  status: 'Lead',
  startDate: '2026-03-01',
  dueDate: '2026-06-01',
  estimatedBudgetValue: 5000,
  defaultUpliftMultiplier: 1.6,
  isExternal: false,
  color: '#3b82f6',
  createdAt: '2026-03-01T09:00:00.000Z',
  personIds: ['pp_riv_1'],
  ...overrides,
});

const create = (project: Project, token = 'ron') => call('POST', '/projects', { project }, token);

const read = async (id: string, token = 'ron'): Promise<Project> =>
  ((await call('GET', `/projects/${id}`, undefined, token)).body as { project: Project }).project;

const expensesOf = async (projectId: string): Promise<ProjectExpense[]> =>
  ((await call('GET', `/projects/${projectId}/expenses`)).body as { expenses: ProjectExpense[] })
    .expenses;

const expenseOf = (projectId: string, overrides: Partial<ProjectExpense> = {}): ProjectExpense => ({
  id: nextId('pexp'),
  projectId,
  description: 'Train tickets',
  amount: 42.5,
  date: '2026-04-02',
  category: 'Travel',
  ...overrides,
});

describe('projects', () => {
  it('creates a project and reads it back with computed approvedRevenue', async () => {
    const project = newProject({ organisationId: 'cl_riverside_flood' });
    const created = await create({ ...project, approvedRevenue: 99_999 });
    expect(created.status).toBe(200);

    const [source] = data.QUOTES;
    if (!source) throw new Error('the sample data has no quote');
    await db.insert(t.quoteGroup).values({ id: `${project.id}_qg`, projectId: project.id });
    await db.insert(t.quoteVersion).values({
      id: `${project.id}_qv`,
      groupId: `${project.id}_qg`,
      version: 1,
      status: 'Approved',
      description: source.description,
      dateCreated: source.dateCreated,
      externalLevyPercent: source.externalLevyPercent ?? null,
      content: {
        sections: source.sections,
        items: source.items,
        percentageItems: source.percentageItems,
        expenses: source.expenses,
        config: source.config,
      },
    });

    const expectedRevenue = calculateApprovedProjectBudget([
      { ...source, status: 'Approved', projectId: project.id },
    ]);
    expect(expectedRevenue).toBeGreaterThan(0);
    expect(await read(project.id)).toMatchObject({
      ...project,
      approvedRevenue: expectedRevenue,
    });
    expect((created.body as { project: Project }).project).toMatchObject({ approvedRevenue: 0 });
  });

  it('does not store approvedRevenue or decidedAt from a write', async () => {
    const project = newProject();

    await create({ ...project, approvedRevenue: 99_999, decidedAt: '2026-01-01T00:00:00.000Z' });

    const stored = await read(project.id);
    expect(stored).toMatchObject({ approvedRevenue: 0 });
    expect(stored.decidedAt).toBeUndefined();
  });

  it('refuses a new project that names no person', async () => {
    const reply = await create(newProject({ personIds: [] }));

    expect(reply.status).toBe(400);
  });

  it('a project created with personIds and tags stores them', async () => {
    const project = newProject({
      organisationId: 'cl_riverside_flood',
      personIds: ['pp_riv_2', 'pp_riv_1'],
      tagIds: ['tag_key'],
      strategicValue: 'high',
      leadStaffId: 'st_9',
    });

    expect((await create(project)).status).toBe(200);

    expect(await read(project.id)).toMatchObject({
      personIds: ['pp_riv_1', 'pp_riv_2'],
      tagIds: ['tag_key'],
      strategicValue: 'high',
      leadStaffId: 'st_9',
    });
  });

  it('PUT /projects/:id saves the relationship fields with the delivery ones', async () => {
    const project = newProject({
      organisationId: 'cl_riverside_flood',
      tagIds: ['tag_key'],
      strategicValue: 'medium',
      leadStaffId: 'st_9',
    });
    await create(project);

    const saved = await call('PUT', `/projects/${project.id}`, {
      project: {
        ...project,
        name: 'Renamed',
        personIds: ['pp_riv_2'],
        tagIds: [],
        strategicValue: 'low',
        leadStaffId: '',
      },
    });

    expect(saved.status).toBe(200);
    const stored = await read(project.id);
    expect(stored).toMatchObject({
      name: 'Renamed',
      personIds: ['pp_riv_2'],
      tagIds: [],
      strategicValue: 'low',
    });
    expect(stored.leadStaffId).toBeUndefined();
  });

  it('PUT clears optional delivery fields the body leaves out and answers 404 for a missing project', async () => {
    const project = newProject({
      closureType: 'Won',
      closureReason: 'Signed',
      briefingNotes: 'Notes',
    });
    await create(project);
    const { closureType, closureReason, briefingNotes, ...rest } = project;
    expect([closureType, closureReason, briefingNotes]).toHaveLength(3);

    await call('PUT', `/projects/${project.id}`, { project: rest });

    const saved = await read(project.id);
    expect(saved.closureType).toBeUndefined();
    expect(saved.briefingNotes).toBeUndefined();
    const missing = newProject();
    expect((await call('PUT', `/projects/${missing.id}`, { project: missing })).status).toBe(404);
  });

  it("startDate '' and dueDate '' store null and read back as ''", async () => {
    const project = newProject({ startDate: '', dueDate: '' });

    await create(project);

    const [row] = await db.select().from(t.project).where(eq(t.project.id, project.id));
    expect(row).toMatchObject({ startDate: null, dueDate: null });
    expect(await read(project.id)).toMatchObject({ startDate: '', dueDate: '' });
  });

  it("GET /projects?organisationId= returns only that organisation's projects", async () => {
    const mine = newProject({ organisationId: 'cl_retail' });
    const other = newProject({ organisationId: 'cl_tech' });
    await create(mine);
    await create(other);

    const reply = await call('GET', '/projects', undefined, 'ron', { organisationId: 'cl_retail' });

    const projects = (reply.body as { projects: Project[] }).projects;
    expect(projects.map((p) => p.id)).toContain(mine.id);
    expect(projects.map((p) => p.id)).not.toContain(other.id);
    expect(new Set(projects.map((p) => p.organisationId))).toEqual(new Set(['cl_retail']));
    await expectIndexScan(db, projectsQuery(undefined, 'cl_retail'), 'project');
  });

  it('stamps decidedAt when a project leaves the pipeline, keeps it, and clears it on return', async () => {
    const project = newProject();
    await create(project);
    expect((await read(project.id)).decidedAt).toBeUndefined();

    await call('PUT', `/projects/${project.id}/status`, { status: 'Active' });
    const decided = (await read(project.id)).decidedAt;
    expect(decided).toEqual(expect.any(String));

    await call('PUT', `/projects/${project.id}`, {
      project: { ...project, status: 'Closed', closureType: 'Won' },
    });
    expect((await read(project.id)).decidedAt).toBe(decided);

    await call('PUT', `/projects/${project.id}/status`, { status: 'Quoting' });
    expect((await read(project.id)).decidedAt).toBeUndefined();
  });

  it('moves a project to a new status and answers 404 for a missing project', async () => {
    const project = newProject();
    await create(project);

    const reply = await call('PUT', `/projects/${project.id}/status`, { status: 'Closed' });

    expect(reply.status).toBe(200);
    expect((reply.body as { project: Project }).project).toMatchObject({
      id: project.id,
      status: 'Closed',
      name: project.name,
    });
    expect((await call('PUT', '/projects/prj_t_missing/status', { status: 'Active' })).status).toBe(
      404,
    );
  });

  it('a staff member with only crm view gets 403 on PUT /projects/:id', async () => {
    const project = newProject();
    await create(project);

    const reply = await call(
      'PUT',
      `/projects/${project.id}`,
      { project: { ...project, name: 'Nope' } },
      'viewer',
    );

    expect(reply.status).toBe(403);
    expect((await create(newProject(), 'viewer')).status).toBe(403);
    const status = await call(
      'PUT',
      `/projects/${project.id}/status`,
      { status: 'Closed' },
      'viewer',
    );
    expect(status.status).toBe(403);
    expect((await read(project.id)).name).toBe(project.name);
  });

  it('lets a quote writer save notes but not the rest of the project', async () => {
    const project = newProject({ briefingNotes: 'Old', closeoutNotes: 'Keep' });
    await create(project);
    const before = await read(project.id);
    const notes = (token: string, body: object, id = project.id) =>
      call('PUT', `/projects/${id}/notes`, body, token);

    const reply = await notes('quoter', { kind: 'briefing', notes: 'New' });

    expect([200, 204]).toContain(reply.status);
    expect(await read(project.id)).toEqual({ ...before, briefingNotes: 'New' });
    const edit = await call(
      'PUT',
      `/projects/${project.id}`,
      { project: { ...project, name: 'No' } },
      'quoter',
    );
    expect(edit.status).toBe(403);
    await notes('quoter', { kind: 'closeout', notes: '' });
    expect((await read(project.id)).closeoutNotes).toBeUndefined();
    expect((await notes('viewer', { kind: 'briefing', notes: 'x' })).status).toBe(403);
    expect((await notes('ron', { kind: 'briefing', notes: 'x' }, 'prj_t_missing')).status).toBe(
      404,
    );
  });

  it('lets crm and My Data callers read projects', async () => {
    const project = newProject();
    await create(project);

    expect((await call('GET', `/projects/${project.id}`, undefined, 'viewer')).status).toBe(200);
    expect((await call('GET', '/projects', undefined, 'mydata')).status).toBe(200);
  });
});

describe('project expenses', () => {
  it('round-trips an expense, replaces it by id and deletes it', async () => {
    const project = newProject();
    await create(project);
    const expense = expenseOf(project.id);

    expect((await call('POST', `/projects/${project.id}/expenses`, { expense })).status).toBe(204);
    expect(await expensesOf(project.id)).toEqual([expense]);

    const edited = { ...expense, amount: 50 };
    await call('POST', `/projects/${project.id}/expenses`, { expense: edited });
    expect(await expensesOf(project.id)).toEqual([edited]);

    expect((await call('DELETE', `/projects/${project.id}/expenses/${expense.id}`)).status).toBe(
      204,
    );
    expect(await expensesOf(project.id)).toEqual([]);
  });

  it("does not delete another project's expense, and refuses a mismatched address", async () => {
    const first = newProject();
    const second = newProject();
    await create(first);
    await create(second);
    const expense = expenseOf(first.id);
    await call('POST', `/projects/${first.id}/expenses`, { expense });

    await call('DELETE', `/projects/${second.id}/expenses/${expense.id}`);

    expect(await expensesOf(first.id)).toHaveLength(1);
    expect((await call('POST', `/projects/${second.id}/expenses`, { expense })).status).toBe(400);
  });

  it('an expense id from another project answers 409 and leaves that expense as it was', async () => {
    const first = newProject();
    const second = newProject();
    await create(first);
    await create(second);
    const expense = expenseOf(first.id);
    await call('POST', `/projects/${first.id}/expenses`, { expense });

    const stray = { ...expense, projectId: second.id, amount: 999 };
    expect((await call('POST', `/projects/${second.id}/expenses`, { expense: stray })).status).toBe(
      409,
    );

    expect(await expensesOf(first.id)).toEqual([expense]);
    expect(await expensesOf(second.id)).toEqual([]);
  });

  it('answers 409 for an expense on a project that does not exist', async () => {
    const reply = await call('POST', '/projects/prj_t_gone/expenses', {
      expense: expenseOf('prj_t_gone'),
    });

    expect(reply.status).toBe(409);
  });

  it('lets a quote writer log expenses and refuses a CRM-only viewer', async () => {
    const project = newProject();
    await create(project);
    const add = (token: string) =>
      call('POST', `/projects/${project.id}/expenses`, { expense: expenseOf(project.id) }, token);

    expect((await add('quoter')).status).toBe(204);
    expect((await add('viewer')).status).toBe(403);
    expect(
      (await call('GET', `/projects/${project.id}/expenses`, undefined, 'viewer')).status,
    ).toBe(403);
  });

  it('refuses a financials reader saving or deleting expenses, though they may read them', async () => {
    const project = newProject();
    await create(project);
    const expense = expenseOf(project.id);
    await call('POST', `/projects/${project.id}/expenses`, { expense });
    const base = `/projects/${project.id}/expenses`;

    expect((await call('GET', base, undefined, 'financier')).status).toBe(200);
    expect((await call('POST', base, { expense: expenseOf(project.id) }, 'financier')).status).toBe(
      403,
    );
    expect((await call('DELETE', `${base}/${expense.id}`, undefined, 'financier')).status).toBe(
      403,
    );
    expect(await expensesOf(project.id)).toEqual([expense]);
  });
});
