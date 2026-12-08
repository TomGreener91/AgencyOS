<template>
  <AppCard title="Relationship Cover" :description="description" no-padding class="overflow-hidden">
    <template #action>
      <div class="flex flex-wrap items-center gap-3">
        <AppSegmented v-model="show" :options="showOptions" label="Which records to show" />
        <div
          role="radiogroup"
          aria-label="Show cover for"
          class="inline-flex rounded-xl border border-slate-200 p-1"
        >
          <button
            v-for="option in KINDS"
            :key="option.value"
            type="button"
            role="radio"
            :aria-checked="kind === option.value"
            class="focus-visible:ring-primary flex items-center gap-1.5 rounded-lg px-3 py-1 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
            :class="
              kind === option.value
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            "
            @click="kind = option.value"
          >
            <component :is="option.icon" class="h-4 w-4" aria-hidden="true" />
            {{ option.label }}
          </button>
        </div>
      </div>
    </template>

    <PersonTable
      v-if="kind === 'people'"
      :people="peoplePage.items"
      :empty-text="
        show === 'unowned'
          ? 'Everyone within these filters has an owner.'
          : 'No owned relationships within these filters.'
      "
    />
    <div v-else class="overflow-x-auto">
      <p v-if="visibleOrganisations.length === 0" class="p-6 text-center text-sm text-slate-600">
        {{
          show === 'unowned'
            ? 'Every organisation within these filters has an owner.'
            : 'No owned organisations within these filters.'
        }}
      </p>
      <table v-else class="w-full text-start text-sm">
        <thead
          class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
        >
          <tr>
            <th scope="col" class="px-6 py-3.5 text-start">Organisation</th>
            <th scope="col" class="px-6 py-3.5 text-start">Owners</th>
            <th scope="col" class="px-6 py-3.5 text-start">Last touched</th>
            <th scope="col" class="px-6 py-3.5 text-start">Status</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="row in organisationPage.items" :key="row.unit.id" class="hover:bg-slate-50">
            <td class="px-6 py-3">
              <RouterLink
                :to="{ name: 'organisation-detail', params: { organisationId: row.unit.id } }"
                class="crumb-link font-semibold text-slate-900"
              >
                {{ row.unit.name }}
              </RouterLink>
              <p
                class="max-w-xs truncate text-xs text-slate-500"
                :title="pathOf(row.unit.id, orgIndex)"
              >
                {{ pathOf(row.unit.id, orgIndex) }}
              </p>
            </td>
            <td class="px-6 py-3 text-slate-700">
              <span v-if="row.unit.ownerIds.length === 0" class="font-medium text-amber-800">
                No owner
              </span>
              <template v-else>
                {{ row.unit.ownerIds.map((o) => staffName(o) ?? 'Unknown').join(', ') }}
              </template>
            </td>
            <td class="px-6 py-3 text-slate-700">
              {{ formatRelativeDays(row.lastTouchedAt, now) }}
            </td>
            <td class="px-6 py-3">
              <AppBadge :variant="row.overdue ? 'danger' : 'success'">
                {{ row.overdue ? 'Overdue' : 'In contact' }}
              </AppBadge>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AppPagination
      v-if="kind === 'people' && peoplePage.totalPages > 1"
      class="border-t border-slate-100 px-6 py-3"
      :page="peoplePage"
      label="Relationship cover pages"
      noun="people"
      @change="setPeoplePage"
    />
    <AppPagination
      v-if="kind === 'organisations' && organisationPage.totalPages > 1"
      class="border-t border-slate-100 px-6 py-3"
      :page="organisationPage"
      label="Relationship cover pages"
      noun="organisations"
      @change="setOrganisationPage"
    />
  </AppCard>
</template>

<script setup lang="ts">
  import { Building2, Users } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import { RouterLink } from 'vue-router';
  import PersonTable from '@/components/crm/people/PersonTable.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import AppSegmented from '@/components/shared/ui/AppSegmented.vue';
  import { DETAIL_PAGE_SIZE, usePagination } from '@/composables/usePagination';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import type { Person } from '@/types';
  import { isInactive } from '@/utils/cadence';
  import type { OrganisationCoverRow } from '@/utils/cover';
  import { formatRelativeDays } from '@/utils/format';
  import { pathOf } from '@/utils/orgTree';

  const props = defineProps<{
    people: Person[];
    organisations: OrganisationCoverRow[];
    unownedPeople: Person[];
    unownedOrganisations: OrganisationCoverRow[];
  }>();

  type CoverShow = 'owned' | 'overdue' | 'unowned';

  const KINDS = [
    { value: 'people', label: 'People', icon: Users },
    { value: 'organisations', label: 'Organisations', icon: Building2 },
  ] as const;

  const now = new Date();
  const { orgIndex } = storeToRefs(useCrmStore());
  const { crm } = useCrmSettings();
  const { staffName } = usePersonLabels();
  const kind = ref<'people' | 'organisations'>('people');
  const show = ref<CoverShow>('owned');

  const overduePeople = computed(() => props.people.filter((p) => isInactive(p, crm.value, now)));
  const overdueOrganisations = computed(() => props.organisations.filter((row) => row.overdue));
  const peopleBy = computed<Record<CoverShow, Person[]>>(() => ({
    owned: props.people,
    overdue: overduePeople.value,
    unowned: props.unownedPeople,
  }));
  const organisationsBy = computed<Record<CoverShow, OrganisationCoverRow[]>>(() => ({
    owned: props.organisations,
    overdue: overdueOrganisations.value,
    unowned: props.unownedOrganisations,
  }));
  const visiblePeople = computed(() => peopleBy.value[show.value]);
  const visibleOrganisations = computed(() => organisationsBy.value[show.value]);

  const showOptions = computed<{ value: CoverShow; label: string; count: number }[]>(() => {
    const counts = kind.value === 'people' ? peopleBy.value : organisationsBy.value;
    return [
      { value: 'owned', label: 'Owned', count: counts.owned.length },
      { value: 'overdue', label: 'Overdue', count: counts.overdue.length },
      { value: 'unowned', label: 'No owner', count: counts.unowned.length },
    ];
  });

  const description = computed(() => {
    const noun = kind.value === 'people' ? 'person' : 'organisation';
    if (show.value === 'unowned')
      return `Every active ${noun} nobody owns yet — give each an owner so they are looked after.`;
    return kind.value === 'people'
      ? 'Every owned relationship, longest since contact first — so nothing lapses when an owner is away.'
      : 'Every owned organisation, with activity from its sub-units and people rolled up.';
  });

  const { page: peoplePage, setPage: setPeoplePage } = usePagination(visiblePeople, {
    pageSize: DETAIL_PAGE_SIZE.people,
    resetOn: show,
  });
  const { page: organisationPage, setPage: setOrganisationPage } = usePagination(
    visibleOrganisations,
    { pageSize: DETAIL_PAGE_SIZE.people, resetOn: show },
  );
</script>
