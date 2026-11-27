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
            {{ clientLookup.get(project.clientId)?.name ?? 'Unknown Client' }}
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

    <AppModal
      :is-open="isModalOpen"
      title="Create New Project"
      max-width="max-w-2xl"
      :close-on-backdrop="!processing"
      @close="isModalOpen = false"
    >
      <form :id="formId" class="space-y-4" @submit.prevent="handleSubmit">
        <div
          v-if="formError"
          role="alert"
          class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {{ formError }}
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label :for="nameId" class="block md:col-span-2">
            <span class="label-base">Project Name</span>
            <input
              :id="nameId"
              v-model="form.name"
              type="text"
              required
              placeholder="e.g. Website Redesign"
              class="input-base"
            />
          </label>

          <div class="md:col-span-2">
            <AppSearchableSelect
              label="Client"
              placeholder="Select Client..."
              :options="clientOptions"
              :model-value="form.clientId ? [form.clientId] : []"
              :multi="false"
              @update:model-value="(ids) => (form.clientId = ids[0] ?? '')"
            />
          </div>

          <label :for="descId" class="block md:col-span-2">
            <span class="label-base">Project Vision / Description</span>
            <textarea
              :id="descId"
              v-model="form.description"
              rows="3"
              placeholder="What are we delivering?"
              class="input-base"
            />
          </label>

          <label :for="startId" class="block">
            <span class="label-base">Start Date</span>
            <input :id="startId" v-model="form.startDate" type="date" required class="input-base" />
          </label>

          <label :for="dueId" class="block">
            <span class="label-base">Due Date (Target)</span>
            <input :id="dueId" v-model="form.dueDate" type="date" class="input-base" />
          </label>

          <label :for="budgetId" class="block">
            <span class="label-base">Est. Budget (£)</span>
            <input
              :id="budgetId"
              v-model.number="form.estimatedBudgetValue"
              type="number"
              min="0"
              step="100"
              class="input-base"
            />
          </label>

          <label :for="upliftId" class="block">
            <span class="label-base">Default Uplift</span>
            <input
              :id="upliftId"
              v-model.number="form.defaultUpliftMultiplier"
              type="number"
              min="1"
              step="0.1"
              required
              class="input-base"
            />
          </label>

          <label :for="colorId" class="block">
            <span class="label-base">Display Tone / Color</span>
            <span
              class="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
            >
              <input
                :id="colorId"
                v-model="form.color"
                type="color"
                class="h-7 w-10 cursor-pointer rounded border-none bg-transparent p-0"
              />
              <span class="font-mono text-xs font-semibold text-slate-700">{{ form.color }}</span>
            </span>
          </label>

          <label
            :for="externalId"
            class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
          >
            <input
              :id="externalId"
              v-model="form.isExternal"
              type="checkbox"
              class="text-primary focus:ring-primary mt-0.5 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span class="block text-sm font-bold text-slate-900">External Project</span>
              <span class="block text-xs text-slate-600">Auto-applies 8% levy to quotes.</span>
            </span>
          </label>
        </div>
      </form>

      <template #footer>
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            class="btn-secondary"
            :disabled="processing"
            @click="isModalOpen = false"
          >
            Cancel
          </button>
          <button :form="formId" type="submit" :disabled="processing" class="btn-primary">
            <AppLoader v-if="processing" :size="16" label="Creating" color-class="text-white" />
            <span>{{ processing ? 'Creating...' : 'Launch Project' }}</span>
          </button>
        </div>
      </template>
    </AppModal>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { Calendar, Plus, Search } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import { useRouter } from 'vue-router';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useProjects, type NewProjectPayload } from '@/composables/useProjects';
  import type { ProjectStatus, SelectOption } from '@/types';
  import { formatDateKey, parseLocalDate } from '@/utils/date';

  const router = useRouter();
  const {
    clients,
    clientLookup,
    filteredProjects,
    loading,
    processing,
    searchTerm,
    statusFilter,
    canCreateProject,
    getProjectBudget,
    createProject,
    clearFilters,
  } = useProjects();

  const searchInputId = useId();
  const statusFilterId = useId();
  const formId = useId();
  const nameId = useId();
  const descId = useId();
  const startId = useId();
  const dueId = useId();
  const budgetId = useId();
  const upliftId = useId();
  const colorId = useId();
  const externalId = useId();

  const isModalOpen = ref(false);
  const formError = ref<string | null>(null);
  const form = ref<NewProjectPayload>({
    name: '',
    clientId: '',
    description: '',
    startDate: formatDateKey(new Date()),
    dueDate: '',
    estimatedBudgetValue: 0,
    defaultUpliftMultiplier: 1.6,
    color: '#3b82f6',
    isExternal: false,
  });

  const clientOptions = computed<SelectOption[]>(() =>
    clients.value
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({ id: c.id, label: c.name, subLabel: c.type })),
  );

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
    formError.value = null;
    form.value = {
      name: '',
      clientId: '',
      description: '',
      startDate: formatDateKey(new Date()),
      dueDate: '',
      estimatedBudgetValue: 0,
      defaultUpliftMultiplier: 1.6,
      color: '#3b82f6',
      isExternal: false,
    };
    isModalOpen.value = true;
  };

  const handleSubmit = async (): Promise<void> => {
    formError.value = null;
    const res = await createProject({
      ...form.value,
      estimatedBudgetValue: Number(form.value.estimatedBudgetValue) || 0,
      defaultUpliftMultiplier: Number(form.value.defaultUpliftMultiplier) || 1.6,
    });
    if (res.ok) {
      isModalOpen.value = false;
    } else if (res.error) {
      formError.value = res.error;
    }
  };
</script>
