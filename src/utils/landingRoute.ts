// Pure routing helpers for choosing safe post-login landing pages and CRM default tabs.
import type { FeatureKey } from '@/constants/features';
import type { PermissionId } from '@/types';

export type RouteMetaCheck = {
  name?: string | symbol | null;
  meta?: {
    permission?: PermissionId;
    feature?: FeatureKey;
    public?: boolean;
  };
};

const CRM_DEFAULT_TAB_ORDER: ReadonlyArray<{ name: string; feature: FeatureKey }> = [
  { name: 'crm-people', feature: 'crm.tabs.people' },
  { name: 'crm-organisations', feature: 'crm.tabs.organisations' },
  { name: 'crm-insights', feature: 'crm.tabs.insights' },
  { name: 'crm-touchpoints', feature: 'crm.tabs.touchpoints' },
  { name: 'crm-actions', feature: 'crm.tabs.actions' },
];

/** Always returns My Data as the default landing page since every signed-in staff member can view it. */
export const resolveLandingRoute = (): { name: 'my-data' } => ({ name: 'my-data' });

/** Returns the first enabled CRM tab route name, or null if every CRM tab is turned off. */
export const resolveDefaultCrmRoute = (
  isFeatureEnabled: (key: FeatureKey) => boolean,
): { name: string } | null => {
  const match = CRM_DEFAULT_TAB_ORDER.find((tab) => isFeatureEnabled(tab.feature));
  return match ? { name: match.name } : null;
};

/** Checks that a redirect query string is a safe in-app relative path. */
export const parseSafeRedirect = (raw: unknown): string | null =>
  typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : null;

/** Verifies whether a resolved route target is accessible to the active user (permission + feature toggle). */
export const canVisitResolvedRoute = (
  resolved: RouteMetaCheck,
  hasAccess: (pageId: PermissionId) => boolean,
  isFeatureEnabled: (key: FeatureKey) => boolean,
): boolean => {
  if (resolved.name === 'login' || resolved.name === 'access-denied') return false;
  const permission = resolved.meta?.permission;
  if (permission && !hasAccess(permission)) return false;
  const feature = resolved.meta?.feature;
  if (feature && !isFeatureEnabled(feature)) return false;
  return true;
};
