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
import { periodRange, type CrmPeriod } from '@/utils/date';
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
import { isInfluenced } from '@/utils/pipeline';
import { countsByUnit } from '@/utils/orgRollups';

type InsightsFilters = {
  period: string;
  scope: string;
  subUnits: boolean;
  relationship: string;
  ownerIds: string[];
  sectorIds: string[];
  fields: string;
};

const SCHEMA: FilterSchema<InsightsFilters> = {
  period: 'string',
  scope: 'string',
  subUnits: 'boolean',
  relationship: 'string',
  ownerIds: 'string[]',
  sectorIds: 'string[]',
  fields: 'string',
};
const DEFAULTS: Partial<InsightsFilters> = { period: 'quarter', subUnits: true };
const PERIODS: CrmPeriod[] = ['week', 'month', 'quarter', 'year'];
const PERIOD_LABELS: Record<CrmPeriod, string> = {
  week: 'this week',
  month: 'this month',
  quarter: 'this quarter',
  year: 'this year',
};

export type BreakdownMeasure = 'touchpoints' | 'people' | 'pipeline';

export type OverdueAction = {
  id: string;
  text: string;
  dueDate: string;
  ownerId: string;
  source: 'touchpoint' | 'project';
  sourceId: string;
  sourceLabel: string;
};

/**
 * Assembles every Insights widget from the CRM store, scoped by URL-synced period and filters.
 */

export const useCrmInsights = () => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const { levelHistory } = storeToRefs(crmStore);
  const rollupData = useCrmRollupData();
  const { filters, setFilter, setFilters, clearAll } = useUrlFilters(SCHEMA, DEFAULTS);

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const period = computed<CrmPeriod>(() =>
    PERIODS.includes(filters.value.period as CrmPeriod)
      ? (filters.value.period as CrmPeriod)
      : 'quarter',
  );
  const now = new Date();
  const range = computed(() => periodRange(period.value, now));
  const periodLabel = computed(() => PERIOD_LABELS[period.value]);
  const fieldFilters = computed(() => parseFieldFilters(filters.value.fields));

  const data = computed<InsightsData>(() =>
    scopeInsightsData(
      {
        ...rollupData.value,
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
    [
      ...data.value.engagements
        .filter((e) => e.nextStep && !e.nextStep.completedAt && isOverdue(e.nextStep.dueDate, now))
        .map((e) => ({
          id: `t-${e.id}`,
          text: e.nextStep?.text ?? '',
          dueDate: e.nextStep?.dueDate ?? '',
          ownerId: e.nextStep?.ownerId ?? '',
          source: 'touchpoint' as const,
          sourceId: e.id,
          sourceLabel: e.subject,
        })),
      ...data.value.projects
        .filter((o) => o.nextStep && !o.nextStep.completedAt && isOverdue(o.nextStep.dueDate, now))
        .map((o) => ({
          id: `o-${o.id}`,
          text: o.nextStep?.text ?? '',
          dueDate: o.nextStep?.dueDate ?? '',
          ownerId: o.nextStep?.ownerId ?? '',
          source: 'project' as const,
          sourceId: o.id,
          sourceLabel: o.name,
        })),
    ].sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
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

  const influencedProjects = computed(() =>
    data.value.projects.filter((p) => isInfluenced(p, data.value.engagements)),
  );

  return {
    filters,
    setFilter,
    setFilters,
    clearAll,
    period,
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
