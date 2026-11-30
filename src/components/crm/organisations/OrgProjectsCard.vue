<template>
  <AppCard :title="`Projects (${projects.length})`" no-padding class="overflow-hidden">
    <template v-if="canCreate" #action>
      <button type="button" class="btn-secondary px-3 py-1.5 text-xs" @click="emit('create')">
        <Plus class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Create Project</span>
      </button>
    </template>
    <div class="overflow-x-auto">
      <table class="w-full text-start text-sm">
        <thead
          class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
        >
          <tr>
            <th scope="col" class="px-6 py-3.5 text-start">Project Name</th>
            <th scope="col" class="px-6 py-3.5 text-start">Timeline</th>
            <th scope="col" class="px-6 py-3.5 text-end">Value</th>
            <th scope="col" class="px-6 py-3.5 text-end">Status</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-if="projects.length === 0">
            <td colspan="4" class="p-8 text-center text-sm text-slate-600">No projects yet.</td>
          </tr>
          <tr v-for="project in page.items" :key="project.id" class="hover:bg-slate-50">
            <td class="px-6 py-4 font-bold">
              <RouterLink
                :to="{ name: 'project-detail', params: { projectId: project.id } }"
                class="text-primary hover:underline"
              >
                {{ project.name }}
              </RouterLink>
              <p v-if="project.unitName" class="text-xs font-normal text-slate-500">
                {{ project.unitName }}
              </p>
            </td>
            <td class="px-6 py-4 text-xs text-slate-600">
              {{ formatDate(project.startDate) }} —
              {{ project.dueDate ? formatDate(project.dueDate) : 'TBD' }}
            </td>
            <td class="px-6 py-4 text-end font-semibold text-slate-900">
              {{ formatCurrency(project.revenue || (project.estimatedBudgetValue ?? 0)) }}
              <span
                v-if="!project.revenue && project.estimatedBudgetValue"
                class="text-xs font-normal text-slate-600"
                >(Est)</span
              >
            </td>
            <td class="px-6 py-4 text-end">
              <AppBadge :variant="statusVariant(project)">
                {{
                  project.status === 'Closed' && project.closureType
                    ? `${project.status} (${project.closureType})`
                    : project.status
                }}
              </AppBadge>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AppPagination
      v-if="page.totalPages > 1"
      class="border-t border-slate-100 px-6 py-3"
      :page="page"
      label="Project pages"
      noun="projects"
      @change="setPage"
    />
  </AppCard>
</template>

<script setup lang="ts">
  import { Plus } from 'lucide-vue-next';
  import { toRef } from 'vue';
  import { RouterLink } from 'vue-router';
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import { DETAIL_PAGE_SIZE, usePagination } from '@/composables/usePagination';
  import type { Project } from '@/types';
  import { formatCurrency, formatDate } from '@/utils/format';

  const props = defineProps<{
    projects: Array<Project & { revenue: number; unitName?: string }>;
    canCreate: boolean;
  }>();
  const emit = defineEmits<{ create: [] }>();

  const { page, setPage } = usePagination(toRef(props, 'projects'), {
    pageSize: DETAIL_PAGE_SIZE.projects,
  });

  const statusVariant = (project: Project): BadgeVariant => {
    if (project.status === 'Active') return 'success';
    if (project.status === 'Closed') return project.closureType === 'Lost' ? 'danger' : 'neutral';
    if (project.status === 'Lead') return 'info';
    return 'warning';
  };
</script>
