<template>
  <div class="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3">
    <p class="text-sm font-semibold text-slate-800">Add a new person</p>
    <div class="grid gap-3 md:grid-cols-2">
      <label :for="`${id}-name`" class="block">
        <span class="label-base">Full name *</span>
        <input :id="`${id}-name`" v-model="name" type="text" class="input-base" />
      </label>
      <label :for="`${id}-title`" class="block">
        <span class="label-base">Job title</span>
        <input :id="`${id}-title`" v-model="jobTitle" type="text" class="input-base" />
      </label>
      <div class="md:col-span-2">
        <OrgUnitPicker v-model="organisationId" label="Organisation or department" required />
      </div>
      <LevelSelect
        v-model="relationshipLevel"
        kind="relationship"
        label="Level of relationship"
        required
      />
      <LevelSelect
        v-model="importanceLevel"
        kind="importance"
        label="Level of importance"
        required
      />
    </div>
    <p v-if="error" role="alert" class="text-sm font-medium text-red-700">{{ error }}</p>
    <div class="flex justify-end gap-2">
      <button type="button" class="btn-ghost" @click="emit('cancel')">Cancel</button>
      <button type="button" class="btn-primary" :disabled="saving" @click="add">Add person</button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ref, useId } from 'vue';
  import LevelSelect from '@/components/crm/levels/LevelSelect.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import { useCrmStore } from '@/stores/crm.store';
  import { createEntityId } from '@/utils/id';

  const props = defineProps<{ defaultOrganisationId?: string }>();
  const emit = defineEmits<{ added: [id: string]; cancel: [] }>();

  const id = useId();
  const crmStore = useCrmStore();
  const name = ref('');
  const jobTitle = ref('');
  const organisationId = ref<string | undefined>(props.defaultOrganisationId);
  const relationshipLevel = ref<number | undefined>(undefined);
  const importanceLevel = ref<number | undefined>(undefined);
  const error = ref<string | null>(null);
  const saving = ref(false);

  const add = async (): Promise<void> => {
    if (!name.value.trim()) {
      error.value = 'Name is required.';
      return;
    }
    if (!organisationId.value) {
      error.value = 'Choose where they work.';
      return;
    }
    if (relationshipLevel.value === undefined || importanceLevel.value === undefined) {
      error.value = 'Choose a level of relationship and a level of importance.';
      return;
    }
    error.value = null;
    saving.value = true;
    const result = await crmStore.savePerson({
      id: createEntityId('pp'),
      fullName: name.value.trim(),
      organisationId: organisationId.value,
      jobTitle: jobTitle.value.trim() || undefined,
      isMainContact: false,
      relationshipLevel: relationshipLevel.value,
      importanceLevel: importanceLevel.value,
      sectorIds: [],
      supportingOwnerIds: [],
      tagIds: [],
      connections: [],
      playbook: {},
      links: [],
      createdAt: '',
      createdBy: '',
      updatedAt: '',
    });
    saving.value = false;
    if (result.ok && result.id) emit('added', result.id);
    else error.value = result.error ?? 'Unable to add this person.';
  };
</script>
