<template>
  <AppSearchableSelect
    v-for="field in fields"
    :key="field.id"
    :label="field.name"
    :options="optionsFor(field)"
    :model-value="modelValue[field.id] ?? []"
    placeholder="Any"
    @update:model-value="(values) => update(field.id, values)"
  />
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import type {
    CustomFieldDefinition,
    CustomFieldValues,
    SelectOption,
    TaggableEntity,
  } from '@/types';
  import { customFieldListKey, NO_VALUE } from '@/utils/customFields';

  const props = defineProps<{ entity: TaggableEntity; modelValue: CustomFieldValues }>();
  const emit = defineEmits<{ 'update:modelValue': [value: CustomFieldValues] }>();

  const configLists = useConfigListsStore();
  const fields = computed(() =>
    configLists.fieldsForEntity(props.entity).filter((f) => f.filterable),
  );

  const optionsFor = (field: CustomFieldDefinition): SelectOption[] => [
    ...configLists
      .items(customFieldListKey(field.id))
      .map((item) => ({ id: item.id, label: item.name })),
    { id: NO_VALUE, label: 'Not set' },
  ];
  const update = (fieldId: string, values: string[]): void => {
    const next = { ...props.modelValue };
    if (values.length) next[fieldId] = values;
    else delete next[fieldId];
    emit('update:modelValue', next);
  };
</script>
