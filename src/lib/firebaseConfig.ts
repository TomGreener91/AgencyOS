import type { FirebaseOptions } from 'firebase/app';

/** The project the local emulators run as; it needs no real Firebase settings. */
export const EMULATOR_PROJECT_ID = 'demo-agencyos';

const SETTINGS = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'VITE_FIREBASE_APP_ID',
} as const;

/**
 * Builds the Firebase web config from VITE_FIREBASE_* settings, so each deployment names its own
 * project without code changes. Against the emulators it uses the demo project instead.
 */
export function readFirebaseConfig(
  env: Partial<Record<string, string>>,
  usingEmulators: boolean,
): FirebaseOptions {
  if (usingEmulators) {
    return {
      apiKey: 'demo-api-key',
      authDomain: `${EMULATOR_PROJECT_ID}.firebaseapp.com`,
      projectId: EMULATOR_PROJECT_ID,
      storageBucket: `${EMULATOR_PROJECT_ID}.appspot.com`,
      appId: 'demo-app-id',
    };
  }
  const missing = Object.values(SETTINGS).filter((name) => !env[name]?.trim());
  if (missing.length) {
    throw new Error(`Set ${missing.join(', ')} for this build (see .env.example).`);
  }
  return Object.fromEntries(
    Object.entries(SETTINGS).map(([key, name]) => [key, env[name]?.trim()]),
  );
}
