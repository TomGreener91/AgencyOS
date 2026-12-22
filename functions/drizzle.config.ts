// Drizzle Kit settings: `npm run db:generate` writes a migration from src/db/schema.ts, and
// `npm run db:migrate` (src/db/migrateCli.ts) applies the pending ones to DATABASE_URL (from the shell, else the root .env).
import { defineConfig } from 'drizzle-kit';
import { resolveDatabaseUrl } from './src/db/localEnv';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './db/migrations',
  casing: 'snake_case',
  dbCredentials: { url: resolveDatabaseUrl().url ?? '' },
});
