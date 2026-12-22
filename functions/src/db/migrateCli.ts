// `npm run db:migrate`: applies the pending migrations to DATABASE_URL and, unlike `drizzle-kit
// migrate`, prints why it failed.
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { resolveDatabaseUrl } from './localEnv';

/** The error and everything that caused it, one line each. The connection string is never printed. */
function describe(error: unknown): string[] {
  if (!(error instanceof Error)) return [String(error)];
  const code = 'code' in error ? ` [${String(error.code)}]` : '';
  const inner = error instanceof AggregateError ? error.errors : [];
  return [
    `${error.name}${code}: ${error.message}`,
    ...inner.flatMap(describe),
    ...(error.cause ? describe(error.cause) : []),
  ];
}

// Run from functions/, so the repo's root .env is one level up.
const { url } = resolveDatabaseUrl(
  process.env,
  new URL('../.env', pathToFileURL(`${process.cwd()}/`)),
);
const pool = new pg.Pool({ connectionString: url, max: 1 });
try {
  if (!url) throw new Error('Set DATABASE_URL in the shell or the root .env first.');
  await migrate(drizzle(pool), { migrationsFolder: 'db/migrations' });
  console.info('Migrations applied.');
} catch (error) {
  console.error(describe(error).join('\n'));
  process.exitCode = 1;
} finally {
  await pool.end();
}
