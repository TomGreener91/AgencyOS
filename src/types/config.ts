import type { UiColor } from '@/components/shared/ui/uiColors';
import type { IconKey } from '@/constants/icons';

export type ConfigListKey =
  | 'markets'
  | 'archetypes'
  | 'leadershipLevels'
  | 'touchpointTypes'
  | 'relationshipLevels'
  | 'importanceLevels'
  | 'leadTypes'
  | 'playbookSections'
  | 'tagGroups'
  | 'tags';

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
  area: 'CRM' | 'Shared';
  description?: string;
  ordered: boolean;
  /** A fixed set of values (e.g. levels 0–5): names can be edited, but values can't be added, removed or reordered. */
  fixed?: boolean;
  nameMaxLength?: number;
  fields: { color?: boolean; icon?: boolean; description?: boolean };
  parent?: { list: ConfigListKey; label: string; required: boolean };
  categories?: ConfigOption[];
  attrs: ConfigAttrDefinition[];
};

export type TaggableEntity = 'stakeholder' | 'organisation' | 'project' | 'touchpoint';

export type TagAlertLevel = 'none' | 'info' | 'warning' | 'danger';

export type CrmSettings = {
  inactiveAfterDays: number;
  externalRefLabel: string;
  organisationLabel: string;
};
