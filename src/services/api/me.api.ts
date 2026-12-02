import { apiGet } from '@/services/api.service';
import type { Session } from '@/services/types';

/** Loads the signed-in staff member's session from the API; a 403 carries the message to show on the sign-in screen. */
export const getSession = (): Promise<Session> => apiGet<Session>('/me');
