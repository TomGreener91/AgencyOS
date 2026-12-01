import { HttpsError } from 'firebase-functions/v2/https';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  browserFigures,
  callableFigures,
  marketField,
  parityCases,
  parityInput,
  parityRecords,
} from '@/test/insightsFixture';
import { db } from '../src/admin';
import { handleCrmInsights } from '../src/insights';
import { clearFirestore } from './setup';

const { info } = vi.hoisted(() => ({ info: vi.fn() }));
vi.mock('firebase-functions', async (original) => ({
  ...(await original<typeof import('firebase-functions')>()),
  logger: { info, warn: vi.fn(), error: vi.fn() },
}));

const ALLOWED = 'ann@example.test';
const DENIED = 'bob@example.test';

const seed = async (docs: Record<string, object>): Promise<void> => {
  const batch = db.batch();
  for (const [path, data] of Object.entries(docs)) batch.set(db.doc(path), data);
  await batch.commit();
};

const byPath = <T extends { id: string }>(collection: string, records: readonly T[]) =>
  Object.fromEntries(records.map(({ id, ...rest }) => [`${collection}/${id}`, rest]));

const lastLog = (): Record<string, unknown> =>
  info.mock.calls.at(-1)?.[1] as Record<string, unknown>;

beforeEach(async () => {
  await clearFirestore();
  info.mockClear();
  await seed({
    'staff/st_ann': { name: 'Ann', email: ALLOWED, permissionIds: ['perm_crm'] },
    'staff/st_bob': { name: 'Bob', email: DENIED, permissionIds: ['perm_projects'] },
    'configurations/master/permissions/perm_crm': {
      name: 'CRM',
      access: { crm: { enabled: true, actions: {} } },
    },
    'configurations/master/permissions/perm_projects': {
      name: 'Projects',
      access: { projects: { enabled: true, actions: {} } },
    },
    ...byPath('engagements', parityRecords.touchpoints),
    ...byPath('actions', parityRecords.actions),
    ...byPath('levelHistory', parityRecords.levelHistory),
  });
});

describe('handleCrmInsights', () => {
  const modes = ['count', 'readScoped', 'readPeople'];
  const names = [
    'matches browser figures with no filter',
    'matches with a unit scope',
    'matches with a people filter',
  ];

  parityCases.forEach(({ scope }, i) => {
    it(names[i] ?? '', async () => {
      const activity = await handleCrmInsights(ALLOWED, parityInput(scope));

      expect(callableFigures(activity)).toEqual(browserFigures(scope));
      expect(activity.truncated).toBe(false);
      expect(lastLog()).toMatchObject({ mode: modes[i], truncated: false });
    });
  });

  it('counts every touchpoint figure with no filter', async () => {
    const activity = await handleCrmInsights(ALLOWED, parityInput({ subUnits: true }));

    expect(activity).toMatchObject({
      touchpoints: 7,
      byType: { call: 2, meeting: 2, intro: 2 },
      untyped: 1,
      introductions: 2,
      byField: { [marketField.id]: { uk: 4, fr: 2, de: 1 } },
      steps: { due: 4, onTime: 2 },
      levels: { up: 2, down: 1 },
    });
  });

  it('reports truncated when a bounded read hits its cap', async () => {
    const activity = await handleCrmInsights(
      ALLOWED,
      parityInput({ ownerIds: ['st_a'], subUnits: true }),
      {
        readCap: 2,
      },
    );

    expect(activity.truncated).toBe(true);
  });

  it('permission-denied without Insights access', async () => {
    const input = parityInput({ subUnits: true });
    await expect(handleCrmInsights(DENIED, input)).rejects.toMatchObject({
      code: 'permission-denied',
    });
    await expect(handleCrmInsights(undefined, input)).rejects.toBeInstanceOf(HttpsError);
    await expect(handleCrmInsights(undefined, input)).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });

  it('rejects a malformed range', async () => {
    await expect(
      handleCrmInsights(ALLOWED, {
        ...parityInput({ subUnits: true }),
        range: { from: 'x', to: 'y' },
      }),
    ).rejects.toMatchObject({ code: 'invalid-argument' });
  });
});
