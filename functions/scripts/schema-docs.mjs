// Regenerates the column reference in docs/DATABASE.md from the latest Drizzle migration snapshot, so the
// documented schema always matches the migrations. Table groups and descriptions live in schema-docs.tables.json.
// Usage (from functions/): npm run docs:schema            rewrites docs/DATABASE.md
//                          npm run docs:schema -- --check fails if docs/DATABASE.md is out of date
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const metaDir = resolve(root, 'db', 'migrations', 'meta');
const docPath = resolve(root, '..', 'docs', 'DATABASE.md');
const START = '<!-- schema:start -->';
const END = '<!-- schema:end -->';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** The newest migration in the journal and its snapshot. */
function latestSnapshot() {
  const { entries } = readJson(resolve(metaDir, '_journal.json'));
  const last = entries.at(-1);
  if (!last) throw new Error('The migration journal has no entries.');
  const file = `${String(last.idx).padStart(4, '0')}_snapshot.json`;
  return { tag: last.tag, snapshot: readJson(resolve(metaDir, file)) };
}

const shortType = (type) =>
  type.replace('timestamp with time zone', 'timestamptz').replace('character varying', 'varchar');
const escapeCell = (value) => String(value).replace(/\|/g, '\\|');
const code = (value) => `\`${value}\``;

/** One table as a heading, its description, a column table and its keys, indexes and checks. */
function renderTable(table, description) {
  const foreignKeyNotes = {};
  for (const fk of Object.values(table.foreignKeys ?? {})) {
    const onDelete = fk.onDelete && fk.onDelete !== 'no action' ? `, on delete ${fk.onDelete}` : '';
    fk.columnsFrom.forEach((column, i) => {
      foreignKeyNotes[column] = `→ ${code(`${fk.tableTo}.${fk.columnsTo[i]}`)}${onDelete}`;
    });
  }
  const uniques = Object.values(table.uniqueConstraints ?? {});
  const uniqueColumns = new Set(
    uniques.filter((u) => u.columns.length === 1).map((u) => u.columns[0]),
  );

  const lines = [`#### ${code(table.name)}`, ''];
  if (description) lines.push(description, '');
  lines.push('| Column | Type | Null | Default | Notes |', '| --- | --- | --- | --- | --- |');
  for (const column of Object.values(table.columns)) {
    const notes = [];
    if (column.primaryKey) notes.push('PK');
    if (uniqueColumns.has(column.name) || column.isUnique) notes.push('unique');
    if (foreignKeyNotes[column.name]) notes.push(foreignKeyNotes[column.name]);
    const fallback = column.default === undefined ? '' : code(escapeCell(column.default));
    lines.push(
      `| ${code(column.name)} | ${shortType(column.type)} | ${column.notNull ? 'no' : 'yes'} | ${fallback} | ${notes.join('; ')} |`,
    );
  }

  const extras = [];
  for (const pk of Object.values(table.compositePrimaryKeys ?? {}))
    extras.push(`Primary key (${pk.columns.map(code).join(', ')})`);
  for (const unique of uniques.filter((u) => u.columns.length > 1))
    extras.push(`Unique (${unique.columns.map(code).join(', ')})`);
  for (const index of Object.values(table.indexes ?? {})) {
    const columns = index.columns
      .map((c) => code(`${c.expression}${c.asc === false ? ' desc' : ''}`))
      .join(', ');
    const where = index.where ? ` where ${code(escapeCell(index.where))}` : '';
    extras.push(
      `${index.isUnique ? 'Unique index' : 'Index'} ${code(index.name)} (${columns})${where}`,
    );
  }
  for (const check of Object.values(table.checkConstraints ?? {}))
    extras.push(`Check ${code(check.name)}: ${code(escapeCell(check.value))}`);
  if (extras.length) lines.push('', ...extras.map((extra) => `- ${extra}`));
  lines.push('');
  return lines.join('\n');
}

/** Every table, in the groups and order of schema-docs.tables.json. Fails on a table with no group, or a group naming a missing table. */
function renderSchema(snapshot) {
  const { groups } = readJson(resolve(import.meta.dirname, 'schema-docs.tables.json'));
  const tables = new Map(Object.values(snapshot.tables).map((t) => [t.name, t]));
  const placed = new Set();
  const out = [];
  for (const group of groups) {
    out.push(`### ${group.title}`, '');
    for (const [name, description] of Object.entries(group.tables)) {
      const table = tables.get(name);
      if (!table)
        throw new Error(`schema-docs.tables.json lists "${name}", which is not in the schema.`);
      placed.add(name);
      out.push(renderTable(table, description));
    }
  }
  const missing = [...tables.keys()].filter((name) => !placed.has(name));
  if (missing.length)
    throw new Error(
      `Add these tables, with a description, to functions/scripts/schema-docs.tables.json: ${missing.join(', ')}`,
    );
  const enums = Object.values(snapshot.enums ?? {});
  if (enums.length) {
    out.push('### Enums', '');
    for (const e of enums) out.push(`- ${code(e.name)}: ${e.values.map(code).join(', ')}`);
    out.push('');
  }
  return out.join('\n');
}

const { tag, snapshot } = latestSnapshot();
const doc = readFileSync(docPath, 'utf8');
const start = doc.indexOf(START);
const end = doc.indexOf(END);
if (start < 0 || end < start)
  throw new Error(`docs/DATABASE.md needs the ${START} and ${END} markers.`);

const raw = (
  doc.slice(0, start + START.length) +
  '\n\n' +
  renderSchema(snapshot) +
  '\n' +
  doc.slice(end)
).replace(/Schema as of migration `[^`]*`/, `Schema as of migration ${code(tag)}`);

// Format with the repo's Prettier, as the pre-commit hook does, so a regenerated doc matches the committed one.
const prettier = createRequire(resolve(root, '..', 'package.json'))('prettier');
const prettierConfig = (await prettier.resolveConfig(docPath)) ?? {};
const next = await prettier.format(raw, { ...prettierConfig, filepath: docPath });

if (process.argv.includes('--check')) {
  if (next !== doc) {
    console.error(
      'docs/DATABASE.md is out of date with the migrations. Run: npm --prefix functions run docs:schema',
    );
    process.exit(1);
  }
  console.log(`docs/DATABASE.md matches ${tag}.`);
} else {
  writeFileSync(docPath, next);
  console.log(`docs/DATABASE.md column reference regenerated from ${tag}.`);
}
