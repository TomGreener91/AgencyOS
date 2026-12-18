// Reads admin config lists and custom fields as the app's own records. Rows come back ordered by
// their `order`, then id, and empty optional values are left out so records match the app's types.
import { asc, eq, inArray } from 'drizzle-orm';
import type { FeatureOverrides } from '@/constants/features';
import type { ConfigItem, CustomFieldDefinition, SystemListKey, TaggableEntity } from '@/types';
import { normalizeFeatureOverrides } from '@/utils/features';
import type { Db } from '../client';
import * as t from '../schema';

type OptionalValue<K extends string, V> = Partial<Record<K, V>>;

const optional = <K extends string, V>(key: K, value: V | null): OptionalValue<K, V> =>
  value === null ? {} : ({ [key]: value } as OptionalValue<K, V>);

const appearance = (row: {
  color: string | null;
  icon: string | null;
  description: string | null;
}): Pick<ConfigItem, 'color' | 'icon' | 'description'> => ({
  ...optional('color', row.color as ConfigItem['color'] | null),
  ...optional('icon', row.icon as ConfigItem['icon'] | null),
  ...optional('description', row.description),
});

const toConfigItem = (row: typeof t.configItem.$inferSelect): ConfigItem => ({
  id: row.id,
  name: row.name,
  order: row.order,
  ...(row.archived ? { archived: true } : {}),
  ...appearance(row),
  ...optional('parentId', row.parentId),
  ...(Object.keys(row.attrs as object).length > 0
    ? { attrs: row.attrs as NonNullable<ConfigItem['attrs']> }
    : {}),
});

const toOption = (row: typeof t.customFieldOption.$inferSelect): ConfigItem => ({
  id: row.id,
  name: row.name,
  order: row.order,
  ...(row.archived ? { archived: true } : {}),
  ...appearance(row),
  ...(row.shortCode ? { attrs: { shortCode: row.shortCode } } : {}),
});

/** Lists every item, archived included, of one system config list in admin order. */
export async function loadConfigList(db: Db, key: SystemListKey): Promise<ConfigItem[]> {
  const rows = await db
    .select()
    .from(t.configItem)
    .where(eq(t.configItem.list, key))
    .orderBy(asc(t.configItem.order), asc(t.configItem.id));
  return rows.map(toConfigItem);
}

/** Lists the options of the given custom fields (all fields when `fieldIds` is undefined), grouped by field. */
async function optionsByField(
  db: Db,
  fieldIds: readonly string[] | undefined,
): Promise<Map<string, ConfigItem[]>> {
  if (fieldIds?.length === 0) return new Map();
  const rows = await db
    .select()
    .from(t.customFieldOption)
    .where(fieldIds ? inArray(t.customFieldOption.fieldId, [...fieldIds]) : undefined)
    .orderBy(asc(t.customFieldOption.order), asc(t.customFieldOption.id));
  const grouped = new Map<string, ConfigItem[]>();
  for (const row of rows)
    grouped.set(row.fieldId, [...(grouped.get(row.fieldId) ?? []), toOption(row)]);
  return grouped;
}

/** Lists one custom field's options in admin order; empty when the field has none or does not exist. */
export async function loadFieldOptions(db: Db, fieldId: string): Promise<ConfigItem[]> {
  return (await optionsByField(db, [fieldId])).get(fieldId) ?? [];
}

/** Lists custom field definitions (every field, or only `ids`), each with its options. */
export async function loadCustomFields(
  db: Db,
  ids?: readonly string[],
): Promise<CustomFieldDefinition[]> {
  if (ids?.length === 0) return [];
  const rows = await db
    .select()
    .from(t.customField)
    .where(ids ? inArray(t.customField.id, [...ids]) : undefined)
    .orderBy(asc(t.customField.order), asc(t.customField.id));
  const options = await optionsByField(db, ids);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    appliesTo: row.appliesTo as TaggableEntity[],
    ...(row.required ? { required: true } : {}),
    ...(row.filterable ? { filterable: true } : {}),
    ...(row.showOnCards ? { showOnCards: true } : {}),
    ...(row.reportable ? { reportable: true } : {}),
    ...(row.inheritInTree ? { inheritInTree: true } : {}),
    order: row.order,
    ...(row.archived ? { archived: true } : {}),
    options: options.get(row.id) ?? [],
  }));
}

/** Reads the workspace's runtime feature overrides (`app_setting` key `features`); absent keys default to enabled. */
export async function loadFeatureOverrides(db: Db): Promise<FeatureOverrides> {
  const [row] = await db.select().from(t.appSetting).where(eq(t.appSetting.key, 'features'));
  if (!row || typeof row.value !== 'object' || row.value === null) return {};
  return normalizeFeatureOverrides(row.value as Record<string, unknown>);
}
