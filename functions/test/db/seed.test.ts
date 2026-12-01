import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as data from '@/data/initialData';
import type { Db } from '../../src/db/client';
import { seedSample } from '../../src/db/seed';
import { freshDb } from './pglite';

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await freshDb());
});
afterAll(() => close());

describe('seedSample', () => {
  it('loads every sample record, with every reference resolving', async () => {
    const counts = await seedSample(db);

    expect(counts).toMatchObject({
      organisation: data.ORGANISATIONS.length,
      person: data.PEOPLE.length,
      touchpoint: data.TOUCHPOINTS.length,
      action: data.ACTIONS.length,
      project: data.PROJECTS.length,
    });
  });

  it('can run again over its own data', async () => {
    const counts = await seedSample(db);
    expect(counts.person).toBe(data.PEOPLE.length);
  });
});
