// Small value helpers every route and query shares, so the API and the database agree on how empty values and times look.
import { customType } from 'drizzle-orm/pg-core';

/** Turns the app's empty string into the database's null, so "no value" is stored once. */
export const none = (value: string | undefined | null): string | null =>
  value === undefined || value === null || value === '' ? null : value;

/** Turns Postgres timestamp text (or an ISO string) into the `toISOString()` form the app uses. */
export const isoTimestamp = (value: string | null): string | undefined => {
  if (value === null) return undefined;
  const text = /[zZ]|[+-]\d{2}(:?\d{2})?$/.test(value) ? value : `${value}Z`;
  const date = new Date(text.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

/** A timestamptz column that is written and read as an ISO string, whichever driver is underneath. */
export const timestampColumn = customType<{ data: string; driverData: string | Date }>({
  dataType: () => 'timestamp with time zone',
  toDriver: (value) => value,
  fromDriver: (value) =>
    isoTimestamp(typeof value === 'string' ? value : value.toISOString()) ?? '',
});
