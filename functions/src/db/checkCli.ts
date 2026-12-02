// `npm run db:check`: runs the hard queries against DATABASE_URL and prints how many rows each
// returned and how long it took, to confirm they work on the real database, not only PGlite.
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { connect } from './client';
import { countTimeline, overdueActions, timelinePage } from './queries/activity';
import { fieldBreakdown, peopleByLastTouched, utilisation } from './queries/crm';
import { actionsPage, touchpointsPage } from './queries/lists';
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
const timed = async (
  name: string,
  run: () => Promise<unknown[] | { items: unknown[] } | number>,
) => {
  const started = performance.now();
  const result = await run();
  const rows =
    typeof result === 'number'
      ? result
      : Array.isArray(result)
        ? result.length
        : result.items.length;
  console.info(`${name}: ${rows} rows in ${Math.round(performance.now() - started)} ms`);
};
try {
  // Open two pooled connections first, so the timings below are the queries' and not the handshakes'.
  await Promise.all([db.execute(sql`select 1`), db.execute(sql`select 1`)]);
  const acme = { kind: 'unit', id: 'cl_acme', includeSubUnits: true } as const;
  await timed('timelinePage(cl_acme, sub-units)', () => timelinePage(db, acme, { pageSize: 25 }));
  await timed('countTimeline(cl_acme, sub-units)', () => countTimeline(db, acme));
  await timed('overdueActions(today)', () =>
    overdueActions(db, new Date().toISOString().slice(0, 10)),
  );
  const today = new Date().toISOString().slice(0, 10);
  await timed('touchpointsPage(default)', () =>
    touchpointsPage(db, { filters: { subUnits: true }, pageSize: 25, today }),
  );
  await timed('actionsPage(default, st_10)', () =>
    actionsPage(db, {
      filters: { mine: true, status: 'open', subUnits: true },
      pageSize: 25,
      today,
      callerStaffId: 'st_10',
    }),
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
