import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  countActiveFilters,
  parseFilters,
  serializeFilters,
  type FilterSchema,
} from '@/utils/filters';

/**
 * Binds a typed filter object to the route query so filtered views survive reloads, back/forward and sharing.
 */
export const useUrlFilters = <T>(schema: FilterSchema<T>, defaults: Partial<T> = {}) => {
  const route = useRoute();
  const router = useRouter();

  const filters = computed(() => parseFilters<T>(route.query, schema, defaults));

  const write = (next: Partial<T>): void => {
    const ownKeys = new Set(Object.keys(schema));
    const otherQuery = Object.fromEntries(
      Object.entries(route.query).filter(([key]) => !ownKeys.has(key)),
    );
    void router.replace({ query: { ...otherQuery, ...serializeFilters(next, schema, defaults) } });
  };

  /**
   * Sets (or clears, with undefined) one filter value.
   */
  const setFilter = <K extends keyof T>(key: K, value: T[K] | undefined): void => {
    const next = { ...filters.value };
    if (value === undefined) delete next[key];
    else next[key] = value;
    write(next);
  };

  /**
   * Applies several filter changes in one navigation; undefined values clear their key.
   */
  const setFilters = (patch: { [K in keyof T]?: T[K] | undefined }): void => {
    const next = { ...filters.value };
    for (const key of Object.keys(patch) as Array<keyof T>) {
      const value = patch[key];
      if (value === undefined) delete next[key];
      else next[key] = value;
    }
    write(next);
  };

  /**
   * Resets every filter to its default.
   */
  const clearAll = (): void => write({ ...defaults });

  const activeCount = computed(() => countActiveFilters(filters.value, schema, defaults));

  return { filters, setFilter, setFilters, clearAll, activeCount };
};
