<template>
  <AppModal
    :is-open="isOpen"
    :title="unit ? `Edit ${unit.name}` : `New ${organisationLabel.toLowerCase()}`"
    max-width="max-w-2xl"
    :close-on-backdrop="!saving"
    @close="emit('close')"
  >
    <form :id="formId" class="grid gap-4 md:grid-cols-2" @submit.prevent="handleSave">
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800 md:col-span-2"
      >
        {{ error }}
      </div>

      <label :for="`${formId}-name`" class="block md:col-span-2">
        <span class="label-base">Name</span>
        <input
          :id="`${formId}-name`"
          v-model="draft.name"
          type="text"
          required
          class="input-base"
        />
      </label>

      <div class="md:col-span-2">
        <OrgUnitPicker
          v-model="draft.parentId"
          label="Sits under (leave empty for top level)"
          :exclude-subtree-of="unit?.id"
        />
      </div>

      <label :for="`${formId}-type`" class="block">
        <span class="label-base">Unit type</span>
        <select :id="`${formId}-type`" v-model="draft.unitTypeId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="t in unitTypes" :key="t.id" :value="t.id">{{ t.name }}</option>
        </select>
      </label>

      <label v-if="isTopLevel" :for="`${formId}-rel`" class="block">
        <span class="label-base">Relationship</span>
        <select :id="`${formId}-rel`" v-model="draft.relationship" class="input-base">
          <option value="external">External organisation</option>
          <option value="internal">Internal (our own group)</option>
        </select>
      </label>
      <p v-else class="muted self-end">Internal/external is inherited from the top-level unit.</p>

      <label :for="`${formId}-sector`" class="block">
        <span class="label-base">Sector</span>
        <select :id="`${formId}-sector`" v-model="draft.sectorId" class="input-base">
          <option value="">{{ inheritHint('sectorId') }}</option>
          <option v-for="s in activeSectors" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </label>

      <label :for="`${formId}-market`" class="block">
        <span class="label-base">Market</span>
        <select :id="`${formId}-market`" v-model="draft.marketId" class="input-base">
          <option :value="undefined">{{ inheritHint('marketId') }}</option>
          <option v-for="m in markets" :key="m.id" :value="m.id">{{ m.name }}</option>
        </select>
      </label>

      <label :for="`${formId}-region`" class="block">
        <span class="label-base">Region</span>
        <select :id="`${formId}-region`" v-model="draft.regionId" class="input-base">
          <option :value="undefined">{{ inheritHint('regionId') }}</option>
          <option v-for="r in activeRegions" :key="r.id" :value="r.id">{{ r.name }}</option>
        </select>
      </label>

      <label :for="`${formId}-status`" class="block">
        <span class="label-base">Status</span>
        <select :id="`${formId}-status`" v-model="draft.status" class="input-base">
          <option value="Active">Active</option>
          <option value="Prospect">Prospect</option>
        </select>
      </label>

      <label :for="`${formId}-email`" class="block">
        <span class="label-base">General contact email</span>
        <input
          :id="`${formId}-email`"
          v-model="draft.contactEmail"
          type="email"
          class="input-base"
        />
      </label>

      <label :for="`${formId}-phone`" class="block">
        <span class="label-base">Phone</span>
        <input :id="`${formId}-phone`" v-model="draft.phone" type="tel" class="input-base" />
      </label>

      <label :for="`${formId}-web`" class="block">
        <span class="label-base">Website</span>
        <input
          :id="`${formId}-web`"
          v-model="draft.website"
          type="text"
          class="input-base"
          placeholder="example.org"
        />
      </label>

      <label :for="`${formId}-hq`" class="block md:col-span-2">
        <span class="label-base">Headquarters / address</span>
        <input :id="`${formId}-hq`" v-model="draft.headquarters" type="text" class="input-base" />
      </label>

      <div class="md:col-span-2">
        <AppSearchableSelect
          v-model="draft.ownerIds"
          label="Relationship owners"
          :options="staffOptions"
          placeholder="Select staff…"
        />
      </div>

      <div class="md:col-span-2">
        <AppTagPicker v-model="draft.tagIds" entity="organisation" />
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="emit('close')">
          Cancel
        </button>
        <button :form="formId" type="submit" class="btn-primary" :disabled="saving">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>{{ unit ? 'Save changes' : 'Create' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, onMounted, useId, watch } from 'vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppTagPicker from '@/components/shared/tags/AppTagPicker.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useOrgUnitForm } from '@/composables/useOrgUnitForm';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useConfigStore } from '@/stores/config.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import { useStaffStore } from '@/stores/staff.store';
  import type { Client } from '@/types';

  const props = withDefaults(
    defineProps<{ isOpen: boolean; unit?: Client | null; parentId?: string }>(),
    { unit: null, parentId: undefined },
  );
  const emit = defineEmits<{ close: []; saved: [id: string] }>();

  const formId = useId();
  const configLists = useConfigListsStore();
  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const { sectors, regions } = storeToRefs(configStore);
  const { staffList } = storeToRefs(staffStore);
  const { crm } = storeToRefs(useSettingsStore());
  const { draft, error, saving, isTopLevel, reset, inheritedLabel, save } = useOrgUnitForm();

  const organisationLabel = computed(() => crm.value.organisationLabel);
  const unitTypes = computed(() =>
    configLists.items('organisationUnitTypes', { keepId: draft.value.unitTypeId }),
  );
  const markets = computed(() => configLists.items('markets', { keepId: draft.value.marketId }));
  const activeSectors = computed(() =>
    sectors.value.filter((s) => !s.archived || s.id === draft.value.sectorId),
  );
  const activeRegions = computed(() =>
    regions.value.filter((r) => !r.archived || r.id === draft.value.regionId),
  );
  const staffOptions = computed(() =>
    staffList.value
      .filter((s) => !s.archived)
      .map((s) => ({ id: s.id, label: s.fullName, subLabel: s.jobTitle })),
  );

  onMounted(() => {
    void configStore.ensureLoaded();
    void staffStore.loadStaffDirectory(false);
  });

  watch(
    () => props.isOpen,
    (open) => {
      if (open) reset(props.unit ?? undefined, props.parentId);
    },
    { immediate: true },
  );

  const inheritHint = (field: 'sectorId' | 'marketId' | 'regionId'): string => {
    const inherited = inheritedLabel(field);
    return inherited ? `Inherited: ${inherited}` : '—';
  };

  const handleSave = async (): Promise<void> => {
    const id = await save();
    if (!id) return;
    emit('saved', id);
    emit('close');
  };
</script>
