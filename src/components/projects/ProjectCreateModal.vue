<template>
  <AppModal
    :is-open="isOpen"
    title="Create New Project"
    max-width="max-w-2xl"
    :close-on-backdrop="!processing"
    :dirty="dirty"
    @close="emit('close')"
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
          <OrgUnitPicker v-model="organisationId" label="Organisation" required />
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

        <ProjectRelationshipFields v-model="form.relationship" class="md:col-span-2" />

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

    <template #footer="{ requestClose }">
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="processing" @click="requestClose">
          Cancel
        </button>
        <button :form="formId" type="submit" :disabled="processing" class="btn-primary">
          <AppLoader v-if="processing" :size="16" label="Creating" color-class="text-white" />
          <span>{{ processing ? 'Creating...' : 'Launch Project' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { ref, useId, watch } from 'vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import ProjectRelationshipFields from '@/components/projects/ProjectRelationshipFields.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import { useProjectCreate, type NewProjectPayload } from '@/composables/useProjectCreate';
  import type { Project } from '@/types';
  import { formatDateKey } from '@/utils/date';
  import { relationshipDraftFrom } from '@/utils/projectRelationship';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

  const props = withDefaults(defineProps<{ isOpen: boolean; presetOrganisationId?: string }>(), {
    presetOrganisationId: undefined,
  });

  const emit = defineEmits<{ close: []; created: [project: Project] }>();

  const { processing, createProject } = useProjectCreate();

  const formId = useId();
  const nameId = useId();
  const descId = useId();
  const startId = useId();
  const dueId = useId();
  const budgetId = useId();
  const upliftId = useId();
  const colorId = useId();
  const externalId = useId();

  const formError = ref<string | null>(null);
  const organisationId = ref<string | undefined>(undefined);

  const emptyForm = (): NewProjectPayload => ({
    name: '',
    organisationId: '',
    description: '',
    startDate: formatDateKey(new Date()),
    dueDate: '',
    estimatedBudgetValue: 0,
    defaultUpliftMultiplier: 1.6,
    color: '#3b82f6',
    isExternal: false,
    relationship: relationshipDraftFrom(),
  });

  const form = ref<NewProjectPayload>(emptyForm());
  const { dirty } = useUnsavedChanges(
    () => props.isOpen,
    () => [form.value, organisationId.value],
  );

  watch(
    () => props.isOpen,
    (open) => {
      if (!open) return;
      formError.value = null;
      form.value = emptyForm();
      organisationId.value = props.presetOrganisationId;
    },
    { immediate: true },
  );

  const handleSubmit = async (): Promise<void> => {
    formError.value = null;
    const res = await createProject({
      ...form.value,
      organisationId: organisationId.value ?? '',
      estimatedBudgetValue: Number(form.value.estimatedBudgetValue) || 0,
      defaultUpliftMultiplier: Number(form.value.defaultUpliftMultiplier) || 1.6,
    });
    if (res.ok && res.project) {
      emit('created', res.project);
      emit('close');
    } else if (res.error) {
      formError.value = res.error;
    }
  };
</script>
