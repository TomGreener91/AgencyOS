<template>
  <div class="space-y-2">
    <p v-if="modelValue.length === 0" class="muted">
      No actions yet. Add one for each follow-up you agreed.
    </p>
    <div
      v-for="(row, index) in modelValue"
      :key="row.id ?? `new-${index}`"
      class="grid grid-cols-1 items-end gap-2 rounded-lg border border-slate-200 p-2 md:grid-cols-[auto_2fr_1fr_1fr_auto]"
    >
      <label
        :for="`${id}-done-${index}`"
        class="flex items-center gap-2 pb-2 text-xs font-medium text-slate-600"
        :title="row.completedAt ? 'Done — untick to reopen' : 'Mark done'"
      >
        <input
          :id="`${id}-done-${index}`"
          type="checkbox"
          class="h-4 w-4 rounded border-slate-300"
          :checked="Boolean(row.completedAt)"
          @change="setDone(index, ($event.target as HTMLInputElement).checked)"
        />
        <span class="md:sr-only">Done</span>
      </label>
      <label :for="`${id}-text-${index}`" class="block">
        <span class="label-base">What</span>
        <input
          :id="`${id}-text-${index}`"
          :value="row.text"
          type="text"
          class="input-base"
          :class="row.completedAt ? 'text-slate-500 line-through' : ''"
          placeholder="e.g. Send case study"
          @input="patch(index, { text: ($event.target as HTMLInputElement).value })"
        />
      </label>
      <label :for="`${id}-due-${index}`" class="block">
        <span class="label-base">Due</span>
        <input
          :id="`${id}-due-${index}`"
          :value="row.dueDate"
          type="date"
          class="input-base"
          @input="patch(index, { dueDate: ($event.target as HTMLInputElement).value })"
        />
      </label>
      <AppSelect
        :id="`${id}-owner-${index}`"
        label="Owner"
        placeholder="—"
        :options="staffSelectOptions"
        :model-value="row.ownerId"
        @update:model-value="(v) => patch(index, { ownerId: v })"
      />
      <button
        type="button"
        class="btn-ghost mb-0.5 justify-self-end px-2 py-2 text-slate-500 hover:text-red-700"
        :aria-label="`Remove action ${index + 1}`"
        @click="remove(index)"
      >
        <Trash2 class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
    <button type="button" class="btn-ghost px-2 py-1 text-xs" @click="add">
      <Plus class="h-3.5 w-3.5" aria-hidden="true" />
      <span>Add action</span>
    </button>
  </div>
</template>

<script setup lang="ts">
  import { Plus, Trash2 } from 'lucide-vue-next';
  import { computed, useId } from 'vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import type { SelectOption } from '@/types';
  import type { ActionDraft } from '@/utils/crmWrites';

  const props = defineProps<{
    modelValue: ActionDraft[];
    staffOptions: SelectOption[];
    defaultOwnerId: string;
  }>();

  const emit = defineEmits<{ 'update:modelValue': [value: ActionDraft[]] }>();

  const id = useId();
  const staffSelectOptions = computed<AppSelectOption[]>(() =>
    props.staffOptions.map((s) => ({ value: s.id, label: s.label, subLabel: s.subLabel })),
  );

  const patch = (index: number, change: Partial<ActionDraft>): void =>
    emit(
      'update:modelValue',
      props.modelValue.map((row, i) => (i === index ? { ...row, ...change } : row)),
    );

  const setDone = (index: number, done: boolean): void => {
    const { completedAt: _completedAt, ...open } = props.modelValue[index];
    emit(
      'update:modelValue',
      props.modelValue.map((row, i) =>
        i === index ? (done ? { ...open, completedAt: new Date().toISOString() } : open) : row,
      ),
    );
  };

  const add = (): void =>
    emit('update:modelValue', [
      ...props.modelValue,
      { text: '', dueDate: '', ownerId: props.defaultOwnerId },
    ]);

  const remove = (index: number): void =>
    emit(
      'update:modelValue',
      props.modelValue.filter((_, i) => i !== index),
    );
</script>
