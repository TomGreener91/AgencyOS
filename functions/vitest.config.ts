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
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
    // The emulator needs no credentials. Skip the Admin SDK's slow probe for a GCE metadata server.
    // An empty CRM_DATABASE_ID keeps db on (default), the database clearFirestore() empties.
    env: { METADATA_SERVER_DETECTION: 'none', CRM_DATABASE_ID: '' },
    // Every test file shares the one emulator database, so files must not run at the same time.
    fileParallelism: false,
  },
});
