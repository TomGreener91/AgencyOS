<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm font-medium text-slate-600">
        {{ filteredStaff.length }}
        {{ filteredStaff.length === 1 ? 'staff member' : 'staff members' }}
      </p>
      <AppButton v-if="canManage" variant="primary" size="sm" @click="openAddModal">
        <Plus class="h-4 w-4" aria-hidden="true" />
        <span>Add Staff Member</span>
      </AppButton>
    </div>

    <div
      v-if="filteredStaff.length === 0"
      class="card-surface p-8 text-center text-sm text-slate-600"
    >
      No staff members found matching current filter.
    </div>

    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      <AppCard
        v-for="member in filteredStaff"
        :key="member.id"
        padding="sm"
        :accent-color="member.archived ? '#94a3b8' : '#3b82f6'"
        class="group motion-lift relative"
        :class="member.archived ? 'bg-slate-50/70 opacity-75' : ''"
      >
        <div
          v-if="canManage"
          class="absolute end-3 top-3 flex items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
        >
          <button
            type="button"
            :aria-label="`Edit ${member.fullName}`"
            title="Edit Staff Member"
            class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
            @click="openEditModal(member)"
          >
            <Edit2 class="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            :aria-label="
              member.archived ? `Unarchive ${member.fullName}` : `Archive ${member.fullName}`
            "
            :title="member.archived ? 'Restore Staff Member' : 'Archive Staff Member'"
            class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:outline-none"
            :class="member.archived ? 'hover:text-emerald-700' : 'hover:text-red-700'"
            @click="archiveTarget = member"
          >
            <ArchiveRestore v-if="member.archived" class="h-4 w-4" aria-hidden="true" />
            <Archive v-else class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div class="flex items-start gap-3">
          <div
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700"
            aria-hidden="true"
          >
            {{ getInitials(member.fullName) }}
          </div>
          <div class="min-w-0 flex-1 pe-12">
            <div class="flex flex-wrap items-center gap-1.5">
              <h2 class="truncate text-sm font-semibold text-slate-900">{{ member.fullName }}</h2>
              <AppBadge v-if="member.archived" variant="neutral">Archived</AppBadge>
            </div>
            <p class="truncate text-xs font-medium text-slate-600">{{ member.jobTitle }}</p>
            <p class="truncate text-xs text-slate-500">{{ member.email }}</p>
          </div>
        </div>

        <div class="mt-auto pt-3">
          <dl class="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs">
            <div>
              <dt class="font-medium text-slate-500">Team</dt>
              <dd class="font-semibold text-slate-800">
                {{ teamLookup.get(member.teamId)?.name ?? 'Unassigned' }}
              </dd>
            </div>
            <div>
              <dt class="font-medium text-slate-500">Office</dt>
              <dd class="font-semibold text-slate-800">
                {{ officeLookup.get(member.officeId)?.name ?? 'Unknown' }}
              </dd>
            </div>
            <div>
              <dt class="font-medium text-slate-500">Start Date</dt>
              <dd class="font-semibold text-slate-800">{{ member.startDate }}</dd>
            </div>
            <div v-if="member.endDate">
              <dt class="font-medium text-red-700">End Date</dt>
              <dd class="font-semibold text-red-700">{{ member.endDate }}</dd>
            </div>
          </dl>
        </div>
      </AppCard>
    </div>

    <AppModal
      :is-open="isModalOpen"
      :title="editingStaff ? 'Edit Staff Member' : 'Add Staff Member'"
      max-width="max-w-5xl"
      :close-on-backdrop="!processing"
      @close="isModalOpen = false"
    >
      <form :id="formId" class="space-y-6" @submit.prevent="saveStaff">
        <div
          v-if="formError"
          role="alert"
          class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {{ formError }}
        </div>

        <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <!-- Left Column -->
          <div class="space-y-4">
            <label :for="fullNameId" class="block">
              <span class="label-base">Full Name</span>
              <input
                :id="fullNameId"
                v-model="staffForm.fullName"
                type="text"
                required
                placeholder="e.g. Jane Doe"
                class="input-base"
              />
            </label>

            <label :for="emailId" class="block">
              <span class="label-base">Email Address</span>
              <input
                :id="emailId"
                v-model="staffForm.email"
                type="email"
                required
                placeholder="jane@agency.com"
                class="input-base"
              />
            </label>

            <div v-if="!editingStaff">
              <span class="label-base">Initial Password</span>
              <div class="relative">
                <label :for="passwordId" class="block">
                  <span class="sr-only">Initial Password</span>
                  <input
                    :id="passwordId"
                    v-model="staffPassword"
                    :type="showPassword ? 'text' : 'password'"
                    required
                    minlength="8"
                    autocomplete="new-password"
                    placeholder="Assign a default password (min 8 chars)"
                    class="input-base pe-10"
                  />
                </label>
                <button
                  type="button"
                  :aria-label="showPassword ? 'Hide password' : 'Show password'"
                  class="focus-visible:ring-primary absolute end-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-800 focus-visible:ring-2 focus-visible:outline-none"
                  @click="showPassword = !showPassword"
                >
                  <EyeOff v-if="showPassword" class="h-4 w-4" aria-hidden="true" />
                  <Eye v-else class="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <AppSearchableSelect
              label="Job Title"
              placeholder="Select role title..."
              :options="jobTitleOptions"
              :model-value="staffForm.jobTitle ? [staffForm.jobTitle] : []"
              :multi="false"
              @update:model-value="(ids) => (staffForm.jobTitle = ids[0] ?? '')"
            />

            <AppSearchableSelect
              label="Team"
              placeholder="Select team..."
              :options="teamOptions"
              :model-value="staffForm.teamId ? [staffForm.teamId] : []"
              :multi="false"
              @update:model-value="(ids) => (staffForm.teamId = ids[0] ?? '')"
            />

            <AppSearchableSelect
              label="Office"
              placeholder="Select office..."
              :options="officeOptions"
              :model-value="staffForm.officeId ? [staffForm.officeId] : []"
              :multi="false"
              @update:model-value="(ids) => (staffForm.officeId = ids[0] ?? '')"
            />
          </div>

          <!-- Right Column -->
          <div class="space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label :for="startDateId" class="block">
                <span class="label-base">Start Date</span>
                <input
                  :id="startDateId"
                  v-model="staffForm.startDate"
                  type="date"
                  required
                  class="input-base"
                />
              </label>

              <label v-if="staffForm.archived" :for="endDateId" class="block">
                <span class="label-base">End Date</span>
                <input
                  :id="endDateId"
                  v-model="staffForm.endDate"
                  type="date"
                  required
                  class="input-base"
                />
              </label>
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="label-base mb-0">Line Manager</span>
                <button
                  v-if="staffForm.lineManagerId"
                  type="button"
                  class="text-xs font-semibold text-slate-600 underline hover:text-slate-900"
                  @click="staffForm.lineManagerId = undefined"
                >
                  Clear manager
                </button>
              </div>
              <AppSearchableSelect
                placeholder="None / Director"
                :options="lineManagerOptions"
                :model-value="staffForm.lineManagerId ? [staffForm.lineManagerId] : []"
                :multi="false"
                @update:model-value="(ids) => (staffForm.lineManagerId = ids[0] || undefined)"
              />
            </div>

            <div>
              <span class="label-base">Working Schedule</span>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="day in WORKING_DAYS"
                  :key="day.id"
                  type="button"
                  :aria-label="day.fullName"
                  :aria-pressed="staffForm.workingDays.includes(day.id)"
                  class="focus-visible:ring-primary flex h-10 w-10 items-center justify-center rounded-full border text-xs font-bold transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  :class="
                    staffForm.workingDays.includes(day.id)
                      ? 'border-primary bg-primary text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  "
                  @click="toggleWorkingDay(day.id)"
                >
                  {{ day.short }}
                </button>
              </div>
            </div>

            <div class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <h3 class="mb-3 text-xs font-bold tracking-wider text-slate-700 uppercase">
                Financial &amp; Capacity Config
              </h3>
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label :for="weeklyCapId" class="block">
                  <span class="label-base">Weekly Hrs</span>
                  <input
                    :id="weeklyCapId"
                    v-model.number="staffConfigForm.weeklyCapacity"
                    type="number"
                    min="0"
                    step="0.5"
                    required
                    class="input-base bg-white"
                  />
                </label>

                <label :for="targetUtilId" class="block">
                  <span class="label-base">Target %</span>
                  <input
                    :id="targetUtilId"
                    v-model.number="staffConfigForm.targetUtilization"
                    type="number"
                    min="0"
                    max="1"
                    step="0.05"
                    required
                    class="input-base bg-white"
                  />
                </label>

                <label :for="costRateId" class="block">
                  <span class="label-base">Cost Rate (£)</span>
                  <input
                    :id="costRateId"
                    v-model.number="staffConfigForm.hourlyRate"
                    type="number"
                    min="0"
                    step="1"
                    required
                    class="input-base bg-white"
                  />
                </label>
              </div>
            </div>

            <AppSearchableSelect
              label="Page Permissions"
              placeholder="Assign permission sets..."
              :options="permissionOptions"
              :model-value="staffForm.permissionIds"
              :multi="true"
              @update:model-value="(ids) => (staffForm.permissionIds = ids)"
            />
          </div>
        </div>

        <!-- Leave Allowance Section -->
        <div class="space-y-3 border-t border-slate-100 pt-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-bold text-slate-900">Leave Allowance (Hours)</h3>
              <p class="muted text-xs">Total allowance = Base + Brought Fwd - Sold + Adjustment.</p>
            </div>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              @click="addAllowanceYear"
            >
              <Plus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Allowance Year</span>
            </button>
          </div>

          <div
            v-if="sortedAllowancesWithIndex.length === 0"
            class="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-600"
          >
            No annual leave allowances configured.
          </div>

          <div v-else class="space-y-2">
            <div
              v-for="entry in sortedAllowancesWithIndex"
              :key="`allow_${entry.index}`"
              class="grid grid-cols-2 items-end gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-7"
            >
              <AppSelect
                :id="`${allowancePrefixId}_yr_${entry.index}`"
                label="Year"
                :options="allowanceYearOptions"
                :model-value="String(entry.allowance.year)"
                @update:model-value="(v) => (entry.allowance.year = Number(v))"
              />

              <label :for="`${allowancePrefixId}_base_${entry.index}`" class="block">
                <span class="label-base">Base</span>
                <input
                  :id="`${allowancePrefixId}_base_${entry.index}`"
                  v-model.number="entry.allowance.base"
                  type="number"
                  min="0"
                  step="0.5"
                  class="input-base bg-white py-2"
                />
              </label>

              <label :for="`${allowancePrefixId}_br_${entry.index}`" class="block">
                <span class="label-base">Brought</span>
                <input
                  :id="`${allowancePrefixId}_br_${entry.index}`"
                  v-model.number="entry.allowance.brought"
                  type="number"
                  min="0"
                  step="0.5"
                  class="input-base bg-white py-2"
                />
              </label>

              <label :for="`${allowancePrefixId}_sold_${entry.index}`" class="block">
                <span class="label-base text-red-700">Sold (-)</span>
                <input
                  :id="`${allowancePrefixId}_sold_${entry.index}`"
                  v-model.number="entry.allowance.sold"
                  type="number"
                  min="0"
                  step="0.5"
                  class="input-base bg-white py-2 text-red-700"
                />
              </label>

              <label :for="`${allowancePrefixId}_adj_${entry.index}`" class="block">
                <span class="label-base text-emerald-700">Adj</span>
                <input
                  :id="`${allowancePrefixId}_adj_${entry.index}`"
                  v-model.number="entry.allowance.carryOver"
                  type="number"
                  step="0.5"
                  class="input-base bg-white py-2 text-emerald-700"
                />
              </label>

              <div class="pb-2 text-start sm:text-end">
                <span class="block text-[11px] font-bold text-slate-500 uppercase">Total</span>
                <span class="text-sm font-black text-slate-900">
                  {{ computeAllowanceTotal(entry.allowance) }}h
                </span>
              </div>

              <div class="flex justify-end pb-1">
                <button
                  type="button"
                  :aria-label="`Remove ${entry.allowance.year} allowance`"
                  title="Remove Year"
                  class="focus-visible:ring-danger rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:outline-none"
                  @click="removeAllowanceAt(entry.index)"
                >
                  <UserMinus class="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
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
            <span>{{ editingStaff ? 'Save Changes' : 'Create Staff Member' }}</span>
          </button>
        </div>
      </template>
    </AppModal>

    <AppConfirmModal
      :is-open="Boolean(archiveTarget)"
      :title="archiveTarget?.archived ? 'Restore Staff Member' : 'Archive Staff Member'"
      :message="
        archiveTarget
          ? archiveTarget.archived
            ? `Restore ${archiveTarget.fullName} back to active staff?`
            : `Archive ${archiveTarget.fullName}? Their end date will be set to today (${todayKey}) and they will be blocked from signing in.`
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
  import { updateProfile } from 'firebase/auth';
  import { Archive, ArchiveRestore, Edit2, Eye, EyeOff, Plus, UserMinus } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { createUserWithEmailAndPassword, getAdminAuth } from '@/lib/firebase';
  import { dataService } from '@/services/data.service';
  import type { StaffFinancialConfig } from '@/services/types';
  import { useConfigStore } from '@/stores/config.store';
  import { useStaffStore } from '@/stores/staff.store';
  import { useToastStore } from '@/stores/toast.store';
  import type { LeaveAllowance, SelectOption, Staff } from '@/types';
  import { formatDateKey } from '@/utils/date';
  import { createEntityId } from '@/utils/id';
  import { logger } from '@/utils/logger';

  const props = defineProps<{
    showArchived: boolean;
    canManage: boolean;
    getLatestConfig: (staffId: string) => StaffFinancialConfig;
    onRefresh: () => Promise<void>;
  }>();

  const WORKING_DAYS = [
    { id: 1, short: 'M', fullName: 'Monday' },
    { id: 2, short: 'T', fullName: 'Tuesday' },
    { id: 3, short: 'W', fullName: 'Wednesday' },
    { id: 4, short: 'T', fullName: 'Thursday' },
    { id: 5, short: 'F', fullName: 'Friday' },
  ];

  const ALLOWANCE_YEARS = Array.from({ length: 21 }, (_, idx) => 2020 + idx);
  const allowanceYearOptions: AppSelectOption[] = ALLOWANCE_YEARS.map((yr) => ({
    value: String(yr),
    label: String(yr),
  }));

  const configStore = useConfigStore();
  const staffStore = useStaffStore();
  const toastStore = useToastStore();

  const { teams, offices, regions, roles, permissions } = storeToRefs(configStore);
  const { staffList } = storeToRefs(staffStore);

  const formId = useId();
  const fullNameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const startDateId = useId();
  const endDateId = useId();
  const weeklyCapId = useId();
  const targetUtilId = useId();
  const costRateId = useId();
  const allowancePrefixId = useId();

  const todayKey = formatDateKey(new Date());
  const processing = ref(false);
  const isModalOpen = ref(false);
  const editingStaff = ref<Staff | null>(null);
  const archiveTarget = ref<Staff | null>(null);
  const showPassword = ref(false);
  const staffPassword = ref('');
  const formError = ref<string | null>(null);

  const staffForm = ref<{
    fullName: string;
    email: string;
    teamId: string;
    officeId: string;
    lineManagerId?: string;
    permissionIds: string[];
    jobTitle: string;
    workingDays: number[];
    startDate: string;
    endDate?: string;
    archived: boolean;
    leaveAllowances: LeaveAllowance[];
  }>({
    fullName: '',
    email: '',
    teamId: '',
    officeId: '',
    lineManagerId: undefined,
    permissionIds: [],
    jobTitle: '',
    workingDays: [1, 2, 3, 4, 5],
    startDate: todayKey,
    endDate: undefined,
    archived: false,
    leaveAllowances: [],
  });

  const staffConfigForm = ref<StaffFinancialConfig>({
    hourlyRate: 50,
    weeklyCapacity: 40,
    targetUtilization: 0.8,
  });

  const teamLookup = computed(() => new Map(teams.value.map((t) => [t.id, t])));
  const officeLookup = computed(() => new Map(offices.value.map((o) => [o.id, o])));
  const regionLookup = computed(() => new Map(regions.value.map((r) => [r.id, r])));

  const filteredStaff = computed(() =>
    staffList.value
      .filter((s) => (props.showArchived ? true : !s.archived))
      .sort((a, b) => {
        if (Boolean(a.archived) !== Boolean(b.archived)) {
          return a.archived ? 1 : -1;
        }
        return a.fullName.localeCompare(b.fullName);
      }),
  );

  const jobTitleOptions = computed<SelectOption[]>(() => {
    const titles = new Set(roles.value.filter((r) => !r.archived).map((r) => r.roleName));
    if (staffForm.value.jobTitle) {
      titles.add(staffForm.value.jobTitle);
    }
    return Array.from(titles)
      .sort((a, b) => a.localeCompare(b))
      .map((title) => ({ id: title, label: title }));
  });

  const teamOptions = computed<SelectOption[]>(() =>
    teams.value
      .filter((t) => !t.archived)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => ({ id: t.id, label: t.name })),
  );

  const officeOptions = computed<SelectOption[]>(() =>
    offices.value
      .filter((o) => !o.archived)
      .map((o) => {
        const region = regionLookup.value.get(o.regionId);
        return {
          id: o.id,
          label: region ? `${region.name} - ${o.name}` : o.name,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label)),
  );

  const lineManagerOptions = computed<SelectOption[]>(() =>
    staffList.value
      .filter((s) => !s.archived && s.id !== editingStaff.value?.id)
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((s) => ({ id: s.id, label: s.fullName, subLabel: s.jobTitle })),
  );

  const permissionOptions = computed<SelectOption[]>(() =>
    permissions.value
      .filter((p) => !p.archived)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ id: p.id, label: p.name })),
  );

  const sortedAllowancesWithIndex = computed(() =>
    staffForm.value.leaveAllowances
      .map((allowance, index) => ({ allowance, index }))
      .sort((a, b) => a.allowance.year - b.allowance.year),
  );

  const getInitials = (fullName: string): string => {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'U';
    return parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  };

  const computeAllowanceTotal = (allowance: LeaveAllowance): number =>
    (allowance.base || 0) +
    (allowance.brought || 0) -
    (allowance.sold || 0) +
    (allowance.carryOver || 0);

  const toggleWorkingDay = (dayId: number): void => {
    if (staffForm.value.workingDays.includes(dayId)) {
      staffForm.value.workingDays = staffForm.value.workingDays.filter((d) => d !== dayId);
    } else {
      staffForm.value.workingDays = [...staffForm.value.workingDays, dayId].sort((a, b) => a - b);
    }
  };

  const addAllowanceYear = (): void => {
    const years = staffForm.value.leaveAllowances.map((a) => a.year);
    const nextYear = years.length > 0 ? Math.max(...years) + 1 : new Date().getFullYear();
    staffForm.value.leaveAllowances = [
      ...staffForm.value.leaveAllowances,
      { year: nextYear, base: 200, brought: 0, sold: 0, carryOver: 0 },
    ];
  };

  const removeAllowanceAt = (index: number): void => {
    staffForm.value.leaveAllowances = staffForm.value.leaveAllowances.filter(
      (_, idx) => idx !== index,
    );
  };

  const getDefaultPermissionIds = (): string[] => {
    const active = permissions.value.filter((p) => !p.archived);
    const standard = active.find((p) => p.name.toLowerCase().includes('user'));
    if (standard) return [standard.id];
    return active[0] ? [active[0].id] : [];
  };

  const openAddModal = (): void => {
    if (!props.canManage) return;
    editingStaff.value = null;
    staffPassword.value = '';
    showPassword.value = false;
    formError.value = null;

    staffForm.value = {
      fullName: '',
      email: '',
      teamId: teamOptions.value[0]?.id ?? '',
      officeId: officeOptions.value[0]?.id ?? '',
      lineManagerId: undefined,
      permissionIds: getDefaultPermissionIds(),
      jobTitle: jobTitleOptions.value[0]?.id ?? '',
      workingDays: [1, 2, 3, 4, 5],
      startDate: formatDateKey(new Date()),
      endDate: undefined,
      archived: false,
      leaveAllowances: [
        {
          year: new Date().getFullYear(),
          base: 200,
          brought: 0,
          sold: 0,
          carryOver: 0,
        },
      ],
    };

    staffConfigForm.value = {
      hourlyRate: 50,
      weeklyCapacity: 40,
      targetUtilization: 0.8,
    };

    isModalOpen.value = true;
  };

  const openEditModal = (member: Staff): void => {
    if (!props.canManage) return;
    editingStaff.value = member;
    staffPassword.value = '';
    showPassword.value = false;
    formError.value = null;

    staffForm.value = {
      fullName: member.fullName,
      email: member.email,
      teamId: member.teamId,
      officeId: member.officeId,
      lineManagerId: member.lineManagerId,
      permissionIds: [...(member.permissionIds ?? [])],
      jobTitle: member.jobTitle,
      workingDays: [...(member.workingDays ?? [1, 2, 3, 4, 5])],
      startDate: member.startDate,
      endDate: member.endDate,
      archived: Boolean(member.archived),
      leaveAllowances: (member.leaveAllowances ?? []).map((a) => ({ ...a })),
    };

    staffConfigForm.value = { ...props.getLatestConfig(member.id) };
    isModalOpen.value = true;
  };

  const saveStaff = async (): Promise<void> => {
    if (!props.canManage || processing.value) return;

    const trimmedName = staffForm.value.fullName.trim();
    const trimmedEmail = staffForm.value.email.trim();
    if (!trimmedName || !trimmedEmail) {
      formError.value = 'Full name and email address are required.';
      return;
    }

    const allowanceYears = staffForm.value.leaveAllowances.map((a) => a.year);
    if (new Set(allowanceYears).size !== allowanceYears.length) {
      formError.value = 'Duplicate leave allowance years are not allowed.';
      return;
    }

    if (staffForm.value.archived && !staffForm.value.endDate) {
      formError.value = 'End date is required when a staff member is archived.';
      return;
    }

    const duplicate = staffList.value.find(
      (s) =>
        s.id !== editingStaff.value?.id &&
        s.email.trim().toLowerCase() === trimmedEmail.toLowerCase(),
    );

    if (duplicate) {
      if (editingStaff.value || !duplicate.archived) {
        formError.value = 'A staff member with this email address already exists.';
        return;
      }

      processing.value = true;
      formError.value = null;
      try {
        const restoredStaff: Staff = {
          ...duplicate,
          fullName: trimmedName,
          email: trimmedEmail,
          teamId: staffForm.value.teamId,
          officeId: staffForm.value.officeId,
          lineManagerId: staffForm.value.lineManagerId,
          permissionIds: staffForm.value.permissionIds,
          jobTitle: staffForm.value.jobTitle,
          workingDays: staffForm.value.workingDays,
          startDate: staffForm.value.startDate,
          endDate: undefined,
          archived: false,
          leaveAllowances: staffForm.value.leaveAllowances,
        };
        await dataService.updateStaff(
          restoredStaff,
          { ...staffConfigForm.value },
          formatDateKey(new Date()),
        );
        await props.onRefresh();
        toastStore.success(`Restored archived staff profile for ${trimmedName}.`);
        isModalOpen.value = false;
      } catch (err: unknown) {
        logger.error('Failed to restore archived staff:', err);
        formError.value = 'Unable to restore archived staff profile.';
      } finally {
        processing.value = false;
      }
      return;
    }

    processing.value = true;
    formError.value = null;

    try {
      if (editingStaff.value) {
        const updated: Staff = {
          ...editingStaff.value,
          fullName: trimmedName,
          email: trimmedEmail,
          teamId: staffForm.value.teamId,
          officeId: staffForm.value.officeId,
          lineManagerId: staffForm.value.lineManagerId,
          permissionIds: staffForm.value.permissionIds,
          jobTitle: staffForm.value.jobTitle,
          workingDays: staffForm.value.workingDays,
          startDate: staffForm.value.startDate,
          endDate: staffForm.value.archived ? staffForm.value.endDate : undefined,
          archived: staffForm.value.archived,
          leaveAllowances: staffForm.value.leaveAllowances,
        };
        await dataService.updateStaff(
          updated,
          { ...staffConfigForm.value },
          formatDateKey(new Date()),
        );
        toastStore.success(`Updated ${trimmedName}.`);
      } else {
        let authUid: string | undefined;
        let authWarning: string | null = null;

        if (staffPassword.value) {
          const adminAuth = getAdminAuth();
          try {
            const cred = await createUserWithEmailAndPassword(
              adminAuth,
              trimmedEmail,
              staffPassword.value,
            );
            await updateProfile(cred.user, { displayName: trimmedName });
            authUid = cred.user.uid;
          } catch (authErr: unknown) {
            const code =
              typeof authErr === 'object' && authErr !== null && 'code' in authErr
                ? String((authErr as { code?: unknown }).code)
                : '';
            if (code !== 'auth/email-already-in-use') {
              logger.warn('Failed to create Firebase Auth account for staff member:', authErr);
              authWarning =
                'Staff profile saved, but Auth account creation failed. Check password/email rules.';
            }
          } finally {
            try {
              await adminAuth.signOut();
            } catch (signOutErr: unknown) {
              logger.warn('Failed to sign out secondary admin auth instance:', signOutErr);
            }
          }
        }

        const created: Staff = {
          id: authUid ?? createEntityId('st'),
          authUid,
          fullName: trimmedName,
          email: trimmedEmail,
          teamId: staffForm.value.teamId,
          officeId: staffForm.value.officeId,
          lineManagerId: staffForm.value.lineManagerId,
          permissionIds: staffForm.value.permissionIds,
          jobTitle: staffForm.value.jobTitle,
          workingDays: staffForm.value.workingDays,
          startDate: staffForm.value.startDate,
          archived: false,
          leaveAllowances: staffForm.value.leaveAllowances,
        };
        await dataService.addStaff(
          created,
          { ...staffConfigForm.value },
          formatDateKey(new Date()),
        );
        if (authWarning) {
          toastStore.warning(authWarning);
        } else {
          toastStore.success(`Created staff profile for ${trimmedName}.`);
        }
      }

      await props.onRefresh();
      isModalOpen.value = false;
    } catch (err: unknown) {
      logger.error('Failed to save staff member:', err);
      formError.value = 'Unable to save staff member. Please try again.';
    } finally {
      processing.value = false;
    }
  };

  const confirmToggleArchive = async (): Promise<void> => {
    const target = archiveTarget.value;
    if (!props.canManage || !target || processing.value) return;

    processing.value = true;
    try {
      const nextArchived = !target.archived;
      const updated: Staff = {
        ...target,
        archived: nextArchived,
        endDate: nextArchived ? formatDateKey(new Date()) : undefined,
      };
      await dataService.updateStaff(
        updated,
        props.getLatestConfig(target.id),
        formatDateKey(new Date()),
      );
      await props.onRefresh();
      toastStore.success(
        nextArchived
          ? `Archived ${target.fullName}.`
          : `Restored ${target.fullName} to active staff.`,
      );
      archiveTarget.value = null;
    } catch (err: unknown) {
      logger.error('Failed to update staff archive status:', err);
      toastStore.error('Unable to update staff archive status.');
    } finally {
      processing.value = false;
    }
  };
</script>
