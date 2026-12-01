<template>
  <AppLoadingScreen v-if="loading" message="Loading projects..." />

  <AppPageLayout v-else>
    <template #header>
      <AppPageHeader
        title="Projects"
        description="Everything from first lead to delivered work, with the relationships behind it."
      >
        <template #actions>
          <AppButton v-if="canCreateProject" variant="primary" @click="openModal">
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>New Project</span>
          </AppButton>
        </template>
      </AppPageHeader>

      <div class="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-2xs">
        <div class="flex flex-col gap-2 md:flex-row md:items-center">
          <label :for="searchInputId" class="relative block flex-1">
            <span class="sr-only">Search projects or organisations</span>
            <Search
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              :id="searchInputId"
              v-model="searchTerm"
              type="text"
              placeholder="Search projects or organisations..."
              class="input-base border-0 bg-transparent py-1.5 ps-9 pe-3 shadow-none focus:bg-slate-50 focus:ring-0"
            />
          </label>

          <AppSelect
            :id="statusFilterId"
            :model-value="statusFilter"
            aria-label="Filter projects by status"
            select-class="min-w-[140px]"
            :options="STATUS_FILTER_OPTIONS"
            @update:model-value="(v) => (statusFilter = v as ProjectStatus | 'All')"
          />
          <AppButton
            v-if="canSeeRelationships"
            variant="secondary"
            size="sm"
            class="group"
            :aria-expanded="panelOpen"
            :aria-controls="panelId"
            @click="panelOpen = !panelOpen"
          >
            <SlidersHorizontal class="motion-icon-wiggle h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters</span>
            <span
              v-if="pipelineFilterCount"
              class="rounded-full bg-blue-100 px-1.5 text-xs font-bold text-blue-800"
              >{{ pipelineFilterCount }}</span
            >
          </AppButton>
        </div>
        <ProjectPipelineFilters
          v-if="panelOpen && canSeeRelationships"
          :id="panelId"
          v-model="pipelineFilters"
          class="mt-3 border-t border-slate-100 pt-3"
        />
      </div>
    </template>

    <div
      v-if="filteredProjects.length === 0"
      class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center"
    >
      <p class="text-sm font-medium text-slate-600">No projects found matching your criteria.</p>
      <AppButton
        v-if="searchTerm || statusFilter !== 'All' || pipelineFilterCount"
        variant="secondary"
        class="mt-4"
        @click="clearFilters"
      >
        Clear filters
      </AppButton>
    </div>

    <div
      v-else
      :id="listId"
      class="grid scroll-mt-4 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      <AppCard
        v-for="project in page.items"
        :key="project.id"
        interactive
        padding="sm"
        :accent-color="project.color || '#3b82f6'"
        class="group motion-lift"
        @select="openProject(project.id)"
      >
        <div class="flex items-start justify-between gap-2">
          <h2 class="line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-blue-700">
            {{ project.name }}
          </h2>
          <div class="flex shrink-0 items-center gap-1">
            <AppTagIcons :tag-ids="project.tagIds ?? []" />
            <AppBadge :variant="getStatusVariant(project.status)">{{
              statusLabel(project)
            }}</AppBadge>
          </div>
        </div>
        <p class="mt-0.5 truncate text-xs text-slate-500">
          {{ pathOf(project.organisationId, orgIndex) || 'Unknown organisation' }}
        </p>

        <p class="mt-2 line-clamp-2 text-xs text-slate-600">
          {{ project.description || 'No description provided.' }}
        </p>
        <div v-if="canSeeRelationships" class="mt-2.5 flex flex-wrap items-center gap-1">
          <span
            v-if="project.influenced"
            class="tag-chip bg-emerald-50 text-emerald-700"
            title="We had a touchpoint with its people before getting involved"
            >Influenced</span
          >
          <span
            v-if="isSingleThreaded(project, personLookup)"
            class="tag-chip bg-amber-50 text-amber-800"
            title="Still being pursued, and relies on one relationship or none"
          >
            <TriangleAlert class="h-3 w-3" aria-hidden="true" />
            Single-threaded
          </span>
          <CustomFieldChips
            entity="project"
            :values="project.fields"
            :unit-id="project.organisationId"
          />
        </div>

        <div class="mt-auto pt-3">
          <div
            class="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600"
          >
            <span class="flex items-center gap-1">
              <Calendar class="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>{{ formatShortDueDate(project.dueDate) }}</span>
            </span>

            <span class="font-bold text-slate-900">
              {{ formatCompactBudget(getProjectBudget(project).value) }}
              <span
                v-if="getProjectBudget(project).isEstimated && getProjectBudget(project).value > 0"
                class="ms-0.5 text-[11px] font-medium text-slate-600"
              >
                Est
              </span>
            </span>
          </div>
        </div>
      </AppCard>
    </div>

    <AppPagination :page="page" noun="projects" :anchor-id="listId" @change="setPage" />

    <ProjectCreateModal :is-open="isModalOpen" @close="isModalOpen = false" @created="addProject" />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { Calendar, Plus, Search, SlidersHorizontal, TriangleAlert } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { ref, useId } from 'vue';
  import { useRouter } from 'vue-router';
  import CustomFieldChips from '@/components/crm/fields/CustomFieldChips.vue';
  import ProjectPipelineFilters from '@/components/projects/ProjectPipelineFilters.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import ProjectCreateModal from '@/components/projects/ProjectCreateModal.vue';
  import { useProjects } from '@/composables/useProjects';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Project, ProjectStatus } from '@/types';
  import { parseLocalDate } from '@/utils/date';
  import { pathOf } from '@/utils/orgTree';
  import { isSingleThreaded } from '@/utils/pipeline';

  const STATUS_FILTER_OPTIONS: AppSelectOption[] = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Active', label: 'Active' },
    { value: 'With Client', label: 'With Client' },
    { value: 'Quoting', label: 'Quoting' },
    { value: 'Lead', label: 'Lead' },
    { value: 'Closed', label: 'Closed' },
  ];

  const router = useRouter();
  const {
    filteredProjects,
    page,
    setPage,
    loading,
    searchTerm,
    statusFilter,
    pipelineFilters,
    pipelineFilterCount,
    canSeeRelationships,
    orgIndex,
    canCreateProject,
    getProjectBudget,
    addProject,
    clearFilters,
  } = useProjects();

  const searchInputId = useId();
  const statusFilterId = useId();
  const isModalOpen = ref(false);
  const panelOpen = ref(false);
  const panelId = useId();
  const listId = `${useId()}-list`;
  const { personLookup } = storeToRefs(useCrmStore());

  /** Status, with the outcome for closed projects. */
  const statusLabel = (project: Project): string => {
    if (project.status === 'Closed' && project.closureType)
      return `Closed · ${project.closureType}`;
    return project.status;
  };

  const getStatusVariant = (status: ProjectStatus): BadgeVariant => {
    if (status === 'Active') return 'success';
    if (status === 'Closed') return 'neutral';
    if (status === 'Lead') return 'info';
    return 'warning';
  };

  const formatShortDueDate = (dateStr: string): string => {
    if (!dateStr) return 'TBD';
    const parsed = parseLocalDate(dateStr);
    if (Number.isNaN(parsed.getTime())) return 'TBD';
    return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  const formatCompactBudget = (val: number): string => {
    if (val >= 1000) return `£${(val / 1000).toFixed(1)}k`;
    return `£${Math.round(val).toLocaleString()}`;
  };

  const openProject = (projectId: string): void => {
    void router.push({ name: 'project-detail', params: { projectId } });
  };

  const openModal = (): void => {
    isModalOpen.value = true;
  };
</script>
