<template>
  <div class="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-2xs">
    <div class="flex flex-col gap-2 md:flex-row md:items-center">
      <label :for="`${id}-q`" class="relative block flex-1">
        <span class="sr-only">Search people</span>
        <Search
          class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          :id="`${id}-q`"
          type="text"
          placeholder="Search by name, job title, email or organisation..."
          class="input-base border-0 bg-transparent py-1.5 ps-9 pe-3 shadow-none focus:bg-slate-50 focus:ring-0"
          :value="filters.q ?? ''"
          @input="emit('update', 'q', ($event.target as HTMLInputElement).value || undefined)"
        />
      </label>
      <AppButton
        variant="secondary"
        size="sm"
        class="group"
        :aria-expanded="open"
        :aria-controls="`${id}-panel`"
        @click="open = !open"
      >
        <SlidersHorizontal class="motion-icon-wiggle h-3.5 w-3.5" aria-hidden="true" />
        <span>Filters</span>
        <span
          v-if="activeCount"
          class="rounded-full bg-blue-100 px-1.5 text-xs font-bold text-blue-800"
        >
          {{ activeCount }}
        </span>
      </AppButton>
    </div>

    <AppFilterPanel
      v-if="open"
      :id="`${id}-panel`"
      class="mt-3 space-y-4 border-t border-slate-100 pt-3"
      :can-clear="activeCount > 0"
      @clear="emit('clear')"
    >
      <div class="grid grid-cols-2 gap-x-2 gap-y-3 md:grid-cols-3 md:gap-x-3">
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
        <AppSelect
          :id="`${id}-rel`"
          label="Internal / external"
          placeholder="Both"
          :options="RELATIONSHIP_OPTIONS"
          :model-value="filters.relationship ?? ''"
          @update:model-value="(v) => emit('update', 'relationship', v || undefined)"
        />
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
        <CustomFieldFilters
          entity="person"
          :model-value="parseFieldFilters(filters.fields)"
          @update:model-value="(v) => emit('update', 'fields', serializeFieldFilters(v))"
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
    </AppFilterPanel>
  </div>
</template>

<script setup lang="ts">
  import { Search, SlidersHorizontal } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import CustomFieldFilters from '@/components/crm/fields/CustomFieldFilters.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppFilterPanel from '@/components/shared/ui/AppFilterPanel.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { parseFieldFilters, serializeFieldFilters } from '@/utils/customFields';
  import { countActiveFilters } from '@/utils/filters';
  import {
    PERSON_FILTER_DEFAULTS,
    PERSON_FILTER_SCHEMA,
    type PersonFilters,
  } from '@/utils/personFilters';

  const props = withDefaults(
    defineProps<{ filters: Partial<PersonFilters>; hideScope?: boolean }>(),
    { hideScope: false },
  );

  const emit = defineEmits<{
    update: [key: keyof PersonFilters, value: PersonFilters[keyof PersonFilters] | undefined];
    clear: [];
  }>();

  const RELATIONSHIP_OPTIONS: AppSelectOption[] = [
    { value: 'internal', label: 'Internal' },
    { value: 'external', label: 'External' },
  ];

  const FLAGS: Array<{
    key: 'mainOnly' | 'overdue' | 'inactive' | 'archived';
    label: string;
  }> = [
    { key: 'mainOnly', label: 'Main contacts' },
    { key: 'overdue', label: 'Overdue action' },
    { key: 'inactive', label: 'Not contacted recently' },
    { key: 'archived', label: 'Include archived' },
  ];

  const id = useId();
  const open = ref(false);
  const options = useCrmFilterOptions('person');

  const activeCount = computed(() =>
    countActiveFilters(
      { ...props.filters, q: undefined },
      PERSON_FILTER_SCHEMA,
      PERSON_FILTER_DEFAULTS,
    ),
  );
</script>
