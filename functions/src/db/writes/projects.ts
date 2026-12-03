// Writes a project's delivery columns and its actual expenses. The CRM's relationship fields have
// their own writer (saveProjectRelationship); a project save never touches them after creation.
import { and, eq } from 'drizzle-orm';
import type { Project, ProjectExpense, ProjectStatus } from '@/types';
import * as t from '../schema';
import { none } from '../values';
import { saveProjectRelationship, type Tx } from './crm';

/** The delivery fields of a project, as the columns they write; absent optional fields clear to null. */
const deliveryColumns = (project: Project) => ({
  organisationId: project.organisationId,
  name: project.name,
  description: none(project.description),
  status: project.status,
  startDate: none(project.startDate),
  dueDate: none(project.dueDate),
  estimatedBudgetValue: project.estimatedBudgetValue ?? null,
  defaultUpliftMultiplier: project.defaultUpliftMultiplier,
  isExternal: project.isExternal ?? false,
  color: none(project.color),
  briefingNotes: none(project.briefingNotes),
  closeoutNotes: none(project.closeoutNotes),
  closureType: project.closureType ?? null,
  closureReason: none(project.closureReason),
});

/** Whether a project carries any of the CRM's relationship fields. */
const hasRelationship = (project: Project): boolean =>
  [
    project.personIds,
    project.involvedAt,
    project.strategicValue,
    project.leadStaffId,
    project.tagIds,
    project.fields,
  ].some((value) => value !== undefined);

/** Creates a project, with its relationship fields when the body carries any, in one transaction. */
export async function createProject(tx: Tx, project: Project): Promise<void> {
  await tx.insert(t.project).values({
    id: project.id,
    ...deliveryColumns(project),
    createdAt: project.createdAt ?? new Date().toISOString(),
  });
  if (hasRelationship(project)) await saveProjectRelationship(tx, project);
}

/** Saves a project's delivery fields only; false when the project does not exist. */
export async function updateProject(tx: Tx, project: Project): Promise<boolean> {
  const updated = await tx
    .update(t.project)
    .set(deliveryColumns(project))
    .where(eq(t.project.id, project.id))
    .returning({ id: t.project.id });
  return updated.length > 0;
}

/** Moves a project to a new status; false when the project does not exist. */
export async function saveProjectStatus(
  tx: Tx,
  id: string,
  status: ProjectStatus,
): Promise<boolean> {
  const updated = await tx
    .update(t.project)
    .set({ status })
    .where(eq(t.project.id, id))
    .returning({ id: t.project.id });
  return updated.length > 0;
}

/** Replaces a project's briefing or closeout notes and nothing else; false when the project does not exist. */
export async function saveProjectNotes(
  tx: Tx,
  id: string,
  kind: 'briefing' | 'closeout',
  notes: string,
): Promise<boolean> {
  const updated = await tx
    .update(t.project)
    .set(kind === 'briefing' ? { briefingNotes: none(notes) } : { closeoutNotes: none(notes) })
    .where(eq(t.project.id, id))
    .returning({ id: t.project.id });
  return updated.length > 0;
}

/** Records an expense, replacing one of the same project with the same id as the app always has; false when the id is another project's. */
export async function saveExpense(tx: Tx, expense: ProjectExpense): Promise<boolean> {
  const { description, amount, date, category } = expense;
  const saved = await tx
    .insert(t.projectExpense)
    .values(expense)
    .onConflictDoUpdate({
      target: t.projectExpense.id,
      set: { description, amount, date, category },
      setWhere: eq(t.projectExpense.projectId, expense.projectId),
    })
    .returning({ id: t.projectExpense.id });
  return saved.length > 0;
}

/** Removes an expense from a project; nothing happens when it is already gone. */
export async function deleteExpense(tx: Tx, projectId: string, id: string): Promise<void> {
  await tx
    .delete(t.projectExpense)
    .where(and(eq(t.projectExpense.projectId, projectId), eq(t.projectExpense.id, id)));
}
