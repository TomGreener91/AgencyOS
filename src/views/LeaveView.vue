<template>
  <AppLoadingScreen v-if="loading" message="Loading leave management..." />

  <AppPageLayout v-else>
    <template #header>
      <AppPageHeader title="Leave Dashboard" description="Manage your holidays and team absence.">
        <template #actions>
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold tracking-wider text-slate-600 uppercase">Year</span>
            <AppSelect
              :id="yearSelectId"
              aria-label="Year"
              select-class="min-w-[96px] font-semibold"
              :options="yearSelectOptions"
              :model-value="String(selectedYear)"
              @update:model-value="(v) => (selectedYear = Number(v))"
            />
          </div>
        </template>
      </AppPageHeader>

      <div class="mt-4 flex flex-col gap-6 md:flex-row">
        <div class="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
          <AppStatCard
            color="blue"
            :icon="PieChart"
            title="Hours Remaining"
            :value="`${myStats.remaining}h`"
            variant="horizontal"
          />
          <AppStatCard
            color="green"
            :icon="CalendarIcon"
            title="Hours Approved"
            :value="`${myStats.takenHours}h`"
            variant="horizontal"
          />
          <AppStatCard
            color="amber"
            :icon="Clock"
            title="Hours Pending"
            :value="`${myStats.pendingHours}h`"
            variant="horizontal"
          />
        </div>

        <LeaveDonutChart
          :allowance="myStats.allowance"
          :taken-hours="myStats.takenHours"
          :pending-hours="myStats.pendingHours"
          :remaining-hours="myStats.remaining"
          :selected-year="selectedYear"
        />
      </div>

      <div
        role="tablist"
        aria-label="Leave views"
        class="mt-6 flex flex-wrap gap-2 border-b border-slate-200"
      >
        <button
          v-for="tab in visibleTabs"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.id"
          class="focus-visible:ring-primary flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
          :class="
            activeTab === tab.id
              ? 'border-primary text-primary'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          "
          @click="activeTab = tab.id"
        >
          <component :is="getTabIcon(tab.id)" class="h-4 w-4" aria-hidden="true" />
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.badge"
            class="ms-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700"
          >
            {{ tab.badge }}
          </span>
        </button>
      </div>
    </template>

    <div
      v-if="activeTab === 'all_leave' || activeTab === 'balances'"
      class="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
    >
      <AppSelect
        :id="teamFilterId"
        v-model="filterTeam"
        aria-label="Filter by team"
        select-class="min-w-[140px]"
        :options="teamFilterOptions"
      />

      <AppSelect
        :id="officeFilterId"
        v-model="filterOffice"
        aria-label="Filter by office"
        select-class="min-w-[140px]"
        :options="officeFilterOptions"
      />
    </div>

    <!-- Tab 1: My Leave -->
    <section v-if="activeTab === 'my_leave'" aria-label="My leave requests" class="space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-bold text-slate-900">My Leave History ({{ selectedYear }})</h2>
        <button v-if="canRequest" type="button" class="btn-primary" @click="openNewModal">
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>Request Leave</span>
        </button>
      </div>

      <div v-if="myLeaves.length === 0" class="card-surface p-8 text-center text-sm text-slate-600">
        No leave history found for {{ selectedYear }}.
      </div>

      <div v-else class="space-y-3">
        <AppCard v-for="req in myLeaves" :key="req.id" no-padding class="p-4">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-center gap-4">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                :class="getLeaveTypeBadgeClass(req.leaveType)"
                aria-hidden="true"
              >
                <CalendarIcon class="h-5 w-5" />
              </div>
              <div>
                <h3 class="text-sm font-bold text-slate-900">{{ req.leaveType }} Leave</h3>
                <p class="text-xs font-medium text-slate-600">
                  {{ formatDateRangeSummary(req) }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-3">
              <AppBadge :variant="getStatusVariant(req.status)">{{ req.status }}</AppBadge>
              <button
                v-if="canModifyRequest(req)"
                type="button"
                :aria-label="`Edit ${req.leaveType} leave starting ${req.startDate}`"
                title="Edit Leave Request"
                class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                @click="openEditModal(req)"
              >
                <Edit2 class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </AppCard>
      </div>
    </section>

    <!-- Tab 2: Team Approvals / Access -->
    <section
      v-else-if="activeTab === 'team_approvals'"
      aria-label="Team leave approvals"
      class="space-y-4"
    >
      <div>
        <h2 class="text-lg font-bold text-slate-900">
          {{ canApprove ? 'Team Leave Approvals' : 'Team Leave Schedule' }}
        </h2>
        <p class="muted">
          {{
            canApprove
              ? 'Review pending requests within your management scope.'
              : 'View leave requests visible to your role.'
          }}
        </p>
      </div>

      <div
        v-if="teamLeaves.length === 0"
        class="card-surface p-8 text-center text-sm text-slate-600"
      >
        No requests to review.
      </div>

      <div v-else class="space-y-3">
        <AppCard v-for="req in teamLeaves" :key="req.id" no-padding class="p-4">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-center gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700"
                aria-hidden="true"
              >
                {{ getStaffInitials(req.staffId) }}
              </div>
              <div>
                <h3 class="text-sm font-bold text-slate-900">
                  {{ staffLookup.get(req.staffId)?.fullName ?? 'Unknown Staff' }}
                  <span v-if="req.staffId === currentUser?.id" class="text-xs text-slate-600">
                    (You)
                  </span>
                </h3>
                <p class="text-xs font-medium text-slate-600">
                  {{ req.leaveType }} • {{ req.startDate }} - {{ req.endDate }} ({{
                    req.totalHours
                  }}
                  hrs)
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <template v-if="canReviewRequest(req)">
                <button
                  type="button"
                  :disabled="processing"
                  class="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                  @click="updateLeaveStatus(req, 'Approved')"
                >
                  <Check class="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  :disabled="processing"
                  class="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                  @click="updateLeaveStatus(req, 'Rejected')"
                >
                  <X class="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reject</span>
                </button>
              </template>
              <AppBadge v-else :variant="getStatusVariant(req.status)">{{ req.status }}</AppBadge>
            </div>
          </div>
        </AppCard>
      </div>
    </section>

    <!-- Tab 3: All Requests -->
    <AppCard v-else-if="activeTab === 'all_leave'" no-padding class="overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-6 py-4 text-start">Staff</th>
              <th scope="col" class="px-6 py-4 text-start">Type</th>
              <th scope="col" class="px-6 py-4 text-start">Dates</th>
              <th scope="col" class="px-6 py-4 text-end">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="allRequestsFiltered.length === 0">
              <td colspan="4" class="p-8 text-center text-sm text-slate-600">
                No leave requests found for {{ selectedYear }}.
              </td>
            </tr>
            <tr v-for="req in allRequestsFiltered" :key="req.id" class="hover:bg-slate-50">
              <td class="px-6 py-4 font-bold text-slate-900">
                {{ staffLookup.get(req.staffId)?.fullName ?? 'Unknown Staff' }}
              </td>
              <td class="px-6 py-4 text-slate-700">{{ req.leaveType }}</td>
              <td class="px-6 py-4 text-slate-700">{{ formatDateRangeSummary(req) }}</td>
              <td class="px-6 py-4 text-end">
                <AppBadge :variant="getStatusVariant(req.status)">{{ req.status }}</AppBadge>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <!-- Tab 4: Balances -->
    <AppCard v-else-if="activeTab === 'balances'" no-padding class="overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-6 py-4 text-start">Employee</th>
              <th scope="col" class="px-6 py-4 text-start">Team</th>
              <th scope="col" class="px-6 py-4 text-end">Used (Hrs)</th>
              <th scope="col" class="px-6 py-4 text-end">Pending (Hrs)</th>
              <th scope="col" class="px-6 py-4 text-end">Remaining</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="staffAllowanceSummaries.length === 0">
              <td colspan="5" class="p-8 text-center text-sm text-slate-600">
                No employees found.
              </td>
            </tr>
            <tr
              v-for="row in staffAllowanceSummaries"
              :key="row.staff.id"
              class="hover:bg-slate-50"
            >
              <td class="px-6 py-4 font-bold text-slate-900">{{ row.staff.fullName }}</td>
              <td class="px-6 py-4 text-slate-700">{{ row.teamName }}</td>
              <td class="px-6 py-4 text-end font-semibold text-blue-700">{{ row.takenHours }}h</td>
              <td class="px-6 py-4 text-end font-semibold text-amber-700">
                {{ row.pendingHours }}h
              </td>
              <td class="px-6 py-4">
                <div class="flex items-center justify-end gap-3">
                  <span
                    class="font-bold"
                    :class="row.remaining < 40 ? 'text-red-700' : 'text-emerald-700'"
                  >
                    {{ row.remaining }}h
                  </span>
                  <div
                    role="progressbar"
                    :aria-valuenow="row.remaining"
                    aria-valuemin="0"
                    :aria-valuemax="row.allowance || 1"
                    :aria-label="`Remaining leave hours for ${row.staff.fullName}`"
                    class="h-2 w-16 overflow-hidden rounded-full bg-slate-200"
                  >
                    <div
                      class="h-full rounded-full transition-all"
                      :class="row.remaining < 40 ? 'bg-red-600' : 'bg-emerald-600'"
                      :style="{
                        width: `${Math.min(100, (row.remaining / (row.allowance || 1)) * 100)}%`,
                      }"
                    />
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <LeaveRequestModal
      :is-open="isRequestModalOpen"
      :editing-leave="editingLeave"
      :remaining-hours="myStats.remaining"
      :default-date="defaultTodayKey()"
      :processing="processing"
      :calculate-estimate="calculateHoursEstimate"
      :on-save="saveLeaveRequest"
      :on-withdraw="withdrawLeaveRequest"
      @close="isRequestModalOpen = false"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import {
    BarChart3,
    Calendar as CalendarIcon,
    Check,
    Clock,
    Edit2,
    PieChart,
    Plus,
    Shield,
    User,
    X,
  } from 'lucide-vue-next';
  import { computed, ref, useId, type Component } from 'vue';
  import LeaveDonutChart from '@/components/leave/LeaveDonutChart.vue';
  import LeaveRequestModal from '@/components/leave/LeaveRequestModal.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import { useLeave, type LeaveTabId } from '@/composables/useLeave';
  import type { LeaveRequest, LeaveType } from '@/types';

  const {
    currentUser,
    selectedYear,
    yearOptions,
    activeTab,
    filterTeam,
    filterOffice,
    teams,
    offices,
    staffLookup,
    loading,
    processing,
    canRequest,
    canApprove,
    visibleTabs,
    myStats,
    myLeaves,
    teamLeaves,
    allRequestsFiltered,
    staffAllowanceSummaries,
    canReviewRequest,
    canModifyRequest,
    calculateHoursEstimate,
    calculateLeaveHoursForYear,
    saveLeaveRequest,
    updateLeaveStatus,
    withdrawLeaveRequest,
    defaultTodayKey,
  } = useLeave();

  const yearSelectId = useId();
  const teamFilterId = useId();
  const officeFilterId = useId();

  const yearSelectOptions = computed<AppSelectOption[]>(() =>
    yearOptions.value.map((y) => ({ value: String(y), label: String(y) })),
  );
  const teamFilterOptions = computed<AppSelectOption[]>(() => [
    { value: 'all', label: 'All Teams' },
    ...teams.value.map((team) => ({ value: team.id, label: team.name })),
  ]);
  const officeFilterOptions = computed<AppSelectOption[]>(() => [
    { value: 'all', label: 'All Offices' },
    ...offices.value.map((office) => ({ value: office.id, label: office.name })),
  ]);

  const isRequestModalOpen = ref(false);
  const editingLeave = ref<LeaveRequest | null>(null);

  const getTabIcon = (id: LeaveTabId): Component => {
    switch (id) {
      case 'my_leave':
        return User;
      case 'team_approvals':
        return Check;
      case 'all_leave':
        return Shield;
      case 'balances':
        return BarChart3;
    }
  };

  const getLeaveTypeBadgeClass = (type: LeaveType): string => {
    switch (type) {
      case 'Sick':
        return 'bg-red-50 text-red-700';
      case 'Annual':
        return 'bg-blue-50 text-blue-700';
      case 'Bank Holiday':
        return 'bg-indigo-50 text-indigo-700';
      case 'Compassionate':
        return 'bg-purple-50 text-purple-700';
      case 'Unpaid':
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  const getStatusVariant = (status: LeaveRequest['status']): BadgeVariant => {
    if (status === 'Approved') return 'success';
    if (status === 'Rejected') return 'danger';
    return 'warning';
  };

  const getStaffInitials = (staffId: string): string => {
    const name = staffLookup.value.get(staffId)?.fullName?.trim();
    return name ? name.slice(0, 2).toUpperCase() : 'U';
  };

  const formatDateRangeSummary = (req: LeaveRequest): string => {
    const member = staffLookup.value.get(req.staffId);
    const hoursInYear = Math.round(
      calculateLeaveHoursForYear(req, selectedYear.value, member?.workingDays),
    );
    const base = `${req.startDate} - ${req.endDate}`;
    if (hoursInYear !== req.totalHours) {
      return `${base} (Total: ${req.totalHours}h, ${selectedYear.value}: ${hoursInYear}h)`;
    }
    return `${base} (${req.totalHours}h)`;
  };

  const openNewModal = (): void => {
    editingLeave.value = null;
    isRequestModalOpen.value = true;
  };

  const openEditModal = (req: LeaveRequest): void => {
    editingLeave.value = req;
    isRequestModalOpen.value = true;
  };
</script>
