import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { DATABASE_ID } from './config';

const app = getApps().length > 0 ? getApp() : initializeApp();

/** Admin Firestore on the CRM database, shared so each instance initialises the SDK once. */
export const db: Firestore = getFirestore(app, DATABASE_ID);
