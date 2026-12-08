// Request bodies for the Touchpoints and Actions list routes. Unknown keys are stripped, so an
// older browser's `nameMatches` (or any staff id it sends) never reaches the query.
import { z } from 'zod';
import { ACTION_SORT_VALUE, TOUCHPOINT_SORT_VALUE } from '../../db/queries/lists';

const MAX_IDS = 500;

const recordId = z.string().regex(/^[\w-]+$/);
const ids = z.array(recordId).max(MAX_IDS);
const day = z.iso.date();
// The browser sends an unset date filter as an empty string.
const optionalDay = z.union([z.literal(''), day]);

/** A cursor whose sort value has the list's shape and real dates, so Postgres can read it back. */
const cursorOf = (shape: RegExp) =>
  z.object({
    sortValue: z
      .string()
      .regex(shape)
      .refine(
        (value) =>
          (value.match(/\d{4}-\d{2}-\d{2}/g) ?? []).every((key) => day.safeParse(key).success),
        'Not a real date.',
      ),
    id: recordId,
  });

const page = {
  pageSize: z.number().int().min(1).max(200),
  today: day,
};

/** One Touchpoints list request: its filters, page size, start cursor and today. */
export const touchpointsPageBody = z.object({
  ...page,
  cursor: cursorOf(TOUCHPOINT_SORT_VALUE).optional(),
  filters: z.object({
    q: z.string().max(500).optional(),
    scope: z.string().optional(),
    subUnits: z.boolean().optional(),
    typeIds: ids.optional(),
    staffIds: ids.optional(),
    personIds: ids.optional(),
    shownProjectIds: ids.optional(),
    from: optionalDay.optional(),
    to: optionalDay.optional(),
    openActions: z.boolean().optional(),
  }),
});
export type TouchpointsPageBody = z.infer<typeof touchpointsPageBody>;

/** One Actions list request: its filters, page size, start cursor and today; "mine" is the caller. */
export const actionsPageBody = z.object({
  ...page,
  cursor: cursorOf(ACTION_SORT_VALUE).optional(),
  filters: z.object({
    q: z.string().max(500).optional(),
    mine: z.boolean().optional(),
    status: z.enum(['open', 'overdue', 'done', 'all']).optional(),
    ownerIds: ids.optional(),
    scope: z.string().optional(),
    subUnits: z.boolean().optional(),
    personIds: ids.optional(),
  }),
});
export type ActionsPageBody = z.infer<typeof actionsPageBody>;
