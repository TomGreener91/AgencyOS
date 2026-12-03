// Writes resource allocations: the same save-or-replace, update and delete the Firestore calls did.
import { eq } from 'drizzle-orm';
import type { Allocation } from '@/types';
import * as t from '../schema';
import { none } from '../values';
import type { Tx } from './crm';

const columns = (a: Allocation) => ({
  projectId: none(a.projectId),
  staffId: a.staffId,
  hours: a.hours,
  startDate: a.startDate,
  endDate: a.endDate,
  status: a.status,
  billableType: a.billableType,
  notes: none(a.notes),
});

/** Creates an allocation, replacing one with the same id as setDoc did. */
export async function saveAllocation(tx: Tx, a: Allocation): Promise<void> {
  const values = columns(a);
  await tx
    .insert(t.allocation)
    .values({ id: a.id, ...values })
    .onConflictDoUpdate({ target: t.allocation.id, set: values });
}

/** Updates an existing allocation; false when it does not exist, as updateDoc failed. */
export async function updateAllocation(tx: Tx, a: Allocation): Promise<boolean> {
  const updated = await tx
    .update(t.allocation)
    .set(columns(a))
    .where(eq(t.allocation.id, a.id))
    .returning({ id: t.allocation.id });
  return updated.length > 0;
}

/** Deletes an allocation; deleting one that is already gone is not an error, as with deleteDoc. */
export async function deleteAllocation(tx: Tx, id: string): Promise<void> {
  await tx.delete(t.allocation).where(eq(t.allocation.id, id));
}
