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
        class="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-2xs"
      >
        <label :for="searchId" class="relative block min-w-56 flex-1">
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
        :id="section.paged ? listId : undefined"
        :key="section.key"
        class="scroll-mt-4 space-y-3"
        :aria-labelledby="`${section.key}-heading`"
      >
        <h2 :id="`${section.key}-heading`" class="text-lg">{{ section.title }}</h2>
        <div
          v-if="section.units.length === 0"
          class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center text-sm font-medium text-slate-600"
        >
          {{ section.empty }}
        </div>
        <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          <OrgCard
            v-for="unit in section.units"
            :key="unit.id"
            :unit="unit"
            :counts="countsFor(unit.id)"
            :show-path="section.key === 'matches'"
          />
        </div>
        <AppPagination
          v-if="section.paged"
          :page="page"
          noun="organisations"
          :anchor-id="listId"
          @change="setPage"
        />
      </section>
    </template>

    <template v-else>
      <AppCard
        v-for="section in treeSections"
        :id="section.paged ? listId : undefined"
        :key="section.key"
        :title="section.title"
        no-padding
        class="scroll-mt-4"
      >
        <p v-if="section.units.length === 0" class="muted p-6">{{ section.empty }}</p>
        <ul v-else class="space-y-0.5 p-2">
          <OrgTreeNode v-for="unit in section.units" :key="unit.id" :unit="unit" :depth="0" />
        </ul>
        <AppPagination
          v-if="section.paged"
          class="border-t border-slate-100 px-4 py-3"
          :page="page"
          noun="organisations"
          :anchor-id="listId"
          @change="setPage"
        />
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
          : `Archive “${archiveTarget?.name}”? It and its sub-units are hidden from pickers; people, projects and touchpoints keep their link.`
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
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import AppSegmented from '@/components/shared/ui/AppSegmented.vue';
  import { ORGANISATION_TREE_KEY, useOrganisationTree } from '@/composables/useOrganisationTree';
  import { PAGE_SIZE, usePagination } from '@/composables/usePagination';
  import { useCrmStore } from '@/stores/crm.store';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import type { Organisation } from '@/types';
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
  const listId = `${useId()}-list`;
  const view = ref<'cards' | 'structure'>('cards');

  const formOpen = ref(false);
  const formUnit = ref<Organisation | null>(null);
  const formParentId = ref<string | undefined>(undefined);
  const archiveTarget = ref<Organisation | null>(null);

  const openCreate = (parentId?: string): void => {
    formUnit.value = null;
    formParentId.value = parentId;
    formOpen.value = true;
  };
  const openEdit = (unit: Organisation): void => {
    formUnit.value = unit;
    formParentId.value = undefined;
    formOpen.value = true;
  };

  const tree = {
    ...useOrganisationTree(),
    openCreate,
    openEdit,
    requestArchive: (unit: Organisation) => (archiveTarget.value = unit),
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

  // External organisations (or search matches) are the list that grows, so that is the one paged;
  // internal top-level units are few and stay in full.
  const searching = computed(() => view.value === 'cards' && Boolean(tree.query.value.trim()));
  const pagedUnits = computed(() => (searching.value ? matches.value : tree.roots.value.external));
  const { page, setPage } = usePagination(pagedUnits, {
    pageSize: PAGE_SIZE.cards,
    queryKey: 'page',
    resetOn: () => [tree.query.value, tree.showArchived.value, view.value].join('|'),
  });

  const externalSection = computed(() => ({
    key: 'external',
    title: 'External organisations',
    units: page.value.items,
    empty: 'No external organisations yet.',
    paged: true,
  }));
  const internalSection = computed(() => ({
    key: 'internal',
    title: 'Internal',
    units: tree.roots.value.internal,
    empty: 'No internal units yet.',
    paged: false,
  }));

  const cardSections = computed(() =>
    searching.value
      ? [
          {
            key: 'matches',
            title: 'Matching units',
            units: page.value.items,
            empty: 'Nothing matches your search.',
            paged: true,
          },
        ]
      : [externalSection.value, internalSection.value],
  );

  const treeSections = computed(() => [externalSection.value, internalSection.value]);

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const confirmArchive = async (): Promise<void> => {
    if (!archiveTarget.value) return;
    await tree.toggleArchived(archiveTarget.value);
    archiveTarget.value = null;
  };
</script>
