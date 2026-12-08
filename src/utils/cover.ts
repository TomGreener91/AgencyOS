import type { Organisation, CrmSettings, CustomFieldDefinition, Person } from '@/types';
import { isInactive } from '@/utils/cadence';
import { matchesFieldFilters, resolveFieldValues } from '@/utils/customFields';
import { diffCalendarDays, parseLocalDate } from '@/utils/date';
import type { InsightsScope } from '@/utils/insights';
import {
  descendantIdsOf,
  resolveInherited,
  resolveRelationship,
  type OrgIndex,
} from '@/utils/orgTree';

export type OrganisationCoverRow = { unit: Organisation; lastTouchedAt?: string; overdue: boolean };

type CoverOptions = {
  overdueOnly?: boolean;
  fieldDefs?: CustomFieldDefinition[];
  /** List the records nobody owns instead of the owned ones. */
  unowned?: boolean;
};

const byOldestTouch = (a?: string, b?: string): number => (a ?? '').localeCompare(b ?? '');

const anyOf = (wanted: string[] | undefined, value: string | undefined): boolean =>
  !wanted?.length || (value !== undefined && wanted.includes(value));

/**
 * Lists every owned (or, with `unowned`, every unowned) active person for relationship cover,
 * never-touched and longest since contact first.
 */
export const peopleCover = (
  people: Person[],
  settings: CrmSettings,
  now: Date,
  options: CoverOptions = {},
): Person[] =>
  people
    .filter((s) => !s.archived && Boolean(s.ownerId) !== Boolean(options.unowned))
    .filter((s) => !options.overdueOnly || isInactive(s, settings, now))
    .sort((a, b) => byOldestTouch(a.lastTouchpointAt, b.lastTouchpointAt));

/**
 * Lists every owned (or, with `unowned`, every unowned) active organisation unit for relationship
 * cover, with sub-unit activity rolled up.
 */
export const organisationCover = (
  index: OrgIndex,
  lastTouched: Map<string, { lastTouchedAt?: string }>,
  scope: Partial<InsightsScope>,
  settings: CrmSettings,
  now: Date,
  options: CoverOptions = {},
): OrganisationCoverRow[] => {
  const inScope = scope.scope
    ? scope.subUnits === false
      ? new Set([scope.scope])
      : descendantIdsOf(scope.scope, index)
    : null;
  return [...index.byId.values()]
    .filter((u) => !u.archived && u.ownerIds.length > 0 !== Boolean(options.unowned))
    .filter((u) => !inScope || inScope.has(u.id))
    .filter((u) => !scope.relationship || resolveRelationship(u.id, index) === scope.relationship)
    .filter((u) => !scope.ownerIds?.length || u.ownerIds.some((o) => scope.ownerIds?.includes(o)))
    .filter((u) => {
      if (!scope.fields) return true;
      const defs = new Map((options.fieldDefs ?? []).map((d) => [d.id, d]));
      return matchesFieldFilters((id) => {
        const def = defs.get(id);
        return def ? resolveFieldValues(u.id, def, index).values : (u.fields?.[id] ?? []);
      }, scope.fields);
    })
    .filter((u) => anyOf(scope.sectorIds, resolveInherited(u.id, 'sectorId', index).value))
    .map((unit) => {
      const lastTouchedAt = lastTouched.get(unit.id)?.lastTouchedAt;
      const overdue =
        !lastTouchedAt ||
        diffCalendarDays(parseLocalDate(lastTouchedAt), now) > settings.inactiveAfterDays;
      return { unit, ...(lastTouchedAt ? { lastTouchedAt } : {}), overdue };
    })
    .filter((row) => !options.overdueOnly || row.overdue)
    .sort((a, b) => byOldestTouch(a.lastTouchedAt, b.lastTouchedAt));
};
