/// <reference types="vite/client" />
/// <reference types="@greener-games/vite-branding/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_DEBUG_ACCOUNT_PASSWORD?: string;
  /** "true" to show the debug accounts in a deployed build, for UAT on sample data only. */
  readonly VITE_ALLOW_DEBUG_LOGINS?: string;
  /** Comma-separated sign-in providers to show ("google,email"). Defaults to both when unset. */
  readonly VITE_AUTH_PROVIDERS?: string;
  /** "true" to point a dev build at the local Firebase emulators (set by `npm run dev`). */
  readonly VITE_USE_FIREBASE_EMULATORS?: string;
  /** The local API's URL, set by `npm run dev:local`: no Firebase, in-memory sample data. Ignored outside dev builds. */
  readonly VITE_LOCAL_API_URL?: string;
  /** CRM Functions region; must match FUNCTIONS_REGION in functions/.env.<projectId>. Default us-central1. */
  readonly VITE_FUNCTIONS_REGION?: string;
  /** Firebase web app settings for a deployed build (Project settings > Your apps). Unused against the emulators. */
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default component;
}
