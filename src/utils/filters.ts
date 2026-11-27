import type { LocationQuery } from 'vue-router';

export type FilterFieldType = 'string' | 'string[]' | 'boolean';

export type FilterSchema<T> = { [K in keyof T]-?: FilterFieldType };

const firstValue = (raw: LocationQuery[string]): string | undefined => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? value : undefined;
};

const isEmpty = (value: unknown): boolean =>
  value === undefined || value === '' || (Array.isArray(value) && value.length === 0);

const sameValue = (a: unknown, b: unknown): boolean =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((v, i) => v === b[i])
    : a === b;

/**
 * Reads typed filters from a route query, applying defaults for absent keys.
 */
export const parseFilters = <T>(
  query: LocationQuery,
  schema: FilterSchema<T>,
  defaults: Partial<T> = {},
): Partial<T> => {
  const result: Partial<T> = { ...defaults };
  for (const key of Object.keys(schema) as Array<keyof T & string>) {
    const raw = firstValue(query[key]);
    if (raw === undefined) continue;
    const type = schema[key];
    if (type === 'boolean') {
      if (raw === '1' || raw === '0') result[key] = (raw === '1') as T[typeof key];
    } else if (type === 'string[]') {
      const list = raw.split(',').filter(Boolean);
      if (list.length) result[key] = list as T[typeof key];
    } else if (raw) {
      result[key] = raw as T[typeof key];
    }
  }
  return result;
};

/**
 * Writes typed filters to query strings, omitting empty values and values equal to their default.
 */
export const serializeFilters = <T>(
  filters: Partial<T>,
  schema: FilterSchema<T>,
  defaults: Partial<T> = {},
): Record<string, string> => {
  const query: Record<string, string> = {};
  for (const key of Object.keys(schema) as Array<keyof T & string>) {
    const value = filters[key];
    if (isEmpty(value) || sameValue(value, defaults[key])) continue;
    const type = schema[key];
    if (type === 'boolean') query[key] = value ? '1' : '0';
    else if (type === 'string[]') query[key] = (value as string[]).join(',');
    else query[key] = String(value);
  }
  return query;
};

/**
 * Counts filters that differ from their defaults, for "n filters active" badges.
 */
export const countActiveFilters = <T>(
  filters: Partial<T>,
  schema: FilterSchema<T>,
  defaults: Partial<T> = {},
): number => Object.keys(serializeFilters(filters, schema, defaults)).length;

/** A removable chip describing one active filter value. */
export type FilterChip = { id: string; key: string; value?: string; label: string };
