// `npm run db:migrate`: applies the pending migrations to DATABASE_URL and, unlike `drizzle-kit
// migrate`, prints why it failed. A database that can't be reached is only a warning, so a paused
// project doesn't block a deploy; any other failure stops it.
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

/** Network failures, and Supabase's pooler reporting a paused or deleted project. */
const UNREACHABLE =
  /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|connection timeout/i;

// Run from functions/, so the repo's root .env is one level up.
const { url } = resolveDatabaseUrl(
  process.env,
  new URL('../.env', pathToFileURL(`${process.cwd()}/`)),
);
const pool = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 30_000 });
try {
  if (!url) throw new Error('Set DATABASE_URL in the shell or the root .env first.');
  await migrate(drizzle(pool), { migrationsFolder: 'db/migrations' });
  console.info('Migrations applied.');
} catch (error) {
  const lines = describe(error);
  console.error(lines.join('\n'));
  if (lines.some((line) => UNREACHABLE.test(line))) {
    // `::warning::` shows on the GitHub Actions run summary.
    console.warn(
      '::warning::Database unreachable, so no migrations were applied. Re-run this deploy once it is back.',
    );
  } else {
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
