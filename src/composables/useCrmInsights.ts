import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useCrmRollupData } from '@/composables/useCrmRollupData';
import { useUrlFilters } from '@/composables/useUrlFilters';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import type { OrganisationRelationship } from '@/types';
import { isOverdue } from '@/utils/cadence';
import { organisationCover, peopleCover } from '@/utils/cover';
import {
  CRM_PERIOD_PRESETS,
  formatDateRangeLabel,
  resolveDateRange,
  type CrmPeriod,
  type DateRangeValue,
} from '@/utils/date';
import type { FilterSchema } from '@/utils/filters';
import { parseFieldFilters } from '@/utils/customFields';
import {
  activityByField,
  activityByStaff,
  activityByType,
  computeKpis,
  levelMovement,
  mapPoints,
  medianDaysToFirstMeeting,
  peopleByField,
  pipelineByField,
  pipelineSummary,
  relationshipSpread,
  scopeInsightsData,
  topOrganisations,
  type InsightsData,
} from '@/utils/insights';
import { countsByUnit } from '@/utils/orgRollups';

type InsightsFilters = {
  period: string;
  from: string;
  to: string;
  scope: string;
  subUnits: boolean;
  relationship: string;
  ownerIds: string[];
  sectorIds: string[];
  fields: string;
};

const SCHEMA: FilterSchema<InsightsFilters> = {
  period: 'string',
  from: 'string',
  to: 'string',
  scope: 'string',
  subUnits: 'boolean',
  relationship: 'string',
  ownerIds: 'string[]',
  sectorIds: 'string[]',
  fields: 'string',
};
const DEFAULTS: Partial<InsightsFilters> = { period: 'quarter', subUnits: true };
const VALID_PRESETS = new Set<CrmPeriod>(CRM_PERIOD_PRESETS.map((item) => item.value));

export type BreakdownMeasure = 'touchpoints' | 'people' | 'pipeline';

export type OverdueAction = {
  id: string;
  text: string;
  dueDate: string;
  ownerId: string;
  touchpointId?: string;
  sourceLabel: string;
};

/**
 * Assembles every Insights widget from the CRM store, scoped by URL-synced period and filters.
 */

export const useCrmInsights = () => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const { levelHistory, engagements, actions } = storeToRefs(crmStore);
  const rollupData = useCrmRollupData();
  const { filters, setFilter, setFilters, clearAll } = useUrlFilters(SCHEMA, DEFAULTS);

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const dateRange = computed<DateRangeValue>(() => {
    const rawPeriod = filters.value.period;
    if (rawPeriod === 'custom' && filters.value.from && filters.value.to) {
      return { preset: 'custom', from: filters.value.from, to: filters.value.to };
    }
    const preset: CrmPeriod = VALID_PRESETS.has(rawPeriod as CrmPeriod)
      ? (rawPeriod as CrmPeriod)
      : 'quarter';
    return { preset };
  });

  const setDateRange = (next: DateRangeValue): void => {
    setFilters({
      period: next.preset,
      from: next.preset === 'custom' ? next.from : undefined,
      to: next.preset === 'custom' ? next.to : undefined,
    });
  };

  const now = new Date();
  const range = computed(() => resolveDateRange(dateRange.value, now));
  const periodLabel = computed(() => formatDateRangeLabel(dateRange.value, 'prose'));
  const fieldFilters = computed(() => parseFieldFilters(filters.value.fields));

  const data = computed<InsightsData>(() =>
    scopeInsightsData(
      {
        ...rollupData.value,
        engagements: engagements.value,
        actions: actions.value,
        levelHistory: levelHistory.value,
        touchpointTypes: configLists.lookup('touchpointTypes'),
        settings: DEFAULT_CRM_SETTINGS,
      },
      {
        scope: filters.value.scope,
        subUnits: filters.value.subUnits !== false,
        relationship: filters.value.relationship as OrganisationRelationship | undefined,
        ownerIds: filters.value.ownerIds,
        sectorIds: filters.value.sectorIds,
        fields: fieldFilters.value,
      },
    ),
  );

  const kpis = computed(() => computeKpis(data.value, range.value, now));
  const spread = computed(() => relationshipSpread(data.value));
  const movement = computed(() => levelMovement(data.value, range.value));
  const points = computed(() => mapPoints(data.value, now));
  const medianDays = computed(() => medianDaysToFirstMeeting(data.value));
  const byStaff = computed(() => activityByStaff(data.value, range.value));
  const byType = computed(() => activityByType(data.value, range.value));
  const pipeline = computed(() => pipelineSummary(data.value));
  const reportableFields = computed(() =>
    configLists.customFields.filter((f) => f.reportable && !f.archived),
  );

  /**
   * Totals touchpoints (in the period), people or pipeline value per value of a reportable custom field.
   */
  const fieldBreakdown = (fieldId: string, measure: BreakdownMeasure) => {
    const field = reportableFields.value.find((f) => f.id === fieldId);
    if (!field) return [];
    if (measure === 'people') return peopleByField(data.value, field);
    if (measure === 'pipeline') return pipelineByField(data.value, field);
    return activityByField(data.value, range.value, field);
  };
  const topOrgs = (metric: 'revenue' | 'pipeline' | 'people' | 'importance', depth: number) =>
    topOrganisations(data.value, { depth, metric, limit: 8, now });

  const overdue = computed<OverdueAction[]>(() =>
    data.value.actions
      .filter((a) => !a.completedAt && isOverdue(a.dueDate, now))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((a) => ({
        id: a.id,
        text: a.text,
        dueDate: a.dueDate,
        ownerId: a.ownerId,
        ...(a.touchpointId ? { touchpointId: a.touchpointId } : {}),
        sourceLabel:
          (a.touchpointId && crmStore.engagementLookup.get(a.touchpointId)?.subject) ||
          (a.clientId && rollupData.value.index.byId.get(a.clientId)?.name) ||
          '—',
      })),
  );

  const coverPeople = computed(() =>
    peopleCover(data.value.stakeholders, DEFAULT_CRM_SETTINGS, now),
  );
  const coverOrganisations = computed(() =>
    organisationCover(
      rollupData.value.index,
      countsByUnit(rollupData.value),
      {
        scope: filters.value.scope,
        subUnits: filters.value.subUnits !== false,
        relationship: filters.value.relationship as OrganisationRelationship | undefined,
        ownerIds: filters.value.ownerIds,
        sectorIds: filters.value.sectorIds,
        fields: fieldFilters.value,
      },
      DEFAULT_CRM_SETTINGS,
      now,
      { fieldDefs: configLists.customFields },
    ),
  );

  const influencedProjects = computed(() => data.value.projects.filter((p) => p.influenced));

  return {
    filters,
    setFilter,
    setFilters,
    clearAll,
    dateRange,
    setDateRange,
    periodLabel,
    kpis,
    spread,
    movement,
    points,
    medianDays,
    byStaff,
    byType,
    pipeline,
    reportableFields,
    fieldBreakdown,
    topOrgs,
    overdue,
    coverPeople,
    coverOrganisations,
    influencedProjects,
  };
};

/** Everything the Insights sub-pages read, as returned by useCrmInsights. */
export type CrmInsights = ReturnType<typeof useCrmInsights>;
