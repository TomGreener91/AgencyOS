<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="Postgres spike"
        description="People read through the API from Postgres, most recently touched first."
      />
    </template>

    <AppCard :no-padding="true">
      <AppLoader v-if="loading" />
      <p v-else-if="error" role="alert" class="p-4 text-sm text-red-700">{{ error }}</p>
      <AppEmptyState v-else-if="people.length === 0" message="No people yet." />
      <table v-else class="w-full text-sm">
        <thead>
          <tr class="border-b border-slate-200 text-start text-xs text-slate-600 uppercase">
            <th scope="col" class="p-3 text-start">Person</th>
            <th scope="col" class="p-3 text-start">Last touched</th>
            <th scope="col" class="p-3 text-start">Next step due</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="person in people" :key="person.id" class="border-b border-slate-100">
            <td class="p-3 font-medium text-slate-900">{{ person.fullName }}</td>
            <td class="p-3 text-slate-700">{{ person.lastTouchpointAt ?? 'Never' }}</td>
            <td class="p-3 text-slate-700">{{ person.nextStepDueAt ?? '—' }}</td>
          </tr>
        </tbody>
      </table>
    </AppCard>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { onMounted, ref } from 'vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppEmptyState from '@/components/shared/ui/AppEmptyState.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import { apiGet } from '@/services/api.service';
  import { logger } from '@/utils/logger';

  type PersonActivity = {
    id: string;
    fullName: string;
    lastTouchpointAt: string | null;
    nextStepDueAt: string | null;
  };

  const people = ref<PersonActivity[]>([]);
  const loading = ref(true);
  const error = ref('');

  onMounted(async () => {
    try {
      people.value = (
        await apiGet<{ people: PersonActivity[] }>('/crm/people', { limit: 50 })
      ).people;
    } catch (err: unknown) {
      logger.error('Postgres spike: loading people failed', err);
      error.value = err instanceof Error ? err.message : 'Unable to load people.';
    } finally {
      loading.value = false;
    }
  });
</script>
