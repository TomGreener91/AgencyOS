// Sign-in for the local API (npm run dev:local) only. The browser sends `local:<email>` for a staff
// member of the in-memory sample data; the deployed API never uses this and checks Firebase tokens.
import { sql } from 'drizzle-orm';
import type { TokenVerifier } from '../api/access';
import type { Db } from '../db/client';
import * as t from '../db/schema';

const PREFIX = 'local:';

/** Accepts `local:<email>` for any staff member in the given database, signing in as their own sign-in id. */
export const localTokenVerifier =
  (db: () => Db): TokenVerifier =>
  async (token) => {
    if (!token.startsWith(PREFIX)) throw new Error('Not a local sign-in token.');
    const email = token.slice(PREFIX.length).trim();
    const [member] = await db()
      .select({ id: t.staff.id, email: t.staff.email, authUid: t.staff.authUid })
      .from(t.staff)
      .where(sql`lower(${t.staff.email}) = lower(${email})`)
      .limit(1);
    if (!member) throw new Error(`No staff member has the email ${email}.`);
    return { uid: member.authUid ?? `local-${member.id}`, email: member.email };
  };
