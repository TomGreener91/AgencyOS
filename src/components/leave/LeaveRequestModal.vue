<template>
  <AppModal
    :is-open="isOpen"
    :title="editingLeave ? 'Edit Leave Request' : 'Request Leave'"
    max-width="max-w-md"
    :close-on-backdrop="!processing"
    :dirty="dirty"
    @close="emit('close')"
  >
    <form :id="formId" class="space-y-4" @submit.prevent="handleSubmit">
      <div
        v-if="formError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ formError }}
      </div>

      <AppSelect
        :id="typeId"
        label="Leave Type"
        :options="LEAVE_TYPE_OPTIONS"
        :model-value="form.leaveType"
        @update:model-value="(v) => (form.leaveType = v as LeaveType)"
      />

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label :for="startId" class="block">
          <span class="label-base">Start Date</span>
          <input
            :id="startId"
            v-model="form.startDate"
            type="date"
            required
            class="input-base"
            @change="recalculateEstimate"
          />
        </label>

        <label :for="endId" class="block">
          <span class="label-base">End Date</span>
          <input
            :id="endId"
            v-model="form.endDate"
            type="date"
            required
            class="input-base"
            @change="recalculateEstimate"
          />
        </label>
      </div>

      <label :for="hoursId" class="block">
        <span class="label-base">Total Hours</span>
        <input
          :id="hoursId"
          v-model.number="form.totalHours"
          type="number"
          min="0.5"
          step="0.5"
          required
          class="input-base"
        />
        <span class="mt-1 block text-xs text-slate-600">
          Auto-calculated using 8h working days. Adjust if needed.
        </span>
      </label>

      <div
        v-if="form.leaveType === 'Annual'"
        class="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-blue-900"
      >
        <span>Request Impact: {{ Number.isFinite(form.totalHours) ? form.totalHours : 0 }}h</span>
        <span>Remaining: {{ remainingHours }}h</span>
      </div>

      <div
        v-if="exceedsAllowance"
        role="status"
        class="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <span>
          This request exceeds your remaining annual allowance ({{ remainingHours }}h) and will
          require manager approval.
        </span>
      </div>
    </form>

    <template #footer="{ requestClose }">
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          v-if="editingLeave"
          type="button"
          :disabled="processing"
          class="btn-danger"
          @click="isWithdrawConfirmOpen = true"
        >
          <Archive class="h-4 w-4" aria-hidden="true" />
          <span>Withdraw</span>
        </button>
        <div v-else />

        <div class="flex flex-col-reverse gap-2 sm:flex-row">
          <button type="button" class="btn-secondary" :disabled="processing" @click="requestClose">
            Cancel
          </button>
          <button :form="formId" type="submit" :disabled="processing" class="btn-primary">
            <AppLoader v-if="processing" :size="16" label="Saving" color-class="text-white" />
            <span>{{ editingLeave ? 'Update Request' : 'Submit Request' }}</span>
          </button>
        </div>
      </div>
    </template>
  </AppModal>

  <AppConfirmModal
    :is-open="isWithdrawConfirmOpen"
    title="Withdraw Leave Request"
    message="Are you sure you want to withdraw this leave request? This action cannot be undone."
    confirm-label="Withdraw Request"
    variant="danger"
    :loading="processing"
    @confirm="confirmWithdraw"
    @cancel="isWithdrawConfirmOpen = false"
  />
</template>

<script setup lang="ts">
  import { AlertTriangle, Archive } from 'lucide-vue-next';
  import { computed, ref, useId, watch } from 'vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import type { LeaveFormPayload } from '@/composables/useLeave';
  import type { LeaveRequest, LeaveType } from '@/types';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

  const props = defineProps<{
    isOpen: boolean;
    editingLeave: LeaveRequest | null;
    remainingHours: number;
    defaultDate: string;
    processing: boolean;
    calculateEstimate: (startStr: string, endStr: string) => number;
    onSave: (
      payload: LeaveFormPayload,
      editingLeave: LeaveRequest | null,
    ) => Promise<{ ok: boolean; error?: string }>;
    onWithdraw: (req: LeaveRequest) => Promise<boolean>;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const LEAVE_TYPE_OPTIONS: AppSelectOption[] = [
    { value: 'Annual', label: 'Annual Leave (Deducts from Allowance)' },
    { value: 'Sick', label: 'Sick Leave' },
    { value: 'Compassionate', label: 'Compassionate' },
    { value: 'Bank Holiday', label: 'Bank Holiday' },
    { value: 'Unpaid', label: 'Unpaid Leave' },
  ];

  const formId = useId();
  const typeId = useId();
  const startId = useId();
  const endId = useId();
  const hoursId = useId();

  const form = ref<LeaveFormPayload>({
    leaveType: 'Annual',
    startDate: props.defaultDate,
    endDate: props.defaultDate,
    totalHours: 8,
  });
  const formError = ref<string | null>(null);
  const { dirty } = useUnsavedChanges(
    () => props.isOpen,
    () => form.value,
  );
  const isWithdrawConfirmOpen = ref(false);

  const exceedsAllowance = computed(
    () =>
      form.value.leaveType === 'Annual' &&
      Number.isFinite(form.value.totalHours) &&
      form.value.totalHours > props.remainingHours,
  );

  watch(
    () => [props.isOpen, props.editingLeave] as const,
    ([open, editing]) => {
      if (!open) return;
      formError.value = null;
      isWithdrawConfirmOpen.value = false;
      if (editing) {
        form.value = {
          leaveType: editing.leaveType,
          startDate: editing.startDate,
          endDate: editing.endDate,
          totalHours: editing.totalHours,
        };
      } else {
        form.value = {
          leaveType: 'Annual',
          startDate: props.defaultDate,
          endDate: props.defaultDate,
          totalHours: props.calculateEstimate(props.defaultDate, props.defaultDate) || 8,
        };
      }
    },
    { immediate: true },
  );

  const recalculateEstimate = (): void => {
    if (form.value.startDate && form.value.endDate && form.value.endDate >= form.value.startDate) {
      form.value.totalHours = props.calculateEstimate(form.value.startDate, form.value.endDate);
    }
  };

  const handleSubmit = async (): Promise<void> => {
    formError.value = null;
    const result = await props.onSave({ ...form.value }, props.editingLeave);
    if (result.ok) {
      emit('close');
    } else if (result.error) {
      formError.value = result.error;
    }
  };

  const confirmWithdraw = async (): Promise<void> => {
    if (!props.editingLeave) return;
    const ok = await props.onWithdraw(props.editingLeave);
    if (ok) {
      isWithdrawConfirmOpen.value = false;
      emit('close');
    }
  };
</script>
