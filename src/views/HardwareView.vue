<template>
  <AppLoadingScreen v-if="loading" message="Loading hardware inventory..." />

  <AppPageLayout v-else>
    <template #header>
      <AppPageHeader title="Hardware Inventory" description="Track and manage office equipment.">
        <template #actions>
          <div class="flex items-center gap-3">
            <span :id="archivedLabelId" class="text-sm font-medium text-slate-600">
              Show Archived
            </span>
            <button
              type="button"
              role="switch"
              :aria-checked="showArchived"
              :aria-labelledby="archivedLabelId"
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

          <button v-if="canManage" type="button" class="btn-primary" @click="openAddModal">
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Add Hardware</span>
          </button>
        </template>
      </AppPageHeader>

      <div
        class="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:flex-row"
      >
        <label :for="searchInputId" class="relative block flex-1">
          <span class="sr-only">Search hardware by name or serial number</span>
          <Search
            class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            :id="searchInputId"
            v-model="searchTerm"
            type="text"
            placeholder="Search name or serial..."
            class="input-base border-none bg-transparent py-2 ps-9 pe-3 focus:bg-slate-50"
          />
        </label>

        <div class="flex flex-wrap gap-2">
          <label :for="officeFilterId" class="block">
            <span class="sr-only">Filter by office</span>
            <select
              :id="officeFilterId"
              v-model="filterOffice"
              class="input-base border-none bg-slate-50 py-2"
            >
              <option value="All">All Offices</option>
              <option v-for="office in offices" :key="office.id" :value="office.id">
                {{ office.name }}
              </option>
            </select>
          </label>

          <label :for="typeFilterId" class="block">
            <span class="sr-only">Filter by hardware type</span>
            <select
              :id="typeFilterId"
              v-model="filterType"
              class="input-base border-none bg-slate-50 py-2"
            >
              <option value="All">All Types</option>
              <option v-for="typeOption in HARDWARE_TYPES" :key="typeOption" :value="typeOption">
                {{ typeOption }}
              </option>
            </select>
          </label>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
      <AppStatCard
        color="blue"
        :icon="Monitor"
        title="Total Assets"
        :value="stats.total"
        variant="horizontal"
      />
      <AppStatCard
        color="green"
        :icon="Check"
        title="Available"
        :value="stats.available"
        variant="horizontal"
      />
      <AppStatCard
        color="amber"
        :icon="LogOut"
        title="Checked Out"
        :value="stats.checkedOut"
        variant="horizontal"
      />
    </div>

    <AppCard no-padding class="overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-6 py-4">
                <span class="sr-only">Type</span>
              </th>
              <th scope="col" class="px-6 py-4 text-start">Item</th>
              <th scope="col" class="px-6 py-4 text-start">Serial</th>
              <th scope="col" class="px-6 py-4 text-start">Location</th>
              <th scope="col" class="px-6 py-4 text-start">Status</th>
              <th scope="col" class="px-6 py-4 text-end">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="filteredHardware.length === 0">
              <td colspan="6" class="p-8 text-center text-sm text-slate-600">No hardware found.</td>
            </tr>
            <tr
              v-for="item in filteredHardware"
              :key="item.id"
              class="transition-colors hover:bg-slate-50"
              :class="item.archived ? 'bg-slate-50/70 opacity-75' : ''"
            >
              <td class="px-6 py-4">
                <div
                  class="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600"
                  aria-hidden="true"
                >
                  <component :is="getTypeIcon(item.type)" class="h-5 w-5" />
                </div>
              </td>
              <td class="px-6 py-4">
                <div class="flex flex-wrap items-center gap-2 font-bold text-slate-900">
                  <span :class="item.archived ? 'italic' : ''">{{ item.name }}</span>
                  <AppBadge v-if="item.archived" variant="neutral">Archived</AppBadge>
                </div>
                <div class="text-xs text-slate-600">{{ item.condition }}</div>
              </td>
              <td class="px-6 py-4 font-mono text-xs text-slate-700">
                {{ item.serialNumber }}
              </td>
              <td class="px-6 py-4">
                <div class="flex items-center gap-1.5 text-slate-700">
                  <MapPin class="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                  <span>{{ officeLookup.get(item.officeId)?.name ?? 'Unknown' }}</span>
                </div>
              </td>
              <td class="px-6 py-4">
                <div v-if="item.assignedUserId" class="flex flex-wrap items-center gap-2">
                  <AppBadge variant="warning">Checked Out</AppBadge>
                  <span class="flex items-center gap-1 text-xs font-medium text-slate-700">
                    <User class="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {{
                        item.assignedUserId === currentUser?.id
                          ? 'You'
                          : (staffLookup.get(item.assignedUserId)?.fullName ?? 'Unknown User')
                      }}
                    </span>
                  </span>
                </div>
                <AppBadge v-else variant="success">Available</AppBadge>
              </td>
              <td class="px-6 py-4 text-end">
                <div class="flex items-center justify-end gap-2">
                  <button
                    v-if="canUserCheckIn(item)"
                    type="button"
                    :disabled="processing"
                    class="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50"
                    @click="openCheckInModal(item)"
                  >
                    <LogIn class="h-3 w-3" aria-hidden="true" />
                    <span>Check In</span>
                  </button>

                  <button
                    v-if="canUserCheckOut(item)"
                    type="button"
                    :disabled="processing"
                    class="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50"
                    @click="openCheckOutModal(item)"
                  >
                    <LogOut class="h-3 w-3" aria-hidden="true" />
                    <span>Check Out</span>
                  </button>

                  <button
                    v-if="canManage"
                    type="button"
                    :aria-label="`Edit ${item.name}`"
                    title="Edit Hardware"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                    @click="openEditModal(item)"
                  >
                    <Edit2 class="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    v-if="canManage"
                    type="button"
                    :aria-label="item.archived ? `Restore ${item.name}` : `Archive ${item.name}`"
                    :title="item.archived ? 'Restore Hardware' : 'Archive Hardware'"
                    class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:outline-none"
                    :class="item.archived ? 'hover:text-emerald-700' : 'hover:text-red-700'"
                    @click="archiveTarget = item"
                  >
                    <ArchiveRestore v-if="item.archived" class="h-4 w-4" aria-hidden="true" />
                    <Archive v-else class="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <HardwareFormModal
      :is-open="isFormModalOpen"
      :editing-item="editingItem"
      :offices="offices"
      :staff-list="staffList"
      :can-override-assignee="canOverrideAssignee"
      :processing="processing"
      :on-save="saveHardware"
      @close="isFormModalOpen = false"
    />

    <HardwareTransferModals
      :is-check-out-open="isCheckOutModalOpen"
      :is-check-in-open="isCheckInModalOpen"
      :selected-item="selectedItem"
      :current-user-name="currentUser?.fullName ?? ''"
      :offices="offices"
      :processing="processing"
      @close-check-out="closeTransferModals"
      @close-check-in="closeTransferModals"
      @confirm-check-out="handleConfirmCheckOut"
      @confirm-check-in="handleConfirmCheckIn"
    />

    <AppConfirmModal
      :is-open="Boolean(archiveTarget)"
      :title="archiveTarget?.archived ? 'Restore Hardware' : 'Archive Hardware'"
      :message="
        archiveTarget
          ? archiveTarget.archived
            ? `Restore ${archiveTarget.name} back to active inventory?`
            : `Archive ${archiveTarget.name}? It will be hidden from active inventory and unavailable for checkout.`
          : ''
      "
      :confirm-label="archiveTarget?.archived ? 'Restore' : 'Archive'"
      :variant="archiveTarget?.archived ? 'primary' : 'danger'"
      :loading="processing"
      @confirm="handleConfirmArchive"
      @cancel="archiveTarget = null"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import {
    Archive,
    ArchiveRestore,
    Briefcase,
    Check,
    Edit2,
    Laptop,
    LogIn,
    LogOut,
    MapPin,
    Monitor,
    MousePointer,
    Plus,
    Search,
    Smartphone,
    Tablet,
    User,
  } from 'lucide-vue-next';
  import { ref, useId, type Component } from 'vue';
  import HardwareFormModal from '@/components/hardware/HardwareFormModal.vue';
  import HardwareTransferModals from '@/components/hardware/HardwareTransferModals.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import { useHardware } from '@/composables/useHardware';
  import type { HardwareItem, HardwareType } from '@/types';

  const HARDWARE_TYPES: HardwareType[] = [
    'Laptop',
    'Monitor',
    'Phone',
    'Tablet',
    'Accessory',
    'Other',
  ];

  const {
    currentUser,
    offices,
    staffList,
    officeLookup,
    staffLookup,
    loading,
    processing,
    searchTerm,
    filterOffice,
    filterType,
    showArchived,
    stats,
    filteredHardware,
    canManage,
    canOverrideAssignee,
    canUserCheckIn,
    canUserCheckOut,
    saveHardware,
    confirmCheckOut,
    confirmCheckIn,
    toggleArchiveHardware,
  } = useHardware();

  const archivedLabelId = useId();
  const searchInputId = useId();
  const officeFilterId = useId();
  const typeFilterId = useId();

  const isFormModalOpen = ref(false);
  const isCheckOutModalOpen = ref(false);
  const isCheckInModalOpen = ref(false);
  const editingItem = ref<HardwareItem | null>(null);
  const selectedItem = ref<HardwareItem | null>(null);
  const archiveTarget = ref<HardwareItem | null>(null);

  const getTypeIcon = (type: HardwareType): Component => {
    switch (type) {
      case 'Laptop':
        return Laptop;
      case 'Phone':
        return Smartphone;
      case 'Tablet':
        return Tablet;
      case 'Monitor':
        return Monitor;
      case 'Accessory':
        return MousePointer;
      default:
        return Briefcase;
    }
  };

  const openAddModal = (): void => {
    editingItem.value = null;
    isFormModalOpen.value = true;
  };

  const openEditModal = (item: HardwareItem): void => {
    editingItem.value = item;
    isFormModalOpen.value = true;
  };

  const openCheckOutModal = (item: HardwareItem): void => {
    selectedItem.value = item;
    isCheckOutModalOpen.value = true;
  };

  const openCheckInModal = (item: HardwareItem): void => {
    selectedItem.value = item;
    isCheckInModalOpen.value = true;
  };

  const closeTransferModals = (): void => {
    isCheckOutModalOpen.value = false;
    isCheckInModalOpen.value = false;
    selectedItem.value = null;
  };

  const handleConfirmCheckOut = async (): Promise<void> => {
    if (!selectedItem.value) return;
    const ok = await confirmCheckOut(selectedItem.value);
    if (ok) closeTransferModals();
  };

  const handleConfirmCheckIn = async (officeId: string): Promise<void> => {
    if (!selectedItem.value) return;
    const ok = await confirmCheckIn(selectedItem.value, officeId);
    if (ok) closeTransferModals();
  };

  const handleConfirmArchive = async (): Promise<void> => {
    if (!archiveTarget.value) return;
    const ok = await toggleArchiveHardware(archiveTarget.value);
    if (ok) archiveTarget.value = null;
  };
</script>
