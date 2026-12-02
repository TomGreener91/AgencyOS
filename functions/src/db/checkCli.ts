// `npm run db:check`: runs the hard queries against DATABASE_URL and prints how many rows each
// returned and how long it took, to confirm they work on the real database, not only PGlite.
import { readFileSync } from 'node:fs';
import { connect } from './client';
import {
  fieldBreakdown,
  organisationActivity,
  peopleByLastTouched,
  utilisation,
} from './queries/crm';
import { loadCrmProjects, loadOrganisations, loadPeople } from './records/crm';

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
const timed = async (name: string, run: () => Promise<unknown[] | { touchpoints: unknown[] }>) => {
  const started = performance.now();
  const result = await run();
  const rows = Array.isArray(result) ? result.length : result.touchpoints.length;
  console.info(`${name}: ${rows} rows in ${Math.round(performance.now() - started)} ms`);
};
try {
  await timed('organisationActivity(cl_acme)', () =>
    organisationActivity(db, { organisationId: 'cl_acme', limit: 25 }),
  );
  await timed('fieldBreakdown(archetype, Q4)', () =>
    fieldBreakdown(db, { fieldId: 'archetype', from: '2026-10-01', to: '2026-12-31' }),
  );
  await timed('peopleByLastTouched', () => peopleByLastTouched(db, { limit: 25 }));
  await timed('utilisation(May–Jul)', () =>
    utilisation(db, { from: '2026-05-01', to: '2026-07-31' }),
  );
  await timed('loadOrganisations', () => loadOrganisations(db));
  await timed('loadPeople', () => loadPeople(db));
  await timed('loadCrmProjects', () => loadCrmProjects(db));
} finally {
  await close();
}
