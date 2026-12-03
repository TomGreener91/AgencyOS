// Reads resource allocations and timesheet entries as the app's own records.
import { sql, type SQL } from 'drizzle-orm';
import type { Allocation, AllocationStatus, BillableType, Timesheet } from '@/types';
import type { Db } from '../client';
import { optional, rowsOf } from './crm';

type AllocationRow = {
  id: string;
  project_id: string | null;
  staff_id: string;
  hours: number;
  start_date: string;
  end_date: string;
  status: AllocationStatus;
  billable_type: BillableType;
  notes: string | null;
};

const ALLOCATION_COLUMNS = sql`a.id, a.project_id, a.staff_id, a.hours::float8 as hours,
  a.start_date::text as start_date, a.end_date::text as end_date, a.status, a.billable_type, a.notes`;

const allocationOf = (row: AllocationRow): Allocation => ({
  id: row.id,
  projectId: row.project_id ?? '',
  staffId: row.staff_id,
  hours: row.hours,
  startDate: row.start_date,
  endDate: row.end_date,
  status: row.status,
  billableType: row.billable_type,
  ...optional('notes', row.notes),
});

/** Allocations, narrowed to one project (or internal bookings for '') and/or one staff member, in id order. */
export const allocationsQuery = (filter: { projectId?: string; staffId?: string } = {}): SQL => {
  const conditions = [
    filter.projectId === undefined
      ? undefined
      : filter.projectId === ''
        ? sql`a.project_id is null`
        : sql`a.project_id = ${filter.projectId}`,
    filter.staffId === undefined ? undefined : sql`a.staff_id = ${filter.staffId}`,
  ].filter((c): c is SQL => c !== undefined);
  return sql`select ${ALLOCATION_COLUMNS} from allocation a
    where ${conditions.length ? sql.join(conditions, sql` and `) : sql`true`}
    order by a.id collate "C"`;
};

/** Lists allocations, optionally for one project and/or one staff member. */
export async function loadAllocations(
  db: Db,
  filter: { projectId?: string; staffId?: string } = {},
): Promise<Allocation[]> {
  return (await rowsOf<AllocationRow>(db, allocationsQuery(filter))).map(allocationOf);
}

/** Reads one allocation; undefined when it does not exist. */
export async function loadAllocation(db: Db, id: string): Promise<Allocation | undefined> {
  const [row] = await rowsOf<AllocationRow>(
    db,
    sql`select ${ALLOCATION_COLUMNS} from allocation a where a.id = ${id}`,
  );
  return row && allocationOf(row);
}

/** Lists every timesheet entry in id order. */
export async function loadTimesheets(db: Db): Promise<Timesheet[]> {
  const rows = await rowsOf<{
    id: string;
    project_id: string;
    staff_id: string;
    date: string;
    hours_logged: number;
  }>(
    db,
    sql`select id, project_id, staff_id, date::text as date, hours_logged::float8 as hours_logged
      from timesheet order by id collate "C"`,
  );
  return rows.map((r) => ({
    id: r.id,
    projectId: r.project_id,
    staffId: r.staff_id,
    date: r.date,
    hoursLogged: r.hours_logged,
  }));
}
