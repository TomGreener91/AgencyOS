// Writes the admin lists. A save is an upsert by id; "delete" archives, as the app always has.
import { eq } from 'drizzle-orm';
import type { Office, Permission, Region, Sector, StaffRole, Team } from '@/types';
import type { Db } from '../client';
import * as t from '../schema';

type Named = Team | Region | Sector;

const named = (item: Named) => ({ name: item.name, archived: item.archived ?? false });

/** Creates or replaces a team. */
export async function saveTeam(db: Db, item: Team): Promise<void> {
  await db
    .insert(t.team)
    .values({ id: item.id, ...named(item) })
    .onConflictDoUpdate({ target: t.team.id, set: named(item) });
}

/** Creates or replaces a region. */
export async function saveRegion(db: Db, item: Region): Promise<void> {
  await db
    .insert(t.region)
    .values({ id: item.id, ...named(item) })
    .onConflictDoUpdate({ target: t.region.id, set: named(item) });
}

/** Creates or replaces a sector. */
export async function saveSector(db: Db, item: Sector): Promise<void> {
  await db
    .insert(t.sector)
    .values({ id: item.id, ...named(item) })
    .onConflictDoUpdate({ target: t.sector.id, set: named(item) });
}

/** Creates or replaces an office; a region that does not exist fails on the foreign key. */
export async function saveOffice(db: Db, item: Office): Promise<void> {
  const row = { ...named(item), regionId: item.regionId };
  await db
    .insert(t.office)
    .values({ id: item.id, ...row })
    .onConflictDoUpdate({ target: t.office.id, set: row });
}

/** Creates or replaces a role rate card. */
export async function saveRole(db: Db, item: StaffRole): Promise<void> {
  const row = {
    roleName: item.roleName,
    band: item.band,
    rates: {
      hourlyRate: item.hourlyRate,
      ...(item.dailyRate === undefined ? {} : { dailyRate: item.dailyRate }),
    },
    effectiveDate: item.effectiveDate,
    archived: item.archived ?? false,
  };
  await db
    .insert(t.role)
    .values({ id: item.id, ...row })
    .onConflictDoUpdate({ target: t.role.id, set: row });
}

/** Creates or replaces a permission set. */
export async function savePermission(db: Db, item: Permission): Promise<void> {
  const row = { name: item.name, access: item.access, archived: item.archived ?? false };
  await db
    .insert(t.permission)
    .values({ id: item.id, ...row })
    .onConflictDoUpdate({ target: t.permission.id, set: row });
}

/** The tables "delete" archives in. */
export type ArchivableTable =
  | typeof t.team
  | typeof t.region
  | typeof t.office
  | typeof t.sector
  | typeof t.role
  | typeof t.permission;

/** Archives one record; false when there is no such record. */
export async function archiveRecord(db: Db, table: ArchivableTable, id: string): Promise<boolean> {
  const updated = await db
    .update(table)
    .set({ archived: true })
    .where(eq(table.id, id))
    .returning({ id: table.id });
  return updated.length > 0;
}
