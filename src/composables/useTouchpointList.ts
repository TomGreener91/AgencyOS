import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
import { PAGE_SIZE, usePagination } from '@/composables/usePagination';
import { useUrlFilters } from '@/composables/useUrlFilters';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import type { FilterChip } from '@/utils/filters';
import { formatDate } from '@/utils/format';
import { pathOf } from '@/utils/orgTree';
import {
  filterTouchpoints,
  TOUCHPOINT_FILTER_DEFAULTS,
  TOUCHPOINT_FILTER_SCHEMA,
  type TouchpointFilters,
} from '@/utils/touchpointFilters';

/**
 * Drives the Touchpoints list: URL-synced filters and page, newest-first results and removable chips.
 */
export const useTouchpointList = () => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const { engagements, actions, orgIndex, stakeholderLookup, projectLookup } =
    storeToRefs(crmStore);
  const { staffName } = useStakeholderLabels();
  const { filters, setFilter, setFilters, clearAll } = useUrlFilters(
    TOUCHPOINT_FILTER_SCHEMA,
    TOUCHPOINT_FILTER_DEFAULTS,
  );

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const results = computed(() =>
    filterTouchpoints(engagements.value, filters.value, {
      index: orgIndex.value,
      actions: actions.value,
    }),
  );

  const { page, setPage } = usePagination(results, {
    pageSize: PAGE_SIZE.rows,
    queryKey: 'page',
    resetOn: () => JSON.stringify(filters.value),
  });

  const chips = computed<FilterChip[]>(() => {
    const f = filters.value;
    const out: FilterChip[] = [];
    if (f.q) out.push({ id: 'q', key: 'q', label: `“${f.q}”` });
    if (f.scope) {
      out.push({
        id: 'scope',
        key: 'scope',
        label: `${pathOf(f.scope, orgIndex.value)}${f.subUnits === false ? ' (this unit only)' : ''}`,
      });
    }
    for (const id of f.typeIds ?? []) {
      out.push({
        id: `type:${id}`,
        key: 'typeIds',
        value: id,
        label: `Type: ${configLists.lookup('touchpointTypes').get(id)?.name ?? id}`,
      });
    }
    for (const id of f.staffIds ?? []) {
      out.push({
        id: `staff:${id}`,
        key: 'staffIds',
        value: id,
        label: `Team: ${staffName(id) ?? id}`,
      });
    }
    for (const id of f.stakeholderIds ?? []) {
      out.push({
        id: `person:${id}`,
        key: 'stakeholderIds',
        value: id,
        label: `With: ${stakeholderLookup.value.get(id)?.fullName ?? id}`,
      });
    }
    for (const id of f.shownProjectIds ?? []) {
      out.push({
        id: `shown:${id}`,
        key: 'shownProjectIds',
        value: id,
        label: `Shown: ${projectLookup.value.get(id)?.name ?? id}`,
      });
    }
    if (f.from) out.push({ id: 'from', key: 'from', label: `From ${formatDate(f.from)}` });
    if (f.to) out.push({ id: 'to', key: 'to', label: `To ${formatDate(f.to)}` });
    if (f.openActions) out.push({ id: 'open', key: 'openActions', label: 'Open actions' });
    return out;
  });

  /**
   * Removes the filter behind one chip.
   */
  const removeChip = (chip: FilterChip): void => {
    const key = chip.key as keyof TouchpointFilters;
    if (chip.value !== undefined) {
      const current = (filters.value[key] as string[] | undefined) ?? [];
      setFilter(key, current.filter((v) => v !== chip.value) as never);
    } else if (key === 'scope') {
      setFilters({ scope: undefined, subUnits: undefined });
    } else {
      setFilter(key, undefined);
    }
  };

  return { filters, setFilter, clearAll, results, page, setPage, chips, removeChip };
};
