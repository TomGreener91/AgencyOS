<template>
  <div v-if="fields.length" class="grid grid-cols-1 gap-4 md:grid-cols-2">
    <div v-for="field in fields" :key="field.id">
      <AppSearchableSelect
        :label="field.required ? `${field.name} *` : field.name"
        :options="optionsFor(field)"
        :model-value="modelValue?.[field.id] ?? []"
        :multi="field.kind === 'multi'"
        :placeholder="placeholderFor(field)"
        @update:model-value="(values) => update(field, values)"
      />
    </div>
  </div>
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
  import { customFieldListKey } from '@/utils/customFields';

  const props = withDefaults(
    defineProps<{
      entity: TaggableEntity;
      modelValue?: CustomFieldValues;
      /** Names of values the record would inherit (organisations), shown as the placeholder. */
      inheritedHints?: Record<string, string>;
    }>(),
    { modelValue: undefined, inheritedHints: () => ({}) },
  );
  const emit = defineEmits<{ 'update:modelValue': [value: CustomFieldValues] }>();

  const configLists = useConfigListsStore();
  const fields = computed(() => configLists.fieldsForEntity(props.entity));

  const optionsFor = (field: CustomFieldDefinition): SelectOption[] => {
    const chosen = props.modelValue?.[field.id] ?? [];
    return configLists
      .items(customFieldListKey(field.id), { includeArchived: true })
      .filter((item) => !item.archived || chosen.includes(item.id))
      .map((item) => ({
        id: item.id,
        label: item.archived ? `${item.name} (archived)` : item.name,
        subLabel: item.description,
      }));
  };
  const placeholderFor = (field: CustomFieldDefinition): string => {
    const hint = props.inheritedHints[field.id];
    if (hint) return `Inherits ${hint}`;
    return field.kind === 'multi' ? 'Choose any…' : 'Choose…';
  };
  const update = (field: CustomFieldDefinition, values: string[]): void => {
    const next = { ...(props.modelValue ?? {}) };
    if (values.length) next[field.id] = field.kind === 'multi' ? values : values.slice(-1);
    else delete next[field.id];
    emit('update:modelValue', next);
  };
</script>
