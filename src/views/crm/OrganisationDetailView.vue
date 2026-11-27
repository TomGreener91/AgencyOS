<template>
  <AppLoader v-if="!crmStore.isLoaded" label="Loading organisation" />

  <AppCard v-else-if="!unit">
    <p class="muted">This organisation could not be found.</p>
    <RouterLink :to="{ name: 'crm-organisations' }" class="btn-secondary mt-3"
      >Back to organisations</RouterLink
    >
  </AppCard>

  <div v-else class="space-y-6">
    <CrmBreadcrumbs :client-id="unit.id" :include-unit="false" :current="unit.name" />

    <header class="flex flex-wrap items-start justify-between gap-4">
      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-2">
          <h2>{{ unit.name }}</h2>
          <AppTagIcons :tag-ids="unit.tagIds ?? []" size="md" />
          <AppBadge :variant="relationship === 'internal' ? 'info' : 'neutral'">
            {{ relationship === 'internal' ? 'Internal' : 'External' }}
          </AppBadge>
          <AppBadge v-if="unit.archived" variant="neutral">Archived</AppBadge>
        </div>
        <p class="muted">
          <span v-if="unitType">{{ unitType.name }} · </span>
          <span v-for="(part, i) in contextParts" :key="part">{{ i ? ' · ' : '' }}{{ part }}</span>
          <span v-if="ownerNames"> · Owners: {{ ownerNames }}</span>
        </p>
        <div v-if="tags.length" class="flex flex-wrap gap-1.5">
          <AppTagChip v-for="tag in tags" :key="tag.id" :tag="tag" />
        </div>
      </div>
      <div v-if="canEdit" class="flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" @click="openUnitForm(null, unit.id)">
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>New sub-unit</span>
        </button>
        <button
          v-if="canCreateProject"
          type="button"
          class="btn-secondary"
          @click="projectOpen = true"
        >
          <Briefcase class="h-4 w-4" aria-hidden="true" />
          <span>New project</span>
        </button>
        <button type="button" class="btn-secondary" @click="openUnitForm(unit)">
          <Edit2 class="h-4 w-4" aria-hidden="true" />
          <span>Edit / move</span>
        </button>
      </div>
    </header>

    <AppTagAlerts :tag-ids="alertTagIds" />

    <div class="flex flex-wrap items-center justify-between gap-3">
      <CrmPeriodToggle v-model="period" />
      <label :for="subUnitsId" class="flex items-center gap-2 text-sm font-medium text-slate-700">
        <input
          :id="subUnitsId"
          v-model="includeDescendants"
          type="checkbox"
          class="h-4 w-4 rounded border-slate-300"
        />
        Include sub-units
      </label>
    </div>

    <OrgRollupCards v-if="rollup" :rollup="rollup" />

    <ScoresPanel
      v-if="hasOrgScoring"
      subject="organisation"
      :subject-id="unit.id"
      :latest="unit.latestScore"
      :editable="canEdit"
    />

    <MainContactsStrip :stakeholder-ids="rollup?.mainContactIds ?? []" />

    <section aria-labelledby="account-map-heading" class="space-y-2">
      <h3 id="account-map-heading" class="text-base">Account map</h3>
      <OrgAccountMap :unit-id="unit.id" />
    </section>

    <AppTabs v-model="activeTab" :tabs="tabs" label="Organisation sections">
      <template #people>
        <div class="mb-3 flex justify-end">
          <button v-if="canEdit" type="button" class="btn-secondary" @click="personOpen = true">
            <UserPlus class="h-4 w-4" aria-hidden="true" />
            <span>Add person</span>
          </button>
        </div>
        <StakeholderTable
          :stakeholders="scopedPeople"
          :show-unit="includeDescendants"
          empty-text="No people recorded here yet."
        />
      </template>
      <template #subunits>
        <p v-if="children.length === 0" class="muted">No sub-units.</p>
        <ul v-else class="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          <li
            v-for="child in children"
            :key="child.id"
            class="flex items-center justify-between gap-3 px-4 py-3"
          >
            <RouterLink
              :to="{ name: 'client-detail', params: { clientId: child.id } }"
              class="crumb-link font-semibold text-slate-900"
            >
              {{ child.name }}
            </RouterLink>
            <span class="text-xs text-slate-600">
              {{ countsFor(child.id).people }} people ·
              {{ countsFor(child.id).openOpportunities }} open opportunities
            </span>
          </li>
        </ul>
      </template>
      <template #projects>
        <p v-if="projects.length === 0" class="muted">No projects yet.</p>
        <ul v-else class="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          <li
            v-for="project in projects"
            :key="project.id"
            class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div class="min-w-0">
              <RouterLink
                :to="{ name: 'project-detail', params: { projectId: project.id } }"
                class="crumb-link font-semibold text-slate-900"
              >
                {{ project.name }}
              </RouterLink>
              <p v-if="project.clientId !== unit.id" class="text-xs text-slate-500">
                {{ project.unitName }}
              </p>
            </div>
            <div class="flex items-center gap-3 text-sm">
              <AppBadge variant="neutral">{{ project.status }}</AppBadge>
              <span class="font-semibold text-slate-800">{{
                formatCurrency(project.revenue)
              }}</span>
            </div>
          </li>
        </ul>
      </template>
      <template #links>
        <ResourceLinksEditor
          :model-value="unit.links ?? []"
          :editable="canEdit"
          @update:model-value="saveLinks"
        />
      </template>
    </AppTabs>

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
    <ProjectCreateModal
      :is-open="projectOpen"
      :preset-client-id="unit.id"
      @close="projectOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
  import { Briefcase, Edit2, Plus, UserPlus } from 'lucide-vue-next';
  import { computed, onMounted, ref, toRef, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import CrmBreadcrumbs from '@/components/crm/CrmBreadcrumbs.vue';
  import CrmPeriodToggle from '@/components/crm/CrmPeriodToggle.vue';
  import MainContactsStrip from '@/components/crm/organisations/MainContactsStrip.vue';
  import OrgAccountMap from '@/components/crm/organisations/OrgAccountMap.vue';
  import OrgRollupCards from '@/components/crm/organisations/OrgRollupCards.vue';
  import OrgUnitFormModal from '@/components/crm/organisations/OrgUnitFormModal.vue';
  import StakeholderFormModal from '@/components/crm/people/StakeholderFormModal.vue';
  import StakeholderTable from '@/components/crm/people/StakeholderTable.vue';
  import ResourceLinksEditor from '@/components/crm/ResourceLinksEditor.vue';
  import ScoresPanel from '@/components/crm/scoring/ScoresPanel.vue';
  import ProjectCreateModal from '@/components/projects/ProjectCreateModal.vue';
  import AppTagAlerts from '@/components/shared/tags/AppTagAlerts.vue';
  import AppTagChip from '@/components/shared/tags/AppTagChip.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppTabs from '@/components/shared/ui/AppTabs.vue';
  import { useOrganisationDetail } from '@/composables/useOrganisationDetail';
  import { useOrganisationHeader } from '@/composables/useOrganisationHeader';
  import { useProjectCreate } from '@/composables/useProjectCreate';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Client } from '@/types';
  import { formatCurrency } from '@/utils/format';

  const props = defineProps<{ clientId: string }>();

  const crmStore = useCrmStore();
  const subUnitsId = useId();
  const clientId = toRef(props, 'clientId');
  const {
    unit,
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
  } = useOrganisationDetail(clientId);
  const { unitType, tags, contextParts, ownerNames, hasOrgScoring, countsFor } =
    useOrganisationHeader(clientId);
  const { canCreateProject } = useProjectCreate();

  const activeTab = ref('people');
  const tabs = computed(() => [
    { id: 'people', label: `People (${scopedPeople.value.length})` },
    { id: 'subunits', label: `Sub-units (${children.value.length})` },
    { id: 'projects', label: `Projects (${projects.value.length})` },
    { id: 'links', label: 'Links' },
  ]);

  const unitFormOpen = ref(false);
  const unitFormTarget = ref<Client | null>(null);
  const unitFormParent = ref<string | undefined>(undefined);
  const projectOpen = ref(false);
  const personOpen = ref(false);
  const scopedPeople = computed(() =>
    crmStore.stakeholders
      .filter((s) => !s.archived && scopeIds.value.has(s.clientId))
      .sort((a, b) => a.fullName.localeCompare(b.fullName)),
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
