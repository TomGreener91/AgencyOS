<template>
  <AppModal
    :is-open="isOpen"
    :title="stakeholder ? `Edit ${stakeholder.fullName}` : 'New person'"
    max-width="max-w-3xl"
    :close-on-backdrop="!saving"
    @close="emit('close')"
  >
    <form :id="id" class="grid gap-4 md:grid-cols-2" @submit.prevent="handleSave">
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800 md:col-span-2"
      >
        {{ error }}
      </div>

      <label :for="`${id}-name`" class="block">
        <span class="label-base">Full name *</span>
        <input
          :id="`${id}-name`"
          v-model="draft.fullName"
          type="text"
          required
          class="input-base"
        />
      </label>
      <label :for="`${id}-title`" class="block">
        <span class="label-base">Job title</span>
        <input :id="`${id}-title`" v-model="draft.jobTitle" type="text" class="input-base" />
      </label>

      <div class="md:col-span-2">
        <OrgUnitPicker v-model="draft.clientId" label="Organisation or department" required />
        <p v-if="stakeholder && draft.clientId !== stakeholder.clientId" class="muted mt-1">
          Moving them keeps their history; their previous role is added to role history.
        </p>
      </div>

      <label :for="`${id}-email`" class="block">
        <span class="label-base">Email</span>
        <input :id="`${id}-email`" v-model="draft.email" type="email" class="input-base" />
      </label>
      <label :for="`${id}-phone`" class="block">
        <span class="label-base">Phone</span>
        <input :id="`${id}-phone`" v-model="draft.phone" type="tel" class="input-base" />
      </label>
      <label :for="`${id}-url`" class="block md:col-span-2">
        <span class="label-base">Profile link</span>
        <input
          :id="`${id}-url`"
          v-model="draft.profileUrl"
          type="url"
          class="input-base"
          placeholder="https://…"
        />
      </label>

      <label
        :for="`${id}-main`"
        class="flex items-center gap-3 text-sm font-medium text-slate-700 md:col-span-2"
      >
        <input
          :id="`${id}-main`"
          v-model="draft.isMainContact"
          type="checkbox"
          class="h-4 w-4 rounded border-slate-300"
        />
        Main contact for their organisation
      </label>

      <AppSelect
        :id="`${id}-owner`"
        label="Primary owner"
        placeholder="—"
        :options="staffSelectOptions"
        :model-value="draft.ownerId ?? ''"
        @update:model-value="(v) => (draft.ownerId = v || undefined)"
      />
      <AppSearchableSelect
        v-model="draft.supportingOwnerIds"
        label="Secondary owners"
        :options="options.staff"
        placeholder="Other staff…"
      />

      <LevelSelect
        v-model="draft.relationshipLevel"
        kind="relationship"
        label="Level of relationship"
        required
      />
      <LevelSelect
        v-model="draft.importanceLevel"
        kind="importance"
        label="Level of importance"
        required
      />
      <AppSelect
        :id="`${id}-cadence`"
        label="Contact frequency"
        placeholder="Workspace default"
        :options="cadenceOptions"
        :model-value="draft.cadence ?? ''"
        @update:model-value="(v) => (draft.cadence = (v as ContactCadence) || undefined)"
      />

      <AppSearchableSelect
        v-model="draft.sectorIds"
        label="Sectors"
        :options="options.sectors"
        placeholder="Any…"
      />
      <AppSelect
        :id="`${id}-region`"
        label="Region"
        placeholder="—"
        :options="regionSelectOptions"
        :model-value="draft.regionId ?? ''"
        @update:model-value="(v) => (draft.regionId = v || undefined)"
      />

      <div class="md:col-span-2">
        <CustomFieldsEditor v-model="draft.fields" entity="stakeholder" />
      </div>

      <div class="md:col-span-2">
        <AppTagPicker v-model="draft.tagIds" entity="stakeholder" />
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="emit('close')">
          Cancel
        </button>
        <button :form="id" type="submit" class="btn-primary" :disabled="saving">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>{{ stakeholder ? 'Save changes' : 'Add person' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { computed, useId, watch } from 'vue';
  import CustomFieldsEditor from '@/components/crm/fields/CustomFieldsEditor.vue';
  import LevelSelect from '@/components/crm/levels/LevelSelect.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppTagPicker from '@/components/shared/tags/AppTagPicker.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useStakeholderForm } from '@/composables/useStakeholderForm';
  import type { ContactCadence, Stakeholder } from '@/types';
  import { CADENCE_LABELS } from '@/utils/cadence';

  const props = withDefaults(
    defineProps<{ isOpen: boolean; stakeholder?: Stakeholder | null; presetClientId?: string }>(),
    { stakeholder: null, presetClientId: undefined },
  );
  const emit = defineEmits<{ close: []; saved: [id: string] }>();

  const id = useId();
  const options = useCrmFilterOptions('stakeholder');
  const { draft, error, saving, reset, save } = useStakeholderForm();

  const staffSelectOptions = computed<AppSelectOption[]>(() =>
    options.value.staff.map((s) => ({ value: s.id, label: s.label, subLabel: s.subLabel })),
  );
  const regionSelectOptions = computed<AppSelectOption[]>(() =>
    options.value.regions.map((r) => ({ value: r.id, label: r.label })),
  );
  const cadenceOptions: AppSelectOption[] = Object.entries(CADENCE_LABELS).map(
    ([value, label]) => ({ value, label }),
  );

  watch(
    () => props.isOpen,
    (open) => {
      if (open) reset(props.stakeholder, props.presetClientId);
    },
    { immediate: true },
  );

  const handleSave = async (): Promise<void> => {
    const savedId = await save();
    if (!savedId) return;
    emit('saved', savedId);
    emit('close');
  };
</script>
