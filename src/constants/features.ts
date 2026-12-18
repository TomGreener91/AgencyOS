export type FeatureGroupId =
  | 'pages'
  | 'my_data'
  | 'crm_tabs'
  | 'crm_insights'
  | 'crm_organisations'
  | 'crm_people'
  | 'crm_touchpoints';

export type FeatureKind = 'page' | 'tab' | 'metric' | 'element';

export type FeatureGroup = {
  id: FeatureGroupId;
  label: string;
  description: string;
};

export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  {
    id: 'pages',
    label: 'Pages',
    description: 'Top-level pages in the main sidebar. My Data and Admin are always available.',
  },
  {
    id: 'my_data',
    label: 'My Data',
    description: 'Tabs, metrics and cards shown on every staff member’s My Data page.',
  },
  {
    id: 'crm_tabs',
    label: 'CRM · Tabs',
    description: 'Top-level sections shown in the CRM navigation bar.',
  },
  {
    id: 'crm_insights',
    label: 'CRM · Insights',
    description: 'Sub-tabs, metrics and cards inside CRM Insights.',
  },
  {
    id: 'crm_organisations',
    label: 'CRM · Organisations',
    description:
      'Indicators on organisation cards/trees and metrics/cards on an organisation page.',
  },
  {
    id: 'crm_people',
    label: 'CRM · People',
    description: 'Metrics, actions and cards on a person’s detail page.',
  },
  {
    id: 'crm_touchpoints',
    label: 'CRM · Touchpoints & Search',
    description: 'Fields on touchpoint logging/filters and results in CRM global search.',
  },
] as const;

export const FEATURE_DEFINITIONS = [
  // Top-level pages
  {
    key: 'pages.dashboard',
    label: 'Dashboard',
    description: 'Agency overview and analytics dashboard.',
    group: 'pages',
    kind: 'page',
  },
  {
    key: 'pages.crm',
    label: 'CRM',
    description: 'People, organisations, touchpoints, actions and insights.',
    group: 'pages',
    kind: 'page',
  },
  {
    key: 'pages.projects',
    label: 'Projects & Quotes',
    description: 'Projects, pipeline tracking, budgets and quotes.',
    group: 'pages',
    kind: 'page',
    commercial: true,
  },
  {
    key: 'pages.resources',
    label: 'Resourcing',
    description: 'Staff allocations and capacity planning.',
    group: 'pages',
    kind: 'page',
  },
  {
    key: 'pages.hardware',
    label: 'Hardware',
    description: 'Device inventory and staff assignments.',
    group: 'pages',
    kind: 'page',
  },
  {
    key: 'pages.leave',
    label: 'Leave',
    description: 'Holiday balances, requests and approvals.',
    group: 'pages',
    kind: 'page',
  },

  // My Data
  {
    key: 'myData.tabs.schedule',
    label: 'Schedule tab',
    description: 'This week and next week project allocations tab.',
    group: 'my_data',
    kind: 'tab',
  },
  {
    key: 'myData.tabs.relationships',
    label: 'Relationships tab',
    description: 'Personal CRM reminders and relationships tab.',
    group: 'my_data',
    kind: 'tab',
    parent: 'pages.crm',
  },
  {
    key: 'myData.tabs.assetsLeave',
    label: 'Assets & Leave tab',
    description: 'Assigned hardware and leave history tab.',
    group: 'my_data',
    kind: 'tab',
  },
  {
    key: 'myData.overview.weeklyWorkMetric',
    label: 'Weekly Productive Work metric',
    group: 'my_data',
    kind: 'metric',
  },
  {
    key: 'myData.overview.hardwareMetric',
    label: 'Allocated Assets metric',
    group: 'my_data',
    kind: 'metric',
  },
  {
    key: 'myData.overview.leaveBalanceMetric',
    label: 'Remaining Annual Leave metric',
    group: 'my_data',
    kind: 'metric',
  },
  {
    key: 'myData.overview.pendingLeaveMetric',
    label: 'Pending Leave Requests metric',
    group: 'my_data',
    kind: 'metric',
  },
  {
    key: 'myData.overview.bookings',
    label: 'This Week & Next Week bookings',
    group: 'my_data',
    kind: 'element',
  },
  {
    key: 'myData.overview.myRelationships',
    label: 'My Relationships panel',
    group: 'my_data',
    kind: 'element',
    parent: 'pages.crm',
  },
  {
    key: 'myData.overview.upcomingLeave',
    label: 'Upcoming Leave & Book Leave button',
    group: 'my_data',
    kind: 'element',
  },

  // CRM Tabs
  {
    key: 'crm.tabs.insights',
    label: 'Insights tab',
    group: 'crm_tabs',
    kind: 'tab',
    parent: 'pages.crm',
  },
  {
    key: 'crm.tabs.people',
    label: 'People tab',
    group: 'crm_tabs',
    kind: 'tab',
    parent: 'pages.crm',
  },
  {
    key: 'crm.tabs.organisations',
    label: 'Organisations tab',
    group: 'crm_tabs',
    kind: 'tab',
    parent: 'pages.crm',
  },
  {
    key: 'crm.tabs.touchpoints',
    label: 'Touchpoints tab',
    group: 'crm_tabs',
    kind: 'tab',
    parent: 'pages.crm',
  },
  {
    key: 'crm.tabs.actions',
    label: 'Actions tab',
    group: 'crm_tabs',
    kind: 'tab',
    parent: 'pages.crm',
  },

  // CRM Insights — Overview
  {
    key: 'crm.insights.overview',
    label: 'Overview sub-tab',
    group: 'crm_insights',
    kind: 'tab',
    parent: 'crm.tabs.insights',
  },
  {
    key: 'crm.insights.overview.peopleMetric',
    label: 'Overview · People metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.overview',
  },
  {
    key: 'crm.insights.overview.touchpointsMetric',
    label: 'Overview · Touchpoints metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.overview',
  },
  {
    key: 'crm.insights.overview.introductionsMetric',
    label: 'Overview · Introductions metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.overview',
  },
  {
    key: 'crm.insights.overview.goingColdMetric',
    label: 'Overview · Going Cold metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.overview',
  },
  {
    key: 'crm.insights.overview.myRelationships',
    label: 'Overview · My Relationships card',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.overview',
  },
  {
    key: 'crm.insights.overview.mostEngaged',
    label: 'Overview · Most Engaged card',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.overview',
  },
  {
    key: 'crm.insights.overview.topConverters',
    label: 'Overview · Top Converters card',
    description: 'Ranks people by won project revenue or count.',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.overview',
    commercial: true,
  },

  // CRM Insights — Relationships
  {
    key: 'crm.insights.relationships',
    label: 'Relationships sub-tab',
    group: 'crm_insights',
    kind: 'tab',
    parent: 'crm.tabs.insights',
  },
  {
    key: 'crm.insights.relationships.levels',
    label: 'Relationships · Relationship Levels chart',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.relationships',
  },
  {
    key: 'crm.insights.relationships.influenceMap',
    label: 'Relationships · Influence Map',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.relationships',
  },
  {
    key: 'crm.insights.relationships.cover',
    label: 'Relationships · Relationship Cover card',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.relationships',
  },

  // CRM Insights — Activity
  {
    key: 'crm.insights.activity',
    label: 'Activity sub-tab',
    group: 'crm_insights',
    kind: 'tab',
    parent: 'crm.tabs.insights',
  },
  {
    key: 'crm.insights.activity.byTeamMember',
    label: 'Activity · By Team Member card',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.activity',
  },
  {
    key: 'crm.insights.activity.byType',
    label: 'Activity · By Type & Time to First Meeting card',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.activity',
  },
  {
    key: 'crm.insights.activity.breakdown',
    label: 'Activity · Custom Field Breakdown card',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.activity',
  },
  {
    key: 'crm.insights.activity.pipelineMeasure',
    label: 'Activity · Pipeline Value breakdown measure',
    description: 'Allows measuring custom field breakdowns by open pipeline value.',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.activity.breakdown',
    commercial: true,
  },

  // CRM Insights — Actions
  {
    key: 'crm.insights.actions',
    label: 'Actions sub-tab',
    group: 'crm_insights',
    kind: 'tab',
    parent: 'crm.tabs.insights',
  },
  {
    key: 'crm.insights.actions.openMetric',
    label: 'Actions · Open Actions metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.actions',
  },
  {
    key: 'crm.insights.actions.overdueMetric',
    label: 'Actions · Overdue metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.actions',
  },
  {
    key: 'crm.insights.actions.dueSoonMetric',
    label: 'Actions · Due in 7 Days metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.actions',
  },
  {
    key: 'crm.insights.actions.doneOnTimeMetric',
    label: 'Actions · Done On Time metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.actions',
  },
  {
    key: 'crm.insights.actions.byOwner',
    label: 'Actions · Open by Owner card',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.actions',
  },
  {
    key: 'crm.insights.actions.overdueTable',
    label: 'Actions · Overdue Actions table',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.actions',
  },

  // CRM Insights — Pipeline
  {
    key: 'crm.insights.pipeline',
    label: 'Pipeline sub-tab',
    description: 'Open pipeline, won revenue, win rate and top organisations/people.',
    group: 'crm_insights',
    kind: 'tab',
    parent: 'crm.tabs.insights',
    commercial: true,
  },
  {
    key: 'crm.insights.pipeline.openMetric',
    label: 'Pipeline · Open Projects metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.pipeline',
    commercial: true,
  },
  {
    key: 'crm.insights.pipeline.pipelineValueMetric',
    label: 'Pipeline · Pipeline Value metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.pipeline',
    commercial: true,
  },
  {
    key: 'crm.insights.pipeline.wonMetric',
    label: 'Pipeline · Won metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.pipeline',
    commercial: true,
  },
  {
    key: 'crm.insights.pipeline.winRateMetric',
    label: 'Pipeline · Win Rate metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.pipeline',
    commercial: true,
  },
  {
    key: 'crm.insights.pipeline.newOpportunitiesMetric',
    label: 'Pipeline · New Opportunities metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.pipeline',
    commercial: true,
  },
  {
    key: 'crm.insights.pipeline.singleThreadedMetric',
    label: 'Pipeline · Single-threaded metric',
    group: 'crm_insights',
    kind: 'metric',
    parent: 'crm.insights.pipeline',
    commercial: true,
  },
  {
    key: 'crm.insights.pipeline.topOrganisations',
    label: 'Pipeline · Top Organisations card',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.pipeline',
    commercial: true,
  },
  {
    key: 'crm.insights.pipeline.topPeople',
    label: 'Pipeline · Top People card',
    group: 'crm_insights',
    kind: 'element',
    parent: 'crm.insights.pipeline',
    commercial: true,
  },

  // CRM Organisations
  {
    key: 'crm.organisations.openPipelineCount',
    label: 'Open pipeline count on cards & tree',
    description: 'Shows pursued project counts on organisation cards and structure tree.',
    group: 'crm_organisations',
    kind: 'metric',
    parent: 'crm.tabs.organisations',
    commercial: true,
  },
  {
    key: 'crm.organisations.revenueMetric',
    label: 'Revenue metric card',
    group: 'crm_organisations',
    kind: 'metric',
    parent: 'crm.tabs.organisations',
    commercial: true,
  },
  {
    key: 'crm.organisations.openPipelineMetric',
    label: 'Open Pipeline metric card',
    group: 'crm_organisations',
    kind: 'metric',
    parent: 'crm.tabs.organisations',
    commercial: true,
  },
  {
    key: 'crm.organisations.peopleMetric',
    label: 'People metric card',
    group: 'crm_organisations',
    kind: 'metric',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.coverageMetric',
    label: 'Coverage metric card',
    group: 'crm_organisations',
    kind: 'metric',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.touchpointsMetric',
    label: 'Touchpoints metric card',
    group: 'crm_organisations',
    kind: 'metric',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.overdueActionsMetric',
    label: 'Overdue Next Steps metric card',
    group: 'crm_organisations',
    kind: 'metric',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.openActionsCard',
    label: 'Open Actions card',
    group: 'crm_organisations',
    kind: 'element',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.projectsCard',
    label: 'Projects card & Create Project button',
    group: 'crm_organisations',
    kind: 'element',
    parent: 'crm.tabs.organisations',
    commercial: true,
  },
  {
    key: 'crm.organisations.touchpointHistoryCard',
    label: 'Touchpoint History card',
    group: 'crm_organisations',
    kind: 'element',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.peopleCard',
    label: 'People card',
    group: 'crm_organisations',
    kind: 'element',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.accountMapCard',
    label: 'Account Map card',
    group: 'crm_organisations',
    kind: 'element',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.detailsCard',
    label: 'Details card',
    group: 'crm_organisations',
    kind: 'element',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.levelsCard',
    label: 'Relationship & Importance Levels card',
    group: 'crm_organisations',
    kind: 'element',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.subUnitsCard',
    label: 'Sub-units card',
    group: 'crm_organisations',
    kind: 'element',
    parent: 'crm.tabs.organisations',
  },
  {
    key: 'crm.organisations.linksCard',
    label: 'Links card',
    group: 'crm_organisations',
    kind: 'element',
    parent: 'crm.tabs.organisations',
  },

  // CRM People
  {
    key: 'crm.people.revenueMetric',
    label: 'Revenue metric card',
    group: 'crm_people',
    kind: 'metric',
    parent: 'crm.tabs.people',
    commercial: true,
  },
  {
    key: 'crm.people.openPipelineMetric',
    label: 'Open Pipeline metric card',
    group: 'crm_people',
    kind: 'metric',
    parent: 'crm.tabs.people',
    commercial: true,
  },
  {
    key: 'crm.people.touchpointsMetric',
    label: 'Touchpoints metric card',
    group: 'crm_people',
    kind: 'metric',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.nextCheckInMetric',
    label: 'Next Check-in metric card',
    group: 'crm_people',
    kind: 'metric',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.nextStepMetric',
    label: 'Next Step metric card',
    group: 'crm_people',
    kind: 'metric',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.knownSinceMetric',
    label: 'Known Since metric card',
    group: 'crm_people',
    kind: 'metric',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.openActionsCard',
    label: 'Open Actions card',
    group: 'crm_people',
    kind: 'element',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.projectsCard',
    label: 'Projects card',
    group: 'crm_people',
    kind: 'element',
    parent: 'crm.tabs.people',
    commercial: true,
  },
  {
    key: 'crm.people.touchpointHistoryCard',
    label: 'Touchpoint History card',
    group: 'crm_people',
    kind: 'element',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.playbook',
    label: 'Playbook launcher',
    group: 'crm_people',
    kind: 'element',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.detailsCard',
    label: 'Details card',
    group: 'crm_people',
    kind: 'element',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.levelsCard',
    label: 'Relationship & Importance Levels card',
    group: 'crm_people',
    kind: 'element',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.connectionsCard',
    label: 'Connections card',
    group: 'crm_people',
    kind: 'element',
    parent: 'crm.tabs.people',
  },
  {
    key: 'crm.people.linksCard',
    label: 'Links card',
    group: 'crm_people',
    kind: 'element',
    parent: 'crm.tabs.people',
  },

  // CRM Touchpoints & Search
  {
    key: 'crm.touchpoints.projectsDiscussed',
    label: 'Projects discussed on touchpoints',
    description: 'Picker in Log Touchpoint modal and display in touchpoint view.',
    group: 'crm_touchpoints',
    kind: 'element',
    parent: 'pages.crm',
    commercial: true,
  },
  {
    key: 'crm.touchpoints.projectsShown',
    label: 'Projects shown on touchpoints',
    description: 'Picker in Log Touchpoint modal, display in view, and filter on Touchpoints list.',
    group: 'crm_touchpoints',
    kind: 'element',
    parent: 'pages.crm',
    commercial: true,
  },
  {
    key: 'crm.touchpoints.links',
    label: 'Links on touchpoints',
    group: 'crm_touchpoints',
    kind: 'element',
    parent: 'pages.crm',
  },
  {
    key: 'crm.search.projects',
    label: 'Projects in CRM global search',
    group: 'crm_touchpoints',
    kind: 'element',
    parent: 'pages.crm',
    commercial: true,
  },
] as const;

export type FeatureKey = (typeof FEATURE_DEFINITIONS)[number]['key'];

export type FeatureDefinition = {
  key: FeatureKey;
  label: string;
  description?: string;
  group: FeatureGroupId;
  kind: FeatureKind;
  parent?: FeatureKey;
  commercial?: boolean;
};

/** Stored overrides: only keys set to false need to be persisted; omitted keys default to enabled. */
export type FeatureOverrides = Partial<Record<FeatureKey, boolean>>;

/** Every known feature key as a readonly tuple for runtime validation. */
export const FEATURE_KEYS = FEATURE_DEFINITIONS.map((def) => def.key) as [
  FeatureKey,
  ...FeatureKey[],
];

/** CRM feature keys that surface projects, pipeline or revenue figures. */
export const CRM_COMMERCIAL_FEATURE_KEYS: readonly FeatureKey[] = FEATURE_DEFINITIONS.filter(
  (def) => 'commercial' in def && def.commercial && def.key.startsWith('crm.'),
).map((def) => def.key);
