import type { IconKey } from '@/constants/icons';
import type { PermissionId } from '@/types';

export type CrmNavItem = {
  routeName: string;
  label: string;
  icon: IconKey;
  permission: PermissionId;
};

/** CRM sub-navigation tabs, in display order. */
export const CRM_NAV: CrmNavItem[] = [
  { routeName: 'crm-insights', label: 'Insights', icon: 'trending-up', permission: 'crm' },
  { routeName: 'crm-people', label: 'People', icon: 'users', permission: 'crm' },
  { routeName: 'crm-organisations', label: 'Organisations', icon: 'building-2', permission: 'crm' },
  {
    routeName: 'crm-opportunities',
    label: 'Opportunities',
    icon: 'target',
    permission: 'crm',
  },
  {
    routeName: 'crm-touchpoints',
    label: 'Touchpoints',
    icon: 'message-square',
    permission: 'engagements',
  },
];
