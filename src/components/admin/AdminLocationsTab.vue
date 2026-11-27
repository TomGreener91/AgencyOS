<template>
  <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
    <!-- Regions Panel -->
    <AppCard no-padding class="overflow-hidden">
      <div class="flex items-center justify-between border-b border-slate-100 px-6 py-4">
        <h2 class="text-lg font-bold text-slate-900">Regions</h2>
        <button
          v-if="canManage"
          type="button"
          class="btn-primary px-3 py-1.5 text-xs"
          @click="openModal('region', null)"
        >
          <Plus class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Region</span>
        </button>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-6 py-3 text-start">Region Name</th>
              <th scope="col" class="px-6 py-3 text-end">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="filteredRegions.length === 0">
              <td colspan="2" class="p-6 text-center text-sm text-slate-600">
                No regions defined.
              </td>
            </tr>
            <tr
              v-for="region in filteredRegions"
              :key="region.id"
              class="hover:bg-slate-50"
              :class="region.archived ? 'bg-slate-50/70 opacity-75' : ''"
            >
              <td class="px-6 py-3 font-semibold text-slate-900">
                <div class="flex items-center gap-2">
                  <span :class="region.archived ? 'italic' : ''">{{ region.name }}</span>
                  <AppBadge v-if="region.archived" variant="neutral">Archived</AppBadge>
                </div>
              </td>
              <td class="px-6 py-3 text-end">
                <div v-if="canManage" class="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    :aria-label="`Edit ${region.name}`"
                    title="Edit Region"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                    @click="openModal('region', region)"
                  >
                    <Edit2 class="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    :aria-label="
                      region.archived ? `Restore ${region.name}` : `Archive ${region.name}`
                    "
                    :title="region.archived ? 'Restore Region' : 'Archive Region'"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:outline-none"
                    :class="region.archived ? 'hover:text-emerald-700' : 'hover:text-red-700'"
                    @click="confirmTarget = { kind: 'region', item: region }"
                  >
                    <ArchiveRestore v-if="region.archived" class="h-4 w-4" aria-hidden="true" />
                    <Archive v-else class="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <span v-else class="text-xs text-slate-500">Read-only</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <!-- Offices Panel -->
    <AppCard no-padding class="overflow-hidden">
      <div class="flex items-center justify-between border-b border-slate-100 px-6 py-4">
        <h2 class="text-lg font-bold text-slate-900">Offices</h2>
        <button
          v-if="canManage"
          type="button"
          class="btn-primary px-3 py-1.5 text-xs"
          @click="openModal('office', null)"
        >
          <Plus class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Office</span>
        </button>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-6 py-3 text-start">Office &amp; Region</th>
              <th scope="col" class="px-6 py-3 text-end">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="filteredOffices.length === 0">
              <td colspan="2" class="p-6 text-center text-sm text-slate-600">
                No offices defined.
              </td>
            </tr>
            <tr
              v-for="office in filteredOffices"
              :key="office.id"
              class="hover:bg-slate-50"
              :class="office.archived ? 'bg-slate-50/70 opacity-75' : ''"
            >
              <td class="px-6 py-3">
                <div class="flex items-center gap-2 font-semibold text-slate-900">
                  <span :class="office.archived ? 'italic' : ''">{{ office.name }}</span>
                  <AppBadge v-if="office.archived" variant="neutral">Archived</AppBadge>
                </div>
                <div class="text-xs text-slate-600">
                  {{ regionLookup.get(office.regionId)?.name ?? 'No Region' }}
                </div>
              </td>
              <td class="px-6 py-3 text-end">
                <div v-if="canManage" class="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    :aria-label="`Edit ${office.name}`"
                    title="Edit Office"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                    @click="openModal('office', office)"
                  >
                    <Edit2 class="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    :aria-label="
                      office.archived ? `Restore ${office.name}` : `Archive ${office.name}`
                    "
                    :title="office.archived ? 'Restore Office' : 'Archive Office'"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:outline-none"
                    :class="office.archived ? 'hover:text-emerald-700' : 'hover:text-red-700'"
                    @click="confirmTarget = { kind: 'office', item: office }"
                  >
                    <ArchiveRestore v-if="office.archived" class="h-4 w-4" aria-hidden="true" />
                    <Archive v-else class="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <span v-else class="text-xs text-slate-500">Read-only</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <AppModal
      :is-open="isModalOpen"
      :title="
        modalKind === 'region'
          ? editingLocation
            ? 'Edit Region'
            : 'Add Region'
          : editingLocation
            ? 'Edit Office'
            : 'Add Office'
      "
      max-width="max-w-md"
      :close-on-backdrop="!processing"
      @close="isModalOpen = false"
    >
      <form :id="formId" class="space-y-4" @submit.prevent="saveLocation">
        <div
          v-if="formError"
          role="alert"
          class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {{ formError }}
        </div>

        <label :for="nameId" class="block">
          <span class="label-base">{{
            modalKind === 'region' ? 'Region Name' : 'Office Name'
          }}</span>
          <input
            :id="nameId"
            v-model="locName"
            type="text"
            required
            :placeholder="modalKind === 'region' ? 'e.g. UK & Europe' : 'e.g. London'"
            class="input-base"
          />
        </label>

        <AppSearchableSelect
          v-if="modalKind === 'office'"
          label="Region"
          placeholder="Select a region..."
          :options="regionOptions"
          :model-value="locRegionId ? [locRegionId] : []"
          :multi="false"
          @update:model-value="(ids) => (locRegionId = ids[0] ?? '')"
        />
      </form>

      <template #footer>
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            class="btn-secondary"
            :disabled="processing"
            @click="isModalOpen = false"
          >
            Cancel
          </button>
          <button :form="formId" type="submit" :disabled="processing" class="btn-primary">
            <AppLoader v-if="processing" :size="16" label="Saving" color-class="text-white" />
            <span>{{ editingLocation ? 'Save Changes' : 'Save' }}</span>
          </button>
        </div>
      </template>
    </AppModal>

    <AppConfirmModal
      :is-open="Boolean(confirmTarget)"
      :title="confirmTitle"
      :message="confirmMessage"
      :confirm-label="confirmTarget?.item.archived ? 'Restore' : 'Archive'"
      :variant="confirmTarget?.item.archived ? 'primary' : 'danger'"
      :loading="processing"
      @confirm="confirmToggleArchive"
      @cancel="confirmTarget = null"
    />
  </div>
</template>

<script setup lang="ts">
  import { Archive, ArchiveRestore, Edit2, Plus } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { dataService } from '@/services/data.service';
  import { useConfigStore } from '@/stores/config.store';
  import { useToastStore } from '@/stores/toast.store';
  import type { Office, Region, SelectOption } from '@/types';
  import { createEntityId } from '@/utils/id';
  import { logger } from '@/utils/logger';

  const props = defineProps<{
    showArchived: boolean;
    canManage: boolean;
    onRefresh: () => Promise<void>;
  }>();

  const configStore = useConfigStore();
  const toastStore = useToastStore();
  const { regions, offices } = storeToRefs(configStore);

  const formId = useId();
  const nameId = useId();

  const processing = ref(false);
  const isModalOpen = ref(false);
  const modalKind = ref<'region' | 'office'>('region');
  const editingLocation = ref<Region | Office | null>(null);
  const locName = ref('');
  const locRegionId = ref('');
  const formError = ref<string | null>(null);

  const confirmTarget = ref<
    { kind: 'region'; item: Region } | { kind: 'office'; item: Office } | null
  >(null);

  const filteredRegions = computed(() =>
    regions.value
      .filter((r) => (props.showArchived ? true : !r.archived))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  const filteredOffices = computed(() =>
    offices.value
      .filter((o) => (props.showArchived ? true : !o.archived))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  const regionLookup = computed(() => new Map(regions.value.map((r) => [r.id, r])));

  const regionOptions = computed<SelectOption[]>(() =>
    regions.value
      .filter((r) => !r.archived)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((r) => ({ id: r.id, label: r.name })),
  );

  const confirmTitle = computed(() => {
    if (!confirmTarget.value) return '';
    const verb = confirmTarget.value.item.archived ? 'Restore' : 'Archive';
    const noun = confirmTarget.value.kind === 'region' ? 'Region' : 'Office';
    return `${verb} ${noun}`;
  });

  const confirmMessage = computed(() => {
    if (!confirmTarget.value) return '';
    const action = confirmTarget.value.item.archived ? 'Restore' : 'Archive';
    return `${action} "${confirmTarget.value.item.name}"?`;
  });

  const openModal = (kind: 'region' | 'office', item: Region | Office | null): void => {
    if (!props.canManage) return;
    modalKind.value = kind;
    editingLocation.value = item;
    locName.value = item?.name ?? '';
    locRegionId.value =
      kind === 'office'
        ? item && 'regionId' in item
          ? item.regionId
          : (regionOptions.value[0]?.id ?? '')
        : '';
    formError.value = null;
    isModalOpen.value = true;
  };

  const saveLocation = async (): Promise<void> => {
    if (!props.canManage || processing.value) return;
    const trimmed = locName.value.trim();
    if (!trimmed) {
      formError.value = 'Name is required.';
      return;
    }

    if (modalKind.value === 'office' && !locRegionId.value) {
      formError.value = 'Please select a region for this office.';
      return;
    }

    formError.value = null;

    if (modalKind.value === 'region') {
      const duplicate = regions.value.find(
        (r) =>
          r.id !== editingLocation.value?.id &&
          r.name.trim().toLowerCase() === trimmed.toLowerCase(),
      );
      if (duplicate) {
        if (editingLocation.value || !duplicate.archived) {
          formError.value = 'A region with this name already exists.';
          return;
        }
        processing.value = true;
        try {
          await dataService.updateRegion({ ...duplicate, name: trimmed, archived: false });
          await props.onRefresh();
          toastStore.success(`Restored archived region "${trimmed}".`);
          isModalOpen.value = false;
        } catch (err: unknown) {
          logger.error('Failed to restore region:', err);
          formError.value = 'Unable to restore archived region.';
        } finally {
          processing.value = false;
        }
        return;
      }

      processing.value = true;
      try {
        if (editingLocation.value) {
          await dataService.updateRegion({
            ...editingLocation.value,
            name: trimmed,
          });
          toastStore.success(`Updated region "${trimmed}".`);
        } else {
          await dataService.addRegion({
            id: createEntityId('reg'),
            name: trimmed,
            archived: false,
          });
          toastStore.success(`Added region "${trimmed}".`);
        }
        await props.onRefresh();
        isModalOpen.value = false;
      } catch (err: unknown) {
        logger.error('Failed to save region:', err);
        formError.value = 'Unable to save region.';
      } finally {
        processing.value = false;
      }
      return;
    }

    const duplicateOffice = offices.value.find(
      (o) =>
        o.id !== editingLocation.value?.id && o.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicateOffice) {
      if (editingLocation.value || !duplicateOffice.archived) {
        formError.value = 'An office with this name already exists.';
        return;
      }
      processing.value = true;
      try {
        await dataService.updateOffice({
          ...duplicateOffice,
          name: trimmed,
          regionId: locRegionId.value,
          archived: false,
        });
        await props.onRefresh();
        toastStore.success(`Restored archived office "${trimmed}".`);
        isModalOpen.value = false;
      } catch (err: unknown) {
        logger.error('Failed to restore office:', err);
        formError.value = 'Unable to restore archived office.';
      } finally {
        processing.value = false;
      }
      return;
    }

    processing.value = true;
    try {
      if (editingLocation.value) {
        await dataService.updateOffice({
          ...(editingLocation.value as Office),
          name: trimmed,
          regionId: locRegionId.value,
        });
        toastStore.success(`Updated office "${trimmed}".`);
      } else {
        await dataService.addOffice({
          id: createEntityId('off'),
          name: trimmed,
          regionId: locRegionId.value,
          archived: false,
        });
        toastStore.success(`Added office "${trimmed}".`);
      }
      await props.onRefresh();
      isModalOpen.value = false;
    } catch (err: unknown) {
      logger.error('Failed to save office:', err);
      formError.value = 'Unable to save office.';
    } finally {
      processing.value = false;
    }
  };

  const confirmToggleArchive = async (): Promise<void> => {
    const target = confirmTarget.value;
    if (!props.canManage || !target || processing.value) return;

    processing.value = true;
    try {
      if (target.kind === 'region') {
        if (target.item.archived) {
          await dataService.updateRegion({ ...target.item, archived: false });
          toastStore.success(`Restored region "${target.item.name}".`);
        } else {
          await dataService.deleteRegion(target.item.id);
          toastStore.success(`Archived region "${target.item.name}".`);
        }
      } else {
        if (target.item.archived) {
          await dataService.updateOffice({ ...target.item, archived: false });
          toastStore.success(`Restored office "${target.item.name}".`);
        } else {
          await dataService.deleteOffice(target.item.id);
          toastStore.success(`Archived office "${target.item.name}".`);
        }
      }
      await props.onRefresh();
      confirmTarget.value = null;
    } catch (err: unknown) {
      logger.error('Failed to update location archive status:', err);
      toastStore.error('Unable to update location archive status.');
    } finally {
      processing.value = false;
    }
  };
</script>
