import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { PAGE_SIZE, usePagination } from '@/composables/usePagination';
import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
import { useUrlFilters } from '@/composables/useUrlFilters';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import type { ActionItem } from '@/types';
import {
  ACTION_FILTER_DEFAULTS,
  ACTION_FILTER_SCHEMA,
  filterActions,
  groupActionsByDue,
  type ActionFilters,
} from '@/utils/actionFilters';
import { isOverdue } from '@/utils/cadence';
import type { FilterChip } from '@/utils/filters';
import { pathOf } from '@/utils/orgTree';

/**
 * Drives the Actions page: mine/all and status views, URL-synced filters, urgency groups and chips.
 */
export const useActionList = () => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const { actions, engagementLookup, stakeholderLookup, stakeholders, orgIndex, isLoaded } =
    storeToRefs(crmStore);
  const { staffName } = useStakeholderLabels();
  const { filters, setFilter, setFilters, clearAll } = useUrlFilters(
    ACTION_FILTER_SCHEMA,
    ACTION_FILTER_DEFAULTS,
  );

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const staffId = computed(() => authStore.currentUser?.id);
  const now = new Date();

  const personUnit = computed(() => new Map(stakeholders.value.map((s) => [s.id, s.clientId])));
  const describe = (a: ActionItem): string =>
    [
      a.touchpointId ? engagementLookup.value.get(a.touchpointId)?.subject : '',
      ...a.stakeholderIds.map((id) => stakeholderLookup.value.get(id)?.fullName),
      a.clientId ? orgIndex.value.byId.get(a.clientId)?.name : '',
    ].join(' ');

  const results = computed(() =>
    filterActions(actions.value, filters.value, {
      index: orgIndex.value,
      staffId: staffId.value,
      now,
      personUnit: personUnit.value,
      describe,
    }),
  );
  const { page, setPage } = usePagination(results, {
    pageSize: PAGE_SIZE.rows,
    queryKey: 'page',
    resetOn: () => JSON.stringify(filters.value),
  });
  const groups = computed(() => groupActionsByDue(page.value.items, now));

  const mineOpen = computed(
    () => actions.value.filter((a) => !a.completedAt && a.ownerId === staffId.value).length,
  );
  const mineOverdue = computed(
    () =>
      actions.value.filter(
        (a) => !a.completedAt && a.ownerId === staffId.value && isOverdue(a.dueDate, now),
      ).length,
  );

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
    if (!f.mine) {
      for (const id of f.ownerIds ?? []) {
        out.push({
          id: `owner:${id}`,
          key: 'ownerIds',
          value: id,
          label: `Owner: ${staffName(id) ?? id}`,
        });
      }
    }
    return out;
  });

  /**
   * Removes the filter behind one chip.
   */
  const removeChip = (chip: FilterChip): void => {
    const key = chip.key as keyof ActionFilters;
    if (chip.value !== undefined) {
      const current = filters.value.ownerIds ?? [];
      setFilter(
        'ownerIds',
        current.filter((v) => v !== chip.value),
      );
    } else if (key === 'scope') {
      setFilters({ scope: undefined, subUnits: undefined });
    } else {
      setFilter(key, undefined);
    }
  };

  return {
    filters,
    setFilter,
    clearAll,
    results,
    page,
    setPage,
    groups,
    chips,
    removeChip,
    mineOpen,
    mineOverdue,
    isLoaded,
  };
};
