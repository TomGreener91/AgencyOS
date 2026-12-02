const DERIVED_PROJECT_FIELDS: ReadonlySet<string> = new Set([
  'influenced',
  'approvedRevenue',
  'syncAt',
]);

/**
 * Drops the CRM-derived fields (and any old sync stamp) from a project, so a full-document write never stores Postgres-computed values.
 */
export const withoutServerFields = <T extends object>(record: T): T =>
  Object.fromEntries(
    Object.entries(record).filter(([key]) => !DERIVED_PROJECT_FIELDS.has(key)),
  ) as T;
