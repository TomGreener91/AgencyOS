// `npm run db:seed`: replaces the data in DATABASE_URL's database with the sample data.
import { readFileSync } from 'node:fs';
import { connect } from './client';
import { seedSample } from './seed';

/** The file DATABASE_URL is read from: .env.local (development) unless DB_ENV_FILE names another, such as the production one. */
const envFile = process.env.DB_ENV_FILE ?? '.env.local';

const urlFromEnvFile = (): string | undefined => {
  try {
    const line = readFileSync(envFile, 'utf8')
      .split(/\r?\n/)
      .find((l) => l.startsWith('DATABASE_URL='));
    return line?.slice('DATABASE_URL='.length).trim() || undefined;
  } catch {
    return undefined;
  }
};

const url = process.env.DATABASE_URL ?? urlFromEnvFile();
if (!url) throw new Error(`Set DATABASE_URL in functions/${envFile} first.`);

// Seeding empties every table, so any database but the development one needs its file named twice.
if (envFile !== '.env.local' && process.env.SEED_CONFIRM !== envFile) {
  throw new Error(
    `Seeding empties ${envFile}'s database. Set SEED_CONFIRM=${envFile} to go ahead.`,
  );
}

const { db, close } = connect(url);
try {
  const counts = await seedSample(db);
  for (const [table, rows] of Object.entries(counts)) console.info(`${table}: ${rows}`);
} finally {
  await close();
}
