import type {
  ConfigListDefinition,
  ConfigListKey,
  ConfigOption,
  CustomFieldDefinition,
  SystemListKey,
  TaggableEntity,
} from '@/types/config';

const defineConfigList = (definition: ConfigListDefinition): ConfigListDefinition => definition;

const TAGGABLE_ENTITY_OPTIONS: Array<ConfigOption & { value: TaggableEntity }> = [
  { value: 'stakeholder', label: 'People' },
  { value: 'organisation', label: 'Organisations' },
  { value: 'project', label: 'Projects' },
  { value: 'touchpoint', label: 'Touchpoints' },
];

/** Labels for the record types fields and tags can apply to. */
export const RECORD_TYPE_OPTIONS = TAGGABLE_ENTITY_OPTIONS;

/** Registry of the system fields (lists the app's logic depends on); values themselves live in Firestore. */
export const CONFIG_LISTS: Record<SystemListKey, ConfigListDefinition> = {
  touchpointTypes: defineConfigList({
    key: 'touchpointTypes',
    label: 'Touchpoint types',
    area: 'System',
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
    area: 'System',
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
    area: 'System',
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
    area: 'System',
    description: 'How a project at Lead status came about, for example Lead or Pursuit.',
    ordered: true,
    fields: { description: true },
    attrs: [],
  }),
  playbookSections: defineConfigList({
    key: 'playbookSections',
    label: 'Playbook sections',
    area: 'System',
    description: 'Prompts shown on each person’s playbook; the description is used as help text.',
    ordered: true,
    fields: { description: true },
    attrs: [],
  }),
  tagGroups: defineConfigList({
    key: 'tagGroups',
    label: 'Tag groups',
    area: 'System',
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
    area: 'System',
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

export const CONFIG_LIST_KEYS = Object.keys(CONFIG_LISTS) as SystemListKey[];

const RECORD_LABELS = Object.fromEntries(TAGGABLE_ENTITY_OPTIONS.map((o) => [o.value, o.label]));

/**
 * Builds the list definition for a custom field's values, so they are edited like any other list.
 */
export const customFieldListDefinition = (field: CustomFieldDefinition): ConfigListDefinition => ({
  key: `cf_${field.id}`,
  label: field.name,
  area: 'Custom',
  description: `${field.kind === 'multi' ? 'Pick any' : 'Pick one'} · applies to ${field.appliesTo
    .map((t) => RECORD_LABELS[t] ?? t)
    .join(', ')
    .toLowerCase()}`,
  ordered: true,
  fields: { color: true, icon: true, description: true },
  attrs: [],
});

/**
 * Returns the registry definition for a config list key.
 */
export const getConfigListDefinition = (
  key: ConfigListKey,
  customFields: CustomFieldDefinition[] = [],
): ConfigListDefinition => {
  if (key in CONFIG_LISTS) return CONFIG_LISTS[key as SystemListKey];
  const field = customFields.find((f) => `cf_${f.id}` === key);
  return field
    ? customFieldListDefinition(field)
    : { key, label: 'Unknown field', area: 'Custom', ordered: true, fields: {}, attrs: [] };
};
