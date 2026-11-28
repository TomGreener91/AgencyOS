<template>
  <div class="overflow-x-auto">
    <table class="w-full text-start text-sm">
      <thead
        class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
      >
        <tr>
          <th scope="col" class="px-6 py-3.5 text-start">Project</th>
          <th scope="col" class="px-6 py-3.5 text-start">Status</th>
          <th scope="col" class="px-6 py-3.5 text-start">Value</th>
          <th scope="col" class="px-6 py-3.5 text-start">Lead</th>
          <th scope="col" class="px-6 py-3.5 text-end">Estimated</th>
          <th scope="col" class="px-6 py-3.5 text-end">Revenue</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        <tr v-if="projects.length === 0">
          <td colspan="6" class="p-8 text-center text-sm text-slate-600">{{ emptyText }}</td>
        </tr>
        <tr v-for="p in projects" :key="p.id" class="group hover:bg-slate-50">
          <td class="px-6 py-4">
            <div class="flex flex-wrap items-center gap-2">
              <RouterLink
                :to="{ name: 'project-detail', params: { projectId: p.id } }"
                class="text-primary font-bold hover:underline"
              >
                {{ p.name }}
              </RouterLink>
              <AppTagIcons :tag-ids="p.tagIds ?? []" />
              <span
                v-if="isInfluenced(p, engagements)"
                class="tag-chip bg-emerald-50 text-emerald-700"
                title="We logged a touchpoint with its people before getting involved"
                >Influenced</span
              >
              <span
                v-if="isSingleThreaded(p, stakeholderLookup)"
                class="tag-chip bg-amber-50 text-amber-800"
                title="Still being pursued, and relies on one relationship or none"
              >
                <TriangleAlert class="h-3 w-3" aria-hidden="true" />
                Single-threaded
              </span>
            </div>
            <p v-if="showUnit" class="mt-0.5 truncate text-xs text-slate-500">
              {{ pathOf(p.clientId, orgIndex) }}
            </p>
          </td>
          <td class="px-6 py-4">
            <AppBadge :variant="statusVariant(p)">{{ statusLabel(p) }}</AppBadge>
          </td>
          <td class="px-6 py-4 text-xs text-slate-700">
            <span v-if="p.strategicValue" class="font-semibold capitalize">{{
              p.strategicValue
            }}</span>
            <span v-else class="text-slate-400">—</span>
          </td>
          <td class="px-6 py-4 text-slate-700">{{ staffName(p.leadStaffId) ?? '—' }}</td>
          <td class="px-6 py-4 text-end font-semibold text-slate-900">
            {{
              p.estimatedBudgetValue !== undefined ? formatCurrency(p.estimatedBudgetValue) : '—'
            }}
          </td>
          <td class="px-6 py-4 text-end text-slate-700">
            {{ formatCurrency(projectRevenue(p, quotes)) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
  import { TriangleAlert } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { RouterLink } from 'vue-router';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Project } from '@/types';
  import { formatCurrency } from '@/utils/format';
  import { pathOf } from '@/utils/orgTree';
  import { isInfluenced, isSingleThreaded, projectOutcome, projectRevenue } from '@/utils/pipeline';

  withDefaults(defineProps<{ projects: Project[]; showUnit?: boolean; emptyText?: string }>(), {
    showUnit: true,
    emptyText: 'No projects yet.',
  });

  const { orgIndex, quotes, engagements, stakeholderLookup } = storeToRefs(useCrmStore());
  const { staffName } = useStakeholderLabels();
  const configLists = useConfigListsStore();
  const leadTypes = computed(() => configLists.lookup('leadTypes'));

  const statusLabel = (p: Project): string => {
    if (p.status === 'Closed' && p.closureType) return `Closed · ${p.closureType}`;
    const leadType =
      p.status === 'Lead' && p.leadTypeId ? leadTypes.value.get(p.leadTypeId) : undefined;
    return leadType ? leadType.name : p.status;
  };
  const statusVariant = (p: Project): BadgeVariant => {
    const outcome = projectOutcome(p);
    return outcome === 'won' ? 'success' : outcome === 'lost' ? 'danger' : 'info';
  };
</script>
