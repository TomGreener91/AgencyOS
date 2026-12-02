// Request bodies and keys for the settings routes (config lists and custom fields).
import { z } from 'zod';
import type { ConfigListKey, SystemListKey } from '@/types';

const SYSTEM_KEYS = [
  'touchpointTypes',
  'relationshipLevels',
  'importanceLevels',
  'playbookSections',
  'tagGroups',
  'tags',
] as const satisfies readonly SystemListKey[];

// Fails to compile when a system list is added to the app but not to this table.
type MissingKeys = Exclude<SystemListKey, (typeof SYSTEM_KEYS)[number]>;
const allKeysCovered: MissingKeys extends never ? true : never = true;
void allKeysCovered;

/** A config list key: one of the system lists, or `cf_<fieldId>` for a custom field's options. */
export const listKey = z.union([
  z.enum(SYSTEM_KEYS),
  z.string().regex(/^cf_[\w-]+$/),
]) as z.ZodType<ConfigListKey>;

const attrValue = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);

const configItem = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int(),
  archived: z.boolean().optional(),
  description: z.string().optional(),
  color: z.string().optional(),
  icon: z.string().optional(),
  parentId: z.string().optional(),
  category: z.string().optional(),
  attrs: z.record(z.string(), attrValue).optional(),
});

/** One config list item to create or replace. */
export const configItemBody = z.object({ item: configItem });
export type ConfigItemBody = z.infer<typeof configItemBody>;

/** Whether an item is archived or restored. */
export const archiveBody = z.object({ archived: z.boolean() });
export type ArchiveBody = z.infer<typeof archiveBody>;

/** The ids of a list in their new order. */
export const reorderBody = z.object({ orderedIds: z.array(z.string().min(1)).max(1000) });
export type ReorderBody = z.infer<typeof reorderBody>;

const entity = z.enum(['person', 'organisation', 'project', 'touchpoint']);

/** A custom field's settings; options are edited as the `cf_` list, so any sent here are ignored. */
export const customFieldBody = z.object({
  field: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    kind: z.enum(['single', 'multi']),
    appliesTo: z.array(entity),
    required: z.boolean().optional(),
    filterable: z.boolean().optional(),
    showOnCards: z.boolean().optional(),
    reportable: z.boolean().optional(),
    inheritInTree: z.boolean().optional(),
    order: z.number().int(),
    archived: z.boolean().optional(),
  }),
});
export type CustomFieldBody = z.infer<typeof customFieldBody>;
