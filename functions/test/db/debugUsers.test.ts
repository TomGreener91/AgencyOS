import type { CreateRequest, UpdateRequest, UserRecord } from 'firebase-admin/auth';
import { describe, expect, it } from 'vitest';
import {
  type DebugUserAuth,
  disableDebugUsers,
  provisionDebugUsers,
} from '../../src/auth/debugUsers';

const USERS = [
  { email: 'ron@agency.com', fullName: 'Ron Swanson' },
  { email: 'ben@agency.com', fullName: 'Ben Wyatt' },
];

/** A fake Admin Auth holding the given email-to-uid sign-ins, recording every write. */
const fakeAuth = (existing: Record<string, string>, lookupError?: Error) => {
  const created: CreateRequest[] = [];
  const updated: Array<[string, UpdateRequest]> = [];
  const auth: DebugUserAuth = {
    getUserByEmail: (email) => {
      if (lookupError) return Promise.reject(lookupError);
      const uid = existing[email];
      return uid
        ? Promise.resolve({ uid } as UserRecord)
        : Promise.reject(Object.assign(new Error('no user'), { code: 'auth/user-not-found' }));
    },
    createUser: (request) => {
      created.push(request);
      return Promise.resolve({ uid: `new_${request.email}` } as UserRecord);
    },
    updateUser: (uid, request) => {
      updated.push([uid, request]);
      return Promise.resolve({ uid } as UserRecord);
    },
  };
  return { auth, created, updated };
};

describe('provisionDebugUsers', () => {
  it('creates a sign-in for each sample staff member that has none', async () => {
    const { auth, created, updated } = fakeAuth({});

    const result = await provisionDebugUsers(auth, USERS, 'debug-pass');

    expect(result).toEqual({ created: ['ron@agency.com', 'ben@agency.com'], updated: [] });
    expect(created).toEqual([
      { email: 'ron@agency.com', password: 'debug-pass', displayName: 'Ron Swanson' },
      { email: 'ben@agency.com', password: 'debug-pass', displayName: 'Ben Wyatt' },
    ]);
    expect(updated).toEqual([]);
  });

  it('resets an existing sign-in to the current password and enables it, instead of creating another', async () => {
    const { auth, created, updated } = fakeAuth({ 'ron@agency.com': 'uid_ron' });

    const result = await provisionDebugUsers(auth, USERS, 'rotated-pass');

    expect(result).toEqual({ created: ['ben@agency.com'], updated: ['ron@agency.com'] });
    expect(updated).toEqual([
      ['uid_ron', { password: 'rotated-pass', displayName: 'Ron Swanson', disabled: false }],
    ]);
    expect(created.map((c) => c.email)).toEqual(['ben@agency.com']);
  });

  it('stops on any lookup failure other than a missing user, creating nothing', async () => {
    const denied = Object.assign(new Error('denied'), { code: 'auth/insufficient-permission' });
    const { auth, created } = fakeAuth({}, denied);

    await expect(provisionDebugUsers(auth, USERS, 'debug-pass')).rejects.toBe(denied);
    expect(created).toEqual([]);
  });
});

describe('disableDebugUsers', () => {
  it('disables each existing sign-in and skips emails with none, creating nothing', async () => {
    const { auth, created, updated } = fakeAuth({ 'ben@agency.com': 'uid_ben' });

    const result = await disableDebugUsers(auth, USERS);

    expect(result).toEqual({ disabled: ['ben@agency.com'] });
    expect(updated).toEqual([['uid_ben', { disabled: true }]]);
    expect(created).toEqual([]);
  });
});
