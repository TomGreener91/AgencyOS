// `npm run auth:debug-users`: gives every sample staff member a Firebase Auth sign-in with
// DEBUG_ACCOUNT_PASSWORD in FIREBASE_PROJECT_ID, using the Admin SDK's default credentials.
// The deploy runs it when ALLOW_DEBUG_LOGINS is true. UAT only: the password is in the page.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import * as data from '@/data/initialData';
import { provisionDebugUsers } from './debugUsers';

const projectId = process.env.FIREBASE_PROJECT_ID;
const password = process.env.DEBUG_ACCOUNT_PASSWORD;
if (!projectId)
  throw new Error('Set FIREBASE_PROJECT_ID to the project to create the sign-ins in.');
if (!password) throw new Error('Set DEBUG_ACCOUNT_PASSWORD first.');

const auth = getAuth(initializeApp({ projectId }));
const { created, updated } = await provisionDebugUsers(
  auth,
  data.STAFF.map(({ email, fullName }) => ({ email, fullName })),
  password,
);
console.info(
  `Debug sign-ins in ${projectId}: ${created.length} created, ${updated.length} updated.`,
);
