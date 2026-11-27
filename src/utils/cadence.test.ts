import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import type { Stakeholder } from '@/types';
import { contactWindowDays, isInactive, isOverdue, recencyRatio } from '@/utils/cadence';

const settings = DEFAULT_CRM_SETTINGS;
const now = new Date(2026, 10, 27, 10, 0);
const person = (extra: Partial<Stakeholder>): Stakeholder => extra as Stakeholder;

describe('isOverdue', () => {
  it('is not overdue on the due date', () => expect(isOverdue('2026-11-27', now)).toBe(false));
  it('is overdue the day after', () => expect(isOverdue('2026-11-26', now)).toBe(true));
  it('ignores missing dates', () => expect(isOverdue(undefined, now)).toBe(false));
});

describe('contact window', () => {
  it('uses the cadence when set', () =>
    expect(contactWindowDays(person({ cadence: 'quarterly' }), settings)).toBe(91));
  it('falls back to the workspace threshold', () =>
    expect(contactWindowDays(person({}), settings)).toBe(60));
});

describe('isInactive', () => {
  it('treats never-touched people as inactive', () =>
    expect(isInactive(person({}), settings, now)).toBe(true));
  it('uses cadence over the default window', () =>
    expect(
      isInactive(person({ cadence: 'weekly', lastTouchpointAt: '2026-11-19' }), settings, now),
    ).toBe(true));
  it('stays active inside the default window', () =>
    expect(isInactive(person({ lastTouchpointAt: '2026-10-01' }), settings, now)).toBe(false));
});

describe('recencyRatio', () => {
  it('is fully faded when never touched', () =>
    expect(recencyRatio(person({}), settings, now)).toBe(0));
  it('is full when touched today', () =>
    expect(recencyRatio(person({ lastTouchpointAt: '2026-11-27' }), settings, now)).toBe(1));
  it('fades linearly across the window', () =>
    expect(
      recencyRatio(person({ cadence: 'monthly', lastTouchpointAt: '2026-11-12' }), settings, now),
    ).toBeCloseTo(0.5, 1));
  it('never goes below zero', () =>
    expect(
      recencyRatio(person({ cadence: 'weekly', lastTouchpointAt: '2026-01-01' }), settings, now),
    ).toBe(0));
});
