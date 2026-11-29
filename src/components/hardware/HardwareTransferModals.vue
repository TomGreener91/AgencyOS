<template>
  <AppModal
    :is-open="isCheckOutOpen && Boolean(selectedItem)"
    title="Check Out Asset"
    max-width="max-w-sm"
    :close-on-backdrop="!processing"
    @close="emit('closeCheckOut')"
  >
    <div v-if="selectedItem" class="space-y-4">
      <div class="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-sm text-blue-900">
        You are checking out <strong class="font-bold">{{ selectedItem.name }}</strong>.
      </div>
      <p class="text-sm text-slate-600">
        This asset will be registered to your profile:
        <strong class="text-slate-900">{{ currentUserName }}</strong>.
      </p>
    </div>

    <template #footer>
      <div class="flex flex-col gap-2">
        <button
          type="button"
          :disabled="processing"
          class="btn-primary w-full py-3"
          @click="emit('confirmCheckOut')"
        >
          <AppLoader v-if="processing" :size="18" label="Checking out" color-class="text-white" />
          <Check v-else class="h-4 w-4" aria-hidden="true" />
          <span>Confirm Assignment</span>
        </button>
        <button
          type="button"
          class="btn-ghost w-full"
          :disabled="processing"
          @click="emit('closeCheckOut')"
        >
          Cancel
        </button>
      </div>
    </template>
  </AppModal>

  <AppModal
    :is-open="isCheckInOpen && Boolean(selectedItem)"
    title="Return Hardware"
    max-width="max-w-sm"
    :close-on-backdrop="!processing"
    @close="emit('closeCheckIn')"
  >
    <form
      v-if="selectedItem"
      :id="checkInFormId"
      class="space-y-4"
      @submit.prevent="emit('confirmCheckIn', checkInLocationId)"
    >
      <div
        class="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 text-sm text-emerald-900"
      >
        Returning <strong class="font-bold">{{ selectedItem.name }}</strong> to office inventory.
      </div>

      <div>
        <AppSelect
          :id="returnOfficeId"
          v-model="checkInLocationId"
          label="Return Location"
          required
          :options="officeOptions"
        />
        <span class="mt-1.5 block text-xs font-medium text-slate-600">
          Select the office where the asset was left.
        </span>
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col gap-2">
        <button
          :form="checkInFormId"
          type="submit"
          :disabled="processing"
          class="focus-visible:ring-success inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50"
        >
          <AppLoader v-if="processing" :size="18" label="Returning" color-class="text-white" />
          <Check v-else class="h-4 w-4" aria-hidden="true" />
          <span>Complete Return</span>
        </button>
        <button
          type="button"
          class="btn-ghost w-full"
          :disabled="processing"
          @click="emit('closeCheckIn')"
        >
          Cancel
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { Check } from 'lucide-vue-next';
  import { computed, ref, useId, watch } from 'vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import type { HardwareItem, Office } from '@/types';

  const props = defineProps<{
    isCheckOutOpen: boolean;
    isCheckInOpen: boolean;
    selectedItem: HardwareItem | null;
    currentUserName: string;
    offices: Office[];
    processing: boolean;
  }>();

  const emit = defineEmits<{
    closeCheckOut: [];
    closeCheckIn: [];
    confirmCheckOut: [];
    confirmCheckIn: [officeId: string];
  }>();

  const checkInFormId = useId();
  const returnOfficeId = useId();
  const checkInLocationId = ref('');
  const officeOptions = computed<AppSelectOption[]>(() =>
    props.offices.map((office) => ({ value: office.id, label: office.name })),
  );

  watch(
    () => [props.isCheckInOpen, props.selectedItem] as const,
    ([open, item]) => {
      if (open && item) {
        checkInLocationId.value = item.officeId || props.offices[0]?.id || '';
      }
    },
    { immediate: true },
  );
</script>
