<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="CRM"
        description="The people we know, how well, and who owns each relationship."
      >
        <template #actions>
          <AppButton v-if="canEdit" variant="primary" class="group" @click="formOpen = true">
            <UserPlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
            <span>Add Person</span>
          </AppButton>
        </template>
      </AppPageHeader>
      <CrmTabs />
      <StakeholderFilterBar class="mt-4" :filters="filters" @update="setFilter" />
    </template>

    <AppLoadingScreen v-if="!crmStore.isLoaded" message="Loading people..." />
    <template v-else>
      <div :id="listId" class="flex scroll-mt-4 flex-wrap items-center justify-between gap-3">
        <p class="text-sm font-medium text-slate-600">
          {{ results.length }} {{ results.length === 1 ? 'person' : 'people' }}
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <CrmFilterChips :chips="chips" @remove="removeChip" @clear="clearAll" />
          <AppSegmented v-model="view" :options="VIEWS" label="Layout" />
        </div>
      </div>
      <StakeholderCardGrid v-if="view === 'cards'" :stakeholders="page.items" />
      <AppCard v-else no-padding class="overflow-hidden">
        <StakeholderTable :stakeholders="page.items" />
      </AppCard>
      <AppPagination :page="page" noun="people" :anchor-id="listId" @change="setPage" />
    </template>

    <StakeholderFormModal :is-open="formOpen" @close="formOpen = false" />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { LayoutGrid, List, UserPlus } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import CrmFilterChips from '@/components/crm/CrmFilterChips.vue';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import StakeholderCardGrid from '@/components/crm/people/StakeholderCardGrid.vue';
  import StakeholderFilterBar from '@/components/crm/people/StakeholderFilterBar.vue';
  import StakeholderFormModal from '@/components/crm/people/StakeholderFormModal.vue';
  import StakeholderTable from '@/components/crm/people/StakeholderTable.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import AppSegmented from '@/components/shared/ui/AppSegmented.vue';
  import { useStakeholderList } from '@/composables/useStakeholderList';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';

  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const VIEWS = [
    { value: 'cards', label: 'Cards', icon: LayoutGrid },
    { value: 'list', label: 'List', icon: List },
  ] as const;

  const formOpen = ref(false);
  const view = ref<'cards' | 'list'>('cards');
  const { filters, setFilter, clearAll, results, page, setPage, chips, removeChip } =
    useStakeholderList();
  const listId = `${useId()}-list`;

  const canEdit = computed(
    () =>
      authStore.hasAccess('crm', 'manage_contacts') || authStore.hasAccess('crm', 'edit_client'),
  );
</script>
