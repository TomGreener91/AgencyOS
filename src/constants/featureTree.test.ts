import { describe, expect, it } from 'vitest';
import { FEATURE_KEYS } from '@/constants/features';
import { FEATURE_PAGES, pageChildKeys } from '@/constants/featureTree';

describe('FEATURE_PAGES hierarchy', () => {
  it('places every defined FeatureKey into the 3-tier Page → Section → Item tree without duplicates', () => {
    const listed = FEATURE_PAGES.flatMap((page) => [
      ...(page.toggleKey ? [page.toggleKey] : []),
      ...pageChildKeys(page),
    ]);

    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual([...FEATURE_KEYS].sort());
  });
});
