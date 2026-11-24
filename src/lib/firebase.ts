import { initializeApp, getApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  type Auth,
  type UserCredential,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

/**
 * Returns a secondary Firebase Auth instance so admins can provision accounts without signing out.
 */
export const getAdminAuth = (): Auth => {
  const adminAppName = 'firebase-admin-app';
  const adminApp =
    getApps().find((existing) => existing.name === adminAppName) ??
    initializeApp(firebaseConfig, adminAppName);
  return getAuth(adminApp);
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
