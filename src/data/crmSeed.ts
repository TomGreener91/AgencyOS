import {
  EXTRA_ENGAGEMENTS,
  EXTRA_PURSUITS,
  EXTRA_ORGANISATIONS,
  EXTRA_IMPORTANCE,
  EXTRA_RELATIONSHIP_HISTORY,
  EXTRA_STAKEHOLDERS,
  ORGANISATION_DETAILS,
} from './crmSampleExtra';
import type {
  ActionItem,
  Client,
  ConfigItem,
  ConfigListKey,
  Engagement,
  LevelHistoryEntry,
  Project,
  Stakeholder,
} from '../types';
import { type SeedFieldProps, withSeedFields } from './seedFields';
import { seedActionsFrom, storedTouchpoint, type SeedTouchpoint } from './seedActions';
import { deriveStakeholderActivity } from '../utils/crmWrites';
import { descendantIdsOf, buildOrgIndex } from '../utils/orgTree';
import {
  importanceHistory,
  latestLevels,
  STEP_LEVEL,
  type SeedImportance,
  type SeedStep,
} from './seedLevels';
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
  cf_market: [
    item('mkt_uk', 'United Kingdom', 1),
    item('mkt_ie', 'Ireland', 2),
    item('mkt_eu', 'Continental Europe', 3),
    item('mkt_na', 'North America', 4),
  ],
  cf_archetype: [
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
  cf_leadership: [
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
  cf_procurement: [
    item('pr_framework', 'Framework call-off', 1, { color: 'indigo' }),
    item('pr_direct', 'Direct award', 2, { color: 'emerald' }),
    item('pr_tender', 'Open tender', 3, { color: 'amber' }),
    item('pr_negotiated', 'Negotiated', 4, { color: 'cyan' }),
  ],
  relationshipLevels: [
    item('rl_0', 'None', 0),
    item('rl_1', 'Limited', 1),
    item('rl_2', 'Reasonable', 2),
    item('rl_3', 'Good', 3),
    item('rl_4', 'Excellent', 4),
    item('rl_5', 'Trusted Advisor', 5),
  ],
  importanceLevels: [
    item('il_0', 'None', 0),
    item('il_1', 'Little', 1),
    item('il_2', 'Some', 2),
    item('il_3', 'Significant', 3),
    item('il_4', 'High', 4),
    item('il_5', 'Crucial', 5),
  ],
  leadTypes: [
    item('lt_lead', 'Lead', 1, { description: 'Came to us, or identified but not yet chased.' }),
    item('lt_pursuit', 'Pursuit', 2, { description: 'Actively chased through our relationships.' }),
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
      attrs: {},
    }),
    item('tag_key_opp', 'Key opportunity', 2, {
      parentId: 'tg_markers',
      icon: 'star',
      color: 'emerald',
      attrs: {},
    }),
    item('tag_dnp', 'Do not pursue', 1, {
      parentId: 'tg_risk',
      icon: 'ban',
      color: 'red',
      attrs: {
        alertLevel: 'danger',
        alertMessage: 'We have decided not to pursue this.',
      },
    }),
    item('tag_nogo', 'No-go', 2, {
      parentId: 'tg_risk',
      icon: 'ban',
      color: 'red',
      attrs: { alertLevel: 'danger', alertMessage: 'Engagement is not permitted.' },
    }),
    item('tag_restricted', 'Restricted', 3, {
      parentId: 'tg_risk',
      icon: 'lock',
      color: 'amber',
      attrs: {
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

// --- ORGANISATION TREE ---

const unit = (id: string, name: string, extra: Partial<Client> & SeedFieldProps): Client =>
  withSeedFields<Client>({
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
    ownerIds: ['st_10'],
  }),
  unit('cl_acme_uk', 'Acme UK', {
    parentId: 'cl_acme',
    marketId: 'mkt_uk',
    regionId: 'reg_uk',
    ownerIds: ['st_10'],
  }),
  unit('cl_acme_uk_water', 'Water', { parentId: 'cl_acme_uk' }),
  unit('cl_acme_uk_flood', 'Flood Resilience', {
    parentId: 'cl_acme_uk_water',
  }),
  unit('cl_acme_uk_wfin', 'Finance', { parentId: 'cl_acme_uk_water' }),
  unit('cl_acme_uk_transport', 'Transport', { parentId: 'cl_acme_uk' }),
  unit('cl_acme_uk_rail', 'Rail', {
    parentId: 'cl_acme_uk_transport',
  }),
  unit('cl_acme_uk_finance', 'Finance', { parentId: 'cl_acme_uk' }),
  unit('cl_acme_eu', 'Acme Europe', {
    parentId: 'cl_acme',
    marketId: 'mkt_eu',
  }),
  unit('cl_acme_eu_energy', 'Energy Transition', {
    parentId: 'cl_acme_eu',
  }),
  // External organisations
  unit('cl_riverside', 'Riverside Water Authority', {
    relationship: 'external',
    marketId: 'mkt_uk',
    regionId: 'reg_uk',
    contactEmail: 'enquiries@riverside.example',
    ownerIds: ['st_9'],
  }),
  unit('cl_riverside_flood', 'Flood & Coastal Risk', {
    parentId: 'cl_riverside',
  }),
  unit('cl_riverside_thames', 'Thames Area', {
    parentId: 'cl_riverside_flood',
  }),
  unit('cl_riverside_corp', 'Corporate Services', {
    parentId: 'cl_riverside',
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
  extra: Partial<Stakeholder> & SeedFieldProps,
): Stakeholder =>
  withSeedFields<Stakeholder>({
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
    relationshipLevel: 3,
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
    relationshipLevel: 2,
    cadence: 'quarterly',
    leadershipLevelId: 'lvl_exec',
    sectorIds: ['sec_retail'],
  }),
  person('pp_cc_3', 'Dr Priya Shah', 'cl_health', {
    jobTitle: 'Head of IT',
    email: 'priya.shah@medicare.example',
    isMainContact: true,
    ownerId: 'st_1',
    relationshipLevel: 3,
    cadence: 'bimonthly',
    leadershipLevelId: 'lvl_head',
    sectorIds: ['sec_health'],
  }),
  person('pp_vel_1', 'Sam Carter', 'cl_auto', {
    jobTitle: 'Chief Marketing Officer',
    ownerId: 'st_9',
    relationshipLevel: 1,
    cadence: 'monthly',
    leadershipLevelId: 'lvl_exec',
  }),
  person('pp_riv_1', 'Morgan Ellis', 'cl_riverside_flood', {
    jobTitle: 'Director of Flood & Coastal Risk',
    isMainContact: true,
    ownerId: 'st_9',
    supportingOwnerIds: ['st_1'],
    relationshipLevel: 4,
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
    relationshipLevel: 2,
    cadence: 'quarterly',
    archetypeId: 'arc_sector',
    leadershipLevelId: 'lvl_manager',
    connections: [{ stakeholderId: 'pp_riv_1', type: 'reports_to' }],
  }),
  person('pp_riv_3', 'Taylor Nguyen', 'cl_riverside_corp', {
    jobTitle: 'Head of Procurement',
    ownerId: 'st_10',
    relationshipLevel: 0,
    leadershipLevelId: 'lvl_head',
    tagIds: ['tag_detractor'],
  }),
  person('pp_acme_1', 'Jamie Fox', 'cl_acme_uk', {
    jobTitle: 'Managing Director',
    isMainContact: true,
    ownerId: 'st_10',
    relationshipLevel: 4,
    cadence: 'monthly',
    archetypeId: 'arc_internal',
    leadershipLevelId: 'lvl_exec',
    tagIds: ['tag_key'],
  }),
  person('pp_acme_2', 'Robin Hale', 'cl_acme_uk_flood', {
    jobTitle: 'Head of Flood Resilience',
    ownerId: 'st_9',
    relationshipLevel: 3,
    cadence: 'quarterly',
    archetypeId: 'arc_sector',
    leadershipLevelId: 'lvl_head',
    connections: [{ stakeholderId: 'pp_acme_1', type: 'reports_to' }],
  }),
  person('pp_acme_3', 'Casey Ward', 'cl_acme_uk_wfin', {
    jobTitle: 'Finance Business Partner',
    ownerId: 'st_1',
    relationshipLevel: 1,
    leadershipLevelId: 'lvl_specialist',
  }),
  person('pp_acme_4', 'Drew Kim', 'cl_acme_uk_rail', {
    jobTitle: 'Rail Programme Lead',
    ownerId: 'st_9',
    relationshipLevel: 2,
    cadence: 'bimonthly',
    archetypeId: 'arc_market',
    leadershipLevelId: 'lvl_manager',
  }),
  person('pp_acme_5', 'Avery Stone', 'cl_acme_eu_energy', {
    jobTitle: 'Energy Transition Director',
    ownerId: 'st_10',
    relationshipLevel: 0,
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
  extra: Partial<SeedTouchpoint>,
): SeedTouchpoint => ({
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
  links: [],
  createdAt: at(date),
  createdBy: extra.internalAttendeeIds?.[0] ?? 'st_10',
  ...extra,
});

const CORE_ENGAGEMENTS: SeedTouchpoint[] = [
  touchpoint('eng_1', '2026-04-14', 'tpt_meeting', 'cl_tech', 'AI strategy session', {
    notes: 'Defined the core approach for the AI sprint.',
    internalAttendeeIds: ['st_4', 'st_9'],
    stakeholderIds: ['pp_cc_1'],
    projectIds: ['prj_new_1'],
    actions: [
      {
        text: 'Set up the discovery repository',
        dueDate: '2026-04-28',
        ownerId: 'st_4',
        completedAt: '2026-04-25T16:00:00.000Z',
      },
    ],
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
    levelChanges: [{ stakeholderId: 'pp_vel_1', from: 0, to: 1 }],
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
      levelChanges: [{ stakeholderId: 'pp_riv_1', from: 0, to: 1 }],
    },
  ),
  touchpoint('eng_riv_2', '2026-09-24', 'tpt_meeting', 'cl_riverside_flood', 'First meeting', {
    internalAttendeeIds: ['st_9', 'st_1'],
    stakeholderIds: ['pp_riv_1'],
    levelChanges: [{ stakeholderId: 'pp_riv_1', from: 1, to: 2 }],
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
      levelChanges: [
        { stakeholderId: 'pp_riv_1', from: 2, to: 3 },
        { stakeholderId: 'pp_riv_2', from: 0, to: 2 },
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
      levelChanges: [{ stakeholderId: 'pp_riv_1', from: 3, to: 4 }],
      actions: [
        {
          text: 'Send the flood resilience case study',
          dueDate: '2026-11-20',
          ownerId: 'st_9',
        },
      ],
    },
  ),
  touchpoint('eng_acme_2', '2026-11-18', 'tpt_workshop', 'cl_acme_uk_water', 'Joint bid planning', {
    internalAttendeeIds: ['st_10', 'st_9'],
    stakeholderIds: ['pp_acme_1', 'pp_acme_2'],
    projectIds: ['opp_acme_bid'],
    actions: [{ text: 'Draft the joint bid outline', dueDate: '2026-12-05', ownerId: 'st_10' }],
  }),
];

const SEED_TOUCHPOINTS: SeedTouchpoint[] = [...CORE_ENGAGEMENTS, ...EXTRA_ENGAGEMENTS];

export const ENGAGEMENTS: Engagement[] = SEED_TOUCHPOINTS.map(storedTouchpoint);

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
    estimatedValue: 60000,
    stakeholderIds: ['pp_riv_2'],
    leadStaffId: 'st_1',
    createdAt: at('2026-11-14'),
  }),
  opportunity('opp_acme_bid', 'Joint water framework bid', {
    clientId: 'cl_acme_uk_water',
    stageId: 'os_pursued',
    strategicValue: 'high',
    estimatedValue: 400000,
    stakeholderIds: ['pp_acme_1', 'pp_acme_2'],
    involvedAt: '2026-11-18',
    leadStaffId: 'st_10',
    createdAt: at('2026-11-18'),
  }),
  opportunity('opp_tech_ai', 'AI discovery phase', {
    clientId: 'cl_tech',
    stageId: 'os_won',
    estimatedValue: 85000,
    stakeholderIds: ['pp_cc_1'],
    involvedAt: '2026-04-20',
    leadStaffId: 'st_9',
    createdAt: at('2026-04-01'),
  }),
  opportunity('opp_auto_ev', 'EV launch campaign', {
    clientId: 'cl_auto',
    stageId: 'os_target',
    stakeholderIds: ['pp_vel_1'],
    leadStaffId: 'st_9',
    actions: [{ text: 'Share EV launch case studies', dueDate: '2026-11-10', ownerId: 'st_9' }],
    createdAt: at('2026-05-02'),
  }),
  opportunity('opp_retail_loyalty', 'Loyalty experience redesign', {
    clientId: 'cl_retail',
    stageId: 'os_lost',
    strategicValue: 'low',
    estimatedValue: 40000,
    stakeholderIds: ['pp_cc_2'],
    leadStaffId: 'st_10',
    createdAt: at('2026-06-01'),
  }),
  opportunity('opp_acme_rail', 'Rail digital twin', {
    clientId: 'cl_acme_uk_rail',
    stageId: 'os_target',
    strategicValue: 'low',
    leadStaffId: 'st_9',
    createdAt: at('2026-08-21'),
  }),
];

/** Pursuits that describe an existing seeded project rather than a new one. */
const MERGED_INTO: Record<string, string> = { opp_tech_ai: 'prj_new_1', opp_auto_ev: 'prj_lead_1' };
const ALL_PURSUITS = [...CORE_PURSUITS, ...EXTRA_PURSUITS];

// --- ACTIONS ---

export const ACTIONS: ActionItem[] = [
  ...seedActionsFrom(SEED_TOUCHPOINTS, (e) => ({ touchpointId: e.id })),
  ...seedActionsFrom(ALL_PURSUITS),
];

// --- LEVEL HISTORY ---

const manualStage = (
  stakeholderId: string,
  date: string,
  to: SeedStep,
  from?: SeedStep,
): LevelHistoryEntry => ({
  id: `lvl_${stakeholderId}_${to}`,
  subjectType: 'stakeholder',
  subjectId: stakeholderId,
  level: 'relationship',
  ...(from ? { from: STEP_LEVEL[from] } : {}),
  to: STEP_LEVEL[to],
  changedAt: at(date),
  changedBy: 'st_10',
});

const fromTouchpoints: LevelHistoryEntry[] = SEED_TOUCHPOINTS.flatMap((e) =>
  (e.levelChanges ?? []).map((change) => ({
    id: `lvl_${e.id}_${change.stakeholderId}`,
    subjectType: 'stakeholder' as const,
    subjectId: change.stakeholderId,
    level: 'relationship' as const,
    ...(change.from !== undefined ? { from: change.from } : {}),
    to: change.to,
    changedAt: at(e.date),
    changedBy: e.createdBy ?? 'st_10',
  })),
);

const RELATIONSHIP_HISTORY: LevelHistoryEntry[] = [
  ...CORE_STAKEHOLDERS.filter((s) => s.relationshipLevel !== undefined).map((s) =>
    manualStage(s.id, '2026-01-05', 'identified'),
  ),
  manualStage('pp_cc_1', '2026-03-01', 'met', 'identified'),
  manualStage('pp_cc_1', '2026-04-14', 'engaged', 'met'),
  manualStage('pp_cc_2', '2026-06-11', 'met', 'identified'),
  manualStage('pp_cc_3', '2026-03-15', 'met', 'identified'),
  manualStage('pp_cc_3', '2026-04-28', 'engaged', 'met'),
  manualStage('pp_acme_1', '2026-02-10', 'engaged', 'identified'),
  manualStage('pp_acme_1', '2026-10-02', 'advocate', 'engaged'),
  manualStage('pp_acme_2', '2026-11-18', 'engaged', 'identified'),
  manualStage('pp_acme_3', '2026-07-01', 'contacted', 'identified'),
  manualStage('pp_acme_4', '2026-08-20', 'met', 'identified'),
  ...EXTRA_RELATIONSHIP_HISTORY,
  ...fromTouchpoints,
];

// --- IMPORTANCE RATINGS ---

const CORE_IMPORTANCE: SeedImportance[] = [
  {
    subject: 'stakeholder',
    subjectId: 'pp_riv_1',
    date: '2026-09-25',
    importance: 4,
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_riv_1',
    date: '2026-11-13',
    importance: 5,
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_riv_2',
    date: '2026-10-16',
    importance: 3,
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_cc_1',
    date: '2026-11-02',
    importance: 4,
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_cc_2',
    date: '2026-06-12',
    importance: 3,
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_cc_3',
    date: '2026-10-20',
    importance: 3,
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_acme_1',
    date: '2026-11-03',
    importance: 5,
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_acme_2',
    date: '2026-11-19',
    importance: 4,
  },
  {
    subject: 'stakeholder',
    subjectId: 'pp_acme_4',
    date: '2026-08-21',
    importance: 2,
  },
  {
    subject: 'organisation',
    subjectId: 'cl_riverside',
    date: '2026-11-13',
    importance: 4,
  },
  {
    subject: 'organisation',
    subjectId: 'cl_acme_uk',
    date: '2026-11-03',
    importance: 5,
  },
];

export { SEED_CUSTOM_FIELDS as CUSTOM_FIELDS } from './seedFields';

export const LEVEL_HISTORY: LevelHistoryEntry[] = [
  ...RELATIONSHIP_HISTORY,
  ...importanceHistory([...CORE_IMPORTANCE, ...EXTRA_IMPORTANCE]),
];

const latestImportance = latestLevels(LEVEL_HISTORY, 'importance');

export const STAKEHOLDERS: Stakeholder[] = BASE_STAKEHOLDERS.map((s) => ({
  ...s,
  ...deriveStakeholderActivity(s.id, ENGAGEMENTS, ACTIONS),
  relationshipLevel: s.relationshipLevel ?? 1,
  importanceLevel: latestImportance.get(`stakeholder:${s.id}`) ?? (s.isMainContact ? 3 : 2),
}));

const ORG_INDEX = buildOrgIndex(ORGANISATIONS);

/** Seeds an organisation's relationship level from the best relationship we hold anywhere inside it. */
const bestRelationshipIn = (clientId: string): number => {
  const units = descendantIdsOf(clientId, ORG_INDEX, { includeArchived: true });
  const levels = STAKEHOLDERS.filter((s) => units.has(s.clientId)).map(
    (s) => s.relationshipLevel ?? 0,
  );
  return levels.length ? Math.max(...levels) : 1;
};

export const CRM_ORGANISATIONS: Client[] = ORGANISATIONS.map((c) => ({
  ...c,
  relationshipLevel: c.relationshipLevel ?? bestRelationshipIn(c.id),
  importanceLevel: latestImportance.get(`organisation:${c.id}`) ?? (c.parentId ? 2 : 3),
}));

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
