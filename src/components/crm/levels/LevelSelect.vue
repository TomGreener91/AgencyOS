<template>
  <AppSelect
    :id="id"
    :label="required ? `${label} *` : label"
    :placeholder="required ? 'Choose…' : '—'"
    :required="required"
    :options="selectOptions"
    :model-value="modelValue !== undefined ? String(modelValue) : ''"
    @update:model-value="onUpdate"
  />
</template>

<script setup lang="ts">
  import { computed, useId } from 'vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import type { LevelKind } from '@/types';
  import { levelOptions } from '@/utils/levels';

  const props = withDefaults(
    defineProps<{ modelValue?: number; kind: LevelKind; label: string; required?: boolean }>(),
    { modelValue: undefined, required: false },
  );
  const emit = defineEmits<{ 'update:modelValue': [value: number | undefined] }>();

  const id = useId();
  const configLists = useConfigListsStore();
  const selectOptions = computed<AppSelectOption[]>(() =>
    levelOptions(
      configLists.items(props.kind === 'relationship' ? 'relationshipLevels' : 'importanceLevels'),
    ).map((option) => ({ value: String(option.value), label: option.label })),
  );

  const onUpdate = (raw: string): void => {
    emit('update:modelValue', raw === '' ? undefined : Number(raw));
  };
</script>
