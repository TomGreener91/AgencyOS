// Settings routes: admin config lists (system lists and custom field options) and custom fields.
import type { ConfigItem } from '@/types';
import { customFieldIdOf, isCustomFieldKey } from '@/utils/customFields';
import type { Db } from '../../db/client';
import {
  loadConfigList,
  loadCustomFields,
  loadFeatureOverrides,
  loadFieldOptions,
} from '../../db/records/settings';
import {
  archiveConfigItem,
  deleteCustomField,
  reorderConfigList,
  saveConfigItem,
  saveCustomField,
  saveFeatureOverrides,
} from '../../db/writes/settings';
import { ApiError, type Access } from '../access';
import type { Route } from '../router';
import {
  archiveBody,
  configItemBody,
  customFieldBody,
  featuresBody,
  listKey,
  reorderBody,
  type ArchiveBody,
  type ConfigItemBody,
  type CustomFieldBody,
  type FeaturesBody,
  type ReorderBody,
} from '../schemas/settings';

const SETTINGS_VIEW: Access = [
  ['crm', 'view'],
  ['admin', 'view'],
  ['projects', 'view'],
];
const MANAGE_CONFIG: Access = [['admin', 'manage_config']];

/** Reads one list as the app addresses it: a system list, or a custom field's options. */
const readList = async (db: Db, raw: string | undefined): Promise<ConfigItem[]> => {
  const key = listKey.parse(raw);
  return isCustomFieldKey(key)
    ? loadFieldOptions(db, customFieldIdOf(key))
    : loadConfigList(db, key);
};

const gone = (what: string): ApiError => new ApiError(404, `That ${what} no longer exists.`);

/** The list's item with this id after a write, or a 404 when it is not there. */
const itemOf = async (db: Db, raw: string | undefined, id: string): Promise<ConfigItem> => {
  const item = (await readList(db, raw)).find((i) => i.id === id);
  if (!item) throw gone('item');
  return item;
};

/** The settings write routes; the order route comes first so `order` is never read as an item id. */
const writeRoutes: [
  Route<ReorderBody>,
  Route<ConfigItemBody>,
  Route<ArchiveBody>,
  Route<CustomFieldBody>,
  Route<undefined>,
  Route<FeaturesBody>,
] = [
  {
    method: 'PUT',
    pattern: /^\/settings\/config-lists\/([\w-]+)\/order$/,
    access: MANAGE_CONFIG,
    body: reorderBody,
    run: async ({ db, params: [raw], body }) => {
      const key = listKey.parse(raw);
      if (
        isCustomFieldKey(key) &&
        (await loadCustomFields(db, [customFieldIdOf(key)])).length === 0
      )
        throw gone('custom field');
      await db.transaction((tx) => reorderConfigList(tx, key, body.orderedIds));
      return { items: await readList(db, key) };
    },
  },
  {
    method: 'PUT',
    pattern: /^\/settings\/config-lists\/([\w-]+)\/([\w-]+)$/,
    access: MANAGE_CONFIG,
    body: configItemBody,
    run: async ({ db, params: [raw, id = ''], body }) => {
      const key = listKey.parse(raw);
      if (id !== body.item.id) throw new ApiError(400, 'The record does not match its address.');
      const saved = await db.transaction((tx) => saveConfigItem(tx, key, body.item as ConfigItem));
      if (!saved)
        throw new ApiError(409, 'That item belongs to another list, or its field is gone.');
      return { item: await itemOf(db, key, id) };
    },
  },
  {
    method: 'POST',
    pattern: /^\/settings\/config-lists\/([\w-]+)\/([\w-]+)\/archive$/,
    access: MANAGE_CONFIG,
    body: archiveBody,
    run: async ({ db, params: [raw, id = ''], body }) => {
      const key = listKey.parse(raw);
      const found = await db.transaction((tx) => archiveConfigItem(tx, key, id, body.archived));
      if (!found) throw gone('item');
      return { item: await itemOf(db, key, id) };
    },
  },
  {
    method: 'PUT',
    pattern: /^\/settings\/custom-fields\/([\w-]+)$/,
    access: MANAGE_CONFIG,
    body: customFieldBody,
    run: async ({ db, params: [id = ''], body }) => {
      if (id !== body.field.id) throw new ApiError(400, 'The record does not match its address.');
      await db.transaction((tx) => saveCustomField(tx, body.field));
      const [field] = await loadCustomFields(db, [id]);
      if (!field) throw gone('custom field');
      return { field };
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/settings\/custom-fields\/([\w-]+)$/,
    access: MANAGE_CONFIG,
    run: async ({ db, params: [id = ''] }) => {
      await db.transaction((tx) => deleteCustomField(tx, id));
      return { deleted: id };
    },
  },
  {
    method: 'PUT',
    pattern: /^\/settings\/features$/,
    access: MANAGE_CONFIG,
    body: featuresBody,
    run: async ({ db, body }) => ({
      features: await db.transaction((tx) => saveFeatureOverrides(tx, body.features)),
    }),
  },
];

/** The settings module's routes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const settingsRoutes: Route<any>[] = [
  ...writeRoutes,
  {
    method: 'GET',
    pattern: /^\/settings\/features$/,
    access: 'staff',
    run: async ({ db }) => ({ features: await loadFeatureOverrides(db) }),
  },
  {
    method: 'GET',
    pattern: /^\/settings\/config-lists\/([\w-]+)$/,
    access: SETTINGS_VIEW,
    run: async ({ db, params: [raw] }) => ({ items: await readList(db, raw) }),
  },
  {
    method: 'GET',
    pattern: /^\/settings\/custom-fields$/,
    access: SETTINGS_VIEW,
    run: async ({ db }) => ({ fields: await loadCustomFields(db) }),
  },
];
