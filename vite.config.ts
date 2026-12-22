import { defineConfig, loadEnv } from 'vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import checker from 'vite-plugin-checker';
import path from 'path';
import vueDevTools from 'vite-plugin-vue-devtools';
import csp from '@greener-games/vite-csp';
import deterministicPort from '@greener-games/vite-deterministic-port';
import screenSize from '@greener-games/vite-screen-size';
import branding from '@greener-games/vite-branding';
import { brandingOptions } from './branding.config';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/** The latest release tag behind the commit being built; releases tag without bumping package.json. */
function appVersion(): string {
  try {
    const tag = execSync('git describe --tags --abbrev=0 --match "v*"', {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return tag.toString().trim().slice(1);
  } catch {
    return pkg.version;
  }
}

/** The Firebase sign-in frame's host; instances set their own at build time. */
const authDomain =
  loadEnv('production', process.cwd(), 'VITE_FIREBASE_').VITE_FIREBASE_AUTH_DOMAIN ||
  'agencyos-45802.firebaseapp.com';

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
  },
  plugins: [
    branding(brandingOptions),
    vue(),
    tailwindcss(),
    {
      ...csp({
        policy: {
          'default-src': ["'self'"],
          'script-src': ["'self'", 'https://apis.google.com'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'img-src': [
            "'self'",
            'data:',
            'blob:',
            'https://lh3.googleusercontent.com',
            'https://firebasestorage.googleapis.com',
            'https://www.gstatic.com',
          ],
          'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
          'connect-src': [
            "'self'",
            'https://*.googleapis.com',
            'https://*.firebaseio.com',
            'wss://*.firebaseio.com',
            'https://*.cloudfunctions.net',
            'https://identitytoolkit.googleapis.com',
            'https://securetoken.googleapis.com',
            'https://firebasestorage.googleapis.com',
          ],
          'frame-src': ["'self'", `https://${authDomain}`, 'https://accounts.google.com'],
        },
      }),
      apply: 'build',
    },
    checker({
      enableBuild: false,
      typescript: true,
      vueTsc: true,
      eslint: {
        useFlatConfig: true,
        lintCommand: 'eslint src',
      },
      stylelint: { lintCommand: 'stylelint "./**/*.{css,vue}"' },
    }),
    vueDevTools(),
    deterministicPort(),
    screenSize(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json'],
  },
});
