<template>
  <AppModal
    :is-open="isOpen"
    :title="editingItem ? 'Edit Hardware' : 'Add Hardware'"
    max-width="max-w-md"
    :close-on-backdrop="!processing"
    :dirty="dirty"
    @close="emit('close')"
  >
    <form :id="formId" class="space-y-4" @submit.prevent="handleSubmit(false)">
      <div
        v-if="formError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ formError }}
      </div>

      <label :for="nameId" class="block">
        <span class="label-base">Asset Name</span>
        <input
          :id="nameId"
          v-model="form.name"
          type="text"
          required
          placeholder="e.g. MacBook Pro 16"
          class="input-base"
        />
      </label>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label :for="serialId" class="block">
          <span class="label-base">Serial Number</span>
          <input
            :id="serialId"
            v-model="form.serialNumber"
            type="text"
            placeholder="N/A if none"
            class="input-base font-mono"
          />
        </label>

        <AppSelect
          :id="typeId"
          label="Category"
          :options="typeOptions"
          :model-value="form.type"
          @update:model-value="(v) => (form.type = v as HardwareType)"
        />
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AppSelect
          :id="conditionId"
          label="Condition"
          :options="conditionOptions"
          :model-value="form.condition"
          @update:model-value="(v) => (form.condition = v as HardwareCondition)"
        />

        <label :for="purchaseDateId" class="block">
          <span class="label-base">Purchase Date</span>
          <input :id="purchaseDateId" v-model="form.purchaseDate" type="date" class="input-base" />
        </label>
      </div>

      <AppSelect
        :id="officeId"
        v-model="form.officeId"
        label="Home Office"
        required
        :options="officeOptions"
      />

      <div
        v-if="canOverrideAssignee"
        class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
      >
        <AppSelect
          :id="assigneeId"
          v-model="form.assignedUserId"
          label="Assigned To (Admin Override)"
          placeholder="-- Unassigned (In Office) --"
          :options="staffOptions"
        />
      </div>
    </form>

    <template #footer="{ requestClose }">
      <div class="flex flex-col gap-2">
        <button :form="formId" type="submit" :disabled="processing" class="btn-primary w-full py-3">
          <AppLoader v-if="processing" :size="18" label="Saving" color-class="text-white" />
          <Check v-else class="h-4 w-4" aria-hidden="true" />
          <span>{{ editingItem ? 'Save Changes' : 'Add Hardware' }}</span>
        </button>
        <button type="button" class="btn-ghost w-full" :disabled="processing" @click="requestClose">
          Cancel
        </button>
      </div>
    </template>
  </AppModal>

  <AppConfirmModal
    :is-open="Boolean(archivedMatch)"
    title="Restore Archived Hardware?"
    :message="
      archivedMatch
        ? `An archived asset (${archivedMatch.name}) already uses serial number ${archivedMatch.serialNumber}. Restore and update it?`
        : ''
    "
    confirm-label="Restore &amp; Update"
    variant="warning"
    :loading="processing"
    @confirm="confirmRestoreArchived"
    @cancel="archivedMatch = null"
  />
</template>

<script setup lang="ts">
  import { Check } from 'lucide-vue-next';
  import { computed, ref, useId, watch } from 'vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import type { HardwareFormPayload } from '@/composables/useHardware';
  import type { HardwareCondition, HardwareItem, HardwareType, Office, Staff } from '@/types';
  import { formatDateKey } from '@/utils/date';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

  const props = defineProps<{
    isOpen: boolean;
    editingItem: HardwareItem | null;
    offices: Office[];
    staffList: Staff[];
    canOverrideAssignee: boolean;
    processing: boolean;
    onSave: (
      payload: HardwareFormPayload,
      editingItem: HardwareItem | null,
      confirmRestoreArchived?: boolean,
    ) => Promise<{ ok: boolean; error?: string; archivedMatch?: HardwareItem }>;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const HARDWARE_TYPES: HardwareType[] = [
    'Laptop',
    'Phone',
    'Tablet',
    'Monitor',
    'Accessory',
    'Other',
  ];
  const HARDWARE_CONDITIONS: HardwareCondition[] = ['New', 'Good', 'Fair', 'Poor', 'Broken'];
  const typeOptions: AppSelectOption[] = HARDWARE_TYPES.map((o) => ({ value: o, label: o }));
  const conditionOptions: AppSelectOption[] = HARDWARE_CONDITIONS.map((o) => ({
    value: o,
    label: o,
  }));

  const formId = useId();
  const nameId = useId();
  const serialId = useId();
  const typeId = useId();
  const conditionId = useId();
  const purchaseDateId = useId();
  const officeId = useId();
  const assigneeId = useId();

  const form = ref<HardwareFormPayload>({
    name: '',
    serialNumber: '',
    type: 'Laptop',
    condition: 'New',
    officeId: '',
    purchaseDate: formatDateKey(new Date()),
    assignedUserId: '',
  });
  const formError = ref<string | null>(null);
  const archivedMatch = ref<HardwareItem | null>(null);
  const { dirty } = useUnsavedChanges(
    () => props.isOpen,
    () => form.value,
  );

  const officeOptions = computed<AppSelectOption[]>(() =>
    props.offices.map((office) => ({ value: office.id, label: office.name })),
  );
  const staffOptions = computed<AppSelectOption[]>(() =>
    props.staffList
      .filter((s) => !s.archived)
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((member) => ({ value: member.id, label: member.fullName })),
  );

  watch(
    () => [props.isOpen, props.editingItem] as const,
    ([open, item]) => {
      if (!open) return;
      formError.value = null;
      archivedMatch.value = null;
      if (item) {
        form.value = {
          name: item.name,
          serialNumber: item.serialNumber,
          type: item.type,
          condition: item.condition,
          officeId: item.officeId,
          purchaseDate: item.purchaseDate || formatDateKey(new Date()),
          assignedUserId: item.assignedUserId || '',
        };
      } else {
        form.value = {
          name: '',
          serialNumber: '',
          type: 'Laptop',
          condition: 'New',
          officeId: props.offices[0]?.id ?? '',
          purchaseDate: formatDateKey(new Date()),
          assignedUserId: '',
        };
      }
    },
    { immediate: true },
  );

  const handleSubmit = async (restoreArchived = false): Promise<void> => {
    formError.value = null;
    const result = await props.onSave({ ...form.value }, props.editingItem, restoreArchived);
    if (result.ok) {
      archivedMatch.value = null;
      emit('close');
    } else if (result.archivedMatch) {
      archivedMatch.value = result.archivedMatch;
    } else if (result.error) {
      formError.value = result.error;
    }
  };

  const confirmRestoreArchived = async (): Promise<void> => {
    await handleSubmit(true);
  };
</script>
