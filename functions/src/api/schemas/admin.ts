// Request bodies for the admin routes: teams, locations, sectors, roles and permission sets.
import { z } from 'zod';
import type { Office, Permission, Region, Sector, StaffRole, Team } from '@/types';

const named = { id: z.string().min(1), name: z.string().min(1), archived: z.boolean().optional() };

/** A team to create or replace. */
export const teamBody = z.object({ item: z.object(named) }) as z.ZodType<{ item: Team }>;

/** A region to create or replace. */
export const regionBody = z.object({ item: z.object(named) }) as z.ZodType<{ item: Region }>;

/** A sector to create or replace. */
export const sectorBody = z.object({ item: z.object(named) }) as z.ZodType<{ item: Sector }>;

/** An office to create or replace. */
export const officeBody = z.object({
  item: z.object({ ...named, regionId: z.string().min(1) }),
}) as z.ZodType<{ item: Office }>;

/** A role rate card to create or replace. */
export const roleBody = z.object({
  item: z.object({
    id: z.string().min(1),
    roleName: z.string().min(1),
    band: z.enum(['Junior', 'Mid', 'Senior', 'Director']),
    hourlyRate: z.number().finite(),
    dailyRate: z.number().finite().optional(),
    effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
    archived: z.boolean().optional(),
  }),
}) as z.ZodType<{ item: StaffRole }>;

const pageAccess = z.object({
  enabled: z.boolean(),
  actions: z.record(z.string(), z.boolean()),
});

/** A permission set to create or replace. */
export const permissionBody = z.object({
  item: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    access: z.record(z.string(), pageAccess),
    archived: z.boolean().optional(),
  }),
}) as unknown as z.ZodType<{ item: Permission }>;
