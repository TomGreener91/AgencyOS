// Request bodies for the quote routes. A quote's lines are stored as one snapshot, so each list is
// checked for shape and its entries are kept whole.
import { z } from 'zod';

const entries = z.array(z.looseObject({ id: z.string() }));

/** One quote version, with its group and project, as the app holds it. */
export const quoteBody = z.object({
  quote: z.object({
    id: z.string().min(1),
    quoteGroupId: z.string().min(1),
    projectId: z.string().min(1),
    version: z.number().int().min(1),
    description: z.string(),
    status: z.enum(['Draft', 'Sent', 'Approved', 'Rejected']),
    dateCreated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    sections: entries.optional(),
    items: entries,
    percentageItems: entries,
    expenses: entries,
    config: z.looseObject({
      upliftMultiplier: z.number(),
      contingencyPercent: z.number(),
      quoteDate: z.string(),
    }),
    externalLevyPercent: z.number().optional(),
  }),
});
export type QuoteBody = z.infer<typeof quoteBody>;

/** The only filter the quote list accepts. */
export const quotesListQuery = z.object({ projectId: z.string().min(1).optional() });
