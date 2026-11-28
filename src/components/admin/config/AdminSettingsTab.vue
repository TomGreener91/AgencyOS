<template>
  <AppCard title="CRM" description="Defaults for relationship tracking across the workspace.">
    <form :id="formId" class="grid gap-4 md:grid-cols-2" @submit.prevent="handleSave">
      <div
        v-if="errors.length"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800 md:col-span-2"
      >
        <p v-for="message in errors" :key="message">{{ message }}</p>
      </div>

      <label :for="`${formId}-inactive`" class="block">
        <span class="label-base">Inactive after (days)</span>
        <input
          :id="`${formId}-inactive`"
          v-model.number="draft.inactiveAfterDays"
          type="number"
          min="1"
          max="365"
          class="input-base"
          :disabled="!canManage"
        />
        <span class="muted mt-1 block">Used when a person has no contact frequency set.</span>
      </label>

      <label :for="`${formId}-rescore`" class="block">
        <span class="label-base">Rescore after (days)</span>
        <input
          :id="`${formId}-rescore`"
          v-model.number="draft.rescoreAfterDays"
          type="number"
          min="1"
          max="365"
          class="input-base"
          :disabled="!canManage"
        />
        <span class="muted mt-1 block">Scores older than this are flagged “needs rescoring”.</span>
      </label>

      <label :for="`${formId}-ref`" class="block">
        <span class="label-base">External reference label</span>
        <input
          :id="`${formId}-ref`"
          v-model="draft.externalRefLabel"
          type="text"
          class="input-base"
          :disabled="!canManage"
        />
        <span class="muted mt-1 block"
          >Shown on projects in the pipeline, e.g. the ID in another CRM.</span
        >
      </label>

      <label :for="`${formId}-org`" class="block">
        <span class="label-base">Organisation label</span>
        <input
          :id="`${formId}-org`"
          v-model="draft.organisationLabel"
          type="text"
          class="input-base"
          :disabled="!canManage"
        />
        <span class="muted mt-1 block">What the CRM calls a unit in the organisation tree.</span>
      </label>

      <div v-if="canManage" class="flex justify-end md:col-span-2">
        <button type="submit" class="btn-primary" :disabled="saving">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>Save settings</span>
        </button>
      </div>
    </form>
  </AppCard>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { onMounted, ref, useId, watch } from 'vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import { useSettingsStore } from '@/stores/settings.store';
  import { useToastStore } from '@/stores/toast.store';
  import type { CrmSettings } from '@/types/config';

  defineProps<{ canManage: boolean }>();

  const settingsStore = useSettingsStore();
  const { crm } = storeToRefs(settingsStore);
  const formId = useId();
  const draft = ref<CrmSettings>({ ...crm.value });
  const errors = ref<string[]>([]);
  const saving = ref(false);

  onMounted(() => {
    void settingsStore.ensureLoaded();
  });

  watch(crm, (value) => {
    draft.value = { ...value };
  });

  const validate = (value: CrmSettings): string[] => {
    const problems: string[] = [];
    const isDays = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= 365;
    if (!isDays(value.inactiveAfterDays)) problems.push('Inactive after must be 1–365 days.');
    if (!isDays(value.rescoreAfterDays)) problems.push('Rescore after must be 1–365 days.');
    if (!value.externalRefLabel.trim()) problems.push('External reference label is required.');
    if (!value.organisationLabel.trim()) problems.push('Organisation label is required.');
    return problems;
  };

  const handleSave = async (): Promise<void> => {
    errors.value = validate(draft.value);
    if (errors.value.length) return;
    saving.value = true;
    const result = await settingsStore.saveCrm({
      ...draft.value,
      externalRefLabel: draft.value.externalRefLabel.trim(),
      organisationLabel: draft.value.organisationLabel.trim(),
    });
    saving.value = false;
    if (result.ok) useToastStore().success('Settings saved.');
  };
</script>
