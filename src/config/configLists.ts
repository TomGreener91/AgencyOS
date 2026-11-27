import type {
  ConfigListDefinition,
  ConfigListKey,
  ConfigOption,
  TaggableEntity,
} from '@/types/config';

const defineConfigList = (definition: ConfigListDefinition): ConfigListDefinition => definition;

const TAGGABLE_ENTITY_OPTIONS: Array<ConfigOption & { value: TaggableEntity }> = [
  { value: 'stakeholder', label: 'People' },
  { value: 'organisation', label: 'Organisations' },
  { value: 'opportunity', label: 'Opportunities' },
  { value: 'touchpoint', label: 'Touchpoints' },
];

/** Structural registry of every admin-managed list; values themselves live in Firestore. */
export const CONFIG_LISTS: Record<ConfigListKey, ConfigListDefinition> = {
  organisationUnitTypes: defineConfigList({
    key: 'organisationUnitTypes',
    label: 'Organisation unit types',
    area: 'CRM',
    description:
      'Labels for levels in the organisation tree, such as Group, Company or Department.',
    ordered: true,
    fields: { icon: true, description: true },
    attrs: [],
  }),
  markets: defineConfigList({
    key: 'markets',
    label: 'Markets',
    area: 'CRM',
    ordered: false,
    fields: { description: true },
    attrs: [],
  }),
  archetypes: defineConfigList({
    key: 'archetypes',
    label: 'Archetypes',
    area: 'CRM',
    description: 'Stakeholder archetypes used to group people by the role they play.',
    ordered: false,
    fields: { description: true },
    attrs: [],
  }),
  leadershipLevels: defineConfigList({
    key: 'leadershipLevels',
    label: 'Leadership levels',
    area: 'CRM',
    ordered: true,
    fields: { description: true },
    attrs: [],
  }),
  touchpointTypes: defineConfigList({
    key: 'touchpointTypes',
    label: 'Touchpoint types',
    area: 'CRM',
    ordered: true,
    fields: { color: true, icon: true, description: true },
    attrs: [
      {
        key: 'countsAsIntroduction',
        label: 'Counts as an introduction',
        type: 'boolean',
        default: false,
      },
      { key: 'countsAsMeeting', label: 'Counts as a meeting', type: 'boolean', default: false },
    ],
  }),
  journeyStages: defineConfigList({
    key: 'journeyStages',
    label: 'Journey stages',
    area: 'CRM',
    description: 'The relationship ladder; the order defines the funnel.',
    ordered: true,
    fields: { color: true, description: true },
    attrs: [],
  }),
  opportunityStages: defineConfigList({
    key: 'opportunityStages',
    label: 'Opportunity stages',
    area: 'CRM',
    ordered: true,
    fields: { color: true, description: true },
    categories: [
      { value: 'open', label: 'Open' },
      { value: 'won', label: 'Won' },
      { value: 'lost', label: 'Lost' },
    ],
    attrs: [],
  }),
  playbookSections: defineConfigList({
    key: 'playbookSections',
    label: 'Playbook sections',
    area: 'CRM',
    description: 'Prompts shown on each person’s playbook; the description is used as help text.',
    ordered: true,
    fields: { description: true },
    attrs: [],
  }),
  tagGroups: defineConfigList({
    key: 'tagGroups',
    label: 'Tag groups',
    area: 'Shared',
    ordered: true,
    fields: { description: true },
    attrs: [
      {
        key: 'selection',
        label: 'Selection',
        type: 'select',
        options: [
          { value: 'multi', label: 'Pick many' },
          { value: 'single', label: 'Pick one' },
        ],
        default: 'multi',
      },
      {
        key: 'appliesTo',
        label: 'Applies to',
        type: 'multiselect',
        options: TAGGABLE_ENTITY_OPTIONS,
        default: TAGGABLE_ENTITY_OPTIONS.map((o) => o.value),
      },
    ],
  }),
  tags: defineConfigList({
    key: 'tags',
    label: 'Tags',
    area: 'Shared',
    ordered: true,
    fields: { color: true, icon: true, description: true },
    parent: { list: 'tagGroups', label: 'Group', required: true },
    attrs: [
      {
        key: 'featured',
        label: 'Featured (show as icon in lists)',
        type: 'boolean',
        default: false,
      },
      {
        key: 'alertLevel',
        label: 'Alert',
        type: 'select',
        options: [
          { value: 'none', label: 'None' },
          { value: 'info', label: 'Info' },
          { value: 'warning', label: 'Warning' },
          { value: 'danger', label: 'Danger (needs acknowledgement)' },
        ],
        default: 'none',
      },
      { key: 'alertMessage', label: 'Alert message', type: 'text' },
    ],
  }),
};

export const CONFIG_LIST_KEYS = Object.keys(CONFIG_LISTS) as ConfigListKey[];

/**
 * Returns the registry definition for a config list key.
 */
export const getConfigListDefinition = (key: ConfigListKey): ConfigListDefinition =>
  CONFIG_LISTS[key];
