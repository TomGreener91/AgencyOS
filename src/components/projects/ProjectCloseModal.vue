<template>
  <AppModal :is-open="isOpen" title="Close Project" :dirty="dirty" @close="emit('close')">
    <form :id="formId" class="space-y-4" @submit.prevent="submit">
      <p class="muted text-sm">
        Record how this project ended. Won work counts towards Won in Insights; lost and cancelled
        work counts against the win rate.
      </p>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AppSearchableSelect
          label="Outcome"
          placeholder="Select outcome..."
          :options="OUTCOME_OPTIONS"
          :model-value="outcome ? [outcome] : []"
          :multi="false"
          @update:model-value="(ids) => (outcome = (ids[0] as ProjectClosureType) ?? null)"
        />

        <AppSearchableSelect
          v-if="outcome && takesLostReason(outcome)"
          label="Reason Category"
          placeholder="Select reason..."
          :options="LOST_REASON_OPTIONS"
          :model-value="category ? [category] : []"
          :multi="false"
          @update:model-value="(ids) => (category = ids[0] ?? '')"
        />
      </div>

      <label :for="detailsId" class="block">
        <span class="label-base">{{ outcome === 'Won' ? 'Summary' : 'Details / Notes' }}</span>
        <input
          :id="detailsId"
          v-model="details"
          type="text"
          placeholder="Add closeout context..."
          class="input-base bg-white"
        />
      </label>
    </form>

    <template #footer="{ requestClose }">
      <div class="flex justify-end gap-2">
        <AppButton variant="secondary" :disabled="processing" @click="requestClose">
          Cancel
        </AppButton>
        <AppButton
          variant="primary"
          type="submit"
          :form="formId"
          :disabled="!outcome || processing"
        >
          Close Project
        </AppButton>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { ref, useId, watch } from 'vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import type { ProjectClosureType } from '@/types';
  import {
    formatClosureReason,
    LOST_REASON_OPTIONS,
    OUTCOME_OPTIONS,
    takesLostReason,
  } from '@/utils/closure';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

  const props = defineProps<{
    isOpen: boolean;
    processing: boolean;
  }>();

  const emit = defineEmits<{
    close: [];
    confirm: [type: ProjectClosureType, reason: string];
  }>();

  const formId = useId();
  const detailsId = useId();
  const outcome = ref<ProjectClosureType | null>(null);
  const category = ref('');
  const details = ref('');
  const { dirty } = useUnsavedChanges(
    () => props.isOpen,
    () => [outcome.value, category.value, details.value],
  );

  watch(
    () => props.isOpen,
    (open) => {
      if (!open) return;
      outcome.value = null;
      category.value = '';
      details.value = '';
    },
  );

  const submit = (): void => {
    if (!outcome.value) return;
    emit(
      'confirm',
      outcome.value,
      formatClosureReason(outcome.value, category.value, details.value),
    );
  };
</script>
