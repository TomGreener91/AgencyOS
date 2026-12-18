<template>
  <AppCard
    interactive
    padding="sm"
    :accent-color="accentColor"
    class="group motion-lift"
    :class="{ 'opacity-60': unit.archived }"
    @select="open"
  >
    <div class="flex items-start gap-3">
      <div
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset"
        :class="
          relationship === 'internal'
            ? 'bg-indigo-50 text-indigo-700 ring-indigo-100'
            : 'bg-blue-50 text-blue-700 ring-blue-100'
        "
        aria-hidden="true"
      >
        <component
          :is="getIcon(unit.parentId ? 'building' : 'building-2')"
          class="motion-icon-wiggle h-5 w-5"
        />
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-start justify-between gap-2">
          <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <h2 class="truncate text-base font-semibold text-slate-900 group-hover:text-blue-700">
              {{ unit.name }}
            </h2>
            <AppBadge v-if="unit.archived" variant="neutral">Archived</AppBadge>
            <AppBadge v-else :variant="statusVariant">
              <span class="me-1.5 h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
              {{ unit.status }}
            </AppBadge>
          </div>
          <AppTagIcons
            class="shrink-0"
            :tag-ids="unit.tagIds ?? []"
            size="md"
            shape="square"
            :max="4"
            :extra="fieldChips(unit.fields, unit.id)"
          />
        </div>
        <p class="truncate text-sm text-slate-600">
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

    <LevelSummary
      class="mt-3"
      :relationship="unit.relationshipLevel"
      :importance="unit.importanceLevel"
    />

    <p class="mt-3 flex items-center gap-1.5 text-xs text-slate-600">
      <Users class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      <span class="truncate">
        <span title="People, including sub-units">
          {{ counts.people }} {{ counts.people === 1 ? 'person' : 'people' }}
        </span>
        · {{ subUnitCount }} {{ subUnitCount === 1 ? 'unit' : 'units' }}
        <template v-if="features.isEnabled('crm.organisations.openPipelineCount')">
          · <span title="Projects being pursued">{{ counts.openPipeline }} open</span>
        </template>
      </span>
    </p>

    <CardStatusFooter
      :icon="checkInDue ? CircleAlert : Clock"
      :tone="checkInDue && !unit.archived ? 'warning' : 'neutral'"
      :label="topAlert?.tagName"
      :label-tone="topAlert?.level === 'danger' ? 'danger' : 'warning'"
    >
      Last activity: {{ formatRelativeDays(counts.lastTouchedAt, now) }}
      <template v-if="checkInDue && !unit.archived"> · Check-in due</template>
    </CardStatusFooter>
  </AppCard>
</template>

<script setup lang="ts">
  import { CircleAlert, Clock, Users } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { useRouter } from 'vue-router';
  import CardStatusFooter from '@/components/crm/cards/CardStatusFooter.vue';
  import LevelSummary from '@/components/crm/levels/LevelSummary.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useCardFieldChips } from '@/composables/useCardFieldChips';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import { useTagContext } from '@/composables/useTagContext';
  import { getIcon } from '@/constants/icons';
  import { useConfigStore } from '@/stores/config.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import type { Organisation } from '@/types';
  import { CARD_ACCENT, isOrgCheckInDue } from '@/utils/cardStatus';
  import { formatRelativeDays } from '@/utils/format';
  import {
    ancestorsOf,
    descendantIdsOf,
    resolveInherited,
    resolveRelationship,
  } from '@/utils/orgTree';
  import { collectTagAlerts } from '@/utils/tags';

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
  const features = useFeaturesStore();
  const { crm } = useCrmSettings();
  const tagContext = useTagContext();
  const fieldChips = useCardFieldChips('organisation');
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

  const statusVariant = computed(() =>
    props.unit.status === 'Active'
      ? 'success'
      : props.unit.status === 'Priority'
        ? 'warning'
        : 'neutral',
  );
  const checkInDue = computed(() => isOrgCheckInDue(props.counts.lastTouchedAt, crm.value, now));
  const topAlert = computed(() =>
    collectTagAlerts(props.unit.tagIds ?? [], tagContext.value).find(
      (alert) => alert.level === 'danger' || alert.level === 'warning',
    ),
  );
  const accentColor = computed(() => {
    if (props.unit.archived) return CARD_ACCENT.muted;
    if (topAlert.value?.level === 'danger') return CARD_ACCENT.danger;
    if (checkInDue.value || topAlert.value) return CARD_ACCENT.warning;
    return CARD_ACCENT.success;
  });

  const open = (): void => {
    void router.push({ name: 'organisation-detail', params: { organisationId: props.unit.id } });
  };
</script>
