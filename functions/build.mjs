// Bundles the CRM Functions into lib/index.js. Pure modules from ../src resolve through the
// tsconfig `@/*` path. `--watch` keeps rebuilding for the local Functions emulator.
import { build, context } from 'esbuild';

/** @type {import('esbuild').BuildOptions} */
const options = {
  absWorkingDir: import.meta.dirname,
  entryPoints: ['src/index.ts'],
  outfile: 'lib/index.js',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  // pg-native is pg's optional C binding, which the API doesn't use.
  external: ['firebase-admin', 'firebase-functions', 'pg-native'],
  tsconfig: 'tsconfig.json',
  logLevel: 'info',
};

if (process.argv.includes('--watch')) {
  const buildContext = await context(options);
  await buildContext.watch();
} else {
  await build(options);
}
