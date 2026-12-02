// CRM routes: organisations, people and projects as the app's records, and organisation activity.
import { z } from 'zod';
import type { Person } from '@/types';
import { organisationActivity } from '../../db/queries/crm';
import { loadCrmProjects, loadOrganisations, loadPeople } from '../../db/records/crm';
import {
  PERSON_FIELDS,
  saveOrganisation,
  savePerson,
  saveProjectRelationship,
} from '../../db/writes/crm';
import { ApiError, type Access } from '../access';
import type { Route } from '../router';
import {
  organisationBody,
  personBody,
  projectRelationshipBody,
  type OrganisationBody,
  type PersonBody,
  type ProjectRelationshipBody,
} from '../schemas/crm';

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

const EDIT_ORGANISATION: Access = [
  ['crm', 'edit_organisation'],
  ['crm', 'create_organisation'],
];

const EDIT_PERSON: Access = [
  ['crm', 'manage_contacts'],
  ['crm', 'edit_organisation'],
];

/** The record in the path is the record in the body, so a save can never land on another id. */
const matchingId = (pathId: string | undefined, bodyId: string): string => {
  if (pathId !== bodyId) throw new ApiError(400, 'The record does not match its address.');
  return bodyId;
};

/** The CRM module's write routes; each saves in one transaction and answers with the reloaded record. */
const crmWriteRoutes: [Route<OrganisationBody>, Route<PersonBody>, Route<ProjectRelationshipBody>] =
  [
    {
      method: 'PUT',
      pattern: /^\/crm\/organisations\/([\w-]+)$/,
      access: EDIT_ORGANISATION,
      body: organisationBody,
      run: async ({ db, params: [pathId], body }) => {
        const id = matchingId(pathId, body.organisation.id);
        await db.transaction((tx) => saveOrganisation(tx, body.organisation));
        return { organisation: await single(loadOrganisations(db, [id]), 'organisation') };
      },
    },
    {
      method: 'PUT',
      pattern: /^\/crm\/people\/([\w-]+)$/,
      access: EDIT_PERSON,
      body: personBody,
      run: async ({ db, params: [pathId], body }) => {
        const id = matchingId(pathId, body.person.id);
        const fields = body.fields?.filter((name): name is keyof Person =>
          PERSON_FIELDS.includes(name),
        );
        await db.transaction((tx) => savePerson(tx, body.person as Person, fields));
        return { person: await single(loadPeople(db, [id]), 'person') };
      },
    },
    {
      method: 'PUT',
      pattern: /^\/crm\/projects\/([\w-]+)\/relationship$/,
      access: EDIT_ORGANISATION,
      body: projectRelationshipBody,
      run: async ({ db, params: [pathId], body }) => {
        const id = matchingId(pathId, body.project.id);
        const found = await db.transaction((tx) => saveProjectRelationship(tx, body.project));
        if (!found) throw new ApiError(404, 'That project no longer exists.');
        return { project: await single(loadCrmProjects(db, [id]), 'project') };
      },
    },
  ];

/** The CRM module's routes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const crmRoutes: Route<any>[] = [
  ...crmWriteRoutes,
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
