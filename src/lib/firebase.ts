
import { initializeApp, getApp, getApps } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  onAuthStateChanged, 
  User, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  sendPasswordResetEmail
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

// Secondary app instance for Admin actions (creating users without logging out)
export const getAdminAuth = () => {
  const adminAppName = 'firebase-admin-app';
  const adminApp = getApps().find(a => a.name === adminAppName) || initializeApp(firebaseConfig, adminAppName);
  return getAuth(adminApp);
};

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const loginWithEmail = (email: string, pass: string) => signInWithEmailAndPassword(auth, email, pass);
export { createUserWithEmailAndPassword, sendPasswordResetEmail };
export const logOut = () => auth.signOut();

// Connection Test as requested in system instructions
async function testConnection() {
  try {
    // We use a dummy doc to test. Note: This might fail if rules are strictly denying 'test' collection,
    // but the system instruction says call getFromServer to test the connection.
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if(error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();
