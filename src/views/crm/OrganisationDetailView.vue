<template>
  <AppLoadingScreen v-if="!unit && !crmStore.isLoaded" message="Loading organisation..." />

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
        <CrmBreadcrumbs
          v-if="ancestors.length > 1"
          :organisation-id="unit.id"
          :include-unit="false"
        />
      </div>

      <CrmDetailHeader
        :title="unit.name"
        :subtitle="contextLine"
        :avatar-class="
          relationship === 'internal' ? 'bg-indigo-50 text-indigo-700' : 'bg-blue-50 text-blue-700'
        "
        :last-touched-at="rollup?.lastTouchedAt ?? ''"
      >
        <template #avatar>
          <component :is="getIcon(unit.parentId ? 'building' : 'building-2')" class="h-7 w-7" />
        </template>
        <template #title-extra>
          <AppTagIcons
            class="shrink-0"
            :tag-ids="headerTagIds"
            :inherited-from="inheritedAlertTags"
            size="md"
            :max="5"
          />
        </template>
        <template #actions>
          <button
            v-if="canEdit"
            type="button"
            class="btn-secondary"
            aria-label="Edit details"
            title="Edit details"
            @click="openUnitForm(unit)"
          >
            <Edit2 class="h-4 w-4" aria-hidden="true" />
            <span class="hidden @3xl:inline" aria-hidden="true">Edit Details</span>
          </button>
          <CrmArchiveButton
            v-if="canEdit"
            compact
            :archived="Boolean(unit.archived)"
            :name="unit.name"
            noun="unit"
            archive-note="It and its sub-units are hidden from pickers; people, projects and touchpoints keep their link."
            @toggle="toggleArchived"
          />
          <button
            v-if="canLog"
            type="button"
            class="btn-secondary group"
            aria-label="Log touchpoint"
            title="Log touchpoint"
            @click="touchpointLog.open({ organisationId: unit.id })"
          >
            <MessageSquarePlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
            <span class="hidden @3xl:inline" aria-hidden="true">Log Touchpoint</span>
          </button>
          <button
            v-if="canCreateProject && features.isEnabled('crm.organisations.projectsCard')"
            type="button"
            class="btn-primary"
            @click="projectOpen = true"
          >
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Create Project</span>
          </button>
        </template>
        <template #meta>
          <span class="flex items-center gap-1.5">
            <AppBadge
              :variant="
                unit.status === 'Active'
                  ? 'success'
                  : unit.status === 'Priority'
                    ? 'warning'
                    : 'neutral'
              "
              >{{ unit.status }}</AppBadge
            >
            <AppBadge :variant="relationship === 'internal' ? 'info' : 'neutral'">
              {{ relationship === 'internal' ? 'Internal' : 'External' }}
            </AppBadge>
            <AppBadge v-if="unit.archived" variant="neutral">Archived</AppBadge>
          </span>
          <LevelDots kind="relationship" :value="unit.relationshipLevel" show-name />
          <LevelDots kind="importance" :value="unit.importanceLevel" show-name />
        </template>
        <template #toolbar>
          <label
            v-if="children.length"
            :for="subUnitsId"
            class="flex items-center gap-2 text-sm font-medium text-slate-700"
          >
            <input
              :id="subUnitsId"
              v-model="includeDescendants"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300"
            />
            Include sub-units
          </label>
          <AppDateRangePicker
            :id="periodId"
            v-model="dateRange"
            aria-label="Period for activity figures"
          />
        </template>
      </CrmDetailHeader>
    </template>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div class="space-y-6 xl:col-span-2">
        <OrgRollupCards
          v-if="rollup"
          :rollup="rollup"
          :period-label="periodLabel"
          :counts-loaded="activityLoaded"
        />
        <OpenActionsCard
          v-if="features.isEnabled('crm.organisations.openActionsCard')"
          :key="unit.id"
          :filters="{ scope: unit.id, subUnits: includeDescendants }"
          :prefill="{ organisationId: unit.id }"
        />
        <OrgProjectsCard
          v-if="features.isEnabled('crm.organisations.projectsCard')"
          :projects="projects"
          :can-create="canCreateProject"
          @create="projectOpen = true"
        />

        <AppCard
          v-if="features.isEnabled('crm.organisations.touchpointHistoryCard')"
          title="Touchpoint History"
        >
          <template v-if="canLog" #action>
            <button
              type="button"
              class="btn-secondary px-3 py-1.5 text-xs"
              @click="touchpointLog.open({ organisationId: unit.id })"
            >
              <MessageSquarePlus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log Touchpoint</span>
            </button>
          </template>
          <TouchpointTimeline
            :key="unit.id"
            :subject="{ kind: 'unit', id: unit.id, includeSubUnits: includeDescendants }"
            :show-unit="includeDescendants && children.length > 0"
            :editable="canLog"
          />
        </AppCard>

        <AppCard
          v-if="features.isEnabled('crm.organisations.peopleCard')"
          :title="`People (${scopedPeople.length})`"
          no-padding
          class="overflow-hidden"
        >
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
          <PersonTable
            :people="peoplePage.items"
            :show-unit="includeDescendants && children.length > 0"
            show-main-contact
            empty-text="No people recorded here yet."
          />
          <AppPagination
            v-if="peoplePage.totalPages > 1"
            class="border-t border-slate-100 px-6 py-3"
            :page="peoplePage"
            label="People pages"
            noun="people"
            @change="setPeoplePage"
          />
        </AppCard>

        <AppCard
          v-if="children.length && features.isEnabled('crm.organisations.accountMapCard')"
          title="Account Map"
          description="Who we know in each part of the organisation."
        >
          <OrgAccountMap :unit-id="unit.id" />
        </AppCard>
      </div>

      <div class="space-y-6">
        <OrgDetailsCard
          v-if="features.isEnabled('crm.organisations.detailsCard')"
          :unit="unit"
          :main-contact-ids="rollup?.mainContactIds ?? []"
          :contact-options="contactOptions"
          :can-edit-contacts="canEdit"
          @update:main-contacts="setMainContacts"
        />
        <LevelsCard
          v-if="features.isEnabled('crm.organisations.levelsCard')"
          subject-type="organisation"
          :subject-id="unit.id"
          :relationship-level="unit.relationshipLevel"
          :importance-level="unit.importanceLevel"
          :editable="canEdit"
          @change="setLevel"
        />

        <AppCard
          v-if="features.isEnabled('crm.organisations.subUnitsCard')"
          :title="`Sub-units (${children.length})`"
        >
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
                :to="{ name: 'organisation-detail', params: { organisationId: child.id } }"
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

        <AppCard v-if="features.isEnabled('crm.organisations.linksCard')" title="Links">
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
    <PersonFormModal
      :is-open="personOpen"
      :preset-organisation-id="unit.id"
      @close="personOpen = false"
    />
    <ProjectCreateModal
      :is-open="projectOpen"
      :preset-organisation-id="unit.id"
      @close="projectOpen = false"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { ArrowLeft, Edit2, MessageSquarePlus, Plus, UserPlus } from 'lucide-vue-next';
  import { computed, onMounted, ref, toRef, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import OpenActionsCard from '@/components/crm/actions/OpenActionsCard.vue';
  import CrmArchiveButton from '@/components/crm/CrmArchiveButton.vue';
  import CrmBreadcrumbs from '@/components/crm/CrmBreadcrumbs.vue';
  import CrmDetailHeader from '@/components/crm/CrmDetailHeader.vue';
  import OrgAccountMap from '@/components/crm/organisations/OrgAccountMap.vue';
  import OrgDetailsCard from '@/components/crm/organisations/OrgDetailsCard.vue';
  import OrgProjectsCard from '@/components/crm/organisations/OrgProjectsCard.vue';
  import OrgRollupCards from '@/components/crm/organisations/OrgRollupCards.vue';
  import OrgUnitFormModal from '@/components/crm/organisations/OrgUnitFormModal.vue';
  import PersonFormModal from '@/components/crm/people/PersonFormModal.vue';
  import PersonTable from '@/components/crm/people/PersonTable.vue';
  import ResourceLinksEditor from '@/components/crm/ResourceLinksEditor.vue';
  import LevelDots from '@/components/crm/levels/LevelDots.vue';
  import LevelsCard from '@/components/crm/levels/LevelsCard.vue';
  import TouchpointTimeline from '@/components/crm/touchpoints/TouchpointTimeline.vue';
  import ProjectCreateModal from '@/components/projects/ProjectCreateModal.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppDateRangePicker from '@/components/shared/ui/AppDateRangePicker.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import { useOrganisationDetail } from '@/composables/useOrganisationDetail';
  import { useOrganisationHeader } from '@/composables/useOrganisationHeader';
  import { DETAIL_PAGE_SIZE, usePagination } from '@/composables/usePagination';
  import { useProjectCreate } from '@/composables/useProjectCreate';
  import { getIcon } from '@/constants/icons';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import type { Organisation } from '@/types';

  const props = defineProps<{ organisationId: string }>();

  const crmStore = useCrmStore();
  const touchpointLog = useTouchpointLogStore();
  const authStore = useAuthStore();
  const features = useFeaturesStore();
  const { crm } = useCrmSettings();
  const periodId = useId();
  const subUnitsId = useId();
  const organisationId = toRef(props, 'organisationId');
  const {
    unit,
    ancestors,
    children,
    relationship,
    includeDescendants,
    dateRange,
    periodLabel,
    rollup,
    activityLoaded,
    headerTagIds,
    inheritedAlertTags,
    scopeIds,
    isHeld,
    canEdit,
    projects,
    saveLinks,
    toggleArchived,
    setLevel,
    setMainContacts,
  } = useOrganisationDetail(organisationId);
  const canLog = computed(
    () => crmStore.isLoaded && isHeld.value && authStore.hasAccess('crm', 'log_activity'),
  );
  const { contextParts, countsFor } = useOrganisationHeader(organisationId);
  const { canCreateProject: canCreateProjectByRole } = useProjectCreate();
  const canCreateProject = computed(
    () => crmStore.isLoaded && isHeld.value && canCreateProjectByRole.value,
  );

  const organisationLabel = computed(() => crm.value.organisationLabel);
  const contextLine = computed(() => contextParts.value.join(' • '));
  const backLink = computed(() => {
    const parent = ancestors.value.at(-1);
    return parent
      ? {
          to: { name: 'organisation-detail', params: { organisationId: parent.id } },
          label: `Back to ${parent.name}`,
        }
      : { to: { name: 'crm-organisations' }, label: 'Back to Organisations' };
  });
  const scopedPeople = computed(() =>
    crmStore.people
      .filter((s) => !s.archived && scopeIds.value.has(s.organisationId))
      .sort(
        (a, b) =>
          Number(b.isMainContact) - Number(a.isMainContact) || a.fullName.localeCompare(b.fullName),
      ),
  );
  const contactOptions = computed(() =>
    scopedPeople.value.map((p) => ({ id: p.id, label: p.fullName, subLabel: p.jobTitle })),
  );
  const { page: peoplePage, setPage: setPeoplePage } = usePagination(scopedPeople, {
    pageSize: DETAIL_PAGE_SIZE.people,
  });

  const unitFormOpen = ref(false);
  const unitFormTarget = ref<Organisation | null>(null);
  const unitFormParent = ref<string | undefined>(undefined);
  const projectOpen = ref(false);
  const personOpen = ref(false);

  const openUnitForm = (target: Organisation | null, parentId?: string): void => {
    unitFormTarget.value = target;
    unitFormParent.value = parentId;
    unitFormOpen.value = true;
  };

  onMounted(() => {
    void crmStore.ensureLoaded();
  });
</script>
