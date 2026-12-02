// The loaders must hand back the app's own records: what the sample data stored, plus the values
// the Firestore triggers used to derive, computed by the same rules the app uses.
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as data from '@/data/initialData';
import { derivePersonActivity, meetingTypeIds } from '@/utils/crmDerived';
import { isInfluenced } from '@/utils/pipeline';
import { calculateApprovedProjectBudget } from '@/utils/project';
import type { Db } from '../../src/db/client';
import {
  approvedQuotesQuery,
  loadCrmProjects,
  loadOrganisations,
  loadPeople,
  organisationsQuery,
  peopleQuery,
  projectsQuery,
} from '../../src/db/records/crm';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { expectIndexScan } from './explain';
import { freshDb } from './pglite';

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await freshDb());
  await seedSample(db);
});
afterAll(() => close());

const DERIVED = [
  'syncAt',
  'lastTouchpointAt',
  'nextStepDueAt',
  'firstTouchpointAt',
  'firstMeetingAt',
  'influenced',
  'approvedRevenue',
];
const ID_SETS = ['ownerIds', 'tagIds', 'sectorIds', 'supportingOwnerIds', 'personIds'];

/**
 * One form for a record from either side: derived values dropped, blanks and absences treated as
 * the same "none", the database's defaults filled in, and id lists compared as sorted sets.
 */
const comparable = (record: object, defaults: Record<string, unknown> = {}) => {
  const out: Record<string, unknown> = { ...defaults };
  for (const [key, value] of Object.entries(record)) {
    if (DERIVED.includes(key) || value === undefined || value === null || value === '') continue;
    out[key] = value;
  }
  for (const key of ID_SETS) {
    if (Array.isArray(out[key])) out[key] = [...(out[key] as string[])].sort();
  }
  if (out.fields) {
    out.fields = Object.fromEntries(
      Object.entries(out.fields as Record<string, string[]>)
        .filter(([, ids]) => ids.length > 0)
        .map(([fieldId, ids]) => [fieldId, [...ids].sort()]),
    );
    if (Object.keys(out.fields as object).length === 0) delete out.fields;
  }
  if (Array.isArray(out.connections)) {
    out.connections = [...(out.connections as Array<{ personId: string; type: string }>)].sort(
      (a, b) => a.personId.localeCompare(b.personId) || a.type.localeCompare(b.type),
    );
  }
  return out;
};

const byId = <T extends { id: string }>(records: T[]) => new Map(records.map((r) => [r.id, r]));

describe('loadOrganisations', () => {
  it('returns every sample organisation as stored, plus its last touched date', async () => {
    const loaded = byId(await loadOrganisations(db));
    const defaults = { archived: false, links: [], relationship: 'external' };

    expect(loaded.size).toBe(data.ORGANISATIONS.length);
    for (const source of data.ORGANISATIONS) {
      const record = loaded.get(source.id);
      expect(comparable(record ?? {}, defaults)).toEqual(comparable(source, defaults));

      const people = new Set(
        data.PEOPLE.filter((p) => p.organisationId === source.id).map((p) => p.id),
      );
      const dates = data.TOUCHPOINTS.filter(
        (e) => e.organisationId === source.id || (e.personIds ?? []).some((id) => people.has(id)),
      ).map((e) => e.date);
      expect(record?.lastTouchpointAt).toBe(dates.length ? dates.sort().at(-1) : undefined);
    }
  });

  it('reads people by organisation with an index', async () => {
    await expectIndexScan(db, organisationsQuery(['cl_acme', 'cl_riverside']), 'person');
    await expectIndexScan(db, organisationsQuery(['cl_acme']), 'touchpoint');
    await expectIndexScan(db, organisationsQuery(['cl_acme']), 'organisation');
  });

  it('answers only the organisations asked for', async () => {
    const loaded = await loadOrganisations(db, ['cl_tech', 'cl_missing']);
    expect(loaded.map((o) => o.id)).toEqual(['cl_tech']);
  });
});

describe('loadPeople', () => {
  it('returns every sample person with the dates the triggers used to store', async () => {
    const loaded = byId(await loadPeople(db));
    const meetings = meetingTypeIds(data.CONFIG_LISTS.touchpointTypes ?? []);
    const defaults = { archived: false };

    expect(loaded.size).toBe(data.PEOPLE.length);
    for (const source of data.PEOPLE) {
      const record = loaded.get(source.id);
      expect(comparable(record ?? {}, defaults)).toEqual(comparable(source, defaults));
      expect({
        lastTouchpointAt: record?.lastTouchpointAt,
        firstTouchpointAt: record?.firstTouchpointAt,
        nextStepDueAt: record?.nextStepDueAt,
        firstMeetingAt: record?.firstMeetingAt,
      }).toEqual({
        lastTouchpointAt: undefined,
        firstTouchpointAt: undefined,
        nextStepDueAt: undefined,
        firstMeetingAt: undefined,
        ...derivePersonActivity(source.id, data.TOUCHPOINTS, data.ACTIONS, (typeId) =>
          typeId ? meetings.has(typeId) : false,
        ),
      });
    }
  });

  it('reads a person’s touchpoints and actions with an index', async () => {
    await expectIndexScan(db, peopleQuery(['pp_riv_1']), 'person');
    await expectIndexScan(db, peopleQuery(['pp_riv_1']), 'touchpoint_person');
    await expectIndexScan(db, peopleQuery(['pp_riv_1']), 'action_person');
  });

  it('returns a touchpoint dated on the clock-change day unchanged', async () => {
    const fresh = await freshDb();
    try {
      await seedSample(fresh.db);
      await fresh.db.execute(sql`set time zone 'Europe/London'`);
      await fresh.db.insert(t.person).values({
        id: 'pp_clock',
        fullName: 'Clock Change',
        organisationId: 'cl_tech',
        createdAt: '2026-03-29T01:30:00.000Z',
        updatedAt: '2026-03-29T00:30:00.000Z',
      });
      await fresh.db.insert(t.touchpoint).values({
        id: 'tp_clock',
        date: '2026-03-29',
        subject: 'Clocks go forward',
        organisationId: 'cl_tech',
      });
      await fresh.db
        .insert(t.touchpointPerson)
        .values({ touchpointId: 'tp_clock', personId: 'pp_clock' });

      const [person] = await loadPeople(fresh.db, ['pp_clock']);

      expect(person).toMatchObject({
        lastTouchpointAt: '2026-03-29',
        firstTouchpointAt: '2026-03-29',
        createdAt: '2026-03-29T01:30:00.000Z',
        updatedAt: '2026-03-29T00:30:00.000Z',
      });
    } finally {
      await fresh.close();
    }
  });
});

describe('loadCrmProjects', () => {
  it('returns every sample project as stored', async () => {
    const loaded = byId(await loadCrmProjects(db));
    const defaults = { isExternal: false, personIds: [], tagIds: [] };

    expect(loaded.size).toBe(data.PROJECTS.length);
    for (const source of data.PROJECTS) {
      const { createdAt, ...record } = loaded.get(source.id) ?? { createdAt: undefined };
      expect(createdAt).toEqual(expect.any(String));
      expect(
        comparable({ ...record, ...(source.createdAt ? { createdAt } : {}) }, defaults),
      ).toEqual(comparable(source, defaults));
    }
  });

  it('marks a project influenced exactly when isInfluenced does', async () => {
    const loaded = await loadCrmProjects(db);
    const expected = new Map(data.PROJECTS.map((p) => [p.id, isInfluenced(p, data.TOUCHPOINTS)]));

    expect(new Set(expected.values())).toEqual(new Set([true, false]));
    expect(new Map(loaded.map((p) => [p.id, p.influenced]))).toEqual(expected);
  });

  it('totals approved revenue as calculateApprovedProjectBudget does', async () => {
    const loaded = await loadCrmProjects(db);
    const expected = new Map(
      data.PROJECTS.map((p) => [
        p.id,
        calculateApprovedProjectBudget(data.QUOTES.filter((q) => q.projectId === p.id)),
      ]),
    );

    expect([...expected.values()].some((v) => v > 0)).toBe(true);
    expect(new Map(loaded.map((p) => [p.id, p.approvedRevenue]))).toEqual(expected);
  });

  it('reads a project’s people and quotes with an index', async () => {
    await expectIndexScan(db, projectsQuery(['prj_1']), 'project');
    await expectIndexScan(db, projectsQuery(['prj_1']), 'project_person');
    await expectIndexScan(db, projectsQuery(['prj_1']), 'touchpoint_person');
    await expectIndexScan(db, approvedQuotesQuery(['prj_1']), 'quote_group');
    await expectIndexScan(db, approvedQuotesQuery(['prj_1']), 'quote_version');
  });
});
