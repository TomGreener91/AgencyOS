<template>
  <AppModal
    :is-open="isOpen"
    title="Update scores"
    max-width="max-w-2xl"
    :close-on-backdrop="!saving"
    @close="emit('close')"
  >
    <form :id="formId" class="space-y-6" @submit.prevent="handleSave">
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ error }}
      </div>

      <section v-for="dim in dimensions" :key="dim.id" class="space-y-3">
        <ScoreScale
          v-if="dim.kind === 'rating'"
          v-model="values[dim.id]"
          :scale="dim.scale"
          :color="dim.color"
          :label="dim.name"
        />
        <template v-else>
          <div class="flex items-baseline justify-between gap-2">
            <h3 class="text-base">{{ dim.name }}</h3>
            <span class="text-sm font-semibold text-slate-700">
              {{ compositePreview(dim) }}
            </span>
          </div>
          <p v-if="dim.description" class="muted">{{ dim.description }}</p>
          <div
            v-for="factor in activeFactors(dim)"
            :key="factor.id"
            class="rounded-xl border border-slate-200 p-3"
          >
            <ScoreScale
              v-model="factorValues[factor.id]"
              :scale="dim.factorScale"
              :color="dim.color"
              :label="factor.name"
            />
            <div class="mt-2 flex justify-between gap-4 text-xs text-slate-600">
              <span>{{ dim.factorScale.min }} = {{ factor.lowLabel }}</span>
              <span class="text-end">{{ dim.factorScale.max }} = {{ factor.highLabel }}</span>
            </div>
          </div>
        </template>
      </section>

      <label :for="`${formId}-note`" class="block">
        <span class="label-base">Note (optional)</span>
        <textarea :id="`${formId}-note`" v-model="note" rows="2" class="input-base" />
      </label>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="emit('close')">
          Cancel
        </button>
        <button :form="formId" type="submit" class="btn-primary" :disabled="saving">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>Save scores</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId, watch } from 'vue';
  import ScoreScale from '@/components/crm/scoring/ScoreScale.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import type { CompositeDimension, ScoreSnapshot, ScoreSubject } from '@/types';
  import { createEntityId } from '@/utils/id';
  import {
    activeFactors,
    buildScoreSnapshot,
    compositeTotal,
    dimensionsFor,
    resolveTier,
  } from '@/utils/scoring';

  const props = defineProps<{
    subject: ScoreSubject;
    subjectId: string;
    latest?: ScoreSnapshot;
    isOpen: boolean;
  }>();

  const emit = defineEmits<{ close: []; saved: [snapshot: ScoreSnapshot] }>();

  const { scoringModel } = storeToRefs(useSettingsStore());
  const crmStore = useCrmStore();
  const formId = useId();
  const values = ref<Record<string, number | undefined>>({});
  const factorValues = ref<Record<string, number | undefined>>({});
  const note = ref('');
  const saving = ref(false);
  const error = ref<string | null>(null);

  const dimensions = computed(() => dimensionsFor(scoringModel.value, props.subject));

  watch(
    () => props.isOpen,
    (open) => {
      if (!open) return;
      values.value = { ...(props.latest?.values ?? {}) };
      factorValues.value = { ...(props.latest?.factorValues ?? {}) };
      note.value = '';
      error.value = null;
    },
    { immediate: true },
  );

  const defined = (record: Record<string, number | undefined>): Record<string, number> =>
    Object.fromEntries(
      Object.entries(record).filter((entry): entry is [string, number] => entry[1] !== undefined),
    );

  const compositePreview = (dim: CompositeDimension): string => {
    const total = compositeTotal(dim, defined(factorValues.value));
    if (total === undefined) return 'Score every factor to see the total';
    const tier = resolveTier(dim, total);
    return tier ? `${total} · ${tier.name}` : String(total);
  };

  const handleSave = async (): Promise<void> => {
    const model = scoringModel.value;
    const staffId = useAuthStore().currentUser?.id;
    if (!model || !staffId) {
      error.value = 'Scoring is not available right now.';
      return;
    }
    const input = { values: defined(values.value), factorValues: defined(factorValues.value) };
    if (!Object.keys(input.values).length && !Object.keys(input.factorValues).length) {
      error.value = 'Give at least one score before saving.';
      return;
    }
    const snapshot = buildScoreSnapshot(
      model,
      props.subject,
      { ...input, note: note.value },
      { id: createEntityId('scr'), scoredAt: new Date().toISOString(), scoredBy: staffId },
    );
    saving.value = true;
    const result = await crmStore.rescore(props.subject, props.subjectId, snapshot);
    saving.value = false;
    if (!result.ok) {
      error.value = result.error ?? 'Unable to save scores.';
      return;
    }
    emit('saved', snapshot);
    emit('close');
  };
</script>
