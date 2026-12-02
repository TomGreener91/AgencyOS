import { sql } from 'drizzle-orm';
import { pgTable, text } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/db/client';
import { isoTimestamp, none, readTimestamp, timestampColumn } from '../../src/db/values';
import { freshDb } from './pglite';

const stamped = pgTable('values_test_stamped', {
  id: text().primaryKey(),
  at: timestampColumn(),
});

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await freshDb());
  await db.execute(
    sql`create table values_test_stamped (id text primary key, at timestamptz not null)`,
  );
});
afterAll(() => close());

describe('none', () => {
  it('turns an empty string into null and keeps anything else', () => {
    expect(none('')).toBeNull();
    expect(none('x')).toBe('x');
    expect(none(undefined)).toBeNull();
    expect(none(null)).toBeNull();
  });
});

describe('timestampColumn', () => {
  it('reads back exactly the ISO string that was written', async () => {
    await db.insert(stamped).values({ id: 'a', at: '2026-03-29T00:30:00.000Z' });
    const [row] = await db.select().from(stamped);
    expect(row?.at).toBe('2026-03-29T00:30:00.000Z');
  });
});

describe('readTimestamp', () => {
  it('throws an error naming a value that is not a time', () => {
    expect(() => readTimestamp('not-a-date')).toThrow('not-a-date');
  });
});

describe('isoTimestamp', () => {
  it('converts Postgres timestamp text to ISO form', () => {
    expect(isoTimestamp('2026-03-29 00:30:00+00')).toBe('2026-03-29T00:30:00.000Z');
    expect(isoTimestamp(null)).toBeUndefined();
  });
});
