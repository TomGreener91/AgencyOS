// CRM routes: organisations, people and projects as the app's records, and their activity
// (timelines, counts, single touchpoints and actions, overdue lists and field usage), and the
// Touchpoints and Actions lists, and the Insights activity figures.
import { z } from 'zod';
import type { Person } from '@/types';
import {
  actionsForTouchpoints,
  countFieldUsage,
  countOpenOverdueActions,
  countOwnOpenActions,
  countOwnOverdueActions,
  countTimeline,
  overdueActions,
  ownOverdueActions,
  timelinePage,
} from '../../db/queries/activity';
import { insightsActivity } from '../../db/queries/insights';
import { actionsPage, touchpointsPage } from '../../db/queries/lists';
import { loadActions, loadActionUpdates, loadTouchpoints } from '../../db/records/activity';
import { loadProjects, loadOrganisations, loadPeople } from '../../db/records/crm';
import { addActionUpdate, commitWriteSet } from '../../db/writes/activity';
import {
  PERSON_FIELDS,
  saveOrganisation,
  savePerson,
  saveProjectRelationship,
} from '../../db/writes/crm';
import { ApiError, PROJECT_READ, type Access } from '../access';
import type { Route } from '../router';
import {
  organisationBody,
  personBody,
  projectRelationshipBody,
  writeSetBody,
  type OrganisationBody,
  type PersonBody,
  type ProjectRelationshipBody,
  type WriteSetBody,
} from '../schemas/crm';
import { insightsActivityBody, type InsightsActivityBody } from '../schemas/insights';
import {
  actionsPageBody,
  touchpointsPageBody,
  type ActionsPageBody,
  type TouchpointsPageBody,
} from '../schemas/lists';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const CRM_VIEW: Access = [
  ['crm', 'view'],
  ['touchpoints', 'view'],
];

// The Projects pages show organisation names, so every module that lists projects may read them.
const ORGANISATION_READ: Access = [...PROJECT_READ, ['touchpoints', 'view']];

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
        return { project: await single(loadProjects(db, [id]), 'project') };
      },
    },
  ];

const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

/** A timeline's subject from the query string: a person, or a unit with or without its sub-units. */
const subjectQuery = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('person'), id: recordId }),
  z.object({ kind: z.literal('unit'), id: recordId, includeSubUnits: flag }),
]);

const unitScopeQuery = z.object({ unitId: recordId, includeSubUnits: flag });
const todayQuery = z.object({ today: day });

/** A range is both ends or neither. */
const rangeQuery = z
  .object({ from: day.optional(), to: day.optional() })
  .refine((r) => (r.from === undefined) === (r.to === undefined), 'Send both from and to.')
  .transform((r) => (r.from && r.to ? { from: r.from, to: r.to } : undefined));

/** A cursor is both the last row's date and id, or neither. */
const pageQuery = z
  .object({
    pageSize: z.coerce.number().int().min(1).max(200).default(25),
    afterDate: day.optional(),
    afterId: recordId.optional(),
  })
  .refine(
    (p) => (p.afterDate === undefined) === (p.afterId === undefined),
    'Send both afterDate and afterId.',
  );

/** `touchpointIds` as a comma-separated list or repeated parameters, at most 500. */
const touchpointIdsQuery = z.object({
  touchpointIds: z
    .union([z.string(), z.array(z.string())])
    .transform((value) =>
      [value]
        .flat()
        .flatMap((part) => part.split(','))
        .map((id) => id.trim())
        .filter((id) => id !== ''),
    )
    .pipe(z.array(recordId).max(500)),
});

/** CRM activity reads; `mine/*` answer for the signed-in caller, never a staff id the browser sends. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const activityRoutes: Route<any>[] = [
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/timeline$/,
    access: CRM_VIEW,
    run: ({ db, query }) => {
      const page = pageQuery.parse(query);
      const after =
        page.afterDate && page.afterId ? { date: page.afterDate, id: page.afterId } : undefined;
      return timelinePage(db, subjectQuery.parse(query), { pageSize: page.pageSize, after });
    },
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/timeline\/count$/,
    access: CRM_VIEW,
    run: async ({ db, query }) => ({
      count: await countTimeline(db, subjectQuery.parse(query), rangeQuery.parse(query)),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/touchpoints\/([\w-]+)$/,
    access: CRM_VIEW,
    run: async ({ db, params: [id = ''] }) => ({
      touchpoint: await single(loadTouchpoints(db, [id]), 'touchpoint'),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/actions\/([\w-]+)$/,
    access: CRM_VIEW,
    run: async ({ db, params: [id = ''] }) => ({
      action: await single(loadActions(db, [id]), 'action'),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/actions\/([\w-]+)\/updates$/,
    access: CRM_VIEW,
    run: async ({ db, params: [id = ''] }) => ({ updates: await loadActionUpdates(db, id) }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/actions$/,
    access: CRM_VIEW,
    run: async ({ db, query }) => ({
      actions: await actionsForTouchpoints(db, touchpointIdsQuery.parse(query).touchpointIds),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/overdue\/count$/,
    access: CRM_VIEW,
    run: async ({ db, query }) => ({
      count: await countOpenOverdueActions(
        db,
        unitScopeQuery.parse(query),
        todayQuery.parse(query).today,
      ),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/overdue$/,
    access: CRM_VIEW,
    run: ({ db, query }) => {
      const { today } = todayQuery.parse(query);
      const scope = 'unitId' in query ? unitScopeQuery.parse(query) : undefined;
      return overdueActions(db, today, scope);
    },
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/mine\/overdue$/,
    access: CRM_VIEW,
    run: async ({ db, caller, query }) => ({
      actions: await ownOverdueActions(db, caller.staffId, todayQuery.parse(query).today),
    }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/mine\/counts$/,
    access: CRM_VIEW,
    run: async ({ db, caller, query }) => {
      const { today } = todayQuery.parse(query);
      const [open, overdue] = await Promise.all([
        countOwnOpenActions(db, caller.staffId),
        countOwnOverdueActions(db, caller.staffId, today),
      ]);
      return { open, overdue };
    },
  },
  {
    method: 'GET',
    pattern: /^\/crm\/activity\/field-usage\/([\w-]+)$/,
    access: [...CRM_VIEW, ['admin', 'manage_config']],
    run: ({ db, params: [fieldId = ''] }) => countFieldUsage(db, fieldId),
  },
];

/** Saves a planned set of touchpoints and actions in one transaction and answers 204. */
const writeSetRoute: Route<WriteSetBody> = {
  method: 'POST',
  pattern: /^\/crm\/write-sets$/,
  access: [
    ['touchpoints', 'create'],
    ['touchpoints', 'edit'],
  ],
  body: writeSetBody,
  run: async ({ db, caller, body }) => {
    await db.transaction((tx) => commitWriteSet(tx, body, caller.staffId));
  },
};

const actionUpdateBody = z.object({ body: z.string().trim().min(1).max(4000) });

/** Adds a note to an action's history, written by the caller, and answers with the whole history. */
const actionUpdateRoute: Route<z.infer<typeof actionUpdateBody>> = {
  method: 'POST',
  pattern: /^\/crm\/activity\/actions\/([\w-]+)\/updates$/,
  access: [
    ['touchpoints', 'create'],
    ['touchpoints', 'edit'],
  ],
  body: actionUpdateBody,
  run: async ({ db, caller, params: [actionId = ''], body }) => {
    await single(loadActions(db, [actionId]), 'action');
    await db.transaction((tx) =>
      addActionUpdate(tx, { actionId, kind: 'note', body: body.body, createdBy: caller.staffId }),
    );
    return { updates: await loadActionUpdates(db, actionId) };
  },
};

const LISTS_VIEW: Access = [['touchpoints', 'view']];

/** The Touchpoints and Actions lists; `POST` because the filters are a JSON body. */
const listRoutes: [Route<TouchpointsPageBody>, Route<ActionsPageBody>] = [
  {
    method: 'POST',
    pattern: /^\/crm\/lists\/touchpoints$/,
    access: LISTS_VIEW,
    body: touchpointsPageBody,
    run: ({ db, body }) => touchpointsPage(db, body),
  },
  {
    method: 'POST',
    pattern: /^\/crm\/lists\/actions$/,
    access: LISTS_VIEW,
    body: actionsPageBody,
    run: ({ db, caller, body }) => actionsPage(db, { ...body, callerStaffId: caller.staffId }),
  },
];

/** The Insights activity figures for one set of filters and period; `POST` because they are a JSON body. */
const insightsRoute: Route<InsightsActivityBody> = {
  method: 'POST',
  pattern: /^\/crm\/insights\/activity$/,
  access: [['crm', 'view']],
  body: insightsActivityBody,
  run: ({ db, body }) => insightsActivity(db, body),
};

/** The CRM module's routes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const crmRoutes: Route<any>[] = [
  ...crmWriteRoutes,
  writeSetRoute,
  actionUpdateRoute,
  ...listRoutes,
  insightsRoute,
  {
    method: 'GET',
    pattern: /^\/crm\/organisations$/,
    access: ORGANISATION_READ,
    run: async ({ db }) => ({ organisations: await loadOrganisations(db) }),
  },
  {
    method: 'GET',
    pattern: /^\/crm\/organisations\/([\w-]+)$/,
    access: ORGANISATION_READ,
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
      return { projects: await loadProjects(db, ids) };
    },
  },
  {
    method: 'GET',
    pattern: /^\/crm\/projects\/([\w-]+)$/,
    access: CRM_VIEW,
    run: async ({ db, params: [id = ''] }) => ({
      project: await single(loadProjects(db, [id]), 'project'),
    }),
  },
  ...activityRoutes,
];
