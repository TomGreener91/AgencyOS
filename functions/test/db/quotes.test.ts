// Quotes and quote templates through their routes. Every test makes its own ids and records, so
// none depends on another or on file order.
import { eq, sql } from 'drizzle-orm';
import type { Request } from 'firebase-functions/v2/https';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as data from '@/data/initialData';
import type { Project, Quote, QuoteTemplate } from '@/types';
import { calculateApprovedProjectBudget } from '@/utils/project';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import { quotesQuery } from '../../src/db/records/quotes';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  viewer: { uid: 'uid_viewer', email: 'viewer@agency.com' },
  quoter: { uid: 'uid_quoter', email: 'quoter@agency.com' },
  approver: { uid: 'uid_approver', email: 'approver@agency.com' },
  crm: { uid: 'uid_crm', email: 'crm@agency.com' },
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
      id: 'perm_pviewer',
      name: 'Project viewer',
      access: { projects: { enabled: true, actions: { view: true } } },
    },
    {
      id: 'perm_quoter',
      name: 'Quote writer',
      access: { projects: { enabled: true, actions: { view: true, create_quote: true } } },
    },
    {
      id: 'perm_approver',
      name: 'Quote approver',
      access: { projects: { enabled: true, actions: { view: true, approve_quote: true } } },
    },
    {
      id: 'perm_crm',
      name: 'CRM only',
      access: { crm: { enabled: true, actions: { view: true } } },
    },
  ]);
  await db.insert(t.staff).values([
    { id: 'st_viewer', fullName: 'View Only', email: 'viewer@agency.com' },
    { id: 'st_quoter', fullName: 'Quote Writer', email: 'quoter@agency.com' },
    { id: 'st_approver', fullName: 'Approver', email: 'approver@agency.com' },
    { id: 'st_crm', fullName: 'CRM Only', email: 'crm@agency.com' },
  ]);
  await db.insert(t.staffPermission).values([
    { staffId: 'st_viewer', permissionId: 'perm_pviewer' },
    { staffId: 'st_quoter', permissionId: 'perm_quoter' },
    { staffId: 'st_approver', permissionId: 'perm_approver' },
    { staffId: 'st_crm', permissionId: 'perm_crm' },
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

/** Inserts a project of the given status that no other test shares. */
const makeProject = async (status: Project['status'] = 'Quoting'): Promise<string> => {
  const id = nextId('prj_q');
  await db.insert(t.project).values({
    id,
    organisationId: 'cl_tech',
    name: 'Quote test project',
    status,
    defaultUpliftMultiplier: 1.6,
    createdAt: '2026-03-01T09:00:00.000Z',
  });
  return id;
};

const [sample] = data.QUOTES;
if (!sample) throw new Error('the sample data has no quote');

const newQuote = (projectId: string, overrides: Partial<Quote> = {}): Quote => ({
  ...sample,
  id: nextId('qv_t'),
  quoteGroupId: nextId('qg_t'),
  projectId,
  version: 1,
  status: 'Draft',
  externalLevyPercent: 7.5,
  ...overrides,
});

const save = (quote: Quote, token = 'ron') => call('POST', '/quotes', { quote }, token);

const readQuote = async (id: string): Promise<Quote | undefined> => {
  const reply = await call('GET', `/quotes/${id}`);
  return reply.status === 200 ? (reply.body as { quote: Quote }).quote : undefined;
};

const quotesOf = async (projectId?: string): Promise<Quote[]> =>
  (
    (await call('GET', '/quotes', undefined, 'ron', projectId ? { projectId } : {})).body as {
      quotes: Quote[];
    }
  ).quotes;

const projectOf = async (id: string): Promise<Project> =>
  ((await call('GET', `/projects/${id}`)).body as { project: Project }).project;

describe('quotes', () => {
  it("a quote's sections, items, percentage items, expenses and config round-trip exactly", async () => {
    const quote = newQuote(await makeProject());

    expect((await save(quote)).status).toBe(200);

    expect(await readQuote(quote.id)).toEqual(quote);
    expect(await quotesOf(quote.projectId)).toEqual([quote]);
  });

  it('a quote without sections or a levy reads back without them', async () => {
    const { sections, externalLevyPercent, ...rest } = newQuote(await makeProject());
    expect([sections, externalLevyPercent]).toHaveLength(2);

    await save(rest);

    expect(await readQuote(rest.id)).toEqual(rest);
  });

  it('a second version in the same group reads back under the same quoteGroupId', async () => {
    const projectId = await makeProject();
    const first = newQuote(projectId);
    const second = newQuote(projectId, {
      quoteGroupId: first.quoteGroupId,
      version: 2,
      description: 'Revised',
    });

    await save(first);
    await save(second);

    const stored = await quotesOf(projectId);
    expect(stored.map((q) => [q.id, q.quoteGroupId, q.version])).toEqual([
      [first.id, first.quoteGroupId, 1],
      [second.id, first.quoteGroupId, 2],
    ]);
  });

  it('the same version number twice in a group answers 409', async () => {
    const projectId = await makeProject();
    const first = newQuote(projectId);
    await save(first);

    const clash = await save(newQuote(projectId, { quoteGroupId: first.quoteGroupId }));

    expect(clash.status).toBe(409);
    expect(await quotesOf(projectId)).toHaveLength(1);
  });

  it('saving the same version id again replaces it', async () => {
    const quote = newQuote(await makeProject());
    await save(quote);

    await save({ ...quote, description: 'Edited', items: [] });

    expect(await readQuote(quote.id)).toMatchObject({ description: 'Edited', items: [] });
    expect(await quotesOf(quote.projectId)).toHaveLength(1);
  });

  it('a version id from another group answers 409 and leaves that version as it was', async () => {
    const first = newQuote(await makeProject());
    await save(first);
    const stray = newQuote(await makeProject(), { id: first.id, description: 'Overwritten' });

    expect((await save(stray)).status).toBe(409);

    expect(await readQuote(first.id)).toEqual(first);
  });

  it('a group of another project answers 409 and stores nothing', async () => {
    const first = newQuote(await makeProject());
    await save(first);
    const stray = newQuote(await makeProject(), { quoteGroupId: first.quoteGroupId, version: 5 });

    expect((await save(stray)).status).toBe(409);

    expect(await readQuote(stray.id)).toBeUndefined();
  });

  it('lists every quote when no project is named', async () => {
    const quote = newQuote(await makeProject());
    await save(quote);

    const all = await quotesOf();

    expect(all.map((q) => q.id)).toEqual(expect.arrayContaining([quote.id, sample.id]));
  });

  it('PUT saves the fields and keeps the levy when the body leaves it out', async () => {
    const quote = newQuote(await makeProject());
    await save(quote);
    const { externalLevyPercent, ...rest } = quote;
    expect(externalLevyPercent).toBe(7.5);

    const saved = await call('PUT', `/quotes/${quote.id}`, {
      quote: { ...rest, status: 'Sent', description: 'Sent out' },
    });

    expect(saved.status).toBe(200);
    expect(await readQuote(quote.id)).toEqual({
      ...quote,
      status: 'Sent',
      description: 'Sent out',
    });
  });

  it('PUT on a missing quote answers 404 and creates nothing', async () => {
    const quote = newQuote(await makeProject());

    expect((await call('PUT', `/quotes/${quote.id}`, { quote })).status).toBe(404);

    expect(await readQuote(quote.id)).toBeUndefined();
  });

  it('PUT refuses a body whose id is not the address', async () => {
    const quote = newQuote(await makeProject());
    await save(quote);

    expect((await call('PUT', `/quotes/${nextId('qv_other')}`, { quote })).status).toBe(400);
  });

  it('approving moves a Quoting project to Active', async () => {
    const projectId = await makeProject('Quoting');
    const quote = newQuote(projectId, { status: 'Sent' });
    await save(quote);

    expect((await call('POST', `/quotes/${quote.id}/approve`)).status).toBe(204);

    expect((await readQuote(quote.id))?.status).toBe('Approved');
    expect((await projectOf(projectId)).status).toBe('Active');
  });

  it.each(['Lead', 'With Client'] as const)('approving moves a %s project to Active', async (s) => {
    const projectId = await makeProject(s);
    const quote = newQuote(projectId);
    await save(quote);

    await call('POST', `/quotes/${quote.id}/approve`);

    expect((await projectOf(projectId)).status).toBe('Active');
  });

  it('approving keeps a Closed project Closed', async () => {
    const projectId = await makeProject('Closed');
    const quote = newQuote(projectId);
    await save(quote);

    await call('POST', `/quotes/${quote.id}/approve`);

    expect((await readQuote(quote.id))?.status).toBe('Approved');
    expect((await projectOf(projectId)).status).toBe('Closed');
  });

  it('approving keeps an Active project Active', async () => {
    const projectId = await makeProject('Active');
    const quote = newQuote(projectId, { status: 'Sent' });
    await save(quote);

    expect((await call('POST', `/quotes/${quote.id}/approve`)).status).toBe(204);

    expect((await readQuote(quote.id))?.status).toBe('Approved');
    expect((await projectOf(projectId)).status).toBe('Active');
  });

  it('a failure while moving the project rolls the approval back', async () => {
    const projectId = await makeProject('Quoting');
    const quote = newQuote(projectId, { status: 'Sent' });
    await save(quote);
    await db.execute(
      sql.raw(`create function refuse_project_update() returns trigger as $body$
        begin raise exception 'project update refused'; end $body$ language plpgsql`),
    );
    await db.execute(
      sql.raw(`create trigger refuse_update before update on project
        for each row when (old.id = '${projectId}') execute function refuse_project_update()`),
    );

    try {
      expect((await call('POST', `/quotes/${quote.id}/approve`)).status).toBe(500);
    } finally {
      await db.execute(sql.raw('drop trigger refuse_update on project'));
      await db.execute(sql.raw('drop function refuse_project_update()'));
    }

    expect((await readQuote(quote.id))?.status).toBe('Sent');
    expect((await projectOf(projectId)).status).toBe('Quoting');
  });

  it('approving an unknown quote answers 404 and changes nothing', async () => {
    const projectId = await makeProject('Quoting');
    await save(newQuote(projectId));

    const reply = await call('POST', `/quotes/${nextId('qv_none')}/approve`);

    expect(reply.status).toBe(404);
    expect((await projectOf(projectId)).status).toBe('Quoting');
    expect((await quotesOf(projectId))[0]?.status).toBe('Draft');
  });

  it("the project's approvedRevenue reflects the approval", async () => {
    const projectId = await makeProject();
    const quote = newQuote(projectId);
    await save(quote);
    expect((await projectOf(projectId)).approvedRevenue).toBe(0);

    await call('POST', `/quotes/${quote.id}/approve`);

    const expected = calculateApprovedProjectBudget([{ ...quote, status: 'Approved' }]);
    expect(expected).toBeGreaterThan(0);
    expect((await projectOf(projectId)).approvedRevenue).toBe(expected);
  });

  it('GET of an unknown quote answers 404', async () => {
    expect((await call('GET', `/quotes/${nextId('qv_none')}`)).status).toBe(404);
  });

  it('deleting a project removes its quotes', async () => {
    const quote = newQuote(await makeProject());
    await save(quote);

    await db.delete(t.project).where(eq(t.project.id, quote.projectId));

    expect(await readQuote(quote.id)).toBeUndefined();
  });

  it('reads quotes by project through an index', async () => {
    await expectIndexScan(db, quotesQuery('prj_q_1'), 'quote_group');
    await expectIndexScan(db, quotesQuery('prj_q_1'), 'quote_version');
  });
});

describe('quote templates', () => {
  it('lists the templates exactly as the app holds them', async () => {
    const reply = await call('GET', '/quote-templates');

    const { quoteTemplates } = reply.body as { quoteTemplates: QuoteTemplate[] };
    const byId = (a: QuoteTemplate, b: QuoteTemplate) => a.id.localeCompare(b.id);
    expect(reply.status).toBe(200);
    expect([...quoteTemplates].sort(byId)).toEqual(
      data.QUOTE_TEMPLATES.map((q) => ({ ...q })).sort(byId),
    );
  });
});

describe('quote access', () => {
  it('a project viewer reads quotes and templates but cannot save or approve', async () => {
    const quote = newQuote(await makeProject());
    await save(quote);

    expect((await call('GET', '/quotes', undefined, 'viewer')).status).toBe(200);
    expect((await call('GET', `/quotes/${quote.id}`, undefined, 'viewer')).status).toBe(200);
    expect((await call('GET', '/quote-templates', undefined, 'viewer')).status).toBe(200);
    expect((await save(newQuote(quote.projectId), 'viewer')).status).toBe(403);
    expect(
      (await call('PUT', `/quotes/${quote.id}`, { quote: { ...quote, status: 'Sent' } }, 'viewer'))
        .status,
    ).toBe(403);
    expect((await call('POST', `/quotes/${quote.id}/approve`, undefined, 'viewer')).status).toBe(
      403,
    );
  });

  it('a quote writer saves but cannot approve; an approver changes status and approves', async () => {
    const quote = newQuote(await makeProject());

    expect((await save(quote, 'quoter')).status).toBe(200);
    expect((await call('POST', `/quotes/${quote.id}/approve`, undefined, 'quoter')).status).toBe(
      403,
    );
    expect(
      (
        await call(
          'PUT',
          `/quotes/${quote.id}`,
          { quote: { ...quote, status: 'Sent' } },
          'approver',
        )
      ).status,
    ).toBe(200);
    expect((await call('POST', `/quotes/${quote.id}/approve`, undefined, 'approver')).status).toBe(
      204,
    );
  });

  it('a quote writer without approval cannot change a status or create an Approved quote', async () => {
    const quote = newQuote(await makeProject('Quoting'));
    await save(quote);
    const put = (body: Quote, token: string) =>
      call('PUT', `/quotes/${quote.id}`, { quote: body }, token);

    expect((await put({ ...quote, status: 'Approved' }, 'quoter')).status).toBe(403);
    expect((await put({ ...quote, status: 'Sent' }, 'quoter')).status).toBe(403);
    expect((await save(newQuote(quote.projectId, { status: 'Approved' }), 'quoter')).status).toBe(
      403,
    );
    expect((await readQuote(quote.id))?.status).toBe('Draft');
  });

  it('a quote writer may save content while the status stays as stored', async () => {
    const quote = newQuote(await makeProject('Quoting'));
    await save(quote);

    const reply = await call(
      'PUT',
      `/quotes/${quote.id}`,
      { quote: { ...quote, description: 'Reworded' } },
      'quoter',
    );

    expect(reply.status).toBe(200);
    expect((await readQuote(quote.id))?.description).toBe('Reworded');
    expect((await save(newQuote(quote.projectId), 'quoter')).status).toBe(200);
  });

  it('an approver may change a status and create an Approved quote', async () => {
    const quote = newQuote(await makeProject('Quoting'));
    await save(quote);

    expect(
      (
        await call(
          'PUT',
          `/quotes/${quote.id}`,
          { quote: { ...quote, status: 'Approved' } },
          'approver',
        )
      ).status,
    ).toBe(200);
    expect((await save(newQuote(quote.projectId, { status: 'Approved' }), 'approver')).status).toBe(
      200,
    );
  });

  it('a CRM-only user cannot read quotes', async () => {
    expect((await call('GET', '/quotes', undefined, 'crm')).status).toBe(403);
    expect((await call('GET', '/quote-templates', undefined, 'crm')).status).toBe(403);
  });
});
