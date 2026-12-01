// Drives the Actions page: URL-synced filters, cursor pages from the `queryActions` callable
// (search resolves people's names to ids here, since the server loads no people), the caller's
// open and overdue counts by `count()`, urgency groups and removable chips.
import { storeToRefs } from 'pinia';
import { computed, onMounted, ref, watch } from 'vue';
import { useListPages } from '@/composables/useListPages';
import { PAGE_SIZE } from '@/composables/usePagination';
import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
import { useUrlFilters } from '@/composables/useUrlFilters';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import { useCrmActivityStore } from '@/stores/crmActivity.store';
import { useToastStore } from '@/stores/toast.store';
import {
  ACTION_FILTER_DEFAULTS,
  ACTION_FILTER_SCHEMA,
  groupActionsByDue,
  type ActionFilters,
} from '@/utils/actionFilters';
import { resolveNameMatches } from '@/utils/actionQuery';
import { formatDateKey } from '@/utils/date';
import type { FilterChip } from '@/utils/filters';
import { logger } from '@/utils/logger';
import { pathOf } from '@/utils/orgTree';

/**
 * Drives the Actions page: mine/all and status views, URL-synced filters, server pages, urgency groups and chips.
 */
export const useActionList = () => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const activity = useCrmActivityStore();
  const { stakeholders, orgIndex, isLoaded } = storeToRefs(crmStore);
  const { revision } = storeToRefs(activity);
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
  const today = formatDateKey(now);

  // Waits for the people to load, so a name search doesn't first run without its matches.
  const request = computed(() =>
    isLoaded.value
      ? {
          filters: filters.value,
          nameMatches: resolveNameMatches(filters.value.q, stakeholders.value),
        }
      : undefined,
  );

  const { page, truncated, loading, next, prev } = useListPages(
    request,
    (r: { filters: Partial<ActionFilters>; nameMatches?: string[][] }, cursor) =>
      activity.actionsPage({ ...r, pageSize: PAGE_SIZE.rows, cursor, today }),
    { pageSize: PAGE_SIZE.rows, errorMessage: 'Unable to load actions.' },
  );
  const groups = computed(() => groupActionsByDue(page.value.items, now));

  const mineOpen = ref<number>();
  const mineOverdue = ref<number>();
  const loadOwnCounts = async (): Promise<void> => {
    const id = staffId.value;
    if (!id) return;
    try {
      const counts = await activity.ownActionCounts(id, today);
      mineOpen.value = counts.open;
      mineOverdue.value = counts.overdue;
    } catch (err: unknown) {
      // The badge and overdue note stay hidden; the list itself still loads.
      logger.error('[crm] own action counts failed', err);
      useToastStore().error('Unable to count your actions.');
    }
  };
  watch([staffId, revision], () => void loadOwnCounts(), { immediate: true });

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
    truncated,
    loading,
    next,
    prev,
    page,
    groups,
    chips,
    removeChip,
    mineOpen,
    mineOverdue,
    isLoaded,
  };
};
