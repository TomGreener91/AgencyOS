// An in-memory Postgres (PGlite) with the real migrations applied, for query tests. No install needed.
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { DB_OPTIONS, type Db } from '../../src/db/client';

/** Starts a fresh in-memory database at the latest migration. */
export async function freshDb(): Promise<{ db: Db; close: () => Promise<void> }> {
  const client = new PGlite();
  const db = drizzle(client, DB_OPTIONS);
  await migrate(db, {
    migrationsFolder: new URL('../../db/migrations', import.meta.url).pathname.replace(
      /^\/(\w:)/,
      '$1',
    ),
  });
  return { db: db as unknown as Db, close: () => client.close() };
}
