<template>
  <AppCard
    title="Relationship Cover"
    :description="
      kind === 'people'
        ? 'Every owned relationship, longest since contact first — so nothing lapses when an owner is away.'
        : 'Every owned organisation, with activity from its sub-units and people rolled up.'
    "
    no-padding
    class="overflow-hidden"
  >
    <template #action>
      <div class="flex flex-wrap items-center gap-3">
        <label :for="`${id}-overdue`" class="flex items-center gap-2 text-sm text-slate-700">
          <input
            :id="`${id}-overdue`"
            v-model="overdueOnly"
            type="checkbox"
            class="h-4 w-4 rounded border-slate-300"
          />
          Overdue only
        </label>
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

    <StakeholderTable
      v-if="kind === 'people'"
      :stakeholders="visiblePeople"
      empty-text="No owned relationships within these filters."
    />
    <div v-else class="overflow-x-auto">
      <p v-if="visibleOrganisations.length === 0" class="p-6 text-center text-sm text-slate-600">
        No owned organisations within these filters.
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
          <tr v-for="row in visibleOrganisations" :key="row.unit.id" class="hover:bg-slate-50">
            <td class="px-6 py-3">
              <RouterLink
                :to="{ name: 'client-detail', params: { clientId: row.unit.id } }"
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
              {{ row.unit.ownerIds.map((o) => staffName(o) ?? 'Unknown').join(', ') }}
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
  </AppCard>
</template>

<script setup lang="ts">
  import { Building2, Users } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import StakeholderTable from '@/components/crm/people/StakeholderTable.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import type { Stakeholder } from '@/types';
  import { isInactive } from '@/utils/cadence';
  import type { OrganisationCoverRow } from '@/utils/cover';
  import { formatRelativeDays } from '@/utils/format';
  import { pathOf } from '@/utils/orgTree';

  const props = defineProps<{ people: Stakeholder[]; organisations: OrganisationCoverRow[] }>();

  const KINDS = [
    { value: 'people', label: 'People', icon: Users },
    { value: 'organisations', label: 'Organisations', icon: Building2 },
  ] as const;

  const id = useId();
  const now = new Date();
  const { orgIndex } = storeToRefs(useCrmStore());
  const { crm } = storeToRefs(useSettingsStore());
  const { staffName } = useStakeholderLabels();
  const kind = ref<'people' | 'organisations'>('people');
  const overdueOnly = ref(false);

  const visiblePeople = computed(() =>
    overdueOnly.value ? props.people.filter((p) => isInactive(p, crm.value, now)) : props.people,
  );
  const visibleOrganisations = computed(() =>
    overdueOnly.value ? props.organisations.filter((row) => row.overdue) : props.organisations,
  );
</script>
