import { getApp, getApps, initializeApp } from 'firebase-admin/app';

/** Initialises the Admin SDK once per instance, for Auth token verification. */
export const app = getApps().length > 0 ? getApp() : initializeApp();
