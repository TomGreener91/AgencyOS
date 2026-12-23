import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/db/client';
import { rowsOf } from '../../src/db/records/crm';
import { freshDb } from './pglite';

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await freshDb());
});
afterAll(() => close());

type Table = { relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean };

// Supabase serves `public` through its own REST API; row-level security keeps that shut.
describe('row-level security', () => {
  it('is on, and not forced, for every table', async () => {
    const rows = await rowsOf<Table>(
      db,
      sql`
      select relname, relrowsecurity, relforcerowsecurity from pg_class
      where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`,
    );

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((r) => !r.relrowsecurity || r.relforcerowsecurity)).toEqual([]);
  });
});
