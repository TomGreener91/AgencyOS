// `npm run db:seed`: replaces the data in DATABASE_URL's database with the sample data.
import { connect } from './client';
import { resolveDatabaseUrl } from './localEnv';
import { SeedRefusedError, seedSample } from './seed';

const { url, fromShell } = resolveDatabaseUrl();
if (!url) throw new Error('Set DATABASE_URL in the root .env first.');

const confirmed = process.argv.includes('--confirm-empty');

// Seeding empties every table, so any database but the development one in .env needs an explicit flag.
if (fromShell && !confirmed) {
  throw new Error(
    "Seeding empties the database this shell's DATABASE_URL names. Add --confirm-empty to go ahead.",
  );
}

const { db, close } = connect(url);
try {
  const counts = await seedSample(db, { replaceRealData: confirmed });
  for (const [table, rows] of Object.entries(counts)) console.info(`${table}: ${rows}`);
} catch (error) {
  if (!(error instanceof SeedRefusedError)) throw error;
  console.error(`${error.message} To empty it anyway, add --confirm-empty.`);
  process.exitCode = 1;
} finally {
  await close();
}
