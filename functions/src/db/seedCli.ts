// `npm run db:seed`: replaces the data in DATABASE_URL's database with the sample data.
import { connect } from './client';
import { resolveDatabaseUrl } from './localEnv';
import { seedSample } from './seed';

const { url, fromShell } = resolveDatabaseUrl();
if (!url) throw new Error('Set DATABASE_URL in the root .env first.');

// Seeding empties every table, so any database but the development one in .env needs an explicit flag.
if (fromShell && !process.argv.includes('--confirm-empty')) {
  throw new Error(
    "Seeding empties the database this shell's DATABASE_URL names. Add --confirm-empty to go ahead.",
  );
}

const { db, close } = connect(url);
try {
  const counts = await seedSample(db);
  for (const [table, rows] of Object.entries(counts)) console.info(`${table}: ${rows}`);
} finally {
  await close();
}
