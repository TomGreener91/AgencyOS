<template>
  <AppCard
    interactive
    padding="sm"
    :accent-color="
      unit.archived
        ? '#94a3b8'
        : unit.status === 'Priority'
          ? '#f59e0b'
          : relationship === 'internal'
            ? '#6366f1'
            : '#3b82f6'
    "
    class="group motion-lift"
    @select="open"
  >
    <div class="flex items-start gap-3">
      <div
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
        :class="
          relationship === 'internal' ? 'bg-indigo-50 text-indigo-700' : 'bg-blue-50 text-blue-700'
        "
        aria-hidden="true"
      >
        <component
          :is="getIcon(unit.parentId ? 'building' : 'building-2')"
          class="motion-icon-wiggle h-4 w-4"
        />
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-start justify-between gap-2">
          <h2 class="truncate text-sm font-semibold text-slate-900 group-hover:text-blue-700">
            {{ unit.name }}
          </h2>
          <div class="flex shrink-0 items-center gap-1">
            <AppTagIcons :tag-ids="unit.tagIds ?? []" />
            <AppBadge v-if="unit.archived" variant="neutral">Archived</AppBadge>
            <AppBadge
              v-else
              :variant="
                unit.status === 'Active'
                  ? 'success'
                  : unit.status === 'Priority'
                    ? 'warning'
                    : 'neutral'
              "
              >{{ unit.status }}</AppBadge
            >
          </div>
        </div>
        <p class="truncate text-xs text-slate-600">
          {{ sectorName ?? (unit.parentId ? 'Department or team' : 'Organisation') }}
        </p>
        <p
          v-if="showPath && parentPath"
          class="truncate text-xs text-slate-500"
          :title="parentPath"
        >
          in {{ parentPath }}
        </p>
      </div>
    </div>

    <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
      <LevelDots kind="relationship" :value="unit.relationshipLevel" />
      <LevelDots kind="importance" :value="unit.importanceLevel" />
    </div>
    <CustomFieldChips class="mt-2" entity="organisation" :values="unit.fields" :unit-id="unit.id" />

    <div class="mt-auto pt-3">
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500"
      >
        <div class="flex items-center gap-3">
          <span class="flex items-center gap-1" title="People, including sub-units">
            <Users class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            {{ counts.people }} {{ counts.people === 1 ? 'person' : 'people' }}
          </span>
          <span class="flex items-center gap-1">
            <Building class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            {{ subUnitCount }} {{ subUnitCount === 1 ? 'unit' : 'units' }}
          </span>
          <span class="flex items-center gap-1" title="Projects being pursued">
            <Target class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            {{ counts.openPipeline }} open
          </span>
        </div>
        <span class="flex shrink-0 items-center gap-1" title="Last touched">
          <Clock class="h-3 w-3 shrink-0" aria-hidden="true" />
          {{ formatRelativeDays(counts.lastTouchedAt, now) }}
        </span>
      </div>
    </div>
  </AppCard>
</template>

<script setup lang="ts">
  import { Building, Clock, Target, Users } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { useRouter } from 'vue-router';
  import CustomFieldChips from '@/components/crm/fields/CustomFieldChips.vue';
  import LevelDots from '@/components/crm/levels/LevelDots.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { getIcon } from '@/constants/icons';
  import { useConfigStore } from '@/stores/config.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Organisation } from '@/types';
  import { formatRelativeDays } from '@/utils/format';
  import {
    ancestorsOf,
    descendantIdsOf,
    resolveInherited,
    resolveRelationship,
  } from '@/utils/orgTree';

  const props = withDefaults(
    defineProps<{
      unit: Organisation;
      counts: { people: number; openPipeline: number; lastTouchedAt?: string };
      showPath?: boolean;
    }>(),
    { showPath: false },
  );

  const router = useRouter();
  const { sectors } = storeToRefs(useConfigStore());
  const { orgIndex } = storeToRefs(useCrmStore());
  const now = new Date();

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
    void router.push({ name: 'organisation-detail', params: { organisationId: props.unit.id } });
  };
</script>
