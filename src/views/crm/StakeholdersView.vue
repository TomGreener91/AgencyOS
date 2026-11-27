<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="CRM"
        description="The people we know, how well, and who owns each relationship."
      >
        <template #actions>
          <button v-if="canEdit" type="button" class="btn-primary group" @click="formOpen = true">
            <UserPlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
            <span>Add Person</span>
          </button>
        </template>
      </AppPageHeader>
      <CrmTabs />
      <StakeholderFilterBar class="mt-4" :filters="filters" @update="setFilter" />
    </template>

    <AppLoadingScreen v-if="!crmStore.isLoaded" message="Loading people..." />
    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm font-medium text-slate-600">
          {{ results.length }} {{ results.length === 1 ? 'person' : 'people' }}
        </p>
        <CrmFilterChips :chips="chips" @remove="removeChip" @clear="clearAll" />
      </div>
      <AppCard no-padding class="overflow-hidden">
        <StakeholderTable :stakeholders="results" />
      </AppCard>
    </template>

    <StakeholderFormModal :is-open="formOpen" @close="formOpen = false" />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { UserPlus } from 'lucide-vue-next';
  import { computed, ref } from 'vue';
  import CrmFilterChips from '@/components/crm/CrmFilterChips.vue';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import StakeholderFilterBar from '@/components/crm/people/StakeholderFilterBar.vue';
  import StakeholderFormModal from '@/components/crm/people/StakeholderFormModal.vue';
  import StakeholderTable from '@/components/crm/people/StakeholderTable.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import { useStakeholderList } from '@/composables/useStakeholderList';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';

  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const formOpen = ref(false);
  const { filters, setFilter, clearAll, results, chips, removeChip } = useStakeholderList();

  const canEdit = computed(
    () =>
      authStore.hasAccess('crm', 'manage_contacts') || authStore.hasAccess('crm', 'edit_client'),
  );
</script>
