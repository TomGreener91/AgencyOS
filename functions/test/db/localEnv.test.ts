import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveDatabaseUrl } from '../../src/db/localEnv';

const envFile = (contents: string): URL => {
  const path = join(mkdtempSync(join(tmpdir(), 'agencyos-env-')), '.env');
  writeFileSync(path, contents);
  return pathToFileURL(path);
};

describe('resolveDatabaseUrl', () => {
  it('reads DATABASE_URL from the root .env', () => {
    const file = envFile('VITE_X=1\nDATABASE_URL=postgresql://dev\n');
    expect(resolveDatabaseUrl({}, file)).toEqual({ url: 'postgresql://dev', fromShell: false });
  });

  it('prefers a DATABASE_URL set in the shell, and says so', () => {
    const file = envFile('DATABASE_URL=postgresql://dev\n');
    expect(resolveDatabaseUrl({ DATABASE_URL: 'postgresql://uat' }, file)).toEqual({
      url: 'postgresql://uat',
      fromShell: true,
    });
  });

  it('returns no URL when the file is missing or has none', () => {
    expect(resolveDatabaseUrl({}, envFile('VITE_X=1\n')).url).toBeUndefined();
    expect(
      resolveDatabaseUrl({}, pathToFileURL(join(tmpdir(), 'no-such-dir', '.env'))).url,
    ).toBeUndefined();
  });
});
