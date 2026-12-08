<template>
  <AppModal
    :is-open="isOpen"
    :title="field ? 'Field settings' : 'New field'"
    max-width="max-w-xl"
    :close-on-backdrop="!saving"
    :dirty="dirty"
    @close="emit('close')"
  >
    <form :id="id" class="space-y-4" @submit.prevent="submit">
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ error }}
      </div>

      <label :for="`${id}-name`" class="block">
        <span class="label-base">Field name *</span>
        <input
          :id="`${id}-name`"
          v-model="draft.name"
          type="text"
          required
          maxlength="40"
          class="input-base"
          placeholder="e.g. Procurement route"
        />
      </label>

      <fieldset>
        <legend class="label-base">Answers</legend>
        <div class="flex flex-wrap gap-4 text-sm text-slate-700">
          <label :for="`${id}-single`" class="flex items-center gap-2">
            <input :id="`${id}-single`" v-model="draft.kind" type="radio" value="single" />
            Pick one
          </label>
          <label :for="`${id}-multi`" class="flex items-center gap-2">
            <input :id="`${id}-multi`" v-model="draft.kind" type="radio" value="multi" />
            Pick any
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend class="label-base">Applies to *</legend>
        <div class="flex flex-wrap gap-4 text-sm text-slate-700">
          <label
            v-for="type in RECORD_TYPES"
            :key="type.value"
            :for="`${id}-at-${type.value}`"
            class="flex items-center gap-2"
          >
            <input
              :id="`${id}-at-${type.value}`"
              v-model="draft.appliesTo"
              type="checkbox"
              :value="type.value"
              class="h-4 w-4 rounded border-slate-300"
            />
            {{ type.label }}
          </label>
        </div>
      </fieldset>

      <fieldset class="space-y-2 rounded-xl border border-slate-200 p-3">
        <legend class="px-1 text-sm font-semibold text-slate-800">Behaviour</legend>
        <label
          v-for="flag in FLAGS"
          :key="flag.key"
          :for="`${id}-${flag.key}`"
          class="flex items-start gap-2 text-sm text-slate-700"
          :class="flag.key === 'inheritInTree' && !appliesToOrganisations ? 'opacity-50' : ''"
        >
          <input
            :id="`${id}-${flag.key}`"
            v-model="draft[flag.key]"
            type="checkbox"
            class="mt-0.5 h-4 w-4 rounded border-slate-300"
            :disabled="flag.key === 'inheritInTree' && !appliesToOrganisations"
          />
          <span>
            <span class="font-medium text-slate-800">{{ flag.label }}</span>
            <span class="muted block">{{ flag.help }}</span>
          </span>
        </label>
      </fieldset>
      <p v-if="field" class="muted">
        {{ usage.records }} {{ usage.records === 1 ? 'record holds' : 'records hold' }} an answer
        for this field.
      </p>
    </form>

    <template #footer="{ requestClose }">
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="requestClose">
          Cancel
        </button>
        <button :form="id" type="submit" class="btn-primary" :disabled="saving">
          <span>{{ field ? 'Save Changes' : 'Create Field' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { computed, ref, useId, watch } from 'vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import {
    RECORD_TYPES,
    useCustomFieldAdmin,
    type CustomFieldDraft,
  } from '@/composables/useCustomFieldAdmin';
  import type { CustomFieldDefinition } from '@/types';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

  type FlagKey = 'required' | 'filterable' | 'showOnCards' | 'reportable' | 'inheritInTree';

  const props = withDefaults(
    defineProps<{ isOpen: boolean; field?: CustomFieldDefinition | null }>(),
    { field: null },
  );

  const emit = defineEmits<{ close: [] }>();

  const FLAGS: Array<{ key: FlagKey; label: string; help: string }> = [
    { key: 'required', label: 'Required', help: 'Records can’t be saved without an answer.' },
    { key: 'filterable', label: 'Filter', help: 'Adds a filter for it on list pages.' },
    { key: 'showOnCards', label: 'Show on cards', help: 'Shows the answer on cards and rows.' },
    { key: 'reportable', label: 'Report in Insights', help: 'Available in Insights breakdowns.' },
    {
      key: 'inheritInTree',
      label: 'Inherit down the organisation tree',
      help: 'Sub-units without an answer use their nearest parent’s.',
    },
  ];

  const id = useId();
  const { saving, useFieldUsage, draftFor, save } = useCustomFieldAdmin();
  const draft = ref<CustomFieldDraft>(draftFor());
  const error = ref<string | null>(null);
  const { dirty } = useUnsavedChanges(
    () => props.isOpen,
    () => draft.value,
  );

  const appliesToOrganisations = computed(() => draft.value.appliesTo.includes('organisation'));
  const counted = useFieldUsage(computed(() => props.field?.id));
  const usage = computed(() => counted.value ?? { records: 0, multiValued: 0 });

  watch(
    () => props.isOpen,
    (open) => {
      if (!open) return;
      draft.value = draftFor(props.field ?? undefined);
      error.value = null;
    },
    { immediate: true },
  );

  const submit = async (): Promise<void> => {
    error.value = await save(draft.value);
    if (!error.value) emit('close');
  };
</script>
