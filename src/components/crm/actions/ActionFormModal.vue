<template>
  <AppModal
    :is-open="isOpen"
    :title="editing ? 'Edit Action' : 'New Action'"
    max-width="max-w-lg"
    :close-on-backdrop="!saving"
    :dirty="dirty"
    @close="emit('close')"
  >
    <form :id="id" class="space-y-4" @submit.prevent="handleSave">
      <div
        v-if="errors.length"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        <p v-for="message in errors" :key="message">{{ message }}</p>
      </div>

      <label :for="`${id}-text`" class="block">
        <span class="label-base">Title *</span>
        <input
          :id="`${id}-text`"
          v-model="draft.text"
          type="text"
          required
          class="input-base"
          placeholder="e.g. Send the case study"
        />
      </label>
      <label :for="`${id}-description`" class="block">
        <span class="label-base">Description</span>
        <textarea
          :id="`${id}-description`"
          v-model="draft.description"
          rows="3"
          class="input-base"
          placeholder="Any detail that helps whoever picks this up"
        />
      </label>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label :for="`${id}-due`" class="block">
          <span class="label-base">Due *</span>
          <input
            :id="`${id}-due`"
            v-model="draft.dueDate"
            type="date"
            required
            class="input-base"
          />
        </label>
        <AppSelect
          :id="`${id}-owner`"
          v-model="draft.ownerId"
          label="Owner *"
          placeholder="Choose…"
          required
          :options="staffSelectOptions"
        />
      </div>

      <TouchpointPicker
        :selected="draft.touchpointId ? touchpoint : undefined"
        @update:model-value="linkTouchpoint"
      />
      <p v-if="draft.touchpointId" class="muted">Its organisation follows the touchpoint.</p>
      <OrgUnitPicker
        v-else
        v-model="draft.organisationId"
        label="Organisation (optional)"
        placeholder="Organisation or department"
      />
      <AppSearchableSelect
        v-model="draft.personIds"
        label="People (optional)"
        :options="peopleOptions"
        placeholder="Who is this about?"
      />

      <label
        v-if="editing"
        :for="`${id}-done`"
        class="flex items-center gap-2 text-sm font-medium text-slate-800"
      >
        <input
          :id="`${id}-done`"
          v-model="draft.done"
          type="checkbox"
          class="h-4 w-4 rounded border-slate-300"
        />
        Done
      </label>
    </form>

    <template #footer="{ requestClose }">
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="requestClose">
          Cancel
        </button>
        <button :form="id" type="submit" class="btn-primary" :disabled="saving || loading">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>{{ editing ? 'Save Changes' : 'Add Action' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { computed, toRef, useId } from 'vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import TouchpointPicker from '@/components/crm/touchpoints/TouchpointPicker.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { useActionForm } from '@/composables/useActionForm';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
  import type { Touchpoint } from '@/types';
  import type { ActionPrefill } from '@/utils/actionForm';

  const props = defineProps<{ isOpen: boolean; actionId?: string; prefill?: ActionPrefill }>();
  const emit = defineEmits<{ close: [] }>();

  const id = useId();
  const options = useCrmFilterOptions('touchpoint');
  const staffSelectOptions = computed<AppSelectOption[]>(() =>
    options.staff.map((s) => ({ value: s.id, label: s.label, subLabel: s.subLabel })),
  );
  const { draft, errors, saving, loading, editing, touchpoint, peopleOptions, save } =
    useActionForm(toRef(props, 'isOpen'), toRef(props, 'actionId'), toRef(props, 'prefill'));
  const { dirty } = useUnsavedChanges(
    () => props.isOpen,
    () => draft.value,
    () => !loading.value,
  );

  const linkTouchpoint = (tp: Touchpoint | undefined): void => {
    if (!tp) {
      delete draft.value.touchpointId;
      return;
    }
    // A newly linked action starts with the touchpoint's people; edit them from there.
    draft.value.touchpointId = tp.id;
    draft.value.personIds = [...(tp.personIds ?? [])];
  };

  const handleSave = async (): Promise<void> => {
    if (await save()) emit('close');
  };
</script>
