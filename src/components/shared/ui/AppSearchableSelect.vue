<template>
  <AppSelectBase
    :id="id"
    :options="mappedOptions"
    :selected-values="selectedIds"
    :multi="multi"
    :searchable="true"
    :placeholder="placeholder"
    :label="label"
    :disabled="disabled"
    :max-height="maxHeight"
    @toggle="toggleOption"
    @remove="removeOption"
    @clear="emit('update:modelValue', [])"
  />
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import AppSelectBase, { type AppSelectOption } from '@/components/shared/ui/AppSelectBase.vue';
  import type { SelectOption } from '@/types';

  const props = withDefaults(
    defineProps<{
      options: SelectOption[];
      modelValue: string[];
      placeholder?: string;
      label?: string;
      multi?: boolean;
      maxHeight?: string;
      disabled?: boolean;
      id?: string;
    }>(),
    {
      placeholder: 'Select options...',
      label: undefined,
      multi: true,
      maxHeight: 'max-h-60',
      disabled: false,
      id: undefined,
    },
  );

  const emit = defineEmits<{
    'update:modelValue': [value: string[]];
  }>();

  const selectedIds = computed(() => props.modelValue ?? []);

  const mappedOptions = computed<AppSelectOption[]>(() =>
    props.options.map((option) => ({
      value: option.id,
      label: option.label,
      subLabel: option.subLabel,
      group: option.group,
      icon: option.icon,
    })),
  );

  const toggleOption = (value: string): void => {
    if (props.multi) {
      if (selectedIds.value.includes(value)) {
        emit(
          'update:modelValue',
          selectedIds.value.filter((selectedId) => selectedId !== value),
        );
      } else {
        emit('update:modelValue', [...selectedIds.value, value]);
      }
    } else {
      emit('update:modelValue', [value]);
    }
  };

  const removeOption = (value: string): void => {
    emit(
      'update:modelValue',
      selectedIds.value.filter((selectedId) => selectedId !== value),
    );
  };
</script>
