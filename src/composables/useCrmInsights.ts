import { storeToRefs } from 'pinia';
import { computed, onMounted } from 'vue';
import { useCrmRollupData } from '@/composables/useCrmRollupData';
import { useUrlFilters } from '@/composables/useUrlFilters';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import { useSettingsStore } from '@/stores/settings.store';
import type { OrganisationRelationship } from '@/types';
import { isOverdue } from '@/utils/cadence';
import { organisationCover, peopleCover } from '@/utils/cover';
import { periodRange, type CrmPeriod } from '@/utils/date';
import type { FilterSchema } from '@/utils/filters';
import {
  activityByMarket,
  activityByStaff,
  computeFunnel,
  computeKpis,
  mapPoints,
  medianDaysToFirstMeeting,
  scopeInsightsData,
  topOrganisations,
  type InsightsData,
} from '@/utils/insights';
import { isInfluenced } from '@/utils/opportunities';
import { countsByUnit } from '@/utils/orgRollups';

type InsightsFilters = {
  period: string;
  scope: string;
  subUnits: boolean;
  relationship: string;
  ownerIds: string[];
  marketIds: string[];
  sectorIds: string[];
  archetypeIds: string[];
};

const SCHEMA: FilterSchema<InsightsFilters> = {
  period: 'string',
  scope: 'string',
  subUnits: 'boolean',
  relationship: 'string',
  ownerIds: 'string[]',
  marketIds: 'string[]',
  sectorIds: 'string[]',
  archetypeIds: 'string[]',
};
const DEFAULTS: Partial<InsightsFilters> = { period: 'quarter', subUnits: true };
const PERIODS: CrmPeriod[] = ['week', 'month', 'quarter', 'year'];

export type OverdueAction = {
  id: string;
  text: string;
  dueDate: string;
  ownerId: string;
  source: 'touchpoint' | 'opportunity';
  sourceId: string;
  sourceLabel: string;
};

/**
 * Assembles every Insights widget from the CRM store, scoped by URL-synced period and filters.
 */
export const useCrmInsights = () => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const { stageHistory } = storeToRefs(crmStore);
  const { crm, scoringModel } = storeToRefs(useSettingsStore());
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

  const data = computed<InsightsData>(() =>
    scopeInsightsData(
      {
        ...rollupData.value,
        stageHistory: stageHistory.value,
        journeyStages: configLists.items('journeyStages'),
        touchpointTypes: configLists.lookup('touchpointTypes'),
        settings: crm.value,
        scoringModel: scoringModel.value,
      },
      {
        scope: filters.value.scope,
        subUnits: filters.value.subUnits !== false,
        relationship: filters.value.relationship as OrganisationRelationship | undefined,
        ownerIds: filters.value.ownerIds,
        marketIds: filters.value.marketIds,
        sectorIds: filters.value.sectorIds,
        archetypeIds: filters.value.archetypeIds,
      },
    ),
  );

  const kpis = computed(() => computeKpis(data.value, range.value, now));
  const funnel = computed(() => computeFunnel(data.value, range.value));
  const points = computed(() => mapPoints(data.value, now));
  const medianDays = computed(() => medianDaysToFirstMeeting(data.value));
  const byStaff = computed(() => activityByStaff(data.value, range.value));
  const byMarket = computed(() => activityByMarket(data.value, range.value));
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
      ...data.value.opportunities
        .filter(
          (o) =>
            !o.archived &&
            o.nextStep &&
            !o.nextStep.completedAt &&
            isOverdue(o.nextStep.dueDate, now),
        )
        .map((o) => ({
          id: `o-${o.id}`,
          text: o.nextStep?.text ?? '',
          dueDate: o.nextStep?.dueDate ?? '',
          ownerId: o.nextStep?.ownerId ?? '',
          source: 'opportunity' as const,
          sourceId: o.id,
          sourceLabel: o.name,
        })),
    ].sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
  );

  const coverPeople = computed(() => peopleCover(data.value.stakeholders, crm.value, now));
  const coverOrganisations = computed(() =>
    organisationCover(
      rollupData.value.index,
      countsByUnit(rollupData.value),
      {
        scope: filters.value.scope,
        subUnits: filters.value.subUnits !== false,
        relationship: filters.value.relationship as OrganisationRelationship | undefined,
        ownerIds: filters.value.ownerIds,
        marketIds: filters.value.marketIds,
        sectorIds: filters.value.sectorIds,
      },
      crm.value,
      now,
    ),
  );

  const influencedOpportunities = computed(() =>
    data.value.opportunities.filter((o) => !o.archived && isInfluenced(o, data.value.engagements)),
  );

  return {
    filters,
    setFilter,
    setFilters,
    clearAll,
    period,
    kpis,
    funnel,
    points,
    medianDays,
    byStaff,
    byMarket,
    topOrgs,
    overdue,
    coverPeople,
    coverOrganisations,
    influencedOpportunities,
  };
};
