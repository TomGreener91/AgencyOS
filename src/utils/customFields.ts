import type {
  CustomFieldDefinition,
  CustomFieldListKey,
  CustomFieldValues,
  TaggableEntity,
} from '@/types';
import { ancestorsOf, type OrgIndex } from '@/utils/orgTree';

/** Filter value that matches records with no answer for a field. */
export const NO_VALUE = 'none';

/** The config list key a custom field's values are stored under. */
export const customFieldListKey = (fieldId: string): CustomFieldListKey => `cf_${fieldId}`;

/** True when a config list key belongs to a custom field. */
export const isCustomFieldKey = (key: string): key is CustomFieldListKey => key.startsWith('cf_');

/** The field id a custom field's list key names. */
export const customFieldIdOf = (key: CustomFieldListKey): string => key.slice('cf_'.length);

/**
 * Lists the fields that apply to a record type, in admin order, hiding archived ones unless asked.
 */
export const fieldsFor = (
  entity: TaggableEntity,
  defs: CustomFieldDefinition[],
  opts: { includeArchived?: boolean } = {},
): CustomFieldDefinition[] =>
  defs
    .filter((d) => d.appliesTo.includes(entity) && (opts.includeArchived || !d.archived))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

/**
 * An organisation unit's answer for a field, inherited from the nearest ancestor when the field allows it.
 */
export const resolveFieldValues = (
  unitId: string,
  field: CustomFieldDefinition,
  index: OrgIndex,
): { values: string[]; inheritedFromId?: string } => {
  const own = index.byId.get(unitId)?.fields?.[field.id] ?? [];
  if (own.length || !field.inheritInTree) return { values: own };
  const ancestor = [...ancestorsOf(unitId, index)]
    .reverse()
    .find((a) => (a.fields?.[field.id] ?? []).length > 0);
  return ancestor
    ? { values: ancestor.fields?.[field.id] ?? [], inheritedFromId: ancestor.id }
    : { values: [] };
};

/**
 * Checks a record against field filters: a record matches a field when it shares any chosen value
 * (or has no answer and "none" is chosen); every filtered field must match.
 */
export const matchesFieldFilters = (
  valuesOf: (fieldId: string) => string[],
  filters: CustomFieldValues,
): boolean =>
  Object.entries(filters).every(([fieldId, wanted]) => {
    if (!wanted.length) return true;
    const values = valuesOf(fieldId);
    if (values.length === 0) return wanted.includes(NO_VALUE);
    return values.some((v) => wanted.includes(v));
  });

/**
 * Encodes field filters as one URL value, e.g. "market:uk|ie;skills:a"; undefined when nothing is set.
 */
export const serializeFieldFilters = (filters: CustomFieldValues): string | undefined => {
  const parts = Object.entries(filters)
    .filter(([, values]) => values.length > 0)
    .map(([fieldId, values]) => `${fieldId}:${values.join('|')}`);
  return parts.length ? parts.join(';') : undefined;
};

/**
 * Decodes field filters from their URL value, ignoring empty or malformed parts.
 */
export const parseFieldFilters = (raw: string | undefined): CustomFieldValues => {
  const result: CustomFieldValues = {};
  for (const part of (raw ?? '').split(';')) {
    const [fieldId, values] = part.split(':');
    const list = (values ?? '').split('|').filter(Boolean);
    if (fieldId && list.length) result[fieldId] = list;
  }
  return result;
};

/**
 * Names the required fields for a record type that have no answer.
 */
export const missingRequiredFields = (
  entity: TaggableEntity,
  defs: CustomFieldDefinition[],
  values: CustomFieldValues | undefined,
): string[] =>
  fieldsFor(entity, defs)
    .filter((d) => d.required && !(values?.[d.id] ?? []).length)
    .map((d) => d.name);

/**
 * Totals a measure per field value (a record with several values counts towards each), largest first.
 */
export const breakdownByField = (
  items: Array<{ values: string[]; weight: number }>,
): Array<{ valueId: string; total: number }> => {
  const totals = new Map<string, number>();
  for (const item of items) {
    const keys = item.values.length ? item.values : [NO_VALUE];
    for (const key of keys) totals.set(key, (totals.get(key) ?? 0) + item.weight);
  }
  return [...totals.entries()]
    .map(([valueId, total]) => ({ valueId, total }))
    .sort((a, b) => b.total - a.total || a.valueId.localeCompare(b.valueId));
};

/**
 * Counts records that hold an answer for a field (deciding archive vs delete) and those holding several.
 */
export const fieldUsage = (
  fieldId: string,
  records: Array<{ fields?: CustomFieldValues }>,
): { records: number; multiValued: number } =>
  records.reduce(
    (acc, r) => {
      const values = r.fields?.[fieldId] ?? [];
      return {
        records: acc.records + (values.length ? 1 : 0),
        multiValued: acc.multiValued + (values.length > 1 ? 1 : 0),
      };
    },
    { records: 0, multiValued: 0 },
  );
