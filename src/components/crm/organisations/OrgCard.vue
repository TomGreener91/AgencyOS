<template>
  <AppCard interactive class="group motion-lift" @select="open">
    <div class="mb-4 flex items-start justify-between gap-3">
      <div
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
        :class="
          relationship === 'internal' ? 'bg-indigo-50 text-indigo-700' : 'bg-blue-50 text-blue-700'
        "
        aria-hidden="true"
      >
        <component
          :is="getIcon(unitType?.icon ?? 'building-2')"
          class="motion-icon-wiggle h-5 w-5"
        />
      </div>
      <div class="flex items-center gap-1.5">
        <AppTagIcons :tag-ids="unit.tagIds ?? []" />
        <AppBadge v-if="unit.archived" variant="neutral">Archived</AppBadge>
        <AppBadge v-else :variant="unit.status === 'Active' ? 'success' : 'neutral'">{{
          unit.status
        }}</AppBadge>
      </div>
    </div>

    <h2 class="truncate text-lg font-bold text-slate-900 group-hover:text-blue-700">
      {{ unit.name }}
    </h2>
    <p class="mt-1 truncate text-xs font-medium text-slate-600">
      {{ [unitType?.name, sectorName].filter(Boolean).join(' • ') || 'Organisation' }}
    </p>
    <p
      v-if="showPath && parentPath"
      class="mt-0.5 truncate text-xs text-slate-500"
      :title="parentPath"
    >
      in {{ parentPath }}
    </p>

    <div class="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
      <span class="flex items-center gap-1.5" :title="'People, including sub-units'">
        <Users class="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
        {{ counts.people }} people
      </span>
      <span class="flex items-center gap-1.5">
        <Building class="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
        {{ subUnitCount }} {{ subUnitCount === 1 ? 'unit' : 'units' }}
      </span>
      <span class="flex items-center gap-1.5" :title="'Open opportunities'">
        <Target class="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
        {{ counts.openOpportunities }} open
      </span>
    </div>
    <p class="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
      <Clock class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Last touched: {{ formatRelativeDays(counts.lastTouchedAt, now) }}
    </p>
  </AppCard>
</template>

<script setup lang="ts">
  import { Building, Clock, Target, Users } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { useRouter } from 'vue-router';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { getIcon } from '@/constants/icons';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useConfigStore } from '@/stores/config.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Client } from '@/types';
  import { formatRelativeDays } from '@/utils/format';
  import {
    ancestorsOf,
    descendantIdsOf,
    resolveInherited,
    resolveRelationship,
  } from '@/utils/orgTree';

  const props = withDefaults(
    defineProps<{
      unit: Client;
      counts: { people: number; openOpportunities: number; lastTouchedAt?: string };
      showPath?: boolean;
    }>(),
    { showPath: false },
  );

  const router = useRouter();
  const configLists = useConfigListsStore();
  const { sectors } = storeToRefs(useConfigStore());
  const { orgIndex } = storeToRefs(useCrmStore());
  const now = new Date();

  const unitType = computed(() =>
    props.unit.unitTypeId
      ? configLists.lookup('organisationUnitTypes').get(props.unit.unitTypeId)
      : undefined,
  );
  const relationship = computed(() => resolveRelationship(props.unit.id, orgIndex.value));
  const sectorName = computed(() => {
    const { value } = resolveInherited(props.unit.id, 'sectorId', orgIndex.value);
    return sectors.value.find((s) => s.id === value)?.name;
  });
  const parentPath = computed(() =>
    ancestorsOf(props.unit.id, orgIndex.value)
      .map((a) => a.name)
      .join(' › '),
  );
  const subUnitCount = computed(() => descendantIdsOf(props.unit.id, orgIndex.value).size - 1);

  const open = (): void => {
    void router.push({ name: 'client-detail', params: { clientId: props.unit.id } });
  };
</script>
