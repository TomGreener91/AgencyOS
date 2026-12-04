import { apiGet } from '@/services/api.service';
import type { Session } from '@/services/types';

/** Longest wait for the session, so a cold or stuck API shows Retry rather than an endless loading screen. */
const SESSION_TIMEOUT_MS = 30_000;

/** Loads the signed-in staff member's session from the API; a 403 carries the message to show on the sign-in screen. */
export const getSession = (): Promise<Session> =>
  apiGet<Session>('/me', {}, { timeoutMs: SESSION_TIMEOUT_MS });
