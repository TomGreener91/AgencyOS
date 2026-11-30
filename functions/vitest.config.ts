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
    env: { METADATA_SERVER_DETECTION: 'none' },
    // Every test file shares the one emulator database, so files must not run at the same time.
    fileParallelism: false,
  },
});
