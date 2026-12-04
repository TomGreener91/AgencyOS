// `npm run auth:debug-users`: matches the sample staff's Firebase Auth sign-ins in FIREBASE_PROJECT_ID
// to ALLOW_DEBUG_LOGINS, using the Admin SDK's default credentials. On ("true"): creates them, or
// re-enables them, with DEBUG_ACCOUNT_PASSWORD. Off: disables them, so the public password stops
// working. The database is never touched. Every deploy runs it.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import * as data from '@/data/initialData';
import { disableDebugUsers, provisionDebugUsers } from './debugUsers';

const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId)
  throw new Error('Set FIREBASE_PROJECT_ID to the project to create the sign-ins in.');

const auth = getAuth(initializeApp({ projectId }));
const users = data.STAFF.map(({ email, fullName }) => ({ email, fullName }));

if (process.env.ALLOW_DEBUG_LOGINS === 'true') {
  const password = process.env.DEBUG_ACCOUNT_PASSWORD;
  if (!password) throw new Error('Set DEBUG_ACCOUNT_PASSWORD first.');
  const { created, updated } = await provisionDebugUsers(auth, users, password);
  console.info(
    `Debug sign-ins in ${projectId}: ${created.length} created, ${updated.length} updated and enabled.`,
  );
} else {
  const { disabled } = await disableDebugUsers(auth, users);
  console.info(`Debug logins are off: ${disabled.length} sign-ins disabled in ${projectId}.`);
}
