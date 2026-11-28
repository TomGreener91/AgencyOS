<template>
  <p
    v-if="stakeholders.length === 0"
    class="muted rounded-xl border border-dashed border-slate-300 p-6 text-center"
  >
    {{ emptyText }}
  </p>
  <div v-else class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
    <AppCard
      v-for="person in stakeholders"
      :key="person.id"
      interactive
      class="group motion-lift"
      :class="{ 'opacity-60': person.archived }"
      @select="open(person)"
    >
      <div class="mb-4 flex items-start justify-between gap-3">
        <div
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-700"
          aria-hidden="true"
        >
          {{ initials(person.fullName) }}
        </div>
        <div class="flex items-center gap-1.5">
          <Star
            v-if="person.isMainContact"
            class="motion-icon-pop h-4 w-4 fill-amber-400 text-amber-500"
            aria-label="Main contact"
          />
          <AppTagIcons :tag-ids="person.tagIds" />
          <AppBadge v-if="person.archived" variant="neutral">Archived</AppBadge>
        </div>
      </div>

      <h2 class="truncate text-lg font-bold text-slate-900 group-hover:text-blue-700">
        {{ person.fullName }}
      </h2>
      <p class="mt-1 truncate text-xs font-medium text-slate-600">
        {{ person.jobTitle || 'No job title' }}
      </p>
      <p class="mt-0.5 truncate text-xs text-slate-500" :title="unitPath(person)">
        {{ unitPath(person) }}
      </p>
      <CustomFieldChips class="mt-2" entity="stakeholder" :values="person.fields" />

      <div
        class="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600"
      >
        <LevelDots kind="relationship" :value="person.relationshipLevel" />
        <LevelDots kind="importance" :value="person.importanceLevel" />
        <span class="col-span-2 flex min-w-0 items-center gap-1.5" title="Primary owner">
          <UserRound class="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
          <span class="truncate">{{ staffName(person.ownerId) ?? 'Unassigned' }}</span>
        </span>
      </div>
      <div class="mt-2 flex items-center justify-between gap-2 text-xs">
        <RecencyIndicator :stakeholder="person" />
        <span
          v-if="person.nextStepDueAt"
          :class="
            isOverdue(person.nextStepDueAt, now) ? 'font-semibold text-red-700' : 'text-slate-600'
          "
        >
          Next: {{ formatDate(person.nextStepDueAt, { withYear: false }) }}
        </span>
      </div>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
  import { Star, UserRound } from 'lucide-vue-next';
  import { useRouter } from 'vue-router';
  import CustomFieldChips from '@/components/crm/fields/CustomFieldChips.vue';
  import LevelDots from '@/components/crm/levels/LevelDots.vue';
  import RecencyIndicator from '@/components/crm/people/RecencyIndicator.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import type { Stakeholder } from '@/types';
  import { isOverdue } from '@/utils/cadence';
  import { formatDate } from '@/utils/format';

  withDefaults(defineProps<{ stakeholders: Stakeholder[]; emptyText?: string }>(), {
    emptyText: 'No people match these filters.',
  });

  const router = useRouter();
  const now = new Date();
  const { unitPath, staffName } = useStakeholderLabels();

  const initials = (name: string): string =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');

  const open = (person: Stakeholder): void => {
    void router.push({ name: 'crm-person', params: { stakeholderId: person.id } });
  };
</script>
