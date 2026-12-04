import type { CreateRequest, UserRecord } from 'firebase-admin/auth';
import { describe, expect, it } from 'vitest';
import { createStaffSignIn, type SignInAuth } from '../../src/auth/staffSignIn';

const NEW_STARTER = { email: 'jane@agency.com', password: 'first-pass', fullName: 'Jane Doe' };

/** A fake Admin Auth whose createUser answers with `uid`, or rejects with an error carrying `code`. */
const fakeAuth = (outcome: { uid: string } | { code: string }) => {
  const requests: CreateRequest[] = [];
  const auth: SignInAuth = {
    createUser: (request) => {
      requests.push(request);
      return 'uid' in outcome
        ? Promise.resolve({ uid: outcome.uid } as UserRecord)
        : Promise.reject(Object.assign(new Error(outcome.code), { code: outcome.code }));
    },
  };
  return { auth, requests };
};

describe('createStaffSignIn', () => {
  it('creates the sign-in with the name and password and returns its uid', async () => {
    const { auth, requests } = fakeAuth({ uid: 'uid_jane' });

    expect(await createStaffSignIn(auth, NEW_STARTER)).toEqual({
      signIn: { status: 'created' },
      uid: 'uid_jane',
    });
    expect(requests).toEqual([
      { email: 'jane@agency.com', password: 'first-pass', displayName: 'Jane Doe' },
    ]);
  });

  it('reports an existing sign-in for the email without a uid, so nothing is linked yet', async () => {
    const { auth } = fakeAuth({ code: 'auth/email-already-exists' });

    expect(await createStaffSignIn(auth, NEW_STARTER)).toEqual({ signIn: { status: 'exists' } });
  });

  it("explains a password the project's rules refuse", async () => {
    const { auth } = fakeAuth({ code: 'auth/password-does-not-meet-requirements' });

    expect(await createStaffSignIn(auth, NEW_STARTER)).toEqual({
      signIn: {
        status: 'failed',
        message: "The password does not meet the project's password rules.",
      },
    });
  });

  it('points to the Firebase console for any other refusal', async () => {
    const { auth } = fakeAuth({ code: 'auth/insufficient-permission' });

    const { signIn, uid } = await createStaffSignIn(auth, NEW_STARTER);

    expect(uid).toBeUndefined();
    expect(signIn).toMatchObject({ status: 'failed' });
    expect(signIn.status === 'failed' && signIn.message).toContain('Firebase console');
  });
});
