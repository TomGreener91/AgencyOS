// POST /crm/write-sets saves touchpoints and actions in one transaction; what is read back through the
// loaders is what was sent, and a failure anywhere leaves nothing behind.
import type { Request } from 'firebase-functions/v2/https';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ActionItem, Touchpoint } from '@/types';
import { handleApiRequest } from '../../src/api';
import type { Db } from '../../src/db/client';
import { loadActions, loadTouchpoints } from '../../src/db/records/activity';
import * as t from '../../src/db/schema';
import { seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: (token: string) =>
      token === 'ron'
        ? Promise.resolve({ uid: 'uid_ron', email: 'ron@agency.com' })
        : token === 'viewer'
          ? Promise.resolve({ uid: 'uid_viewer', email: 'viewer@agency.com' })
          : Promise.reject(new Error('bad token')),
  }),
}));

let db: Db;
let close: () => Promise<void>;
let fieldId: string;
let optionId: string;

beforeAll(async () => {
  ({ db, close } = await freshDb());
  await seedSample(db);
  await db.insert(t.permission).values({
    id: 'perm_crm_viewer',
    name: 'CRM viewer',
    access: { crm: { enabled: true, actions: { view: true } } },
  });
  await db
    .insert(t.staff)
    .values({ id: 'st_viewer', fullName: 'View Only', email: 'viewer@agency.com' });
  await db
    .insert(t.staffPermission)
    .values({ staffId: 'st_viewer', permissionId: 'perm_crm_viewer' });
  const [option] = await db.select().from(t.customFieldOption).limit(1);
  if (!option) throw new Error('the seed has no custom field option');
  fieldId = option.fieldId;
  optionId = option.id;
});
afterAll(() => close());

const post = async (path: string, body: unknown, token = 'ron') => {
  const reply: { status?: number; body?: unknown } = {};
  await handleApiRequest(
    {
      method: 'POST',
      path,
      query: {},
      body,
      headers: { authorization: `Bearer ${token}` },
    } as unknown as Request,
    {
      status: (code) => ({
        json: (json) => {
          reply.status = code;
          reply.body = json;
        },
      }),
    },
    () => db,
  );
  return reply;
};

const EMPTY = { touchpoints: [], deleteTouchpointIds: [], actions: [], deleteActionIds: [] };
const write = (set: Record<string, unknown>) => post('/crm/write-sets', { ...EMPTY, ...set });

const touchpoint = (extra: Partial<Touchpoint> = {}): Touchpoint => ({
  id: 'tp_new',
  organisationId: 'cl_riverside_flood',
  date: '2026-12-01',
  typeId: 'tpt_meeting',
  subject: 'Planning call',
  notes: 'Went well',
  internalAttendeeIds: ['st_9', 'st_1'],
  externalAttendeeNames: ['A. Guest'],
  personIds: ['pp_riv_2', 'pp_riv_1'],
  projectIds: ['prj_1', 'opp_riv_resilience'],
  shownProjectIds: ['prj_new_1', 'prj_1'],
  tagIds: ['tag_watch'],
  fields: { [fieldId]: [optionId] },
  links: [{ id: 'l1', label: 'Deck', url: 'https://example.com/deck' }],
  alertAcknowledged: true,
  createdAt: '2026-12-01T09:00:00.123Z',
  createdBy: 'st_9',
  updatedAt: '2026-12-01T09:30:00.456Z',
  ...extra,
});

const action = (extra: Partial<ActionItem> = {}): ActionItem => ({
  id: 'act_new',
  text: 'Send the deck',
  dueDate: '2026-12-10',
  ownerId: 'st_9',
  touchpointId: 'tp_new',
  organisationId: 'cl_riverside_flood',
  personIds: ['pp_riv_1', 'pp_riv_2'],
  createdAt: '2026-12-01T09:00:00.000Z',
  createdBy: 'st_9',
  ...extra,
});

describe('commitWriteSet', () => {
  it('saves a touchpoint with its people, staff, projects, tags, answers and actions', async () => {
    const sent = touchpoint();
    const reply = await write({ touchpoints: [sent], actions: [action()] });

    expect(reply.status).toBe(204);
    const [stored] = await loadTouchpoints(db, ['tp_new']);
    expect(stored).toEqual({
      ...sent,
      internalAttendeeIds: ['st_1', 'st_9'],
      personIds: ['pp_riv_1', 'pp_riv_2'],
      projectIds: ['opp_riv_resilience', 'prj_1'],
      shownProjectIds: ['prj_1', 'prj_new_1'],
      hasOpenActions: true,
    });
    const [storedAction] = await loadActions(db, ['act_new']);
    expect(storedAction).toEqual({
      ...action(),
      updatedAt: action().createdAt,
      open: true,
      completedOnTime: false,
      touchpointSubject: 'Planning call',
    });
  });

  it('replaces the join sets and answers of a touchpoint that already exists', async () => {
    await write({
      touchpoints: [
        touchpoint({
          personIds: ['pp_riv_2'],
          internalAttendeeIds: [],
          projectIds: [],
          shownProjectIds: ['prj_1'],
          tagIds: [],
          fields: {},
        }),
      ],
    });

    const [stored] = await loadTouchpoints(db, ['tp_new']);
    expect(stored).toMatchObject({
      personIds: ['pp_riv_2'],
      internalAttendeeIds: [],
      projectIds: [],
      shownProjectIds: ['prj_1'],
      tagIds: [],
    });
    expect(stored?.fields).toBeUndefined();
  });

  it('ignores derived fields and unknown keys in the body', async () => {
    const sent = {
      ...touchpoint(),
      hasOpenActions: false,
      scopeIds: ['x'],
      answeredFieldIds: ['y'],
    };
    const reply = await write({ touchpoints: [sent] });
    expect(reply.status).toBe(204);
    const [stored] = await loadTouchpoints(db, ['tp_new']);
    expect(stored?.hasOpenActions).toBe(true);
    expect(stored).not.toHaveProperty('scopeIds');
  });

  it('writes nothing when one action points at an unknown person', async () => {
    const reply = await write({
      touchpoints: [touchpoint({ id: 'tp_doomed' })],
      actions: [
        action({ id: 'act_ok', touchpointId: 'tp_doomed' }),
        action({ id: 'act_bad', touchpointId: 'tp_doomed', personIds: ['pp_nobody'] }),
      ],
    });

    expect(reply.status).toBe(409);
    expect(await loadTouchpoints(db, ['tp_doomed'])).toEqual([]);
    expect(await loadActions(db, ['act_ok', 'act_bad'])).toEqual([]);
  });

  it('deletes a touchpoint and its actions', async () => {
    const reply = await write({ deleteTouchpointIds: ['tp_new'], deleteActionIds: ['act_new'] });

    expect(reply.status).toBe(204);
    expect(await loadTouchpoints(db, ['tp_new'])).toEqual([]);
    expect(await loadActions(db, ['act_new'])).toEqual([]);
    const people = await db
      .select()
      .from(t.touchpointPerson)
      .where(eq(t.touchpointPerson.touchpointId, 'tp_new'));
    expect(people).toEqual([]);
  });

  it("keeps an action's completion time exactly", async () => {
    await write({ touchpoints: [touchpoint({ id: 'tp_time' })] });
    const completedAt = '2026-12-02T23:59:59.987Z';
    const sent = action({
      id: 'act_time',
      touchpointId: 'tp_time',
      completedAt,
      createdAt: '2026-12-01T09:00:00.001Z',
      updatedAt: '2026-12-02T23:59:59.999Z',
    });

    await write({ actions: [sent] });

    const [stored] = await loadActions(db, ['act_time']);
    expect(stored).toMatchObject({
      completedAt,
      createdAt: '2026-12-01T09:00:00.001Z',
      updatedAt: '2026-12-02T23:59:59.999Z',
      open: false,
      completedOnTime: true,
    });
    const [tp] = await loadTouchpoints(db, ['tp_time']);
    expect(tp?.hasOpenActions).toBe(false);
  });

  it('turns blank references into nulls', async () => {
    const reply = await write({
      touchpoints: [touchpoint({ id: 'tp_blank', typeId: '', createdBy: '' })],
      actions: [action({ id: 'act_blank', touchpointId: '', createdBy: '' })],
    });

    expect(reply.status).toBe(204);
    const [tp] = await db.select().from(t.touchpoint).where(eq(t.touchpoint.id, 'tp_blank'));
    expect(tp).toMatchObject({ typeId: null, createdBy: null });
    const [a] = await db.select().from(t.action).where(eq(t.action.id, 'act_blank'));
    expect(a).toMatchObject({ touchpointId: null, createdBy: null });
  });

  it('saves an action with no organisation and reads it back without one', async () => {
    const { organisationId: _none, ...unlinked } = action({
      id: 'act_unlinked',
      touchpointId: undefined,
    });

    expect((await write({ actions: [unlinked] })).status).toBe(204);
    expect((await write({ actions: [{ ...unlinked, organisationId: '' }] })).status).toBe(204);

    const [stored] = await loadActions(db, ['act_unlinked']);
    expect(stored).not.toHaveProperty('organisationId');
    expect(stored).not.toHaveProperty('touchpointId');
  });

  it('rejects a set of more than 200 records', async () => {
    const ids = Array.from({ length: 201 }, (_, i) => `act_${i}`);
    expect((await write({ deleteActionIds: ids })).status).toBe(400);
  });

  it('refuses a view-only caller', async () => {
    const reply = await post('/crm/write-sets', EMPTY, 'viewer');

    expect(reply.status).toBe(403);
  });

  it('refuses a caller who is not signed in', async () => {
    expect((await post('/crm/write-sets', EMPTY, 'nobody')).status).toBe(401);
  });
});
