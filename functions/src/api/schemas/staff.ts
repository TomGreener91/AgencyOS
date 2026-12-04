// Request bodies for the staff routes. Unknown keys are stripped, so leave stats and requests a
// client still holds on a staff record never reach the database.
import { z } from 'zod';
import type { LeaveAllowance, Staff } from '@/types';
import type { StaffFinancialConfig } from '@/services/types';

const day = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);

const allowanceFields = z.object({
  year: z.number().int(),
  base: z.number().finite(),
  brought: z.number().finite(),
  sold: z.number().finite(),
  carryOver: z.number().finite(),
});

/** A staff member to create or replace, with the rate in force and the day it applies from. */
export const staffBody = z.object({
  staff: z.object({
    id: z.string().min(1),
    fullName: z.string().min(1),
    email: z.string().min(1),
    teamId: z.string(),
    officeId: z.string(),
    jobTitle: z.string(),
    workingDays: z.array(z.number().int().min(1).max(7)),
    startDate: day,
    authUid: z.string().optional(),
    lineManagerId: z.string().optional(),
    permissionIds: z.array(z.string().min(1)).optional(),
    avatarUrl: z.string().optional(),
    endDate: day.optional(),
    archived: z.boolean().optional(),
    leaveAllowances: z.array(allowanceFields).optional(),
  }),
  config: z.object({
    hourlyRate: z.number().finite(),
    weeklyCapacity: z.number().finite(),
    targetUtilization: z.number().finite(),
  }),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  // Creating only: the new staff member's first password, for the sign-in the API makes.
  password: z.string().min(8).optional(),
}) as z.ZodType<{
  staff: Staff;
  config: StaffFinancialConfig;
  effectiveDate: string;
  password?: string;
}>;

/** One leave allowance to create or replace. */
export const allowanceBody = z.object({ allowance: allowanceFields }) as z.ZodType<{
  allowance: LeaveAllowance;
}>;

/** A staff member's new photo address. */
export const avatarBody = z.object({ avatarUrl: z.string().min(1) });

/** A staff member's new team; an empty id means no team. */
export const teamBody = z.object({ teamId: z.string() });
