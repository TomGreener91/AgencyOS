import { initializeApp, getApp, getApps } from 'firebase/app';
import {
  connectAuthEmulator,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  type Auth,
  type UserCredential,
} from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
import firebaseTooling from '../../firebase.json';
import { EMULATOR_PROJECT_ID, readFirebaseConfig } from '@/lib/firebaseConfig';
import { localSession, type SignedInUser } from '@/lib/localSession';

/** True when a dev build talks to the local Firebase emulators instead of the live project. */
export const usingEmulators =
  import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

/** The local API's URL when a dev build runs with `npm run dev:local`: in-memory sample data, no Firebase. */
const localApiUrl = import.meta.env.DEV ? import.meta.env.VITE_LOCAL_API_URL?.trim() || '' : '';

/** True when a dev build talks to the local API instead of Firebase, signing in without Firebase Auth. */
export const usingLocalApi = Boolean(localApiUrl);

const emulators = firebaseTooling.emulators;

const appConfig = readFirebaseConfig(import.meta.env, usingEmulators || usingLocalApi);

const connectAuth = (instance: Auth): Auth => {
  if (usingEmulators && !instance.emulatorConfig) {
    connectAuthEmulator(instance, `http://${emulators.auth.host}:${emulators.auth.port}`, {
      disableWarnings: true,
    });
  }
  return instance;
};

const app = getApps().length ? getApp() : initializeApp(appConfig);

const runtimeFlags = globalThis as { __agencyosEmulatorsConnected?: boolean };

export const auth = connectAuth(getAuth(app));
export const storage = getStorage(app);
const functionsRegion: string = import.meta.env.VITE_FUNCTIONS_REGION || 'us-central1';

/** Functions organisation in the region the CRM Functions deploy to (`FUNCTIONS_REGION` on the server). */
export const functions = getFunctions(app, functionsRegion);

/** Base URL of the `api` Function: the local API or emulator in development, the deployed Function otherwise. */
export const apiBaseUrl = usingLocalApi
  ? localApiUrl
  : usingEmulators
    ? `http://${emulators.functions.host}:${emulators.functions.port}/${EMULATOR_PROJECT_ID}/${functionsRegion}/api`
    : `https://${functionsRegion}-${appConfig.projectId}.cloudfunctions.net/api`;
export const googleProvider = new GoogleAuthProvider();

if (usingEmulators && !runtimeFlags.__agencyosEmulatorsConnected) {
  connectStorageEmulator(storage, emulators.storage.host, emulators.storage.port);
  connectFunctionsEmulator(functions, emulators.functions.host, emulators.functions.port);
  runtimeFlags.__agencyosEmulatorsConnected = true;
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
 * Signs out the active session: Firebase's, or the local one under `npm run dev:local`.
 */
export const logOut = (): Promise<void> =>
  usingLocalApi ? localSession.signOut() : auth.signOut();

/**
 * Returns who is signed in, from Firebase Auth or, under `npm run dev:local`, the local session.
 */
export const currentSignIn = (): SignedInUser | null =>
  usingLocalApi ? localSession.currentUser : auth.currentUser;

/**
 * Calls the listener now and whenever the sign-in changes, from whichever source this build uses.
 */
export const onSignInChanged = (listener: (user: SignedInUser | null) => void): (() => void) =>
  usingLocalApi ? localSession.onChange(listener) : onAuthStateChanged(auth, listener);

/**
 * Signs in as a sample staff member under `npm run dev:local`; no password, as the data is fictional.
 */
export const signInLocally = (email: string): Promise<void> => localSession.signIn(email);

/**
 * Returns true when the active sign-in uses Firebase email/password authentication.
 */
export const usesPasswordSignIn = (): boolean =>
  !usingLocalApi &&
  Boolean(auth.currentUser?.providerData.some((provider) => provider.providerId === 'password'));

/**
 * Re-authenticates the signed-in user with their current password, then sets a new password.
 */
export const changePassword = async (
  currentPassword: string,
  newPassword: string,
): Promise<void> => {
  const user = auth.currentUser;
  if (!user?.email) {
    throw new Error('No signed-in email/password account is active.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
};

export { createUserWithEmailAndPassword, sendPasswordResetEmail };
