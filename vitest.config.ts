import { fileURLToPath } from 'node:url';
import branding from '@greener-games/vite-branding';
import { defineConfig } from 'vitest/config';
import { brandingOptions } from './branding.config';

export default defineConfig({
  plugins: [branding(brandingOptions)],
  define: { __APP_VERSION__: JSON.stringify('0.0.0-test') },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
