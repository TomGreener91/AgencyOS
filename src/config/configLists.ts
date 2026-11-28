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
  { value: 'project', label: 'Projects' },
  { value: 'touchpoint', label: 'Touchpoints' },
];

/** Structural registry of every admin-managed list; values themselves live in Firestore. */
export const CONFIG_LISTS: Record<ConfigListKey, ConfigListDefinition> = {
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
  relationshipLevels: defineConfigList({
    key: 'relationshipLevels',
    label: 'Relationship levels',
    area: 'CRM',
    description:
      'How well we know a person or organisation, from 0 to 5. Name each level, or leave it blank to show the number.',
    ordered: true,
    fixed: true,
    fields: { description: true },
    attrs: [],
  }),
  importanceLevels: defineConfigList({
    key: 'importanceLevels',
    label: 'Importance levels',
    area: 'CRM',
    description:
      'How much a person or organisation matters to us, from 0 to 5. Name each level, or leave it blank to show the number.',
    ordered: true,
    fixed: true,
    fields: { description: true },
    attrs: [],
  }),
  leadTypes: defineConfigList({
    key: 'leadTypes',
    label: 'Lead types',
    area: 'CRM',
    description: 'How a project at Lead status came about, for example Lead or Pursuit.',
    ordered: true,
    fields: { description: true },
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
    nameMaxLength: 20,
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
