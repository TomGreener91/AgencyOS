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
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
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
export const auth = connectAuth(getAuth(app));
export const db = usingEmulators
  ? getFirestore(app)
  : getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);
/** Functions client in the region the CRM Functions deploy to (`FUNCTIONS_REGION` on the server). */
export const functions = getFunctions(app, import.meta.env.VITE_FUNCTIONS_REGION || 'us-central1');
export const googleProvider = new GoogleAuthProvider();

const connected = globalThis as { __agencyosEmulatorsConnected?: boolean };
if (usingEmulators && !connected.__agencyosEmulatorsConnected) {
  connectFirestoreEmulator(db, emulators.firestore.host, emulators.firestore.port);
  connectStorageEmulator(storage, emulators.storage.host, emulators.storage.port);
  connectFunctionsEmulator(functions, emulators.functions.host, emulators.functions.port);
  connected.__agencyosEmulatorsConnected = true;
}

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
