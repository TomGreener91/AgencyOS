// Config lists and custom fields through the settings routes: reads match the sample data, writes
// land in the right tables, and only people who may manage config can change them.
import type { Request } from 'firebase-functions/v2/https';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CONFIG_LISTS, CUSTOM_FIELDS } from '@/data/initialData';
import type { ConfigItem, CustomFieldDefinition, SystemListKey } from '@/types';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import { loadConfigList, loadCustomFields } from '../../src/db/records/settings';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';
import { sql } from 'drizzle-orm';

const TOKENS: Record<string, { uid: string; email: string }> = {
  ron: { uid: 'uid_ron', email: 'ron@agency.com' },
  viewer: { uid: 'uid_viewer', email: 'viewer@agency.com' },
  projects: { uid: 'uid_jerry', email: 'jerry@agency.com' },
  configAdmin: { uid: 'uid_cfg', email: 'cfg@agency.com' },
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
  await db.insert(t.permission).values({
    id: 'perm_config_only',
    name: 'Config only',
    access: { admin: { enabled: true, actions: { manage_config: true } } },
  });
  await db
    .insert(t.staff)
    .values({ id: 'st_cfg', fullName: 'Config Admin', email: 'cfg@agency.com' });
  await db
    .insert(t.staffPermission)
    .values({ staffId: 'st_cfg', permissionId: 'perm_config_only' });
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

/** The sample item as the API answers it: falsy flags and empty attrs are left out. */
const answered = (item: ConfigItem): ConfigItem => {
  const { archived, attrs, ...rest } = item;
  return {
    ...rest,
    ...(archived ? { archived } : {}),
    ...(attrs && Object.keys(attrs).length > 0 ? { attrs } : {}),
  };
};

const SYSTEM_LISTS = Object.keys(CONFIG_LISTS).filter(
  (key) => !key.startsWith('cf_'),
) as SystemListKey[];

describe('config lists and custom fields', () => {
  it('returns each system list in order, as the sample data holds it', async () => {
    expect(SYSTEM_LISTS.length).toBeGreaterThan(0);
    for (const key of SYSTEM_LISTS) {
      const reply = await call('GET', `/settings/config-lists/${key}`);
      const expected = [...(CONFIG_LISTS[key] ?? [])]
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
        .map(answered);
      expect(reply.status).toBe(200);
      expect((reply.body as { items: ConfigItem[] }).items, key).toEqual(expected);
    }
  });

  it('returns custom fields with their options', async () => {
    const reply = await call('GET', '/settings/custom-fields');
    const { fields } = reply.body as { fields: CustomFieldDefinition[] };
    expect(reply.status).toBe(200);
    expect(fields.map((f) => f.id).sort()).toEqual(CUSTOM_FIELDS.map((f) => f.id).sort());
    const sample = CUSTOM_FIELDS.find((f) => (f.options ?? []).length > 0);
    if (!sample) throw new Error('no sample field with options');
    const field = fields.find((f) => f.id === sample.id);
    expect(field?.name).toBe(sample.name);
    expect(field?.options?.map((o) => o.id)).toEqual(
      [...(sample.options ?? [])]
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
        .map((o) => o.id),
    );
  });

  it('saves an option of a cf_ list onto its field', async () => {
    const [field] = await loadCustomFields(db);
    if (!field) throw new Error('no field');
    const option: ConfigItem = { id: 'opt_new', name: 'Brand new', order: 99, color: 'blue' };

    const saved = await call('PUT', `/settings/config-lists/cf_${field.id}/opt_new`, {
      item: option,
    });
    expect(saved.status).toBe(200);
    expect((saved.body as { item: ConfigItem }).item).toEqual(option);

    const listed = await call('GET', `/settings/config-lists/cf_${field.id}`);
    expect((listed.body as { items: ConfigItem[] }).items.at(-1)).toEqual(option);
    const [row] = await db
      .select()
      .from(t.customFieldOption)
      .where(eq(t.customFieldOption.id, 'opt_new'));
    expect(row?.fieldId).toBe(field.id);

    const archived = await call('POST', `/settings/config-lists/cf_${field.id}/opt_new/archive`, {
      archived: true,
    });
    expect((archived.body as { item: ConfigItem }).item.archived).toBe(true);
  });

  it('refuses an option for a field that does not exist', async () => {
    const reply = await call('PUT', '/settings/config-lists/cf_nope/o1', {
      item: { id: 'o1', name: 'x', order: 1 },
    });
    expect(reply.status).toBe(409);
  });

  it('renames and saves a system item, keeping its attrs', async () => {
    const [first] = await loadConfigList(db, 'touchpointTypes');
    if (!first) throw new Error('no touchpoint type');
    const renamed = { ...first, name: 'Renamed type' };
    const reply = await call('PUT', `/settings/config-lists/touchpointTypes/${first.id}`, {
      item: renamed,
    });
    expect(reply.status).toBe(200);
    expect((reply.body as { item: ConfigItem }).item).toEqual(renamed);
  });

  it('refuses an item id that belongs to another list', async () => {
    const [first] = await loadConfigList(db, 'touchpointTypes');
    if (!first) throw new Error('no touchpoint type');
    const reply = await call('PUT', `/settings/config-lists/tags/${first.id}`, { item: first });
    expect(reply.status).toBe(409);
    expect((await loadConfigList(db, 'touchpointTypes')).find((i) => i.id === first.id)).toEqual(
      first,
    );
  });

  it('reorders a list', async () => {
    const before = await loadConfigList(db, 'importanceLevels');
    const reversed = before.map((i) => i.id).reverse();

    const reply = await call('PUT', '/settings/config-lists/importanceLevels/order', {
      orderedIds: reversed,
    });

    expect(reply.status).toBe(200);
    const items = (reply.body as { items: ConfigItem[] }).items;
    expect(items.map((i) => i.id)).toEqual(reversed);
    expect(items.map((i) => i.order)).toEqual(reversed.map((_, i) => i + 1));
    expect((await loadConfigList(db, 'importanceLevels')).map((i) => i.id)).toEqual(reversed);
  });

  it('reorders the options of a cf_ list', async () => {
    const field = (await loadCustomFields(db)).find((f) => (f.options ?? []).length > 1);
    if (!field) throw new Error('no field with options');
    const reversed = (field.options ?? []).map((o) => o.id).reverse();

    const reply = await call('PUT', `/settings/config-lists/cf_${field.id}/order`, {
      orderedIds: reversed,
    });

    expect((reply.body as { items: ConfigItem[] }).items.map((i) => i.id)).toEqual(reversed);
  });

  it('saves a custom field without touching its stored options', async () => {
    const field = (await loadCustomFields(db)).find((f) => (f.options ?? []).length > 0);
    if (!field) throw new Error('no field with options');
    const { options, ...settings } = field;

    const reply = await call('PUT', `/settings/custom-fields/${field.id}`, {
      field: { ...settings, name: 'Renamed field' },
    });

    expect(reply.status).toBe(200);
    const saved = (reply.body as { field: CustomFieldDefinition }).field;
    expect(saved.name).toBe('Renamed field');
    expect(saved.options).toEqual(options);
  });

  it('creates a custom field with no options', async () => {
    const reply = await call('PUT', '/settings/custom-fields/cf_test_new', {
      field: { id: 'cf_test_new', name: 'Test', kind: 'single', appliesTo: ['person'], order: 50 },
    });
    expect(reply.status).toBe(200);
    expect((reply.body as { field: CustomFieldDefinition }).field).toMatchObject({
      id: 'cf_test_new',
      options: [],
    });
  });

  it('deleting a field removes its options and every answer to it', async () => {
    const [answer] = await db.select().from(t.personFieldAnswer).limit(1);
    if (!answer) throw new Error('sample data has no person answers');
    const [option] = await db
      .select()
      .from(t.customFieldOption)
      .where(eq(t.customFieldOption.id, answer.optionId));
    if (!option) throw new Error('answer without option');

    const reply = await call('DELETE', `/settings/custom-fields/${option.fieldId}`);

    expect(reply.status).toBe(200);
    const options = await db
      .select()
      .from(t.customFieldOption)
      .where(eq(t.customFieldOption.fieldId, option.fieldId));
    const answers = await db
      .select()
      .from(t.personFieldAnswer)
      .where(eq(t.personFieldAnswer.optionId, option.id));
    expect(options).toEqual([]);
    expect(answers).toEqual([]);
    expect((await loadCustomFields(db)).some((f) => f.id === option.fieldId)).toBe(false);
  });

  it('refuses config changes without manage_config', async () => {
    const [first] = await loadConfigList(db, 'touchpointTypes');
    if (!first) throw new Error('no touchpoint type');
    const attempts = await Promise.all([
      call('PUT', `/settings/config-lists/touchpointTypes/${first.id}`, { item: first }, 'viewer'),
      call(
        'POST',
        `/settings/config-lists/touchpointTypes/${first.id}/archive`,
        { archived: true },
        'viewer',
      ),
      call(
        'PUT',
        '/settings/config-lists/touchpointTypes/order',
        { orderedIds: [first.id] },
        'viewer',
      ),
      call('DELETE', '/settings/custom-fields/anything', undefined, 'viewer'),
    ]);
    expect(attempts.map((r) => r.status)).toEqual([403, 403, 403, 403]);
    expect(
      (await call('GET', '/settings/config-lists/touchpointTypes', undefined, 'viewer')).status,
    ).toBe(200);
  });

  it('answers a malformed list key with 400', async () => {
    expect((await call('GET', '/settings/config-lists/bogus')).status).toBe(400);
  });

  it('reads items by list and options by field through an index', async () => {
    await expectIndexScan(
      db,
      sql`select * from config_item where list = 'tags' order by "order"`,
      'config_item',
    );
    await expectIndexScan(
      db,
      sql`select * from custom_field_option where field_id = 'x' order by "order"`,
      'custom_field_option',
    );
  });
});

describe('staff without CRM access', () => {
  it('reads config lists and custom fields with Projects access alone', async () => {
    const lists = await call(
      'GET',
      '/settings/config-lists/touchpointTypes',
      undefined,
      'projects',
    );
    const fields = await call('GET', '/settings/custom-fields', undefined, 'projects');
    expect([lists.status, fields.status]).toEqual([200, 200]);
  });

  it('is refused the CRM reads', async () => {
    const counts = await call('GET', '/crm/activity/mine/counts', undefined, 'projects');
    const usage = await call('GET', '/crm/activity/field-usage/anything', undefined, 'projects');
    expect([counts.status, usage.status]).toEqual([403, 403]);
  });

  it('lets a config manager count a custom field usage without CRM view', async () => {
    const usage = await call('GET', '/crm/activity/field-usage/anything', undefined, 'configAdmin');
    expect(usage.status).toBe(200);
  });
});

describe('workspace feature settings', () => {
  it('defaults to empty overrides and lets any signed-in staff member read them', async () => {
    const reply = await call('GET', '/settings/features', undefined, 'viewer');
    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({ features: {} });
  });

  it('refuses updates without admin manage_config', async () => {
    const reply = await call(
      'PUT',
      '/settings/features',
      { features: { 'crm.people.revenueMetric': false } },
      'viewer',
    );
    expect(reply.status).toBe(403);
  });

  it('rejects unknown feature keys with 400', async () => {
    const reply = await call(
      'PUT',
      '/settings/features',
      { features: { 'crm.not_a_real_feature': false } },
      'configAdmin',
    );
    expect(reply.status).toBe(400);
  });

  it('persists disabled feature overrides and strips enabled defaults', async () => {
    const saved = await call(
      'PUT',
      '/settings/features',
      {
        features: {
          'crm.people.revenueMetric': false,
          'crm.people.openPipelineMetric': true,
          'pages.projects': false,
        },
      },
      'configAdmin',
    );
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({
      features: {
        'crm.people.revenueMetric': false,
        'pages.projects': false,
      },
    });

    const readBack = await call('GET', '/settings/features', undefined, 'projects');
    expect(readBack.status).toBe(200);
    expect(readBack.body).toEqual({
      features: {
        'crm.people.revenueMetric': false,
        'pages.projects': false,
      },
    });

    const cleared = await call('PUT', '/settings/features', { features: {} }, 'configAdmin');
    expect(cleared.status).toBe(200);
    expect(cleared.body).toEqual({ features: {} });
  });
});
