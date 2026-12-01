import { initializeApp, getApp, getApps } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  type Auth,
  type UserCredential,
} from 'firebase/auth';
import {
  CACHE_SIZE_UNLIMITED,
  clearIndexedDbPersistence,
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  type Firestore,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import firebaseTooling from '../../firebase.json';

/** True when a dev build talks to the local Firebase emulators instead of the live project. */
export const usingEmulators =
  import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

const EMULATOR_PROJECT_ID = 'demo-agencyos';
const emulators = firebaseTooling.emulators;

const appConfig = usingEmulators
  ? {
      ...firebaseConfig,
      projectId: EMULATOR_PROJECT_ID,
      storageBucket: `${EMULATOR_PROJECT_ID}.appspot.com`,
    }
  : firebaseConfig;

const connectAuth = (instance: Auth): Auth => {
  if (usingEmulators && !instance.emulatorConfig) {
    connectAuthEmulator(instance, `http://${emulators.auth.host}:${emulators.auth.port}`, {
      disableWarnings: true,
    });
  }
  return instance;
};

const app = getApps().length ? getApp() : initializeApp(appConfig);

const runtimeFlags = globalThis as {
  __agencyosEmulatorsConnected?: boolean;
  __agencyosFirestoreInitialized?: boolean;
};

const firestoreDatabaseId = usingEmulators ? undefined : firebaseConfig.firestoreDatabaseId;

const openFirestore = (): Firestore => {
  if (runtimeFlags.__agencyosFirestoreInitialized) {
    return firestoreDatabaseId === undefined
      ? getFirestore(app)
      : getFirestore(app, firestoreDatabaseId);
  }
  const settings = {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
      cacheSizeBytes: CACHE_SIZE_UNLIMITED,
    }),
  };
  const instance =
    firestoreDatabaseId === undefined
      ? initializeFirestore(app, settings)
      : initializeFirestore(app, settings, firestoreDatabaseId);
  runtimeFlags.__agencyosFirestoreInitialized = true;
  return instance;
};

export const auth = connectAuth(getAuth(app));
export const db = openFirestore();
export const storage = getStorage(app);
const functionsRegion: string = import.meta.env.VITE_FUNCTIONS_REGION || 'us-central1';

/** Functions organisation in the region the CRM Functions deploy to (`FUNCTIONS_REGION` on the server). */
export const functions = getFunctions(app, functionsRegion);

/** Base URL of the `api` Function: the local emulator in development, the deployed Function otherwise. */
export const apiBaseUrl = usingEmulators
  ? `http://${emulators.functions.host}:${emulators.functions.port}/${EMULATOR_PROJECT_ID}/${functionsRegion}/api`
  : `https://${functionsRegion}-${firebaseConfig.projectId}.cloudfunctions.net/api`;
export const googleProvider = new GoogleAuthProvider();

if (usingEmulators && !runtimeFlags.__agencyosEmulatorsConnected) {
  connectFirestoreEmulator(db, emulators.firestore.host, emulators.firestore.port);
  connectStorageEmulator(storage, emulators.storage.host, emulators.storage.port);
  connectFunctionsEmulator(functions, emulators.functions.host, emulators.functions.port);
  runtimeFlags.__agencyosEmulatorsConnected = true;
}

const CACHE_COMPLETE_PREFIX = 'crm-ref-complete:';

/** Names the localStorage marker recording that this project and database's cached copy of a collection is whole. */
export const cacheCompleteKey = (collectionName: string): string =>
  `${CACHE_COMPLETE_PREFIX}${appConfig.projectId}:${firestoreDatabaseId ?? '(default)'}:${collectionName}`;

const clearCacheCompleteMarkers = (): void => {
  try {
    const keys: string[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(CACHE_COMPLETE_PREFIX)) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Without localStorage no marker was ever written, so there is nothing to clear.
  }
};

/** Shuts Firestore down and deletes its IndexedDB cache and completeness markers, so a signed-out browser keeps no CRM data. */
export const clearLocalCache = async (): Promise<void> => {
  clearCacheCompleteMarkers();
  await terminate(db);
  await clearIndexedDbPersistence(db);
};

/**
 * Returns a secondary Firebase Auth instance so admins can provision accounts without signing out.
 */
export const getAdminAuth = (): Auth => {
  const adminAppName = 'firebase-admin-app';
  const adminApp =
    getApps().find((existing) => existing.name === adminAppName) ??
    initializeApp(appConfig, adminAppName);
  return connectAuth(getAuth(adminApp));
};

/**
 * Initiates interactive Google OAuth sign-in via popup.
 */
export const signInWithGoogle = (): Promise<UserCredential> =>
  signInWithPopup(auth, googleProvider);

/**
 * Signs in a staff member with email and password credentials.
 */
export const loginWithEmail = (email: string, password: string): Promise<UserCredential> =>
  signInWithEmailAndPassword(auth, email, password);

/**
 * Signs out the active Firebase user session.
 */
export const logOut = (): Promise<void> => auth.signOut();

export { createUserWithEmailAndPassword, sendPasswordResetEmail };
