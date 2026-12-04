// Sign-in for `npm run dev:local`, which has no Firebase Auth: picking a sample staff member keeps
// their email in this tab, and each API call sends it as `local:<email>`. Only the local API accepts
// that token; the deployed API checks Firebase tokens.

/** The signed-in user as the app reads it: the same fields it uses from a Firebase user. */
export type SignedInUser = {
  email: string | null;
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
};

type Listener = (user: SignedInUser | null) => void;

const STORAGE_KEY = 'agencyos.localSignIn';
const listeners = new Set<Listener>();

const userFor = (email: string): SignedInUser => ({
  email,
  getIdToken: () => Promise.resolve(`local:${email}`),
});

const readStored = (): SignedInUser | null => {
  const email = globalThis.sessionStorage?.getItem(STORAGE_KEY);
  return email ? userFor(email) : null;
};

let current: SignedInUser | null = readStored();

const notify = (): void => listeners.forEach((listener) => listener(current));

/** Local sign-in state for the in-memory API; it lasts until the tab closes or you sign out. */
export const localSession = {
  get currentUser(): SignedInUser | null {
    return current;
  },

  /** Signs in as the sample staff member with this email. */
  signIn(email: string): Promise<void> {
    globalThis.sessionStorage?.setItem(STORAGE_KEY, email);
    current = userFor(email);
    notify();
    return Promise.resolve();
  },

  /** Signs out of the local session. */
  signOut(): Promise<void> {
    globalThis.sessionStorage?.removeItem(STORAGE_KEY);
    current = null;
    notify();
    return Promise.resolve();
  },

  /** Calls the listener now and on every sign-in change, like Firebase's onAuthStateChanged. */
  onChange(listener: Listener): () => void {
    listeners.add(listener);
    queueMicrotask(() => listener(current));
    return () => listeners.delete(listener);
  },
};
