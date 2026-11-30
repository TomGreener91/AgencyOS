import { FieldValue, type DocumentReference } from 'firebase-admin/firestore';
import { changedFields, REMOVE, SYNC_FIELD } from '@/utils/crmDerived';

// gRPC statuses: an update finds the document gone, a create finds it already there.
const NOT_FOUND = 5;
const ALREADY_EXISTS = 6;

const hasCode = (error: unknown, code: number): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === code;

const isNotFound = (error: unknown): boolean => hasCode(error, NOT_FOUND);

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

/** Creates a document unless it already exists, so a re-delivered event writes it only once. */
export async function createIfAbsent(
  ref: DocumentReference,
  data: Record<string, unknown>,
): Promise<boolean> {
  try {
    await ref.create(data);
  } catch (error) {
    if (hasCode(error, ALREADY_EXISTS)) return false;
    throw error;
  }
  return true;
}
