import type { CrmSettings } from '@/types/config';

/** Engine fallbacks used until a workspace saves its own CRM settings. */
export const DEFAULT_CRM_SETTINGS: CrmSettings = {
  inactiveAfterDays: 60,
  rescoreAfterDays: 30,
  externalRefLabel: 'CRM ID',
  organisationLabel: 'Organisation',
};
