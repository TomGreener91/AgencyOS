<template>
  <div class="space-y-6">
    <div v-if="showTopRow" class="grid grid-cols-1 gap-6" :class="topRowClass">
      <AppCard
        v-if="features.isEnabled('crm.insights.activity.byTeamMember')"
        title="By Team Member"
        :description="`Touchpoints ${insights.periodLabel.value}.`"
      >
        <HorizontalBars :items="staffBars" label="Touchpoints by team member" />
      </AppCard>
      <AppCard
        v-if="features.isEnabled('crm.insights.activity.byType')"
        title="By Type"
        :description="`Touchpoints ${insights.periodLabel.value}.`"
      >
        <HorizontalBars :items="typeBars" label="Touchpoints by type" color="#06b6d4" />
        <p class="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-600">
          Median days from first touch to first meeting, for first meetings
          {{ insights.periodLabel.value }}:
          <strong class="text-slate-900">{{ insights.medianDays.value ?? '—' }}</strong>
        </p>
      </AppCard>
    </div>

    <AppCard
      v-if="features.isEnabled('crm.insights.activity.breakdown')"
      title="Breakdown"
      description="Split by any custom field marked “Report in Insights”."
    >
      <template #action>
        <div v-if="insights.reportableFields.value.length" class="flex flex-wrap gap-2">
          <AppSelect
            v-model="fieldId"
            aria-label="Break down by field"
            select-class="min-h-[34px] text-xs"
            :options="fieldSelectOptions"
          />
          <AppSelect
            :model-value="measure"
            aria-label="Measure"
            select-class="min-h-[34px] text-xs"
            :options="measureSelectOptions"
            @update:model-value="(v) => (measure = v as BreakdownMeasure)"
          />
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
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import type { BreakdownMeasure, CrmInsights } from '@/composables/useCrmInsights';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useFeaturesStore } from '@/stores/features.store';
  import { customFieldListKey, NO_VALUE } from '@/utils/customFields';
  import { formatCurrency } from '@/utils/format';

  const props = defineProps<{ insights: CrmInsights }>();

  const configLists = useConfigListsStore();
  const features = useFeaturesStore();
  const { staffName } = usePersonLabels();
  const fieldId = ref('');
  const measure = ref<BreakdownMeasure>('touchpoints');
  const showTopRow = computed(
    () =>
      features.isEnabled('crm.insights.activity.byTeamMember') ||
      features.isEnabled('crm.insights.activity.byType'),
  );
  const topRowClass = computed(() =>
    features.isEnabled('crm.insights.activity.byTeamMember') &&
    features.isEnabled('crm.insights.activity.byType')
      ? 'xl:grid-cols-2'
      : 'xl:grid-cols-1',
  );
  const fieldSelectOptions = computed<AppSelectOption[]>(() =>
    props.insights.reportableFields.value.map((f) => ({
      value: f.id,
      label: `By ${f.name.toLowerCase()}`,
    })),
  );
  const measureSelectOptions = computed<AppSelectOption[]>(() => [
    { value: 'touchpoints', label: `Touchpoints ${props.insights.periodLabel.value}` },
    { value: 'people', label: 'People' },
    ...(features.isEnabled('crm.insights.activity.pipelineMeasure')
      ? [{ value: 'pipeline', label: 'Pipeline value' }]
      : []),
  ]);

  watch(
    () => features.isEnabled('crm.insights.activity.pipelineMeasure'),
    (enabled) => {
      if (!enabled && measure.value === 'pipeline') {
        measure.value = 'touchpoints';
      }
    },
  );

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
