import type { CrmSettings, Engagement, Opportunity, Stakeholder } from '@/types';
import { isInactive, isOverdue } from '@/utils/cadence';

export type ReminderItem =
  | {
      kind: 'next_step';
      source: 'touchpoint' | 'opportunity';
      id: string;
      text: string;
      dueDate: string;
    }
  | { kind: 'inactive'; stakeholderId: string; lastTouchpointAt?: string };

/**
 * Builds a staff member's to-do list: their overdue next steps, then the people they own that need contact.
 */
export const myReminders = (
  staffId: string,
  data: {
    stakeholders: Stakeholder[];
    engagements: Engagement[];
    opportunities: Opportunity[];
    settings: CrmSettings;
  },
  now: Date,
): ReminderItem[] => {
  const steps: ReminderItem[] = [
    ...data.engagements.flatMap((e) =>
      e.nextStep &&
      !e.nextStep.completedAt &&
      e.nextStep.ownerId === staffId &&
      isOverdue(e.nextStep.dueDate, now)
        ? [
            {
              kind: 'next_step' as const,
              source: 'touchpoint' as const,
              id: e.id,
              text: e.nextStep.text,
              dueDate: e.nextStep.dueDate,
            },
          ]
        : [],
    ),
    ...data.opportunities.flatMap((o) =>
      !o.archived &&
      o.nextStep &&
      !o.nextStep.completedAt &&
      o.nextStep.ownerId === staffId &&
      isOverdue(o.nextStep.dueDate, now)
        ? [
            {
              kind: 'next_step' as const,
              source: 'opportunity' as const,
              id: o.id,
              text: o.nextStep.text,
              dueDate: o.nextStep.dueDate,
            },
          ]
        : [],
    ),
  ].sort((a, b) =>
    a.kind === 'next_step' && b.kind === 'next_step' ? a.dueDate.localeCompare(b.dueDate) : 0,
  );

  const inactive: ReminderItem[] = data.stakeholders
    .filter((s) => !s.archived && s.ownerId === staffId && isInactive(s, data.settings, now))
    .sort((a, b) => (a.lastTouchpointAt ?? '').localeCompare(b.lastTouchpointAt ?? ''))
    .map((s) => ({
      kind: 'inactive' as const,
      stakeholderId: s.id,
      lastTouchpointAt: s.lastTouchpointAt,
    }));

  return [...steps, ...inactive];
};
