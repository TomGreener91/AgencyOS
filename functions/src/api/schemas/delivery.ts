// Request bodies and filters for the allocation routes.
import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** One allocation block as the app holds it; projectId is '' for internal bookings. */
export const allocationBody = z.object({
  allocation: z.object({
    id: z.string().min(1),
    projectId: z.string(),
    staffId: z.string().min(1),
    hours: z.number().finite(),
    startDate: isoDate,
    endDate: isoDate,
    status: z.enum(['Provisional', 'Confirmed']),
    billableType: z.enum(['Productive', 'Investment']),
    notes: z.string().optional(),
  }),
});
export type AllocationBody = z.infer<typeof allocationBody>;

/** The filters the allocation list accepts. */
export const allocationsListQuery = z.object({
  projectId: z.string().optional(),
  staffId: z.string().min(1).optional(),
});
