// Query tests against PGlite (in-memory Postgres). Separate from the Firestore emulator tests.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('../src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['test/db/**/*.test.ts'],
    testTimeout: 30_000,
  },
});
