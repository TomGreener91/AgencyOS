<template>
  <AppCard
    :title="page.total === undefined ? 'Open actions' : `Open actions (${page.total})`"
    no-padding
    class="overflow-hidden"
  >
    <template v-if="canEdit" #action>
      <button type="button" class="btn-secondary px-3 py-1.5 text-xs" @click="dialogs?.openForm()">
        <Plus class="h-3.5 w-3.5" aria-hidden="true" />
        <span>New Action</span>
      </button>
    </template>
    <p v-if="error" role="alert" class="px-6 py-4 text-sm font-medium text-red-700">{{ error }}</p>
    <p v-else-if="!page.items.length" class="px-6 py-4 text-sm text-slate-600">
      {{ loading ? 'Loading actions…' : 'No open actions.' }}
    </p>
    <ul v-else class="divide-y divide-slate-100 border-t border-slate-100">
      <ActionListItem
        v-for="action in page.items"
        :key="action.id"
        :action="action"
        :can-edit="canEdit"
        @open="dialogs?.openView($event)"
      />
    </ul>
    <AppPagination
      v-if="page.hasPrev || page.hasNext"
      class="border-t border-slate-100 px-6 py-3"
      :cursor="page"
      noun="actions"
      label="Open action pages"
      @prev="prev"
      @next="next"
    />
    <ActionDialogs ref="dialogs" :can-edit="canEdit" :prefill="prefill" />
  </AppCard>
</template>

<script setup lang="ts">
  import { Plus } from 'lucide-vue-next';
  import { computed, ref } from 'vue';
  import ActionDialogs from '@/components/crm/actions/ActionDialogs.vue';
  import ActionListItem from '@/components/crm/actions/ActionListItem.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import { useListPages } from '@/composables/useListPages';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmActivityStore } from '@/stores/crmActivity.store';
  import type { ActionFilters } from '@/utils/actionFilters';
  import type { ActionPrefill } from '@/utils/actionForm';
  import { formatDateKey } from '@/utils/date';

  const props = defineProps<{
    /** Which actions: a person's (`personIds`) or an organisation's (`scope`, `subUnits`). */
    filters: Pick<Partial<ActionFilters>, 'personIds' | 'scope' | 'subUnits'>;
    /** What a new action from here starts with. */
    prefill?: ActionPrefill;
  }>();

  const PAGE_SIZE = 5;

  const activity = useCrmActivityStore();
  const authStore = useAuthStore();
  const dialogs = ref<InstanceType<typeof ActionDialogs> | null>(null);

  const canEdit = computed(
    () =>
      authStore.hasAccess('touchpoints', 'create') || authStore.hasAccess('touchpoints', 'edit'),
  );
  const request = computed(() => ({
    filters: { ...props.filters, status: 'open' as const, mine: false },
    pageSize: PAGE_SIZE,
    today: formatDateKey(new Date()),
  }));
  const { page, loading, error, next, prev } = useListPages(
    request,
    (r, cursor) => activity.actionsPage({ ...r, cursor }),
    { pageSize: PAGE_SIZE, errorMessage: 'Unable to load the open actions.' },
  );
</script>
