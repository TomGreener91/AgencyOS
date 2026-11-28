<template>
  <div class="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
    <div class="flex flex-col gap-2 md:flex-row md:items-center">
      <label :for="`${id}-q`" class="relative block flex-1">
        <span class="sr-only">Search people</span>
        <Search
          class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
          aria-hidden="true"
        />
        <input
          :id="`${id}-q`"
          type="text"
          placeholder="Search by name, job title, email or organisation..."
          class="input-base border-none bg-transparent py-2 ps-9 pe-3 focus:bg-slate-50"
          :value="filters.q ?? ''"
          @input="emit('update', 'q', ($event.target as HTMLInputElement).value || undefined)"
        />
      </label>
      <button
        type="button"
        class="btn-secondary group"
        :aria-expanded="open"
        :aria-controls="`${id}-panel`"
        @click="open = !open"
      >
        <SlidersHorizontal class="motion-icon-wiggle h-4 w-4" aria-hidden="true" />
        <span>Filters</span>
        <span
          v-if="activeCount"
          class="rounded-full bg-blue-100 px-2 text-xs font-bold text-blue-800"
        >
          {{ activeCount }}
        </span>
      </button>
    </div>

    <div v-if="open" :id="`${id}-panel`" class="mt-3 space-y-4 border-t border-slate-100 pt-3">
      <div class="grid gap-3 md:grid-cols-3">
        <div v-if="!hideScope" class="space-y-1">
          <OrgUnitPicker
            :model-value="filters.scope"
            label="Within organisation"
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
          label="Level of relationship"
          :options="options.relationshipLevels"
          :model-value="filters.relationshipLevels ?? []"
          placeholder="Any level"
          @update:model-value="(v) => emit('update', 'relationshipLevels', v)"
        />
        <AppSearchableSelect
          label="Primary owner"
          :options="options.staff"
          :model-value="filters.ownerIds ?? []"
          placeholder="Anyone"
          @update:model-value="(v) => emit('update', 'ownerIds', v)"
        />
        <label :for="`${id}-rel`" class="block">
          <span class="label-base">Internal / external</span>
          <select
            :id="`${id}-rel`"
            class="input-base"
            :value="filters.relationship ?? ''"
            @change="
              emit(
                'update',
                'relationship',
                ($event.target as HTMLSelectElement).value || undefined,
              )
            "
          >
            <option value="">Both</option>
            <option value="internal">Internal</option>
            <option value="external">External</option>
          </select>
        </label>
        <AppSearchableSelect
          label="Level of importance"
          :options="options.importanceLevels"
          :model-value="filters.importanceLevels ?? []"
          placeholder="Any level"
          @update:model-value="(v) => emit('update', 'importanceLevels', v)"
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
      <fieldset class="flex flex-wrap gap-x-5 gap-y-2">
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
            :checked="Boolean(filters[flag.key])"
            @change="
              emit('update', flag.key, ($event.target as HTMLInputElement).checked || undefined)
            "
          />
          {{ flag.label }}
        </label>
      </fieldset>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { Search, SlidersHorizontal } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { countActiveFilters } from '@/utils/filters';
  import {
    STAKEHOLDER_FILTER_DEFAULTS,
    STAKEHOLDER_FILTER_SCHEMA,
    type StakeholderFilters,
  } from '@/utils/stakeholderFilters';

  const props = withDefaults(
    defineProps<{ filters: Partial<StakeholderFilters>; hideScope?: boolean }>(),
    { hideScope: false },
  );

  const emit = defineEmits<{
    update: [
      key: keyof StakeholderFilters,
      value: StakeholderFilters[keyof StakeholderFilters] | undefined,
    ];
  }>();

  const FLAGS: Array<{
    key: 'mainOnly' | 'overdue' | 'inactive' | 'archived';
    label: string;
  }> = [
    { key: 'mainOnly', label: 'Main contacts' },
    { key: 'overdue', label: 'Overdue next step' },
    { key: 'inactive', label: 'Not contacted recently' },
    { key: 'archived', label: 'Include archived' },
  ];

  const id = useId();
  const open = ref(false);
  const options = useCrmFilterOptions('stakeholder');

  const activeCount = computed(() =>
    countActiveFilters(
      { ...props.filters, q: undefined },
      STAKEHOLDER_FILTER_SCHEMA,
      STAKEHOLDER_FILTER_DEFAULTS,
    ),
  );
</script>
