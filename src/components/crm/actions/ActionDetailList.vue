<template>
  <ul v-if="actions.length" class="divide-y divide-slate-100 rounded-xl border border-slate-200">
    <li v-for="action in actions" :key="action.id" class="flex items-start gap-3 p-3">
      <button
        v-if="canComplete"
        type="button"
        class="focus-visible:ring-primary mt-0.5 rounded-full text-slate-500 hover:text-emerald-700 focus-visible:ring-2 focus-visible:outline-none"
        :aria-label="action.completedAt ? `Reopen: ${action.text}` : `Mark done: ${action.text}`"
        :title="action.completedAt ? 'Reopen' : 'Mark done'"
        :disabled="busyId === action.id"
        @click="toggle(action)"
      >
        <component
          :is="action.completedAt ? CheckCircle2 : Circle"
          class="h-5 w-5"
          :class="action.completedAt ? 'text-emerald-600' : ''"
          aria-hidden="true"
        />
      </button>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p
            class="text-sm font-semibold"
            :class="action.completedAt ? 'text-slate-500 line-through' : 'text-slate-900'"
          >
            {{ action.text }}
          </p>
          <ActionUrgencyBadge :action="action" />
        </div>
        <p class="mt-0.5 text-xs text-slate-600">
          {{
            action.completedAt
              ? `Done ${formatDate(action.completedAt)}`
              : `Due ${formatDate(action.dueDate)}`
          }}
          · {{ staffName(action.ownerId) ?? 'Unassigned' }}
        </p>
        <p v-if="action.description" class="mt-1.5 text-sm whitespace-pre-line text-slate-700">
          {{ action.description }}
        </p>
      </div>
    </li>
  </ul>
  <p v-else class="muted">No actions.</p>
</template>

<script setup lang="ts">
  import { CheckCircle2, Circle } from 'lucide-vue-next';
  import { ref } from 'vue';
  import ActionUrgencyBadge from '@/components/crm/actions/ActionUrgencyBadge.vue';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import type { ActionItem } from '@/types';
  import { formatDate } from '@/utils/format';

  withDefaults(defineProps<{ actions: ActionItem[]; canComplete?: boolean }>(), {
    canComplete: true,
  });

  const crmStore = useCrmStore();
  const { staffName } = usePersonLabels();
  const busyId = ref<string>();

  const toggle = async (action: ActionItem): Promise<void> => {
    busyId.value = action.id;
    await crmStore.setActionDone(action.id, !action.completedAt);
    busyId.value = undefined;
  };
</script>
