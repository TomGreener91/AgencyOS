<template>
  <div class="space-y-6">
    <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <AppCard title="By Team Member" :description="`Touchpoints ${insights.periodLabel.value}.`">
        <HorizontalBars :items="staffBars" label="Touchpoints by team member" />
      </AppCard>
      <AppCard title="By Type" :description="`Touchpoints ${insights.periodLabel.value}.`">
        <HorizontalBars :items="typeBars" label="Touchpoints by type" color="#06b6d4" />
        <p class="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-600">
          Median days from first touch to first meeting:
          <strong class="text-slate-900">{{ insights.medianDays.value ?? '—' }}</strong>
        </p>
      </AppCard>
    </div>

    <AppCard title="Breakdown" description="Split by any custom field marked “Report in Insights”.">
      <template #action>
        <div v-if="insights.reportableFields.value.length" class="flex flex-wrap gap-2">
          <select
            v-model="fieldId"
            aria-label="Break down by field"
            class="input-base w-auto py-1.5 text-xs"
          >
            <option v-for="f in insights.reportableFields.value" :key="f.id" :value="f.id">
              By {{ f.name.toLowerCase() }}
            </option>
          </select>
          <select v-model="measure" aria-label="Measure" class="input-base w-auto py-1.5 text-xs">
            <option value="touchpoints">Touchpoints {{ insights.periodLabel.value }}</option>
            <option value="people">People</option>
            <option value="pipeline">Pipeline value</option>
          </select>
        </div>
      </template>
      <p
        v-if="insights.reportableFields.value.length === 0"
        class="py-6 text-center text-sm text-slate-500 italic"
      >
        No custom fields are marked “Report in Insights” yet — set one up in Admin › Fields.
      </p>
      <HorizontalBars
        v-else
        :items="breakdownBars"
        :label="`Breakdown by ${selectedField?.name ?? 'field'}`"
        :format="measure === 'pipeline' ? money : undefined"
        color="#6366f1"
        empty-text="Nothing to show for this filter."
      />
    </AppCard>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue';
  import HorizontalBars from '@/components/crm/insights/HorizontalBars.vue';
  import type { BarItem } from '@/components/crm/insights/types';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import type { BreakdownMeasure, CrmInsights } from '@/composables/useCrmInsights';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { customFieldListKey, NO_VALUE } from '@/utils/customFields';
  import { formatCurrency } from '@/utils/format';

  const props = defineProps<{ insights: CrmInsights }>();

  const configLists = useConfigListsStore();
  const { staffName } = useStakeholderLabels();
  const fieldId = ref('');
  const measure = ref<BreakdownMeasure>('touchpoints');

  watch(
    () => props.insights.reportableFields.value,
    (fields) => {
      if (!fields.some((f) => f.id === fieldId.value)) fieldId.value = fields[0]?.id ?? '';
    },
    { immediate: true },
  );

  const selectedField = computed(() =>
    props.insights.reportableFields.value.find((f) => f.id === fieldId.value),
  );
  const money = (value: number): string => formatCurrency(value, { compact: value >= 100000 });

  const staffBars = computed<BarItem[]>(() =>
    props.insights.byStaff.value.map((row) => ({
      id: row.staffId,
      label: staffName(row.staffId) ?? 'Unknown',
      value: row.touchpoints,
      note: row.introductions
        ? `· ${row.introductions} intro${row.introductions === 1 ? '' : 's'}`
        : undefined,
    })),
  );
  const typeBars = computed<BarItem[]>(() => {
    const types = configLists.lookup('touchpointTypes');
    return props.insights.byType.value.map((row) => ({
      id: row.valueId,
      label: row.valueId === NO_VALUE ? 'No type' : (types.get(row.valueId)?.name ?? 'Unknown'),
      value: row.total,
    }));
  });
  const breakdownBars = computed<BarItem[]>(() => {
    if (!fieldId.value) return [];
    const names = configLists.lookup(customFieldListKey(fieldId.value));
    return props.insights.fieldBreakdown(fieldId.value, measure.value).map((row) => ({
      id: row.valueId,
      label: row.valueId === NO_VALUE ? 'Not set' : (names.get(row.valueId)?.name ?? 'Unknown'),
      value: row.total,
    }));
  });
</script>
