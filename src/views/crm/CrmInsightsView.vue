<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="CRM"
        description="How our relationships are developing, and where to spend time next."
      />
      <CrmTabs />

      <div class="mt-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Insights sections"
            class="inline-flex flex-wrap rounded-xl border border-slate-200 p-1"
          >
            <RouterLink
              v-for="tab in SECTIONS"
              :key="tab.value"
              :to="{ name: 'crm-insights', params: { section: tab.value }, query: route.query }"
              class="focus-visible:ring-primary flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
              :class="
                activeSection === tab.value
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              "
              :aria-current="activeSection === tab.value ? 'page' : undefined"
            >
              <component :is="tab.icon" class="h-4 w-4" aria-hidden="true" />
              {{ tab.label }}
            </RouterLink>
          </nav>
          <div class="flex items-center gap-2">
            <label :for="`${id}-period`" class="flex items-center gap-2">
              <span class="text-sm font-medium text-slate-600">Period</span>
              <select
                :id="`${id}-period`"
                class="input-base w-auto bg-slate-50 py-1.5 font-medium"
                :value="insights.period.value"
                @change="insights.setFilter('period', ($event.target as HTMLSelectElement).value)"
              >
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="quarter">This Quarter</option>
                <option value="year">This Year</option>
              </select>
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
                v-if="activeCount"
                class="rounded-full bg-blue-100 px-2 text-xs font-bold text-blue-800"
                >{{ activeCount }}</span
              >
            </button>
          </div>
        </div>

        <div
          v-if="panelOpen"
          :id="`${id}-panel`"
          class="mt-3 grid gap-3 border-t border-slate-100 pt-3 md:grid-cols-2 xl:grid-cols-4"
        >
          <div class="space-y-1">
            <OrgUnitPicker
              :model-value="filters.scope"
              label="Within organisation"
              placeholder="Everyone"
              @update:model-value="(v) => insights.setFilter('scope', v)"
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
                @change="
                  insights.setFilter('subUnits', ($event.target as HTMLInputElement).checked)
                "
              />
              Include sub-units
            </label>
          </div>
          <label :for="`${id}-relationship`" class="block">
            <span class="label-base">Internal / external</span>
            <select
              :id="`${id}-relationship`"
              class="input-base"
              :value="filters.relationship ?? ''"
              @change="
                insights.setFilter(
                  'relationship',
                  ($event.target as HTMLSelectElement).value || undefined,
                )
              "
            >
              <option value="">Both</option>
              <option value="external">External only</option>
              <option value="internal">Internal only</option>
            </select>
          </label>
          <AppSearchableSelect
            label="Primary owner"
            :options="options.staff"
            :model-value="filters.ownerIds ?? []"
            placeholder="Anyone"
            @update:model-value="(v) => insights.setFilter('ownerIds', v)"
          />
          <AppSearchableSelect
            label="Sector"
            :options="options.sectors"
            :model-value="filters.sectorIds ?? []"
            placeholder="Any"
            @update:model-value="(v) => insights.setFilter('sectorIds', v)"
          />
          <CustomFieldFilters
            entity="stakeholder"
            :model-value="parseFieldFilters(filters.fields)"
            @update:model-value="(v) => insights.setFilter('fields', serializeFieldFilters(v))"
          />
        </div>
      </div>
    </template>

    <AppLoadingScreen v-if="!crmStore.isLoaded" message="Crunching relationship insights..." />
    <component :is="sectionComponent" v-else :insights="insights" />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { Activity, LayoutDashboard, SlidersHorizontal, Target, Users } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import { RouterLink, useRoute } from 'vue-router';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import CustomFieldFilters from '@/components/crm/fields/CustomFieldFilters.vue';
  import InsightsActivity from '@/components/crm/insights/InsightsActivity.vue';
  import InsightsOverview from '@/components/crm/insights/InsightsOverview.vue';
  import InsightsPipeline from '@/components/crm/insights/InsightsPipeline.vue';
  import InsightsRelationships from '@/components/crm/insights/InsightsRelationships.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useCrmInsights } from '@/composables/useCrmInsights';
  import { useCrmStore } from '@/stores/crm.store';
  import { parseFieldFilters, serializeFieldFilters } from '@/utils/customFields';

  const props = withDefaults(defineProps<{ section?: string }>(), { section: 'overview' });

  const SECTIONS = [
    { value: 'overview', label: 'Overview', icon: LayoutDashboard, component: InsightsOverview },
    {
      value: 'relationships',
      label: 'Relationships',
      icon: Users,
      component: InsightsRelationships,
    },
    { value: 'activity', label: 'Activity', icon: Activity, component: InsightsActivity },
    { value: 'pipeline', label: 'Pipeline', icon: Target, component: InsightsPipeline },
  ] as const;

  const id = useId();
  const route = useRoute();
  const crmStore = useCrmStore();
  const options = useCrmFilterOptions('stakeholder');
  const insights = useCrmInsights();
  const filters = computed(() => insights.filters.value);
  const panelOpen = ref(false);

  const activeSection = computed(
    () => SECTIONS.find((s) => s.value === props.section)?.value ?? 'overview',
  );
  const sectionComponent = computed(
    () => SECTIONS.find((s) => s.value === activeSection.value)?.component ?? InsightsOverview,
  );
  const activeCount = computed(() => {
    const f = filters.value;
    return [
      f.scope,
      f.relationship,
      f.ownerIds?.length,
      f.sectorIds?.length,
      Object.keys(parseFieldFilters(f.fields)).length,
    ].filter(Boolean).length;
  });
</script>
