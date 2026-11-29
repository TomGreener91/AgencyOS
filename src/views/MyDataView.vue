<template>
  <AppLoadingScreen v-if="loading" message="Loading your data..." />

  <AppPageLayout v-else>
    <template #header>
      <div
        class="flex flex-col items-start gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:flex-row md:items-center"
      >
        <div class="relative h-24 w-24 shrink-0">
          <button
            v-if="canEditAvatar"
            type="button"
            aria-label="Upload profile photo"
            :disabled="updatingAvatar"
            class="group focus-visible:ring-primary relative h-full w-full overflow-hidden rounded-full border border-slate-200 bg-white p-1 shadow-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
            @click="triggerFileInput"
          >
            <img
              v-if="currentUser?.avatarUrl"
              :src="currentUser.avatarUrl"
              :alt="currentUser.fullName"
              class="h-full w-full rounded-full object-cover"
            />
            <span
              v-else
              class="flex h-full w-full items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-blue-700"
              aria-hidden="true"
            >
              <User class="h-8 w-8" />
            </span>

            <span
              class="absolute inset-1 z-10 flex flex-col items-center justify-center rounded-full bg-slate-950/60 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              <Upload class="mb-0.5 h-4 w-4" aria-hidden="true" />
              <span class="text-xs font-bold uppercase">Edit</span>
            </span>

            <span
              v-if="updatingAvatar"
              class="absolute inset-1 z-20 flex items-center justify-center rounded-full bg-white/85"
            >
              <AppLoader :size="20" label="Uploading profile photo" />
            </span>
          </button>

          <div
            v-else
            class="h-full w-full overflow-hidden rounded-full border border-slate-200 bg-white p-1 shadow-sm"
          >
            <img
              v-if="currentUser?.avatarUrl"
              :src="currentUser.avatarUrl"
              :alt="currentUser.fullName"
              class="h-full w-full rounded-full object-cover"
            />
            <div
              v-else
              class="flex h-full w-full items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-blue-700"
              aria-hidden="true"
            >
              <User class="h-8 w-8" />
            </div>
          </div>

          <input
            v-if="canEditAvatar"
            ref="fileInputRef"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose profile photo file"
            class="sr-only"
            @change="handleAvatarFileChange"
          />
        </div>

        <div class="min-w-0 flex-1">
          <h1>{{ currentUser?.fullName }}</h1>
          <div class="mt-2 flex flex-wrap items-center gap-3">
            <AppBadge variant="blue">{{ currentUser?.jobTitle }}</AppBadge>
            <span class="flex items-center gap-1.5 text-sm text-slate-600">
              <Users class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ userTeam?.name ?? 'Staff' }} Team</span>
            </span>
            <span class="flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {{
                  userOffice
                    ? `${userOffice.name}${userRegion ? `, ${userRegion.name}` : ''}`
                    : 'Remote / HQ'
                }}
              </span>
            </span>
            <span class="flex items-center gap-1.5 text-sm text-slate-600">
              <Mail class="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{{ currentUser?.email }}</span>
            </span>
          </div>
        </div>
      </div>
    </template>

    <MyRelationshipsPanel v-if="hasCrmAccess" :limit="4" />

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <AppStatCard
        color="blue"
        :icon="Clock"
        title="Weekly Productive Work"
        :value="`${thisWeekTotalHours}h`"
        subtitle="This week"
      />
      <AppStatCard
        color="amber"
        :icon="Monitor"
        title="Allocated Assets"
        :value="stats.hardwareCount"
        subtitle="Assigned hardware"
      />
      <AppStatCard
        color="emerald"
        :icon="Calendar"
        title="Remaining Annual Leave"
        :value="`${stats.remainingLeave}h`"
        :subtitle="`${currentYear} allowance (${stats.allowance}h total)`"
      />
      <AppStatCard
        color="purple"
        :icon="AlertCircle"
        title="Pending Leave Requests"
        :value="stats.pendingLeaveCount"
        subtitle="Awaiting manager approval"
      />
    </div>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div class="space-y-8 lg:col-span-2">
        <div class="grid grid-cols-1 gap-6 md:grid-cols-2">
          <section aria-labelledby="my-this-week-heading">
            <div class="mb-3 flex items-center justify-between px-1">
              <h2
                id="my-this-week-heading"
                class="flex items-center gap-2 text-sm font-black tracking-wider text-slate-900 uppercase"
              >
                <Clock class="h-4 w-4 text-blue-600" aria-hidden="true" />
                <span>This Week</span>
              </h2>
            </div>

            <div class="space-y-3">
              <template v-if="thisWeekVisibleProjects.length > 0">
                <AppCard
                  v-for="item in thisWeekVisibleProjects"
                  :key="item.project.id"
                  interactive
                  padding="sm"
                  :accent-color="item.project.color || '#3b82f6'"
                  class="group motion-lift hover:border-blue-200"
                  @select="navigateToProject(item.project.id)"
                >
                  <div class="flex items-center justify-between gap-3">
                    <div class="flex min-w-0 items-center gap-3">
                      <div
                        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                        :style="{ backgroundColor: item.project.color || '#3b82f6' }"
                        aria-hidden="true"
                      >
                        {{ item.project.name.charAt(0) }}
                      </div>
                      <div class="min-w-0">
                        <h3
                          class="truncate text-sm font-bold tracking-tight text-slate-900 uppercase transition-colors group-hover:text-blue-600"
                        >
                          {{ item.project.name }}
                        </h3>
                        <div class="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            v-if="item.hours.confirmed > 0"
                            class="inline-block rounded bg-blue-50 px-1.5 py-0.5 text-xs font-bold text-blue-700"
                          >
                            {{ item.hours.confirmed }}h Confirmed
                          </span>
                          <span
                            v-if="item.hours.provisional > 0"
                            class="inline-block rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-800"
                          >
                            {{ item.hours.provisional }}h Prov
                          </span>
                        </div>
                      </div>
                    </div>
                    <ChevronRight
                      class="h-4 w-4 shrink-0 text-slate-400 transition-all group-hover:translate-x-1 group-hover:text-blue-600"
                      aria-hidden="true"
                    />
                  </div>
                </AppCard>
              </template>
              <p v-else class="px-1 text-xs font-medium text-slate-600 italic">
                No bookings this week.
              </p>
            </div>
          </section>

          <section aria-labelledby="my-next-week-heading">
            <div class="mb-3 flex items-center justify-between px-1">
              <h2
                id="my-next-week-heading"
                class="flex items-center gap-2 text-sm font-black tracking-wider text-slate-900 uppercase"
              >
                <Calendar class="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>Next Week</span>
              </h2>
            </div>

            <div class="space-y-3">
              <template v-if="nextWeekVisibleProjects.length > 0">
                <AppCard
                  v-for="item in nextWeekVisibleProjects"
                  :key="item.project.id"
                  interactive
                  padding="sm"
                  :accent-color="item.project.color || '#6366f1'"
                  class="group motion-lift hover:border-indigo-200"
                  @select="navigateToProject(item.project.id)"
                >
                  <div class="flex items-center justify-between gap-3">
                    <div class="flex min-w-0 items-center gap-3">
                      <div
                        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                        :style="{ backgroundColor: item.project.color || '#6366f1' }"
                        aria-hidden="true"
                      >
                        {{ item.project.name.charAt(0) }}
                      </div>
                      <div class="min-w-0">
                        <h3
                          class="truncate text-sm font-bold tracking-tight text-slate-900 uppercase transition-colors group-hover:text-indigo-600"
                        >
                          {{ item.project.name }}
                        </h3>
                        <div class="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            v-if="item.hours.confirmed > 0"
                            class="inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-bold text-indigo-700"
                          >
                            {{ item.hours.confirmed }}h Confirmed
                          </span>
                          <span
                            v-if="item.hours.provisional > 0"
                            class="inline-block rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-800"
                          >
                            {{ item.hours.provisional }}h Prov
                          </span>
                        </div>
                      </div>
                    </div>
                    <ChevronRight
                      class="h-4 w-4 shrink-0 text-slate-400 transition-all group-hover:translate-x-1 group-hover:text-indigo-600"
                      aria-hidden="true"
                    />
                  </div>
                </AppCard>
              </template>
              <p v-else class="px-1 text-xs font-medium text-slate-600 italic">
                No bookings next week.
              </p>
            </div>
          </section>
        </div>

        <section aria-labelledby="my-timeline-preview-heading">
          <div class="mb-3 flex items-center justify-between px-1">
            <h2
              id="my-timeline-preview-heading"
              class="flex items-center gap-2 text-sm font-black tracking-wider text-slate-900 uppercase"
            >
              <History class="h-4 w-4 text-blue-600" aria-hidden="true" />
              <span>My Timeline</span>
            </h2>
            <RouterLink
              v-if="canViewResources"
              :to="{ name: 'resources' }"
              class="text-primary hover:text-primary-hover text-xs font-semibold"
            >
              Open Resourcing
            </RouterLink>
          </div>
          <AppCard>
            <p class="text-sm text-slate-600">
              Interactive personal timeline preview will appear here once the Resource Timeline
              component is ported in Phase 3.
            </p>
          </AppCard>
        </section>

        <div class="bg-primary relative overflow-hidden rounded-2xl p-6 text-white shadow-lg">
          <div class="relative z-10">
            <h2 class="mb-1 text-xl font-black text-white">Need to book leave?</h2>
            <p class="mb-4 max-w-md text-sm text-blue-100">
              Manage your annual leave requests and view your balance.
            </p>
            <RouterLink
              :to="{ name: 'leave' }"
              class="text-primary inline-flex items-center rounded-lg bg-white px-5 py-2 text-sm font-bold shadow-md transition-colors hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              Go to Leave Page
            </RouterLink>
          </div>
          <Calendar
            class="pointer-events-none absolute -end-6 -bottom-6 h-48 w-48 rotate-12 text-white/10"
            aria-hidden="true"
          />
        </div>
      </div>

      <div class="space-y-6">
        <section aria-labelledby="my-assets-heading">
          <h2
            id="my-assets-heading"
            class="mb-3 px-1 text-sm font-black tracking-wider text-slate-900 uppercase"
          >
            My Assets
          </h2>
          <div class="space-y-2">
            <template v-if="hardware.length > 0">
              <AppCard v-for="item in hardware" :key="item.id" no-padding class="p-3">
                <div class="flex items-center gap-3">
                  <div class="rounded-lg bg-slate-100 p-2 text-slate-600" aria-hidden="true">
                    <Monitor class="h-4 w-4" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <h3 class="truncate text-xs font-bold text-slate-900">{{ item.name }}</h3>
                    <p class="font-mono text-xs text-slate-600">{{ item.serialNumber }}</p>
                  </div>
                  <AppBadge
                    :variant="
                      item.condition === 'New' || item.condition === 'Good' ? 'emerald' : 'amber'
                    "
                  >
                    {{ item.condition }}
                  </AppBadge>
                </div>
              </AppCard>
            </template>
            <div
              v-else
              class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs font-medium text-slate-600 italic"
            >
              No assets assigned.
            </div>
          </div>
        </section>

        <section aria-labelledby="my-upcoming-leave-heading">
          <h2
            id="my-upcoming-leave-heading"
            class="mb-3 px-1 text-sm font-black tracking-wider text-slate-900 uppercase"
          >
            Upcoming Leave
          </h2>
          <div class="space-y-2">
            <template v-if="upcomingLeave.length > 0">
              <AppCard v-for="req in upcomingLeave" :key="req.id" no-padding class="p-3">
                <div class="flex items-center gap-3">
                  <div class="rounded-lg bg-emerald-50 p-1.5 text-emerald-700" aria-hidden="true">
                    <CheckCircle2 class="h-4 w-4" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-xs font-bold text-slate-900">
                      {{ formatShortDate(req.startDate) }} - {{ formatShortDate(req.endDate) }}
                    </p>
                    <p class="text-xs font-medium text-slate-600">
                      {{ req.leaveType }} • {{ req.totalHours }}h
                    </p>
                  </div>
                </div>
              </AppCard>
            </template>
            <div
              v-else
              class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs font-medium text-slate-600 italic"
            >
              No upcoming leave.
            </div>
          </div>
        </section>

        <div
          v-if="stats.pendingLeaveCount > 0"
          role="status"
          class="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4"
        >
          <AlertCircle class="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p class="text-xs font-bold text-amber-900">
              {{ stats.pendingLeaveCount }} Leave Request{{
                stats.pendingLeaveCount > 1 ? 's' : ''
              }}
              Pending
            </p>
            <p class="text-xs font-medium text-amber-800">Awaiting manager approval.</p>
          </div>
        </div>
      </div>
    </div>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import MyRelationshipsPanel from '@/components/crm/MyRelationshipsPanel.vue';
  import {
    AlertCircle,
    Calendar,
    CheckCircle2,
    ChevronRight,
    Clock,
    History,
    Mail,
    MapPin,
    Monitor,
    Upload,
    User,
    Users,
  } from 'lucide-vue-next';
  import { computed, ref } from 'vue';
  import { RouterLink, useRouter } from 'vue-router';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import { useMyData } from '@/composables/useMyData';
  import { useAuthStore } from '@/stores/auth.store';
  import { parseLocalDate } from '@/utils/date';

  const router = useRouter();
  const authStore = useAuthStore();
  const hasCrmAccess = computed(() => authStore.hasAccess('crm', 'view'));

  const {
    currentUser,
    currentYear,
    loading,
    updatingAvatar,
    canEditAvatar,
    userTeam,
    userOffice,
    userRegion,
    hardware,
    thisWeekRange,
    nextWeekRange,
    thisWeekProjects,
    nextWeekProjects,
    thisWeekTotalHours,
    stats,
    upcomingLeave,
    getWeeklyHours,
    handleAvatarFileChange,
  } = useMyData();

  const fileInputRef = ref<HTMLInputElement | null>(null);
  const canViewResources = computed(() => authStore.hasAccess('resources'));

  const thisWeekVisibleProjects = computed(() =>
    thisWeekProjects.value
      .map((project) => ({
        project,
        hours: getWeeklyHours(project.id, thisWeekRange.value.startStr, thisWeekRange.value.endStr),
      }))
      .filter((entry) => entry.hours.total > 0),
  );

  const nextWeekVisibleProjects = computed(() =>
    nextWeekProjects.value
      .map((project) => ({
        project,
        hours: getWeeklyHours(project.id, nextWeekRange.value.startStr, nextWeekRange.value.endStr),
      }))
      .filter((entry) => entry.hours.total > 0),
  );

  const triggerFileInput = (): void => {
    fileInputRef.value?.click();
  };

  const navigateToProject = (projectId: string): void => {
    void router.push({ name: 'project-detail', params: { projectId } });
  };

  const formatShortDate = (dateStr: string): string => {
    const parsed = parseLocalDate(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
</script>
