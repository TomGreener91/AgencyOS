import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '@/services/api.service';
import { useAuthStore } from '@/stores/auth.store';
import type { Session } from '@/services/types';

const { getSession, logOut, signIn } = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<Session>>(),
  logOut: vi.fn<() => Promise<void>>(),
  signIn: { fire: (_user: { email: string | null } | null) => {} },
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (
    _auth: unknown,
    listener: (user: { email: string | null } | null) => void,
  ) => {
    signIn.fire = listener;
    return () => {};
  },
}));
vi.mock('@/lib/firebase', () => ({
  auth: {},
  logOut,
}));
vi.mock('@/services/data.service', () => ({ dataService: { getSession } }));
vi.mock('@/utils/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const session: Session = {
  staff: {
    id: 'st_10',
    fullName: 'Ron Swanson',
    email: 'ron@agency.com',
    teamId: 't1',
    officeId: 'o1',
    jobTitle: 'Director',
    workingDays: [1, 2, 3, 4, 5],
    startDate: '2020-01-01',
    permissionIds: ['perm_admin'],
  },
  permissions: [{ id: 'perm_admin', name: 'Administrator', access: {} }],
  leaveAllowances: [{ year: 2026, base: 200, brought: 0, sold: 0, carryOver: 0 }],
};

const signInAs = async (email: string | null) => {
  const store = useAuthStore();
  const ready = store.initAuth();
  signIn.fire(email === null ? { email: null } : { email });
  await ready;
  return store;
};

describe('auth store sign-in', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    getSession.mockReset();
    logOut.mockReset().mockResolvedValue();
  });

  it('loads the staff member, permissions and allowances from one session call', async () => {
    getSession.mockResolvedValue(session);

    const store = await signInAs('ron@agency.com');

    expect(getSession).toHaveBeenCalledTimes(1);
    expect(store.currentUser?.id).toBe('st_10');
    expect(store.currentUser?.leaveAllowances).toEqual(session.leaveAllowances);
    expect(store.permissions).toEqual(session.permissions);
    expect(store.authError).toBeNull();
  });

  it('keeps the error banner when the sign-out fires the listener again with no user', async () => {
    const message = 'Your staff account has been archived. Please contact an administrator.';
    getSession.mockRejectedValueOnce(new ApiRequestError(403, message, true));
    getSession.mockRejectedValueOnce(new ApiRequestError(401, 'Your sign-in has expired.', true));
    logOut.mockImplementation(async () => {
      signIn.fire(null);
      await Promise.resolve();
    });

    const refused = await signInAs('ron@agency.com');
    await vi.waitFor(() => expect(refused.isLoading).toBe(false));
    expect(refused.authError).toBe(`Access Denied: ${message}`);

    signIn.fire({ email: 'ron@agency.com' });
    await vi.waitFor(() => expect(logOut).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(refused.isLoading).toBe(false));
    expect(refused.authError).toBe(
      'Unable to verify your agency profile right now. Please refresh or try again.',
    );
  });

  it("shows the API's refusal message and signs out when /me answers 403", async () => {
    const message = 'Your staff account has been archived. Please contact an administrator.';
    getSession.mockRejectedValue(new ApiRequestError(403, message, true));

    const store = await signInAs('ron@agency.com');

    expect(store.authError).toBe(`Access Denied: ${message}`);
    expect(store.currentUser).toBeNull();
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it('a 403 without an API message shows the generic error and signs out so the next sign-in fires', async () => {
    getSession.mockRejectedValue(new ApiRequestError(403, 'Something went wrong. Try again.'));

    const store = await signInAs('ron@agency.com');

    expect(store.authError).toBe(
      'Unable to verify your agency profile right now. Please refresh or try again.',
    );
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it('keeps the sign-in and offers a retry when the server cannot be reached', async () => {
    getSession.mockRejectedValue(new ApiRequestError(0, "Can't reach the AgencyOS server."));

    const store = await signInAs('ron@agency.com');

    expect(store.sessionError).toBe("Can't reach the AgencyOS server.");
    expect(store.currentUser).toBeNull();
    expect(store.authReady).toBe(true);
    expect(logOut).not.toHaveBeenCalled();
  });

  it('offers a retry without signing out when the server fails with a 5xx', async () => {
    getSession.mockRejectedValue(new ApiRequestError(500, 'Something went wrong. Try again.'));

    const store = await signInAs('ron@agency.com');

    expect(store.sessionError).toBe('Something went wrong. Try again.');
    expect(logOut).not.toHaveBeenCalled();
  });

  it('retrySession loads the staff member once the server answers', async () => {
    getSession
      .mockRejectedValueOnce(new ApiRequestError(0, "Can't reach the AgencyOS server."))
      .mockResolvedValueOnce(session);

    const store = await signInAs('ron@agency.com');
    await store.retrySession();

    expect(getSession).toHaveBeenCalledTimes(2);
    expect(store.currentUser?.id).toBe('st_10');
    expect(store.sessionError).toBeNull();
  });

  it('keeps the generic message and signs out for other failures', async () => {
    getSession.mockRejectedValue(new Error('Unexpected reply'));

    const store = await signInAs('ron@agency.com');

    expect(store.authError).toBe(
      'Unable to verify your agency profile right now. Please refresh or try again.',
    );
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it('signs out after a 401 so signing in again fires the listener', async () => {
    getSession.mockRejectedValue(
      new ApiRequestError(401, 'Your sign-in has expired. Sign in again.'),
    );

    const store = await signInAs('ron@agency.com');

    expect(store.authError).toBe(
      'Unable to verify your agency profile right now. Please refresh or try again.',
    );
    expect(store.currentUser).toBeNull();
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it('keeps the error banner when the sign-out itself fails', async () => {
    getSession.mockRejectedValue(new TypeError('network down'));
    logOut.mockRejectedValue(new Error('sign-out failed'));

    const store = await signInAs('ron@agency.com');

    expect(store.authError).toBe(
      'Unable to verify your agency profile right now. Please refresh or try again.',
    );
    expect(logOut).toHaveBeenCalledTimes(1);
  });

  it('refuses a provider that supplies no email without calling the API', async () => {
    const store = await signInAs(null);

    expect(getSession).not.toHaveBeenCalled();
    expect(store.authError).toContain('did not supply a verified email');
    expect(logOut).toHaveBeenCalledTimes(1);
  });
});
