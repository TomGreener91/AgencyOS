<template>
  <div class="space-y-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
      <label :for="searchId" class="relative block flex-1">
        <span class="sr-only">Filter the organisation tree</span>
        <Search
          class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
          aria-hidden="true"
        />
        <input
          :id="searchId"
          v-model="tree.query.value"
          type="search"
          placeholder="Find a unit by name…"
          class="input-base ps-9"
        />
      </label>
      <label :for="archivedId" class="flex items-center gap-2 text-sm font-medium text-slate-700">
        <input
          :id="archivedId"
          v-model="tree.showArchived.value"
          type="checkbox"
          class="h-4 w-4 rounded border-slate-300"
        />
        Show archived
      </label>
      <button v-if="tree.canEdit.value" type="button" class="btn-primary" @click="openCreate()">
        <Plus class="h-4 w-4" aria-hidden="true" />
        <span>New {{ organisationLabel.toLowerCase() }}</span>
      </button>
    </div>

    <AppLoader v-if="!crmStore.isLoaded" label="Loading organisations" />
    <template v-else>
      <AppCard v-for="section in sections" :key="section.key" :title="section.title" no-padding>
        <p v-if="section.units.length === 0" class="muted p-6">{{ section.empty }}</p>
        <ul v-else class="space-y-0.5 p-2">
          <OrgTreeNode v-for="unit in section.units" :key="unit.id" :unit="unit" :depth="0" />
        </ul>
      </AppCard>
    </template>

    <OrgUnitFormModal
      :is-open="formOpen"
      :unit="formUnit"
      :parent-id="formParentId"
      @close="formOpen = false"
    />

    <AppConfirmModal
      :is-open="Boolean(archiveTarget)"
      :title="archiveTarget?.archived ? 'Restore unit' : 'Archive unit'"
      :message="
        archiveTarget?.archived
          ? `Restore “${archiveTarget?.name}”?`
          : `Archive “${archiveTarget?.name}”? It and its sub-units are hidden from pickers; people, projects and history keep their link.`
      "
      :confirm-label="archiveTarget?.archived ? 'Restore' : 'Archive'"
      :variant="archiveTarget?.archived ? 'primary' : 'danger'"
      @confirm="confirmArchive"
      @cancel="archiveTarget = null"
    />
  </div>
</template>

<script setup lang="ts">
  import { Plus, Search } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, onMounted, provide, ref, useId } from 'vue';
  import OrgTreeNode from '@/components/crm/organisations/OrgTreeNode.vue';
  import OrgUnitFormModal from '@/components/crm/organisations/OrgUnitFormModal.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import { ORGANISATION_TREE_KEY, useOrganisationTree } from '@/composables/useOrganisationTree';
  import { useCrmStore } from '@/stores/crm.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import type { Client } from '@/types';

  const crmStore = useCrmStore();
  const { crm } = storeToRefs(useSettingsStore());
  const searchId = useId();
  const archivedId = useId();

  const formOpen = ref(false);
  const formUnit = ref<Client | null>(null);
  const formParentId = ref<string | undefined>(undefined);
  const archiveTarget = ref<Client | null>(null);

  const openCreate = (parentId?: string): void => {
    formUnit.value = null;
    formParentId.value = parentId;
    formOpen.value = true;
  };
  const openEdit = (unit: Client): void => {
    formUnit.value = unit;
    formParentId.value = undefined;
    formOpen.value = true;
  };

  const tree = {
    ...useOrganisationTree(),
    openCreate,
    openEdit,
    requestArchive: (u: Client) => (archiveTarget.value = u),
  };
  provide(ORGANISATION_TREE_KEY, tree);

  const organisationLabel = computed(() => crm.value.organisationLabel);
  const sections = computed(() => [
    {
      key: 'internal',
      title: 'Internal',
      units: tree.roots.value.internal,
      empty: 'No internal units yet.',
    },
    {
      key: 'external',
      title: 'External',
      units: tree.roots.value.external,
      empty: 'No external organisations yet.',
    },
  ]);

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const confirmArchive = async (): Promise<void> => {
    if (!archiveTarget.value) return;
    await tree.toggleArchived(archiveTarget.value);
    archiveTarget.value = null;
  };
</script>
