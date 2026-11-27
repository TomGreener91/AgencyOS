import type { UiColor } from '@/components/shared/ui/uiColors';
import type { IconKey } from '@/constants/icons';
import type { ScoringModel } from '@/types/scoring';

export type ConfigListKey =
  | 'organisationUnitTypes'
  | 'markets'
  | 'archetypes'
  | 'leadershipLevels'
  | 'touchpointTypes'
  | 'journeyStages'
  | 'opportunityStages'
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
  fields: { color?: boolean; icon?: boolean; description?: boolean };
  parent?: { list: ConfigListKey; label: string; required: boolean };
  categories?: ConfigOption[];
  attrs: ConfigAttrDefinition[];
};

export type TaggableEntity = 'stakeholder' | 'organisation' | 'opportunity' | 'touchpoint';

export type TagAlertLevel = 'none' | 'info' | 'warning' | 'danger';

export type CrmSettings = {
  inactiveAfterDays: number;
  rescoreAfterDays: number;
  externalRefLabel: string;
  organisationLabel: string;
};

export type SettingsDocs = {
  crm: CrmSettings;
  scoringModel: ScoringModel;
};

export type SettingsDocKey = keyof SettingsDocs;
