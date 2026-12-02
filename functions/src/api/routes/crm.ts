// CRM routes: people and organisation activity.
import { z } from 'zod';
import { organisationActivity, peopleByLastTouched } from '../../db/queries/crm';
import type { Route } from '../router';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const limit = z.coerce.number().int().min(1).max(200).default(25);

/** The CRM module's routes. */
export const crmRoutes: Route<undefined>[] = [
  {
    method: 'GET',
    pattern: /^\/crm\/people$/,
    access: [['crm', 'view']],
    run: async ({ db, query }) => {
      const parsed = z.object({ limit }).parse(query);
      return { people: await peopleByLastTouched(db, parsed) };
    },
  },
  {
    method: 'GET',
    pattern: /^\/crm\/organisations\/([\w-]+)\/activity$/,
    access: [['crm', 'view']],
    run: async ({ db, query, params: [organisationId] }) => {
      const parsed = z
        .object({
          limit,
          from: day.optional(),
          to: day.optional(),
          afterDate: day.optional(),
          afterId: z.string().optional(),
        })
        .parse(query);
      const after =
        parsed.afterDate && parsed.afterId
          ? { date: parsed.afterDate, id: parsed.afterId }
          : undefined;
      return organisationActivity(db, { organisationId: organisationId ?? '', ...parsed, after });
    },
  },
];
