// Request bodies for the leave and hardware routes.
import { z } from 'zod';
import type { HardwareItem, LeaveRequest } from '@/types';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** One leave request to create or replace. */
export const leaveBody = z.object({
  request: z.object({
    id: z.string().min(1),
    staffId: z.string().min(1),
    startDate: day,
    endDate: day,
    totalHours: z.number().finite(),
    leaveType: z.enum(['Annual', 'Sick', 'Compassionate', 'Bank Holiday', 'Unpaid']),
    status: z.enum(['Pending', 'Approved', 'Rejected']),
  }),
}) as z.ZodType<{ request: LeaveRequest }>;

/** One hardware item to create or replace. */
export const hardwareBody = z.object({
  item: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    serialNumber: z.string(),
    type: z.enum(['Laptop', 'Phone', 'Tablet', 'Monitor', 'Accessory', 'Other']),
    officeId: z.string().min(1),
    assignedUserId: z.string().optional(),
    purchaseDate: z.union([z.literal(''), day]).optional(),
    condition: z.enum(['New', 'Good', 'Fair', 'Poor', 'Broken']),
    archived: z.boolean().optional(),
  }),
}) as z.ZodType<{ item: HardwareItem }>;
