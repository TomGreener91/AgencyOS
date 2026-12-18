// Writes admin config lists and custom fields. A custom field's options live in their own table but
// are addressed as the `cf_<fieldId>` list, exactly as the app's list keys name them.
import { and, eq } from 'drizzle-orm';
import type { FeatureOverrides } from '@/constants/features';
import type { ConfigItem, ConfigListKey, CustomFieldDefinition } from '@/types';
import { customFieldIdOf, isCustomFieldKey } from '@/utils/customFields';
import { normalizeFeatureOverrides } from '@/utils/features';
import * as t from '../schema';
import { none } from '../values';
import type { Tx } from './crm';

const appearance = (item: ConfigItem) => ({
  name: item.name,
  order: item.order,
  color: none(item.color),
  icon: none(item.icon),
  description: none(item.description),
  archived: item.archived ?? false,
});

const optionShortCode = (item: ConfigItem): string | null => {
  const code = item.attrs?.shortCode;
  return typeof code === 'string' && code.trim() ? code.trim() : null;
};

/** Creates or replaces one list item; false when the id already belongs to another list or the field is missing. */
export async function saveConfigItem(
  tx: Tx,
  key: ConfigListKey,
  item: ConfigItem,
): Promise<boolean> {
  if (isCustomFieldKey(key)) {
    const fieldId = customFieldIdOf(key);
    const [field] = await tx.select().from(t.customField).where(eq(t.customField.id, fieldId));
    if (!field) return false;
    const option = { ...appearance(item), shortCode: optionShortCode(item) };
    const saved = await tx
      .insert(t.customFieldOption)
      .values({ id: item.id, fieldId, ...option })
      .onConflictDoUpdate({
        target: t.customFieldOption.id,
        set: option,
        setWhere: eq(t.customFieldOption.fieldId, fieldId),
      })
      .returning({ id: t.customFieldOption.id });
    return saved.length > 0;
  }
  const row = { ...appearance(item), parentId: none(item.parentId), attrs: item.attrs ?? {} };
  const saved = await tx
    .insert(t.configItem)
    .values({ id: item.id, list: key, ...row })
    .onConflictDoUpdate({
      target: t.configItem.id,
      set: row,
      setWhere: eq(t.configItem.list, key),
    })
    .returning({ id: t.configItem.id });
  return saved.length > 0;
}

/** Archives or restores one list item; false when the list has no such item. */
export async function archiveConfigItem(
  tx: Tx,
  key: ConfigListKey,
  id: string,
  archived: boolean,
): Promise<boolean> {
  const updated = isCustomFieldKey(key)
    ? await tx
        .update(t.customFieldOption)
        .set({ archived })
        .where(
          and(
            eq(t.customFieldOption.id, id),
            eq(t.customFieldOption.fieldId, customFieldIdOf(key)),
          ),
        )
        .returning({ id: t.customFieldOption.id })
    : await tx
        .update(t.configItem)
        .set({ archived })
        .where(and(eq(t.configItem.id, id), eq(t.configItem.list, key)))
        .returning({ id: t.configItem.id });
  return updated.length > 0;
}

/** Numbers the listed items 1, 2, 3 in the order given and leaves the list's other items as they are. */
export async function reorderConfigList(
  tx: Tx,
  key: ConfigListKey,
  orderedIds: readonly string[],
): Promise<void> {
  for (const [index, id] of orderedIds.entries()) {
    if (isCustomFieldKey(key)) {
      await tx
        .update(t.customFieldOption)
        .set({ order: index + 1 })
        .where(
          and(
            eq(t.customFieldOption.id, id),
            eq(t.customFieldOption.fieldId, customFieldIdOf(key)),
          ),
        );
    } else {
      await tx
        .update(t.configItem)
        .set({ order: index + 1 })
        .where(and(eq(t.configItem.id, id), eq(t.configItem.list, key)));
    }
  }
}

/** Creates or replaces a custom field's settings; its stored options are kept, whatever `field.options` holds. */
export async function saveCustomField(tx: Tx, field: CustomFieldDefinition): Promise<void> {
  const settings = {
    name: field.name,
    kind: field.kind,
    appliesTo: [...field.appliesTo],
    required: field.required ?? false,
    filterable: field.filterable ?? false,
    showOnCards: field.showOnCards ?? false,
    reportable: field.reportable ?? false,
    inheritInTree: field.inheritInTree ?? false,
    order: field.order,
    archived: field.archived ?? false,
  };
  await tx
    .insert(t.customField)
    .values({ id: field.id, ...settings })
    .onConflictDoUpdate({ target: t.customField.id, set: settings });
}

/** Deletes a custom field; its options and every answer to them go with it. */
export async function deleteCustomField(tx: Tx, id: string): Promise<void> {
  await tx.delete(t.customField).where(eq(t.customField.id, id));
}

/** Replaces the workspace's runtime feature overrides, storing only disabled keys. */
export async function saveFeatureOverrides(
  tx: Tx,
  features: FeatureOverrides,
): Promise<FeatureOverrides> {
  const normalized = normalizeFeatureOverrides(features);
  await tx
    .insert(t.appSetting)
    .values({ key: 'features', value: normalized })
    .onConflictDoUpdate({ target: t.appSetting.key, set: { value: normalized } });
  return normalized;
}
