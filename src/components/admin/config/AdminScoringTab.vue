<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3>Scoring model</h3>
        <p class="muted mt-1">
          Define how people and organisations are scored. Dimensions already used in scores are
          archived rather than deleted so history stays readable.
        </p>
      </div>
      <div v-if="canManage" class="flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" @click="addDimension('rating')">
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>Add rating</span>
        </button>
        <button type="button" class="btn-secondary" @click="addDimension('composite')">
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>Add composite</span>
        </button>
      </div>
    </div>

    <div
      v-if="errors.length"
      role="alert"
      class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
    >
      <p v-for="message in errors" :key="message">{{ message }}</p>
    </div>

    <p v-if="draft.dimensions.length === 0" class="muted">No dimensions yet.</p>
    <ScoringDimensionEditor
      v-for="dimension in draft.dimensions"
      :key="dimension.id"
      :dimension="dimension"
      :used="isUsed(dimension.id)"
      :is-used="isUsed"
      :can-manage="canManage"
      @update="updateDimension"
      @remove="removeOrArchive(dimension.id)"
    />

    <AppCard title="Influence map" description="The 2×2 shown on the Insights dashboard.">
      <div class="grid gap-3 md:grid-cols-2">
        <label :for="`${id}-x`" class="block">
          <span class="label-base">Horizontal axis</span>
          <select
            :id="`${id}-x`"
            class="input-base"
            :value="draft.map?.xDimensionId ?? ''"
            :disabled="!canManage"
            @change="setAxis('xDimensionId', ($event.target as HTMLSelectElement).value)"
          >
            <option value="">No map</option>
            <option v-for="dim in peopleDimensions" :key="dim.id" :value="dim.id">
              {{ dim.name }}
            </option>
          </select>
        </label>
        <label :for="`${id}-y`" class="block">
          <span class="label-base">Vertical axis</span>
          <select
            :id="`${id}-y`"
            class="input-base"
            :value="draft.map?.yDimensionId ?? ''"
            :disabled="!canManage"
            @change="setAxis('yDimensionId', ($event.target as HTMLSelectElement).value)"
          >
            <option value="">No map</option>
            <option v-for="dim in peopleDimensions" :key="dim.id" :value="dim.id">
              {{ dim.name }}
            </option>
          </select>
        </label>
        <template v-if="draft.map">
          <label
            v-for="(position, index) in QUADRANTS"
            :key="position"
            :for="`${id}-q${index}`"
            class="block"
          >
            <span class="label-base">{{ position }} quadrant</span>
            <input
              :id="`${id}-q${index}`"
              type="text"
              class="input-base"
              :value="draft.map.quadrantLabels[index]"
              :disabled="!canManage"
              @input="setQuadrant(index, ($event.target as HTMLInputElement).value)"
            />
          </label>
        </template>
      </div>
    </AppCard>

    <AppCard
      title="Project value"
      description="Scale used for each project’s value score in the pipeline."
    >
      <ScaleEditor
        v-model="draft.opportunityValueScale"
        label="Value scale"
        :disabled="!canManage"
      />
    </AppCard>

    <div v-if="canManage" class="flex justify-end gap-2">
      <button type="button" class="btn-secondary" :disabled="saving" @click="reset">
        Discard changes
      </button>
      <button
        type="button"
        class="btn-primary"
        :disabled="saving || errors.length > 0"
        @click="handleSave"
      >
        <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
        <span>Save scoring model</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { Plus } from 'lucide-vue-next';
  import { computed, onMounted, useId } from 'vue';
  import ScaleEditor from '@/components/admin/config/ScaleEditor.vue';
  import ScoringDimensionEditor from '@/components/admin/config/ScoringDimensionEditor.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import { useScoringModelEditor } from '@/composables/useScoringModelEditor';
  import { useCrmStore } from '@/stores/crm.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import { useToastStore } from '@/stores/toast.store';
  import type { ScoringMap } from '@/types';

  defineProps<{ canManage: boolean }>();

  const id = useId();
  const QUADRANTS = ['Top-left', 'Top-right', 'Bottom-left', 'Bottom-right'] as const;

  const {
    draft,
    errors,
    saving,
    isUsed,
    addDimension,
    updateDimension,
    removeOrArchive,
    reset,
    save,
  } = useScoringModelEditor();

  const peopleDimensions = computed(() =>
    draft.value.dimensions.filter((d) => !d.archived && d.appliesTo.includes('stakeholder')),
  );

  onMounted(() => {
    void useSettingsStore().ensureLoaded();
    void useCrmStore().ensureLoaded();
  });

  const setAxis = (axis: 'xDimensionId' | 'yDimensionId', value: string): void => {
    if (!value) {
      draft.value.map = undefined;
      return;
    }
    const current: ScoringMap = draft.value.map ?? {
      xDimensionId: value,
      yDimensionId: value,
      quadrantLabels: ['Develop', 'Prioritise', 'Monitor', 'Maintain'],
    };
    draft.value.map = { ...current, [axis]: value };
  };

  const setQuadrant = (index: number, value: string): void => {
    if (!draft.value.map) return;
    const labels = [...draft.value.map.quadrantLabels] as ScoringMap['quadrantLabels'];
    labels[index] = value;
    draft.value.map = { ...draft.value.map, quadrantLabels: labels };
  };

  const handleSave = async (): Promise<void> => {
    const result = await save();
    if (result.ok) useToastStore().success('Scoring model saved.');
  };
</script>
