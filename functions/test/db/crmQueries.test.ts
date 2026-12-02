// Each hard query must give the same answers as today's app logic on the same sample data.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as data from '@/data/initialData';
import { getStaffNetCapacity } from '@/utils/capacity';
import { fieldValueKeysFor, fieldValueKeysFromIndex } from '@/utils/crmDerived';
import { formatDateKey, isWorkingDay, parseLocalDate } from '@/utils/date';
import { buildOrgIndex } from '@/utils/orgTree';
import type { Db } from '../../src/db/client';
import { fieldBreakdown, peopleByLastTouched, utilisation } from '../../src/db/queries/crm';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await freshDb());
  await seedSample(db);
});
afterAll(() => close());

describe('fieldBreakdown', () => {
  const index = buildOrgIndex(data.ORGANISATIONS);
  const people = new Map(data.PEOPLE.map((p) => [p.id, p]));

  /** Today's rule, from the answer keys Insights counts. */
  const expectedBreakdown = (fieldId: string, from: string, to: string) => {
    const field = data.CUSTOM_FIELDS.find((f) => f.id === fieldId);
    if (!field) throw new Error(fieldId);
    const ctx = fieldValueKeysFromIndex(index, people, [field]);
    const counts = new Map<string | null, number>();
    for (const e of data.TOUCHPOINTS.filter((t) => t.date >= from && t.date <= to)) {
      for (const key of fieldValueKeysFor(e, ctx)) {
        const value = key.slice(fieldId.length + 1) || null;
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }
    return counts;
  };

  it.each(
    data.CUSTOM_FIELDS.flatMap((f) => [
      [f.id, '2000-01-01', '2100-12-31'],
      [f.id, '2026-10-01', '2026-12-31'],
    ]),
  )('counts %s answers from %s to %s as Insights does', async (fieldId, from, to) => {
    const rows = await fieldBreakdown(db, { fieldId, from, to });
    expect(rows.length).toBeGreaterThan(0);
    expect(new Map(rows.map((r) => [r.optionId, r.touchpoints]))).toEqual(
      expectedBreakdown(fieldId, from, to),
    );
  });
});

describe('peopleByLastTouched', () => {
  it('matches the last-touched and next-step dates stored on each sample person', async () => {
    const rows = await peopleByLastTouched(db, { limit: 1000, includeArchived: true });
    expect(new Map(rows.map((r) => [r.id, [r.lastTouchpointAt, r.nextStepDueAt]]))).toEqual(
      new Map(
        data.PEOPLE.map((p) => [p.id, [p.lastTouchpointAt ?? null, p.nextStepDueAt ?? null]]),
      ),
    );
  });

  it('puts the most recently touched first and the never touched last, without archived people', async () => {
    const rows = await peopleByLastTouched(db, { limit: 1000 });
    const dates = rows.map((r) => r.lastTouchpointAt ?? '');
    expect(dates).toEqual([...dates].sort((a, b) => b.localeCompare(a)));
    expect(rows).toHaveLength(data.PEOPLE.filter((p) => !p.archived).length);
  });
});

describe('utilisation', () => {
  it('uses the rate in effect on each day when a rate changes within the period', async () => {
    const fresh = await freshDb();
    try {
      await seedSample(fresh.db);
      const change = {
        id: 'hist_change',
        staffId: 'st_1',
        effectiveDate: '2026-06-15',
        hourlyRate: 60,
        weeklyCapacity: 20,
      };
      await fresh.db.insert(t.staffRate).values(change);
      const staff = data.STAFF.find((x) => x.id === 'st_1');
      if (!staff) throw new Error('st_1');

      const [row] = (await utilisation(fresh.db, { from: '2026-06-01', to: '2026-06-30' })).filter(
        (r) => r.staffId === 'st_1',
      );

      const expected = getStaffNetCapacity(
        staff,
        parseLocalDate('2026-06-01'),
        parseLocalDate('2026-06-30'),
        [],
        [...data.STAFF_HISTORY, change],
      ).grossCapacity;
      expect(row?.capacityHours).toBeCloseTo(expected, 6);
    } finally {
      await fresh.close();
    }
  });

  const from = '2026-05-01';
  const to = '2026-07-31';

  const workingDaysBetween = (start: string, end: string, days?: number[]): string[] => {
    const out: string[] = [];
    for (let d = parseLocalDate(start); d <= parseLocalDate(end); d.setDate(d.getDate() + 1)) {
      if (isWorkingDay(d, days)) out.push(formatDateKey(d));
    }
    return out;
  };

  it('matches the capacity planner and spreads allocations over their working days', async () => {
    const rows = new Map((await utilisation(db, { from, to })).map((r) => [r.staffId, r]));
    expect([...rows.values()].some((r) => r.allocatedHours > 0)).toBe(true);
    for (const staff of data.STAFF) {
      const capacity = getStaffNetCapacity(
        staff,
        parseLocalDate(from),
        parseLocalDate(to),
        [],
        data.STAFF_HISTORY,
      ).grossCapacity;
      const allocated = data.ALLOCATIONS.filter((a) => a.staffId === staff.id).reduce((sum, a) => {
        const days = workingDaysBetween(a.startDate, a.endDate, staff.workingDays);
        const inPeriod = days.filter((d) => d >= from && d <= to).length;
        return days.length ? sum + (a.hours * inPeriod) / days.length : sum;
      }, 0);
      expect(rows.get(staff.id)?.capacityHours, `${staff.id} capacity`).toBeCloseTo(capacity, 6);
      expect(rows.get(staff.id)?.allocatedHours, `${staff.id} allocated`).toBeCloseTo(allocated, 6);
    }
  });
});
