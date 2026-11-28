import { DEFAULT_CRM_SETTINGS } from '../config/defaults';
import {
  EXTRA_ENGAGEMENTS,
  EXTRA_PURSUITS,
  EXTRA_ORGANISATIONS,
  EXTRA_SCORE_INPUTS,
  EXTRA_STAGE_HISTORY,
  EXTRA_STAKEHOLDERS,
  ORGANISATION_DETAILS,
} from './crmSampleExtra';
import type {
  Client,
  ConfigItem,
  ConfigListKey,
  Engagement,
  Project,
  ScoreSnapshot,
  ScoreSubject,
  ScoringModel,
  SettingsDocs,
  StageHistoryEntry,
  Stakeholder,
} from '../types';
import { deriveStakeholderActivity } from '../utils/crmWrites';
import { buildScoreSnapshot } from '../utils/scoring';
import { pursuitProject, pursuitRelationship, type SeedPursuit } from './seedPursuits';

// Fictional example data only. Every organisation and person below is invented.

const SEED_TIME = '2026-01-05T09:00:00.000Z';
const at = (date: string): string => `${date}T10:00:00.000Z`;

// --- CONFIG LISTS ---

const item = (
  id: string,
  name: string,
  order: number,
  extra: Partial<ConfigItem> = {},
): ConfigItem => ({
  id,
  name,
  order,
  ...extra,
});

export const CONFIG_LISTS: Partial<Record<ConfigListKey, ConfigItem[]>> = {
  organisationUnitTypes: [
    item('ut_group', 'Group', 1, { icon: 'network' }),
    item('ut_company', 'Company', 2, { icon: 'building-2' }),
    item('ut_public', 'Public body', 3, { icon: 'landmark' }),
    item('ut_division', 'Division', 4, { icon: 'layers' }),
    item('ut_department', 'Department', 5, { icon: 'building' }),
    item('ut_team', 'Team', 6, { icon: 'users' }),
  ],
  markets: [
    item('mkt_uk', 'United Kingdom', 1),
    item('mkt_ie', 'Ireland', 2),
    item('mkt_eu', 'Continental Europe', 3),
    item('mkt_na', 'North America', 4),
  ],
  archetypes: [
    item('arc_sponsor', 'Strategic sponsor & connector', 1, {
      description: 'Opens doors across the organisation and champions our work.',
    }),
    item('arc_market', 'Market connector', 2, { description: 'Links us into new markets.' }),
    item('arc_internal', 'Internal navigator', 3, {
      description: 'Knows how decisions get made inside the group.',
    }),
    item('arc_sector', 'Sector & opportunity leader', 4, {
      description: 'Owns a sector or a pipeline of opportunities.',
    }),
    item('arc_csuite', 'C-suite', 5),
  ],
  leadershipLevels: [
    item('lvl_exec', 'Executive', 1),
    item('lvl_director', 'Director', 2),
    item('lvl_head', 'Head of', 3),
    item('lvl_manager', 'Manager', 4),
    item('lvl_specialist', 'Specialist', 5),
  ],
  touchpointTypes: [
    item('tpt_intro', 'Introduction', 1, {
      icon: 'handshake',
      color: 'purple',
      attrs: { countsAsIntroduction: true },
    }),
    item('tpt_meeting', 'Meeting', 2, {
      icon: 'users',
      color: 'blue',
      attrs: { countsAsMeeting: true },
    }),
    item('tpt_workshop', 'Workshop', 3, {
      icon: 'presentation',
      color: 'indigo',
      attrs: { countsAsMeeting: true },
    }),
    item('tpt_call', 'Call', 4, { icon: 'phone', color: 'green' }),
    item('tpt_email', 'Email', 5, { icon: 'mail', color: 'gray' }),
    item('tpt_followup', 'Follow-up', 6, { icon: 'message-square', color: 'amber' }),
  ],
  journeyStages: [
    item('js_identified', 'Identified', 1, { color: 'gray', description: 'We know who they are.' }),
    item('js_contacted', 'Contacted', 2, { color: 'blue', description: 'First contact made.' }),
    item('js_met', 'Met', 3, { color: 'cyan', description: 'We have met at least once.' }),
    item('js_engaged', 'Engaged', 4, {
      color: 'indigo',
      description: 'More than one meaningful conversation.',
    }),
    item('js_advocate', 'Advocate', 5, {
      color: 'emerald',
      description: 'Introduces us or brings work.',
    }),
  ],
  playbookSections: [
    item('pb_background', 'Background', 1, {
      description: 'Who they are and what they care about.',
    }),
    item('pb_goal', 'Meeting goal', 2, { description: 'What we want from the next conversation.' }),
    item('pb_opening', 'Opening approach', 3, { description: 'How to open the conversation.' }),
    item('pb_opps', 'Strategic opportunities', 4, {
      description: 'Where we could help them next.',
    }),
    item('pb_questions', 'Questions to raise', 5),
    item('pb_example', 'Relevant example', 6, { description: 'A piece of our work to reference.' }),
    item('pb_outcome', 'Desired outcome', 7),
  ],
  tagGroups: [
    item('tg_markers', 'Markers', 1, {
      attrs: { selection: 'multi', appliesTo: ['stakeholder', 'project'] },
    }),
    item('tg_risk', 'Risk', 2, {
      attrs: { selection: 'single', appliesTo: ['organisation', 'stakeholder'] },
    }),
    item('tg_stance', 'Stance', 3, { attrs: { selection: 'single', appliesTo: ['stakeholder'] } }),
  ],
  tags: [
    item('tag_key', 'Key relationship', 1, {
      parentId: 'tg_markers',
      icon: 'star',
      color: 'purple',
      attrs: { featured: true },
    }),
    item('tag_key_opp', 'Key external opportunity', 2, {
      parentId: 'tg_markers',
      icon: 'star',
      color: 'emerald',
      attrs: { featured: true },
    }),
    item('tag_dnp', 'Do not pursue', 1, {
      parentId: 'tg_risk',
      icon: 'ban',
      color: 'red',
      attrs: {
        featured: true,
        alertLevel: 'danger',
        alertMessage: 'We have decided not to pursue this.',
      },
    }),
    item('tag_nogo', 'No-go', 2, {
      parentId: 'tg_risk',
      icon: 'ban',
      color: 'red',
      attrs: { featured: true, alertLevel: 'danger', alertMessage: 'Engagement is not permitted.' },
    }),
    item('tag_restricted', 'Restricted', 3, {
      parentId: 'tg_risk',
      icon: 'lock',
      color: 'amber',
      attrs: {
        featured: true,
        alertLevel: 'warning',
        alertMessage: 'Approval needed before engaging.',
      },
    }),
    item('tag_enhanced', 'Enhanced review', 4, {
      parentId: 'tg_risk',
      icon: 'shield-alert',
      color: 'amber',
      attrs: {
        alertLevel: 'warning',
        alertMessage: 'Needs commercial, legal or reputational review.',
      },
    }),
    item('tag_watch', 'Watch list', 5, {
      parentId: 'tg_risk',
      icon: 'eye',
      color: 'blue',
      attrs: { alertLevel: 'info', alertMessage: 'Under ongoing monitoring.' },
    }),
    item('tag_strategic_risk', 'Strategic risk', 6, {
      parentId: 'tg_risk',
      icon: 'alert-triangle',
      color: 'red',
      attrs: {
        alertLevel: 'warning',
        alertMessage: 'History of disputes or reputational concerns.',
      },
    }),
    item('tag_champion', 'Champion', 1, {
      parentId: 'tg_stance',
      icon: 'thumbs-up',
      color: 'green',
    }),
    item('tag_detractor', 'Detractor', 2, {
      parentId: 'tg_stance',
      icon: 'thumbs-down',
      color: 'red',
    }),
  ],
};

// --- SCORING MODEL ---

const ZERO_TO_FIVE = { min: 0, max: 5 };

export const SCORING_MODEL: ScoringModel = {
  dimensions: [
    {
      id: 'dim_relationship',
      kind: 'rating',
      name: 'Relationship level',
      appliesTo: ['stakeholder'],
      scale: {
        ...ZERO_TO_FIVE,
        labels: {
          0: 'None',
          1: 'Limited',
          2: 'Reasonable',
          3: 'Good',
          4: 'Excellent',
          5: 'Trusted advisor',
        },
      },
      color: 'green',
    },
    {
      id: 'dim_importance',
      kind: 'rating',
      name: 'Importance',
      appliesTo: ['stakeholder'],
      scale: {
        ...ZERO_TO_FIVE,
        labels: { 0: 'None', 1: 'Little', 2: 'Some', 3: 'Significant', 4: 'High', 5: 'Crucial' },
      },
      color: 'blue',
    },
    {
      id: 'dim_influence',
      kind: 'composite',
      name: 'Influence',
      description: 'Scored by the relationship owner and reviewed monthly.',
      appliesTo: ['stakeholder'],
      factors: [
        {
          id: 'f_decision',
          name: 'Decision power',
          lowLabel: 'No say in budgets or bids',
          highLabel: 'Signs off work or chooses partners',
        },
        {
          id: 'f_reach',
          name: 'Reach',
          lowLabel: 'Works within one team',
          highLabel: 'Connects sectors, markets or the C-suite',
        },
        {
          id: 'f_pipeline',
          name: 'Pipeline access',
          lowLabel: 'No linked opportunities',
          highLabel: 'Linked to high-value live or future bids',
        },
        {
          id: 'f_advocacy',
          name: 'Advocacy',
          lowLabel: 'Unaware of us',
          highLabel: 'Brings us in unprompted',
        },
      ],
      factorScale: { min: 1, max: 5, labels: { 1: 'Low', 3: 'Medium', 5: 'High' } },
      tiers: [
        { id: 'tier_1', name: 'Tier 1', minTotal: 16, color: 'indigo' },
        { id: 'tier_2', name: 'Tier 2', minTotal: 11, color: 'amber' },
        { id: 'tier_3', name: 'Tier 3', minTotal: 4, color: 'cyan' },
      ],
      color: 'purple',
    },
    {
      id: 'dim_account',
      kind: 'rating',
      name: 'Account importance',
      appliesTo: ['organisation'],
      scale: {
        ...ZERO_TO_FIVE,
        labels: { 0: 'None', 1: 'Low', 2: 'Some', 3: 'Significant', 4: 'High', 5: 'Strategic' },
      },
      color: 'indigo',
    },
  ],
  map: {
    xDimensionId: 'dim_relationship',
    yDimensionId: 'dim_influence',
    quadrantLabels: ['Develop', 'Prioritise', 'Monitor', 'Maintain'],
  },
  opportunityValueScale: { ...ZERO_TO_FIVE, labels: { 0: 'None', 3: 'Medium', 5: 'Exceptional' } },
};

export const SETTINGS: Partial<SettingsDocs> = {
  crm: { ...DEFAULT_CRM_SETTINGS },
  scoringModel: SCORING_MODEL,
};

// --- ORGANISATION TREE ---

const unit = (id: string, name: string, extra: Partial<Client>): Client => ({
  id,
  name,
  sectorId: '',
  contactEmail: '',
  status: 'Active',
  ownerIds: [],
  tagIds: [],
  createdAt: SEED_TIME,
  updatedAt: SEED_TIME,
  ...extra,
});

const CORE_ORGANISATIONS: Client[] = [
  // Internal group
  unit('cl_acme', 'Acme Group', {
    relationship: 'internal',
    unitTypeId: 'ut_group',
    ownerIds: ['st_10'],
  }),
  unit('cl_acme_uk', 'Acme UK', {
    parentId: 'cl_acme',
    unitTypeId: 'ut_company',
    marketId: 'mkt_uk',
    regionId: 'reg_uk',
    ownerIds: ['st_10'],
  }),
  unit('cl_acme_uk_water', 'Water', { parentId: 'cl_acme_uk', unitTypeId: 'ut_division' }),
  unit('cl_acme_uk_flood', 'Flood Resilience', {
    parentId: 'cl_acme_uk_water',
    unitTypeId: 'ut_department',
  }),
  unit('cl_acme_uk_wfin', 'Finance', { parentId: 'cl_acme_uk_water', unitTypeId: 'ut_department' }),
  unit('cl_acme_uk_transport', 'Transport', { parentId: 'cl_acme_uk', unitTypeId: 'ut_division' }),
  unit('cl_acme_uk_rail', 'Rail', {
    parentId: 'cl_acme_uk_transport',
    unitTypeId: 'ut_department',
  }),
  unit('cl_acme_uk_finance', 'Finance', { parentId: 'cl_acme_uk', unitTypeId: 'ut_department' }),
  unit('cl_acme_eu', 'Acme Europe', {
    parentId: 'cl_acme',
    unitTypeId: 'ut_company',
    marketId: 'mkt_eu',
  }),
  unit('cl_acme_eu_energy', 'Energy Transition', {
    parentId: 'cl_acme_eu',
    unitTypeId: 'ut_division',
  }),
  // External organisations
  unit('cl_riverside', 'Riverside Water Authority', {
    relationship: 'external',
    unitTypeId: 'ut_public',
    marketId: 'mkt_uk',
    regionId: 'reg_uk',
    contactEmail: 'enquiries@riverside.example',
    ownerIds: ['st_9'],
  }),
  unit('cl_riverside_flood', 'Flood & Coastal Risk', {
    parentId: 'cl_riverside',
    unitTypeId: 'ut_department',
  }),
  unit('cl_riverside_thames', 'Thames Area', {
    parentId: 'cl_riverside_flood',
    unitTypeId: 'ut_team',
  }),
  unit('cl_riverside_corp', 'Corporate Services', {
    parentId: 'cl_riverside',
    unitTypeId: 'ut_department',
    tagIds: ['tag_restricted'],
  }),
];

export const ORGANISATIONS: Client[] = [
  ...CORE_ORGANISATIONS.map((c) => ({ ...c, ...(ORGANISATION_DETAILS[c.id] ?? {}) })),
  ...EXTRA_ORGANISATIONS,
];

// --- PEOPLE (denormalised activity is derived from touchpoints below) ---

const person = (
  id: string,
  fullName: string,
  clientId: string,
  extra: Partial<Stakeholder>,
): Stakeholder => ({
  id,
  fullName,
  clientId,
  isMainContact: false,
  sectorIds: [],
  supportingOwnerIds: [],
  tagIds: [],
  connections: [],
  playbook: {},
  links: [],
  roleHistory: [],
  createdAt: SEED_TIME,
  createdBy: 'st_10',
  updatedAt: SEED_TIME,
  ...extra,
});

const CORE_STAKEHOLDERS: Stakeholder[] = [
  person('pp_cc_1', 'Alex Morgan', 'cl_tech', {
    jobTitle: 'Chief Executive',
    email: 'alex.morgan@techcorp.example',
    isMainContact: true,
    ownerId: 'st_9',
    journeyStageId: 'js_engaged',
    cadence: 'monthly',
    archetypeId: 'arc_csuite',
    leadershipLevelId: 'lvl_exec',
    sectorIds: ['sec_tech'],
    tagIds: ['tag_key'],
  }),
  person('pp_cc_2', 'Jordan Blake', 'cl_retail', {
    jobTitle: 'Chief Marketing Officer',
    email: 'jordan.blake@retailgiant.example',
    isMainContact: true,
    ownerId: 'st_10',
    journeyStageId: 'js_met',
    cadence: 'quarterly',
    leadershipLevelId: 'lvl_exec',
    sectorIds: ['sec_retail'],
  }),
  person('pp_cc_3', 'Dr Priya Shah', 'cl_health', {
    jobTitle: 'Head of IT',
    email: 'priya.shah@medicare.example',
    isMainContact: true,
    ownerId: 'st_1',
    journeyStageId: 'js_engaged',
    cadence: 'bimonthly',
    leadershipLevelId: 'lvl_head',
    sectorIds: ['sec_health'],
  }),
  person('pp_vel_1', 'Sam Carter', 'cl_auto', {
    jobTitle: 'Chief Marketing Officer',
    ownerId: 'st_9',
    journeyStageId: 'js_contacted',
    cadence: 'monthly',
    leadershipLevelId: 'lvl_exec',
  }),
  person('pp_riv_1', 'Morgan Ellis', 'cl_riverside_flood', {
    jobTitle: 'Director of Flood & Coastal Risk',
    isMainContact: true,
    ownerId: 'st_9',
    supportingOwnerIds: ['st_1'],
    journeyStageId: 'js_advocate',
    cadence: 'monthly',
    archetypeId: 'arc_sponsor',
    leadershipLevelId: 'lvl_director',
    marketId: 'mkt_uk',
    tagIds: ['tag_key', 'tag_champion'],
    connections: [{ stakeholderId: 'pp_riv_2', type: 'influences' }],
    playbook: {
      pb_background: 'Leads the authority’s catchment resilience agenda.',
      pb_goal: 'Agree a pilot scope for the resilience programme.',
    },
  }),
  person('pp_riv_2', 'Chris Patel', 'cl_riverside_thames', {
    jobTitle: 'Area Manager',
    ownerId: 'st_1',
    journeyStageId: 'js_met',
    cadence: 'quarterly',
    archetypeId: 'arc_sector',
    leadershipLevelId: 'lvl_manager',
    connections: [{ stakeholderId: 'pp_riv_1', type: 'reports_to' }],
  }),
  person('pp_riv_3', 'Taylor Nguyen', 'cl_riverside_corp', {
    jobTitle: 'Head of Procurement',
    ownerId: 'st_10',
    journeyStageId: 'js_identified',
    leadershipLevelId: 'lvl_head',
    tagIds: ['tag_detractor'],
  }),
  person('pp_acme_1', 'Jamie Fox', 'cl_acme_uk', {
    jobTitle: 'Managing Director',
    isMainContact: true,
    ownerId: 'st_10',
    journeyStageId: 'js_advocate',
    cadence: 'monthly',
    archetypeId: 'arc_internal',
    leadershipLevelId: 'lvl_exec',
    tagIds: ['tag_key'],
  }),
  person('pp_acme_2', 'Robin Hale', 'cl_acme_uk_flood', {
    jobTitle: 'Head of Flood Resilience',
    ownerId: 'st_9',
    journeyStageId: 'js_engaged',
    cadence: 'quarterly',
    archetypeId: 'arc_sector',
    leadershipLevelId: 'lvl_head',
    connections: [{ stakeholderId: 'pp_acme_1', type: 'reports_to' }],
  }),
  person('pp_acme_3', 'Casey Ward', 'cl_acme_uk_wfin', {
    jobTitle: 'Finance Business Partner',
    ownerId: 'st_1',
    journeyStageId: 'js_contacted',
    leadershipLevelId: 'lvl_specialist',
  }),
  person('pp_acme_4', 'Drew Kim', 'cl_acme_uk_rail', {
    jobTitle: 'Rail Programme Lead',
    ownerId: 'st_9',
    journeyStageId: 'js_met',
    cadence: 'bimonthly',
    archetypeId: 'arc_market',
    leadershipLevelId: 'lvl_manager',
  }),
  person('pp_acme_5', 'Avery Stone', 'cl_acme_eu_energy', {
    jobTitle: 'Energy Transition Director',
    ownerId: 'st_10',
    journeyStageId: 'js_identified',
    leadershipLevelId: 'lvl_director',
    marketId: 'mkt_eu',
  }),
  person('pp_acme_6', 'Lee Marsh', 'cl_acme_uk_finance', {
    jobTitle: 'Former Finance Director',
    ownerId: 'st_10',
    archived: true,
    roleHistory: [
      {
        clientId: 'cl_acme_uk_wfin',
        jobTitle: 'Finance Director',
        until: '2026-06-30T00:00:00.000Z',
      },
    ],
  }),
];

const BASE_STAKEHOLDERS: Stakeholder[] = [...CORE_STAKEHOLDERS, ...EXTRA_STAKEHOLDERS];

// --- TOUCHPOINTS ---

const touchpoint = (
  id: string,
  date: string,
  typeId: string,
  clientId: string,
  subject: string,
  extra: Partial<Engagement>,
): Engagement => ({
  id,
  clientId,
  date,
  typeId,
  subject,
  notes: subject,
  internalAttendeeIds: [],
  externalAttendeeNames: [],
  stakeholderIds: [],
  projectIds: [],
  stageChanges: [],
  links: [],
  createdAt: at(date),
  createdBy: extra.internalAttendeeIds?.[0] ?? 'st_10',
  ...extra,
});

const CORE_ENGAGEMENTS: Engagement[] = [
  touchpoint('eng_1', '2026-04-14', 'tpt_meeting', 'cl_tech', 'AI strategy session', {
    notes: 'Defined the core approach for the AI sprint.',
    internalAttendeeIds: ['st_4', 'st_9'],
    stakeholderIds: ['pp_cc_1'],
    projectIds: ['prj_new_1'],
    nextStep: {
      text: 'Set up the discovery repository',
      dueDate: '2026-04-28',
      ownerId: 'st_4',
      completedAt: '2026-04-25T16:00:00.000Z',
    },
  }),
  touchpoint('eng_new_1', '2026-04-28', 'tpt_call', 'cl_health', 'Accessibility check', {
    notes: 'Reviewed the initial wireframes together.',
    internalAttendeeIds: ['st_3', 'st_1'],
    stakeholderIds: ['pp_cc_3'],
  }),
  touchpoint('eng_new_2', '2026-05-02', 'tpt_intro', 'cl_auto', 'Introduction', {
    notes: 'Prospecting for the EV launch campaign.',
    internalAttendeeIds: ['st_9'],
    stakeholderIds: ['pp_vel_1'],
    stageChanges: [
      { stakeholderId: 'pp_vel_1', fromStageId: 'js_identified', toStageId: 'js_contacted' },
    ],
  }),
  touchpoint('eng_retail_1', '2026-06-11', 'tpt_meeting', 'cl_retail', 'Loyalty programme review', {
    internalAttendeeIds: ['st_10'],
    stakeholderIds: ['pp_cc_2'],
    projectIds: ['opp_retail_loyalty'],
  }),
  touchpoint('eng_acme_3', '2026-08-20', 'tpt_call', 'cl_acme_uk_rail', 'Rail digital twin idea', {
    internalAttendeeIds: ['st_9'],
    stakeholderIds: ['pp_acme_4'],
  }),
  touchpoint(
    'eng_riv_1',
    '2026-09-10',
    'tpt_intro',
    'cl_riverside_flood',
    'Introduction via sector event',
    {
      internalAttendeeIds: ['st_9'],
      stakeholderIds: ['pp_riv_1'],
      stageChanges: [
        { stakeholderId: 'pp_riv_1', fromStageId: 'js_identified', toStageId: 'js_contacted' },
      ],
    },
  ),
  touchpoint('eng_riv_2', '2026-09-24', 'tpt_meeting', 'cl_riverside_flood', 'First meeting', {
    internalAttendeeIds: ['st_9', 'st_1'],
    stakeholderIds: ['pp_riv_1'],
    stageChanges: [{ stakeholderId: 'pp_riv_1', fromStageId: 'js_contacted', toStageId: 'js_met' }],
  }),
  touchpoint('eng_acme_1', '2026-10-02', 'tpt_meeting', 'cl_acme_uk', 'Quarterly catch-up', {
    internalAttendeeIds: ['st_10'],
    stakeholderIds: ['pp_acme_1'],
  }),
  touchpoint(
    'eng_riv_3',
    '2026-10-15',
    'tpt_workshop',
    'cl_riverside_flood',
    'Resilience workshop',
    {
      internalAttendeeIds: ['st_9', 'st_1'],
      stakeholderIds: ['pp_riv_1', 'pp_riv_2'],
      stageChanges: [
        { stakeholderId: 'pp_riv_1', fromStageId: 'js_met', toStageId: 'js_engaged' },
        { stakeholderId: 'pp_riv_2', fromStageId: 'js_identified', toStageId: 'js_met' },
      ],
    },
  ),
  touchpoint(
    'eng_riv_5',
    '2026-11-05',
    'tpt_email',
    'cl_riverside_corp',
    'Framework procurement question',
    {
      internalAttendeeIds: ['st_10'],
      stakeholderIds: ['pp_riv_3'],
    },
  ),
  touchpoint(
    'eng_riv_4',
    '2026-11-12',
    'tpt_intro',
    'cl_riverside_flood',
    'Introduced to Thames Area team',
    {
      internalAttendeeIds: ['st_9'],
      stakeholderIds: ['pp_riv_1', 'pp_riv_2'],
      projectIds: ['opp_riv_resilience'],
      stageChanges: [
        { stakeholderId: 'pp_riv_1', fromStageId: 'js_engaged', toStageId: 'js_advocate' },
      ],
      nextStep: {
        text: 'Send the flood resilience case study',
        dueDate: '2026-11-20',
        ownerId: 'st_9',
      },
    },
  ),
  touchpoint('eng_acme_2', '2026-11-18', 'tpt_workshop', 'cl_acme_uk_water', 'Joint bid planning', {
    internalAttendeeIds: ['st_10', 'st_9'],
    stakeholderIds: ['pp_acme_1', 'pp_acme_2'],
    projectIds: ['opp_acme_bid'],
    nextStep: { text: 'Draft the joint bid outline', dueDate: '2026-12-05', ownerId: 'st_10' },
  }),
];

export const ENGAGEMENTS: Engagement[] = [...CORE_ENGAGEMENTS, ...EXTRA_ENGAGEMENTS];

// --- STAGE HISTORY ---

const manualStage = (
  stakeholderId: string,
  date: string,
  toStageId: string,
  fromStageId?: string,
): StageHistoryEntry => ({
  id: `stg_${stakeholderId}_${toStageId}`,
  stakeholderId,
  ...(fromStageId ? { fromStageId } : {}),
  toStageId,
  changedAt: at(date),
  changedBy: 'st_10',
});

const fromTouchpoints: StageHistoryEntry[] = ENGAGEMENTS.flatMap((e) =>
  (e.stageChanges ?? []).map((change) => ({
    id: `stg_${e.id}_${change.stakeholderId}`,
    stakeholderId: change.stakeholderId,
    ...(change.fromStageId ? { fromStageId: change.fromStageId } : {}),
    toStageId: change.toStageId,
    changedAt: at(e.date),
    changedBy: e.createdBy ?? 'st_10',
    touchpointId: e.id,
  })),
);

export const STAGE_HISTORY: StageHistoryEntry[] = [
  ...CORE_STAKEHOLDERS.filter((s) => s.journeyStageId).map((s) =>
    manualStage(s.id, '2026-01-05', 'js_identified'),
  ),
  manualStage('pp_cc_1', '2026-03-01', 'js_met', 'js_identified'),
  manualStage('pp_cc_1', '2026-04-14', 'js_engaged', 'js_met'),
  manualStage('pp_cc_2', '2026-06-11', 'js_met', 'js_identified'),
  manualStage('pp_cc_3', '2026-03-15', 'js_met', 'js_identified'),
  manualStage('pp_cc_3', '2026-04-28', 'js_engaged', 'js_met'),
  manualStage('pp_acme_1', '2026-02-10', 'js_engaged', 'js_identified'),
  manualStage('pp_acme_1', '2026-10-02', 'js_advocate', 'js_engaged'),
  manualStage('pp_acme_2', '2026-11-18', 'js_engaged', 'js_identified'),
  manualStage('pp_acme_3', '2026-07-01', 'js_contacted', 'js_identified'),
  manualStage('pp_acme_4', '2026-08-20', 'js_met', 'js_identified'),
  ...EXTRA_STAGE_HISTORY,
  ...fromTouchpoints,
];

// --- SCORES ---

type ScoreInput = { values: Record<string, number>; factorValues: Record<string, number> };

const influence = (d: number, r: number, p: number, a: number): Record<string, number> => ({
  f_decision: d,
  f_reach: r,
  f_pipeline: p,
  f_advocacy: a,
});

const scoreInputs: Array<{
  subject: ScoreSubject;
  subjectId: string;
  date: string;
  input: ScoreInput;
}> = [
  {
    subject: 'stakeholder',
    subjectId: 'pp_riv_1',
    date: '2026-09-25',
    input: {
      values: { dim_relationship: 2, dim_importance: 4 },
      factorValues: influence(4, 3, 3, 3),
    },
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_riv_1',
    date: '2026-11-13',
    input: {
      values: { dim_relationship: 4, dim_importance: 5 },
      factorValues: influence(5, 4, 4, 5),
    },
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_riv_2',
    date: '2026-10-16',
    input: {
      values: { dim_relationship: 3, dim_importance: 3 },
      factorValues: influence(3, 3, 4, 2),
    },
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_cc_1',
    date: '2026-11-02',
    input: {
      values: { dim_relationship: 4, dim_importance: 4 },
      factorValues: influence(5, 4, 4, 4),
    },
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_cc_2',
    date: '2026-06-12',
    input: {
      values: { dim_relationship: 2, dim_importance: 3 },
      factorValues: influence(3, 3, 2, 2),
    },
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_cc_3',
    date: '2026-10-20',
    input: {
      values: { dim_relationship: 3, dim_importance: 3 },
      factorValues: influence(3, 2, 3, 3),
    },
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_acme_1',
    date: '2026-11-03',
    input: {
      values: { dim_relationship: 5, dim_importance: 5 },
      factorValues: influence(5, 5, 5, 4),
    },
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_acme_2',
    date: '2026-11-19',
    input: {
      values: { dim_relationship: 3, dim_importance: 4 },
      factorValues: influence(3, 3, 4, 3),
    },
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_acme_4',
    date: '2026-08-21',
    input: {
      values: { dim_relationship: 2, dim_importance: 2 },
      factorValues: influence(2, 2, 2, 2),
    },
  },
  {
    subject: 'organisation',
    subjectId: 'cl_riverside',
    date: '2026-11-13',
    input: { values: { dim_account: 4 }, factorValues: {} },
  },
  {
    subject: 'organisation',
    subjectId: 'cl_acme_uk',
    date: '2026-11-03',
    input: { values: { dim_account: 5 }, factorValues: {} },
  },
];

export const SCORES: { subject: ScoreSubject; subjectId: string; snapshot: ScoreSnapshot }[] = [
  ...scoreInputs,
  ...EXTRA_SCORE_INPUTS,
].map(({ subject, subjectId, date, input }, index) => ({
  subject,
  subjectId,
  snapshot: buildScoreSnapshot(SCORING_MODEL, subject, input, {
    id: `scr_seed_${index + 1}`,
    scoredAt: at(date),
    scoredBy: 'st_9',
  }),
}));

const latestScoreFor = (subject: ScoreSubject, subjectId: string): ScoreSnapshot | undefined =>
  SCORES.filter((s) => s.subject === subject && s.subjectId === subjectId)
    .map((s) => s.snapshot)
    .sort((a, b) => b.scoredAt.localeCompare(a.scoredAt))[0];

export const STAKEHOLDERS: Stakeholder[] = BASE_STAKEHOLDERS.map((s) => {
  const latestScore = latestScoreFor('stakeholder', s.id);
  return {
    ...s,
    ...deriveStakeholderActivity(s.id, ENGAGEMENTS),
    ...(latestScore ? { latestScore } : {}),
  };
});

export const CRM_ORGANISATIONS: Client[] = ORGANISATIONS.map((c) => {
  const latestScore = latestScoreFor('organisation', c.id);
  return latestScore ? { ...c, latestScore } : c;
});

// --- PURSUITS (seeded as projects) ---

const opportunity = (
  id: string,
  name: string,
  extra: Partial<SeedPursuit> & Pick<SeedPursuit, 'clientId'>,
): SeedPursuit => ({
  id,
  name,
  stageId: 'os_target',
  strategicValue: 'medium',
  stakeholderIds: [],
  tagIds: [],
  createdAt: SEED_TIME,
  ...extra,
});

const CORE_PURSUITS: SeedPursuit[] = [
  opportunity('opp_riv_resilience', 'Catchment resilience programme', {
    clientId: 'cl_riverside_flood',
    stageId: 'os_active',
    strategicValue: 'high',
    valueScore: 4,
    estimatedValue: 250000,
    stakeholderIds: ['pp_riv_1', 'pp_riv_2'],
    involvedAt: '2026-11-12',
    leadStaffId: 'st_9',
    externalRef: 'CRM-10482',
    tagIds: ['tag_key_opp'],
    createdAt: at('2026-11-12'),
  }),
  opportunity('opp_riv_thames', 'Thames Area flood mapping', {
    clientId: 'cl_riverside_thames',
    stageId: 'os_emerging',
    valueScore: 3,
    estimatedValue: 60000,
    stakeholderIds: ['pp_riv_2'],
    leadStaffId: 'st_1',
    createdAt: at('2026-11-14'),
  }),
  opportunity('opp_acme_bid', 'Joint water framework bid', {
    clientId: 'cl_acme_uk_water',
    stageId: 'os_pursued',
    strategicValue: 'high',
    valueScore: 5,
    estimatedValue: 400000,
    stakeholderIds: ['pp_acme_1', 'pp_acme_2'],
    involvedAt: '2026-11-18',
    leadStaffId: 'st_10',
    createdAt: at('2026-11-18'),
  }),
  opportunity('opp_tech_ai', 'AI discovery phase', {
    clientId: 'cl_tech',
    stageId: 'os_won',
    valueScore: 3,
    estimatedValue: 85000,
    stakeholderIds: ['pp_cc_1'],
    involvedAt: '2026-04-20',
    leadStaffId: 'st_9',
    createdAt: at('2026-04-01'),
  }),
  opportunity('opp_auto_ev', 'EV launch campaign', {
    clientId: 'cl_auto',
    stageId: 'os_target',
    valueScore: 2,
    stakeholderIds: ['pp_vel_1'],
    leadStaffId: 'st_9',
    nextStep: { text: 'Share EV launch case studies', dueDate: '2026-11-10', ownerId: 'st_9' },
    createdAt: at('2026-05-02'),
  }),
  opportunity('opp_retail_loyalty', 'Loyalty experience redesign', {
    clientId: 'cl_retail',
    stageId: 'os_lost',
    strategicValue: 'low',
    valueScore: 1,
    estimatedValue: 40000,
    stakeholderIds: ['pp_cc_2'],
    leadStaffId: 'st_10',
    createdAt: at('2026-06-01'),
  }),
  opportunity('opp_acme_rail', 'Rail digital twin', {
    clientId: 'cl_acme_uk_rail',
    stageId: 'os_target',
    strategicValue: 'low',
    valueScore: 2,
    leadStaffId: 'st_9',
    createdAt: at('2026-08-21'),
  }),
];

/** Pursuits that describe an existing seeded project rather than a new one. */
const MERGED_INTO: Record<string, string> = { opp_tech_ai: 'prj_new_1', opp_auto_ev: 'prj_lead_1' };
const ALL_PURSUITS = [...CORE_PURSUITS, ...EXTRA_PURSUITS];

/** Relationship fields to add to existing seeded projects, by project id. */
export const PROJECT_RELATIONSHIPS: Record<string, Partial<Project>> = Object.fromEntries(
  ALL_PURSUITS.flatMap((p) =>
    MERGED_INTO[p.id] ? [[MERGED_INTO[p.id], pursuitRelationship(p)] as const] : [],
  ),
);

/** Projects still being pursued (or recently won or lost), seeded from the sample pursuits. */
export const PIPELINE_PROJECTS: Project[] = ALL_PURSUITS.filter((p) => !MERGED_INTO[p.id]).map(
  pursuitProject,
);
