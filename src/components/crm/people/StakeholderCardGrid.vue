<template>
  <p
    v-if="stakeholders.length === 0"
    class="muted rounded-xl border border-dashed border-slate-300 p-6 text-center"
  >
    {{ emptyText }}
  </p>
  <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
    <AppCard
      v-for="person in stakeholders"
      :key="person.id"
      interactive
      padding="sm"
      :accent-color="person.archived ? '#94a3b8' : person.isMainContact ? '#f59e0b' : '#3b82f6'"
      class="group motion-lift"
      :class="{ 'opacity-60': person.archived }"
      @select="open(person)"
    >
      <div class="flex items-start gap-3">
        <div
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700"
          aria-hidden="true"
        >
          {{ initials(person.fullName) }}
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-2">
            <h2 class="truncate text-sm font-semibold text-slate-900 group-hover:text-blue-700">
              {{ person.fullName }}
            </h2>
            <div class="flex shrink-0 items-center gap-1">
              <Star
                v-if="person.isMainContact"
                class="motion-icon-pop h-3.5 w-3.5 fill-amber-400 text-amber-500"
                aria-label="Main contact"
              />
              <AppTagIcons :tag-ids="person.tagIds" />
              <AppBadge v-if="person.archived" variant="neutral">Archived</AppBadge>
            </div>
          </div>
          <p class="truncate text-xs font-medium text-slate-600">
            {{ person.jobTitle || 'No job title' }}
          </p>
          <p class="truncate text-xs text-slate-500" :title="unitPath(person)">
            {{ unitPath(person) }}
          </p>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
        <LevelDots kind="relationship" :value="person.relationshipLevel" />
        <LevelDots kind="importance" :value="person.importanceLevel" />
      </div>
      <CustomFieldChips class="mt-2" entity="stakeholder" :values="person.fields" />

      <div class="mt-auto pt-3">
        <div
          class="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <span class="flex min-w-0 items-center gap-1" title="Primary owner">
              <UserRound class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span class="truncate">{{ staffName(person.ownerId) ?? 'Unassigned' }}</span>
            </span>
            <RecencyIndicator :stakeholder="person" class="shrink-0" />
          </div>
          <span
            v-if="person.nextStepDueAt"
            class="shrink-0"
            :class="
              isOverdue(person.nextStepDueAt, now)
                ? 'font-semibold text-red-700'
                : 'text-slate-500'
            "
          >
            Next: {{ formatDate(person.nextStepDueAt, { withYear: false }) }}
          </span>
        </div>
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
