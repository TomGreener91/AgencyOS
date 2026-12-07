<template>
  <p
    v-if="people.length === 0"
    class="muted rounded-xl border border-dashed border-slate-300 p-6 text-center"
  >
    {{ emptyText }}
  </p>
  <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
    <AppCard
      v-for="card in cards"
      :key="card.person.id"
      interactive
      padding="sm"
      :accent-color="STATE_VIEW[card.state].accent"
      class="group motion-lift"
      :class="{ 'opacity-60': card.person.archived }"
      @select="open(card.person)"
    >
      <div class="flex items-start gap-3">
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ring-1 ring-inset"
          :class="
            card.person.isMainContact
              ? 'bg-amber-50 text-amber-700 ring-amber-200'
              : 'bg-blue-50 text-blue-700 ring-blue-100'
          "
          aria-hidden="true"
        >
          {{ initials(card.person.fullName) }}
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-2">
            <h2 class="truncate text-base font-semibold text-slate-900 group-hover:text-blue-700">
              {{ card.person.fullName }}
            </h2>
            <div class="flex shrink-0 items-center gap-1">
              <span
                v-if="card.person.isMainContact"
                class="flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-500 ring-1 ring-black/5 ring-inset"
                title="Main contact"
              >
                <Star class="motion-icon-pop h-4 w-4 fill-amber-400" aria-hidden="true" />
                <span class="sr-only">Main contact</span>
              </span>
              <AppTagIcons
                :tag-ids="card.person.tagIds"
                size="md"
                shape="square"
                :max="card.person.isMainContact ? 3 : 4"
                :extra="fieldChips(card.person.fields)"
              />
              <AppBadge v-if="card.person.archived" variant="neutral">Archived</AppBadge>
            </div>
          </div>
          <p class="truncate text-sm text-slate-600" :title="subtitle(card.person)">
            {{ subtitle(card.person) }}
          </p>
        </div>
      </div>

      <LevelSummary
        class="mt-3"
        :relationship="card.person.relationshipLevel"
        :importance="card.person.importanceLevel"
      />

      <p
        class="mt-3 flex min-w-0 items-center gap-1.5 text-xs text-slate-600"
        title="Primary owner"
      >
        <UserRound class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <span class="truncate">Owner: {{ staffName(card.person.ownerId) ?? 'Unassigned' }}</span>
      </p>

      <CardStatusFooter
        :icon="STATE_VIEW[card.state].icon"
        :tone="STATE_VIEW[card.state].tone"
        :label="STATE_VIEW[card.state].label"
      >
        {{ footerText(card.person, card.state) }}
      </CardStatusFooter>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
  import {
    CalendarClock,
    CalendarDays,
    CircleAlert,
    Clock,
    Star,
    UserRound,
  } from 'lucide-vue-next';
  import type { Component } from 'vue';
  import { computed } from 'vue';
  import { useRouter } from 'vue-router';
  import CardStatusFooter from '@/components/crm/cards/CardStatusFooter.vue';
  import LevelSummary from '@/components/crm/levels/LevelSummary.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useCardFieldChips } from '@/composables/useCardFieldChips';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import type { Person } from '@/types';
  import {
    CARD_ACCENT,
    type CardTone,
    type PersonCardState,
    personCardState,
  } from '@/utils/cardStatus';
  import { formatDate, formatRelativeDays } from '@/utils/format';

  const props = withDefaults(defineProps<{ people: Person[]; emptyText?: string }>(), {
    emptyText: 'No people match these filters.',
  });

  const STATE_VIEW: Record<
    PersonCardState,
    { accent: string; tone: CardTone; icon: Component; label?: string }
  > = {
    archived: { accent: CARD_ACCENT.muted, tone: 'neutral', icon: Clock },
    overdue: {
      accent: CARD_ACCENT.danger,
      tone: 'danger',
      icon: CircleAlert,
      label: 'Action needed',
    },
    upcoming: {
      accent: CARD_ACCENT.warning,
      tone: 'warning',
      icon: CalendarClock,
      label: 'Upcoming',
    },
    checkInDue: {
      accent: CARD_ACCENT.warning,
      tone: 'warning',
      icon: CircleAlert,
      label: 'Check-in due',
    },
    scheduled: { accent: CARD_ACCENT.success, tone: 'neutral', icon: CalendarDays },
    onTrack: { accent: CARD_ACCENT.success, tone: 'neutral', icon: Clock },
  };

  const router = useRouter();
  const now = new Date();
  const { crm } = useCrmSettings();
  const fieldChips = useCardFieldChips('person');
  const { unitPath, staffName } = usePersonLabels();

  const cards = computed(() =>
    props.people.map((person) => ({ person, state: personCardState(person, crm.value, now) })),
  );

  const subtitle = (person: Person): string =>
    [person.jobTitle || 'No job title', unitPath(person)].filter(Boolean).join(' · ');

  const footerText = (person: Person, state: PersonCardState): string => {
    const last = `Last: ${formatRelativeDays(person.lastTouchpointAt, now)}`;
    const due = person.nextStepDueAt ? formatDate(person.nextStepDueAt, { withYear: false }) : '';
    if (state === 'overdue') return `Overdue: ${due} · ${last}`;
    if (state === 'upcoming') return `Due: ${due} · ${last}`;
    if (due) return `Next: ${due} · ${last}`;
    return `Last contact: ${formatRelativeDays(person.lastTouchpointAt, now)}`;
  };

  const initials = (name: string): string =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');

  const open = (person: Person): void => {
    void router.push({ name: 'crm-person', params: { personId: person.id } });
  };
</script>
