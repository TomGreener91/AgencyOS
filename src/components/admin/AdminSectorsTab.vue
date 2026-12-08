<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm font-medium text-slate-600">
        {{ filteredSectors.length }} {{ filteredSectors.length === 1 ? 'sector' : 'sectors' }}
      </p>
      <AppButton v-if="canManage" variant="primary" size="sm" @click="openAddModal">
        <Plus class="h-4 w-4" aria-hidden="true" />
        <span>Add Sector</span>
      </AppButton>
    </div>

    <AppCard no-padding class="overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-6 py-4 text-start">Sector Name</th>
              <th scope="col" class="px-6 py-4 text-end">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="filteredSectors.length === 0">
              <td colspan="2" class="p-8 text-center text-sm text-slate-600">
                No sectors defined matching current filter.
              </td>
            </tr>
            <tr
              v-for="sector in filteredSectors"
              :key="sector.id"
              class="hover:bg-slate-50"
              :class="sector.archived ? 'bg-slate-50/70 opacity-75' : ''"
            >
              <td class="px-6 py-4 font-bold text-slate-900">
                <div class="flex items-center gap-2">
                  <span :class="sector.archived ? 'italic' : ''">{{ sector.name }}</span>
                  <AppBadge v-if="sector.archived" variant="neutral">Archived</AppBadge>
                </div>
              </td>
              <td class="px-6 py-4 text-end">
                <div v-if="canManage" class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    :aria-label="`Edit ${sector.name}`"
                    title="Edit Sector"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                    @click="openEditModal(sector)"
                  >
                    <Edit2 class="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    :aria-label="
                      sector.archived ? `Restore ${sector.name}` : `Archive ${sector.name}`
                    "
                    :title="sector.archived ? 'Restore Sector' : 'Archive Sector'"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:outline-none"
                    :class="sector.archived ? 'hover:text-emerald-700' : 'hover:text-red-700'"
                    @click="archiveTarget = sector"
                  >
                    <ArchiveRestore v-if="sector.archived" class="h-4 w-4" aria-hidden="true" />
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
      :title="editingSector ? 'Edit Sector' : 'Add New Sector'"
      max-width="max-w-md"
      :close-on-backdrop="!processing"
      :dirty="dirty"
      @close="isModalOpen = false"
    >
      <form :id="formId" class="space-y-4" @submit.prevent="saveSector">
        <div
          v-if="formError"
          role="alert"
          class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {{ formError }}
        </div>

        <label :for="sectorNameId" class="block">
          <span class="label-base">Sector Name</span>
          <input
            :id="sectorNameId"
            v-model="sectorName"
            type="text"
            required
            placeholder="e.g. Technology, Retail, Healthcare"
            class="input-base"
          />
        </label>
      </form>

      <template #footer="{ requestClose }">
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="btn-secondary" :disabled="processing" @click="requestClose">
            Cancel
          </button>
          <button :form="formId" type="submit" :disabled="processing" class="btn-primary">
            <AppLoader v-if="processing" :size="16" label="Saving" color-class="text-white" />
            <span>{{ editingSector ? 'Save Changes' : 'Add Sector' }}</span>
          </button>
        </div>
      </template>
    </AppModal>

    <AppConfirmModal
      :is-open="Boolean(archiveTarget)"
      :title="archiveTarget?.archived ? 'Restore Sector' : 'Archive Sector'"
      :message="archiveConfirmMessage"
      :confirm-label="archiveTarget?.archived ? 'Restore' : 'Archive'"
      :variant="archiveTarget?.archived ? 'primary' : 'danger'"
      :loading="processing"
      @confirm="confirmToggleArchive"
      @cancel="archiveTarget = null"
    />
  </div>
</template>

<script setup lang="ts">
  import { Archive, ArchiveRestore, Edit2, Plus } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import { dataService } from '@/services/data.service';
  import { useConfigStore } from '@/stores/config.store';
  import { useToastStore } from '@/stores/toast.store';
  import type { Sector } from '@/types';
  import { createEntityId } from '@/utils/id';
  import { logger } from '@/utils/logger';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

  const props = defineProps<{
    showArchived: boolean;
    canManage: boolean;
    onRefresh: () => Promise<void>;
  }>();

  const configStore = useConfigStore();
  const toastStore = useToastStore();
  const { sectors } = storeToRefs(configStore);

  const formId = useId();
  const sectorNameId = useId();

  const processing = ref(false);
  const isModalOpen = ref(false);
  const editingSector = ref<Sector | null>(null);
  const sectorName = ref('');
  const formError = ref<string | null>(null);
  const { dirty } = useUnsavedChanges(
    () => isModalOpen.value,
    () => sectorName.value,
  );
  const archiveTarget = ref<Sector | null>(null);

  const filteredSectors = computed(() =>
    sectors.value
      .filter((s) => (props.showArchived ? true : !s.archived))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  const archiveConfirmMessage = computed(() => {
    const target = archiveTarget.value;
    if (!target) return '';
    if (target.archived) {
      return `Restore sector "${target.name}"?`;
    }
    return `Archive sector "${target.name}"? Existing organisations will retain their sector reference.`;
  });

  const openAddModal = (): void => {
    if (!props.canManage) return;
    editingSector.value = null;
    sectorName.value = '';
    formError.value = null;
    isModalOpen.value = true;
  };

  const openEditModal = (sector: Sector): void => {
    if (!props.canManage) return;
    editingSector.value = sector;
    sectorName.value = sector.name;
    formError.value = null;
    isModalOpen.value = true;
  };

  const saveSector = async (): Promise<void> => {
    if (!props.canManage || processing.value) return;
    const trimmed = sectorName.value.trim();
    if (!trimmed) {
      formError.value = 'Sector name is required.';
      return;
    }

    const duplicate = sectors.value.find(
      (s) =>
        s.id !== editingSector.value?.id && s.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      if (editingSector.value || !duplicate.archived) {
        formError.value = 'A sector with this name already exists.';
        return;
      }

      processing.value = true;
      try {
        await dataService.updateSector({ ...duplicate, name: trimmed, archived: false });
        await props.onRefresh();
        toastStore.success(`Restored archived sector "${trimmed}".`);
        isModalOpen.value = false;
      } catch (err: unknown) {
        logger.error('Failed to restore archived sector:', err);
        formError.value = 'Unable to restore archived sector.';
      } finally {
        processing.value = false;
      }
      return;
    }

    processing.value = true;
    formError.value = null;
    try {
      if (editingSector.value) {
        await dataService.updateSector({ ...editingSector.value, name: trimmed });
        toastStore.success(`Updated sector "${trimmed}".`);
      } else {
        await dataService.addSector({
          id: createEntityId('sec'),
          name: trimmed,
          archived: false,
        });
        toastStore.success(`Added sector "${trimmed}".`);
      }
      await props.onRefresh();
      isModalOpen.value = false;
    } catch (err: unknown) {
      logger.error('Failed to save sector:', err);
      formError.value = 'Unable to save sector.';
    } finally {
      processing.value = false;
    }
  };

  const confirmToggleArchive = async (): Promise<void> => {
    const target = archiveTarget.value;
    if (!props.canManage || !target || processing.value) return;

    processing.value = true;
    try {
      if (target.archived) {
        await dataService.updateSector({ ...target, archived: false });
        toastStore.success(`Restored sector "${target.name}".`);
      } else {
        await dataService.deleteSector(target.id);
        toastStore.success(`Archived sector "${target.name}".`);
      }
      await props.onRefresh();
      archiveTarget.value = null;
    } catch (err: unknown) {
      logger.error('Failed to update sector archive status:', err);
      toastStore.error('Unable to update sector archive status.');
    } finally {
      processing.value = false;
    }
  };
</script>
