<template>
  <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
    <AppSearchableSelect
      label="Outcome"
      :options="OUTCOMES"
      :model-value="modelValue.outcomes ?? []"
      placeholder="Pursuing, won or lost"
      @update:model-value="(v) => set('outcomes', v)"
    />
    <AppSearchableSelect
      label="Lead type"
      :options="options.leadTypes"
      :model-value="modelValue.leadTypeIds ?? []"
      placeholder="Lead or Pursuit"
      @update:model-value="(v) => set('leadTypeIds', v)"
    />
    <AppSearchableSelect
      label="Our lead"
      :options="options.staff"
      :model-value="modelValue.leadIds ?? []"
      placeholder="Anyone"
      @update:model-value="(v) => set('leadIds', v)"
    />
    <AppSearchableSelect
      label="Strategic value"
      :options="VALUES"
      :model-value="modelValue.strategicValues ?? []"
      placeholder="Any"
      @update:model-value="(v) => set('strategicValues', v)"
    />
    <AppSearchableSelect
      label="Tags"
      :options="options.tags"
      :model-value="modelValue.tagIds ?? []"
      placeholder="Any tag"
      @update:model-value="(v) => set('tagIds', v)"
    />
    <CustomFieldFilters
      entity="project"
      :model-value="parseFieldFilters(modelValue.fields)"
      @update:model-value="(v) => set('fields', serializeFieldFilters(v))"
    />
    <fieldset class="flex flex-wrap items-end gap-x-5 gap-y-2 md:col-span-2">
      <legend class="label-base">Show only</legend>
      <label
        v-for="flag in FLAGS"
        :key="flag.key"
        :for="`${id}-${flag.key}`"
        class="flex items-center gap-2 text-sm text-slate-700"
      >
        <input
          :id="`${id}-${flag.key}`"
          type="checkbox"
          class="h-4 w-4 rounded border-slate-300"
          :checked="Boolean(modelValue[flag.key])"
          @change="set(flag.key, ($event.target as HTMLInputElement).checked || undefined)"
        />
        {{ flag.label }}
      </label>
    </fieldset>
  </div>
</template>

<script setup lang="ts">
  import { useId } from 'vue';
  import CustomFieldFilters from '@/components/crm/fields/CustomFieldFilters.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { parseFieldFilters, serializeFieldFilters } from '@/utils/customFields';
  import type { PipelineFilters } from '@/utils/pipelineFilters';

  const props = defineProps<{ modelValue: Partial<PipelineFilters> }>();
  const emit = defineEmits<{ 'update:modelValue': [value: Partial<PipelineFilters>] }>();
  const OUTCOMES = [
    { id: 'open', label: 'Being pursued' },
    { id: 'won', label: 'Won' },
    { id: 'lost', label: 'Lost' },
  ];
  const VALUES = [
    { id: 'high', label: 'High' },
    { id: 'medium', label: 'Medium' },
    { id: 'low', label: 'Low' },
  ];
  const FLAGS: Array<{ key: 'influenced' | 'singleThreaded'; label: string }> = [
    { key: 'influenced', label: 'Influenced by our relationships' },
    { key: 'singleThreaded', label: 'Single-threaded (one contact or none)' },
  ];

  const id = useId();
  const options = useCrmFilterOptions('project');

  const set = <K extends keyof PipelineFilters>(key: K, value: PipelineFilters[K] | undefined) => {
    const next = { ...props.modelValue };
    const empty = value === undefined || (Array.isArray(value) && value.length === 0);
    if (empty) delete next[key];
    else next[key] = value;
    emit('update:modelValue', next);
  };
</script>
