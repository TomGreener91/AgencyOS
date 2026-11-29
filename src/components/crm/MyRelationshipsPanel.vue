<template>
  <AppCard
    title="My Relationships"
    :description="
      items.length
        ? `${items.length} thing${items.length === 1 ? '' : 's'} need your attention.`
        : undefined
    "
  >
    <p v-if="items.length === 0" class="flex items-center gap-2 text-sm text-slate-600">
      <PartyPopper class="motion-icon-wiggle h-4 w-4 text-emerald-600" aria-hidden="true" />
      You're all caught up.
    </p>
    <ul v-else class="divide-y divide-slate-100">
      <li v-for="item in visible" :key="keyOf(item)" class="group flex items-start gap-3 py-2.5">
        <component
          :is="item.kind === 'action' ? AlarmClock : UserRoundX"
          class="mt-0.5 h-4 w-4 shrink-0"
          :class="item.kind === 'action' ? 'text-red-600' : 'text-amber-600'"
          aria-hidden="true"
        />
        <div v-if="item.kind === 'action'" class="min-w-0 text-sm">
          <button
            v-if="item.touchpointId"
            type="button"
            class="crumb-link text-start font-semibold text-slate-900"
            @click="touchpointLog.openView(item.touchpointId)"
          >
            {{ item.text }}
          </button>
          <RouterLink v-else :to="myActions" class="crumb-link font-semibold text-slate-900">
            {{ item.text }}
          </RouterLink>
          <p class="text-xs text-red-700">Overdue since {{ formatDate(item.dueDate) }}</p>
        </div>
        <div v-else class="min-w-0 text-sm">
          <RouterLink
            :to="{ name: 'crm-person', params: { stakeholderId: item.stakeholderId } }"
            class="crumb-link font-semibold text-slate-900"
          >
            {{ stakeholderLookup.get(item.stakeholderId)?.fullName ?? 'Unknown' }}
          </RouterLink>
          <p class="text-xs text-amber-700">
            {{
              item.lastTouchpointAt
                ? `Last touched ${formatDate(item.lastTouchpointAt)}`
                : 'Never contacted'
            }}
          </p>
        </div>
      </li>
    </ul>
    <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
      <span v-if="items.length > limit">+ {{ items.length - limit }} more</span>
      <RouterLink :to="myActions" class="crumb-link ms-auto font-semibold"
        >All my actions</RouterLink
      >
    </div>
  </AppCard>
</template>

<script setup lang="ts">
  import { AlarmClock, PartyPopper, UserRoundX } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { RouterLink } from 'vue-router';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useCrmReminders } from '@/composables/useCrmReminders';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import { formatDate } from '@/utils/format';
  import type { ReminderItem } from '@/utils/reminders';

  const props = withDefaults(defineProps<{ limit?: number }>(), { limit: 8 });

  const { items } = useCrmReminders();
  const { stakeholderLookup } = storeToRefs(useCrmStore());
  const touchpointLog = useTouchpointLogStore();

  const visible = computed(() => items.value.slice(0, props.limit));
  const keyOf = (item: ReminderItem): string =>
    item.kind === 'action' ? `action-${item.id}` : `inactive-${item.stakeholderId}`;
  const myActions = { name: 'crm-actions', query: { mine: '1' } };
</script>
