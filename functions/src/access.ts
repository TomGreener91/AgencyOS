// The page permission check every CRM callable runs first. It reads the caller's staff record and
// the roles, then applies the same canAccess rule the browser's router uses (src/utils/permissions.ts).
import { HttpsError } from 'firebase-functions/v2/https';
import type { Permission, PermissionId, Staff } from '@/types';
import { canAccess } from '@/utils/permissions';
import { db } from './admin';

const ROLES_CAP = 200;

/** Reads a callable counts, for its one structured log line. */
export type Usage = { reads: number };

/** Loads the caller's staff record and roles, and throws unless they may view the page. */
export async function requirePageAccess(
  callerEmail: string | undefined,
  pageId: PermissionId,
  usage: Usage,
): Promise<Staff> {
  if (!callerEmail) throw new HttpsError('unauthenticated', 'Sign in to read CRM data.');
  const [found, roles] = await Promise.all([
    db.collection('staff').where('email', '==', callerEmail).limit(1).get(),
    db.collection('configurations').doc('master').collection('permissions').limit(ROLES_CAP).get(),
  ]);
  usage.reads += Math.max(1, found.size) + Math.max(1, roles.size);
  const staffDoc = found.docs[0];
  const staff = staffDoc ? ({ ...staffDoc.data(), id: staffDoc.id } as Staff) : undefined;
  const permissions = roles.docs.map((d) => ({ ...d.data(), id: d.id }) as Permission);
  if (!canAccess(staff, permissions, pageId)) {
    throw new HttpsError('permission-denied', 'You do not have access to this CRM page.');
  }
  return staff as Staff;
}
