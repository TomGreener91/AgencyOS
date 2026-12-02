// The request body for the Insights activity figures: `InsightsActivityInput`, with every list capped.
import { z } from 'zod';

const MAX_IDS = 500;
// The people matching a people filter can be most of the CRM; the old callable allowed as many.
const MAX_PEOPLE = 10_000;
const MAX_FIELDS = 200;

const recordId = z.string().regex(/^[\w-]+$/);
const ids = z.array(recordId).max(MAX_IDS);
const day = z.iso.date();

/** One Insights activity request: the period, the scope or people, and what to count. */
export const insightsActivityBody = z.object({
  range: z.object({ from: day, to: day }),
  today: day,
  scope: z.object({ unitId: recordId, includeSubUnits: z.boolean() }).optional(),
  personIds: z.array(recordId).max(MAX_PEOPLE).optional(),
  typeIds: ids,
  introductionTypeIds: ids,
  staffIds: ids,
  fields: z.array(z.object({ id: recordId, values: ids })).max(MAX_FIELDS),
});
export type InsightsActivityBody = z.infer<typeof insightsActivityBody>;
