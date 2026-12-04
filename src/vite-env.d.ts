/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DEBUG_ACCOUNT_PASSWORD?: string;
  /** "true" to show the debug accounts in a deployed build, for UAT on sample data only. */
  readonly VITE_ALLOW_DEBUG_LOGINS?: string;
  /** "true" to point a dev build at the local Firebase emulators (set by `npm run dev`). */
  readonly VITE_USE_FIREBASE_EMULATORS?: string;
  /** CRM Functions region; must match FUNCTIONS_REGION in functions/.env.<projectId>. Default us-central1. */
  readonly VITE_FUNCTIONS_REGION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default component;
}
