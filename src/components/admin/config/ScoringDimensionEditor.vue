<template>
  <AppCard>
    <div class="space-y-4" :class="dimension.archived ? 'opacity-70' : ''">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-center gap-2">
          <AppBadge variant="info">{{
            dimension.kind === 'rating' ? 'Rating' : 'Composite'
          }}</AppBadge>
          <AppBadge v-if="dimension.archived" variant="neutral">Archived</AppBadge>
        </div>
        <button v-if="canManage" type="button" class="btn-ghost" @click="emit('remove')">
          <component
            :is="used ? (dimension.archived ? ArchiveRestore : Archive) : Trash2"
            class="h-4 w-4"
            aria-hidden="true"
          />
          <span>{{ used ? (dimension.archived ? 'Restore' : 'Archive') : 'Remove' }}</span>
        </button>
      </div>

      <div class="grid gap-3 md:grid-cols-2">
        <label :for="`${id}-name`" class="block">
          <span class="label-base">Name</span>
          <input
            :id="`${id}-name`"
            type="text"
            class="input-base"
            :value="dimension.name"
            :disabled="!canManage"
            @input="patch({ name: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label :for="`${id}-desc`" class="block">
          <span class="label-base">Description</span>
          <input
            :id="`${id}-desc`"
            type="text"
            class="input-base"
            :value="dimension.description ?? ''"
            :disabled="!canManage"
            @input="patch({ description: ($event.target as HTMLInputElement).value })"
          />
        </label>
      </div>

      <fieldset>
        <legend class="label-base">Applies to</legend>
        <div class="flex gap-4">
          <label
            v-for="opt in SUBJECTS"
            :key="opt.value"
            :for="`${id}-${opt.value}`"
            class="flex items-center gap-2 text-sm text-slate-700"
          >
            <input
              :id="`${id}-${opt.value}`"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300"
              :checked="dimension.appliesTo.includes(opt.value)"
              :disabled="!canManage"
              @change="toggleSubject(opt.value)"
            />
            {{ opt.label }}
          </label>
        </div>
      </fieldset>

      <AppColorPicker
        :model-value="dimension.color"
        @update:model-value="(c) => c && patch({ color: c })"
      />

      <ScaleEditor
        v-if="dimension.kind === 'rating'"
        :model-value="dimension.scale"
        label="Scale"
        :disabled="!canManage"
        @update:model-value="(scale) => patch({ scale })"
      />

      <template v-else>
        <ScaleEditor
          :model-value="dimension.factorScale"
          label="Each factor is scored on"
          :disabled="!canManage"
          @update:model-value="(factorScale) => patch({ factorScale })"
        />

        <fieldset class="space-y-2">
          <legend class="label-base">Factors (total = sum of active factors)</legend>
          <div
            v-for="factor in dimension.factors"
            :key="factor.id"
            class="grid gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-[1fr_1fr_1fr_auto]"
            :class="factor.archived ? 'opacity-60' : ''"
          >
            <input
              type="text"
              class="input-base"
              :aria-label="`Factor name`"
              placeholder="Name"
              :value="factor.name"
              :disabled="!canManage"
              @input="updateFactor(factor.id, { name: ($event.target as HTMLInputElement).value })"
            />
            <input
              type="text"
              class="input-base"
              :aria-label="`${factor.name} lowest meaning`"
              placeholder="Lowest means…"
              :value="factor.lowLabel"
              :disabled="!canManage"
              @input="
                updateFactor(factor.id, { lowLabel: ($event.target as HTMLInputElement).value })
              "
            />
            <input
              type="text"
              class="input-base"
              :aria-label="`${factor.name} highest meaning`"
              placeholder="Highest means…"
              :value="factor.highLabel"
              :disabled="!canManage"
              @input="
                updateFactor(factor.id, { highLabel: ($event.target as HTMLInputElement).value })
              "
            />
            <button
              v-if="canManage"
              type="button"
              class="btn-ghost"
              :aria-label="`Remove or archive ${factor.name}`"
              @click="removeFactor(factor.id)"
            >
              <component
                :is="isUsed(factor.id) ? (factor.archived ? ArchiveRestore : Archive) : Trash2"
                class="h-4 w-4"
                aria-hidden="true"
              />
            </button>
          </div>
          <button v-if="canManage" type="button" class="btn-secondary" @click="addFactor">
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Add factor</span>
          </button>
        </fieldset>

        <fieldset class="space-y-2">
          <legend class="label-base">Tiers (highest matching minimum total wins)</legend>
          <div
            v-for="tier in dimension.tiers"
            :key="tier.id"
            class="grid items-end gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-[1fr_8rem_auto]"
          >
            <input
              type="text"
              class="input-base"
              aria-label="Tier name"
              placeholder="Tier name"
              :value="tier.name"
              :disabled="!canManage"
              @input="updateTier(tier.id, { name: ($event.target as HTMLInputElement).value })"
            />
            <input
              type="number"
              class="input-base"
              :aria-label="`${tier.name} minimum total`"
              :value="tier.minTotal"
              :disabled="!canManage"
              @input="
                updateTier(tier.id, { minTotal: Number(($event.target as HTMLInputElement).value) })
              "
            />
            <button
              v-if="canManage"
              type="button"
              class="btn-ghost"
              :aria-label="`Remove ${tier.name}`"
              @click="removeTier(tier.id)"
            >
              <Trash2 class="h-4 w-4" aria-hidden="true" />
            </button>
            <div class="md:col-span-3">
              <AppColorPicker
                :model-value="tier.color"
                :label="`${tier.name || 'Tier'} colour`"
                @update:model-value="(c) => c && updateTier(tier.id, { color: c })"
              />
            </div>
          </div>
          <button v-if="canManage" type="button" class="btn-secondary" @click="addTier">
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Add tier</span>
          </button>
        </fieldset>
      </template>
    </div>
  </AppCard>
</template>

<script setup lang="ts">
  import { Archive, ArchiveRestore, Plus, Trash2 } from 'lucide-vue-next';
  import { useId } from 'vue';
  import ScaleEditor from '@/components/admin/config/ScaleEditor.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppColorPicker from '@/components/shared/ui/AppColorPicker.vue';
  import type {
    CompositeDimension,
    RatingDimension,
    ScoreDimension,
    ScoreFactor,
    ScoreSubject,
    ScoreTier,
  } from '@/types';
  import { createEntityId } from '@/utils/id';

  const props = defineProps<{
    dimension: ScoreDimension;
    used: boolean;
    canManage: boolean;
    isUsed: (id: string) => boolean;
  }>();

  const emit = defineEmits<{ update: [dimension: ScoreDimension]; remove: [] }>();

  const id = useId();
  const SUBJECTS: { value: ScoreSubject; label: string }[] = [
    { value: 'stakeholder', label: 'People' },
    { value: 'organisation', label: 'Organisations' },
  ];

  const patch = (changes: Partial<RatingDimension> | Partial<CompositeDimension>): void =>
    emit('update', { ...props.dimension, ...changes } as ScoreDimension);

  const toggleSubject = (subject: ScoreSubject): void => {
    const current = props.dimension.appliesTo;
    patch({
      appliesTo: current.includes(subject)
        ? current.filter((s) => s !== subject)
        : [...current, subject],
    });
  };

  const composite = (): CompositeDimension => props.dimension as CompositeDimension;

  const setFactors = (factors: ScoreFactor[]): void => patch({ factors });
  const setTiers = (tiers: ScoreTier[]): void => patch({ tiers });

  const updateFactor = (factorId: string, changes: Partial<ScoreFactor>): void =>
    setFactors(composite().factors.map((f) => (f.id === factorId ? { ...f, ...changes } : f)));

  const addFactor = (): void =>
    setFactors([
      ...composite().factors,
      { id: createEntityId('fac'), name: '', lowLabel: '', highLabel: '' },
    ]);

  const removeFactor = (factorId: string): void => {
    if (props.isUsed(factorId)) {
      const factor = composite().factors.find((f) => f.id === factorId);
      updateFactor(factorId, { archived: !factor?.archived });
      return;
    }
    setFactors(composite().factors.filter((f) => f.id !== factorId));
  };

  const updateTier = (tierId: string, changes: Partial<ScoreTier>): void =>
    setTiers(composite().tiers.map((t) => (t.id === tierId ? { ...t, ...changes } : t)));

  const addTier = (): void =>
    setTiers([
      ...composite().tiers,
      { id: createEntityId('tier'), name: '', minTotal: 0, color: 'gray' },
    ]);

  const removeTier = (tierId: string): void =>
    setTiers(composite().tiers.filter((t) => t.id !== tierId));
</script>
