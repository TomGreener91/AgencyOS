<template>
  <AppModal
    :is-open="isOpen"
    title="Where It Came From"
    max-width="max-w-2xl"
    :close-on-backdrop="!saving"
    @close="emit('close')"
  >
    <form
      v-if="draft"
      :id="id"
      class="grid grid-cols-1 gap-4 md:grid-cols-2"
      @submit.prevent="handleSave"
    >
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800 md:col-span-2"
      >
        {{ error }}
      </div>

      <div class="md:col-span-2">
        <AppSearchableSelect
          v-model="draft.personIds"
          label="Came from"
          :options="peopleOptions"
          placeholder="Who did this project come through?"
        />
      </div>

      <AppSelect
        :id="`${id}-sv`"
        label="Strategic value"
        placeholder="—"
        :options="STRATEGIC_VALUE_OPTIONS"
        :model-value="draft.strategicValue ?? ''"
        @update:model-value="
          (v) => {
            if (draft) draft.strategicValue = (v as StrategicValue) || undefined;
          }
        "
      />
      <AppSelect
        :id="`${id}-lead`"
        label="Our lead"
        placeholder="—"
        :options="staffSelectOptions"
        :model-value="draft.leadStaffId ?? ''"
        @update:model-value="
          (v) => {
            if (draft) draft.leadStaffId = v || undefined;
          }
        "
      />

      <label :for="`${id}-inv`" class="block">
        <span class="label-base">Date we got involved</span>
        <input :id="`${id}-inv`" v-model="draft.involvedAt" type="date" class="input-base" />
        <span class="muted mt-1 block">Used to tell whether our relationships influenced it.</span>
      </label>

      <div class="md:col-span-2">
        <CustomFieldsEditor v-model="draft.fields" entity="project" />
      </div>

      <div class="md:col-span-2">
        <AppTagPicker v-model="draft.tagIds" entity="project" />
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="emit('close')">
          Cancel
        </button>
        <button :form="id" type="submit" class="btn-primary" :disabled="saving">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>Save Changes</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, useId, watch } from 'vue';
  import CustomFieldsEditor from '@/components/crm/fields/CustomFieldsEditor.vue';
  import AppTagPicker from '@/components/shared/tags/AppTagPicker.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useProjectRelationshipForm } from '@/composables/useProjectRelationshipForm';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Project, StrategicValue } from '@/types';
  import { pathOf } from '@/utils/orgTree';

  const props = defineProps<{ isOpen: boolean; project: Project }>();
  const emit = defineEmits<{ close: []; saved: [project: Project] }>();

  const id = useId();
  const { people, orgIndex } = storeToRefs(useCrmStore());
  const options = useCrmFilterOptions('project');
  const { draft, error, saving, reset, save } = useProjectRelationshipForm();

  const STRATEGIC_VALUE_OPTIONS: AppSelectOption[] = [
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
  ];
  const staffSelectOptions = computed<AppSelectOption[]>(() =>
    options.staff.map((s) => ({ value: s.id, label: s.label, subLabel: s.subLabel })),
  );

  const peopleOptions = computed(() =>
    people.value
      .filter((s) => !s.archived || draft.value?.personIds.includes(s.id))
      .map((s) => ({
        id: s.id,
        label: s.fullName,
        subLabel: pathOf(s.organisationId, orgIndex.value),
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );

  watch(
    () => props.isOpen,
    (open) => {
      if (open) reset(props.project);
    },
    { immediate: true },
  );

  const handleSave = async (): Promise<void> => {
    const saved = await save();
    if (!saved) return;
    emit('saved', saved);
    emit('close');
  };
</script>
