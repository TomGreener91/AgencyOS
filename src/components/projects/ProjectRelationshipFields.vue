<template>
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
    <div class="sm:col-span-2">
      <AppSearchableSelect
        :model-value="modelValue.personIds"
        label="People *"
        :options="peopleOptions"
        placeholder="Who did this project come through?"
        @update:model-value="(v) => patch({ personIds: v })"
      />
    </div>
    <AppSelect
      :id="`${id}-lead`"
      label="Our lead"
      placeholder="—"
      :options="staffOptions"
      :model-value="modelValue.leadStaffId ?? ''"
      @update:model-value="(v) => patch({ leadStaffId: v || undefined })"
    />
    <AppSelect
      :id="`${id}-value`"
      label="Strategic value"
      placeholder="—"
      :options="STRATEGIC_VALUE_OPTIONS"
      :model-value="modelValue.strategicValue ?? ''"
      @update:model-value="(v) => patch({ strategicValue: (v as StrategicValue) || undefined })"
    />
    <div class="sm:col-span-2">
      <AppTagPicker
        :model-value="modelValue.tagIds"
        entity="project"
        @update:model-value="(v) => patch({ tagIds: v })"
      />
    </div>
    <div class="sm:col-span-2">
      <CustomFieldsEditor
        :model-value="modelValue.fields"
        entity="project"
        @update:model-value="(v) => patch({ fields: v ?? {} })"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, onMounted, useId } from 'vue';
  import CustomFieldsEditor from '@/components/crm/fields/CustomFieldsEditor.vue';
  import AppTagPicker from '@/components/shared/tags/AppTagPicker.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { StrategicValue } from '@/types';
  import { pathOf } from '@/utils/orgTree';
  import type { ProjectRelationshipDraft } from '@/utils/projectRelationship';

  const props = defineProps<{ modelValue: ProjectRelationshipDraft }>();
  const emit = defineEmits<{ 'update:modelValue': [value: ProjectRelationshipDraft] }>();

  const STRATEGIC_VALUE_OPTIONS: AppSelectOption[] = [
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
  ];

  const id = useId();
  const crmStore = useCrmStore();
  const { people, orgIndex } = storeToRefs(crmStore);
  const options = useCrmFilterOptions('project');

  onMounted(() => {
    if (useAuthStore().hasAccess('crm', 'view')) void crmStore.ensureLoaded();
  });

  const staffOptions = computed<AppSelectOption[]>(() =>
    options.staff.map((s) => ({ value: s.id, label: s.label, subLabel: s.subLabel })),
  );
  const peopleOptions = computed(() =>
    people.value
      .filter((p) => !p.archived || props.modelValue.personIds.includes(p.id))
      .map((p) => ({
        id: p.id,
        label: p.fullName,
        subLabel: pathOf(p.organisationId, orgIndex.value),
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );

  const patch = (next: Partial<ProjectRelationshipDraft>): void =>
    emit('update:modelValue', { ...props.modelValue, ...next });
</script>
