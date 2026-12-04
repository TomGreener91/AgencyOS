import { describe, expect, it } from 'vitest';
import { readFirebaseConfig } from '@/lib/firebaseConfig';

const live = {
  VITE_FIREBASE_API_KEY: 'key-1',
  VITE_FIREBASE_AUTH_DOMAIN: 'acme.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'acme',
  VITE_FIREBASE_STORAGE_BUCKET: 'acme.appspot.com',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '123',
  VITE_FIREBASE_APP_ID: '1:123:web:abc',
};

describe('readFirebaseConfig', () => {
  it('builds the web config from the VITE_FIREBASE_* settings', () => {
    expect(readFirebaseConfig(live, false)).toEqual({
      apiKey: 'key-1',
      authDomain: 'acme.firebaseapp.com',
      projectId: 'acme',
      storageBucket: 'acme.appspot.com',
      messagingSenderId: '123',
      appId: '1:123:web:abc',
    });
  });

  it('names every missing setting when a live build lacks them', () => {
    expect(() => readFirebaseConfig({ VITE_FIREBASE_API_KEY: 'key-1' }, false)).toThrow(
      /VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID/,
    );
  });

  it('needs no settings against the emulators, using the demo project', () => {
    expect(readFirebaseConfig({}, true)).toMatchObject({
      apiKey: 'demo-api-key',
      projectId: 'demo-agencyos',
      storageBucket: 'demo-agencyos.appspot.com',
    });
  });
});
