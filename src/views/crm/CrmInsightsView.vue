<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="CRM"
        description="How our relationships are developing, and where to spend time next."
      />
      <CrmTabs />

      <div
        class="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:grid-cols-2 md:items-end xl:grid-cols-4"
      >
        <label :for="`${id}-period`" class="block">
          <span class="label-base">Period</span>
          <select
            :id="`${id}-period`"
            class="input-base bg-slate-50 font-medium"
            :value="period"
            @change="setFilter('period', ($event.target as HTMLSelectElement).value)"
          >
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="quarter">This Quarter</option>
            <option value="year">This Year</option>
          </select>
        </label>
        <div class="space-y-1">
          <OrgUnitPicker
            :model-value="filters.scope"
            label="Within organisation"
            placeholder="Everyone"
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
          label="Owner"
          :options="options.staff"
          :model-value="filters.ownerIds ?? []"
          placeholder="Anyone"
          @update:model-value="(v) => setFilter('ownerIds', v)"
        />
        <AppSearchableSelect
          label="Market"
          :options="options.markets"
          :model-value="filters.marketIds ?? []"
          placeholder="Any"
          @update:model-value="(v) => setFilter('marketIds', v)"
        />
        <label :for="`${id}-relationship`" class="block">
          <span class="label-base">Relationship</span>
          <select
            :id="`${id}-relationship`"
            class="input-base"
            :value="filters.relationship ?? ''"
            @change="
              setFilter('relationship', ($event.target as HTMLSelectElement).value || undefined)
            "
          >
            <option value="">Internal and external</option>
            <option value="external">External only</option>
            <option value="internal">Internal only</option>
          </select>
        </label>
        <AppSearchableSelect
          label="Sector"
          :options="options.sectors"
          :model-value="filters.sectorIds ?? []"
          placeholder="Any"
          @update:model-value="(v) => setFilter('sectorIds', v)"
        />
        <AppSearchableSelect
          label="Archetype"
          :options="options.archetypes"
          :model-value="filters.archetypeIds ?? []"
          placeholder="Any"
          @update:model-value="(v) => setFilter('archetypeIds', v)"
        />
      </div>
    </template>

    <AppLoadingScreen v-if="!crmStore.isLoaded" message="Crunching relationship insights..." />
    <template v-else>
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <AppStatCard
          color="blue"
          title="People"
          :value="kpis.activeStakeholders"
          :subtitle="`${kpis.activeRelationships} contacted recently`"
        />
        <AppStatCard
          color="indigo"
          title="Projects Identified"
          :value="kpis.projectsIdentified"
          :subtitle="`${kpis.projectsInfluenced} influenced by us`"
        />
        <AppStatCard
          color="purple"
          title="Introductions"
          :value="kpis.introductions"
          :subtitle="`${periodLabel}`"
        />
        <AppStatCard
          color="green"
          title="Next Steps On Time"
          :value="
            kpis.nextStepCompletion === null ? '—' : `${Math.round(kpis.nextStepCompletion * 100)}%`
          "
          :subtitle="
            kpis.nextStepCompletion === null ? 'None due this period' : 'Done by their due date'
          "
        />
        <AppStatCard
          color="amber"
          title="Value Influenced"
          :value="kpis.valueInfluenced"
          subtitle="Sum of value scores"
        />
        <AppStatCard
          color="cyan"
          title="Days To First Meeting"
          :value="medianDays ?? '—'"
          subtitle="Median, first touch → meeting"
        />
        <AppStatCard
          :color="overdue.length ? 'red' : 'gray'"
          title="Overdue Next Steps"
          :value="overdue.length"
        />
        <AppStatCard
          color="emerald"
          title="Influenced Projects"
          :value="influencedProjects.length"
          subtitle="All time, within filters"
        />
      </div>

      <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AppCard
          title="Relationship Levels"
          :description="`How many people sit at each level of relationship, and how many moved ${periodLabel}.`"
        >
          <HorizontalBars
            :items="spreadBars"
            label="People per level of relationship"
            empty-text="Nobody rated yet."
          />
          <dl class="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-sm">
            <div class="flex items-center gap-2">
              <TrendingUp class="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <dt class="text-slate-600">Moved up</dt>
              <dd class="ms-auto font-semibold text-slate-900 tabular-nums">{{ movement.up }}</dd>
            </div>
            <div class="flex items-center gap-2">
              <TrendingDown class="h-4 w-4 text-red-600" aria-hidden="true" />
              <dt class="text-slate-600">Moved down</dt>
              <dd class="ms-auto font-semibold text-slate-900 tabular-nums">
                {{ movement.down }}
              </dd>
            </div>
          </dl>
        </AppCard>

        <AppCard
          title="Influence Map"
          description="Importance against relationship; click a dot to open the person."
        >
          <InfluenceMap :points="points" />
        </AppCard>
      </div>

      <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <AppCard title="Top Organisations">
          <template #action>
            <div class="flex gap-2">
              <select
                :id="`${id}-metric`"
                v-model="orgMetric"
                aria-label="Rank organisations by"
                class="input-base w-auto py-1.5 text-xs"
              >
                <option value="revenue">By revenue</option>
                <option value="pipeline">By open pipeline</option>
                <option value="people">By people</option>
                <option value="importance">By account importance</option>
              </select>
              <select
                :id="`${id}-depth`"
                v-model.number="orgDepth"
                aria-label="Organisation level"
                class="input-base w-auto py-1.5 text-xs"
              >
                <option :value="0">Top level</option>
                <option :value="1">Second level</option>
                <option :value="2">Third level</option>
              </select>
            </div>
          </template>
          <HorizontalBars
            :items="topOrgBars"
            label="Top organisations"
            :format="orgFormat"
            color="#6366f1"
            empty-text="No organisations with figures yet."
          />
        </AppCard>

        <AppCard title="Activity" :description="`Touchpoints ${periodLabel}.`">
          <div class="grid gap-6 md:grid-cols-2">
            <div>
              <h3 class="mb-2 text-sm font-semibold text-slate-700">By team member</h3>
              <HorizontalBars :items="staffBars" label="Touchpoints by team member" />
            </div>
            <div>
              <h3 class="mb-2 text-sm font-semibold text-slate-700">By market</h3>
              <HorizontalBars :items="marketBars" label="Touchpoints by market" color="#06b6d4" />
            </div>
          </div>
        </AppCard>
      </div>

      <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <MyRelationshipsPanel />
        <AppCard
          :title="`Overdue Next Steps (${overdue.length})`"
          no-padding
          class="overflow-hidden xl:col-span-2"
        >
          <div class="overflow-x-auto">
            <table class="w-full text-start text-sm">
              <thead
                class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
              >
                <tr>
                  <th scope="col" class="px-6 py-3.5 text-start">Next step</th>
                  <th scope="col" class="px-6 py-3.5 text-start">From</th>
                  <th scope="col" class="px-6 py-3.5 text-start">Owner</th>
                  <th scope="col" class="px-6 py-3.5 text-end">Due</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-if="overdue.length === 0">
                  <td colspan="4" class="p-8 text-center text-sm text-slate-600">
                    Nothing overdue — nice.
                  </td>
                </tr>
                <tr v-for="item in overdue" :key="item.id" class="hover:bg-slate-50">
                  <td class="px-6 py-3 font-semibold text-slate-900">{{ item.text }}</td>
                  <td class="px-6 py-3">
                    <RouterLink
                      v-if="item.source === 'project'"
                      :to="{ name: 'project-detail', params: { projectId: item.sourceId } }"
                      class="crumb-link text-slate-700"
                    >
                      {{ item.sourceLabel }}
                    </RouterLink>
                    <span v-else class="text-slate-700">{{ item.sourceLabel }}</span>
                  </td>
                  <td class="px-6 py-3 text-slate-700">{{ staffName(item.ownerId) ?? '—' }}</td>
                  <td class="px-6 py-3 text-end font-semibold text-red-700">
                    {{ formatDate(item.dueDate) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </AppCard>
      </div>

      <RelationshipCoverCard :people="coverPeople" :organisations="coverOrganisations" />

      <AppCard
        title="Influenced Projects"
        description="Where our relationships came before our involvement."
        no-padding
        class="overflow-hidden"
      >
        <PipelineTable
          :projects="influencedProjects"
          empty-text="No influenced projects within these filters."
        />
      </AppCard>
    </template>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { TrendingDown, TrendingUp } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import HorizontalBars from '@/components/crm/insights/HorizontalBars.vue';
  import InfluenceMap from '@/components/crm/insights/InfluenceMap.vue';
  import RelationshipCoverCard from '@/components/crm/insights/RelationshipCoverCard.vue';
  import type { BarItem } from '@/components/crm/insights/types';
  import MyRelationshipsPanel from '@/components/crm/MyRelationshipsPanel.vue';
  import PipelineTable from '@/components/crm/pipeline/PipelineTable.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useCrmInsights } from '@/composables/useCrmInsights';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { formatCurrency, formatDate } from '@/utils/format';

  const PERIOD_LABELS = {
    week: 'this week',
    month: 'this month',
    quarter: 'this quarter',
    year: 'this year',
  } as const;

  const id = useId();
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const options = useCrmFilterOptions('stakeholder');
  const { staffName, relationshipLabel } = useStakeholderLabels();
  const {
    filters,
    setFilter,
    period,
    kpis,
    spread,
    movement,
    points,
    medianDays,
    byStaff,
    byMarket,
    topOrgs,
    overdue,
    coverPeople,
    coverOrganisations,
    influencedProjects,
  } = useCrmInsights();

  const orgMetric = ref<'revenue' | 'pipeline' | 'people' | 'importance'>('revenue');
  const orgDepth = ref(0);
  const periodLabel = computed(() => PERIOD_LABELS[period.value]);

  const spreadBars = computed<BarItem[]>(() => [
    ...spread.value.levels
      .map((count, level) => ({ id: String(level), label: relationshipLabel(level), value: count }))
      .reverse(),
    ...(spread.value.unset ? [{ id: 'unset', label: 'Not rated', value: spread.value.unset }] : []),
  ]);
  const topOrgBars = computed<BarItem[]>(() =>
    topOrgs(orgMetric.value, orgDepth.value).map((entry) => ({
      id: entry.clientId,
      label: crmStore.orgIndex.byId.get(entry.clientId)?.name ?? 'Unknown',
      value: entry.value,
      to: { name: 'client-detail', params: { clientId: entry.clientId } },
    })),
  );
  const orgFormat = (value: number): string =>
    orgMetric.value === 'revenue' || orgMetric.value === 'pipeline'
      ? formatCurrency(value, { compact: value >= 100000 })
      : String(value);
  const staffBars = computed<BarItem[]>(() =>
    byStaff.value.map((row) => ({
      id: row.staffId,
      label: staffName(row.staffId) ?? 'Unknown',
      value: row.touchpoints,
      note: row.introductions
        ? `· ${row.introductions} intro${row.introductions === 1 ? '' : 's'}`
        : undefined,
    })),
  );
  const marketBars = computed<BarItem[]>(() =>
    byMarket.value.map((row) => ({
      id: row.marketId,
      label:
        row.marketId === 'none'
          ? 'No market set'
          : (configLists.lookup('markets').get(row.marketId)?.name ?? row.marketId),
      value: row.touchpoints,
    })),
  );
</script>
