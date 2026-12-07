import { describe, expect, it } from 'vitest';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';
import type { Person } from '@/types';
import { isOrgCheckInDue, personCardState } from '@/utils/cardStatus';

const settings = DEFAULT_CRM_SETTINGS;
const now = new Date(2026, 11, 7, 10, 0);
const recent = '2026-12-01';
const person = (extra: Partial<Person>): Person =>
  ({ lastTouchpointAt: recent, ...extra }) as Person;

describe('personCardState', () => {
  it('puts archived first', () =>
    expect(
      personCardState(person({ archived: true, nextStepDueAt: '2026-11-01' }), settings, now),
    ).toBe('archived'));
  it('flags an overdue next step', () =>
    expect(personCardState(person({ nextStepDueAt: '2026-12-06' }), settings, now)).toBe(
      'overdue',
    ));
  it('treats a step due today as upcoming', () =>
    expect(personCardState(person({ nextStepDueAt: '2026-12-07' }), settings, now)).toBe(
      'upcoming',
    ));
  it('treats a step due within a week as upcoming', () =>
    expect(personCardState(person({ nextStepDueAt: '2026-12-14' }), settings, now)).toBe(
      'upcoming',
    ));
  it('asks for a check-in when past the contact window', () =>
    expect(personCardState(person({ lastTouchpointAt: undefined }), settings, now)).toBe(
      'checkInDue',
    ));
  it('is scheduled when the next step is further out', () =>
    expect(personCardState(person({ nextStepDueAt: '2026-12-15' }), settings, now)).toBe(
      'scheduled',
    ));
  it('is on track with recent contact and no step', () =>
    expect(personCardState(person({}), settings, now)).toBe('onTrack'));
});

describe('isOrgCheckInDue', () => {
  it('is due when never touched', () =>
    expect(isOrgCheckInDue(undefined, settings, now)).toBe(true));
  it('is not due inside the window', () =>
    expect(isOrgCheckInDue('2026-10-08', settings, now)).toBe(false));
  it('is due past the window', () =>
    expect(isOrgCheckInDue('2026-10-07', settings, now)).toBe(true));
});
