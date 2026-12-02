// CRM routes: organisations, people and projects as the app's records, and organisation activity.
import { z } from 'zod';
import { organisationActivity } from '../../db/queries/crm';
import { loadCrmProjects, loadOrganisations, loadPeople } from '../../db/records/crm';
import { ApiError, type Access } from '../access';
import type { Route } from '../router';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const limit = z.coerce.number().int().min(1).max(200).default(25);

const CRM_VIEW: Access = [
  ['crm', 'view'],
  ['touchpoints', 'view'],
];

const recordId = z.string().regex(/^[\w-]+$/);

/** `ids` as a comma-separated list, repeated parameters, or both; absent means every record. */
const idsQuery = z.object({
  ids: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((value) =>
      value === undefined
        ? undefined
        : [value]
            .flat()
            .flatMap((part) => part.split(','))
            .map((id) => id.trim())
            .filter((id) => id !== ''),
    )
    .pipe(z.array(recordId).max(500).optional()),
});

/** Answers one record, or a 404 when there is none with that id. */
const single = async <T>(load: Promise<T[]>, what: string): Promise<T> => {
  const [record] = await load;
  if (record === undefined) throw new ApiError(404, `That ${what} no longer exists.`);
  return record;
};

/** The CRM module's routes. */
export const crmRoutes: Route<undefined>[] = [
  {
    method: 'GET',
    pattern: /^\/crm\/organisations$/,
    access: CRM_VIEW,
    run: async ({ db }) => ({ organisations: await loadOrganisations(db) }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/organisations\/([\w-]+)$/,
    access: CRM_VIEW,
    run: async ({ db, params: [id = ''] }) => ({
      organisation: await single(loadOrganisations(db, [id]), 'organisation'),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/people$/,
    access: CRM_VIEW,
    run: async ({ db, query }) => {
      const { ids } = idsQuery.parse(query);
      return { people: await loadPeople(db, ids) };
    },
  },
  {
    method: 'GET',
    pattern: /^\/crm\/people\/([\w-]+)$/,
    access: CRM_VIEW,
    run: async ({ db, params: [id = ''] }) => ({
      person: await single(loadPeople(db, [id]), 'person'),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/projects$/,
    access: CRM_VIEW,
    run: async ({ db, query }) => {
      const { ids } = idsQuery.parse(query);
      return { projects: await loadCrmProjects(db, ids) };
    },
  },
  {
    method: 'GET',
    pattern: /^\/crm\/projects\/([\w-]+)$/,
    access: CRM_VIEW,
    run: async ({ db, params: [id = ''] }) => ({
      project: await single(loadCrmProjects(db, [id]), 'project'),
    }),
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
