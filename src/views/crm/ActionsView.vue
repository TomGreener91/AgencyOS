<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="CRM"
        description="Follow-ups agreed in touchpoints, and anything else someone has committed to."
      >
        <template #actions>
          <AppButton v-if="canEdit" variant="primary" class="group" @click="openForm()">
            <Plus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
            <span>New Action</span>
          </AppButton>
        </template>
      </AppPageHeader>
      <CrmTabs />

      <div class="mt-4 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-2xs">
        <div class="flex flex-wrap items-center gap-2">
          <AppSegmented
            label="Whose actions"
            :model-value="filters.mine === false ? 'all' : 'mine'"
            :options="[
              { value: 'mine', label: 'My actions', count: mineOpen },
              { value: 'all', label: 'All actions' },
            ]"
            @update:model-value="(v) => setFilter('mine', v === 'mine')"
          />
          <label :for="`${id}-q`" class="relative block min-w-48 flex-1">
            <span class="sr-only">Search actions</span>
            <Search
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              :id="`${id}-q`"
              type="text"
              placeholder="Search actions, touchpoints, people..."
              class="input-base border-0 bg-transparent py-1.5 ps-9 pe-3 shadow-none focus:bg-slate-50 focus:ring-0"
              :value="filters.q ?? ''"
              @input="setFilter('q', ($event.target as HTMLInputElement).value || undefined)"
            />
          </label>
          <AppSegmented
            label="Status"
            :model-value="filters.status ?? 'open'"
            :options="STATUS_OPTIONS"
            @update:model-value="(v) => setFilter('status', v)"
          />
          <AppButton
            variant="secondary"
            size="sm"
            class="group"
            :aria-expanded="panelOpen"
            :aria-controls="`${id}-panel`"
            @click="panelOpen = !panelOpen"
          >
            <SlidersHorizontal class="motion-icon-wiggle h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters</span>
            <span
              v-if="chips.length"
              class="rounded-full bg-blue-100 px-1.5 text-xs font-bold text-blue-800"
              >{{ chips.length }}</span
            >
          </AppButton>
        </div>
        <AppFilterPanel
          v-if="panelOpen"
          :id="`${id}-panel`"
          class="mt-3 grid grid-cols-2 gap-x-2 gap-y-3 border-t border-slate-100 pt-3 md:gap-x-3"
          :can-clear="chips.length > 0"
          @clear="clearAll"
        >
          <div class="space-y-1">
            <OrgUnitPicker
              :model-value="filters.scope"
              label="Within organisation"
              placeholder="Any organisation"
              @update:model-value="(v) => setFilter('scope', v)"
            />
            <label
              v-if="filters.scope"
              :for="`${id}-sub`"
              class="flex items-center gap-2 text-xs text-slate-600"
            >
              <input
                :id="`${id}-sub`"
                type="checkbox"
                class="h-3.5 w-3.5 rounded border-slate-300"
                :checked="filters.subUnits !== false"
                @change="setFilter('subUnits', ($event.target as HTMLInputElement).checked)"
              />
              Include sub-units
            </label>
          </div>
          <AppSearchableSelect
            v-if="filters.mine === false"
            label="Owner"
            :options="options.staff"
            :model-value="filters.ownerIds ?? []"
            placeholder="Anyone"
            @update:model-value="(v) => setFilter('ownerIds', v)"
          />
        </AppFilterPanel>
      </div>
    </template>

    <AppLoadingScreen v-if="!isLoaded" message="Loading actions..." />
    <template v-else>
      <div :id="listId" class="flex scroll-mt-4 flex-wrap items-center justify-between gap-3">
        <p class="text-sm font-medium text-slate-600">
          <template v-if="page.total !== undefined">
            {{ page.total }} action{{ page.total === 1 ? '' : 's' }}
          </template>
          <span v-if="filters.mine !== false && mineOverdue" class="font-semibold text-red-700">
            · {{ mineOverdue }} of yours overdue
          </span>
        </p>
      </div>
      <CrmFilterChips :chips="chips" @remove="removeChip" @clear="clearAll" />
      <p v-if="truncated" role="status" class="text-sm text-amber-800">
        Showing the newest matches only. Narrow the dates or filters to see older ones.
      </p>
      <AppCard v-if="page.items.length === 0">
        <p v-if="loading" class="text-sm text-slate-600">Loading actions...</p>
        <p v-else-if="error" role="alert" class="text-sm font-medium text-red-700">{{ error }}</p>
        <p v-else class="flex items-center gap-2 text-sm text-slate-600">
          <PartyPopper class="motion-icon-wiggle h-4 w-4 text-emerald-600" aria-hidden="true" />
          {{ emptyMessage }}
        </p>
      </AppCard>
      <AppCard v-else no-padding class="overflow-hidden">
        <ul class="divide-y divide-slate-100">
          <ActionListItem
            v-for="action in page.items"
            :key="action.id"
            :action="action"
            :can-edit="canEdit"
            @open="viewing = $event"
          />
        </ul>
      </AppCard>
      <AppPagination :cursor="page" noun="actions" :anchor-id="listId" @prev="prev" @next="next" />
    </template>

    <ActionViewModal
      :action="viewing"
      :can-edit="canEdit"
      @close="viewing = null"
      @edit="editFromView"
      @delete="deleteFromView"
      @changed="viewing = $event"
    />
    <ActionFormModal :is-open="formOpen" :action-id="editingId" @close="formOpen = false" />
    <AppConfirmModal
      :is-open="Boolean(deleteTarget)"
      title="Delete action"
      :message="`Delete “${deleteTarget?.text}”? This can't be undone.`"
      confirm-label="Delete"
      variant="danger"
      @confirm="confirmDelete"
      @cancel="deleteTarget = null"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { PartyPopper, Plus, Search, SlidersHorizontal } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import ActionFormModal from '@/components/crm/actions/ActionFormModal.vue';
  import ActionListItem from '@/components/crm/actions/ActionListItem.vue';
  import ActionViewModal from '@/components/crm/actions/ActionViewModal.vue';
  import CrmFilterChips from '@/components/crm/CrmFilterChips.vue';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppFilterPanel from '@/components/shared/ui/AppFilterPanel.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSegmented from '@/components/shared/ui/AppSegmented.vue';
  import { useActionList } from '@/composables/useActionList';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { ActionItem } from '@/types';
  import type { ActionStatus } from '@/utils/actionFilters';

  const STATUS_OPTIONS: { value: ActionStatus; label: string }[] = [
    { value: 'open', label: 'Open' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'done', label: 'Done' },
    { value: 'all', label: 'All' },
  ];

  const id = useId();
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const options = useCrmFilterOptions('touchpoint');
  const {
    filters,
    setFilter,
    clearAll,
    page,
    truncated,
    loading,
    error,
    next,
    prev,
    chips,
    removeChip,
    mineOpen,
    mineOverdue,
    isLoaded,
  } = useActionList();
  const panelOpen = ref(false);
  const listId = `${id}-list`;
  const formOpen = ref(false);
  const editingId = ref<string>();
  const deleteTarget = ref<ActionItem | null>(null);
  const viewing = ref<ActionItem | null>(null);

  const canEdit = computed(
    () =>
      authStore.hasAccess('touchpoints', 'create') || authStore.hasAccess('touchpoints', 'edit'),
  );
  const emptyMessage = computed(() =>
    filters.value.status === 'done' ? 'Nothing completed yet.' : 'Nothing to do here — nice.',
  );

  const openForm = (actionId?: string): void => {
    editingId.value = actionId;
    formOpen.value = true;
  };

  const editFromView = (actionId: string): void => {
    viewing.value = null;
    openForm(actionId);
  };

  const deleteFromView = (action: ActionItem): void => {
    viewing.value = null;
    deleteTarget.value = action;
  };

  const confirmDelete = async (): Promise<void> => {
    if (!deleteTarget.value) return;
    await crmStore.deleteAction(deleteTarget.value.id);
    deleteTarget.value = null;
  };
</script>
