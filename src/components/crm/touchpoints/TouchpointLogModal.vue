<template>
  <AppModal
    :is-open="isOpen"
    :title="isEditing ? 'Edit Touchpoint' : 'Log Touchpoint'"
    max-width="max-w-2xl"
    :close-on-backdrop="!saving"
    :dirty="dirty"
    @close="log.close()"
  >
    <div v-if="loading" class="flex justify-center py-8">
      <AppLoader label="Loading touchpoint" />
    </div>
    <form v-else :id="id" class="space-y-4" @submit.prevent="handleSave">
      <div
        v-if="errors.length"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        <p v-for="message in errors" :key="message">{{ message }}</p>
      </div>

      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <label :for="`${id}-date`" class="block">
          <span class="label-base">Date *</span>
          <input :id="`${id}-date`" v-model="draft.date" type="date" required class="input-base" />
        </label>
        <AppSelect
          :id="`${id}-type`"
          v-model="draft.typeId"
          label="Type *"
          placeholder="Choose…"
          required
          :options="typeSelectOptions"
        />

        <div class="md:col-span-2">
          <AppSearchableSelect
            v-model="draft.personIds"
            label="People"
            :options="peopleOptions"
            placeholder="Who did you meet?"
          />
          <button
            v-if="!addingPerson"
            type="button"
            class="btn-ghost mt-1 px-2 py-1 text-xs"
            @click="addingPerson = true"
          >
            <UserPlus class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Someone new?</span>
          </button>
          <QuickAddPersonForm
            v-else
            class="mt-2"
            :default-organisation-id="draft.organisationId"
            @added="onPersonAdded"
            @cancel="addingPerson = false"
          />
        </div>

        <label :for="`${id}-others`" class="block md:col-span-2">
          <span class="label-base">Others present (comma separated, no record needed)</span>
          <input
            :id="`${id}-others`"
            v-model="externalNamesText"
            type="text"
            class="input-base"
            placeholder="e.g. Alex (consultant), Jo (agency)"
          />
        </label>

        <AppSearchableSelect
          v-model="draft.internalAttendeeIds"
          label="Our attendees"
          :options="options.staff"
          placeholder="Who attended from our side?"
        />
        <OrgUnitPicker
          :model-value="draft.organisationId"
          label="Logged against"
          placeholder="Organisation or department"
          @update:model-value="setUnit"
        />

        <label :for="`${id}-subject`" class="block md:col-span-2">
          <span class="label-base">Subject *</span>
          <input
            :id="`${id}-subject`"
            v-model="draft.subject"
            type="text"
            required
            class="input-base"
            placeholder="e.g. Introduction at sector event"
          />
        </label>
        <label :for="`${id}-notes`" class="block md:col-span-2">
          <span class="label-base">Notes *</span>
          <textarea
            :id="`${id}-notes`"
            v-model="draft.notes"
            rows="3"
            class="input-base"
            placeholder="Keep it factual and work-related."
          />
        </label>

        <AppSearchableSelect
          v-if="features.isEnabled('crm.touchpoints.projectsDiscussed')"
          v-model="draft.projectIds"
          label="Projects discussed"
          :options="projectOptions"
          placeholder="Optional"
        />
        <AppSearchableSelect
          v-if="features.isEnabled('crm.touchpoints.projectsShown')"
          v-model="draft.shownProjectIds"
          label="Projects shown"
          :options="shownProjectOptions"
          placeholder="Past work or demos (optional)"
        />
      </div>

      <fieldset class="space-y-2 rounded-xl border border-slate-200 p-3">
        <legend class="px-1 text-sm font-semibold text-slate-800">Actions (optional)</legend>
        <ActionDraftsEditor
          v-model="draft.actions"
          :staff-options="options.staff"
          :default-owner-id="currentStaffId"
        />
      </fieldset>

      <div v-if="features.isEnabled('crm.touchpoints.links')" class="space-y-2">
        <span class="label-base">Links</span>
        <ResourceLinksEditor v-model="draft.links" editable />
      </div>

      <CustomFieldsEditor v-model="draft.fields" entity="touchpoint" />
      <AppTagPicker v-model="draft.tagIds" entity="touchpoint" />

      <div v-if="alerts.length" class="space-y-2">
        <div
          v-for="alert in alerts"
          :key="alert.tagId"
          :role="alert.level === 'danger' ? 'alert' : 'status'"
          class="rounded-xl border p-3 text-sm font-medium"
          :class="
            alert.level === 'danger'
              ? 'border-red-200 bg-red-50 text-red-800'
              : alert.level === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-blue-200 bg-blue-50 text-blue-800'
          "
        >
          <span class="font-bold">{{ alert.tagName }}</span>
          <span v-if="alert.message !== alert.tagName">: {{ alert.message }}</span>
        </div>
        <label
          v-if="hasDanger"
          :for="`${id}-ack`"
          class="flex items-center gap-2 text-sm font-semibold text-red-800"
        >
          <input
            :id="`${id}-ack`"
            v-model="draft.alertAcknowledged"
            type="checkbox"
            class="h-4 w-4 rounded border-red-300"
          />
          I have approval to engage despite the alert above
        </label>
      </div>
    </form>

    <template #footer="{ requestClose }">
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="requestClose">
          Cancel
        </button>
        <button :form="id" type="submit" class="btn-primary" :disabled="saving || loading">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>{{ isEditing ? 'Save Changes' : 'Log Touchpoint' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { UserPlus } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId, watch } from 'vue';
  import ActionDraftsEditor from '@/components/crm/actions/ActionDraftsEditor.vue';
  import CustomFieldsEditor from '@/components/crm/fields/CustomFieldsEditor.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppTagPicker from '@/components/shared/tags/AppTagPicker.vue';
  import ResourceLinksEditor from '@/components/crm/ResourceLinksEditor.vue';
  import QuickAddPersonForm from '@/components/crm/touchpoints/QuickAddPersonForm.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useTouchpointForm } from '@/composables/useTouchpointForm';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import { hasDangerAlert } from '@/utils/tags';

  const id = useId();
  const log = useTouchpointLogStore();
  const features = useFeaturesStore();
  const { isOpen } = storeToRefs(log);
  const configLists = useConfigListsStore();
  const options = useCrmFilterOptions('touchpoint');
  const addingPerson = ref(false);

  const {
    draft,
    errors,
    saving,
    isEditing,
    loading,
    externalNamesText,
    alerts,
    peopleOptions,
    projectOptions,
    shownProjectOptions,
    currentStaffId,
    setUnit,
    save,
  } = useTouchpointForm();
  const { dirty } = useUnsavedChanges(
    () => isOpen.value,
    () => [draft.value, externalNamesText.value],
    () => !loading.value,
  );

  const typeSelectOptions = computed<AppSelectOption[]>(() =>
    configLists
      .items('touchpointTypes', { keepId: draft.value.typeId })
      .map((t) => ({ value: t.id, label: t.name })),
  );
  const hasDanger = computed(() => hasDangerAlert(alerts.value));

  watch(isOpen, (open) => {
    if (open) addingPerson.value = false;
  });

  const onPersonAdded = (personId: string): void => {
    draft.value.personIds = [...draft.value.personIds, personId];
    addingPerson.value = false;
  };

  const handleSave = async (): Promise<void> => {
    if (await save()) log.close();
  };
</script>
