// The AgencyOS Postgres schema: every module (CRM, projects and quotes, team, settings and assets). Each fact is stored
// once: records point at each other by id, lists of ids are join tables, and nothing is derived.
// Column names are snake_case in the database (the client and drizzle-kit use `casing: 'snake_case'`).
// Every table needs `.enableRLS()`: Supabase serves `public` through its own REST API, and the API's
// role owns the tables, so it is unaffected (test/db/rls.test.ts).
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  unique,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { timestampColumn } from './values';

const stamp = timestampColumn;
const audit = {
  createdAt: stamp()
    .notNull()
    .default(sql`now()`),
  updatedAt: stamp()
    .notNull()
    .default(sql`now()`),
};

// --- Team and settings ---

export const team = pgTable('team', {
  id: text().primaryKey(),
  name: text().notNull(),
  archived: boolean().notNull().default(false),
}).enableRLS();

export const office = pgTable(
  'office',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    regionId: text()
      .notNull()
      .references((): AnyPgColumn => region.id),
    archived: boolean().notNull().default(false),
  },
  (t) => [index().on(t.regionId)],
).enableRLS();

export const staff = pgTable(
  'staff',
  {
    id: text().primaryKey(),
    fullName: text().notNull(),
    email: text().notNull().unique(),
    authUid: text().unique(),
    jobTitle: text(),
    avatarUrl: text(),
    teamId: text().references(() => team.id),
    officeId: text().references(() => office.id),
    lineManagerId: text().references((): AnyPgColumn => staff.id),
    /** ISO weekdays they work (1 = Monday). Empty means Monday to Friday. */
    workingDays: integer().array().notNull().default([]),
    startDate: date({ mode: 'string' }),
    endDate: date({ mode: 'string' }),
    archived: boolean().notNull().default(false),
  },
  (t) => [index().on(t.teamId), index().on(t.officeId), index().on(t.lineManagerId)],
).enableRLS();

/** A job role's cost rates: `{ hourlyRate, dailyRate }`, in force from `effectiveDate`. */
export const role = pgTable('role', {
  id: text().primaryKey(),
  roleName: text().notNull(),
  band: text({ enum: ['Junior', 'Mid', 'Senior', 'Director'] }).notNull(),
  rates: jsonb().notNull().default({}),
  effectiveDate: date({ mode: 'string' }).notNull(),
  archived: boolean().notNull().default(false),
}).enableRLS();

export const leaveAllowance = pgTable(
  'leave_allowance',
  {
    staffId: text()
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    year: integer().notNull(),
    base: numeric({ mode: 'number' }).notNull(),
    brought: numeric({ mode: 'number' }).notNull().default(0),
    sold: numeric({ mode: 'number' }).notNull().default(0),
    carryOver: numeric({ mode: 'number' }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.staffId, t.year] })],
).enableRLS();

export const leaveRequest = pgTable(
  'leave_request',
  {
    id: text().primaryKey(),
    staffId: text()
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    startDate: date({ mode: 'string' }).notNull(),
    endDate: date({ mode: 'string' }).notNull(),
    totalHours: numeric({ mode: 'number' }).notNull(),
    leaveType: text({
      enum: ['Annual', 'Sick', 'Compassionate', 'Bank Holiday', 'Unpaid'],
    }).notNull(),
    status: text({ enum: ['Pending', 'Approved', 'Rejected'] }).notNull(),
  },
  (t) => [index().on(t.staffId, t.startDate)],
).enableRLS();

export const hardware = pgTable(
  'hardware',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    type: text({ enum: ['Laptop', 'Phone', 'Tablet', 'Monitor', 'Accessory', 'Other'] }).notNull(),
    serialNumber: text(),
    condition: text({ enum: ['New', 'Good', 'Fair', 'Poor', 'Broken'] }).notNull(),
    officeId: text()
      .notNull()
      .references(() => office.id),
    assignedTo: text().references(() => staff.id),
    purchaseDate: date({ mode: 'string' }),
    archived: boolean().notNull().default(false),
  },
  (t) => [index().on(t.assignedTo), index().on(t.officeId)],
).enableRLS();

export const permission = pgTable('permission', {
  id: text().primaryKey(),
  name: text().notNull(),
  /** Per module: `{ crm: { enabled: true, actions: { edit_organisation: true } } }`. */
  access: jsonb().notNull().default({}),
  archived: boolean().notNull().default(false),
}).enableRLS();

export const staffPermission = pgTable(
  'staff_permission',
  {
    staffId: text()
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    permissionId: text()
      .notNull()
      .references(() => permission.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.staffId, t.permissionId] })],
).enableRLS();

export const staffRate = pgTable(
  'staff_rate',
  {
    id: text().primaryKey(),
    staffId: text()
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    effectiveDate: date({ mode: 'string' }).notNull(),
    hourlyRate: numeric({ mode: 'number' }).notNull(),
    weeklyCapacity: numeric({ mode: 'number' }).notNull(),
    targetUtilization: numeric({ mode: 'number' }),
  },
  (t) => [index().on(t.staffId, t.effectiveDate)],
).enableRLS();

export const sector = pgTable('sector', {
  id: text().primaryKey(),
  name: text().notNull(),
  archived: boolean().notNull().default(false),
}).enableRLS();

export const region = pgTable('region', {
  id: text().primaryKey(),
  name: text().notNull(),
  archived: boolean().notNull().default(false),
}).enableRLS();

/** Items of the system lists: touchpoint types, levels, playbook sections, tag groups and tags. */
export const configItem = pgTable(
  'config_item',
  {
    id: text().primaryKey(),
    list: text().notNull(),
    name: text().notNull(),
    order: integer().notNull().default(0),
    color: text(),
    icon: text(),
    description: text(),
    parentId: text().references((): AnyPgColumn => configItem.id),
    attrs: jsonb().notNull().default({}),
    archived: boolean().notNull().default(false),
  },
  (t) => [index().on(t.list, t.order)],
).enableRLS();

/** Global workspace settings stored by key (e.g. `features` for runtime page/tab/element toggles). */
export const appSetting = pgTable('app_setting', {
  key: text().primaryKey(),
  value: jsonb().notNull().default({}),
}).enableRLS();

export const customField = pgTable('custom_field', {
  id: text().primaryKey(),
  name: text().notNull(),
  kind: text({ enum: ['single', 'multi'] }).notNull(),
  appliesTo: text().array().notNull(),
  required: boolean().notNull().default(false),
  filterable: boolean().notNull().default(false),
  showOnCards: boolean().notNull().default(false),
  reportable: boolean().notNull().default(false),
  inheritInTree: boolean().notNull().default(false),
  order: integer().notNull().default(0),
  archived: boolean().notNull().default(false),
}).enableRLS();

export const customFieldOption = pgTable(
  'custom_field_option',
  {
    id: text().primaryKey(),
    fieldId: text()
      .notNull()
      .references(() => customField.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    order: integer().notNull().default(0),
    color: text(),
    icon: text(),
    description: text(),
    /** Up to 3 letters shown on card chips instead of the icon (e.g. "EU"). */
    shortCode: text(),
    archived: boolean().notNull().default(false),
  },
  (t) => [index().on(t.fieldId)],
).enableRLS();

// --- CRM ---

export const organisation = pgTable(
  'organisation',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    parentId: text().references((): AnyPgColumn => organisation.id),
    relationship: text({ enum: ['external', 'internal'] })
      .notNull()
      .default('external'),
    status: text(),
    sectorId: text().references(() => sector.id),
    regionId: text().references(() => region.id),
    contactEmail: text(),
    phone: text(),
    website: text(),
    headquarters: text(),
    relationshipLevel: integer(),
    importanceLevel: integer(),
    links: jsonb().notNull().default([]),
    archived: boolean().notNull().default(false),
    ...audit,
  },
  (t) => [index().on(t.parentId)],
).enableRLS();

export const organisationOwner = pgTable(
  'organisation_owner',
  {
    organisationId: text()
      .notNull()
      .references(() => organisation.id, { onDelete: 'cascade' }),
    staffId: text()
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.organisationId, t.staffId] })],
).enableRLS();

export const organisationTag = pgTable(
  'organisation_tag',
  {
    organisationId: text()
      .notNull()
      .references(() => organisation.id, { onDelete: 'cascade' }),
    tagId: text()
      .notNull()
      .references(() => configItem.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.organisationId, t.tagId] })],
).enableRLS();

export const person = pgTable(
  'person',
  {
    id: text().primaryKey(),
    fullName: text().notNull(),
    organisationId: text()
      .notNull()
      .references(() => organisation.id),
    isMainContact: boolean().notNull().default(false),
    jobTitle: text(),
    email: text(),
    phone: text(),
    profileUrl: text(),
    regionId: text().references(() => region.id),
    ownerId: text().references(() => staff.id),
    cadence: text(),
    relationshipLevel: integer(),
    importanceLevel: integer(),
    playbook: jsonb().notNull().default({}),
    links: jsonb().notNull().default([]),
    archived: boolean().notNull().default(false),
    createdBy: text().references(() => staff.id),
    ...audit,
  },
  (t) => [index().on(t.organisationId), index().on(t.ownerId)],
).enableRLS();

export const personSupportingOwner = pgTable(
  'person_supporting_owner',
  {
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    staffId: text()
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.personId, t.staffId] })],
).enableRLS();

export const personSector = pgTable(
  'person_sector',
  {
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    sectorId: text()
      .notNull()
      .references(() => sector.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.personId, t.sectorId] })],
).enableRLS();

export const personTag = pgTable(
  'person_tag',
  {
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    tagId: text()
      .notNull()
      .references(() => configItem.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.personId, t.tagId] })],
).enableRLS();

export const personConnection = pgTable(
  'person_connection',
  {
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    otherId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    type: text().notNull(),
    note: text(),
  },
  (t) => [primaryKey({ columns: [t.personId, t.otherId, t.type] })],
).enableRLS();

export const project = pgTable(
  'project',
  {
    id: text().primaryKey(),
    organisationId: text()
      .notNull()
      .references(() => organisation.id),
    name: text().notNull(),
    description: text(),
    status: text({ enum: ['Lead', 'Quoting', 'With Client', 'Active', 'Closed'] }).notNull(),
    startDate: date({ mode: 'string' }),
    dueDate: date({ mode: 'string' }),
    estimatedBudgetValue: numeric({ mode: 'number' }),
    defaultUpliftMultiplier: numeric({ mode: 'number' }).notNull().default(1),
    /** Subject to the external levy. */
    isExternal: boolean().notNull().default(false),
    /** Hex colour on the resource timeline. */
    color: text(),
    briefingNotes: text(),
    closeoutNotes: text(),
    /** When the project left the pipeline (won or lost); null while it is still being pursued. */
    decidedAt: stamp(),
    strategicValue: text(),
    leadStaffId: text().references(() => staff.id),
    closureType: text({ enum: ['Won', 'Lost', 'Cancelled'] }),
    closureReason: text(),
    createdAt: stamp()
      .notNull()
      .default(sql`now()`),
  },
  (t) => [index().on(t.organisationId)],
).enableRLS();

export const projectPerson = pgTable(
  'project_person',
  {
    projectId: text()
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.personId] }), index().on(t.personId)],
).enableRLS();

export const projectTag = pgTable(
  'project_tag',
  {
    projectId: text()
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    tagId: text()
      .notNull()
      .references(() => configItem.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.tagId] })],
).enableRLS();

export const quoteGroup = pgTable(
  'quote_group',
  {
    id: text().primaryKey(),
    projectId: text()
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
  },
  (t) => [index().on(t.projectId)],
).enableRLS();

export const quoteVersion = pgTable(
  'quote_version',
  {
    id: text().primaryKey(),
    groupId: text()
      .notNull()
      .references(() => quoteGroup.id, { onDelete: 'cascade' }),
    version: integer().notNull(),
    status: text({ enum: ['Draft', 'Sent', 'Approved', 'Rejected'] }).notNull(),
    description: text().notNull().default(''),
    dateCreated: date({ mode: 'string' }).notNull(),
    externalLevyPercent: numeric({ mode: 'number' }),
    /** One snapshot: `{ sections, items, percentageItems, expenses, config }`. */
    content: jsonb().notNull(),
  },
  (t) => [unique().on(t.groupId, t.version), index().on(t.groupId)],
).enableRLS();

export const quoteTemplate = pgTable('quote_template', {
  id: text().primaryKey(),
  name: text().notNull(),
  description: text().notNull().default(''),
  /** `{ sections, items, percentageItems, expenses }`. */
  content: jsonb().notNull(),
  defaultContingencyPercent: numeric({ mode: 'number' }).notNull().default(0),
}).enableRLS();

export const projectExpense = pgTable(
  'project_expense',
  {
    id: text().primaryKey(),
    projectId: text()
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    description: text().notNull(),
    amount: numeric({ mode: 'number' }).notNull(),
    date: date({ mode: 'string' }).notNull(),
    category: text({ enum: ['Software', 'Travel', 'Equipment', 'External', 'Other'] }).notNull(),
  },
  (t) => [index().on(t.projectId)],
).enableRLS();

export const touchpoint = pgTable(
  'touchpoint',
  {
    id: text().primaryKey(),
    date: date({ mode: 'string' }).notNull(),
    typeId: text().references(() => configItem.id),
    subject: text().notNull(),
    notes: text().notNull().default(''),
    organisationId: text()
      .notNull()
      .references(() => organisation.id),
    externalAttendeeNames: text().array().notNull().default([]),
    links: jsonb().notNull().default([]),
    alertAcknowledged: boolean().notNull().default(false),
    createdBy: text().references(() => staff.id),
    ...audit,
  },
  // The Touchpoints list reads newest first by date, creation time and id, so the default page
  // is a backward walk of this index.
  (t) => [index().on(t.organisationId, t.date), index().on(t.date, t.createdAt, t.id)],
).enableRLS();

export const touchpointPerson = pgTable(
  'touchpoint_person',
  {
    touchpointId: text()
      .notNull()
      .references(() => touchpoint.id, { onDelete: 'cascade' }),
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.touchpointId, t.personId] }), index().on(t.personId)],
).enableRLS();

export const touchpointStaff = pgTable(
  'touchpoint_staff',
  {
    touchpointId: text()
      .notNull()
      .references(() => touchpoint.id, { onDelete: 'cascade' }),
    staffId: text()
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.touchpointId, t.staffId] }), index().on(t.staffId)],
).enableRLS();

export const touchpointProject = pgTable(
  'touchpoint_project',
  {
    touchpointId: text()
      .notNull()
      .references(() => touchpoint.id, { onDelete: 'cascade' }),
    projectId: text()
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    /** Talked about in the touchpoint. */
    discussed: boolean().notNull().default(false),
    /** Shown as past work or a demo. */
    shown: boolean().notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.touchpointId, t.projectId] }), index().on(t.projectId)],
).enableRLS();

export const touchpointTag = pgTable(
  'touchpoint_tag',
  {
    touchpointId: text()
      .notNull()
      .references(() => touchpoint.id, { onDelete: 'cascade' }),
    tagId: text()
      .notNull()
      .references(() => configItem.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.touchpointId, t.tagId] })],
).enableRLS();

export const action = pgTable(
  'action',
  {
    id: text().primaryKey(),
    text: text().notNull(),
    description: text(),
    dueDate: date({ mode: 'string' }).notNull(),
    ownerId: text()
      .notNull()
      .references(() => staff.id),
    completedAt: stamp(),
    touchpointId: text().references(() => touchpoint.id, { onDelete: 'cascade' }),
    organisationId: text().references(() => organisation.id),
    createdBy: text().references(() => staff.id),
    ...audit,
  },
  (t) => [
    index().on(t.touchpointId),
    index().on(t.ownerId, t.dueDate),
    index().on(t.organisationId, t.dueDate),
    // Overdue lists read open actions in due order; completed ones never qualify.
    index('action_open_due_date_index')
      .on(t.dueDate, t.id)
      .where(sql`${t.completedAt} is null`),
  ],
).enableRLS();

export const actionPerson = pgTable(
  'action_person',
  {
    actionId: text()
      .notNull()
      .references(() => action.id, { onDelete: 'cascade' }),
    personId: text()
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.actionId, t.personId] }), index().on(t.personId)],
).enableRLS();

// An action's history: notes people add, and the completed / reopened events saves record.
export const actionUpdate = pgTable(
  'action_update',
  {
    id: text().primaryKey(),
    actionId: text()
      .notNull()
      .references(() => action.id, { onDelete: 'cascade' }),
    /** `note`, `completed` or `reopened`. */
    kind: text().notNull().default('note'),
    body: text(),
    createdBy: text().references(() => staff.id),
    createdAt: stamp()
      .notNull()
      .default(sql`now()`),
  },
  (t) => [index().on(t.actionId, t.createdAt)],
).enableRLS();

// One row per answer, so Insights can group by the option.
const answerTable = <Name extends string>(name: Name, record: AnyPgColumn) =>
  pgTable(
    name,
    {
      recordId: text()
        .notNull()
        .references(() => record, { onDelete: 'cascade' }),
      optionId: text()
        .notNull()
        .references(() => customFieldOption.id, { onDelete: 'cascade' }),
    },
    (t) => [primaryKey({ columns: [t.recordId, t.optionId] }), index().on(t.optionId)],
  ).enableRLS();

export const personFieldAnswer = answerTable('person_field_answer', person.id);
export const organisationFieldAnswer = answerTable('organisation_field_answer', organisation.id);
export const projectFieldAnswer = answerTable('project_field_answer', project.id);
export const touchpointFieldAnswer = answerTable('touchpoint_field_answer', touchpoint.id);

// --- Delivery (only what the utilisation query needs in the spike) ---

export const allocation = pgTable(
  'allocation',
  {
    id: text().primaryKey(),
    /** Empty for internal bookings such as admin time. */
    projectId: text().references(() => project.id, { onDelete: 'cascade' }),
    staffId: text()
      .notNull()
      .references(() => staff.id),
    hours: numeric({ mode: 'number' }).notNull(),
    startDate: date({ mode: 'string' }).notNull(),
    endDate: date({ mode: 'string' }).notNull(),
    status: text(),
    billableType: text(),
    notes: text(),
  },
  (t) => [index().on(t.staffId, t.startDate), index().on(t.projectId)],
).enableRLS();

export const timesheet = pgTable(
  'timesheet',
  {
    id: text().primaryKey(),
    projectId: text()
      .notNull()
      .references(() => project.id, { onDelete: 'cascade' }),
    staffId: text()
      .notNull()
      .references(() => staff.id),
    date: date({ mode: 'string' }).notNull(),
    hoursLogged: numeric({ mode: 'number' }).notNull(),
  },
  (t) => [index().on(t.staffId, t.date)],
).enableRLS();

// --- Development ---

// One row when the database holds the fictional sample data, written by seedSample. Seeding refuses to
// empty a database that has staff but no row here, so a real database is never wiped by mistake.
export const sampleData = pgTable('sample_data', {
  loadedAt: stamp()
    .primaryKey()
    .default(sql`now()`),
}).enableRLS();
