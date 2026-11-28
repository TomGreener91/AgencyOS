<template>
  <AppLoadingScreen v-if="loading" message="Loading administration..." />

  <AppPageLayout v-else>
    <template #header>
      <AppPageHeader
        title="Administration"
        description="Manage teams, staff, locations, and rates."
      >
        <template #actions>
          <div class="flex items-center gap-3">
            <span :id="showArchivedLabelId" class="text-sm font-medium text-slate-600">
              Show Archived
            </span>
            <button
              type="button"
              role="switch"
              :aria-checked="showArchived"
              :aria-labelledby="showArchivedLabelId"
              class="focus-visible:ring-primary relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              :class="showArchived ? 'bg-primary' : 'bg-slate-300'"
              @click="showArchived = !showArchived"
            >
              <span
                class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200"
                :class="showArchived ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'"
              />
            </button>
          </div>
        </template>
      </AppPageHeader>

      <div
        role="tablist"
        aria-label="Administration sections"
        class="mt-4 flex flex-wrap gap-2 border-b border-slate-200"
      >
        <button
          v-for="tab in ADMIN_TABS"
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
          <component :is="tab.icon" class="h-4 w-4" aria-hidden="true" />
          <span>{{ tab.label }}</span>
        </button>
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

    <AdminSettingsTab v-else-if="activeTab === 'settings'" :can-manage="canManageConfig" />

    <AdminScoringTab v-else-if="activeTab === 'scoring'" :can-manage="canManageConfig" />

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
    Gauge,
    Layers,
    List,
    MapPin,
    Settings,
    Shield,
    Users,
  } from 'lucide-vue-next';
  import { useId, type Component } from 'vue';
  import AdminScoringTab from '@/components/admin/config/AdminScoringTab.vue';
  import AdminListsTab from '@/components/admin/config/AdminListsTab.vue';
  import AdminSettingsTab from '@/components/admin/config/AdminSettingsTab.vue';
  import AdminLocationsTab from '@/components/admin/AdminLocationsTab.vue';
  import AdminPermissionsTab from '@/components/admin/AdminPermissionsTab.vue';
  import AdminRolesTab from '@/components/admin/AdminRolesTab.vue';
  import AdminSectorsTab from '@/components/admin/AdminSectorsTab.vue';
  import AdminStaffTab from '@/components/admin/AdminStaffTab.vue';
  import AdminTeamsTab from '@/components/admin/AdminTeamsTab.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import { useAdminData, type AdminTabId } from '@/composables/useAdminData';

  const ADMIN_TABS: Array<{ id: AdminTabId; label: string; icon: Component }> = [
    { id: 'teams', label: 'Teams', icon: Layers },
    { id: 'staff', label: 'Staff', icon: Users },
    { id: 'roles', label: 'Roles', icon: DollarSign },
    { id: 'locations', label: 'Locations', icon: MapPin },
    { id: 'sectors', label: 'Sectors', icon: Briefcase },
    { id: 'permissions', label: 'Permissions', icon: Shield },
    { id: 'lists', label: 'Lists', icon: List },
    { id: 'scoring', label: 'Scoring', icon: Gauge },
    { id: 'settings', label: 'Settings', icon: Settings },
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
