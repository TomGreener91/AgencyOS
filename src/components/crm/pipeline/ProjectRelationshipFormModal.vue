<template>
  <AppModal
    :is-open="isOpen"
    title="Edit Relationships"
    max-width="max-w-2xl"
    :close-on-backdrop="!saving"
    @close="emit('close')"
  >
    <form
      v-if="draft"
      :id="id"
      class="grid grid-cols-1 gap-4 md:grid-cols-2"
      @submit.prevent="handleSave"
    >
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800 md:col-span-2"
      >
        {{ error }}
      </div>

      <div class="md:col-span-2">
        <AppSearchableSelect
          v-model="draft.stakeholderIds"
          label="People involved"
          :options="peopleOptions"
          placeholder="Who do we know on this?"
        />
      </div>

      <label :for="`${id}-sv`" class="block">
        <span class="label-base">Strategic value</span>
        <select :id="`${id}-sv`" v-model="draft.strategicValue" class="input-base">
          <option :value="undefined">—</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </label>
      <label :for="`${id}-lead`" class="block">
        <span class="label-base">Our lead</span>
        <select :id="`${id}-lead`" v-model="draft.leadStaffId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="s in options.staff" :key="s.id" :value="s.id">{{ s.label }}</option>
        </select>
      </label>

      <label v-if="project.status === 'Lead'" :for="`${id}-lt`" class="block md:col-span-2">
        <span class="label-base">Lead type</span>
        <select :id="`${id}-lt`" v-model="draft.leadTypeId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="t in options.leadTypes" :key="t.id" :value="t.id">{{ t.label }}</option>
        </select>
        <span class="muted mt-1 block">Whether this came to us, or we are chasing it.</span>
      </label>

      <label :for="`${id}-inv`" class="block">
        <span class="label-base">Date we got involved</span>
        <input :id="`${id}-inv`" v-model="draft.involvedAt" type="date" class="input-base" />
        <span class="muted mt-1 block">Used to tell whether our relationships influenced it.</span>
      </label>
      <label :for="`${id}-ref`" class="block">
        <span class="label-base">{{ crm.externalRefLabel }}</span>
        <input :id="`${id}-ref`" v-model="draft.externalRef" type="text" class="input-base" />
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

      <div class="md:col-span-2">
        <CustomFieldsEditor v-model="draft.fields" entity="project" />
      </div>

      <div class="md:col-span-2">
        <AppTagPicker v-model="draft.tagIds" entity="project" />
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="emit('close')">
          Cancel
        </button>
        <button :form="id" type="submit" class="btn-primary" :disabled="saving">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>Save Changes</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, useId, watch } from 'vue';
  import CustomFieldsEditor from '@/components/crm/fields/CustomFieldsEditor.vue';
  import AppTagPicker from '@/components/shared/tags/AppTagPicker.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useProjectRelationshipForm } from '@/composables/useProjectRelationshipForm';
  import { useCrmStore } from '@/stores/crm.store';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import type { Project } from '@/types';
  import { pathOf } from '@/utils/orgTree';

  const props = defineProps<{ isOpen: boolean; project: Project }>();
  const emit = defineEmits<{ close: []; saved: [project: Project] }>();

  const id = useId();
  const { stakeholders, orgIndex } = storeToRefs(useCrmStore());
  const { crm } = useCrmSettings();
  const options = useCrmFilterOptions('project');
  const { draft, error, saving, reset, save } = useProjectRelationshipForm();

  const peopleOptions = computed(() =>
    stakeholders.value
      .filter((s) => !s.archived || draft.value?.stakeholderIds.includes(s.id))
      .map((s) => ({ id: s.id, label: s.fullName, subLabel: pathOf(s.clientId, orgIndex.value) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );

  watch(
    () => props.isOpen,
    (open) => {
      if (open) reset(props.project);
    },
    { immediate: true },
  );

  const handleSave = async (): Promise<void> => {
    const saved = await save();
    if (!saved) return;
    emit('saved', saved);
    emit('close');
  };
</script>
