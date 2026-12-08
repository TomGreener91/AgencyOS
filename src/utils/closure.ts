import type { ProjectClosureType, SelectOption } from '@/types';

export const LOST_REASONS = [
  'Budget Constraints',
  'Competitor Selected',
  'Internal Client Decision',
  'Timing / Delays',
  'Capabilities Mismatch',
  'Ghosted / No Response',
  'Project Cancelled',
  'Other',
];

export const OUTCOME_OPTIONS: SelectOption[] = [
  { id: 'Won', label: 'Won / Completed' },
  { id: 'Lost', label: 'Lost' },
  { id: 'Cancelled', label: 'Cancelled' },
];

export const LOST_REASON_OPTIONS: SelectOption[] = LOST_REASONS.map((r) => ({ id: r, label: r }));

/** Whether an outcome takes a lost-reason category. */
export const takesLostReason = (type: ProjectClosureType): boolean =>
  type === 'Lost' || type === 'Cancelled';

/** Joins a lost-reason category and free-text details into the stored closure reason. */
export function formatClosureReason(
  type: ProjectClosureType,
  category: string,
  details: string,
): string {
  const trimmed = details.trim();
  if (!takesLostReason(type) || !category) return trimmed;
  return trimmed ? `${category}: ${trimmed}` : category;
}

/** Splits a stored closure reason back into its category and details for editing. */
export function parseClosureReason(reason: string): { category: string; details: string } {
  const category = LOST_REASONS.find((cat) => reason.startsWith(`${cat}: `));
  return category
    ? { category, details: reason.slice(category.length + 2) }
    : { category: '', details: reason };
}
