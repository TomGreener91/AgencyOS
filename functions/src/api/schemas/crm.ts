// Request bodies for the CRM write routes. Unknown keys are stripped, so a derived field a client
// still sends (last touched, influenced, approved revenue) never reaches the database.
import { z } from 'zod';

const ids = z.array(z.string().min(1));
const timestamp = z.iso.datetime({ offset: true });
const day = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);
const level = z.number().int().min(0).max(5);
const answers = z.record(z.string(), ids);
const links = z.array(z.object({ id: z.string(), label: z.string(), url: z.string() }));

/** The organisation fields a client may write; owners, tags and answers are replaced as sets. */
export const organisationBody = z.object({
  organisation: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    sectorId: z.string(),
    contactEmail: z.string(),
    status: z.enum(['Active', 'Priority', 'Prospect']),
    ownerIds: ids,
    tagIds: ids,
    parentId: z.string().optional(),
    relationship: z.enum(['external', 'internal']).optional(),
    regionId: z.string().optional(),
    phone: z.string().optional(),
    website: z.string().optional(),
    headquarters: z.string().optional(),
    relationshipLevel: level.optional(),
    importanceLevel: level.optional(),
    fields: answers.optional(),
    links: links.optional(),
    archived: z.boolean().optional(),
    createdAt: timestamp.optional(),
    updatedAt: timestamp.optional(),
  }),
});
export type OrganisationBody = z.infer<typeof organisationBody>;

/** The person fields a client may write, and optionally the names of the only ones to save. */
export const personBody = z.object({
  person: z.object({
    id: z.string().min(1),
    fullName: z.string().min(1),
    organisationId: z.string().min(1),
    isMainContact: z.boolean(),
    jobTitle: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
    profileUrl: z.string().optional(),
    sectorIds: ids,
    regionId: z.string().optional(),
    ownerId: z.string().optional(),
    supportingOwnerIds: ids,
    cadence: z
      .enum(['weekly', 'monthly', 'bimonthly', 'quarterly', 'half_yearly', 'yearly'])
      .optional(),
    tagIds: ids,
    fields: answers.optional(),
    connections: z.array(
      z.object({
        personId: z.string().min(1),
        type: z.enum(['reports_to', 'influences', 'introduced_by', 'works_with']),
        note: z.string().optional(),
      }),
    ),
    playbook: z.record(z.string(), z.string()),
    links,
    relationshipLevel: level.optional(),
    importanceLevel: level.optional(),
    archived: z.boolean().optional(),
    createdAt: timestamp.optional(),
    createdBy: z.string().optional(),
    updatedAt: timestamp.optional(),
  }),
  fields: z.array(z.string()).optional(),
});
export type PersonBody = z.infer<typeof personBody>;

/** Only a project's relationship fields; its budget, status and dates are not accepted here. */
export const projectRelationshipBody = z.object({
  project: z.object({
    id: z.string().min(1),
    personIds: ids.optional(),
    involvedAt: day.optional(),
    strategicValue: z.enum(['low', 'medium', 'high']).optional(),
    leadStaffId: z.string().optional(),
    tagIds: ids.optional(),
    fields: answers.optional(),
  }),
});
export type ProjectRelationshipBody = z.infer<typeof projectRelationshipBody>;

const MAX_WRITE_SET_RECORDS = 200;

const touchpointRecord = z.object({
  id: z.string().min(1),
  organisationId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  subject: z.string(),
  notes: z.string(),
  internalAttendeeIds: ids,
  externalAttendeeNames: z.array(z.string()),
  typeId: z.string().optional(),
  personIds: ids.optional(),
  projectIds: ids.optional(),
  shownProjectIds: ids.optional(),
  tagIds: ids.optional(),
  fields: answers.optional(),
  links: links.optional(),
  alertAcknowledged: z.boolean().optional(),
  createdAt: timestamp.optional(),
  createdBy: z.string().optional(),
  updatedAt: timestamp.optional(),
});

const actionRecord = z.object({
  id: z.string().min(1),
  text: z.string(),
  description: z.string().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ownerId: z.string().min(1),
  organisationId: z.string().optional(),
  personIds: ids,
  completedAt: timestamp.optional(),
  touchpointId: z.string().optional(),
  createdAt: timestamp,
  createdBy: z.string(),
  updatedAt: timestamp.optional(),
});

/** A planned CRM change: touchpoints and actions to save, ids to delete; at most 200 records in all. */
export const writeSetBody = z
  .object({
    touchpoints: z.array(touchpointRecord).max(MAX_WRITE_SET_RECORDS),
    deleteTouchpointIds: ids.max(MAX_WRITE_SET_RECORDS),
    actions: z.array(actionRecord).max(MAX_WRITE_SET_RECORDS),
    deleteActionIds: ids.max(MAX_WRITE_SET_RECORDS),
  })
  .refine(
    (set) =>
      set.touchpoints.length +
        set.deleteTouchpointIds.length +
        set.actions.length +
        set.deleteActionIds.length <=
      MAX_WRITE_SET_RECORDS,
    { message: `A write set holds at most ${MAX_WRITE_SET_RECORDS} records.` },
  );
export type WriteSetBody = z.infer<typeof writeSetBody>;
