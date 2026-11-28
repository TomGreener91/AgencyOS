<template>
  <AppLoadingScreen v-if="!crmStore.isLoaded" message="Loading organisation..." />

  <AppPageLayout v-else-if="!unit">
    <div class="card-surface p-8 text-center">
      <p class="mb-4 text-sm font-medium text-slate-600">{{ organisationLabel }} not found.</p>
      <RouterLink :to="{ name: 'crm-organisations' }" class="btn-secondary inline-flex">
        <ArrowLeft class="h-4 w-4" aria-hidden="true" />
        <span>Back to Organisations</span>
      </RouterLink>
    </div>
  </AppPageLayout>

  <AppPageLayout v-else>
    <template #header>
      <div class="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <RouterLink
          :to="backLink.to"
          class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-900"
        >
          <ArrowLeft class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          <span>{{ backLink.label }}</span>
        </RouterLink>
        <CrmBreadcrumbs v-if="ancestors.length > 1" :client-id="unit.id" :include-unit="false" />
      </div>

      <div class="@container">
        <div
          class="flex flex-col justify-between gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm @6xl:flex-row @6xl:items-center"
        >
          <div class="flex min-w-0 items-start gap-4">
            <div
              class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl"
              :class="
                relationship === 'internal'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'bg-blue-50 text-blue-700'
              "
              aria-hidden="true"
            >
              <component :is="getIcon(unitType?.icon ?? 'building-2')" class="h-8 w-8" />
            </div>
            <div class="min-w-0">
              <h1>{{ unit.name }}</h1>
              <div class="mt-2 flex flex-wrap items-center gap-2.5">
                <span class="text-sm font-medium text-slate-600">{{ contextLine }}</span>
                <AppBadge :variant="unit.status === 'Active' ? 'success' : 'neutral'">{{
                  unit.status
                }}</AppBadge>
                <AppBadge :variant="relationship === 'internal' ? 'info' : 'neutral'">
                  {{ relationship === 'internal' ? 'Internal' : 'External' }}
                </AppBadge>
                <AppBadge v-if="unit.archived" variant="neutral">Archived</AppBadge>
                <span
                  v-if="rollup?.lastTouchedAt"
                  class="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
                >
                  <Clock class="h-3 w-3" aria-hidden="true" />
                  <span>Last touched: {{ formatDate(rollup.lastTouchedAt) }}</span>
                </span>
                <AppTagChip v-for="tag in tags" :key="tag.id" :tag="tag" />
              </div>
            </div>
          </div>

          <div class="flex shrink-0 flex-wrap items-center gap-2 whitespace-nowrap">
            <label :for="periodId" class="flex items-center gap-2">
              <Filter class="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span class="sr-only">Period for activity figures</span>
              <select
                :id="periodId"
                v-model="period"
                class="input-base w-auto bg-slate-50 py-2 font-medium"
              >
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="quarter">This Quarter</option>
                <option value="year">This Year</option>
              </select>
            </label>
            <label
              v-if="children.length"
              :for="subUnitsId"
              class="me-1 flex items-center gap-2 text-sm font-medium text-slate-700"
            >
              <input
                :id="subUnitsId"
                v-model="includeDescendants"
                type="checkbox"
                class="h-4 w-4 rounded border-slate-300"
              />
              Include sub-units
            </label>
            <button v-if="canEdit" type="button" class="btn-secondary" @click="openUnitForm(unit)">
              <Edit2 class="h-4 w-4" aria-hidden="true" />
              <span>Edit Details</span>
            </button>
            <CrmArchiveButton
              v-if="canEdit"
              compact
              :archived="Boolean(unit.archived)"
              :name="unit.name"
              noun="unit"
              archive-note="It and its sub-units are hidden from pickers; people, projects and history keep their link."
              @toggle="toggleArchived"
            />
            <button
              v-if="canLog"
              type="button"
              class="btn-secondary group"
              @click="touchpointLog.open({ clientId: unit.id })"
            >
              <MessageSquarePlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
              <span>Log Touchpoint</span>
            </button>
            <button
              v-if="canCreateProject"
              type="button"
              class="btn-primary"
              @click="projectOpen = true"
            >
              <Plus class="h-4 w-4" aria-hidden="true" />
              <span>Create Project</span>
            </button>
          </div>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div class="space-y-6 xl:col-span-2">
        <AppTagAlerts :tag-ids="alertTagIds" />
        <OrgRollupCards v-if="rollup" :rollup="rollup" :period-label="PERIOD_LABELS[period]" />
        <OrgProjectsCard
          :projects="projects"
          :can-create="canCreateProject"
          @create="projectOpen = true"
        />

        <AppCard
          :title="`Opportunities (${unitOpportunities.length})`"
          no-padding
          class="overflow-hidden"
        >
          <template v-if="canEdit" #action>
            <button
              type="button"
              class="btn-secondary px-3 py-1.5 text-xs"
              @click="opportunityOpen = true"
            >
              <Target class="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Opportunity</span>
            </button>
          </template>
          <OpportunityTable
            :opportunities="unitOpportunities"
            :show-unit="includeDescendants && children.length > 0"
          />
        </AppCard>

        <AppCard title="Touchpoint History">
          <template v-if="canLog" #action>
            <button
              type="button"
              class="btn-secondary px-3 py-1.5 text-xs"
              @click="touchpointLog.open({ clientId: unit.id })"
            >
              <MessageSquarePlus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log Touchpoint</span>
            </button>
          </template>
          <TouchpointTimeline
            :key="unit.id"
            :engagements="unitTouchpoints"
            :show-unit="includeDescendants && children.length > 0"
            :editable="canLog"
          />
        </AppCard>

        <AppCard :title="`People (${scopedPeople.length})`" no-padding class="overflow-hidden">
          <template v-if="canEdit" #action>
            <button
              type="button"
              class="btn-secondary px-3 py-1.5 text-xs"
              @click="personOpen = true"
            >
              <UserPlus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Person</span>
            </button>
          </template>
          <StakeholderTable
            :stakeholders="scopedPeople"
            :show-unit="includeDescendants && children.length > 0"
            empty-text="No people recorded here yet."
          />
        </AppCard>

        <AppCard
          v-if="children.length"
          title="Account Map"
          description="Who we know in each part of the organisation."
        >
          <OrgAccountMap :unit-id="unit.id" />
        </AppCard>
      </div>

      <div class="space-y-6">
        <OrgDetailsCard :unit="unit" />
        <MainContactsStrip
          :stakeholder-ids="rollup?.mainContactIds ?? []"
          :can-add="canEdit"
          @add="personOpen = true"
        />
        <ScoresPanel
          v-if="hasOrgScoring"
          :key="unit.id"
          subject="organisation"
          :subject-id="unit.id"
          :latest="unit.latestScore"
          :editable="canEdit"
        />

        <AppCard :title="`Sub-units (${children.length})`">
          <template v-if="canEdit" #action>
            <button
              type="button"
              class="btn-secondary px-3 py-1.5 text-xs"
              @click="openUnitForm(null, unit.id)"
            >
              <Plus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </template>
          <p v-if="children.length === 0" class="text-sm text-slate-500 italic">No sub-units.</p>
          <ul v-else class="divide-y divide-slate-100">
            <li
              v-for="child in children"
              :key="child.id"
              class="group flex items-center justify-between gap-3 py-2.5"
            >
              <RouterLink
                :to="{ name: 'client-detail', params: { clientId: child.id } }"
                class="crumb-link truncate text-sm font-semibold text-slate-900"
              >
                {{ child.name }}
              </RouterLink>
              <span class="shrink-0 text-xs text-slate-600"
                >{{ countsFor(child.id).people }} people</span
              >
            </li>
          </ul>
        </AppCard>

        <AppCard title="Links">
          <ResourceLinksEditor
            :model-value="unit.links ?? []"
            :editable="canEdit"
            @update:model-value="saveLinks"
          />
        </AppCard>
      </div>
    </div>

    <OrgUnitFormModal
      :is-open="unitFormOpen"
      :unit="unitFormTarget"
      :parent-id="unitFormParent"
      @close="unitFormOpen = false"
    />
    <StakeholderFormModal
      :is-open="personOpen"
      :preset-client-id="unit.id"
      @close="personOpen = false"
    />
    <OpportunityFormModal
      :is-open="opportunityOpen"
      :preset-client-id="unit.id"
      @close="opportunityOpen = false"
    />
    <ProjectCreateModal
      :is-open="projectOpen"
      :preset-client-id="unit.id"
      @close="projectOpen = false"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import {
    ArrowLeft,
    Clock,
    Edit2,
    Filter,
    MessageSquarePlus,
    Plus,
    Target,
    UserPlus,
  } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, onMounted, ref, toRef, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import OpportunityFormModal from '@/components/crm/opportunities/OpportunityFormModal.vue';
  import OpportunityTable from '@/components/crm/opportunities/OpportunityTable.vue';
  import CrmArchiveButton from '@/components/crm/CrmArchiveButton.vue';
  import CrmBreadcrumbs from '@/components/crm/CrmBreadcrumbs.vue';
  import MainContactsStrip from '@/components/crm/organisations/MainContactsStrip.vue';
  import OrgAccountMap from '@/components/crm/organisations/OrgAccountMap.vue';
  import OrgDetailsCard from '@/components/crm/organisations/OrgDetailsCard.vue';
  import OrgProjectsCard from '@/components/crm/organisations/OrgProjectsCard.vue';
  import OrgRollupCards from '@/components/crm/organisations/OrgRollupCards.vue';
  import OrgUnitFormModal from '@/components/crm/organisations/OrgUnitFormModal.vue';
  import StakeholderFormModal from '@/components/crm/people/StakeholderFormModal.vue';
  import StakeholderTable from '@/components/crm/people/StakeholderTable.vue';
  import ResourceLinksEditor from '@/components/crm/ResourceLinksEditor.vue';
  import ScoresPanel from '@/components/crm/scoring/ScoresPanel.vue';
  import TouchpointTimeline from '@/components/crm/touchpoints/TouchpointTimeline.vue';
  import ProjectCreateModal from '@/components/projects/ProjectCreateModal.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppTagAlerts from '@/components/shared/tags/AppTagAlerts.vue';
  import AppTagChip from '@/components/shared/tags/AppTagChip.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import { useOrganisationDetail } from '@/composables/useOrganisationDetail';
  import { useOrganisationHeader } from '@/composables/useOrganisationHeader';
  import { useProjectCreate } from '@/composables/useProjectCreate';
  import { getIcon } from '@/constants/icons';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import type { Client } from '@/types';
  import type { CrmPeriod } from '@/utils/date';
  import { formatDate } from '@/utils/format';
  import { filterTouchpoints } from '@/utils/touchpointFilters';

  const props = defineProps<{ clientId: string }>();

  const PERIOD_LABELS: Record<CrmPeriod, string> = {
    week: 'this week',
    month: 'this month',
    quarter: 'this quarter',
    year: 'this year',
  };

  const crmStore = useCrmStore();
  const touchpointLog = useTouchpointLogStore();
  const authStore = useAuthStore();
  const canLog = computed(
    () =>
      authStore.hasAccess('engagements', 'create') || authStore.hasAccess('engagements', 'edit'),
  );
  const { crm } = storeToRefs(useSettingsStore());
  const periodId = useId();
  const subUnitsId = useId();
  const clientId = toRef(props, 'clientId');
  const {
    unit,
    ancestors,
    children,
    relationship,
    includeDescendants,
    period,
    rollup,
    alertTagIds,
    scopeIds,
    canEdit,
    projects,
    saveLinks,
    toggleArchived,
  } = useOrganisationDetail(clientId);
  const { unitType, tags, contextParts, hasOrgScoring, countsFor } =
    useOrganisationHeader(clientId);
  const { canCreateProject } = useProjectCreate();

  const organisationLabel = computed(() => crm.value.organisationLabel);
  const contextLine = computed(() =>
    [unitType.value?.name, ...contextParts.value].filter(Boolean).join(' • '),
  );
  const backLink = computed(() => {
    const parent = ancestors.value.at(-1);
    return parent
      ? {
          to: { name: 'client-detail', params: { clientId: parent.id } },
          label: `Back to ${parent.name}`,
        }
      : { to: { name: 'crm-organisations' }, label: 'Back to Organisations' };
  });
  const unitTouchpoints = computed(() =>
    filterTouchpoints(
      crmStore.engagements,
      { scope: props.clientId, subUnits: includeDescendants.value },
      { index: crmStore.orgIndex },
    ),
  );
  const scopedPeople = computed(() =>
    crmStore.stakeholders
      .filter((s) => !s.archived && scopeIds.value.has(s.clientId))
      .sort(
        (a, b) =>
          Number(b.isMainContact) - Number(a.isMainContact) || a.fullName.localeCompare(b.fullName),
      ),
  );

  const unitFormOpen = ref(false);
  const unitFormTarget = ref<Client | null>(null);
  const unitFormParent = ref<string | undefined>(undefined);
  const projectOpen = ref(false);
  const personOpen = ref(false);
  const opportunityOpen = ref(false);
  const unitOpportunities = computed(() =>
    crmStore.opportunities
      .filter((o) => !o.archived && o.clientId && scopeIds.value.has(o.clientId))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  const openUnitForm = (target: Client | null, parentId?: string): void => {
    unitFormTarget.value = target;
    unitFormParent.value = parentId;
    unitFormOpen.value = true;
  };

  onMounted(() => {
    void crmStore.ensureLoaded();
  });
</script>
