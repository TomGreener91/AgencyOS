<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm font-medium text-slate-600">
        {{ filteredRoles.length }} {{ filteredRoles.length === 1 ? 'role' : 'roles' }}
      </p>
      <AppButton v-if="canManage" variant="primary" size="sm" @click="openAddModal">
        <Plus class="h-4 w-4" aria-hidden="true" />
        <span>Add Role</span>
      </AppButton>
    </div>

    <AppCard no-padding class="overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-6 py-4 text-start">Role Name</th>
              <th scope="col" class="px-6 py-4 text-start">Band</th>
              <th scope="col" class="px-6 py-4 text-end">Rate</th>
              <th scope="col" class="px-6 py-4 text-end">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="filteredRoles.length === 0">
              <td colspan="4" class="p-8 text-center text-sm text-slate-600">
                No roles defined matching current filter.
              </td>
            </tr>
            <tr
              v-for="role in filteredRoles"
              :key="role.id"
              class="hover:bg-slate-50"
              :class="role.archived ? 'bg-slate-50/70 opacity-75' : ''"
            >
              <td class="px-6 py-4 font-bold text-slate-900">
                <div class="flex items-center gap-2">
                  <span :class="role.archived ? 'italic' : ''">{{ role.roleName }}</span>
                  <AppBadge v-if="role.archived" variant="neutral">Archived</AppBadge>
                </div>
              </td>
              <td class="px-6 py-4">
                <AppBadge :variant="getBandVariant(role.band)">{{ role.band }}</AppBadge>
              </td>
              <td class="px-6 py-4 text-end font-semibold text-slate-900">
                £{{ role.hourlyRate }}/hr
              </td>
              <td class="px-6 py-4 text-end">
                <div v-if="canManage" class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    :aria-label="`Edit ${role.roleName}`"
                    title="Edit Role"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                    @click="openEditModal(role)"
                  >
                    <Edit2 class="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    :aria-label="
                      role.archived ? `Restore ${role.roleName}` : `Archive ${role.roleName}`
                    "
                    :title="role.archived ? 'Restore Role' : 'Archive Role'"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:outline-none"
                    :class="role.archived ? 'hover:text-emerald-700' : 'hover:text-red-700'"
                    @click="archiveTarget = role"
                  >
                    <ArchiveRestore v-if="role.archived" class="h-4 w-4" aria-hidden="true" />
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
      :title="editingRole ? 'Edit Role' : 'Add Role'"
      max-width="max-w-md"
      :close-on-backdrop="!processing"
      :dirty="dirty"
      @close="isModalOpen = false"
    >
      <form :id="formId" class="space-y-4" @submit.prevent="saveRole">
        <div
          v-if="formError"
          role="alert"
          class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {{ formError }}
        </div>

        <label :for="roleNameId" class="block">
          <span class="label-base">Role Title</span>
          <input
            :id="roleNameId"
            v-model="form.roleName"
            type="text"
            required
            placeholder="e.g. Creative Lead"
            class="input-base"
          />
        </label>

        <AppSearchableSelect
          label="Band"
          placeholder="Select rate band..."
          :options="BAND_OPTIONS"
          :model-value="[form.band]"
          :multi="false"
          @update:model-value="(ids) => (form.band = (ids[0] as RateBand) ?? 'Mid')"
        />

        <label :for="hourlyRateId" class="block">
          <span class="label-base">Hourly Rate (£)</span>
          <input
            :id="hourlyRateId"
            v-model.number="form.hourlyRate"
            type="number"
            min="0"
            step="1"
            required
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
            <span>{{ editingRole ? 'Save Changes' : 'Add Role' }}</span>
          </button>
        </div>
      </template>
    </AppModal>

    <AppConfirmModal
      :is-open="Boolean(archiveTarget)"
      :title="archiveTarget?.archived ? 'Restore Role' : 'Archive Role'"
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
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { dataService } from '@/services/data.service';
  import { useConfigStore } from '@/stores/config.store';
  import { useToastStore } from '@/stores/toast.store';
  import type { RateBand, SelectOption, StaffRole } from '@/types';
  import { formatDateKey } from '@/utils/date';
  import { createEntityId } from '@/utils/id';
  import { logger } from '@/utils/logger';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

  const props = defineProps<{
    showArchived: boolean;
    canManage: boolean;
    onRefresh: () => Promise<void>;
  }>();

  const BAND_OPTIONS: SelectOption[] = [
    { id: 'Junior', label: 'Junior' },
    { id: 'Mid', label: 'Mid' },
    { id: 'Senior', label: 'Senior' },
    { id: 'Director', label: 'Director' },
  ];

  const configStore = useConfigStore();
  const toastStore = useToastStore();
  const { roles } = storeToRefs(configStore);

  const formId = useId();
  const roleNameId = useId();
  const hourlyRateId = useId();

  const processing = ref(false);
  const isModalOpen = ref(false);
  const editingRole = ref<StaffRole | null>(null);
  const form = ref<{ roleName: string; band: RateBand; hourlyRate: number }>({
    roleName: '',
    band: 'Mid',
    hourlyRate: 100,
  });
  const formError = ref<string | null>(null);
  const { dirty } = useUnsavedChanges(
    () => isModalOpen.value,
    () => form.value,
  );
  const archiveTarget = ref<StaffRole | null>(null);

  const filteredRoles = computed(() =>
    roles.value
      .filter((r) => (props.showArchived ? true : !r.archived))
      .sort((a, b) => a.roleName.localeCompare(b.roleName)),
  );

  const archiveConfirmMessage = computed(() => {
    const target = archiveTarget.value;
    if (!target) return '';
    if (target.archived) {
      return `Restore role "${target.roleName}"?`;
    }
    return `Archive role "${target.roleName}"? It will be hidden from new quotes and staff job title lists.`;
  });

  const getBandVariant = (band: RateBand): BadgeVariant => {
    if (band === 'Director') return 'blue';
    if (band === 'Senior') return 'indigo';
    return 'neutral';
  };

  const openAddModal = (): void => {
    if (!props.canManage) return;
    editingRole.value = null;
    form.value = { roleName: '', band: 'Mid', hourlyRate: 100 };
    formError.value = null;
    isModalOpen.value = true;
  };

  const openEditModal = (role: StaffRole): void => {
    if (!props.canManage) return;
    editingRole.value = role;
    form.value = { roleName: role.roleName, band: role.band, hourlyRate: role.hourlyRate };
    formError.value = null;
    isModalOpen.value = true;
  };

  const saveRole = async (): Promise<void> => {
    if (!props.canManage || processing.value) return;
    const trimmed = form.value.roleName.trim();
    if (!trimmed) {
      formError.value = 'Role title is required.';
      return;
    }
    if (!Number.isFinite(form.value.hourlyRate) || form.value.hourlyRate < 0) {
      formError.value = 'Hourly rate must be 0 or greater.';
      return;
    }

    const duplicate = roles.value.find(
      (r) =>
        r.id !== editingRole.value?.id && r.roleName.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      if (editingRole.value || !duplicate.archived) {
        formError.value = 'A role with this name already exists.';
        return;
      }

      processing.value = true;
      try {
        await dataService.updateRole({
          ...duplicate,
          roleName: trimmed,
          band: form.value.band,
          hourlyRate: form.value.hourlyRate,
          dailyRate: form.value.hourlyRate * 8,
          archived: false,
        });
        await props.onRefresh();
        toastStore.success(`Restored archived role "${trimmed}".`);
        isModalOpen.value = false;
      } catch (err: unknown) {
        logger.error('Failed to restore archived role:', err);
        formError.value = 'Unable to restore archived role.';
      } finally {
        processing.value = false;
      }
      return;
    }

    processing.value = true;
    formError.value = null;
    try {
      if (editingRole.value) {
        await dataService.updateRole({
          ...editingRole.value,
          roleName: trimmed,
          band: form.value.band,
          hourlyRate: form.value.hourlyRate,
          dailyRate: form.value.hourlyRate * 8,
        });
        toastStore.success(`Updated role "${trimmed}".`);
      } else {
        await dataService.addRole({
          id: createEntityId('rc'),
          roleName: trimmed,
          band: form.value.band,
          hourlyRate: form.value.hourlyRate,
          dailyRate: form.value.hourlyRate * 8,
          effectiveDate: formatDateKey(new Date()),
          archived: false,
        });
        toastStore.success(`Added role "${trimmed}".`);
      }
      await props.onRefresh();
      isModalOpen.value = false;
    } catch (err: unknown) {
      logger.error('Failed to save role:', err);
      formError.value = 'Unable to save role.';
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
        await dataService.updateRole({ ...target, archived: false });
        toastStore.success(`Restored role "${target.roleName}".`);
      } else {
        await dataService.deleteRole(target.id);
        toastStore.success(`Archived role "${target.roleName}".`);
      }
      await props.onRefresh();
      archiveTarget.value = null;
    } catch (err: unknown) {
      logger.error('Failed to update role archive status:', err);
      toastStore.error('Unable to update role archive status.');
    } finally {
      processing.value = false;
    }
  };
</script>
