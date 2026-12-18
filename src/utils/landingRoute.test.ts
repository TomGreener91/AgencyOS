import { describe, expect, it } from 'vitest';
import {
  canVisitResolvedRoute,
  parseSafeRedirect,
  resolveDefaultCrmRoute,
  resolveLandingRoute,
} from './landingRoute';

describe('landingRoute helpers', () => {
  it('always lands on my-data by default', () => {
    expect(resolveLandingRoute()).toEqual({ name: 'my-data' });
  });

  it('picks the first enabled CRM tab', () => {
    expect(resolveDefaultCrmRoute(() => true)).toEqual({ name: 'crm-people' });
    expect(resolveDefaultCrmRoute((key) => key !== 'crm.tabs.people')).toEqual({
      name: 'crm-organisations',
    });
    expect(resolveDefaultCrmRoute(() => false)).toBeNull();
  });

  it('accepts only relative in-app redirect paths', () => {
    expect(parseSafeRedirect('/crm/people')).toBe('/crm/people');
    expect(parseSafeRedirect('//evil.example')).toBeNull();
    expect(parseSafeRedirect('https://evil.example')).toBeNull();
    expect(parseSafeRedirect(undefined)).toBeNull();
  });

  it('rejects redirect targets blocked by permission, feature toggle, or system routes', () => {
    const allowCrmOnly = (page: string) => page === 'crm' || page === 'my_data';
    const allFeatures = () => true;

    expect(
      canVisitResolvedRoute(
        { name: 'dashboard', meta: { permission: 'dashboard', feature: 'pages.dashboard' } },
        allowCrmOnly,
        allFeatures,
      ),
    ).toBe(false);

    expect(
      canVisitResolvedRoute(
        { name: 'crm-people', meta: { permission: 'crm', feature: 'crm.tabs.people' } },
        allowCrmOnly,
        allFeatures,
      ),
    ).toBe(true);

    expect(
      canVisitResolvedRoute(
        { name: 'crm-people', meta: { permission: 'crm', feature: 'crm.tabs.people' } },
        allowCrmOnly,
        (key) => key !== 'crm.tabs.people',
      ),
    ).toBe(false);

    expect(canVisitResolvedRoute({ name: 'access-denied' }, allowCrmOnly, allFeatures)).toBe(false);
    expect(canVisitResolvedRoute({ name: 'login' }, allowCrmOnly, allFeatures)).toBe(false);
  });
});
