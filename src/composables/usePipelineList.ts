import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
import { useUrlFilters } from '@/composables/useUrlFilters';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useConfigStore } from '@/stores/config.store';
import { useCrmStore } from '@/stores/crm.store';
import { useSettingsStore } from '@/stores/settings.store';
import type { FilterChip } from '@/utils/filters';
import { formatCurrency } from '@/utils/format';
import { projectOutcome } from '@/utils/pipeline';
import {
  filterPipeline,
  PIPELINE_FILTER_DEFAULTS,
  PIPELINE_FILTER_SCHEMA,
  type PipelineFilters,
} from '@/utils/pipelineFilters';
import { pathOf } from '@/utils/orgTree';

const OUTCOME_LABELS: Record<string, string> = {
  open: 'Being pursued',
  won: 'Won',
  lost: 'Lost',
};
const OUTCOME_ORDER: Record<string, number> = { open: 0, won: 1, lost: 2 };

/**
 * Drives the Pipeline list of projects: URL-synced filters, sorted results and removable chips.
 */
export const usePipelineList = () => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const { projects, orgIndex, stakeholderLookup, engagements } = storeToRefs(crmStore);
  const { staffName } = useStakeholderLabels();
  const { sectors, regions } = storeToRefs(useConfigStore());
  const { scoringModel } = storeToRefs(useSettingsStore());
  const { filters, setFilter, setFilters, clearAll } = useUrlFilters(
    PIPELINE_FILTER_SCHEMA,
    PIPELINE_FILTER_DEFAULTS,
  );

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const results = computed(() =>
    filterPipeline(projects.value, filters.value, {
      index: orgIndex.value,
      stakeholders: stakeholderLookup.value,
      engagements: engagements.value,
    }).sort(
      (a, b) =>
        (OUTCOME_ORDER[projectOutcome(a)] ?? 0) - (OUTCOME_ORDER[projectOutcome(b)] ?? 0) ||
        a.name.localeCompare(b.name),
    ),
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
    for (const id of f.statuses ?? []) {
      out.push({ id: `status:${id}`, key: 'statuses', value: id, label: `Status: ${id}` });
    }
    for (const id of f.outcomes ?? []) {
      out.push({
        id: `outcome:${id}`,
        key: 'outcomes',
        value: id,
        label: OUTCOME_LABELS[id] ?? id,
      });
    }
    for (const id of f.strategicValues ?? []) {
      out.push({ id: `sv:${id}`, key: 'strategicValues', value: id, label: `Strategic: ${id}` });
    }
    for (const id of f.leadIds ?? []) {
      out.push({
        id: `lead:${id}`,
        key: 'leadIds',
        value: id,
        label: `Lead: ${staffName(id) ?? id}`,
      });
    }
    const named: [keyof PipelineFilters, string, (id: string) => string | undefined][] = [
      ['sectorIds', 'Sector', (id) => sectors.value.find((s) => s.id === id)?.name],
      ['marketIds', 'Market', (id) => configLists.lookup('markets').get(id)?.name],
      ['regionIds', 'Region', (id) => regions.value.find((r) => r.id === id)?.name],
      ['tagIds', 'Tag', (id) => configLists.lookup('tags').get(id)?.name],
    ];
    for (const [key, prefix, nameOf] of named) {
      for (const id of (f[key] as string[] | undefined) ?? []) {
        out.push({ id: `${key}:${id}`, key, value: id, label: `${prefix}: ${nameOf(id) ?? id}` });
      }
    }
    if (f.minValueScore) {
      const score = Number(f.minValueScore);
      const label = scoringModel.value?.opportunityValueScale.labels[score];
      out.push({
        id: 'minValueScore',
        key: 'minValueScore',
        label: `Value score ≥ ${f.minValueScore}${label ? ` (${label})` : ''}`,
      });
    }
    if (f.minEstimated)
      out.push({
        id: 'min',
        key: 'minEstimated',
        label: `≥ ${formatCurrency(Number(f.minEstimated) || 0)}`,
      });
    if (f.maxEstimated)
      out.push({
        id: 'max',
        key: 'maxEstimated',
        label: `≤ ${formatCurrency(Number(f.maxEstimated) || 0)}`,
      });
    if (f.influenced) out.push({ id: 'influenced', key: 'influenced', label: 'Influenced' });
    if (f.singleThreaded)
      out.push({ id: 'single', key: 'singleThreaded', label: 'Single-threaded' });
    return out;
  });

  /**
   * Removes the filter behind one chip.
   */
  const removeChip = (chip: FilterChip): void => {
    const key = chip.key as keyof PipelineFilters;
    if (chip.value !== undefined) {
      const current = (filters.value[key] as string[] | undefined) ?? [];
      setFilter(key, current.filter((v) => v !== chip.value) as never);
    } else if (key === 'scope') {
      setFilters({ scope: undefined, subUnits: undefined });
    } else {
      setFilter(key, undefined);
    }
  };

  return { filters, setFilter, clearAll, results, chips, removeChip };
};
