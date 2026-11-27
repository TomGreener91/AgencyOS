<template>
  <div class="card-surface space-y-3 p-3">
    <div class="grid gap-3 md:grid-cols-[2fr_2fr_1fr_1fr]">
      <label :for="`${id}-q`" class="relative block">
        <span class="sr-only">Search people</span>
        <Search
          class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
          aria-hidden="true"
        />
        <input
          :id="`${id}-q`"
          type="search"
          class="input-base ps-9"
          placeholder="Name, title, email or organisation…"
          :value="filters.q ?? ''"
          @input="emit('update', 'q', ($event.target as HTMLInputElement).value || undefined)"
        />
      </label>
      <div v-if="!hideScope" class="space-y-1">
        <OrgUnitPicker
          :model-value="filters.scope"
          label="Within"
          placeholder="Any organisation"
          @update:model-value="(v) => emit('update', 'scope', v)"
        />
        <label
          v-if="filters.scope"
          :for="`${id}-sub`"
          class="flex items-center gap-2 text-xs text-slate-600"
        >
          <input
            :id="`${id}-sub`"
            type="checkbox"
            class="h-3.5 w-3.5 rounded border-slate-300"
            :checked="filters.subUnits !== false"
            @change="emit('update', 'subUnits', ($event.target as HTMLInputElement).checked)"
          />
          Include sub-units
        </label>
      </div>
      <AppSearchableSelect
        label="Stage"
        :options="options.stages"
        :model-value="filters.stageIds ?? []"
        placeholder="Any stage"
        @update:model-value="(v) => emit('update', 'stageIds', v)"
      />
      <AppSearchableSelect
        label="Owner"
        :options="options.staff"
        :model-value="filters.ownerIds ?? []"
        placeholder="Anyone"
        @update:model-value="(v) => emit('update', 'ownerIds', v)"
      />
    </div>

    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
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
          :checked="Boolean(filters[flag.key])"
          @change="
            emit('update', flag.key, ($event.target as HTMLInputElement).checked || undefined)
          "
        />
        {{ flag.label }}
      </label>
      <button
        type="button"
        class="btn-ghost ms-auto"
        :aria-expanded="moreOpen"
        @click="moreOpen = !moreOpen"
      >
        <SlidersHorizontal class="h-4 w-4" aria-hidden="true" />
        <span>More filters</span>
        <ChevronRight class="motion-chevron h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
      </button>
    </div>

    <div v-if="moreOpen" class="grid gap-3 border-t border-slate-100 pt-3 md:grid-cols-3">
      <label :for="`${id}-rel`" class="block">
        <span class="label-base">Internal / external</span>
        <select
          :id="`${id}-rel`"
          class="input-base"
          :value="filters.relationship ?? ''"
          @change="
            emit('update', 'relationship', ($event.target as HTMLSelectElement).value || undefined)
          "
        >
          <option value="">Both</option>
          <option value="internal">Internal</option>
          <option value="external">External</option>
        </select>
      </label>
      <AppSearchableSelect
        label="Tier"
        :options="options.tiers"
        :model-value="filters.tierIds ?? []"
        placeholder="Any tier"
        @update:model-value="(v) => emit('update', 'tierIds', v)"
      />
      <AppSearchableSelect
        label="Tags"
        :options="options.tags"
        :model-value="filters.tagIds ?? []"
        placeholder="Any tag"
        @update:model-value="(v) => emit('update', 'tagIds', v)"
      />
      <AppSearchableSelect
        label="Archetype"
        :options="options.archetypes"
        :model-value="filters.archetypeIds ?? []"
        placeholder="Any"
        @update:model-value="(v) => emit('update', 'archetypeIds', v)"
      />
      <AppSearchableSelect
        label="Leadership level"
        :options="options.levels"
        :model-value="filters.leadershipLevelIds ?? []"
        placeholder="Any"
        @update:model-value="(v) => emit('update', 'leadershipLevelIds', v)"
      />
      <AppSearchableSelect
        label="Market"
        :options="options.markets"
        :model-value="filters.marketIds ?? []"
        placeholder="Any"
        @update:model-value="(v) => emit('update', 'marketIds', v)"
      />
      <AppSearchableSelect
        label="Sector"
        :options="options.sectors"
        :model-value="filters.sectorIds ?? []"
        placeholder="Any"
        @update:model-value="(v) => emit('update', 'sectorIds', v)"
      />
      <AppSearchableSelect
        label="Region"
        :options="options.regions"
        :model-value="filters.regionIds ?? []"
        placeholder="Any"
        @update:model-value="(v) => emit('update', 'regionIds', v)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ChevronRight, Search, SlidersHorizontal } from 'lucide-vue-next';
  import { ref, useId } from 'vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import type { StakeholderFilters } from '@/utils/stakeholderFilters';

  withDefaults(defineProps<{ filters: Partial<StakeholderFilters>; hideScope?: boolean }>(), {
    hideScope: false,
  });

  const emit = defineEmits<{
    update: [
      key: keyof StakeholderFilters,
      value: StakeholderFilters[keyof StakeholderFilters] | undefined,
    ];
  }>();

  const FLAGS: Array<{
    key: 'mainOnly' | 'overdue' | 'inactive' | 'rescore' | 'archived';
    label: string;
  }> = [
    { key: 'mainOnly', label: 'Main contacts' },
    { key: 'overdue', label: 'Overdue next step' },
    { key: 'inactive', label: 'Inactive' },
    { key: 'rescore', label: 'Needs rescoring' },
    { key: 'archived', label: 'Show archived' },
  ];

  const id = useId();
  const moreOpen = ref(false);
  const options = useCrmFilterOptions('stakeholder');
</script>
