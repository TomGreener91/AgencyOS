// Entry point for the `crm` Functions codebase. build.mjs bundles it to lib/index.js, and every
// deployed Function is exported from here.
import { onRequest } from 'firebase-functions/v2/https';
import { REGION } from './config';
import { handleApiRequest } from './api';

/** The Postgres-backed API: each route checks the caller's sign-in and permission first. */
export const api = onRequest({ region: REGION, cors: true }, (req, res) =>
  handleApiRequest(req, res),
);
