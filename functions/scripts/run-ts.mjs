// Runs a TypeScript script from functions/ with the same `@/*` paths the Functions use:
// esbuild bundles it to a temporary file under node_modules/.cache, then Node runs it. Usage: node scripts/run-ts.mjs <file.ts>
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = process.argv[2];
if (!entry) throw new Error('Usage: node scripts/run-ts.mjs <file.ts>');

// Inside node_modules, so the bundle's bare imports resolve and git ignores it.
const cache = resolve(import.meta.dirname, '..', 'node_modules', '.cache', 'run-ts');
mkdirSync(cache, { recursive: true });
const dir = mkdtempSync(join(cache, 'run-'));
const outfile = join(dir, 'script.mjs');
try {
  await build({
    absWorkingDir: resolve(import.meta.dirname, '..'),
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    tsconfig: 'tsconfig.json',
    logLevel: 'warning',
  });
  await import(pathToFileURL(outfile).href);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
