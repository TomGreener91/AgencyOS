import type { CrmSettings, Person, Project } from '@/types';
import { contactWindowDays } from '@/utils/cadence';
import { diffCalendarDays, parseLocalDate } from '@/utils/date';
import { projectOutcome } from '@/utils/pipeline';
import { isProjectInPeriod } from '@/utils/project';

export type PersonRollup = {
  /** Approved revenue of linked projects dated within the period. */
  revenue: number;
  revenueAllTime: number;
  openPipelineCount: number;
  pipelineValue: number;
  influencedCount: number;
  /** Days until the contact window closes; negative once it has passed, undefined if never contacted. */
  checkInInDays?: number;
  contactWindowDays: number;
  /** Days until the next step is due; negative when overdue, undefined when none is set. */
  nextStepInDays?: number;
};

const daysUntil = (isoDate: string | undefined, now: Date): number | undefined => {
  if (!isoDate) return undefined;
  const date = parseLocalDate(isoDate);
  return Number.isNaN(date.getTime()) ? undefined : diffCalendarDays(now, date);
};

/**
 * Aggregates a person's linked-project money and their contact timing, mirroring the organisation roll-up.
 */
export const computePersonRollup = (
  person: Person,
  projects: Project[],
  settings: CrmSettings,
  now: Date,
  period: { from: string; to: string },
): PersonRollup => {
  const linked = projects.filter((p) => p.personIds?.includes(person.id));
  const open = linked.filter((p) => projectOutcome(p) === 'open');
  const windowDays = contactWindowDays(person, settings);
  const sinceTouch = daysUntil(person.lastTouchpointAt, now);
  const revenueOf = (list: Project[]): number =>
    list.reduce((sum, p) => sum + (p.approvedRevenue ?? 0), 0);
  return {
    revenue: revenueOf(linked.filter((p) => isProjectInPeriod(p, period))),
    revenueAllTime: revenueOf(linked),
    openPipelineCount: open.length,
    pipelineValue: open.reduce((sum, p) => sum + (p.estimatedBudgetValue ?? 0), 0),
    influencedCount: linked.filter((p) => p.influenced).length,
    checkInInDays: sinceTouch === undefined ? undefined : windowDays + sinceTouch,
    contactWindowDays: windowDays,
    nextStepInDays: daysUntil(person.nextStepDueAt, now),
  };
};
