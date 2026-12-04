// Firebase Auth sign-ins for the sample staff, so the login screen's debug accounts work on a
// deployed project where public sign-up is disabled. The Admin SDK is not bound by that setting.
import type { Auth, UserRecord } from 'firebase-admin/auth';

/** The Admin SDK calls provisioning needs, so tests can pass a fake. */
export type DebugUserAuth = Pick<Auth, 'getUserByEmail' | 'createUser' | 'updateUser'>;

/** A sample staff member to give a sign-in. */
export type DebugUser = { email: string; fullName: string };

const isUserNotFound = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === 'auth/user-not-found';

const findUser = (auth: DebugUserAuth, email: string): Promise<UserRecord | null> =>
  auth.getUserByEmail(email).catch((error: unknown): UserRecord | null => {
    if (isUserNotFound(error)) return null;
    throw error;
  });

/** Disables each existing sign-in, so the public debug password stops working; it is not deleted, so turning debug logins back on restores it. */
export async function disableDebugUsers(
  auth: DebugUserAuth,
  users: DebugUser[],
): Promise<{ disabled: string[] }> {
  const disabled: string[] = [];
  for (const { email } of users) {
    const existing = await findUser(auth, email);
    if (!existing || existing.disabled) continue;
    await auth.updateUser(existing.uid, { disabled: true });
    disabled.push(email);
  }
  return { disabled };
}

/** Creates each missing sign-in and resets existing ones to `password` and enabled, so the accounts always match the password built into the page. */
export async function provisionDebugUsers(
  auth: DebugUserAuth,
  users: DebugUser[],
  password: string,
): Promise<{ created: string[]; updated: string[] }> {
  const created: string[] = [];
  const updated: string[] = [];
  for (const { email, fullName } of users) {
    const existing = await findUser(auth, email);
    if (existing) {
      await auth.updateUser(existing.uid, { password, displayName: fullName, disabled: false });
      updated.push(email);
    } else {
      await auth.createUser({ email, password, displayName: fullName });
      created.push(email);
    }
  }
  return { created, updated };
}
