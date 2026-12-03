// Reads a project's actual expenses as the app's own records. Projects themselves are read by
// loadProjects in crm.ts, which the CRM shares.
import { asc, eq, sql } from 'drizzle-orm';
import type { ProjectExpense } from '@/types';
import type { Db } from '../client';
import * as t from '../schema';

/** Lists a project's expenses in id order, as Firestore listed them. */
export async function loadExpenses(db: Db, projectId: string): Promise<ProjectExpense[]> {
  return db
    .select({
      id: t.projectExpense.id,
      projectId: t.projectExpense.projectId,
      description: t.projectExpense.description,
      amount: t.projectExpense.amount,
      date: t.projectExpense.date,
      category: t.projectExpense.category,
    })
    .from(t.projectExpense)
    .where(eq(t.projectExpense.projectId, projectId))
    .orderBy(asc(sql`${t.projectExpense.id} collate "C"`));
}
