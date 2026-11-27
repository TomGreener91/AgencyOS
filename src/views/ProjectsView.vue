<template>
  <AppLoadingScreen v-if="loading" message="Loading projects..." />

  <AppPageLayout v-else>
    <template #header>
      <AppPageHeader title="Projects" description="Manage ongoing work and pipeline opportunities.">
        <template #actions>
          <button v-if="canCreateProject" type="button" class="btn-primary" @click="openModal">
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>New Project</span>
          </button>
        </template>
      </AppPageHeader>

      <div
        class="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:flex-row"
      >
        <label :for="searchInputId" class="relative block flex-1">
          <span class="sr-only">Search projects or clients</span>
          <Search
            class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            :id="searchInputId"
            v-model="searchTerm"
            type="text"
            placeholder="Search projects or clients..."
            class="input-base border-none bg-transparent py-2 ps-9 pe-3 focus:bg-slate-50"
          />
        </label>

        <label :for="statusFilterId" class="block">
          <span class="sr-only">Filter projects by status</span>
          <select
            :id="statusFilterId"
            v-model="statusFilter"
            class="input-base border-none bg-slate-50 py-2"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="With Client">With Client</option>
            <option value="Quoting">Quoting</option>
            <option value="Lead">Lead</option>
            <option value="Closed">Closed</option>
          </select>
        </label>
      </div>
    </template>

    <div
      v-if="filteredProjects.length === 0"
      class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center"
    >
      <p class="text-sm font-medium text-slate-600">No projects found matching your criteria.</p>
      <button
        v-if="searchTerm || statusFilter !== 'All'"
        type="button"
        class="btn-secondary mt-4"
        @click="clearFilters"
      >
        Clear filters
      </button>
    </div>

    <div v-else class="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      <AppCard
        v-for="project in filteredProjects"
        :key="project.id"
        interactive
        class="border-s-4"
        :style="{ borderInlineStartColor: project.color || '#3b82f6' }"
        @select="openProject(project.id)"
      >
        <div class="mb-3 flex items-center justify-between gap-2">
          <span class="truncate text-xs font-bold tracking-wider text-slate-600 uppercase">
            {{ pathOf(project.clientId, orgIndex) || 'Unknown organisation' }}
          </span>
          <AppBadge :variant="getStatusVariant(project.status)">{{ project.status }}</AppBadge>
        </div>

        <h2 class="line-clamp-2 text-base font-bold text-slate-900">{{ project.name }}</h2>
        <p class="mt-1.5 line-clamp-2 flex-1 text-xs text-slate-600">
          {{ project.description || 'No description provided.' }}
        </p>

        <div
          class="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600"
        >
          <span class="flex items-center gap-1">
            <Calendar class="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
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
      </AppCard>
    </div>

    <ProjectCreateModal :is-open="isModalOpen" @close="isModalOpen = false" @created="addProject" />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { Calendar, Plus, Search } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import { useRouter } from 'vue-router';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import ProjectCreateModal from '@/components/projects/ProjectCreateModal.vue';
  import { useProjects } from '@/composables/useProjects';
  import type { ProjectStatus } from '@/types';
  import { parseLocalDate } from '@/utils/date';
  import { buildOrgIndex, pathOf } from '@/utils/orgTree';

  const router = useRouter();
  const {
    clients,
    filteredProjects,
    loading,
    searchTerm,
    statusFilter,
    canCreateProject,
    getProjectBudget,
    addProject,
    clearFilters,
  } = useProjects();

  const searchInputId = useId();
  const statusFilterId = useId();
  const isModalOpen = ref(false);
  const orgIndex = computed(() => buildOrgIndex(clients.value));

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
