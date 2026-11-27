<template>
  <div class="overflow-x-auto">
    <table class="w-full text-start text-sm">
      <thead
        class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
      >
        <tr>
          <th scope="col" class="px-6 py-3.5 text-start">Opportunity</th>
          <th scope="col" class="px-6 py-3.5 text-start">Stage</th>
          <th scope="col" class="px-6 py-3.5 text-start">Value</th>
          <th scope="col" class="px-6 py-3.5 text-start">Lead</th>
          <th scope="col" class="px-6 py-3.5 text-end">Estimated</th>
          <th scope="col" class="px-6 py-3.5 text-end">Revenue</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        <tr v-if="opportunities.length === 0">
          <td colspan="6" class="p-8 text-center text-sm text-slate-600">{{ emptyText }}</td>
        </tr>
        <tr
          v-for="o in opportunities"
          :key="o.id"
          class="group hover:bg-slate-50"
          :class="o.archived ? 'opacity-60' : ''"
        >
          <td class="px-6 py-4">
            <div class="flex flex-wrap items-center gap-2">
              <RouterLink
                :to="{ name: 'crm-opportunity', params: { opportunityId: o.id } }"
                class="text-primary font-bold hover:underline"
              >
                {{ o.name }}
              </RouterLink>
              <AppTagIcons :tag-ids="o.tagIds" />
              <span
                v-if="influenced(o)"
                class="tag-chip bg-emerald-50 text-emerald-700"
                title="We logged a touchpoint with its people before getting involved"
                >Influenced</span
              >
              <span
                v-if="singleThreaded(o)"
                class="tag-chip bg-amber-50 text-amber-800"
                title="Open, and relies on one relationship or none"
              >
                <TriangleAlert class="h-3 w-3" aria-hidden="true" />
                Single-threaded
              </span>
            </div>
            <p v-if="showUnit && o.clientId" class="mt-0.5 truncate text-xs text-slate-500">
              {{ pathOf(o.clientId, orgIndex) }}
            </p>
          </td>
          <td class="px-6 py-4">
            <AppBadge :variant="stageVariant(o)">{{ stageName(o.stageId) }}</AppBadge>
          </td>
          <td class="px-6 py-4 text-xs text-slate-700">
            <span class="font-semibold capitalize">{{ o.strategicValue }}</span>
            <span v-if="o.valueScore !== undefined" class="text-slate-500">
              · score {{ o.valueScore }}</span
            >
          </td>
          <td class="px-6 py-4 text-slate-700">{{ staffName(o.leadStaffId) ?? '—' }}</td>
          <td class="px-6 py-4 text-end font-semibold text-slate-900">
            {{ o.estimatedValue !== undefined ? formatCurrency(o.estimatedValue) : '—' }}
          </td>
          <td class="px-6 py-4 text-end text-slate-700">
            {{ formatCurrency(opportunityRevenue(o, quotes)) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
  import { TriangleAlert } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { RouterLink } from 'vue-router';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Opportunity } from '@/types';
  import { formatCurrency } from '@/utils/format';
  import {
    isInfluenced,
    isSingleThreaded,
    opportunityRevenue,
    stageCategory,
  } from '@/utils/opportunities';
  import { pathOf } from '@/utils/orgTree';

  withDefaults(
    defineProps<{ opportunities: Opportunity[]; showUnit?: boolean; emptyText?: string }>(),
    {
      showUnit: true,
      emptyText: 'No opportunities yet.',
    },
  );

  const configLists = useConfigListsStore();
  const { orgIndex, quotes, engagements, stakeholderLookup } = storeToRefs(useCrmStore());
  const { staffName } = useStakeholderLabels();

  const stageName = (id: string): string =>
    configLists.lookup('opportunityStages').get(id)?.name ?? 'Unknown';
  const stageVariant = (o: Opportunity): BadgeVariant => {
    const category = stageCategory(o.stageId, configLists.lookup('opportunityStages'));
    return category === 'won' ? 'success' : category === 'lost' ? 'danger' : 'info';
  };
  const influenced = (o: Opportunity): boolean => isInfluenced(o, engagements.value);
  const singleThreaded = (o: Opportunity): boolean =>
    isSingleThreaded(o, configLists.lookup('opportunityStages'), stakeholderLookup.value);
</script>
