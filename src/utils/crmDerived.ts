/** The CRM collections whose documents carry values derived by Cloud Functions. */
export type CrmCollection = 'engagements' | 'actions' | 'stakeholders' | 'clients' | 'projects';

/** The collections that touchpoints and actions point at, whose derived fields trigger maintains. */
export const REFERENCE_COLLECTIONS = ['clients', 'stakeholders', 'projects'] as const;

export type ReferenceCollection = (typeof REFERENCE_COLLECTIONS)[number];

/** Fields only triggers may write, so a change touching just these is never a user edit. */
export const TRIGGER_OWNED_FIELDS: Record<CrmCollection, readonly string[]> = {
  engagements: ['scopeIds', 'unitIds', 'hasOpenActions'],
  actions: ['scopeIds', 'unitIds', 'touchpointSubject'],
  stakeholders: ['lastTouchpointAt', 'nextStepDueAt', 'firstTouchpointAt', 'firstMeetingAt'],
  clients: ['lastTouchpointAt'],
  projects: ['influenced', 'approvedRevenue'],
};

/** The timestamp field triggers stamp on every derived write. */
export const SYNC_FIELD = 'syncAt';

type Equatable = { isEqual: (other: unknown) => boolean };

const hasIsEqual = (value: unknown): value is Equatable =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { isEqual?: unknown }).isEqual === 'function';

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/** Deep-compares Firestore-shaped values so the loop guard can tell a real change from a rewrite. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (hasIsEqual(a) && hasIsEqual(b)) return a.isEqual(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => sameValue(item, b[index]))
    );
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key]))
    );
  }
  return false;
}

/** Tells a trigger whether a write only touched derived fields, so it can skip and avoid looping. */
export function isDerivedOnlyChange(
  collection: CrmCollection,
  before?: Record<string, unknown>,
  after?: Record<string, unknown>,
): boolean {
  if (!before || !after) return false;
  const ignored = new Set<string>([...TRIGGER_OWNED_FIELDS[collection], SYNC_FIELD]);
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    if (ignored.has(key)) continue;
    if (!sameValue(before[key], after[key])) return false;
  }
  return true;
}
