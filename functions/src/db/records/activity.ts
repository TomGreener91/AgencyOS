// Reads touchpoints and actions as the app's own records. Id lists come from the join tables
// (sorted ascending) and every value the Firestore triggers used to store (hasOpenActions, open,
// completedOnTime, touchpointSubject) is computed here from the stored facts.
import { sql, type SQL } from 'drizzle-orm';
import type {
  ActionItem,
  ActionUpdate,
  ActionUpdateKind,
  CustomFieldValues,
  ResourceLink,
  Touchpoint,
} from '@/types';
import type { Db } from '../client';
import { readTimestamp } from '../values';
import { answers, idFilter, idSet, optional, rowsOf } from './crm';

type TouchpointRow = {
  id: string;
  organisation_id: string;
  date: string;
  subject: string;
  notes: string;
  type_id: string | null;
  external_attendee_names: string[];
  links: ResourceLink[];
  alert_acknowledged: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  person_ids: string[];
  internal_attendee_ids: string[];
  project_ids: string[];
  shown_project_ids: string[];
  tag_ids: string[];
  fields: CustomFieldValues | null;
  has_open_actions: boolean;
};

const projectSet = (flag: 'discussed' | 'shown'): SQL =>
  sql`array(select project_id from touchpoint_project where touchpoint_id = t.id and ${sql.raw(flag)} order by project_id collate "C")`;

/** The touchpoints query: each touchpoint with its join sets, answers and whether an action is still open. */
export const touchpointsQuery = (ids?: readonly string[]): SQL => sql`
  select t.id, t.organisation_id, t.date::text as date, t.subject, t.notes, t.type_id,
    t.external_attendee_names, t.links, t.alert_acknowledged, t.created_by,
    t.created_at::text as created_at, t.updated_at::text as updated_at,
    ${idSet('touchpoint_person', 'person_id', 'touchpoint_id', sql`t.id`)} as person_ids,
    ${idSet('touchpoint_staff', 'staff_id', 'touchpoint_id', sql`t.id`)} as internal_attendee_ids,
    ${projectSet('discussed')} as project_ids,
    ${projectSet('shown')} as shown_project_ids,
    ${idSet('touchpoint_tag', 'tag_id', 'touchpoint_id', sql`t.id`)} as tag_ids,
    ${answers('touchpoint_field_answer', sql`t.id`)} as fields,
    exists (
      select 1 from action a where a.touchpoint_id = t.id and a.completed_at is null
    ) as has_open_actions
  from touchpoint t
  where ${idFilter(sql`t.id`, ids)}
  order by t.id`;

/** Loads touchpoints (all, or only `ids`, ordered by id) with their derived open-actions flag. */
export async function loadTouchpoints(db: Db, ids?: readonly string[]): Promise<Touchpoint[]> {
  const rows = await rowsOf<TouchpointRow>(db, touchpointsQuery(ids));
  return rows.map((r) => ({
    id: r.id,
    organisationId: r.organisation_id,
    date: r.date,
    subject: r.subject,
    notes: r.notes,
    internalAttendeeIds: r.internal_attendee_ids,
    externalAttendeeNames: r.external_attendee_names,
    personIds: r.person_ids,
    projectIds: r.project_ids,
    shownProjectIds: r.shown_project_ids,
    tagIds: r.tag_ids,
    links: r.links,
    alertAcknowledged: r.alert_acknowledged,
    createdAt: readTimestamp(r.created_at),
    updatedAt: readTimestamp(r.updated_at),
    ...optional('typeId', r.type_id),
    ...optional('createdBy', r.created_by),
    ...(r.fields && Object.keys(r.fields).length > 0 ? { fields: r.fields } : {}),
    hasOpenActions: r.has_open_actions,
  }));
}

type ActionRow = {
  id: string;
  text: string;
  description: string | null;
  due_date: string;
  owner_id: string;
  completed_at: string | null;
  touchpoint_id: string | null;
  organisation_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  person_ids: string[];
  open: boolean;
  completed_on_time: boolean;
  touchpoint_subject: string | null;
};

/**
 * The actions query over the rows `filter` keeps, then `tail` (order and limit; by id when absent).
 * On time means completed on or before the due date, the date read in UTC as `isCompletedOnTime` does.
 */
export const actionsQuery = (filter: SQL, tail: SQL = sql`order by a.id`): SQL => sql`
  select a.id, a.text, a.description, a.due_date::text as due_date, a.owner_id,
    a.completed_at::text as completed_at, a.touchpoint_id, a.organisation_id, a.created_by,
    a.created_at::text as created_at, a.updated_at::text as updated_at,
    ${idSet('action_person', 'person_id', 'action_id', sql`a.id`)} as person_ids,
    a.completed_at is null as open,
    coalesce((a.completed_at at time zone 'UTC')::date <= a.due_date, false) as completed_on_time,
    tp.subject as touchpoint_subject
  from action a
  left join touchpoint tp on tp.id = a.touchpoint_id
  where ${filter}
  ${tail}`;

/** Loads the actions `filter` keeps, in the order `tail` gives, as the app's records. */
export async function loadActionsWhere(db: Db, filter: SQL, tail?: SQL): Promise<ActionItem[]> {
  const rows = await rowsOf<ActionRow>(db, actionsQuery(filter, tail));
  return rows.map((r) => ({
    id: r.id,
    text: r.text,
    ...(r.description ? { description: r.description } : {}),
    dueDate: r.due_date,
    ownerId: r.owner_id,
    personIds: r.person_ids,
    createdAt: readTimestamp(r.created_at),
    createdBy: r.created_by ?? '',
    updatedAt: readTimestamp(r.updated_at),
    ...(r.completed_at === null ? {} : { completedAt: readTimestamp(r.completed_at) }),
    ...optional('touchpointId', r.touchpoint_id),
    ...optional('organisationId', r.organisation_id),
    open: r.open,
    completedOnTime: r.completed_on_time,
    ...optional('touchpointSubject', r.touchpoint_subject),
  }));
}

/** Loads actions (all, or only `ids`, ordered by id) with their open, on-time and subject values. */
export const loadActions = (db: Db, ids?: readonly string[]): Promise<ActionItem[]> =>
  loadActionsWhere(db, idFilter(sql`a.id`, ids));

type ActionUpdateRow = {
  id: string;
  action_id: string;
  kind: ActionUpdateKind;
  body: string | null;
  created_by: string | null;
  created_at: string;
};

/** An action's history, oldest first. */
export async function loadActionUpdates(db: Db, actionId: string): Promise<ActionUpdate[]> {
  const rows = await rowsOf<ActionUpdateRow>(
    db,
    sql`select id, action_id, kind, body, created_by, created_at::text as created_at
      from action_update where action_id = ${actionId} order by created_at, id`,
  );
  return rows.map((r) => ({
    id: r.id,
    actionId: r.action_id,
    kind: r.kind,
    ...(r.body ? { body: r.body } : {}),
    ...(r.created_by ? { createdBy: r.created_by } : {}),
    createdAt: readTimestamp(r.created_at),
  }));
}
