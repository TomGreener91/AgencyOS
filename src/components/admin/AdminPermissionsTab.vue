<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p class="text-sm font-medium text-slate-600">
          {{ filteredPermissions.length }}
          {{ filteredPermissions.length === 1 ? 'permission set' : 'permission sets' }}
        </p>
        <p class="text-xs text-slate-500">
          Define functional access sets for different staff levels.
        </p>
      </div>
      <AppButton v-if="canManage" variant="primary" size="sm" @click="openAddModal">
        <Plus class="h-4 w-4" aria-hidden="true" />
        <span>Add Permission Set</span>
      </AppButton>
    </div>

    <AppCard no-padding class="overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-6 py-4 text-start">Set Name</th>
              <th scope="col" class="px-6 py-4 text-start">Members</th>
              <th scope="col" class="px-6 py-4 text-end">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="filteredPermissions.length === 0">
              <td colspan="3" class="p-8 text-center text-sm text-slate-600">
                No permission sets defined matching current filter.
              </td>
            </tr>
            <tr
              v-for="perm in filteredPermissions"
              :key="perm.id"
              class="hover:bg-slate-50"
              :class="perm.archived ? 'bg-slate-50/70 opacity-75' : ''"
            >
              <td class="px-6 py-4 font-bold text-slate-900">
                <div class="flex items-center gap-2">
                  <span :class="perm.archived ? 'italic' : ''">{{ perm.name }}</span>
                  <AppBadge v-if="perm.archived" variant="neutral">Archived</AppBadge>
                  <AppBadge v-if="perm.id === 'perm_admin'" variant="blue">System Root</AppBadge>
                </div>
              </td>
              <td class="px-6 py-4 text-slate-700">
                <div class="flex items-center gap-1.5">
                  <Users class="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>{{ countActiveAssignedStaff(perm.id) }} staff</span>
                </div>
              </td>
              <td class="px-6 py-4 text-end">
                <div v-if="canManage" class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    :aria-label="`Edit ${perm.name}`"
                    title="Edit Permission Set"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                    @click="openEditModal(perm)"
                  >
                    <Edit2 class="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    :disabled="perm.id === 'perm_admin' && !perm.archived"
                    :aria-label="perm.archived ? `Restore ${perm.name}` : `Archive ${perm.name}`"
                    :title="
                      perm.id === 'perm_admin'
                        ? 'System Administrator permission set cannot be archived'
                        : perm.archived
                          ? 'Restore Permission Set'
                          : 'Archive Permission Set'
                    "
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                    :class="perm.archived ? 'hover:text-emerald-700' : 'hover:text-red-700'"
                    @click="archiveTarget = perm"
                  >
                    <ArchiveRestore v-if="perm.archived" class="h-4 w-4" aria-hidden="true" />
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
      :title="editingPermission ? 'Edit Permission Set' : 'Add Permission Set'"
      max-width="max-w-lg"
      :close-on-backdrop="!processing"
      :dirty="dirty"
      @close="isModalOpen = false"
    >
      <form :id="formId" class="space-y-5" @submit.prevent="savePermission">
        <div
          v-if="formError"
          role="alert"
          class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {{ formError }}
        </div>

        <label :for="setNameId" class="block">
          <span class="label-base">Permission Set Name</span>
          <input
            :id="setNameId"
            v-model="permName"
            type="text"
            required
            placeholder="e.g. Finance Admin, Project Lead"
            class="input-base"
          />
        </label>

        <AppSelect
          :id="moduleSelectId"
          label="Module"
          :options="moduleSelectOptions"
          :model-value="selectedModuleId"
          @update:model-value="(v) => (selectedModuleId = v as PermissionId)"
        />

        <div v-if="selectedModule" class="space-y-2 rounded-2xl border border-slate-200 p-4">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="text-sm font-bold text-slate-900">{{ selectedModule.label }} Actions</h3>
            <AppBadge
              :variant="selectedModule.id === 'my_data' || isModuleEnabled ? 'success' : 'neutral'"
            >
              {{
                selectedModule.id === 'my_data'
                  ? 'Always Visible'
                  : isModuleEnabled
                    ? 'Enabled'
                    : 'Disabled'
              }}
            </AppBadge>
          </div>
          <p v-if="selectedModule.id === 'my_data'" class="text-xs text-slate-600">
            My Data is always visible to every signed-in staff member.
          </p>

          <div
            v-for="action in selectedModule.availableActions"
            :key="action"
            class="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5"
          >
            <div class="min-w-0">
              <p :id="getActionLabelId(action)" class="text-sm font-semibold text-slate-900">
                {{ ACTION_LABELS[action] ?? action }}
              </p>
              <p
                v-if="action === getViewAction(selectedModule.id)"
                class="text-xs font-medium text-blue-700"
              >
                Required for visibility
              </p>
            </div>

            <button
              type="button"
              role="switch"
              :aria-checked="isActionEnabled(selectedModule.id, action)"
              :aria-labelledby="getActionLabelId(action)"
              class="focus-visible:ring-primary relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              :class="isActionEnabled(selectedModule.id, action) ? 'bg-primary' : 'bg-slate-300'"
              @click="toggleAction(selectedModule.id, action)"
            >
              <span
                class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200"
                :class="
                  isActionEnabled(selectedModule.id, action)
                    ? 'translate-x-5 rtl:-translate-x-5'
                    : 'translate-x-0'
                "
              />
            </button>
          </div>
        </div>
      </form>

      <template #footer="{ requestClose }">
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="btn-secondary" :disabled="processing" @click="requestClose">
            Cancel
          </button>
          <button :form="formId" type="submit" :disabled="processing" class="btn-primary">
            <AppLoader v-if="processing" :size="16" label="Saving" color-class="text-white" />
            <span>{{ editingPermission ? 'Save Changes' : 'Create Permission Set' }}</span>
          </button>
        </div>
      </template>
    </AppModal>

    <AppConfirmModal
      :is-open="Boolean(archiveTarget)"
      :title="archiveTarget?.archived ? 'Restore Permission Set' : 'Archive Permission Set'"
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
  import { Archive, ArchiveRestore, Edit2, Plus, Users } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { ACTION_LABELS, SYSTEM_MODULES } from '@/constants/permissions';
  import { dataService } from '@/services/data.service';
  import { useConfigStore } from '@/stores/config.store';
  import { useStaffStore } from '@/stores/staff.store';
  import { useToastStore } from '@/stores/toast.store';
  import type { PageAccess, Permission, PermissionAction, PermissionId } from '@/types';
  import { createEntityId } from '@/utils/id';
  import { logger } from '@/utils/logger';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

  const props = defineProps<{
    showArchived: boolean;
    canManage: boolean;
    onRefresh: () => Promise<void>;
  }>();

  const moduleSelectOptions: AppSelectOption[] = SYSTEM_MODULES.map((mod) => ({
    value: mod.id,
    label: mod.label,
  }));

  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const toastStore = useToastStore();

  const { permissions } = storeToRefs(configStore);
  const { staffList } = storeToRefs(staffStore);

  const formId = useId();
  const setNameId = useId();
  const moduleSelectId = useId();
  const actionPrefixId = useId();

  const processing = ref(false);
  const isModalOpen = ref(false);
  const editingPermission = ref<Permission | null>(null);
  const permName = ref('');
  const permAccess = ref<Partial<Record<PermissionId, PageAccess>>>({});
  const selectedModuleId = ref<PermissionId>('dashboard');
  const formError = ref<string | null>(null);
  const { dirty } = useUnsavedChanges(
    () => isModalOpen.value,
    () => [permName.value, permAccess.value],
  );
  const archiveTarget = ref<Permission | null>(null);

  const filteredPermissions = computed(() =>
    permissions.value
      .filter((p) => (props.showArchived ? true : !p.archived))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  const selectedModule = computed(() =>
    SYSTEM_MODULES.find((mod) => mod.id === selectedModuleId.value),
  );

  const isModuleEnabled = computed(() =>
    Boolean(permAccess.value[selectedModuleId.value]?.enabled),
  );

  const countActiveAssignedStaff = (permId: string): number =>
    staffList.value.filter((s) => !s.archived && s.permissionIds?.includes(permId)).length;

  const archiveConfirmMessage = computed(() => {
    const target = archiveTarget.value;
    if (!target) return '';
    if (target.archived) {
      return `Restore permission set "${target.name}"?`;
    }
    return `Archive permission set "${target.name}"? Currently ${countActiveAssignedStaff(target.id)} active staff hold this set.`;
  });

  const getViewAction = (moduleId: PermissionId): string | null => {
    if (moduleId === 'my_data') return null;
    return moduleId === 'leave' ? 'view_own' : 'view';
  };

  const getActionLabelId = (action: string): string => `${actionPrefixId}_${action}`;

  const cloneAccess = (
    access?: Partial<Record<PermissionId, PageAccess>>,
  ): Partial<Record<PermissionId, PageAccess>> => {
    const cloned: Partial<Record<PermissionId, PageAccess>> = {};
    if (!access) return cloned;
    for (const [key, val] of Object.entries(access)) {
      if (!val) continue;
      cloned[key as PermissionId] = {
        enabled: val.enabled,
        actions: { ...val.actions },
      };
    }
    return cloned;
  };

  const isActionEnabled = (moduleId: PermissionId, action: PermissionAction): boolean =>
    Boolean(permAccess.value[moduleId]?.actions?.[action]);

  const toggleAction = (moduleId: PermissionId, action: PermissionAction): void => {
    const mod = SYSTEM_MODULES.find((m) => m.id === moduleId);
    if (!mod) return;
    const viewAction = getViewAction(moduleId);

    const existing = permAccess.value[moduleId] ?? { enabled: false, actions: {} };
    const nextActions: Record<string, boolean | undefined> = { ...existing.actions };
    const nextVal = !nextActions[action];

    let nextEnabled = moduleId === 'my_data' ? true : existing.enabled;

    if (nextVal) {
      nextActions[action] = true;
      if (viewAction) nextActions[viewAction] = true;
      nextEnabled = true;
    } else if (viewAction && action === viewAction) {
      nextEnabled = false;
      for (const act of mod.availableActions) {
        nextActions[act] = false;
      }
    } else {
      nextActions[action] = false;
    }

    permAccess.value = {
      ...permAccess.value,
      [moduleId]: {
        enabled: nextEnabled,
        actions: nextActions,
      },
    };
  };

  const openAddModal = (): void => {
    if (!props.canManage) return;
    editingPermission.value = null;
    permName.value = '';
    permAccess.value = {};
    selectedModuleId.value = 'dashboard';
    formError.value = null;
    isModalOpen.value = true;
  };

  const openEditModal = (perm: Permission): void => {
    if (!props.canManage) return;
    editingPermission.value = perm;
    permName.value = perm.name;
    permAccess.value = cloneAccess(perm.access);
    selectedModuleId.value = 'dashboard';
    formError.value = null;
    isModalOpen.value = true;
  };

  const savePermission = async (): Promise<void> => {
    if (!props.canManage || processing.value) return;
    const trimmed = permName.value.trim();
    if (!trimmed) {
      formError.value = 'Permission set name is required.';
      return;
    }

    const duplicate = permissions.value.find(
      (p) =>
        p.id !== editingPermission.value?.id &&
        p.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      if (editingPermission.value || !duplicate.archived) {
        formError.value = 'A permission set with this name already exists.';
        return;
      }

      processing.value = true;
      try {
        await dataService.updatePermission({
          ...duplicate,
          name: trimmed,
          access: cloneAccess(permAccess.value),
          archived: false,
        });
        await props.onRefresh();
        toastStore.success(`Restored archived permission set "${trimmed}".`);
        isModalOpen.value = false;
      } catch (err: unknown) {
        logger.error('Failed to restore permission set:', err);
        formError.value = 'Unable to restore archived permission set.';
      } finally {
        processing.value = false;
      }
      return;
    }

    processing.value = true;
    formError.value = null;
    try {
      if (editingPermission.value) {
        await dataService.updatePermission({
          ...editingPermission.value,
          name: trimmed,
          access: cloneAccess(permAccess.value),
        });
        toastStore.success(`Updated permission set "${trimmed}".`);
      } else {
        await dataService.addPermission({
          id: createEntityId('role'),
          name: trimmed,
          access: cloneAccess(permAccess.value),
          archived: false,
        });
        toastStore.success(`Created permission set "${trimmed}".`);
      }
      await props.onRefresh();
      isModalOpen.value = false;
    } catch (err: unknown) {
      logger.error('Failed to save permission set:', err);
      formError.value = 'Unable to save permission set.';
    } finally {
      processing.value = false;
    }
  };

  const confirmToggleArchive = async (): Promise<void> => {
    const target = archiveTarget.value;
    if (!props.canManage || !target || processing.value) return;
    if (target.id === 'perm_admin' && !target.archived) {
      toastStore.error('System Administrator permission set cannot be archived.');
      archiveTarget.value = null;
      return;
    }

    processing.value = true;
    try {
      if (target.archived) {
        await dataService.updatePermission({ ...target, archived: false });
        toastStore.success(`Restored permission set "${target.name}".`);
      } else {
        await dataService.deletePermission(target.id);
        toastStore.success(`Archived permission set "${target.name}".`);
      }
      await props.onRefresh();
      archiveTarget.value = null;
    } catch (err: unknown) {
      logger.error('Failed to update permission set archive status:', err);
      toastStore.error('Unable to update permission set archive status.');
    } finally {
      processing.value = false;
    }
  };
</script>
