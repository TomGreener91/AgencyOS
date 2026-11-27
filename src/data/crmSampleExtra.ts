import type {
  Client,
  Engagement,
  NextStep,
  Opportunity,
  ScoreSubject,
  StageHistoryEntry,
  Stakeholder,
} from '../types';

// Additional fictional sample data so every CRM field and Insights widget has something to show.
// Dates cluster in the current quarter (Oct–Dec 2026), with a few in the current week.

const at = (date: string): string => `${date}T10:00:00.000Z`;
const SEED_TIME = '2026-01-05T09:00:00.000Z';

// --- ORGANISATIONS ---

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

export const EXTRA_ORGANISATIONS: Client[] = [
  unit('cl_northgate', 'Northgate City Council', {
    relationship: 'external',
    unitTypeId: 'ut_public',
    marketId: 'mkt_uk',
    regionId: 'reg_uk',
    contactEmail: 'contact@northgate.example',
    phone: '0161 000 0420',
    website: 'northgate.example',
    headquarters: 'Civic Centre, Market Street, Northgate',
    ownerIds: ['st_10', 'st_1'],
    links: [
      {
        id: 'lnk_ng_1',
        label: 'Local plan consultation',
        url: 'https://example.org/northgate/local-plan',
      },
    ],
  }),
  unit('cl_northgate_highways', 'Highways & Transport', {
    parentId: 'cl_northgate',
    unitTypeId: 'ut_department',
  }),
  unit('cl_northgate_planning', 'Planning & Regeneration', {
    parentId: 'cl_northgate',
    unitTypeId: 'ut_department',
  }),
  unit('cl_northgate_policy', 'Local Plan Team', {
    parentId: 'cl_northgate_planning',
    unitTypeId: 'ut_team',
  }),
  unit('cl_harbour', 'Harbour Rail Partnership', {
    relationship: 'external',
    unitTypeId: 'ut_company',
    marketId: 'mkt_uk',
    regionId: 'reg_uk',
    contactEmail: 'partnerships@harbourrail.example',
    phone: '0117 000 0310',
    website: 'harbourrail.example',
    headquarters: 'Harbour Station, Quayside',
    ownerIds: ['st_9'],
    tagIds: [],
  }),
  unit('cl_meridian', 'Meridian Energy Group', {
    relationship: 'external',
    unitTypeId: 'ut_company',
    marketId: 'mkt_eu',
    regionId: 'reg_uk',
    website: 'meridian-energy.example',
    headquarters: 'Rotterdam',
    ownerIds: ['st_3'],
    tagIds: ['tag_strategic_risk'],
  }),
  unit('cl_meridian_offshore', 'Offshore Wind', {
    parentId: 'cl_meridian',
    unitTypeId: 'ut_division',
  }),
  unit('cl_acme_uk_digital', 'Digital & Data', {
    parentId: 'cl_acme_uk',
    unitTypeId: 'ut_division',
  }),
  unit('cl_acme_uk_bd', 'Business Development', {
    parentId: 'cl_acme_uk',
    unitTypeId: 'ut_department',
  }),
  unit('cl_acme_eu_ireland', 'Acme Ireland', {
    parentId: 'cl_acme',
    unitTypeId: 'ut_company',
    marketId: 'mkt_ie',
  }),
];

/** Contact details added to core organisations so the details card is populated. */
export const ORGANISATION_DETAILS: Record<string, Partial<Client>> = {
  cl_riverside: {
    phone: '0118 000 0200',
    website: 'riverside-water.example',
    headquarters: '1 Quay Street, Riverton',
    links: [
      {
        id: 'lnk_riv_1',
        label: 'Catchment strategy 2030',
        url: 'https://example.org/riverside/strategy',
      },
    ],
  },
  cl_acme: {
    website: 'acme-group.example',
    headquarters: 'Acme House, London',
    ownerIds: ['st_10', 'st_9'],
  },
  cl_acme_uk: { phone: '020 0000 0100', headquarters: 'Acme House, London' },
  cl_tech: { phone: '+1 555 0100', website: 'techcorp.example', headquarters: 'Austin, TX' },
};

// --- PEOPLE ---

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

export const EXTRA_STAKEHOLDERS: Stakeholder[] = [
  person('pp_ng_1', 'Harriet Cole', 'cl_northgate_highways', {
    jobTitle: 'Director of Highways',
    email: 'harriet.cole@northgate.example',
    isMainContact: true,
    ownerId: 'st_10',
    supportingOwnerIds: ['st_3'],
    journeyStageId: 'js_engaged',
    cadence: 'monthly',
    archetypeId: 'arc_sector',
    leadershipLevelId: 'lvl_director',
    marketId: 'mkt_uk',
    connections: [{ stakeholderId: 'pp_ng_3', type: 'reports_to' }],
    playbook: {
      pb_background: 'Runs a stretched highways team; budget pressure after the storm season.',
      pb_goal: 'Agree a scoped corridor resilience study.',
      pb_questions: 'Who signs off capital schemes over £150k?',
    },
  }),
  person('pp_ng_2', 'Omar Siddiqui', 'cl_northgate_policy', {
    jobTitle: 'Head of Planning Policy',
    ownerId: 'st_1',
    journeyStageId: 'js_met',
    cadence: 'quarterly',
    archetypeId: 'arc_market',
    leadershipLevelId: 'lvl_head',
    connections: [{ stakeholderId: 'pp_ng_1', type: 'works_with' }],
  }),
  person('pp_ng_3', 'Beth Lowry', 'cl_northgate', {
    jobTitle: 'Chief Executive',
    isMainContact: true,
    ownerId: 'st_10',
    journeyStageId: 'js_contacted',
    archetypeId: 'arc_csuite',
    leadershipLevelId: 'lvl_exec',
    tagIds: ['tag_key'],
    connections: [
      { stakeholderId: 'pp_ng_1', type: 'introduced_by', note: 'Via the corridor workshop' },
    ],
  }),
  person('pp_hr_1', 'Kwame Asante', 'cl_harbour', {
    jobTitle: 'Programme Director',
    email: 'kwame.asante@harbourrail.example',
    phone: '07700 900123',
    isMainContact: true,
    ownerId: 'st_9',
    journeyStageId: 'js_advocate',
    cadence: 'monthly',
    archetypeId: 'arc_sponsor',
    leadershipLevelId: 'lvl_director',
    marketId: 'mkt_uk',
    tagIds: ['tag_key', 'tag_champion'],
    links: [
      {
        id: 'lnk_hr_1',
        label: 'Conference talk on station access',
        url: 'https://example.org/talks/stations',
      },
    ],
    playbook: {
      pb_background: 'Leads the station accessibility programme; strong advocate since the summer.',
      pb_opening: 'Start with the passenger journey research we shared in September.',
      pb_outcome: 'Shortlisted for the accessibility framework.',
    },
  }),
  person('pp_hr_2', 'Lucy Hart', 'cl_harbour', {
    jobTitle: 'Commercial Manager',
    ownerId: 'st_2',
    journeyStageId: 'js_engaged',
    cadence: 'bimonthly',
    archetypeId: 'arc_sector',
    leadershipLevelId: 'lvl_manager',
    connections: [{ stakeholderId: 'pp_hr_1', type: 'reports_to' }],
  }),
  person('pp_me_1', 'Felix Brandt', 'cl_meridian_offshore', {
    jobTitle: 'Head of Offshore Development',
    ownerId: 'st_3',
    journeyStageId: 'js_met',
    cadence: 'bimonthly',
    archetypeId: 'arc_market',
    leadershipLevelId: 'lvl_head',
    marketId: 'mkt_eu',
  }),
  person('pp_me_2', 'Ines Moreau', 'cl_meridian', {
    jobTitle: 'Procurement Director',
    ownerId: 'st_3',
    journeyStageId: 'js_identified',
    leadershipLevelId: 'lvl_director',
    marketId: 'mkt_eu',
    tagIds: ['tag_detractor'],
  }),
  person('pp_riv_4', 'Daniel Okafor', 'cl_riverside_thames', {
    jobTitle: 'Asset Manager',
    ownerId: 'st_1',
    journeyStageId: 'js_contacted',
    leadershipLevelId: 'lvl_manager',
  }),
  person('pp_acme_7', 'Priya Nair', 'cl_acme_uk_digital', {
    jobTitle: 'Head of Digital',
    isMainContact: true,
    ownerId: 'st_9',
    journeyStageId: 'js_engaged',
    cadence: 'monthly',
    archetypeId: 'arc_internal',
    leadershipLevelId: 'lvl_head',
  }),
  person('pp_acme_8', 'Tom Reid', 'cl_acme_uk_bd', {
    jobTitle: 'Bid Director',
    isMainContact: true,
    ownerId: 'st_10',
    journeyStageId: 'js_advocate',
    cadence: 'monthly',
    archetypeId: 'arc_sector',
    leadershipLevelId: 'lvl_director',
    tagIds: ['tag_key'],
    connections: [{ stakeholderId: 'pp_acme_1', type: 'works_with' }],
  }),
  person('pp_acme_9', 'Sinead Walsh', 'cl_acme_eu_ireland', {
    jobTitle: 'Country Lead, Ireland',
    isMainContact: true,
    ownerId: 'st_10',
    journeyStageId: 'js_met',
    cadence: 'quarterly',
    archetypeId: 'arc_market',
    leadershipLevelId: 'lvl_director',
    marketId: 'mkt_ie',
    connections: [{ stakeholderId: 'pp_acme_1', type: 'introduced_by' }],
  }),
  person('pp_acme_10', 'Grace Lin', 'cl_acme_uk_digital', {
    jobTitle: 'Data Lead',
    ownerId: 'st_2',
    journeyStageId: 'js_contacted',
    leadershipLevelId: 'lvl_specialist',
    connections: [{ stakeholderId: 'pp_acme_7', type: 'reports_to' }],
  }),
  person('pp_acme_11', 'Marcus Webb', 'cl_acme_uk_finance', {
    jobTitle: 'Finance Director',
    ownerId: 'st_1',
    journeyStageId: 'js_identified',
    leadershipLevelId: 'lvl_director',
    roleHistory: [
      {
        clientId: 'cl_acme_uk_wfin',
        jobTitle: 'Head of Water Finance',
        until: '2026-08-31T00:00:00.000Z',
      },
    ],
  }),
];

// --- STAGE HISTORY (one path per person, oldest first) ---

const STAGE_PATHS: Record<string, Array<[string, string]>> = {
  pp_ng_1: [
    ['js_identified', '2026-09-01'],
    ['js_contacted', '2026-09-15'],
    ['js_met', '2026-10-06'],
    ['js_engaged', '2026-11-03'],
  ],
  pp_ng_2: [
    ['js_identified', '2026-10-01'],
    ['js_contacted', '2026-10-14'],
    ['js_met', '2026-11-10'],
  ],
  pp_ng_3: [
    ['js_identified', '2026-11-03'],
    ['js_contacted', '2026-11-24'],
  ],
  pp_hr_1: [
    ['js_identified', '2026-05-20'],
    ['js_contacted', '2026-06-10'],
    ['js_met', '2026-07-02'],
    ['js_engaged', '2026-09-01'],
    ['js_advocate', '2026-10-21'],
  ],
  pp_hr_2: [
    ['js_identified', '2026-09-20'],
    ['js_contacted', '2026-10-02'],
    ['js_met', '2026-10-16'],
    ['js_engaged', '2026-11-19'],
  ],
  pp_me_1: [
    ['js_identified', '2026-10-01'],
    ['js_contacted', '2026-10-08'],
    ['js_met', '2026-11-05'],
  ],
  pp_me_2: [['js_identified', '2026-11-06']],
  pp_riv_4: [
    ['js_identified', '2026-11-12'],
    ['js_contacted', '2026-11-25'],
  ],
  pp_acme_7: [
    ['js_identified', '2026-08-15'],
    ['js_contacted', '2026-09-02'],
    ['js_met', '2026-09-20'],
    ['js_engaged', '2026-10-28'],
  ],
  pp_acme_8: [
    ['js_identified', '2026-01-15'],
    ['js_contacted', '2026-02-01'],
    ['js_met', '2026-03-01'],
    ['js_engaged', '2026-05-01'],
    ['js_advocate', '2026-10-09'],
  ],
  pp_acme_9: [
    ['js_identified', '2026-10-05'],
    ['js_contacted', '2026-10-20'],
    ['js_met', '2026-11-13'],
  ],
  pp_acme_10: [
    ['js_identified', '2026-10-28'],
    ['js_contacted', '2026-11-18'],
  ],
  pp_acme_11: [['js_identified', '2026-09-05']],
};

export const EXTRA_STAGE_HISTORY: StageHistoryEntry[] = Object.entries(STAGE_PATHS).flatMap(
  ([stakeholderId, path]) =>
    path.map(([toStageId, date], i) => ({
      id: `stg_x_${stakeholderId}_${toStageId}`,
      stakeholderId,
      ...(i > 0 ? { fromStageId: path[i - 1][0] } : {}),
      toStageId,
      changedAt: at(date),
      changedBy: 'st_10',
    })),
);

// --- TOUCHPOINTS ---

const step = (text: string, dueDate: string, ownerId: string, completedOn?: string): NextStep => ({
  text,
  dueDate,
  ownerId,
  ...(completedOn ? { completedAt: at(completedOn) } : {}),
});

const tp = (
  id: string,
  date: string,
  typeId: string,
  clientId: string,
  subject: string,
  stakeholderIds: string[],
  internalAttendeeIds: string[],
  extra: Partial<Engagement> = {},
): Engagement => ({
  id,
  clientId,
  date,
  typeId,
  subject,
  notes: `${subject}. Notes kept factual and work-related.`,
  internalAttendeeIds,
  externalAttendeeNames: [],
  stakeholderIds,
  opportunityIds: [],
  stageChanges: [],
  links: [],
  createdAt: at(date),
  createdBy: internalAttendeeIds[0] ?? 'st_10',
  ...extra,
});

export const EXTRA_ENGAGEMENTS: Engagement[] = [
  tp(
    'tp_x1',
    '2026-09-15',
    'tpt_intro',
    'cl_northgate_highways',
    'Introduction at the regional infrastructure forum',
    ['pp_ng_1'],
    ['st_10'],
  ),
  tp(
    'tp_x2',
    '2026-10-06',
    'tpt_meeting',
    'cl_northgate_highways',
    'Highways resilience discussion',
    ['pp_ng_1'],
    ['st_10', 'st_3'],
    {
      nextStep: step('Share the junction redesign case study', '2026-10-20', 'st_10', '2026-10-18'),
    },
  ),
  tp(
    'tp_x3',
    '2026-11-03',
    'tpt_workshop',
    'cl_northgate_highways',
    'Network resilience workshop',
    ['pp_ng_1', 'pp_ng_2'],
    ['st_10', 'st_1'],
    {
      opportunityIds: ['opp_ng_corridor'],
      nextStep: step('Draft the scope for the corridor study', '2026-11-21', 'st_10'),
    },
  ),
  tp(
    'tp_x4',
    '2026-10-14',
    'tpt_call',
    'cl_northgate_policy',
    'Local plan evidence base',
    ['pp_ng_2'],
    ['st_1'],
  ),
  tp(
    'tp_x5',
    '2026-11-10',
    'tpt_meeting',
    'cl_northgate_policy',
    'Local plan workshop preparation',
    ['pp_ng_2'],
    ['st_1'],
    {
      nextStep: step('Send the workshop agenda', '2026-11-14', 'st_1', '2026-11-17'),
    },
  ),
  tp(
    'tp_x6',
    '2026-11-24',
    'tpt_intro',
    'cl_northgate',
    'Introduced to the Chief Executive',
    ['pp_ng_3', 'pp_ng_1'],
    ['st_10'],
    {
      nextStep: step('Book a follow-up with the CEO office', '2026-12-05', 'st_10'),
    },
  ),
  tp(
    'tp_x7',
    '2026-06-10',
    'tpt_intro',
    'cl_harbour',
    'Introduction via the rail conference',
    ['pp_hr_1'],
    ['st_9'],
  ),
  tp(
    'tp_x8',
    '2026-07-02',
    'tpt_meeting',
    'cl_harbour',
    'Programme priorities',
    ['pp_hr_1'],
    ['st_9'],
  ),
  tp(
    'tp_x9',
    '2026-09-01',
    'tpt_workshop',
    'cl_harbour',
    'Station masterplan workshop',
    ['pp_hr_1'],
    ['st_9', 'st_4'],
  ),
  tp(
    'tp_x10',
    '2026-10-02',
    'tpt_call',
    'cl_harbour',
    'Commercial framework call',
    ['pp_hr_2'],
    ['st_2'],
  ),
  tp(
    'tp_x11',
    '2026-10-16',
    'tpt_meeting',
    'cl_harbour',
    'Framework walkthrough',
    ['pp_hr_2', 'pp_hr_1'],
    ['st_2', 'st_9'],
  ),
  tp(
    'tp_x12',
    '2026-10-21',
    'tpt_intro',
    'cl_harbour',
    'Introduced to the board sponsor',
    ['pp_hr_1'],
    ['st_9'],
    {
      opportunityIds: ['opp_hr_stations'],
    },
  ),
  tp(
    'tp_x13',
    '2026-11-19',
    'tpt_workshop',
    'cl_harbour',
    'Bid strategy session',
    ['pp_hr_1', 'pp_hr_2'],
    ['st_9', 'st_2'],
    {
      opportunityIds: ['opp_hr_stations'],
      nextStep: step('Circulate the win themes', '2026-11-26', 'st_2'),
    },
  ),
  tp(
    'tp_x14',
    '2026-10-08',
    'tpt_email',
    'cl_meridian_offshore',
    'Offshore consenting question',
    ['pp_me_1'],
    ['st_3'],
  ),
  tp(
    'tp_x15',
    '2026-11-05',
    'tpt_meeting',
    'cl_meridian_offshore',
    'Consenting strategy meeting',
    ['pp_me_1'],
    ['st_3'],
    {
      nextStep: step('Send the consenting programme note', '2026-11-12', 'st_3', '2026-11-11'),
    },
  ),
  tp(
    'tp_x16',
    '2026-11-25',
    'tpt_call',
    'cl_riverside_thames',
    'Asset survey introduction call',
    ['pp_riv_4'],
    ['st_1'],
  ),
  tp(
    'tp_x17',
    '2026-09-02',
    'tpt_call',
    'cl_acme_uk_digital',
    'Digital twin collaboration',
    ['pp_acme_7'],
    ['st_9'],
  ),
  tp(
    'tp_x18',
    '2026-09-20',
    'tpt_meeting',
    'cl_acme_uk_digital',
    'Data platform roadmap',
    ['pp_acme_7'],
    ['st_9', 'st_4'],
  ),
  tp(
    'tp_x19',
    '2026-10-28',
    'tpt_workshop',
    'cl_acme_uk_digital',
    'Joint data offer workshop',
    ['pp_acme_7', 'pp_acme_10'],
    ['st_9', 'st_2'],
    {
      nextStep: step('Write the joint data offer one-pager', '2026-11-15', 'st_9'),
    },
  ),
  tp(
    'tp_x20',
    '2026-10-09',
    'tpt_meeting',
    'cl_acme_uk_bd',
    'Pipeline review with the Bid Director',
    ['pp_acme_8'],
    ['st_10'],
    {
      opportunityIds: ['opp_acme_bid'],
    },
  ),
  tp(
    'tp_x21',
    '2026-11-26',
    'tpt_followup',
    'cl_acme_uk_bd',
    'Bid review follow-up',
    ['pp_acme_8', 'pp_acme_1'],
    ['st_10'],
    {
      nextStep: step('Confirm the bid team', '2026-12-03', 'st_10'),
    },
  ),
  tp(
    'tp_x22',
    '2026-10-20',
    'tpt_intro',
    'cl_acme_eu_ireland',
    'Introduced to the Ireland country lead',
    ['pp_acme_9'],
    ['st_10'],
  ),
  tp(
    'tp_x23',
    '2026-11-13',
    'tpt_meeting',
    'cl_acme_eu_ireland',
    'Ireland water opportunities',
    ['pp_acme_9'],
    ['st_10', 'st_1'],
  ),
  tp(
    'tp_x24',
    '2026-11-18',
    'tpt_email',
    'cl_acme_uk_digital',
    'Introduction to the data lead',
    ['pp_acme_10'],
    ['st_2'],
  ),
  tp(
    'tp_x25',
    '2026-11-23',
    'tpt_call',
    'cl_riverside_flood',
    'Programme check-in',
    ['pp_riv_1'],
    ['st_9'],
  ),
  tp(
    'tp_x26',
    '2026-11-26',
    'tpt_meeting',
    'cl_acme_uk_water',
    'Flood resilience bid planning',
    ['pp_acme_2'],
    ['st_9'],
    {
      nextStep: step('Share the bid outline with Robin', '2026-12-10', 'st_9'),
    },
  ),
];

// --- SCORES ---

const influence = (d: number, r: number, p: number, a: number): Record<string, number> => ({
  f_decision: d,
  f_reach: r,
  f_pipeline: p,
  f_advocacy: a,
});

export type ScoreInput = {
  subject: ScoreSubject;
  subjectId: string;
  date: string;
  input: { values: Record<string, number>; factorValues: Record<string, number> };
};

const personScore = (
  subjectId: string,
  date: string,
  rel: number,
  imp: number,
  f: [number, number, number, number],
): ScoreInput => ({
  subject: 'stakeholder',
  subjectId,
  date,
  input: { values: { dim_relationship: rel, dim_importance: imp }, factorValues: influence(...f) },
});

export const EXTRA_SCORE_INPUTS: ScoreInput[] = [
  personScore('pp_ng_1', '2026-11-04', 3, 4, [4, 4, 4, 3]),
  personScore('pp_ng_2', '2026-11-11', 2, 3, [3, 2, 3, 2]),
  personScore('pp_ng_3', '2026-11-25', 1, 5, [5, 5, 3, 2]),
  personScore('pp_hr_1', '2026-07-03', 3, 5, [5, 4, 4, 3]),
  personScore('pp_hr_1', '2026-10-22', 5, 5, [5, 4, 5, 5]),
  personScore('pp_hr_2', '2026-11-20', 3, 3, [3, 3, 4, 3]),
  personScore('pp_me_1', '2026-11-06', 2, 4, [3, 3, 4, 2]),
  personScore('pp_me_2', '2026-11-07', 1, 3, [4, 3, 2, 1]),
  personScore('pp_acme_7', '2026-10-29', 4, 4, [4, 3, 4, 4]),
  personScore('pp_acme_8', '2026-10-10', 5, 5, [4, 5, 5, 5]),
  personScore('pp_acme_9', '2026-11-14', 3, 4, [4, 4, 3, 3]),
  {
    subject: 'organisation',
    subjectId: 'cl_northgate',
    date: '2026-11-04',
    input: { values: { dim_account: 4 }, factorValues: {} },
  },
  {
    subject: 'organisation',
    subjectId: 'cl_harbour',
    date: '2026-10-22',
    input: { values: { dim_account: 5 }, factorValues: {} },
  },
  {
    subject: 'organisation',
    subjectId: 'cl_meridian',
    date: '2026-11-06',
    input: { values: { dim_account: 3 }, factorValues: {} },
  },
];

// --- OPPORTUNITIES ---

const opportunity = (id: string, name: string, extra: Partial<Opportunity>): Opportunity => ({
  id,
  name,
  stageId: 'os_target',
  strategicValue: 'medium',
  stakeholderIds: [],
  projectIds: [],
  tagIds: [],
  createdAt: SEED_TIME,
  createdBy: 'st_10',
  updatedAt: SEED_TIME,
  ...extra,
});

export const EXTRA_OPPORTUNITIES: Opportunity[] = [
  opportunity('opp_ng_corridor', 'Corridor resilience study', {
    clientId: 'cl_northgate_highways',
    stageId: 'os_active',
    strategicValue: 'high',
    valueScore: 4,
    estimatedValue: 180000,
    stakeholderIds: ['pp_ng_1', 'pp_ng_2'],
    involvedAt: '2026-11-03',
    leadStaffId: 'st_10',
    externalRef: 'CRM-11730',
    marketId: 'mkt_uk',
    tagIds: ['tag_key_opp'],
    notes: 'Scope likely to include three junctions and a drainage review.',
    createdAt: at('2026-10-07'),
  }),
  opportunity('opp_ng_localplan', 'Local plan evidence support', {
    clientId: 'cl_northgate_policy',
    stageId: 'os_emerging',
    valueScore: 3,
    estimatedValue: 45000,
    stakeholderIds: ['pp_ng_2'],
    leadStaffId: 'st_1',
    nextStep: { text: 'Confirm the brief with Omar', dueDate: '2026-11-20', ownerId: 'st_1' },
    createdAt: at('2026-11-11'),
  }),
  opportunity('opp_hr_stations', 'Station accessibility programme', {
    clientId: 'cl_harbour',
    stageId: 'os_pursued',
    strategicValue: 'high',
    valueScore: 5,
    estimatedValue: 320000,
    stakeholderIds: ['pp_hr_1', 'pp_hr_2'],
    involvedAt: '2026-10-21',
    leadStaffId: 'st_9',
    externalRef: 'CRM-11502',
    tagIds: ['tag_key_opp'],
    createdAt: at('2026-10-21'),
  }),
  opportunity('opp_me_consent', 'Offshore consenting advisory', {
    clientId: 'cl_meridian_offshore',
    stageId: 'os_target',
    valueScore: 3,
    estimatedValue: 90000,
    stakeholderIds: ['pp_me_1'],
    leadStaffId: 'st_3',
    marketId: 'mkt_eu',
    createdAt: at('2026-11-06'),
  }),
  opportunity('opp_acme_data', 'Joint data and digital offer', {
    clientId: 'cl_acme_uk_digital',
    stageId: 'os_emerging',
    strategicValue: 'high',
    valueScore: 4,
    estimatedValue: 120000,
    stakeholderIds: ['pp_acme_7', 'pp_acme_10'],
    involvedAt: '2026-10-28',
    leadStaffId: 'st_9',
    createdAt: at('2026-10-29'),
  }),
  opportunity('opp_acme_ie', 'Ireland water framework', {
    clientId: 'cl_acme_eu_ireland',
    stageId: 'os_target',
    valueScore: 3,
    estimatedValue: 150000,
    stakeholderIds: ['pp_acme_9'],
    leadStaffId: 'st_10',
    marketId: 'mkt_ie',
    createdAt: at('2026-11-14'),
  }),
  opportunity('opp_riv_mapping', 'Thames flood mapping, phase 1', {
    clientId: 'cl_riverside_thames',
    stageId: 'os_won',
    valueScore: 3,
    estimatedValue: 60000,
    stakeholderIds: ['pp_riv_2', 'pp_riv_1'],
    involvedAt: '2026-10-16',
    leadStaffId: 'st_1',
    createdAt: at('2026-10-01'),
  }),
];
