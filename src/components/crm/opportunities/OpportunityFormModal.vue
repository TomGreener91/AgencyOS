<template>
  <AppModal
    :is-open="isOpen"
    :title="opportunity ? 'Edit Opportunity' : 'New Opportunity'"
    max-width="max-w-2xl"
    :close-on-backdrop="!saving"
    @close="emit('close')"
  >
    <form :id="id" class="grid grid-cols-1 gap-4 md:grid-cols-2" @submit.prevent="handleSave">
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800 md:col-span-2"
      >
        {{ error }}
      </div>

      <label :for="`${id}-name`" class="block md:col-span-2">
        <span class="label-base">Opportunity name *</span>
        <input
          :id="`${id}-name`"
          v-model="draft.name"
          type="text"
          required
          class="input-base"
          placeholder="e.g. Catchment resilience programme"
        />
      </label>

      <div class="md:col-span-2">
        <OrgUnitPicker v-model="draft.clientId" label="Organisation or department" />
      </div>

      <label :for="`${id}-stage`" class="block">
        <span class="label-base">Stage *</span>
        <select :id="`${id}-stage`" v-model="draft.stageId" class="input-base">
          <option value="" disabled>Choose…</option>
          <option v-for="s in stageOptions" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </label>
      <label :for="`${id}-sv`" class="block">
        <span class="label-base">Strategic value</span>
        <select :id="`${id}-sv`" v-model="draft.strategicValue" class="input-base">
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </label>

      <div v-if="scoringModel" class="md:col-span-2">
        <ScoreScale
          v-model="draft.valueScore"
          :scale="scoringModel.opportunityValueScale"
          color="indigo"
          label="Value score"
        />
      </div>

      <label :for="`${id}-est`" class="block">
        <span class="label-base">Estimated value (£)</span>
        <input
          :id="`${id}-est`"
          v-model="draft.estimatedValue"
          type="number"
          min="0"
          step="1000"
          class="input-base"
        />
      </label>
      <label :for="`${id}-lead`" class="block">
        <span class="label-base">Our lead</span>
        <select :id="`${id}-lead`" v-model="draft.leadStaffId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="s in options.staff" :key="s.id" :value="s.id">{{ s.label }}</option>
        </select>
      </label>

      <div class="md:col-span-2">
        <AppSearchableSelect
          v-model="draft.stakeholderIds"
          label="People involved"
          :options="peopleOptions"
          placeholder="Who is linked to this?"
        />
      </div>

      <label :for="`${id}-inv`" class="block">
        <span class="label-base">Date we got involved</span>
        <input :id="`${id}-inv`" v-model="draft.involvedAt" type="date" class="input-base" />
        <span class="muted mt-1 block">Used to tell whether our relationships influenced it.</span>
      </label>
      <label :for="`${id}-ref`" class="block">
        <span class="label-base">{{ crm.externalRefLabel }}</span>
        <input :id="`${id}-ref`" v-model="draft.externalRef" type="text" class="input-base" />
      </label>

      <label :for="`${id}-market`" class="block">
        <span class="label-base">Market</span>
        <select :id="`${id}-market`" v-model="draft.marketId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="m in options.markets" :key="m.id" :value="m.id">{{ m.label }}</option>
        </select>
      </label>
      <label :for="`${id}-sector`" class="block">
        <span class="label-base">Sector</span>
        <select :id="`${id}-sector`" v-model="draft.sectorId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="s in options.sectors" :key="s.id" :value="s.id">{{ s.label }}</option>
        </select>
      </label>

      <fieldset class="space-y-3 rounded-xl border border-slate-200 p-3 md:col-span-2">
        <legend class="px-1 text-sm font-semibold text-slate-800">Next step (optional)</legend>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr_1fr]">
          <label :for="`${id}-ns`" class="block">
            <span class="label-base">What</span>
            <input :id="`${id}-ns`" v-model="draft.nextStepText" type="text" class="input-base" />
          </label>
          <label :for="`${id}-nsd`" class="block">
            <span class="label-base">Due</span>
            <input
              :id="`${id}-nsd`"
              v-model="draft.nextStepDueDate"
              type="date"
              class="input-base"
            />
          </label>
          <label :for="`${id}-nso`" class="block">
            <span class="label-base">Owner</span>
            <select :id="`${id}-nso`" v-model="draft.nextStepOwnerId" class="input-base">
              <option value="">—</option>
              <option v-for="s in options.staff" :key="s.id" :value="s.id">{{ s.label }}</option>
            </select>
          </label>
        </div>
      </fieldset>

      <label :for="`${id}-notes`" class="block md:col-span-2">
        <span class="label-base">Notes</span>
        <textarea :id="`${id}-notes`" v-model="draft.notes" rows="3" class="input-base" />
      </label>

      <div class="md:col-span-2">
        <AppTagPicker v-model="draft.tagIds" entity="opportunity" />
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="emit('close')">
          Cancel
        </button>
        <button :form="id" type="submit" class="btn-primary" :disabled="saving">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>{{ opportunity ? 'Save Changes' : 'Create Opportunity' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, useId, watch } from 'vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import ScoreScale from '@/components/crm/scoring/ScoreScale.vue';
  import AppTagPicker from '@/components/shared/tags/AppTagPicker.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useOpportunityForm } from '@/composables/useOpportunityForm';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import type { Opportunity } from '@/types';
  import { pathOf } from '@/utils/orgTree';

  const props = withDefaults(
    defineProps<{
      isOpen: boolean;
      opportunity?: Opportunity | null;
      presetClientId?: string;
      presetStakeholderIds?: string[];
    }>(),
    { opportunity: null, presetClientId: undefined, presetStakeholderIds: () => [] },
  );
  const emit = defineEmits<{ close: []; saved: [id: string] }>();

  const id = useId();
  const configLists = useConfigListsStore();
  const { stakeholders, orgIndex } = storeToRefs(useCrmStore());
  const { scoringModel, crm } = storeToRefs(useSettingsStore());
  const options = useCrmFilterOptions('opportunity');
  const { draft, error, saving, reset, save } = useOpportunityForm();

  const stageOptions = computed(() =>
    configLists.items('opportunityStages', { keepId: draft.value.stageId }),
  );
  const peopleOptions = computed(() =>
    stakeholders.value
      .filter((s) => !s.archived || draft.value.stakeholderIds.includes(s.id))
      .map((s) => ({ id: s.id, label: s.fullName, subLabel: pathOf(s.clientId, orgIndex.value) })),
  );

  watch(
    () => props.isOpen,
    (open) => {
      if (!open) return;
      reset(props.opportunity, {
        clientId: props.presetClientId,
        stakeholderIds: props.presetStakeholderIds,
        stageId: configLists.items('opportunityStages')[0]?.id,
      });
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
