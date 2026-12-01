// Guards the CRM's scale design: touchpoints, actions and level history are only ever read through
// limited queries, counts or callables, never whole. Fails when app or Functions code brings back a
// whole-collection reader or reads one of those collections without a query.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../..', import.meta.url));
const sourceDirs = ['src', join('functions', 'src')];

const WHOLE_READERS = /getAllEngagements|getActions\(|getLevelHistory\(/;
const UNQUERIED_READ =
  /(?:getDocs|onSnapshot)\(\s*collection\(\s*db\s*,\s*['"](?:engagements|actions|levelHistory)['"]/;

const isSource = (name: string): boolean =>
  /\.(ts|vue)$/.test(name) && !/\.(test|spec)\.ts$/.test(name);

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(path);
    return isSource(entry.name) ? [path] : [];
  });

const offenders = (pattern: RegExp): string[] =>
  sourceDirs
    .flatMap((dir) => sourceFiles(join(root, dir)))
    .filter((file) => pattern.test(readFileSync(file, 'utf8')))
    .map((file) => relative(root, file));

describe('no whole activity reads', () => {
  it('has no whole-collection readers for touchpoints, actions or level history', () =>
    expect(offenders(WHOLE_READERS)).toEqual([]));

  it('reads those collections only through query()', () =>
    expect(offenders(UNQUERIED_READ)).toEqual([]));
});
