<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="CRM"
        description="Organisations, departments and teams — internal and external."
      >
        <template #actions>
          <AppButton v-if="tree.canEdit.value" variant="primary" @click="openCreate()">
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Add {{ organisationLabel }}</span>
          </AppButton>
        </template>
      </AppPageHeader>
      <CrmTabs />

      <div
        class="mt-4 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-2xs md:flex-row md:items-center"
      >
        <label :for="searchId" class="relative block flex-1">
          <span class="sr-only">Search organisations and departments</span>
          <Search
            class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            :id="searchId"
            v-model="tree.query.value"
            type="text"
            placeholder="Search organisations and departments..."
            class="input-base border-0 bg-transparent py-1.5 ps-9 pe-3 shadow-none focus:bg-slate-50 focus:ring-0"
          />
        </label>
        <AppSegmented v-model="view" :options="VIEWS" label="Layout" />
        <label
          :for="archivedId"
          class="flex items-center gap-2 px-2 text-sm font-medium text-slate-700"
        >
          <input
            :id="archivedId"
            v-model="tree.showArchived.value"
            type="checkbox"
            class="h-4 w-4 rounded border-slate-300"
          />
          Show archived
        </label>
      </div>
    </template>

    <AppLoadingScreen v-if="!crmStore.isLoaded" message="Loading organisations..." />

    <template v-else-if="view === 'cards'">
      <section
        v-for="section in cardSections"
        :key="section.key"
        class="space-y-3"
        :aria-labelledby="`${section.key}-heading`"
      >
        <h2 :id="`${section.key}-heading`" class="text-lg">{{ section.title }}</h2>
        <div
          v-if="section.units.length === 0"
          class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center text-sm font-medium text-slate-600"
        >
          {{ section.empty }}
        </div>
        <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <OrgCard
            v-for="unit in section.units"
            :key="unit.id"
            :unit="unit"
            :counts="countsFor(unit.id)"
            :show-path="section.key === 'matches'"
          />
        </div>
      </section>
    </template>

    <template v-else>
      <AppCard v-for="section in treeSections" :key="section.key" :title="section.title" no-padding>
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
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { LayoutGrid, ListTree, Plus, Search } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, onMounted, provide, ref, useId } from 'vue';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import OrgCard from '@/components/crm/organisations/OrgCard.vue';
  import OrgTreeNode from '@/components/crm/organisations/OrgTreeNode.vue';
  import OrgUnitFormModal from '@/components/crm/organisations/OrgUnitFormModal.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppSegmented from '@/components/shared/ui/AppSegmented.vue';
  import { ORGANISATION_TREE_KEY, useOrganisationTree } from '@/composables/useOrganisationTree';
  import { useCrmStore } from '@/stores/crm.store';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import type { Client } from '@/types';
  import { normaliseSearchText } from '@/utils/text';

  const VIEWS = [
    { value: 'cards', label: 'Cards', icon: LayoutGrid },
    { value: 'structure', label: 'Structure', icon: ListTree },
  ] as const;

  const crmStore = useCrmStore();
  const { orgIndex } = storeToRefs(crmStore);
  const { crm } = useCrmSettings();
  const searchId = useId();
  const archivedId = useId();
  const view = ref<'cards' | 'structure'>('cards');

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
    requestArchive: (unit: Client) => (archiveTarget.value = unit),
  };
  provide(ORGANISATION_TREE_KEY, tree);

  const organisationLabel = computed(() => crm.value.organisationLabel);
  const countsFor = (id: string) => tree.counts.value.get(id) ?? { people: 0, openPipeline: 0 };

  const matches = computed(() => {
    const q = normaliseSearchText(tree.query.value);
    if (!q) return [];
    return [...orgIndex.value.byId.values()]
      .filter(
        (u) => (tree.showArchived.value || !u.archived) && normaliseSearchText(u.name).includes(q),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  const cardSections = computed(() =>
    tree.query.value.trim()
      ? [
          {
            key: 'matches',
            title: 'Matching units',
            units: matches.value,
            empty: 'Nothing matches your search.',
          },
        ]
      : [
          {
            key: 'external',
            title: 'External organisations',
            units: tree.roots.value.external,
            empty: 'No external organisations yet.',
          },
          {
            key: 'internal',
            title: 'Internal',
            units: tree.roots.value.internal,
            empty: 'No internal units yet.',
          },
        ],
  );

  const treeSections = computed(() => [
    {
      key: 'external',
      title: 'External organisations',
      units: tree.roots.value.external,
      empty: 'No external organisations yet.',
    },
    {
      key: 'internal',
      title: 'Internal',
      units: tree.roots.value.internal,
      empty: 'No internal units yet.',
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
