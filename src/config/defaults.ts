import type { CrmSettings } from '@/types/config';

/** CRM behaviour defaults; fixed for now (no Settings tab), kept in one place so they can become configurable later. */
export const DEFAULT_CRM_SETTINGS: CrmSettings = {
  inactiveAfterDays: 60,
  externalRefLabel: 'CRM ID',
  organisationLabel: 'Organisation',
};

/** The six values every relationship and importance level scale has. */
export const LEVEL_VALUES = [0, 1, 2, 3, 4, 5] as const;

/** Influence map quadrant names, in order: top-left, top-right, bottom-left, bottom-right (importance across, relationship up). */
export const INFLUENCE_QUADRANTS = ['Keep warm', 'Maintain', 'Monitor', 'Prioritise'] as const;
