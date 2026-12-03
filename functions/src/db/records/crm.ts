// Reads organisations, people and projects as the app's own records. Lists of ids come from join
// tables (sorted ascending), answers from the answer tables, and every value the Firestore triggers
// used to store is computed here from the stored facts.
import { sql, type SQL } from 'drizzle-orm';
import type {
  ContactCadence,
  CustomFieldValues,
  Organisation,
  OrganisationStatus,
  Person,
  PersonConnection,
  Project,
  ProjectClosureType,
  ProjectStatus,
  Quote,
  ResourceLink,
  StrategicValue,
} from '@/types';
import { calculateApprovedProjectBudget } from '@/utils/project';
import type { Db } from '../client';
import { readTimestamp } from '../values';

/** Runs a raw query; both drivers (node-postgres and PGlite) return its rows on `rows`. */
export const rowsOf = async <T>(db: Db, query: SQL): Promise<T[]> => {
  const result: unknown = await db.execute(query);
  return (result as { rows: T[] }).rows;
};

/** Leaves a key out when the database holds no value, so records match the app's optional fields. */
export const optional = <K extends string, V>(key: K, value: V | null): Partial<Record<K, V>> =>
  value === null ? {} : ({ [key]: value } as Record<K, V>);

const withFields = (fields: CustomFieldValues | null): { fields?: CustomFieldValues } =>
  fields && Object.keys(fields).length > 0 ? { fields } : {};

/** Matches every record when `ids` is undefined, otherwise only those ids. */
export const idFilter = (column: SQL, ids: readonly string[] | undefined): SQL => {
  if (ids === undefined) return sql`true`;
  // Drizzle expands an array into a bracketed list of parameters; an empty list is not valid SQL.
  return ids.length === 0 ? sql`false` : sql`${column} in ${[...ids]}`;
};

/** A join table's ids for one record, sorted as JavaScript sorts strings. */
export const idSet = (table: string, idColumn: string, ownerColumn: string, owner: SQL): SQL =>
  sql`array(select ${sql.raw(idColumn)} from ${sql.raw(table)} where ${sql.raw(ownerColumn)} = ${owner} order by ${sql.raw(idColumn)} collate "C")`;

/** A record's custom field answers as `{ fieldId: optionIds }`, or null when it has none. */
export const answers = (table: string, owner: SQL): SQL => sql`(
  select jsonb_object_agg(f.field_id, f.option_ids) from (
    select opt.field_id, array_agg(a.option_id order by a.option_id collate "C") as option_ids
    from ${sql.raw(table)} a join custom_field_option opt on opt.id = a.option_id
    where a.record_id = ${owner}
    group by opt.field_id
  ) f)`;

type OrganisationRow = {
  id: string;
  name: string;
  parent_id: string | null;
  relationship: Organisation['relationship'] & string;
  status: string | null;
  sector_id: string | null;
  region_id: string | null;
  contact_email: string | null;
  phone: string | null;
  website: string | null;
  headquarters: string | null;
  relationship_level: number | null;
  importance_level: number | null;
  links: ResourceLink[];
  archived: boolean;
  created_at: string;
  updated_at: string;
  owner_ids: string[];
  tag_ids: string[];
  fields: CustomFieldValues | null;
  last_touchpoint_at: string | null;
};

/**
 * The organisations query: each unit with its owners, tags and answers, and its latest touchpoint,
 * logged against the unit or involving one of its people (not its sub-units).
 */
export const organisationsQuery = (ids?: readonly string[]): SQL => sql`
  select o.id, o.name, o.parent_id, o.relationship, o.status, o.sector_id, o.region_id,
    o.contact_email, o.phone, o.website, o.headquarters, o.relationship_level, o.importance_level,
    o.links, o.archived, o.created_at::text as created_at, o.updated_at::text as updated_at,
    ${idSet('organisation_owner', 'staff_id', 'organisation_id', sql`o.id`)} as owner_ids,
    ${idSet('organisation_tag', 'tag_id', 'organisation_id', sql`o.id`)} as tag_ids,
    ${answers('organisation_field_answer', sql`o.id`)} as fields,
    greatest(own.at, via_people.at)::text as last_touchpoint_at
  from organisation o
  left join lateral (
    select max(t.date) as at from touchpoint t where t.organisation_id = o.id
  ) own on true
  left join lateral (
    select max(t.date) as at
    from person p
    join touchpoint_person tp on tp.person_id = p.id
    join touchpoint t on t.id = tp.touchpoint_id
    where p.organisation_id = o.id
  ) via_people on true
  where ${idFilter(sql`o.id`, ids)}
  order by o.id`;

/** Loads organisations (all, or only `ids`) with their derived last touched date. */
export async function loadOrganisations(db: Db, ids?: string[]): Promise<Organisation[]> {
  const rows = await rowsOf<OrganisationRow>(db, organisationsQuery(ids));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    sectorId: r.sector_id ?? '',
    contactEmail: r.contact_email ?? '',
    status: r.status as OrganisationStatus,
    ownerIds: r.owner_ids,
    tagIds: r.tag_ids,
    relationship: r.relationship,
    links: r.links,
    archived: r.archived,
    createdAt: readTimestamp(r.created_at),
    updatedAt: readTimestamp(r.updated_at),
    ...optional('parentId', r.parent_id),
    ...optional('regionId', r.region_id),
    ...optional('phone', r.phone),
    ...optional('website', r.website),
    ...optional('headquarters', r.headquarters),
    ...optional('relationshipLevel', r.relationship_level),
    ...optional('importanceLevel', r.importance_level),
    ...withFields(r.fields),
    ...optional('lastTouchpointAt', r.last_touchpoint_at),
  }));
}

type PersonRow = {
  id: string;
  full_name: string;
  organisation_id: string;
  is_main_contact: boolean;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  profile_url: string | null;
  region_id: string | null;
  owner_id: string | null;
  cadence: string | null;
  relationship_level: number | null;
  importance_level: number | null;
  playbook: Record<string, string>;
  links: ResourceLink[];
  archived: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  sector_ids: string[];
  supporting_owner_ids: string[];
  tag_ids: string[];
  connections: PersonConnection[];
  fields: CustomFieldValues | null;
  last_touchpoint_at: string | null;
  first_touchpoint_at: string | null;
  first_meeting_at: string | null;
  next_step_due_at: string | null;
};

/**
 * The people query: each person with their join sets and answers, the first and last dates of their
 * touchpoints, their first meeting (a type that counts as one) and their earliest open action.
 */
export const peopleQuery = (ids?: readonly string[]): SQL => sql`
  select p.id, p.full_name, p.organisation_id, p.is_main_contact, p.job_title, p.email, p.phone,
    p.profile_url, p.region_id, p.owner_id, p.cadence, p.relationship_level, p.importance_level,
    p.playbook, p.links, p.archived, p.created_by,
    p.created_at::text as created_at, p.updated_at::text as updated_at,
    ${idSet('person_sector', 'sector_id', 'person_id', sql`p.id`)} as sector_ids,
    ${idSet('person_supporting_owner', 'staff_id', 'person_id', sql`p.id`)} as supporting_owner_ids,
    ${idSet('person_tag', 'tag_id', 'person_id', sql`p.id`)} as tag_ids,
    coalesce((
      select jsonb_agg(
        jsonb_strip_nulls(jsonb_build_object('personId', c.other_id, 'type', c.type, 'note', c.note))
        order by c.other_id collate "C", c.type collate "C")
      from person_connection c where c.person_id = p.id
    ), '[]'::jsonb) as connections,
    ${answers('person_field_answer', sql`p.id`)} as fields,
    touched.last_at::text as last_touchpoint_at,
    touched.first_at::text as first_touchpoint_at,
    touched.first_meeting_at::text as first_meeting_at,
    next_step.at::text as next_step_due_at
  from person p
  left join lateral (
    select max(t.date) as last_at, min(t.date) as first_at,
      min(t.date) filter (where ty.attrs -> 'countsAsMeeting' = 'true'::jsonb) as first_meeting_at
    from touchpoint_person tp
    join touchpoint t on t.id = tp.touchpoint_id
    left join config_item ty on ty.id = t.type_id
    where tp.person_id = p.id
  ) touched on true
  left join lateral (
    select min(a.due_date) as at
    from action_person ap join action a on a.id = ap.action_id
    where ap.person_id = p.id and a.completed_at is null
  ) next_step on true
  where ${idFilter(sql`p.id`, ids)}
  order by p.id`;

/** Loads people (all, or only `ids`) with the activity dates the triggers used to store. */
export async function loadPeople(db: Db, ids?: string[]): Promise<Person[]> {
  const rows = await rowsOf<PersonRow>(db, peopleQuery(ids));
  return rows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    organisationId: r.organisation_id,
    isMainContact: r.is_main_contact,
    sectorIds: r.sector_ids,
    supportingOwnerIds: r.supporting_owner_ids,
    tagIds: r.tag_ids,
    connections: r.connections,
    playbook: r.playbook,
    links: r.links,
    archived: r.archived,
    createdAt: readTimestamp(r.created_at),
    createdBy: r.created_by ?? '',
    updatedAt: readTimestamp(r.updated_at),
    ...optional('jobTitle', r.job_title),
    ...optional('email', r.email),
    ...optional('phone', r.phone),
    ...optional('profileUrl', r.profile_url),
    ...optional('regionId', r.region_id),
    ...optional('ownerId', r.owner_id),
    ...optional('cadence', r.cadence as ContactCadence | null),
    ...optional('relationshipLevel', r.relationship_level),
    ...optional('importanceLevel', r.importance_level),
    ...withFields(r.fields),
    ...optional('lastTouchpointAt', r.last_touchpoint_at),
    ...optional('firstTouchpointAt', r.first_touchpoint_at),
    ...optional('firstMeetingAt', r.first_meeting_at),
    ...optional('nextStepDueAt', r.next_step_due_at),
  }));
}

type ProjectRow = {
  id: string;
  organisation_id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  start_date: string | null;
  due_date: string | null;
  estimated_budget_value: number | null;
  default_uplift_multiplier: number;
  is_external: boolean;
  color: string | null;
  briefing_notes: string | null;
  closeout_notes: string | null;
  involved_at: string | null;
  strategic_value: string | null;
  lead_staff_id: string | null;
  closure_type: ProjectClosureType | null;
  closure_reason: string | null;
  created_at: string;
  person_ids: string[];
  tag_ids: string[];
  fields: CustomFieldValues | null;
  influenced: boolean;
};

/**
 * The projects query: each project with its people, tags and answers, and whether a touchpoint
 * with one of its people is dated on or before it became involved (the pipeline's influenced rule).
 */
export const projectsQuery = (ids?: readonly string[], organisationId?: string): SQL => sql`
  select pr.id, pr.organisation_id, pr.name, pr.description, pr.status,
    pr.start_date::text as start_date, pr.due_date::text as due_date,
    pr.estimated_budget_value::float8 as estimated_budget_value,
    pr.default_uplift_multiplier::float8 as default_uplift_multiplier,
    pr.is_external, pr.color, pr.briefing_notes, pr.closeout_notes,
    pr.involved_at::text as involved_at, pr.strategic_value, pr.lead_staff_id,
    pr.closure_type, pr.closure_reason, pr.created_at::text as created_at,
    ${idSet('project_person', 'person_id', 'project_id', sql`pr.id`)} as person_ids,
    ${idSet('project_tag', 'tag_id', 'project_id', sql`pr.id`)} as tag_ids,
    ${answers('project_field_answer', sql`pr.id`)} as fields,
    pr.involved_at is not null and exists (
      select 1
      from project_person pp
      join touchpoint_person tp on tp.person_id = pp.person_id
      join touchpoint t on t.id = tp.touchpoint_id
      where pp.project_id = pr.id and t.date <= pr.involved_at
    ) as influenced
  from project pr
  where ${idFilter(sql`pr.id`, ids)}
    and ${organisationId === undefined ? sql`true` : sql`pr.organisation_id = ${organisationId}`}
  order by pr.id`;

/** A quote version row as the quote queries select it. */
export type QuoteRow = {
  id: string;
  group_id: string;
  project_id: string;
  version: number;
  status: Quote['status'];
  description: string;
  date_created: string;
  external_levy_percent: number | null;
  content: Pick<Quote, 'sections' | 'items' | 'percentageItems' | 'expenses' | 'config'>;
};

/** The columns every quote query selects, which `quoteOf` maps back to a `Quote`. */
export const QUOTE_COLUMNS: SQL = sql`
  v.id, v.group_id, g.project_id, v.version, v.status, v.description,
  v.date_created::text as date_created,
  v.external_levy_percent::float8 as external_levy_percent, v.content`;

/** Maps a quote version row to the app's `Quote`. */
export const quoteOf = (q: QuoteRow): Quote => ({
  ...q.content,
  id: q.id,
  quoteGroupId: q.group_id,
  projectId: q.project_id,
  version: q.version,
  status: q.status,
  description: q.description,
  dateCreated: q.date_created,
  ...optional('externalLevyPercent', q.external_levy_percent),
});

/** The approved quote versions of the projects asked for (all projects when `ids` is undefined). */
export const approvedQuotesQuery = (ids?: readonly string[]): SQL => sql`
  select ${QUOTE_COLUMNS}
  from quote_group g
  join quote_version v on v.group_id = g.id
  where ${idFilter(sql`g.project_id`, ids)} and v.status = 'Approved'`;

/**
 * Loads projects (all, only `ids`, or only one organisation's) with their influenced flag and
 * approved revenue.
 */
export async function loadProjects(
  db: Db,
  ids?: string[],
  organisationId?: string,
): Promise<Project[]> {
  const rows = await rowsOf<ProjectRow>(db, projectsQuery(ids, organisationId));
  // An organisation filter is known only from the rows, so its quotes are asked for by their ids.
  const quoteIds = organisationId === undefined ? ids : rows.map((r) => r.id);
  const quotes =
    quoteIds?.length === 0 ? [] : await rowsOf<QuoteRow>(db, approvedQuotesQuery(quoteIds));
  const quotesByProject = new Map<string, Quote[]>();
  for (const q of quotes) {
    const quote = quoteOf(q);
    quotesByProject.set(q.project_id, [...(quotesByProject.get(q.project_id) ?? []), quote]);
  }
  return rows.map((r) => ({
    id: r.id,
    organisationId: r.organisation_id,
    name: r.name,
    description: r.description ?? '',
    status: r.status,
    startDate: r.start_date ?? '',
    dueDate: r.due_date ?? '',
    defaultUpliftMultiplier: r.default_uplift_multiplier,
    isExternal: r.is_external,
    createdAt: readTimestamp(r.created_at),
    personIds: r.person_ids,
    tagIds: r.tag_ids,
    ...optional('estimatedBudgetValue', r.estimated_budget_value),
    ...optional('color', r.color),
    ...optional('briefingNotes', r.briefing_notes),
    ...optional('closeoutNotes', r.closeout_notes),
    ...optional('closureType', r.closure_type),
    ...optional('closureReason', r.closure_reason),
    ...optional('involvedAt', r.involved_at),
    ...optional('strategicValue', r.strategic_value as StrategicValue | null),
    ...optional('leadStaffId', r.lead_staff_id),
    ...withFields(r.fields),
    influenced: r.influenced,
    approvedRevenue: calculateApprovedProjectBudget(quotesByProject.get(r.id) ?? []),
  }));
}
