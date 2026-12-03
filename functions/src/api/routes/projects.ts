// Project routes: the Projects module's list, project, status and actual expenses. Every module that
// lists projects may read; saving needs the Projects module's own actions. The CRM's relationship
// fields are saved by /crm/projects/:id/relationship, so a save here leaves them alone after creation.
import type { Project } from '@/types';
import type { Db } from '../../db/client';
import { loadExpenses } from '../../db/records/projects';
import { loadProjects } from '../../db/records/crm';
import {
  createProject,
  deleteExpense,
  saveExpense,
  saveProjectNotes,
  saveProjectStatus,
  updateProject,
} from '../../db/writes/projects';
import { ApiError, type Access } from '../access';
import type { Route } from '../router';
import {
  expenseBody,
  notesBody,
  projectBody,
  projectsListQuery,
  statusBody,
  type ExpenseBody,
  type NotesBody,
  type ProjectBody,
  type StatusBody,
} from '../schemas/projects';

const READ: Access = [
  ['projects', 'view'],
  ['crm', 'view'],
  ['resources', 'view'],
  ['dashboard', 'view'],
  ['my_data', 'view'],
];

const WRITE: Access = [
  ['projects', 'create_project'],
  ['projects', 'edit_project'],
];

const EXPENSES_READ: Access = [
  ['projects', 'view_financials'],
  ['projects', 'view'],
];

// Anyone who may add notes and expenses in the project screen: project editors and quote creators.
const EXPENSES_WRITE: Access = [
  ['projects', 'edit_project'],
  ['projects', 'view_financials'],
  ['projects', 'create_quote'],
];

// Quote writers may keep the project's notes, as the project screen has always let them.
const NOTES_WRITE: Access = [
  ['projects', 'edit_project'],
  ['projects', 'create_quote'],
];

const gone = (): ApiError => new ApiError(404, 'That project no longer exists.');

/** Keeps each route's body type, so its handler sees the validated body. */
const route = <Body = undefined>(r: Route<Body>): Route<Body> => r;

/** The record in the path is the record in the body, so a save can never land on another id. */
const matching = (pathId: string | undefined, bodyId: string): string => {
  if (pathId !== bodyId) throw new ApiError(400, 'The record does not match its address.');
  return bodyId;
};

/** Reloads one project, so the answer carries the computed fields. */
const reload = async (db: Db, id: string): Promise<Project> => {
  const [project] = await loadProjects(db, [id]);
  if (!project) throw gone();
  return project;
};

/** The projects routes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const projectsRoutes: Route<any>[] = [
  route({
    method: 'GET',
    pattern: /^\/projects$/,
    access: READ,
    run: async ({ db, query }) => ({
      projects: await loadProjects(db, undefined, projectsListQuery.parse(query).organisationId),
    }),
  }),
  route({
    method: 'GET',
    pattern: /^\/projects\/([\w-]+)$/,
    access: READ,
    run: async ({ db, params: [id = ''] }) => ({ project: await reload(db, id) }),
  }),
  route<ProjectBody>({
    method: 'POST',
    pattern: /^\/projects$/,
    access: WRITE,
    body: projectBody,
    run: async ({ db, body }) => {
      const project = body.project as Project;
      await db.transaction((tx) => createProject(tx, project));
      return { project: await reload(db, project.id) };
    },
  }),
  route<ProjectBody>({
    method: 'PUT',
    pattern: /^\/projects\/([\w-]+)$/,
    access: WRITE,
    body: projectBody,
    run: async ({ db, params: [pathId], body }) => {
      const id = matching(pathId, body.project.id);
      if (!(await db.transaction((tx) => updateProject(tx, body.project as Project)))) throw gone();
      return { project: await reload(db, id) };
    },
  }),
  route<StatusBody>({
    method: 'PUT',
    pattern: /^\/projects\/([\w-]+)\/status$/,
    access: WRITE,
    body: statusBody,
    run: async ({ db, params: [id = ''], body }) => {
      if (!(await db.transaction((tx) => saveProjectStatus(tx, id, body.status)))) throw gone();
      return { project: await reload(db, id) };
    },
  }),
  route({
    method: 'GET',
    pattern: /^\/projects\/([\w-]+)\/expenses$/,
    access: EXPENSES_READ,
    run: async ({ db, params: [id = ''] }) => ({ expenses: await loadExpenses(db, id) }),
  }),
  route<ExpenseBody>({
    method: 'POST',
    pattern: /^\/projects\/([\w-]+)\/expenses$/,
    access: EXPENSES_WRITE,
    body: expenseBody,
    run: async ({ db, params: [id = ''], body }) => {
      matching(id, body.expense.projectId);
      await db.transaction((tx) => saveExpense(tx, body.expense));
      return undefined;
    },
  }),
  route<NotesBody>({
    method: 'PUT',
    pattern: /^\/projects\/([\w-]+)\/notes$/,
    access: NOTES_WRITE,
    body: notesBody,
    run: async ({ db, params: [id = ''], body }) => {
      if (!(await db.transaction((tx) => saveProjectNotes(tx, id, body.kind, body.notes))))
        throw gone();
      return { project: await reload(db, id) };
    },
  }),
  route({
    method: 'DELETE',
    pattern: /^\/projects\/([\w-]+)\/expenses\/([\w-]+)$/,
    access: EXPENSES_WRITE,
    run: async ({ db, params: [id = '', expenseId = ''] }) => {
      await db.transaction((tx) => deleteExpense(tx, id, expenseId));
      return undefined;
    },
  }),
];
