<template>
  <div
    class="group inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
    :class="
      step.completedAt
        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
        : overdue
          ? 'border-red-200 bg-red-50 text-red-900'
          : 'border-amber-200 bg-amber-50 text-amber-900'
    "
  >
    <CheckCircle class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    <span :class="step.completedAt ? 'line-through' : ''">Next: {{ step.text }}</span>
    <span class="opacity-80">· due {{ formatDate(step.dueDate, { withYear: false }) }}</span>
    <span v-if="ownerName" class="opacity-80">· {{ ownerName }}</span>
    <span v-if="overdue && !step.completedAt" class="font-bold">· overdue</span>
    <button
      v-if="!step.completedAt && canComplete"
      type="button"
      class="focus-visible:ring-primary ms-1 rounded-md bg-white/70 px-1.5 py-0.5 font-semibold hover:bg-white focus-visible:ring-2 focus-visible:outline-none"
      :disabled="busy"
      @click="complete"
    >
      Mark done
    </button>
  </div>
</template>

<script setup lang="ts">
  import { CheckCircle } from 'lucide-vue-next';
  import { computed, ref } from 'vue';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import type { NextStep } from '@/types';
  import { isOverdue } from '@/utils/cadence';
  import { formatDate } from '@/utils/format';

  const props = withDefaults(
    defineProps<{
      step: NextStep;
      target: { kind: 'touchpoint' | 'opportunity'; id: string };
      canComplete?: boolean;
    }>(),
    { canComplete: true },
  );

  const crmStore = useCrmStore();
  const { staffName } = useStakeholderLabels();
  const busy = ref(false);

  const overdue = computed(() => isOverdue(props.step.dueDate, new Date()));
  const ownerName = computed(() => staffName(props.step.ownerId));

  const complete = async (): Promise<void> => {
    busy.value = true;
    await crmStore.completeNextStep(props.target);
    busy.value = false;
  };
</script>
