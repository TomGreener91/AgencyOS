import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useCrmRollupData } from '@/composables/useCrmRollupData';
import { useInsightsActivity } from '@/composables/useInsightsActivity';
import { useUrlFilters } from '@/composables/useUrlFilters';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useStaffStore } from '@/stores/staff.store';
import { INSIGHTS_OVERDUE_CAP } from '@/services/crmActivity.service';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import type { OrganisationRelationship } from '@/types';
import { organisationCover, peopleCover } from '@/utils/cover';
import {
  CRM_PERIOD_PRESETS,
  formatDateKey,
  formatDateRangeLabel,
  resolveDateRange,
  type CrmPeriod,
  type DateRangeValue,
} from '@/utils/date';
import type { FilterSchema } from '@/utils/filters';
import { customFieldListKey, parseFieldFilters } from '@/utils/customFields';
import { isAnswerKeyField } from '@/utils/crmDerived';
import {
  computeKpis,
  fieldActivityFrom,
  insightsActivityInput,
  mapPoints,
  medianDaysToFirstMeeting,
  peopleByField,
  pipelineByField,
  pipelineOutcomes,
  pipelineSummary,
  relationshipSpread,
  scopeActions,
  scopeInsightsData,
  staffActivityFrom,
  stepCompletionFrom,
  topConverters,
  topOrganisations,
  topPeople,
  typeActivityFrom,
  type InsightsData,
  type InsightsScope,
} from '@/utils/insights';
import type { InsightsActivityInput } from '@/utils/insightsActivity';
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
 * Assembles every Insights widget, scoped by URL-synced period and filters: reference widgets from
 * the CRM store, activity figures from the API and overdue actions by query.
 */
export const useCrmInsights = () => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const staffStore = useStaffStore();
  const { isLoaded } = storeToRefs(crmStore);
  const { staffList } = storeToRefs(staffStore);
  const rollupData = useCrmRollupData();
  const { filters, setFilter, setFilters, clearAll } = useUrlFilters(SCHEMA, DEFAULTS);

  onMounted(() => {
    void crmStore.ensureLoaded();
    void staffStore.loadStaffDirectory(false);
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

  const scopeFilters = computed<InsightsScope>(() => ({
    scope: filters.value.scope,
    subUnits: filters.value.subUnits !== false,
    relationship: filters.value.relationship as OrganisationRelationship | undefined,
    ownerIds: filters.value.ownerIds,
    sectorIds: filters.value.sectorIds,
    fields: fieldFilters.value,
  }));

  const referenceData = computed<InsightsData>(() => ({
    ...rollupData.value,
    touchpointTypes: configLists.lookup('touchpointTypes'),
    settings: DEFAULT_CRM_SETTINGS,
  }));
  const data = computed<InsightsData>(() =>
    scopeInsightsData(referenceData.value, scopeFilters.value),
  );

  const reportableFields = computed(() =>
    configLists.customFields.filter((f) => f.reportable && !f.archived),
  );

  const today = formatDateKey(now);
  const activityInput = computed<InsightsActivityInput | undefined>(() => {
    if (!isLoaded.value) return undefined;
    return insightsActivityInput(referenceData.value, scopeFilters.value, range.value, {
      today,
      staffIds: staffList.value.map((s) => s.id),
      fields: reportableFields.value.filter(isAnswerKeyField).map((f) => ({
        id: f.id,
        values: [...configLists.lookup(customFieldListKey(f.id)).keys()],
      })),
    });
  });
  const overdueRequest = computed(() =>
    isLoaded.value
      ? {
          today,
          ...(filters.value.scope
            ? {
                scope: {
                  unitId: filters.value.scope,
                  includeSubUnits: filters.value.subUnits !== false,
                },
              }
            : {}),
        }
      : undefined,
  );
  const { activity, overdue: overdueRead } = useInsightsActivity(activityInput, overdueRequest);

  const kpis = computed(() => ({
    ...computeKpis(data.value, now),
    touchpoints: activity.value?.touchpoints ?? 0,
    introductions: activity.value?.introductions ?? 0,
  }));

  /** Open actions now (per owner, overdue, due within 7 days) and the period's on-time rate. */
  const actions = computed(() => {
    const open = activity.value?.openActions;
    const owners = Object.entries(open?.byOwner ?? {})
      .map(([ownerId, counts]) => ({ ownerId, ...counts }))
      .sort((a, b) => b.open - a.open || a.ownerId.localeCompare(b.ownerId));
    return {
      open: owners.reduce((sum, o) => sum + o.open, 0),
      overdue: owners.reduce((sum, o) => sum + o.overdue, 0),
      dueSoon: open?.dueSoon ?? 0,
      byOwner: owners,
      onTimeRate: activity.value ? stepCompletionFrom(activity.value) : null,
      dueInPeriod: activity.value?.steps.due ?? 0,
    };
  });
  const engaged = computed(() => activity.value?.engaged ?? { people: [], organisations: [] });
  const spread = computed(() => relationshipSpread(data.value));
  const points = computed(() => mapPoints(data.value, now));
  const medianDays = computed(() => medianDaysToFirstMeeting(data.value, range.value));
  const byStaff = computed(() => (activity.value ? staffActivityFrom(activity.value) : []));
  const byType = computed(() => (activity.value ? typeActivityFrom(activity.value) : []));
  const pipeline = computed(() => pipelineSummary(data.value));
  const outcomes = computed(() => pipelineOutcomes(data.value, range.value));

  /**
   * Totals touchpoints (in the period), people or pipeline value per value of a reportable custom field.
   */
  const fieldBreakdown = (fieldId: string, measure: BreakdownMeasure) => {
    const field = reportableFields.value.find((f) => f.id === fieldId);
    if (!field) return [];
    if (measure === 'people') return peopleByField(data.value, field);
    if (measure === 'pipeline') return pipelineByField(data.value, field);
    return activity.value ? fieldActivityFrom(activity.value, field.id) : [];
  };
  const topOrgs = (metric: 'revenue' | 'pipeline' | 'people' | 'importance', depth: number) =>
    topOrganisations(data.value, range.value, { depth, metric, limit: 8, now });
  const topPeopleBy = (metric: 'revenue' | 'pipeline') =>
    topPeople(data.value, range.value, { metric, limit: 8 });
  const convertersBy = (measure: 'value' | 'count') =>
    topConverters(data.value, range.value, { measure, limit: 8 });

  // The query already narrows to the unit; people filters narrow the rows here, as Insights always has.
  const overdueActions = computed(() =>
    overdueRead.value
      ? scopeActions(referenceData.value, scopeFilters.value, overdueRead.value.items)
      : [],
  );
  const peopleFiltered = computed(() =>
    Boolean(
      filters.value.relationship ||
      filters.value.ownerIds?.length ||
      filters.value.sectorIds?.length ||
      Object.values(fieldFilters.value).some((values) => values.length),
    ),
  );
  // The server's total counts everyone's actions, so under people filters the kept rows are the total.
  const overdueTotal = computed(() => {
    if (!overdueRead.value) return 0;
    return peopleFiltered.value ? overdueActions.value.length : overdueRead.value.total;
  });
  const overdue = computed<OverdueAction[]>(() =>
    overdueActions.value.slice(0, INSIGHTS_OVERDUE_CAP).map((a) => ({
      id: a.id,
      text: a.text,
      dueDate: a.dueDate,
      ownerId: a.ownerId,
      ...(a.touchpointId ? { touchpointId: a.touchpointId } : {}),
      sourceLabel:
        a.touchpointSubject ||
        (a.organisationId && rollupData.value.index.byId.get(a.organisationId)?.name) ||
        '—',
    })),
  );

  const coverPeople = computed(() => peopleCover(data.value.people, DEFAULT_CRM_SETTINGS, now));
  const unownedPeople = computed(() =>
    peopleCover(data.value.people, DEFAULT_CRM_SETTINGS, now, { unowned: true }),
  );
  const organisationsFor = (unowned: boolean) =>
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
      { fieldDefs: configLists.customFields, unowned },
    );
  const coverOrganisations = computed(() => organisationsFor(false));
  const unownedOrganisations = computed(() => organisationsFor(true));

  return {
    filters,
    setFilter,
    setFilters,
    clearAll,
    dateRange,
    setDateRange,
    periodLabel,
    kpis,
    actions,
    engaged,
    outcomes,
    spread,
    points,
    medianDays,
    byStaff,
    byType,
    pipeline,
    reportableFields,
    fieldBreakdown,
    topOrgs,
    topPeopleBy,
    convertersBy,
    overdue,
    overdueTotal,
    coverPeople,
    coverOrganisations,
    unownedPeople,
    unownedOrganisations,
  };
};

/** Everything the Insights sub-pages read, as returned by useCrmInsights. */
export type CrmInsights = ReturnType<typeof useCrmInsights>;
