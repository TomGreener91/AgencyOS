<template>
  <li class="group flex items-start gap-3 px-4 py-3 hover:bg-slate-50 sm:px-6">
    <button
      v-if="canEdit"
      type="button"
      class="focus-visible:ring-primary mt-0.5 rounded-full text-slate-500 hover:text-emerald-700 focus-visible:ring-2 focus-visible:outline-none"
      :aria-label="action.completedAt ? `Reopen: ${action.text}` : `Mark done: ${action.text}`"
      :title="action.completedAt ? 'Reopen' : 'Mark done'"
      :disabled="busy"
      @click.stop="toggle"
    >
      <component
        :is="action.completedAt ? CheckCircle2 : Circle"
        class="h-5 w-5 motion-safe:transition-transform motion-safe:hover:scale-110"
        :class="action.completedAt ? 'text-emerald-600' : ''"
        aria-hidden="true"
      />
    </button>
    <div class="min-w-0 flex-1">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <button
          v-if="canOpen"
          type="button"
          class="crumb-link text-start font-semibold"
          :class="action.completedAt ? 'text-slate-500 line-through' : 'text-slate-900'"
          @click.stop="openAction"
        >
          {{ action.text }}
        </button>
        <p
          v-else
          class="font-semibold"
          :class="action.completedAt ? 'text-slate-500 line-through' : 'text-slate-900'"
        >
          {{ action.text }}
        </p>
        <AppBadge v-if="urgencyBadge" :variant="urgencyBadge">
          {{ ACTION_URGENCY_LABELS[urgency] }}
        </AppBadge>
      </div>
      <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600">
        <span :class="dueClass">
          {{
            action.completedAt
              ? `Done ${formatDate(action.completedAt)}`
              : `Due ${formatDate(action.dueDate)}`
          }}
        </span>
        <span aria-hidden="true">·</span>
        <span>{{ staffName(action.ownerId) ?? 'Unassigned' }}</span>
        <template v-if="action.touchpointId">
          <span aria-hidden="true">·</span>
          <button type="button" class="crumb-link text-start" @click.stop="openTouchpoint">
            {{ action.touchpointSubject || 'Touchpoint' }}
          </button>
        </template>
        <template v-if="action.organisationId && unitName">
          <span aria-hidden="true">·</span>
          <RouterLink
            :to="{ name: 'organisation-detail', params: { organisationId: action.organisationId } }"
            class="crumb-link"
            @click.stop
            >{{ unitName }}</RouterLink
          >
        </template>
        <template v-for="person in people" :key="person.id">
          <span aria-hidden="true">·</span>
          <RouterLink
            :to="{ name: 'crm-person', params: { personId: person.id } }"
            class="crumb-link"
            @click.stop
            >{{ person.fullName }}</RouterLink
          >
        </template>
      </p>
    </div>
    <div v-if="canOpen || canEdit" class="flex shrink-0 items-center gap-1">
      <AppButton
        v-if="canOpen"
        variant="ghost"
        size="sm"
        :aria-label="canEdit ? `Open ${action.text}` : `View touchpoint for ${action.text}`"
        @click.stop="openAction"
      >
        <Eye v-if="!canEdit" class="h-3.5 w-3.5" aria-hidden="true" />
        <Edit2 v-else class="h-3.5 w-3.5" aria-hidden="true" />
        <span>{{ canEdit ? 'Open' : 'View' }}</span>
      </AppButton>
      <button
        v-if="canEdit"
        type="button"
        class="btn-ghost min-h-[32px] p-1.5 hover:text-red-700"
        :aria-label="`Delete ${action.text}`"
        @click.stop="emit('delete', action)"
      >
        <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  </li>
</template>

<script setup lang="ts">
  import { CheckCircle2, Circle, Edit2, Eye, Trash2 } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import { RouterLink } from 'vue-router';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import { useCrmActivityStore } from '@/stores/crmActivity.store';
  import { useToastStore } from '@/stores/toast.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import type { ActionItem, Person } from '@/types';
  import { ACTION_URGENCY_LABELS, actionUrgency } from '@/utils/actionFilters';
  import { formatDate } from '@/utils/format';
  import { logger } from '@/utils/logger';

  const props = defineProps<{ action: ActionItem; canEdit: boolean }>();
  const emit = defineEmits<{ edit: [id: string]; delete: [action: ActionItem] }>();

  const crmStore = useCrmStore();
  const { personLookup, orgIndex } = storeToRefs(crmStore);
  const activity = useCrmActivityStore();
  const touchpointLog = useTouchpointLogStore();
  const toast = useToastStore();
  const { staffName } = usePersonLabels();
  const busy = ref(false);

  const canOpen = computed(() => props.canEdit || Boolean(props.action.touchpointId));
  const unitName = computed(() =>
    props.action.organisationId
      ? orgIndex.value.byId.get(props.action.organisationId)?.name
      : undefined,
  );
  const people = computed(() =>
    props.action.personIds
      .map((id) => personLookup.value.get(id))
      .filter((s): s is Person => Boolean(s)),
  );
  const urgency = computed(() => actionUrgency(props.action, new Date()));
  const URGENCY_BADGES = { overdue: 'danger', soon: 'warning', done: 'success' } as const;
  const urgencyBadge = computed(() =>
    urgency.value === 'later' ? undefined : URGENCY_BADGES[urgency.value],
  );
  const dueClass = computed(() =>
    urgency.value === 'overdue' ? 'font-semibold text-red-700' : '',
  );

  // Reads the touchpoint through the activity cache first, so a deleted one says so here.
  const openTouchpoint = async (): Promise<void> => {
    const id = props.action.touchpointId;
    if (!id) return;
    try {
      const found = await activity.touchpoint(id);
      if (found) touchpointLog.openView(found.id);
      else toast.error('That touchpoint no longer exists.');
    } catch (err: unknown) {
      logger.error('[crm] touchpoint load failed', err);
      toast.error('Unable to open the touchpoint.');
    }
  };

  const openAction = (): void => {
    if (props.canEdit) emit('edit', props.action.id);
    else void openTouchpoint();
  };

  const toggle = async (): Promise<void> => {
    busy.value = true;
    await crmStore.setActionDone(props.action.id, !props.action.completedAt);
    busy.value = false;
  };
</script>
