// Drizzle Kit settings: `npm run db:generate` writes a migration from src/db/schema.ts, and
// `npm run db:migrate` applies the pending ones to DATABASE_URL (read from .env.local).
import { readFileSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

const fromEnvFile = (): string | undefined => {
  try {
    const line = readFileSync(new URL('.env.local', import.meta.url), 'utf8')
      .split(/\r?\n/)
      .find((l) => l.startsWith('DATABASE_URL='));
    return line?.slice('DATABASE_URL='.length).trim() || undefined;
  } catch {
    return undefined;
  }
};

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './db/migrations',
  casing: 'snake_case',
  dbCredentials: { url: process.env.DATABASE_URL ?? fromEnvFile() ?? '' },
});
