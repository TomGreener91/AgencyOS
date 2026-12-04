// Email and password sign-ins for staff an admin adds in the app. The Admin SDK creates them, so this
// works on a deployed project, where public sign-up from the page is off.
import type { Auth } from 'firebase-admin/auth';
import { logger } from 'firebase-functions';
import type { StaffSignIn } from '@/services/types';

/** The Admin SDK call creating a sign-in needs, so tests can pass a fake. */
export type SignInAuth = Pick<Auth, 'createUser'>;

/** A new sign-in's outcome; `uid` is set only when one was made, for the API to link it to the staff row. */
export type SignInOutcome = { signIn: StaffSignIn; uid?: string };

const codeOf = (error: unknown): string =>
  typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';

const REASONS: Record<string, string> = {
  'auth/invalid-password': "The password does not meet the project's password rules.",
  'auth/password-does-not-meet-requirements':
    "The password does not meet the project's password rules.",
  'auth/invalid-email': 'The email address cannot be used for a sign-in.',
};

/** Creates a staff member's sign-in. One that already exists for the email is left alone: the API links it at their first sign-in. */
export async function createStaffSignIn(
  auth: SignInAuth,
  { email, password, fullName }: { email: string; password: string; fullName: string },
): Promise<SignInOutcome> {
  try {
    const { uid } = await auth.createUser({ email, password, displayName: fullName });
    return { signIn: { status: 'created' }, uid };
  } catch (error) {
    const code = codeOf(error);
    if (code === 'auth/email-already-exists') return { signIn: { status: 'exists' } };
    logger.warn('[staff] sign-in not created', { code, error: String(error) });
    return {
      signIn: {
        status: 'failed',
        message:
          REASONS[code] ??
          'Firebase Auth refused it. Add the sign-in in the Firebase console instead.',
      },
    };
  }
}
