<template>
  <AppLoadingScreen v-if="loading" message="Loading administration..." />

  <AppPageLayout v-else>
    <template #header>
      <AppPageHeader
        title="Administration"
        description="Manage teams, staff, locations, rates, permissions and fields."
      />

      <div
        class="mt-2 flex flex-col-reverse gap-3 border-b border-slate-200 md:flex-row md:items-end md:justify-between"
      >
        <AppTabs
          v-model="activeTab"
          :options="ADMIN_TABS"
          label="Administration sections"
          class="border-b-0"
        />
        <div v-if="activeTab !== 'features'" class="flex items-center gap-2.5 pb-2">
          <span :id="showArchivedLabelId" class="text-xs font-semibold text-slate-600">
            Show archived
          </span>
          <button
            type="button"
            role="switch"
            :aria-checked="showArchived"
            :aria-labelledby="showArchivedLabelId"
            class="focus-visible:ring-primary relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            :class="showArchived ? 'bg-primary' : 'bg-slate-300'"
            @click="showArchived = !showArchived"
          >
            <span
              class="pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200"
              :class="showArchived ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0'"
            />
          </button>
        </div>
      </div>
    </template>

    <AdminTeamsTab
      v-if="activeTab === 'teams'"
      :show-archived="showArchived"
      :can-manage="canManageTeams"
      :get-latest-config="getLatestConfig"
      :on-refresh="refreshData"
    />

    <AdminStaffTab
      v-else-if="activeTab === 'staff'"
      :show-archived="showArchived"
      :can-manage="canManageStaff"
      :get-latest-config="getLatestConfig"
      :on-refresh="refreshData"
    />

    <AdminLocationsTab
      v-else-if="activeTab === 'locations'"
      :show-archived="showArchived"
      :can-manage="canManageLocations"
      :on-refresh="refreshData"
    />

    <AdminRolesTab
      v-else-if="activeTab === 'roles'"
      :show-archived="showArchived"
      :can-manage="canManageRoles"
      :on-refresh="refreshData"
    />

    <AdminSectorsTab
      v-else-if="activeTab === 'sectors'"
      :show-archived="showArchived"
      :can-manage="canManageSectors"
      :on-refresh="refreshData"
    />

    <AdminListsTab
      v-else-if="activeTab === 'lists'"
      :show-archived="showArchived"
      :can-manage="canManageConfig"
    />

    <AdminFeaturesTab v-else-if="activeTab === 'features'" :can-manage="canManageConfig" />

    <AdminPermissionsTab
      v-else
      :show-archived="showArchived"
      :can-manage="canManagePermissions"
      :on-refresh="refreshData"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import {
    Briefcase,
    DollarSign,
    Layers,
    List,
    MapPin,
    Shield,
    SlidersHorizontal,
    Users,
  } from 'lucide-vue-next';
  import { useId } from 'vue';
  import AdminFeaturesTab from '@/components/admin/AdminFeaturesTab.vue';
  import AdminListsTab from '@/components/admin/config/AdminListsTab.vue';
  import AdminLocationsTab from '@/components/admin/AdminLocationsTab.vue';
  import AdminPermissionsTab from '@/components/admin/AdminPermissionsTab.vue';
  import AdminRolesTab from '@/components/admin/AdminRolesTab.vue';
  import AdminSectorsTab from '@/components/admin/AdminSectorsTab.vue';
  import AdminStaffTab from '@/components/admin/AdminStaffTab.vue';
  import AdminTeamsTab from '@/components/admin/AdminTeamsTab.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppTabs from '@/components/shared/ui/AppTabs.vue';
  import type { AppTabOption } from '@/components/shared/ui/appTabs';
  import { useAdminData, type AdminTabId } from '@/composables/useAdminData';

  const ADMIN_TABS: AppTabOption<AdminTabId>[] = [
    { value: 'teams', label: 'Teams', icon: Layers },
    { value: 'staff', label: 'Staff', icon: Users },
    { value: 'roles', label: 'Roles', icon: DollarSign },
    { value: 'locations', label: 'Locations', icon: MapPin },
    { value: 'sectors', label: 'Sectors', icon: Briefcase },
    { value: 'permissions', label: 'Permissions', icon: Shield },
    { value: 'lists', label: 'Fields', icon: List },
    { value: 'features', label: 'Features', icon: SlidersHorizontal },
  ];

  const showArchivedLabelId = useId();

  const {
    loading,
    showArchived,
    activeTab,
    canManageTeams,
    canManageStaff,
    canManageLocations,
    canManageRoles,
    canManageSectors,
    canManagePermissions,
    canManageConfig,
    refreshData,
    getLatestConfig,
  } = useAdminData();
</script>
