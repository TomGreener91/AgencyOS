// Request bodies for the project routes. Unknown keys are stripped, so a derived field a client still
// sends (influenced, approved revenue) never reaches the database.
import { z } from 'zod';
import { projectRelationshipBody } from './crm';

const day = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);
const status = z.enum(['Lead', 'Quoting', 'With Client', 'Active', 'Closed']);

/** A project's delivery fields, and optionally its CRM relationship fields (stored on create only). */
export const projectBody = z.object({
  project: projectRelationshipBody.shape.project.extend({
    organisationId: z.string().min(1),
    name: z.string().min(1),
    description: z.string(),
    status,
    startDate: day,
    dueDate: day,
    estimatedBudgetValue: z.number().optional(),
    defaultUpliftMultiplier: z.number(),
    isExternal: z.boolean().optional(),
    color: z.string().optional(),
    briefingNotes: z.string().optional(),
    closeoutNotes: z.string().optional(),
    closureType: z.enum(['Won', 'Lost', 'Cancelled']).optional(),
    closureReason: z.string().optional(),
    createdAt: z.iso.datetime({ offset: true }).optional(),
  }),
});
export type ProjectBody = z.infer<typeof projectBody>;

/** A new workflow status for a project. */
export const statusBody = z.object({ status });
export type StatusBody = z.infer<typeof statusBody>;

/** One of a project's two notes, replaced as written. */
export const notesBody = z.object({ kind: z.enum(['briefing', 'closeout']), notes: z.string() });
export type NotesBody = z.infer<typeof notesBody>;

/** The only filter the project list accepts. */
export const projectsListQuery = z.object({ organisationId: z.string().min(1).optional() });

/** An actual expense logged against a project. */
export const expenseBody = z.object({
  expense: z.object({
    id: z.string().min(1),
    projectId: z.string().min(1),
    description: z.string().min(1),
    amount: z.number().finite(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    category: z.enum(['Software', 'Travel', 'Equipment', 'External', 'Other']),
  }),
});
export type ExpenseBody = z.infer<typeof expenseBody>;
