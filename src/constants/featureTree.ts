// 3-tier Page → Section/Tab → Item hierarchy for the Admin › Features view.
import { Briefcase, Calendar, LayoutDashboard, Monitor, Plane, User, Users } from 'lucide-vue-next';
import type { Component } from 'vue';
import { FEATURE_DEFINITIONS, type FeatureDefinition, type FeatureKey } from '@/constants/features';

export type FeatureSubSection = {
  id: string;
  label: string;
  description?: string;
  toggleKey: FeatureKey;
  items: readonly FeatureKey[];
};

export type FeatureSection = {
  id: string;
  label: string;
  description?: string;
  kind: 'tab' | 'section';
  toggleKey?: FeatureKey;
  items?: readonly FeatureKey[];
  subSections?: readonly FeatureSubSection[];
};

export type FeaturePageId =
  'my_data' | 'dashboard' | 'crm' | 'projects' | 'resources' | 'hardware' | 'leave';

export type FeaturePage = {
  id: FeaturePageId;
  label: string;
  description: string;
  icon: Component;
  toggleKey?: FeatureKey;
  sections: readonly FeatureSection[];
};

const DEFINITION_MAP = new Map<FeatureKey, FeatureDefinition>(
  FEATURE_DEFINITIONS.map((def) => [def.key, def as FeatureDefinition]),
);

/** Looks up the metadata for a feature key. */
export const featureDefinitionOf = (key: FeatureKey): FeatureDefinition => {
  const def = DEFINITION_MAP.get(key);
  if (!def) throw new Error(`Unknown feature key: ${key}`);
  return def;
};

/** Top-level pages in sidebar order, each containing its configurable tabs/sections and items. */
export const FEATURE_PAGES: readonly FeaturePage[] = [
  {
    id: 'my_data',
    label: 'My Data',
    description: 'Personal workspace shown to every signed-in staff member.',
    icon: User,
    sections: [
      {
        id: 'my_data_overview',
        label: 'Overview',
        description: 'Default landing tab on My Data.',
        kind: 'tab',
        items: [
          'myData.overview.weeklyWorkMetric',
          'myData.overview.hardwareMetric',
          'myData.overview.leaveBalanceMetric',
          'myData.overview.pendingLeaveMetric',
          'myData.overview.bookings',
          'myData.overview.myRelationships',
          'myData.overview.upcomingLeave',
          'myData.overview.changePassword',
        ],
      },
      {
        id: 'my_data_schedule',
        label: 'Schedule',
        description: 'This week and next week project allocations tab.',
        kind: 'tab',
        toggleKey: 'myData.tabs.schedule',
      },
      {
        id: 'my_data_relationships',
        label: 'Relationships',
        description: 'Personal CRM reminders and relationships tab.',
        kind: 'tab',
        toggleKey: 'myData.tabs.relationships',
      },
      {
        id: 'my_data_assets_leave',
        label: 'Assets & Leave',
        description: 'Assigned hardware and leave history tab.',
        kind: 'tab',
        toggleKey: 'myData.tabs.assetsLeave',
      },
    ],
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Agency overview and analytics dashboard.',
    icon: LayoutDashboard,
    toggleKey: 'pages.dashboard',
    sections: [],
  },
  {
    id: 'crm',
    label: 'CRM',
    description: 'People, organisations, touchpoints, actions and relationship insights.',
    icon: Users,
    toggleKey: 'pages.crm',
    sections: [
      {
        id: 'crm_insights',
        label: 'Insights',
        description: 'Relationship analytics split into five topic sub-tabs.',
        kind: 'tab',
        toggleKey: 'crm.tabs.insights',
        subSections: [
          {
            id: 'overview',
            label: 'Overview',
            toggleKey: 'crm.insights.overview',
            items: [
              'crm.insights.overview.peopleMetric',
              'crm.insights.overview.touchpointsMetric',
              'crm.insights.overview.introductionsMetric',
              'crm.insights.overview.goingColdMetric',
              'crm.insights.overview.myRelationships',
              'crm.insights.overview.mostEngaged',
              'crm.insights.overview.topConverters',
            ],
          },
          {
            id: 'relationships',
            label: 'Relationships',
            toggleKey: 'crm.insights.relationships',
            items: [
              'crm.insights.relationships.levels',
              'crm.insights.relationships.influenceMap',
              'crm.insights.relationships.cover',
            ],
          },
          {
            id: 'activity',
            label: 'Activity',
            toggleKey: 'crm.insights.activity',
            items: [
              'crm.insights.activity.byTeamMember',
              'crm.insights.activity.byType',
              'crm.insights.activity.breakdown',
              'crm.insights.activity.pipelineMeasure',
            ],
          },
          {
            id: 'actions',
            label: 'Actions',
            toggleKey: 'crm.insights.actions',
            items: [
              'crm.insights.actions.openMetric',
              'crm.insights.actions.overdueMetric',
              'crm.insights.actions.dueSoonMetric',
              'crm.insights.actions.doneOnTimeMetric',
              'crm.insights.actions.byOwner',
              'crm.insights.actions.overdueTable',
            ],
          },
          {
            id: 'pipeline',
            label: 'Pipeline',
            description: 'Open pipeline, won revenue, win rate and top organisations/people.',
            toggleKey: 'crm.insights.pipeline',
            items: [
              'crm.insights.pipeline.openMetric',
              'crm.insights.pipeline.pipelineValueMetric',
              'crm.insights.pipeline.wonMetric',
              'crm.insights.pipeline.winRateMetric',
              'crm.insights.pipeline.newOpportunitiesMetric',
              'crm.insights.pipeline.singleThreadedMetric',
              'crm.insights.pipeline.topOrganisations',
              'crm.insights.pipeline.topPeople',
            ],
          },
        ],
      },
      {
        id: 'crm_people',
        label: 'People',
        description: 'People directory and person detail page metrics and cards.',
        kind: 'tab',
        toggleKey: 'crm.tabs.people',
        items: [
          'crm.people.revenueMetric',
          'crm.people.openPipelineMetric',
          'crm.people.touchpointsMetric',
          'crm.people.nextCheckInMetric',
          'crm.people.nextStepMetric',
          'crm.people.knownSinceMetric',
          'crm.people.openActionsCard',
          'crm.people.projectsCard',
          'crm.people.touchpointHistoryCard',
          'crm.people.playbook',
          'crm.people.detailsCard',
          'crm.people.levelsCard',
          'crm.people.connectionsCard',
          'crm.people.linksCard',
        ],
      },
      {
        id: 'crm_organisations',
        label: 'Organisations',
        description: 'Organisation list/tree indicators and detail page metrics and cards.',
        kind: 'tab',
        toggleKey: 'crm.tabs.organisations',
        items: [
          'crm.organisations.openPipelineCount',
          'crm.organisations.revenueMetric',
          'crm.organisations.openPipelineMetric',
          'crm.organisations.peopleMetric',
          'crm.organisations.coverageMetric',
          'crm.organisations.touchpointsMetric',
          'crm.organisations.overdueActionsMetric',
          'crm.organisations.openActionsCard',
          'crm.organisations.projectsCard',
          'crm.organisations.touchpointHistoryCard',
          'crm.organisations.peopleCard',
          'crm.organisations.accountMapCard',
          'crm.organisations.detailsCard',
          'crm.organisations.levelsCard',
          'crm.organisations.subUnitsCard',
          'crm.organisations.linksCard',
        ],
      },
      {
        id: 'crm_touchpoints',
        label: 'Touchpoints',
        description: 'Touchpoints list tab and fields shown when logging or viewing touchpoints.',
        kind: 'tab',
        toggleKey: 'crm.tabs.touchpoints',
        items: [
          'crm.touchpoints.projectsDiscussed',
          'crm.touchpoints.projectsShown',
          'crm.touchpoints.links',
        ],
      },
      {
        id: 'crm_actions',
        label: 'Actions',
        description: 'Follow-up actions list tab.',
        kind: 'tab',
        toggleKey: 'crm.tabs.actions',
      },
      {
        id: 'crm_search',
        label: 'Global Search',
        description: 'Record types included in the CRM quick-search bar.',
        kind: 'section',
        items: ['crm.search.projects'],
      },
    ],
  },
  {
    id: 'projects',
    label: 'Projects & Quotes',
    description: 'Projects, pipeline tracking, budgets and quotes.',
    icon: Briefcase,
    toggleKey: 'pages.projects',
    sections: [],
  },
  {
    id: 'resources',
    label: 'Resourcing',
    description: 'Staff allocations and capacity planning.',
    icon: Calendar,
    toggleKey: 'pages.resources',
    sections: [],
  },
  {
    id: 'hardware',
    label: 'Hardware',
    description: 'Device inventory and staff assignments.',
    icon: Monitor,
    toggleKey: 'pages.hardware',
    sections: [],
  },
  {
    id: 'leave',
    label: 'Leave',
    description: 'Holiday balances, requests and approvals.',
    icon: Plane,
    toggleKey: 'pages.leave',
    sections: [],
  },
];

/** Collects every configurable leaf & tab toggle key owned by a section (excluding the page toggle). */
export const sectionFeatureKeys = (section: FeatureSection): FeatureKey[] => [
  ...(section.toggleKey ? [section.toggleKey] : []),
  ...(section.items ?? []),
  ...(section.subSections?.flatMap((sub) => [sub.toggleKey, ...sub.items]) ?? []),
];

/** Collects every feature key beneath a page (excluding the page's own master toggle). */
export const pageChildKeys = (page: FeaturePage): FeatureKey[] =>
  page.sections.flatMap(sectionFeatureKeys);
