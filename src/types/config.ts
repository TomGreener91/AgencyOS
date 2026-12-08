import type { UiColor } from '@/components/shared/ui/uiColors';
import type { IconKey } from '@/constants/icons';

/** Lists the app's logic depends on: they always exist, but their values are editable. */
export type SystemListKey =
  | 'touchpointTypes'
  | 'relationshipLevels'
  | 'importanceLevels'
  | 'playbookSections'
  | 'tagGroups'
  | 'tags';

/** The in-memory list key for a custom field's options (stored on the field's own document). */
export type CustomFieldListKey = `cf_${string}`;

export type ConfigListKey = SystemListKey | CustomFieldListKey;

export type ConfigAttrValue = string | number | boolean | string[];

export type ConfigItem = {
  id: string;
  name: string;
  order: number;
  archived?: boolean;
  description?: string;
  color?: UiColor;
  icon?: IconKey;
  parentId?: string;
  category?: string;
  attrs?: Record<string, ConfigAttrValue>;
};

export type ConfigAttrType = 'text' | 'number' | 'boolean' | 'select' | 'multiselect';

export type ConfigOption = { value: string; label: string };

export type ConfigAttrDefinition = {
  key: string;
  label: string;
  type: ConfigAttrType;
  options?: ConfigOption[];
  default?: ConfigAttrValue;
};

export type ConfigListDefinition = {
  key: ConfigListKey;
  label: string;
  area: 'System' | 'Custom';
  description?: string;
  ordered: boolean;
  /** A fixed set of values (e.g. levels 0–5): names can be edited, but values can't be added, removed or reordered. */
  fixed?: boolean;
  nameMaxLength?: number;
  /** shortCode: items can show a 1–3 letter code (stored in `attrs.shortCode`) on chips instead of their icon. */
  fields: { color?: boolean; icon?: boolean; shortCode?: boolean; description?: boolean };
  parent?: { list: ConfigListKey; label: string; required: boolean };
  categories?: ConfigOption[];
  attrs: ConfigAttrDefinition[];
};

export type TaggableEntity = 'person' | 'organisation' | 'project' | 'touchpoint';

/** A field an admin adds to people, organisations, projects or touchpoints, with its own list of values. */
export type CustomFieldDefinition = {
  id: string;
  name: string;
  kind: 'single' | 'multi';
  appliesTo: TaggableEntity[];
  required?: boolean;
  filterable?: boolean;
  showOnCards?: boolean;
  reportable?: boolean;
  /** Organisations only: sub-units use the nearest ancestor's answer when they have none. */
  inheritInTree?: boolean;
  order: number;
  archived?: boolean;
  /** The values people can pick, edited like any other admin list. */
  options?: ConfigItem[];
};

/** Answers to custom fields on a record, by field id; single-choice fields hold one value. */
export type CustomFieldValues = Record<string, string[]>;

export type TagAlertLevel = 'none' | 'info' | 'warning' | 'danger';

export type CrmSettings = {
  inactiveAfterDays: number;
  organisationLabel: string;
};
