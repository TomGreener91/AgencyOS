// Pure helpers for evaluating global runtime feature toggles shared by the browser and API.
import {
  CRM_COMMERCIAL_FEATURE_KEYS,
  FEATURE_DEFINITIONS,
  type FeatureDefinition,
  type FeatureKey,
  type FeatureOverrides,
} from '@/constants/features';

const DEFINITION_BY_KEY = new Map<FeatureKey, FeatureDefinition>(
  FEATURE_DEFINITIONS.map((def) => [def.key, def as FeatureDefinition]),
);

const KNOWN_KEY_SET = new Set<string>(DEFINITION_BY_KEY.keys());

/** Returns whether a feature key is enabled, walking its parent hierarchy so turning off a page or tab cascades down. */
export const isFeatureEnabled = (overrides: FeatureOverrides, key: FeatureKey): boolean => {
  let cursor: FeatureKey | undefined = key;
  const visited = new Set<FeatureKey>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    if (overrides[cursor] === false) return false;
    cursor = DEFINITION_BY_KEY.get(cursor)?.parent;
  }
  return true;
};

/** Returns whether a feature's parent chain disables it, regardless of its own flag. */
export const isDisabledByParent = (overrides: FeatureOverrides, key: FeatureKey): boolean => {
  const parent = DEFINITION_BY_KEY.get(key)?.parent;
  return parent ? !isFeatureEnabled(overrides, parent) : false;
};

/** Strips unknown keys and `true` entries so only explicit `false` overrides are stored. */
export const normalizeFeatureOverrides = (raw: Record<string, unknown>): FeatureOverrides => {
  const clean: FeatureOverrides = {};
  for (const [key, value] of Object.entries(raw)) {
    if (KNOWN_KEY_SET.has(key) && value === false) {
      clean[key as FeatureKey] = false;
    }
  }
  return clean;
};

/** Whether any CRM feature that reads project, pipeline or revenue data is currently enabled. */
export const crmNeedsProjects = (overrides: FeatureOverrides): boolean =>
  CRM_COMMERCIAL_FEATURE_KEYS.some((key) => isFeatureEnabled(overrides, key));
