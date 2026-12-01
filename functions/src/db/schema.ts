// The AgencyOS Postgres schema (spike: the CRM and what its hard queries need). Each fact is stored
// once: records point at each other by id, lists of ids are join tables, and nothing is derived.
// Column names are snake_case in the database (the client and drizzle-kit use `casing: 'snake_case'`).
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
  timestamp,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

const stamp = () => timestamp({ withTimezone: true, mode: 'string' });
const audit = {
  createdAt: stamp().notNull().defaultNow(),
  updatedAt: stamp().notNull().defaultNow(),
};

// --- Team and settings ---

export const staff = pgTable('staff', {
  id: text().primaryKey(),
  fullName: text().notNull(),
  email: text().notNull().unique(),
  authUid: text().unique(),
  jobTitle: text(),
  /** ISO weekdays they work (1 = Monday). Empty means Monday to Friday. */
  workingDays: integer().array().notNull().default([]),
  startDate: date({ mode: 'string' }),
  endDate: date({ mode: 'string' }),
  archived: boolean().notNull().default(false),
});

export const permission = pgTable('permission', {
  id: text().primaryKey(),
  name: text().notNull(),
  /** Per module: `{ crm: { enabled: true, actions: { edit_organisation: true } } }`. */
  access: jsonb().notNull().default({}),
});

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
);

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
);

export const sector = pgTable('sector', {
  id: text().primaryKey(),
  name: text().notNull(),
  archived: boolean().notNull().default(false),
});

export const region = pgTable('region', {
  id: text().primaryKey(),
  name: text().notNull(),
  archived: boolean().notNull().default(false),
});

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
);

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
});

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
    archived: boolean().notNull().default(false),
  },
  (t) => [index().on(t.fieldId)],
);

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
);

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
);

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
);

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
);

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
);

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
);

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
);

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
);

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
    involvedAt: date({ mode: 'string' }),
    strategicValue: text(),
    leadStaffId: text().references(() => staff.id),
    closureType: text(),
    createdAt: stamp().notNull().defaultNow(),
  },
  (t) => [index().on(t.organisationId)],
);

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
);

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
  (t) => [index().on(t.organisationId, t.date), index().on(t.date)],
);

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
);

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
);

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
);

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
);

export const action = pgTable(
  'action',
  {
    id: text().primaryKey(),
    text: text().notNull(),
    dueDate: date({ mode: 'string' }).notNull(),
    ownerId: text()
      .notNull()
      .references(() => staff.id),
    completedAt: stamp(),
    touchpointId: text().references(() => touchpoint.id, { onDelete: 'cascade' }),
    organisationId: text()
      .notNull()
      .references(() => organisation.id),
    createdBy: text().references(() => staff.id),
    ...audit,
  },
  (t) => [
    index().on(t.touchpointId),
    index().on(t.ownerId, t.dueDate),
    index().on(t.organisationId, t.dueDate),
  ],
);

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
);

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
  );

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
  (t) => [index().on(t.staffId, t.startDate)],
);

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
);
