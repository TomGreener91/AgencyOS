import { FieldValue, type DocumentReference } from 'firebase-admin/firestore';
import { changedFields, REMOVE, SYNC_FIELD } from '@/utils/crmDerived';

// gRPC status a Firestore update rejects with when the document has gone.
const NOT_FOUND = 5;

const isNotFound = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === NOT_FOUND;

/** Writes only the derived fields that differ from the stored document, so a recompute can run any number of times. */
export async function writeIfChanged(
  ref: DocumentReference,
  current: Record<string, unknown>,
  next: Record<string, unknown>,
  opts: { stamp: boolean },
): Promise<boolean> {
  const changes = changedFields(current, next);
  if (Object.keys(changes).length === 0) return false;
  const update: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(changes)) {
    update[field] = value === REMOVE ? FieldValue.delete() : value;
  }
  if (opts.stamp) update[SYNC_FIELD] = FieldValue.serverTimestamp();
  try {
    await ref.update(update);
  } catch (error) {
    if (isNotFound(error)) return false;
    throw error;
  }
  return true;
}

/** Stamps syncAt on a reference document whose writer missed it, skipping one deleted since. */
export async function stampSync(ref: DocumentReference): Promise<void> {
  try {
    await ref.update({ [SYNC_FIELD]: FieldValue.serverTimestamp() });
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }
}
