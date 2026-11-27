<template>
  <AppCard title="Scores">
    <p v-if="dimensions.length === 0" class="muted">
      No scoring set up — configure it in Admin › Scoring.
    </p>
    <div v-else class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm text-slate-600">
          Last scored:
          <span class="font-semibold text-slate-800">{{ lastScoredLabel }}</span>
        </p>
        <div class="flex items-center gap-2">
          <AppBadge v-if="rescoreDue" variant="warning">Needs rescoring</AppBadge>
          <button v-if="editable" type="button" class="btn-secondary group" @click="isOpen = true">
            <RefreshCw class="motion-icon-wiggle h-4 w-4" aria-hidden="true" />
            <span>Rescore</span>
          </button>
        </div>
      </div>

      <template v-for="dim in dimensions" :key="dim.id">
        <ScoreScale
          v-if="dim.kind === 'rating'"
          :model-value="latest?.values[dim.id]"
          :scale="dim.scale"
          :color="dim.color"
          :label="dim.name"
          readonly
        />
        <div v-else class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm font-semibold text-slate-800">{{ dim.name }}</p>
          <div class="flex items-center gap-2">
            <span class="text-lg font-bold text-slate-900">
              {{ latest?.totals[dim.id] ?? '—' }}
            </span>
            <span
              v-if="tierFor(dim)"
              class="tag-chip"
              :class="[
                UI_COLOR_MAP[tierFor(dim)!.color].bg,
                UI_COLOR_MAP[tierFor(dim)!.color].text,
              ]"
            >
              {{ tierFor(dim)!.name }}
            </span>
            <AppBadge v-else variant="neutral">Unscored</AppBadge>
          </div>
        </div>
      </template>

      <div class="border-t border-slate-100 pt-3">
        <button
          type="button"
          class="btn-ghost -ms-3"
          :aria-expanded="history.open"
          @click="history.toggle"
        >
          <ChevronRight class="motion-chevron h-4 w-4" aria-hidden="true" />
          <span>Score history</span>
        </button>
        <AppLoader v-if="history.open && history.loading" :size="16" label="Loading history" />
        <ol v-else-if="history.open" class="mt-2 space-y-2">
          <li v-if="history.history.length === 0" class="muted">No earlier scores.</li>
          <li
            v-for="entry in history.history"
            :key="entry.id"
            class="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"
          >
            <span class="font-medium text-slate-800">{{ formatDate(entry.scoredAt) }}</span>
            <span class="text-slate-600">{{ summarise(entry) }}</span>
          </li>
        </ol>
      </div>
    </div>

    <RescoreModal
      :is-open="isOpen"
      :subject="subject"
      :subject-id="subjectId"
      :latest="latest"
      @close="isOpen = false"
      @saved="history.reloadIfOpen"
    />
  </AppCard>
</template>

<script setup lang="ts">
  import { ChevronRight, RefreshCw } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, reactive, ref } from 'vue';
  import RescoreModal from '@/components/crm/scoring/RescoreModal.vue';
  import ScoreScale from '@/components/crm/scoring/ScoreScale.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useScoreHistory } from '@/composables/useScoreHistory';
  import { useSettingsStore } from '@/stores/settings.store';
  import type { CompositeDimension, ScoreSnapshot, ScoreSubject, ScoreTier } from '@/types';
  import { formatDate, formatRelativeDays } from '@/utils/format';
  import { dimensionsFor, isRescoreDue } from '@/utils/scoring';

  const props = withDefaults(
    defineProps<{
      subject: ScoreSubject;
      subjectId: string;
      latest?: ScoreSnapshot;
      editable?: boolean;
    }>(),
    { latest: undefined, editable: true },
  );

  const { scoringModel, crm } = storeToRefs(useSettingsStore());
  const isOpen = ref(false);
  const history = reactive(
    useScoreHistory(
      () => props.subject,
      () => props.subjectId,
    ),
  );

  const dimensions = computed(() => dimensionsFor(scoringModel.value, props.subject));
  const lastScoredLabel = computed(() => formatRelativeDays(props.latest?.scoredAt, new Date()));
  const rescoreDue = computed(() =>
    isRescoreDue(props.latest, crm.value.rescoreAfterDays, new Date()),
  );

  const tierFor = (dim: CompositeDimension): ScoreTier | undefined =>
    dim.tiers.find((tier) => tier.id === props.latest?.tierIds[dim.id]);

  const summarise = (entry: ScoreSnapshot): string =>
    dimensions.value
      .map((dim) => {
        const value = dim.kind === 'rating' ? entry.values[dim.id] : entry.totals[dim.id];
        return value === undefined ? null : `${dim.name} ${value}`;
      })
      .filter(Boolean)
      .join(' · ') || 'No values';
</script>
