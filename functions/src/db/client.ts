// The one Postgres connection the API uses. Any Postgres works: Supabase while developing,
// Cloud SQL in production, PGlite in tests. Only DATABASE_URL changes.
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

/** A Drizzle database over the AgencyOS schema, whichever driver is underneath. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Settings every driver shares, so table and column names match the migrations. */
export const DB_OPTIONS = { schema, casing: 'snake_case' } as const;

/** Opens a small connection pool to a Postgres URL; one pool per Function instance. */
export function connect(url: string): { db: Db; close: () => Promise<void> } {
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    // Supabase and Cloud SQL both require TLS. The spike trusts the server certificate; production
    // pins the provider's CA (Cloud SQL's connector does this for you).
    ssl: { rejectUnauthorized: false },
  });
  return { db: drizzle(pool, DB_OPTIONS), close: () => pool.end() };
}
