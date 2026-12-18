import { describe, expect, it } from 'vitest';
import { CRM_COMMERCIAL_FEATURE_KEYS } from '@/constants/features';
import {
  crmNeedsProjects,
  isDisabledByParent,
  isFeatureEnabled,
  normalizeFeatureOverrides,
} from './features';

describe('features helpers', () => {
  it('defaults every feature to enabled when overrides are empty', () => {
    expect(isFeatureEnabled({}, 'pages.crm')).toBe(true);
    expect(isFeatureEnabled({}, 'crm.people.revenueMetric')).toBe(true);
    expect(crmNeedsProjects({})).toBe(true);
  });

  it('disables a single metric without affecting sibling metrics', () => {
    const overrides = { 'crm.people.revenueMetric': false };
    expect(isFeatureEnabled(overrides, 'crm.people.revenueMetric')).toBe(false);
    expect(isFeatureEnabled(overrides, 'crm.people.openPipelineMetric')).toBe(true);
    expect(isFeatureEnabled(overrides, 'crm.tabs.people')).toBe(true);
  });

  it('cascades parent page and tab toggles down to descendant elements', () => {
    const crmOff = { 'pages.crm': false };
    expect(isFeatureEnabled(crmOff, 'crm.tabs.people')).toBe(false);
    expect(isFeatureEnabled(crmOff, 'crm.people.revenueMetric')).toBe(false);
    expect(isDisabledByParent(crmOff, 'crm.people.revenueMetric')).toBe(true);
    expect(isDisabledByParent(crmOff, 'pages.crm')).toBe(false);

    const insightsOff = { 'crm.tabs.insights': false };
    expect(isFeatureEnabled(insightsOff, 'crm.insights.pipeline')).toBe(false);
    expect(isFeatureEnabled(insightsOff, 'crm.insights.overview.peopleMetric')).toBe(false);
    expect(isFeatureEnabled(insightsOff, 'crm.tabs.people')).toBe(true);
  });

  it('normalizes overrides by stripping unknown keys and true values', () => {
    expect(
      normalizeFeatureOverrides({
        'crm.people.revenueMetric': false,
        'crm.people.openPipelineMetric': true,
        'unknown.key': false,
      }),
    ).toEqual({ 'crm.people.revenueMetric': false });
  });

  it('detects when CRM no longer needs project records', () => {
    const commercialOff = Object.fromEntries(CRM_COMMERCIAL_FEATURE_KEYS.map((k) => [k, false]));
    expect(crmNeedsProjects(commercialOff)).toBe(false);
    expect(crmNeedsProjects({ ...commercialOff, 'crm.people.projectsCard': true })).toBe(true);
  });
});
