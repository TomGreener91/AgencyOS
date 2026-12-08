// Request bodies for the project routes. Unknown keys are stripped, so a derived field a client still
// sends (approved revenue, decided at) never reaches the database.
import { z } from 'zod';

const day = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);
const status = z.enum(['Lead', 'Quoting', 'With Client', 'Active', 'Closed']);
const ids = z.array(z.string().min(1));

/** A project's delivery and relationship fields; its people are replaced as a set. */
const projectRecord = z.object({
  id: z.string().min(1),
  personIds: ids,
  strategicValue: z.enum(['low', 'medium', 'high']).optional(),
  leadStaffId: z.string().optional(),
  tagIds: ids.optional(),
  fields: z.record(z.string(), ids).optional(),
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
});

/**
 * A project save. Older projects may still have no people, so a save (budget, closure) is not
 * refused for that; the edit form asks for one.
 */
export const projectBody = z.object({ project: projectRecord });
export type ProjectBody = z.infer<typeof projectBody>;

/** A new project: it must name at least one person it came through. */
export const newProjectBody = z.object({
  project: projectRecord.extend({
    personIds: ids.min(1, 'Add at least one person the project came through.'),
  }),
});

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
