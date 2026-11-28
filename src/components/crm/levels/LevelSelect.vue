<template>
  <label :for="id" class="block">
    <span class="label-base">{{ label }}<span v-if="required"> *</span></span>
    <select
      :id="id"
      class="input-base"
      :value="modelValue ?? ''"
      :required="required"
      @change="onChange"
    >
      <option value="" :disabled="required">{{ required ? 'Choose…' : '—' }}</option>
      <option v-for="option in options" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
  </label>
</template>

<script setup lang="ts">
  import { computed, useId } from 'vue';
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
  const options = computed(() =>
    levelOptions(
      configLists.items(props.kind === 'relationship' ? 'relationshipLevels' : 'importanceLevels'),
    ),
  );

  const onChange = (event: Event): void => {
    const raw = (event.target as HTMLSelectElement).value;
    emit('update:modelValue', raw === '' ? undefined : Number(raw));
  };
</script>
