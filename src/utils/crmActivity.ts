// What the browser and the API agree on for CRM activity reads: who a timeline is about, where its
// next page starts, and how many overdue actions a list holds.

/** Whose touchpoints a timeline shows: one person, or a unit with or without its sub-units. */
export type TimelineSubject =
  { kind: 'person'; id: string } | { kind: 'unit'; id: string; includeSubUnits: boolean };

/** Where the next timeline page starts: the last row's date and id. */
export type TimelineCursor = { date: string; id: string };

/** Most overdue actions one person's reminders read. */
export const OWN_OVERDUE_CAP = 200;

/** Most overdue actions the Insights list shows. */
export const INSIGHTS_OVERDUE_CAP = 100;
