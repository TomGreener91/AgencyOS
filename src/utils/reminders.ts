import type { ActionItem, CrmSettings, Stakeholder } from '@/types';
import { isInactive, isOverdue } from '@/utils/cadence';

export type ReminderItem =
  | {
      kind: 'action';
      id: string;
      text: string;
      dueDate: string;
      touchpointId?: string;
    }
  | { kind: 'inactive'; stakeholderId: string; lastTouchpointAt?: string };

/**
 * Builds a staff member's to-do list: their overdue actions, then the people they own that need contact.
 */
export const myReminders = (
  staffId: string,
  data: { stakeholders: Stakeholder[]; actions: ActionItem[]; settings: CrmSettings },
  now: Date,
): ReminderItem[] => {
  const overdue: ReminderItem[] = data.actions
    .filter((a) => !a.completedAt && a.ownerId === staffId && isOverdue(a.dueDate, now))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((a) => ({
      kind: 'action' as const,
      id: a.id,
      text: a.text,
      dueDate: a.dueDate,
      ...(a.touchpointId ? { touchpointId: a.touchpointId } : {}),
    }));

  const inactive: ReminderItem[] = data.stakeholders
    .filter((s) => !s.archived && s.ownerId === staffId && isInactive(s, data.settings, now))
    .sort((a, b) => (a.lastTouchpointAt ?? '').localeCompare(b.lastTouchpointAt ?? ''))
    .map((s) => ({
      kind: 'inactive' as const,
      stakeholderId: s.id,
      lastTouchpointAt: s.lastTouchpointAt,
    }));

  return [...overdue, ...inactive];
};
