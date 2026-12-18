import type { FeatureKey } from '@/constants/features';
import type { IconKey } from '@/constants/icons';
import type { PermissionId } from '@/types';

export type CrmNavItem = {
  routeName: string;
  label: string;
  icon: IconKey;
  permission: PermissionId;
  feature: FeatureKey;
};

/** CRM sub-navigation tabs, in display order. */
export const CRM_NAV: CrmNavItem[] = [
  {
    routeName: 'crm-insights',
    label: 'Insights',
    icon: 'trending-up',
    permission: 'crm',
    feature: 'crm.tabs.insights',
  },
  {
    routeName: 'crm-people',
    label: 'People',
    icon: 'users',
    permission: 'crm',
    feature: 'crm.tabs.people',
  },
  {
    routeName: 'crm-organisations',
    label: 'Organisations',
    icon: 'building-2',
    permission: 'crm',
    feature: 'crm.tabs.organisations',
  },
  {
    routeName: 'crm-touchpoints',
    label: 'Touchpoints',
    icon: 'message-square',
    permission: 'crm',
    feature: 'crm.tabs.touchpoints',
  },
  {
    routeName: 'crm-actions',
    label: 'Actions',
    icon: 'circle-check',
    permission: 'crm',
    feature: 'crm.tabs.actions',
  },
];
