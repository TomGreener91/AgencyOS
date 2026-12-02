<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm font-medium text-slate-600">
        {{ filteredTeams.length }} {{ filteredTeams.length === 1 ? 'team' : 'teams' }}
      </p>
      <AppButton v-if="canManage" variant="primary" size="sm" @click="openAddModal">
        <Plus class="h-4 w-4" aria-hidden="true" />
        <span>Add Team</span>
      </AppButton>
    </div>

    <AppCard no-padding class="overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-6 py-4 text-start">Name</th>
              <th scope="col" class="px-6 py-4 text-start">Members</th>
              <th scope="col" class="px-6 py-4 text-end">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="filteredTeams.length === 0">
              <td colspan="3" class="p-8 text-center text-sm text-slate-600">
                No teams found matching current filter.
              </td>
            </tr>
            <tr
              v-for="team in filteredTeams"
              :key="team.id"
              class="hover:bg-slate-50"
              :class="team.archived ? 'bg-slate-50/70 opacity-75' : ''"
            >
              <td class="px-6 py-4 font-bold text-slate-900">
                <div class="flex items-center gap-2">
                  <span :class="team.archived ? 'italic' : ''">{{ team.name }}</span>
                  <AppBadge v-if="team.archived" variant="neutral">Archived</AppBadge>
                </div>
              </td>
              <td class="px-6 py-4 text-slate-700">
                {{ countActiveMembers(team.id) }} Active Staff
              </td>
              <td class="px-6 py-4 text-end">
                <div v-if="canManage" class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    :aria-label="`Edit ${team.name}`"
                    title="Edit Team"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                    @click="openEditModal(team)"
                  >
                    <Edit2 class="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    :aria-label="team.archived ? `Restore ${team.name}` : `Archive ${team.name}`"
                    :title="team.archived ? 'Restore Team' : 'Archive Team'"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:outline-none"
                    :class="team.archived ? 'hover:text-emerald-700' : 'hover:text-red-700'"
                    @click="archiveTarget = team"
                  >
                    <ArchiveRestore v-if="team.archived" class="h-4 w-4" aria-hidden="true" />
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
      :title="editingTeam ? 'Edit Team' : 'Add Team'"
      max-width="max-w-lg"
      :close-on-backdrop="!processing"
      @close="isModalOpen = false"
    >
      <form :id="formId" class="space-y-6" @submit.prevent="saveTeam">
        <div
          v-if="formError"
          role="alert"
          class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {{ formError }}
        </div>

        <label :for="teamNameId" class="block">
          <span class="label-base">Team Name</span>
          <input
            :id="teamNameId"
            v-model="teamName"
            type="text"
            required
            placeholder="e.g. Engineering"
            class="input-base"
          />
        </label>

        <div v-if="editingTeam" class="space-y-4 border-t border-slate-100 pt-4">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Team Members</h3>
            <p class="muted text-xs">Active staff currently assigned to {{ editingTeam.name }}.</p>
          </div>

          <div
            v-if="currentTeamMembers.length > 0"
            class="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-2"
          >
            <div
              v-for="member in currentTeamMembers"
              :key="member.id"
              class="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-slate-900">{{ member.fullName }}</p>
                <p class="truncate text-xs text-slate-600">{{ member.jobTitle }}</p>
              </div>
              <button
                type="button"
                :disabled="processing"
                :aria-label="`Remove ${member.fullName} from ${editingTeam.name}`"
                title="Remove from team"
                class="focus-visible:ring-danger rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
                @click="removeMemberFromTeam(member)"
              >
                <UserMinus class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <p v-else class="text-xs text-slate-600 italic">No active members in this team.</p>

          <AppSearchableSelect
            v-if="availableStaffOptions.length > 0"
            label="Add Member"
            placeholder="Select active staff to assign..."
            :options="availableStaffOptions"
            :model-value="[]"
            :multi="false"
            :disabled="processing"
            @update:model-value="handleAssignMember"
          />
        </div>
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
            <span>{{ editingTeam ? 'Save Changes' : 'Add Team' }}</span>
          </button>
        </div>
      </template>
    </AppModal>

    <AppConfirmModal
      :is-open="Boolean(archiveTarget)"
      :title="archiveTarget?.archived ? 'Restore Team' : 'Archive Team'"
      :message="
        archiveTarget
          ? archiveTarget.archived
            ? `Restore ${archiveTarget.name} back to active teams?`
            : `Archive ${archiveTarget.name}? Active staff assigned to this team will remain linked until reassigned.`
          : ''
      "
      :confirm-label="archiveTarget?.archived ? 'Restore' : 'Archive'"
      :variant="archiveTarget?.archived ? 'primary' : 'danger'"
      :loading="processing"
      @confirm="confirmToggleArchive"
      @cancel="archiveTarget = null"
    />
  </div>
</template>

<script setup lang="ts">
  import { Archive, ArchiveRestore, Edit2, Plus, UserMinus } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { dataService } from '@/services/data.service';
  import type { StaffFinancialConfig } from '@/services/types';
  import { useConfigStore } from '@/stores/config.store';
  import { useStaffStore } from '@/stores/staff.store';
  import { useToastStore } from '@/stores/toast.store';
  import type { SelectOption, Staff, Team } from '@/types';
  import { formatDateKey } from '@/utils/date';
  import { createEntityId } from '@/utils/id';
  import { logger } from '@/utils/logger';

  const props = defineProps<{
    showArchived: boolean;
    canManage: boolean;
    getLatestConfig: (staffId: string) => StaffFinancialConfig;
    onRefresh: () => Promise<void>;
  }>();

  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const toastStore = useToastStore();

  const { teams } = storeToRefs(configStore);
  const { staffList } = storeToRefs(staffStore);

  const formId = useId();
  const teamNameId = useId();

  const processing = ref(false);
  const isModalOpen = ref(false);
  const editingTeam = ref<Team | null>(null);
  const teamName = ref('');
  const formError = ref<string | null>(null);
  const archiveTarget = ref<Team | null>(null);

  const filteredTeams = computed(() =>
    teams.value
      .filter((t) => (props.showArchived ? true : !t.archived))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  const countActiveMembers = (teamId: string): number =>
    staffList.value.filter((s) => s.teamId === teamId && !s.archived).length;

  const currentTeamMembers = computed(() => {
    const team = editingTeam.value;
    if (!team) return [];
    return staffList.value
      .filter((s) => s.teamId === team.id && !s.archived)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  });

  const teamNameMap = computed(() => new Map(teams.value.map((t) => [t.id, t.name])));

  const availableStaffOptions = computed<SelectOption[]>(() => {
    const team = editingTeam.value;
    if (!team) return [];
    return staffList.value
      .filter((s) => !s.archived && s.teamId !== team.id)
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((s) => ({
        id: s.id,
        label: s.fullName,
        subLabel: s.teamId ? `Moves from ${teamNameMap.value.get(s.teamId) ?? 'Other'}` : 'No Team',
      }));
  });

  const openAddModal = (): void => {
    if (!props.canManage) return;
    editingTeam.value = null;
    teamName.value = '';
    formError.value = null;
    isModalOpen.value = true;
  };

  const openEditModal = (team: Team): void => {
    if (!props.canManage) return;
    editingTeam.value = team;
    teamName.value = team.name;
    formError.value = null;
    isModalOpen.value = true;
  };

  const saveTeam = async (): Promise<void> => {
    if (!props.canManage || processing.value) return;
    const trimmed = teamName.value.trim();
    if (!trimmed) {
      formError.value = 'Team name is required.';
      return;
    }

    const existing = teams.value.find(
      (t) =>
        t.id !== editingTeam.value?.id && t.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (existing) {
      if (editingTeam.value || !existing.archived) {
        formError.value = 'A team with this name already exists.';
        return;
      }

      processing.value = true;
      try {
        await dataService.updateTeam({ ...existing, name: trimmed, archived: false });
        await props.onRefresh();
        toastStore.success(`Restored archived team "${trimmed}".`);
        isModalOpen.value = false;
      } catch (err: unknown) {
        logger.error('Failed to restore archived team:', err);
        formError.value = 'Unable to restore archived team.';
      } finally {
        processing.value = false;
      }
      return;
    }

    processing.value = true;
    formError.value = null;
    try {
      if (editingTeam.value) {
        await dataService.updateTeam({ ...editingTeam.value, name: trimmed });
        toastStore.success(`Updated team "${trimmed}".`);
      } else {
        await dataService.addTeam({ id: createEntityId('team'), name: trimmed, archived: false });
        toastStore.success(`Added team "${trimmed}".`);
      }
      await props.onRefresh();
      isModalOpen.value = false;
    } catch (err: unknown) {
      logger.error('Failed to save team:', err);
      formError.value = 'Unable to save team. Please try again.';
    } finally {
      processing.value = false;
    }
  };

  const removeMemberFromTeam = async (member: Staff): Promise<void> => {
    if (!props.canManage || processing.value) return;
    processing.value = true;
    try {
      await dataService.updateStaff(
        { ...member, teamId: '' },
        props.getLatestConfig(member.id),
        formatDateKey(new Date()),
      );
      await props.onRefresh();
      toastStore.success(`Removed ${member.fullName} from team.`);
    } catch (err: unknown) {
      logger.error('Failed to remove member from team:', err);
      toastStore.error('Unable to remove member from team.');
    } finally {
      processing.value = false;
    }
  };

  const handleAssignMember = async (ids: string[]): Promise<void> => {
    const memberId = ids[0];
    const team = editingTeam.value;
    if (!props.canManage || !memberId || !team || processing.value) return;
    const member = staffList.value.find((s) => s.id === memberId);
    if (!member) return;

    processing.value = true;
    try {
      await dataService.updateStaff(
        { ...member, teamId: team.id },
        props.getLatestConfig(member.id),
        formatDateKey(new Date()),
      );
      await props.onRefresh();
      toastStore.success(`Assigned ${member.fullName} to ${team.name}.`);
    } catch (err: unknown) {
      logger.error('Failed to assign member to team:', err);
      toastStore.error('Unable to assign member to team.');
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
        await dataService.updateTeam({ ...target, archived: false });
        toastStore.success(`Restored team "${target.name}".`);
      } else {
        await dataService.deleteTeam(target.id);
        toastStore.success(`Archived team "${target.name}".`);
      }
      await props.onRefresh();
      archiveTarget.value = null;
    } catch (err: unknown) {
      logger.error('Failed to update team archive status:', err);
      toastStore.error('Unable to update team archive status.');
    } finally {
      processing.value = false;
    }
  };
</script>
