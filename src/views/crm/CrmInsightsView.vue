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
              v-for="tab in visibleSections"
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
            <div class="flex items-center gap-2">
              <span class="text-sm font-medium text-slate-600">Period</span>
              <AppDateRangePicker
                :id="`${id}-period`"
                :model-value="insights.dateRange.value"
                aria-label="Period"
                trigger-class="min-h-[34px] font-medium"
                @update:model-value="insights.setDateRange"
              />
            </div>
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

        <AppFilterPanel
          v-if="panelOpen"
          :id="`${id}-panel`"
          class="mt-3 grid grid-cols-2 gap-x-2 gap-y-3 border-t border-slate-100 pt-3 md:gap-x-3 xl:grid-cols-4"
          :can-clear="activeCount > 0"
          @clear="insights.clearAll"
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
          <AppSelect
            :id="`${id}-relationship`"
            label="Internal / external"
            placeholder="Both"
            :options="RELATIONSHIP_OPTIONS"
            :model-value="filters.relationship ?? ''"
            @update:model-value="(v) => insights.setFilter('relationship', v || undefined)"
          />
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
            entity="person"
            :model-value="parseFieldFilters(filters.fields)"
            @update:model-value="(v) => insights.setFilter('fields', serializeFieldFilters(v))"
          />
        </AppFilterPanel>
      </div>
    </template>

    <AppLoadingScreen v-if="!crmStore.isLoaded" message="Crunching relationship insights..." />
    <component :is="sectionComponent" v-else-if="sectionComponent" :insights="insights" />
    <div v-else class="card-surface p-8 text-center text-sm text-slate-600">
      No Insights sections are currently enabled.
    </div>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import {
    Activity,
    LayoutDashboard,
    ListChecks,
    SlidersHorizontal,
    Target,
    Users,
  } from 'lucide-vue-next';
  import { computed, ref, useId, type Component } from 'vue';
  import { RouterLink, useRoute } from 'vue-router';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import CustomFieldFilters from '@/components/crm/fields/CustomFieldFilters.vue';
  import InsightsActions from '@/components/crm/insights/InsightsActions.vue';
  import InsightsActivity from '@/components/crm/insights/InsightsActivity.vue';
  import InsightsOverview from '@/components/crm/insights/InsightsOverview.vue';
  import InsightsPipeline from '@/components/crm/insights/InsightsPipeline.vue';
  import InsightsRelationships from '@/components/crm/insights/InsightsRelationships.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppDateRangePicker from '@/components/shared/ui/AppDateRangePicker.vue';
  import AppFilterPanel from '@/components/shared/ui/AppFilterPanel.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useCrmInsights } from '@/composables/useCrmInsights';
  import type { FeatureKey } from '@/constants/features';
  import { useCrmStore } from '@/stores/crm.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import { parseFieldFilters, serializeFieldFilters } from '@/utils/customFields';

  const props = withDefaults(defineProps<{ section?: string }>(), { section: 'overview' });

  const RELATIONSHIP_OPTIONS: AppSelectOption[] = [
    { value: 'external', label: 'External only' },
    { value: 'internal', label: 'Internal only' },
  ];

  const SECTIONS: ReadonlyArray<{
    value: string;
    label: string;
    icon: Component;
    component: Component;
    feature: FeatureKey;
  }> = [
    {
      value: 'overview',
      label: 'Overview',
      icon: LayoutDashboard,
      component: InsightsOverview,
      feature: 'crm.insights.overview',
    },
    {
      value: 'relationships',
      label: 'Relationships',
      icon: Users,
      component: InsightsRelationships,
      feature: 'crm.insights.relationships',
    },
    {
      value: 'activity',
      label: 'Activity',
      icon: Activity,
      component: InsightsActivity,
      feature: 'crm.insights.activity',
    },
    {
      value: 'actions',
      label: 'Actions',
      icon: ListChecks,
      component: InsightsActions,
      feature: 'crm.insights.actions',
    },
    {
      value: 'pipeline',
      label: 'Pipeline',
      icon: Target,
      component: InsightsPipeline,
      feature: 'crm.insights.pipeline',
    },
  ];

  const id = useId();
  const route = useRoute();
  const crmStore = useCrmStore();
  const features = useFeaturesStore();
  const options = useCrmFilterOptions('person');
  const insights = useCrmInsights();
  const filters = computed(() => insights.filters.value);
  const panelOpen = ref(false);

  const visibleSections = computed(() =>
    SECTIONS.filter((section) => features.isEnabled(section.feature)),
  );
  const activeSection = computed(
    () =>
      visibleSections.value.find((s) => s.value === props.section)?.value ??
      visibleSections.value[0]?.value ??
      '',
  );
  const sectionComponent = computed(
    () => visibleSections.value.find((s) => s.value === activeSection.value)?.component ?? null,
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
