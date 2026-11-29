<template>
  <div
    class="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
    :class="
      action.completedAt
        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
        : overdue
          ? 'border-red-200 bg-red-50 text-red-900'
          : 'border-amber-200 bg-amber-50 text-amber-900'
    "
  >
    <button
      v-if="canComplete"
      type="button"
      class="focus-visible:ring-primary -ms-1 rounded-md p-0.5 hover:bg-white/70 focus-visible:ring-2 focus-visible:outline-none"
      :aria-label="action.completedAt ? `Reopen: ${action.text}` : `Mark done: ${action.text}`"
      :title="action.completedAt ? 'Reopen' : 'Mark done'"
      :disabled="busy"
      @click="toggle"
    >
      <component
        :is="action.completedAt ? CheckCircle2 : Circle"
        class="h-3.5 w-3.5 shrink-0 motion-safe:transition-transform motion-safe:hover:scale-110"
        aria-hidden="true"
      />
    </button>
    <CheckCircle2 v-else class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    <span :class="action.completedAt ? 'line-through' : ''">{{ action.text }}</span>
    <span class="opacity-80">· due {{ formatDate(action.dueDate, { withYear: false }) }}</span>
    <span v-if="ownerName" class="opacity-80">· {{ ownerName }}</span>
    <span v-if="overdue && !action.completedAt" class="font-bold">· overdue</span>
  </div>
</template>

<script setup lang="ts">
  import { CheckCircle2, Circle } from 'lucide-vue-next';
  import { computed, ref } from 'vue';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import type { ActionItem } from '@/types';
  import { isOverdue } from '@/utils/cadence';
  import { formatDate } from '@/utils/format';

  const props = withDefaults(defineProps<{ action: ActionItem; canComplete?: boolean }>(), {
    canComplete: true,
  });

  const crmStore = useCrmStore();
  const { staffName } = useStakeholderLabels();
  const busy = ref(false);

  const overdue = computed(() => isOverdue(props.action.dueDate, new Date()));
  const ownerName = computed(() => staffName(props.action.ownerId));

  const toggle = async (): Promise<void> => {
    busy.value = true;
    await crmStore.setActionDone(props.action.id, !props.action.completedAt);
    busy.value = false;
  };
</script>
