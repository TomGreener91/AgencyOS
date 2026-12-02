// Reads the admin lists: teams, offices, regions, sectors and role rate cards, as the app's own records.
import { asc } from 'drizzle-orm';
import type { Office, Region, Sector, StaffRole, Team } from '@/types';
import type { Db } from '../client';
import * as t from '../schema';

const archivedFlag = (archived: boolean): { archived?: true } =>
  archived ? { archived: true } : {};

/** Lists every team, archived included, in id order. */
export async function loadTeams(db: Db): Promise<Team[]> {
  const rows = await db.select().from(t.team).orderBy(asc(t.team.id));
  return rows.map((r) => ({ id: r.id, name: r.name, ...archivedFlag(r.archived) }));
}

/** Lists every region, archived included, in id order. */
export async function loadRegions(db: Db): Promise<Region[]> {
  const rows = await db.select().from(t.region).orderBy(asc(t.region.id));
  return rows.map((r) => ({ id: r.id, name: r.name, ...archivedFlag(r.archived) }));
}

/** Lists every sector, archived included, in id order. */
export async function loadSectors(db: Db): Promise<Sector[]> {
  const rows = await db.select().from(t.sector).orderBy(asc(t.sector.id));
  return rows.map((r) => ({ id: r.id, name: r.name, ...archivedFlag(r.archived) }));
}

/** Lists every office, archived included, in id order. */
export async function loadOffices(db: Db): Promise<Office[]> {
  const rows = await db.select().from(t.office).orderBy(asc(t.office.id));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    regionId: r.regionId,
    ...archivedFlag(r.archived),
  }));
}

type RoleRates = { hourlyRate: number; dailyRate?: number };

/** Lists every role rate card, archived included, in id order. */
export async function loadRoles(db: Db): Promise<StaffRole[]> {
  const rows = await db.select().from(t.role).orderBy(asc(t.role.id));
  return rows.map((r) => {
    const rates = r.rates as RoleRates;
    return {
      id: r.id,
      roleName: r.roleName,
      band: r.band,
      hourlyRate: rates.hourlyRate,
      ...(rates.dailyRate === undefined ? {} : { dailyRate: rates.dailyRate }),
      effectiveDate: r.effectiveDate,
      ...archivedFlag(r.archived),
    };
  });
}
