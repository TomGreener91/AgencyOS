<template>
  <AppLoadingScreen v-if="loading" message="Loading your data..." />

  <AppPageLayout v-else>
    <template #header>
      <div class="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div class="flex min-w-0 items-center gap-4">
          <div class="relative h-14 w-14 shrink-0">
            <button
              v-if="canEditAvatar"
              type="button"
              aria-label="Upload profile photo"
              :disabled="updatingAvatar"
              class="group focus-visible:ring-primary relative h-full w-full overflow-hidden rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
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
                class="flex h-full w-full items-center justify-center rounded-full bg-blue-50 text-blue-700"
                aria-hidden="true"
              >
                <User class="h-6 w-6" />
              </span>

              <span
                class="absolute inset-0.5 z-10 flex items-center justify-center rounded-full bg-slate-950/60 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                <Upload class="h-4 w-4" aria-hidden="true" />
              </span>

              <span
                v-if="updatingAvatar"
                class="absolute inset-0.5 z-20 flex items-center justify-center rounded-full bg-white/85"
              >
                <AppLoader :size="16" label="Uploading profile photo" />
              </span>
            </button>

            <div
              v-else
              class="h-full w-full overflow-hidden rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs"
            >
              <img
                v-if="currentUser?.avatarUrl"
                :src="currentUser.avatarUrl"
                :alt="currentUser.fullName"
                class="h-full w-full rounded-full object-cover"
              />
              <div
                v-else
                class="flex h-full w-full items-center justify-center rounded-full bg-blue-50 text-blue-700"
                aria-hidden="true"
              >
                <User class="h-6 w-6" />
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

          <div class="min-w-0">
            <h1>{{ currentUser?.fullName }}</h1>
            <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <AppBadge variant="blue">{{ currentUser?.jobTitle }}</AppBadge>
              <span class="flex items-center gap-1">
                <Users class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{{ userTeam?.name ?? 'Staff' }} Team</span>
              </span>
              <span class="flex items-center gap-1">
                <MapPin class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>
                  {{
                    userOffice
                      ? `${userOffice.name}${userRegion ? `, ${userRegion.name}` : ''}`
                      : 'Remote / HQ'
                  }}
                </span>
              </span>
              <span class="flex items-center gap-1">
                <Mail class="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{{ currentUser?.email }}</span>
              </span>
            </div>
          </div>
        </div>

        <div v-if="showChangePassword || showBookLeave" class="flex flex-wrap items-center gap-2">
          <AppButton
            v-if="showChangePassword"
            variant="secondary"
            size="sm"
            @click="passwordModalOpen = true"
          >
            <KeyRound class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Change Password</span>
          </AppButton>
          <AppButton v-if="showBookLeave" variant="secondary" size="sm" @click="goToLeave">
            <Calendar class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Book Leave</span>
          </AppButton>
        </div>
      </div>

      <AppTabs v-model="activeTab" :options="visibleTabs" label="My Data sections" class="mt-4" />
    </template>

    <!-- Tab 1: Overview -->
    <template v-if="activeTab === 'overview'">
      <div
        v-if="showAnyOverviewMetric"
        class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <AppStatCard
          v-if="features.isEnabled('myData.overview.weeklyWorkMetric')"
          color="blue"
          :icon="Clock"
          title="Weekly Productive Work"
          :value="`${thisWeekTotalHours}h`"
          subtitle="This week"
        />
        <AppStatCard
          v-if="features.isEnabled('myData.overview.hardwareMetric')"
          color="amber"
          :icon="Monitor"
          title="Allocated Assets"
          :value="stats.hardwareCount"
          subtitle="Assigned hardware"
        />
        <AppStatCard
          v-if="features.isEnabled('myData.overview.leaveBalanceMetric')"
          color="emerald"
          :icon="Calendar"
          title="Remaining Annual Leave"
          :value="`${stats.remainingLeave}h`"
          :subtitle="`${currentYear} allowance (${stats.allowance}h total)`"
        />
        <AppStatCard
          v-if="features.isEnabled('myData.overview.pendingLeaveMetric')"
          color="purple"
          :icon="AlertCircle"
          title="Pending Leave Requests"
          :value="stats.pendingLeaveCount"
          subtitle="Awaiting manager approval"
        />
      </div>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div v-if="features.isEnabled('myData.overview.bookings')" class="space-y-6 lg:col-span-2">
          <div class="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section
              v-for="section in bookingSections"
              :key="section.key"
              :aria-labelledby="section.headingId"
            >
              <div class="mb-3 flex items-center justify-between px-1">
                <h2
                  :id="section.headingId"
                  class="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-700 uppercase"
                >
                  <component
                    :is="section.icon"
                    class="h-4 w-4"
                    :class="section.iconClass"
                    aria-hidden="true"
                  />
                  <span>{{ section.title }}</span>
                </h2>
              </div>

              <div v-if="section.items.length > 0" class="space-y-2.5">
                <AppCard
                  v-for="item in section.items"
                  :key="item.project.id"
                  interactive
                  padding="sm"
                  :accent-color="item.project.color || section.accentFallback"
                  class="group motion-lift"
                  :class="section.hoverBorder"
                  @select="navigateToProject(item.project.id)"
                >
                  <div class="flex items-center justify-between gap-3">
                    <div class="flex min-w-0 items-center gap-3">
                      <div
                        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                        :style="{ backgroundColor: item.project.color || section.accentFallback }"
                        aria-hidden="true"
                      >
                        {{ item.project.name.charAt(0) }}
                      </div>
                      <div class="min-w-0">
                        <h3
                          class="truncate text-sm font-semibold text-slate-900 transition-colors"
                          :class="section.titleHover"
                        >
                          {{ item.project.name }}
                        </h3>
                        <div class="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            v-if="item.hours.confirmed > 0"
                            class="inline-block rounded px-1.5 py-0.5 text-xs font-semibold"
                            :class="section.confirmedClass"
                          >
                            {{ item.hours.confirmed }}h Confirmed
                          </span>
                          <span
                            v-if="item.hours.provisional > 0"
                            class="inline-block rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800"
                          >
                            {{ item.hours.provisional }}h Prov
                          </span>
                        </div>
                      </div>
                    </div>
                    <ChevronRight
                      class="h-4 w-4 shrink-0 text-slate-400 transition-all group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </AppCard>
              </div>
              <div
                v-else
                class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs font-medium text-slate-500"
              >
                {{ section.emptyText }}
              </div>
            </section>
          </div>
        </div>

        <div
          v-if="showOverviewSidebar"
          class="space-y-6"
          :class="!features.isEnabled('myData.overview.bookings') ? 'lg:col-span-3' : ''"
        >
          <MyRelationshipsPanel
            v-if="hasCrmAccess && features.isEnabled('myData.overview.myRelationships')"
            :limit="4"
          />

          <section
            v-if="features.isEnabled('myData.overview.upcomingLeave')"
            aria-labelledby="overview-upcoming-leave-heading"
          >
            <div class="mb-3 flex items-center justify-between px-1">
              <h2
                id="overview-upcoming-leave-heading"
                class="text-xs font-bold tracking-wider text-slate-700 uppercase"
              >
                Upcoming Leave
              </h2>
              <button
                type="button"
                class="crumb-link text-xs font-semibold text-slate-600"
                @click="activeTab = 'assets_leave'"
              >
                View all
              </button>
            </div>
            <div v-if="upcomingLeave.length > 0" class="space-y-2">
              <AppCard v-for="req in upcomingLeave" :key="req.id" padding="sm">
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
            </div>
            <div
              v-else
              class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs font-medium text-slate-500"
            >
              No upcoming leave.
            </div>
          </section>

          <div
            v-if="
              features.isEnabled('myData.overview.upcomingLeave') && stats.pendingLeaveCount > 0
            "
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
    </template>

    <!-- Tab 2: Schedule -->
    <template v-else-if="activeTab === 'schedule'">
      <div class="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section
          v-for="section in bookingSections"
          :key="section.key"
          :aria-labelledby="section.headingId"
        >
          <div class="mb-3 flex items-center justify-between px-1">
            <h2
              :id="section.headingId"
              class="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-700 uppercase"
            >
              <component
                :is="section.icon"
                class="h-4 w-4"
                :class="section.iconClass"
                aria-hidden="true"
              />
              <span>{{ section.title }}</span>
            </h2>
          </div>

          <div v-if="section.items.length > 0" class="space-y-2.5">
            <AppCard
              v-for="item in section.items"
              :key="item.project.id"
              interactive
              padding="sm"
              :accent-color="item.project.color || section.accentFallback"
              class="group motion-lift"
              :class="section.hoverBorder"
              @select="navigateToProject(item.project.id)"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex min-w-0 items-center gap-3">
                  <div
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                    :style="{ backgroundColor: item.project.color || section.accentFallback }"
                    aria-hidden="true"
                  >
                    {{ item.project.name.charAt(0) }}
                  </div>
                  <div class="min-w-0">
                    <h3
                      class="truncate text-sm font-semibold text-slate-900 transition-colors"
                      :class="section.titleHover"
                    >
                      {{ item.project.name }}
                    </h3>
                    <div class="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span
                        v-if="item.hours.confirmed > 0"
                        class="inline-block rounded px-1.5 py-0.5 text-xs font-semibold"
                        :class="section.confirmedClass"
                      >
                        {{ item.hours.confirmed }}h Confirmed
                      </span>
                      <span
                        v-if="item.hours.provisional > 0"
                        class="inline-block rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800"
                      >
                        {{ item.hours.provisional }}h Prov
                      </span>
                    </div>
                  </div>
                </div>
                <ChevronRight
                  class="h-4 w-4 shrink-0 text-slate-400 transition-all group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </AppCard>
          </div>
          <div
            v-else
            class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs font-medium text-slate-500"
          >
            {{ section.emptyText }}
          </div>
        </section>
      </div>

      <AppCard title="My Timeline">
        <template v-if="canViewResources" #action>
          <RouterLink
            :to="{ name: 'resources' }"
            class="text-primary hover:text-primary-hover text-xs font-semibold"
          >
            Open Resourcing
          </RouterLink>
        </template>
        <p class="text-sm text-slate-600">
          Interactive personal timeline preview will appear here once the Resource Timeline
          component is ported in Phase 3.
        </p>
      </AppCard>
    </template>

    <!-- Tab 3: Relationships -->
    <template v-else-if="activeTab === 'relationships' && hasCrmAccess">
      <MyRelationshipsPanel :limit="25" />
    </template>

    <!-- Tab 4: Assets & Leave -->
    <template v-else>
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section aria-labelledby="my-assets-heading" class="space-y-3">
          <h2
            id="my-assets-heading"
            class="px-1 text-xs font-bold tracking-wider text-slate-700 uppercase"
          >
            My Assets
          </h2>
          <div v-if="hardware.length > 0" class="space-y-2.5">
            <AppCard
              v-for="item in hardware"
              :key="item.id"
              padding="sm"
              :accent-color="
                item.condition === 'New' || item.condition === 'Good' ? '#10b981' : '#f59e0b'
              "
            >
              <div class="flex items-center gap-3">
                <div class="rounded-lg bg-slate-100 p-2 text-slate-600" aria-hidden="true">
                  <Monitor class="h-4 w-4" />
                </div>
                <div class="min-w-0 flex-1">
                  <h3 class="truncate text-sm font-semibold text-slate-900">{{ item.name }}</h3>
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
          </div>
          <div
            v-else
            class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs font-medium text-slate-500"
          >
            No assets assigned.
          </div>
        </section>

        <section aria-labelledby="my-leave-summary-heading" class="space-y-4">
          <div class="flex items-center justify-between px-1">
            <h2
              id="my-leave-summary-heading"
              class="text-xs font-bold tracking-wider text-slate-700 uppercase"
            >
              Leave &amp; Allowance ({{ currentYear }})
            </h2>
            <AppButton variant="primary" size="sm" @click="goToLeave">
              <Calendar class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Manage Leave</span>
            </AppButton>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <AppStatCard
              color="emerald"
              :icon="Calendar"
              title="Remaining"
              :value="`${stats.remainingLeave}h`"
              :subtitle="`of ${stats.allowance}h total`"
            />
            <AppStatCard
              color="purple"
              :icon="AlertCircle"
              title="Pending"
              :value="stats.pendingLeaveCount"
              subtitle="Awaiting approval"
            />
          </div>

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

          <div class="space-y-2">
            <h3 class="px-1 text-xs font-semibold text-slate-600">Upcoming Leave</h3>
            <template v-if="upcomingLeave.length > 0">
              <AppCard v-for="req in upcomingLeave" :key="req.id" padding="sm">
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
              class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs font-medium text-slate-500"
            >
              No upcoming leave.
            </div>
          </div>
        </section>
      </div>
    </template>
    <ChangePasswordModal :open="passwordModalOpen" @close="passwordModalOpen = false" />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import {
    AlertCircle,
    Calendar,
    CheckCircle2,
    ChevronRight,
    Clock,
    KeyRound,
    LayoutDashboard,
    Mail,
    MapPin,
    Monitor,
    Upload,
    User,
    Users,
  } from 'lucide-vue-next';
  import { computed, ref, watch } from 'vue';
  import { RouterLink, useRouter } from 'vue-router';
  import MyRelationshipsPanel from '@/components/crm/MyRelationshipsPanel.vue';
  import ChangePasswordModal from '@/components/my-data/ChangePasswordModal.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import AppTabs from '@/components/shared/ui/AppTabs.vue';
  import type { AppTabOption } from '@/components/shared/ui/appTabs';
  import { useCrmReminders } from '@/composables/useCrmReminders';
  import { useMyData } from '@/composables/useMyData';
  import { usesPasswordSignIn } from '@/lib/firebase';
  import { useAuthStore } from '@/stores/auth.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import { parseLocalDate } from '@/utils/date';

  type MyDataTab = 'overview' | 'schedule' | 'relationships' | 'assets_leave';

  const router = useRouter();
  const authStore = useAuthStore();
  const features = useFeaturesStore();
  const hasCrmAccess = computed(
    () => features.isEnabled('pages.crm') && authStore.hasAccess('crm', 'view'),
  );
  const { items: reminderItems } = useCrmReminders();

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

  const activeTab = ref<MyDataTab>('overview');
  const fileInputRef = ref<HTMLInputElement | null>(null);
  const passwordModalOpen = ref(false);
  const canViewResources = computed(
    () => features.isEnabled('pages.resources') && authStore.hasAccess('resources'),
  );
  const showChangePassword = computed(
    () => features.isEnabled('myData.overview.changePassword') && usesPasswordSignIn(),
  );
  const showBookLeave = computed(
    () =>
      features.isEnabled('myData.overview.upcomingLeave') &&
      features.isEnabled('pages.leave') &&
      authStore.hasAccess('leave'),
  );
  const showAnyOverviewMetric = computed(
    () =>
      features.isEnabled('myData.overview.weeklyWorkMetric') ||
      features.isEnabled('myData.overview.hardwareMetric') ||
      features.isEnabled('myData.overview.leaveBalanceMetric') ||
      features.isEnabled('myData.overview.pendingLeaveMetric'),
  );
  const showOverviewSidebar = computed(
    () =>
      (hasCrmAccess.value && features.isEnabled('myData.overview.myRelationships')) ||
      features.isEnabled('myData.overview.upcomingLeave'),
  );

  const visibleTabs = computed<AppTabOption<MyDataTab>[]>(() => {
    const tabs: AppTabOption<MyDataTab>[] = [
      { value: 'overview', label: 'Overview', icon: LayoutDashboard },
    ];
    if (features.isEnabled('myData.tabs.schedule')) {
      tabs.push({ value: 'schedule', label: 'Schedule', icon: Calendar });
    }
    if (hasCrmAccess.value && features.isEnabled('myData.tabs.relationships')) {
      tabs.push({
        value: 'relationships',
        label: 'Relationships',
        icon: Users,
        badge: reminderItems.value.length || undefined,
        badgeVariant: 'danger',
      });
    }
    if (features.isEnabled('myData.tabs.assetsLeave')) {
      tabs.push({ value: 'assets_leave', label: 'Assets & Leave', icon: Monitor });
    }
    return tabs;
  });

  watch(visibleTabs, (tabs) => {
    if (!tabs.some((tab) => tab.value === activeTab.value)) {
      activeTab.value = 'overview';
    }
  });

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

  const bookingSections = computed(() => [
    {
      key: 'this_week',
      headingId: 'my-this-week-heading',
      title: 'This Week',
      emptyText: 'No bookings this week.',
      icon: Clock,
      iconClass: 'text-blue-600',
      accentFallback: '#3b82f6',
      hoverBorder: 'hover:border-blue-200',
      titleHover: 'group-hover:text-blue-600',
      confirmedClass: 'bg-blue-50 text-blue-700',
      items: thisWeekVisibleProjects.value,
    },
    {
      key: 'next_week',
      headingId: 'my-next-week-heading',
      title: 'Next Week',
      emptyText: 'No bookings next week.',
      icon: Calendar,
      iconClass: 'text-indigo-600',
      accentFallback: '#6366f1',
      hoverBorder: 'hover:border-indigo-200',
      titleHover: 'group-hover:text-indigo-600',
      confirmedClass: 'bg-indigo-50 text-indigo-700',
      items: nextWeekVisibleProjects.value,
    },
  ]);

  const triggerFileInput = (): void => {
    fileInputRef.value?.click();
  };

  const goToLeave = (): void => {
    void router.push({ name: 'leave' });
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
