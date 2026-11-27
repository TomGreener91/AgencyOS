<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-slate-600">
        <span class="font-semibold text-slate-900">{{ results.length }}</span>
        {{ results.length === 1 ? 'person' : 'people' }}
      </p>
      <button v-if="canEdit" type="button" class="btn-primary group" @click="formOpen = true">
        <UserPlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
        <span>New person</span>
      </button>
    </div>

    <StakeholderFilterBar :filters="filters" @update="setFilter" />
    <CrmFilterChips :chips="chips" @remove="removeChip" @clear="clearAll" />

    <AppLoader v-if="!crmStore.isLoaded" label="Loading people" />
    <AppCard v-else no-padding class="overflow-x-auto p-2">
      <StakeholderTable :stakeholders="results" />
    </AppCard>

    <StakeholderFormModal :is-open="formOpen" @close="formOpen = false" />
  </div>
</template>

<script setup lang="ts">
  import { UserPlus } from 'lucide-vue-next';
  import { computed, ref } from 'vue';
  import CrmFilterChips from '@/components/crm/CrmFilterChips.vue';
  import StakeholderFilterBar from '@/components/crm/people/StakeholderFilterBar.vue';
  import StakeholderFormModal from '@/components/crm/people/StakeholderFormModal.vue';
  import StakeholderTable from '@/components/crm/people/StakeholderTable.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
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
