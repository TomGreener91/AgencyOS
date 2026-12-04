// Who is calling, and may they use this page? Every API route runs this first. It verifies the
// Firebase sign-in token, finds the caller's staff record in Postgres and applies the same
// canAccess rule the browser's router uses.
import { getAuth } from 'firebase-admin/auth';
import { logger } from 'firebase-functions';
import { eq, or, sql } from 'drizzle-orm';
import type { Permission, PermissionAction, PermissionId, Staff } from '@/types';
import { canAccess } from '@/utils/permissions';
import '../admin';
import type { Db } from '../db/client';
import * as t from '../db/schema';

/** A refusal the API turns into an HTTP status and a message the app can show. */
export class ApiError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

/** Page and action pairs a route accepts (a caller passes when any one pair passes canAccess), or 'staff' for any signed-in staff member. */
export type Access = Array<[PermissionId, PermissionAction]> | 'staff';

/** Every module that lists projects, and so shows organisation names, may read them. */
export const PROJECT_READ: Array<[PermissionId, PermissionAction]> = [
  ['projects', 'view'],
  ['crm', 'view'],
  ['resources', 'view'],
  ['dashboard', 'view'],
  ['my_data', 'view'],
];

const ARCHIVED_MESSAGE = 'Your staff account has been archived. Please contact an administrator.';

/** The signed-in staff member a request acts for. */
export type Caller = { staffId: string; email: string };

/** Whether a signed-in caller holds an action on a page, for routes whose rule depends on the body. */
export async function callerCan(
  db: Db,
  caller: Caller,
  pageId: PermissionId,
  action: PermissionAction,
): Promise<boolean> {
  const [member] = await db
    .select({ id: t.staff.id, email: t.staff.email, fullName: t.staff.fullName })
    .from(t.staff)
    .where(eq(t.staff.id, caller.staffId));
  if (!member) return false;
  const assigned = await db
    .select({ id: t.permission.id, name: t.permission.name, access: t.permission.access })
    .from(t.staffPermission)
    .innerJoin(t.permission, eq(t.permission.id, t.staffPermission.permissionId))
    .where(eq(t.staffPermission.staffId, member.id));
  const staff = { ...member, permissionIds: assigned.map((p) => p.id) } as Staff;
  return canAccess(staff, assigned as Permission[], pageId, action);
}

/** Turns a bearer token into the sign-in it proves. The API checks Firebase tokens; the local API (npm run dev:local) passes its own. */
export type TokenVerifier = (token: string) => Promise<{ uid: string; email?: string }>;

const verifyFirebaseToken: TokenVerifier = (token) => getAuth().verifyIdToken(token);

const bearerToken = (header: string | undefined): string => {
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
  if (!token) throw new ApiError(401, 'Sign in to use AgencyOS.');
  return token;
};

/** Verifies the caller's token, refuses archived staff, and checks they hold any one of the route's permissions; returns who they are. */
export async function authorise(
  db: Db,
  authorization: string | undefined,
  access: Access,
  verifyToken: TokenVerifier = verifyFirebaseToken,
): Promise<Caller> {
  let uid: string;
  let email: string | undefined;
  try {
    ({ uid, email } = await verifyToken(bearerToken(authorization)));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.warn('[api] sign-in token rejected', { error: String(error) });
    throw new ApiError(401, 'Your sign-in has expired. Sign in again.');
  }

  // Matched by sign-in id first; by email only for a row no sign-in has claimed yet.
  const [member] = await db
    .select({
      id: t.staff.id,
      email: t.staff.email,
      fullName: t.staff.fullName,
      archived: t.staff.archived,
      authUid: t.staff.authUid,
    })
    .from(t.staff)
    .where(
      or(
        eq(t.staff.authUid, uid),
        email ? sql`lower(${t.staff.email}) = lower(${email})` : sql`false`,
      ),
    )
    .orderBy(sql`(${t.staff.authUid} = ${uid}) desc nulls last`)
    .limit(1);
  if (!member || (member.authUid !== null && member.authUid !== uid))
    throw new ApiError(
      403,
      'Your account is not registered as an authorized agency staff member. Please contact an administrator.',
    );

  if (member.archived) throw new ApiError(403, ARCHIVED_MESSAGE);

  const assigned = await db
    .select({ id: t.permission.id, name: t.permission.name, access: t.permission.access })
    .from(t.staffPermission)
    .innerJoin(t.permission, eq(t.permission.id, t.staffPermission.permissionId))
    .where(eq(t.staffPermission.staffId, member.id));
  const staff = { ...member, permissionIds: assigned.map((p) => p.id) } as Staff;
  if (
    access !== 'staff' &&
    !access.some(([pageId, action]) => canAccess(staff, assigned as Permission[], pageId, action))
  ) {
    throw new ApiError(403, 'You do not have access to this page.');
  }

  await db
    .update(t.staff)
    .set({ authUid: uid })
    .where(sql`${t.staff.id} = ${member.id} and ${t.staff.authUid} is null`);
  return { staffId: member.id, email: member.email };
}
