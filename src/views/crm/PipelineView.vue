<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="CRM"
        description="Projects we are pursuing, and the relationships behind them."
      >
        <template #actions>
          <button
            v-if="canCreateProject"
            type="button"
            class="btn-primary group"
            @click="formOpen = true"
          >
            <Plus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
            <span>New Project</span>
          </button>
        </template>
      </AppPageHeader>
      <CrmTabs />

      <div class="mt-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div class="flex flex-col gap-2 md:flex-row md:items-center">
          <label :for="`${id}-q`" class="relative block flex-1">
            <span class="sr-only">Search the pipeline</span>
            <Search
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              :id="`${id}-q`"
              type="text"
              placeholder="Search by name, reference or organisation..."
              class="input-base border-none bg-transparent py-2 ps-9 pe-3 focus:bg-slate-50"
              :value="filters.q ?? ''"
              @input="setFilter('q', ($event.target as HTMLInputElement).value || undefined)"
            />
          </label>
          <button
            type="button"
            class="btn-secondary group"
            :aria-expanded="panelOpen"
            :aria-controls="`${id}-panel`"
            @click="panelOpen = !panelOpen"
          >
            <SlidersHorizontal class="motion-icon-wiggle h-4 w-4" aria-hidden="true" />
            <span>Filters</span>
            <span
              v-if="chips.length"
              class="rounded-full bg-blue-100 px-2 text-xs font-bold text-blue-800"
              >{{ chips.length }}</span
            >
          </button>
        </div>
        <div
          v-if="panelOpen"
          :id="`${id}-panel`"
          class="mt-3 space-y-3 border-t border-slate-100 pt-3"
        >
          <div class="grid gap-3 md:grid-cols-3">
            <div class="space-y-1">
              <OrgUnitPicker
                :model-value="filters.scope"
                label="Within organisation"
                placeholder="Any organisation"
                @update:model-value="(v) => setFilter('scope', v)"
              />
              <label
                v-if="filters.scope"
                :for="`${id}-sub`"
                class="flex items-center gap-2 text-xs text-slate-600"
              >
                <input
                  :id="`${id}-sub`"
                  type="checkbox"
                  class="h-3.5 w-3.5 rounded border-slate-300"
                  :checked="filters.subUnits !== false"
                  @change="setFilter('subUnits', ($event.target as HTMLInputElement).checked)"
                />
                Include sub-units
              </label>
            </div>
            <AppSearchableSelect
              label="Outcome"
              :options="OUTCOME_OPTIONS"
              :model-value="filters.outcomes ?? []"
              placeholder="Pursuing, won or lost"
              @update:model-value="(v) => setFilter('outcomes', v)"
            />
            <AppSearchableSelect
              label="Status"
              :options="STATUS_OPTIONS"
              :model-value="filters.statuses ?? []"
              placeholder="Any status"
              @update:model-value="(v) => setFilter('statuses', v)"
            />
            <AppSearchableSelect
              label="Strategic value"
              :options="VALUE_OPTIONS"
              :model-value="filters.strategicValues ?? []"
              placeholder="Any"
              @update:model-value="(v) => setFilter('strategicValues', v)"
            />
            <AppSearchableSelect
              label="Our lead"
              :options="options.staff"
              :model-value="filters.leadIds ?? []"
              placeholder="Anyone"
              @update:model-value="(v) => setFilter('leadIds', v)"
            />
            <AppSearchableSelect
              label="Sector"
              :options="options.sectors"
              :model-value="filters.sectorIds ?? []"
              placeholder="Any sector"
              @update:model-value="(v) => setFilter('sectorIds', v)"
            />
            <AppSearchableSelect
              label="Market"
              :options="options.markets"
              :model-value="filters.marketIds ?? []"
              placeholder="Any market"
              @update:model-value="(v) => setFilter('marketIds', v)"
            />
            <AppSearchableSelect
              label="Region"
              :options="options.regions"
              :model-value="filters.regionIds ?? []"
              placeholder="Any region"
              @update:model-value="(v) => setFilter('regionIds', v)"
            />
            <AppSearchableSelect
              label="Tags"
              :options="options.tags"
              :model-value="filters.tagIds ?? []"
              placeholder="Any tag"
              @update:model-value="(v) => setFilter('tagIds', v)"
            />
            <label :for="`${id}-score`" class="block">
              <span class="label-base">Minimum value score</span>
              <select
                :id="`${id}-score`"
                class="input-base"
                :value="filters.minValueScore ?? ''"
                @change="
                  setFilter(
                    'minValueScore',
                    ($event.target as HTMLSelectElement).value || undefined,
                  )
                "
              >
                <option value="">Any</option>
                <option v-for="level in valueScoreLevels" :key="level.value" :value="level.value">
                  {{ level.label }}
                </option>
              </select>
            </label>
            <div class="grid grid-cols-2 gap-2">
              <label :for="`${id}-min`" class="block">
                <span class="label-base">Min £</span>
                <input
                  :id="`${id}-min`"
                  type="number"
                  min="0"
                  class="input-base"
                  :value="filters.minEstimated ?? ''"
                  @change="
                    setFilter(
                      'minEstimated',
                      ($event.target as HTMLInputElement).value || undefined,
                    )
                  "
                />
              </label>
              <label :for="`${id}-max`" class="block">
                <span class="label-base">Max £</span>
                <input
                  :id="`${id}-max`"
                  type="number"
                  min="0"
                  class="input-base"
                  :value="filters.maxEstimated ?? ''"
                  @change="
                    setFilter(
                      'maxEstimated',
                      ($event.target as HTMLInputElement).value || undefined,
                    )
                  "
                />
              </label>
            </div>
          </div>
          <fieldset class="flex flex-wrap gap-x-5 gap-y-2">
            <legend class="label-base">Show only</legend>
            <label
              v-for="flag in FLAGS"
              :key="flag.key"
              :for="`${id}-${flag.key}`"
              class="flex items-center gap-2 text-sm text-slate-700"
            >
              <input
                :id="`${id}-${flag.key}`"
                type="checkbox"
                class="h-4 w-4 rounded border-slate-300"
                :checked="Boolean(filters[flag.key])"
                @change="
                  setFilter(flag.key, ($event.target as HTMLInputElement).checked || undefined)
                "
              />
              {{ flag.label }}
            </label>
          </fieldset>
        </div>
      </div>
    </template>

    <AppLoadingScreen v-if="!crmStore.isLoaded" message="Loading pipeline..." />
    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm font-medium text-slate-600">
          {{ results.length }} {{ results.length === 1 ? 'project' : 'projects' }}
        </p>
        <CrmFilterChips :chips="chips" @remove="removeChip" @clear="clearAll" />
      </div>
      <AppCard no-padding class="overflow-hidden">
        <PipelineTable :projects="results" empty-text="No projects match these filters." />
      </AppCard>
    </template>

    <ProjectCreateModal
      :is-open="formOpen"
      @close="formOpen = false"
      @created="
        (project) => router.push({ name: 'project-detail', params: { projectId: project.id } })
      "
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { Plus, Search, SlidersHorizontal } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import { useRouter } from 'vue-router';
  import CrmFilterChips from '@/components/crm/CrmFilterChips.vue';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import PipelineTable from '@/components/crm/pipeline/PipelineTable.vue';
  import ProjectCreateModal from '@/components/projects/ProjectCreateModal.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { usePipelineList } from '@/composables/usePipelineList';
  import { useProjectCreate } from '@/composables/useProjectCreate';
  import { useCrmStore } from '@/stores/crm.store';
  import { useSettingsStore } from '@/stores/settings.store';

  const OUTCOME_OPTIONS = [
    { id: 'open', label: 'Being pursued' },
    { id: 'won', label: 'Won' },
    { id: 'lost', label: 'Lost' },
  ];
  const STATUS_OPTIONS = ['Lead', 'Quoting', 'With Client', 'Active', 'Closed'].map((s) => ({
    id: s,
    label: s,
  }));
  const VALUE_OPTIONS = [
    { id: 'high', label: 'High' },
    { id: 'medium', label: 'Medium' },
    { id: 'low', label: 'Low' },
  ];
  const FLAGS: Array<{ key: 'influenced' | 'singleThreaded'; label: string }> = [
    { key: 'influenced', label: 'Influenced by our relationships' },
    { key: 'singleThreaded', label: 'Single-threaded (one contact or none)' },
  ];

  const id = useId();
  const crmStore = useCrmStore();
  const router = useRouter();
  const options = useCrmFilterOptions('project');
  const { canCreateProject } = useProjectCreate();
  const { filters, setFilter, clearAll, results, chips, removeChip } = usePipelineList();
  const panelOpen = ref(false);
  const formOpen = ref(false);
  const { scoringModel } = storeToRefs(useSettingsStore());

  const valueScoreLevels = computed(() => {
    const scale = scoringModel.value?.opportunityValueScale;
    if (!scale) return [];
    return Array.from({ length: scale.max - scale.min + 1 }, (_, i) => {
      const value = String(scale.min + i);
      const name = scale.labels[scale.min + i];
      return { value, label: name ? `${value} – ${name}` : value };
    });
  });
</script>
