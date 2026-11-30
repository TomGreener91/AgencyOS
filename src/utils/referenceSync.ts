/** Normalises a stored sync stamp (Firestore timestamp or number) to epoch milliseconds, so delta sync can compare it. */
export function syncAtMillis(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return undefined;
}
