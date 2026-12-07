<template>
  <AppSelectBase
    :id="id"
    :options="resolvedOptions"
    :selected-values="selectedValues"
    :multi="false"
    :searchable="searchable"
    :placeholder="placeholder"
    :label="label"
    :aria-label="ariaLabel"
    :disabled="disabled"
    :required="required"
    :max-height="maxHeight"
    :trigger-class="selectClass"
    @toggle="(value) => emit('update:modelValue', value)"
    @clear="emit('update:modelValue', '')"
  />
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import AppSelectBase from '@/components/shared/ui/AppSelectBase.vue';
  import type { AppSelectOption } from '@/components/shared/ui/selectTypes';

  export type { AppSelectOption };

  const props = withDefaults(
    defineProps<{
      modelValue?: string;
      options: readonly AppSelectOption[];
      label?: string;
      ariaLabel?: string;
      placeholder?: string;
      searchable?: boolean;
      disabled?: boolean;
      required?: boolean;
      maxHeight?: string;
      id?: string;
      selectClass?: string;
    }>(),
    {
      modelValue: '',
      label: undefined,
      ariaLabel: undefined,
      placeholder: undefined,
      searchable: false,
      disabled: false,
      required: false,
      maxHeight: 'max-h-60',
      id: undefined,
      selectClass: undefined,
    },
  );

  const emit = defineEmits<{
    'update:modelValue': [value: string];
  }>();

  const resolvedOptions = computed<AppSelectOption[]>(() => {
    if (
      props.placeholder !== undefined &&
      !props.required &&
      !props.options.some((option) => option.value === '')
    ) {
      return [{ value: '', label: props.placeholder }, ...props.options];
    }
    return [...props.options];
  });

  const selectedValues = computed<string[]>(() => {
    if (props.modelValue !== undefined && props.modelValue !== '') {
      return [props.modelValue];
    }
    if (props.placeholder !== undefined && !props.required) {
      return [''];
    }
    return [];
  });
</script>
