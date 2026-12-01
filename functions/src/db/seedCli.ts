// `npm run db:seed`: replaces the data in DATABASE_URL's database with the sample data.
import { readFileSync } from 'node:fs';
import { connect } from './client';
import { seedSample } from './seed';

const urlFromEnvFile = (): string | undefined => {
  try {
    const line = readFileSync('.env.local', 'utf8')
      .split(/\r?\n/)
      .find((l) => l.startsWith('DATABASE_URL='));
    return line?.slice('DATABASE_URL='.length).trim() || undefined;
  } catch {
    return undefined;
  }
};

const url = process.env.DATABASE_URL ?? urlFromEnvFile();
if (!url) throw new Error('Set DATABASE_URL in functions/.env.local first.');

const { db, close } = connect(url);
try {
  const counts = await seedSample(db);
  for (const [table, rows] of Object.entries(counts)) console.info(`${table}: ${rows}`);
} finally {
  await close();
}
