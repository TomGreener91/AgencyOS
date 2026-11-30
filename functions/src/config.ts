/** Firestore database the CRM Functions use, from CRM_DATABASE_ID in functions/.env.<projectId>. */
export const DATABASE_ID = process.env.CRM_DATABASE_ID || '(default)';

/** Region the CRM Functions deploy to. The web app's VITE_FUNCTIONS_REGION must match it. */
export const REGION = process.env.FUNCTIONS_REGION || 'us-central1';
