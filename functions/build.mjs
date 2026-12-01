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
  // pg is CommonJS that requires Node built-ins, which an ESM bundle can't, so it loads from node_modules
  // like the Firebase SDKs (the deploy installs package.json's dependencies).
  external: ['firebase-admin', 'firebase-functions', 'pg'],
  tsconfig: 'tsconfig.json',
  logLevel: 'info',
};

if (process.argv.includes('--watch')) {
  const buildContext = await context(options);
  await buildContext.watch();
} else {
  await build(options);
}
