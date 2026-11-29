/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DEBUG_ACCOUNT_PASSWORD?: string;
  /** "true" to point a dev build at the local Firebase emulators (set by `npm run dev`). */
  readonly VITE_USE_FIREBASE_EMULATORS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default component;
}
