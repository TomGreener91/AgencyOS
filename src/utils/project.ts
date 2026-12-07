import type { Project, Quote } from '@/types';

/**
 * Returns the calendar date a project is ordered and counted by: its start date, else the day it was created.
 */
export const projectDate = (project: Project): string | undefined =>
  (project.startDate || project.createdAt)?.slice(0, 10) || undefined;

/**
 * Orders projects newest first by `projectDate`; undated projects go last, ties by name.
 */
export const byNewestProject = (a: Project, b: Project): number =>
  (projectDate(b) ?? '').localeCompare(projectDate(a) ?? '') || a.name.localeCompare(b.name);

/**
 * Reports whether a project's date falls within an inclusive yyyy-mm-dd range, for period-based money figures.
 */
export const isProjectInPeriod = (
  project: Project,
  range: { from: string; to: string },
): boolean => {
  const date = projectDate(project);
  return Boolean(date && date >= range.from && date <= range.to);
};

export interface CalculatedQuoteValues {
  baseLaborCost: number;
  percentageLaborCost: number;
  totalLaborCost: number;
  upliftedLaborCost: number;
  totalExpenses: number;
  contingencyAmount: number;
  externalLevyAmount: number;
  totalAmount: number;
}

/**
 * Rounds currency figures cleanly to 2 decimal places.
 */
export const roundCurrency = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

/**
 * Rounds hours to the nearest quarter-hour increment (0.25h).
 */
export const roundToQuarter = (hours: number): number => {
  if (!Number.isFinite(hours)) return 0;
  return Math.round(hours * 4) / 4;
};

/**
 * Calculates derived labor, uplift, expense, contingency, levy, and total values for a quote.
 */
export const calculateQuoteValues = (quote: Quote): CalculatedQuoteValues => {
  const items = Array.isArray(quote.items) ? quote.items : [];
  const percentageItems = Array.isArray(quote.percentageItems) ? quote.percentageItems : [];
  const expenses = Array.isArray(quote.expenses) ? quote.expenses : [];
  const upliftMultiplier = quote.config?.upliftMultiplier ?? 1;
  const contingencyPercent = quote.config?.contingencyPercent ?? 0;

  const baseLaborCost = items.reduce(
    (sum, item) => sum + (Number(item.hours) || 0) * (Number(item.rate) || 0),
    0,
  );
  const baseHours = items.reduce((sum, item) => sum + (Number(item.hours) || 0), 0);

  const percentageLaborCost = percentageItems.reduce((sum, item) => {
    const calcHours = roundToQuarter(baseHours * ((Number(item.percentage) || 0) / 100));
    return sum + calcHours * (Number(item.rate) || 0);
  }, 0);

  const totalLaborCost = roundCurrency(baseLaborCost + percentageLaborCost);
  const upliftedLaborCost = roundCurrency(totalLaborCost * upliftMultiplier);
  const totalExpenses = roundCurrency(
    expenses.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0),
  );
  const contingencyAmount = roundCurrency(upliftedLaborCost * (contingencyPercent / 100));
  const totalBeforeLevy = roundCurrency(upliftedLaborCost + totalExpenses + contingencyAmount);
  const levyPercent = quote.externalLevyPercent ?? 0;
  const externalLevyAmount = roundCurrency(totalBeforeLevy * (levyPercent / 100));
  const totalAmount = roundCurrency(totalBeforeLevy + externalLevyAmount);

  return {
    baseLaborCost: roundCurrency(baseLaborCost),
    percentageLaborCost: roundCurrency(percentageLaborCost),
    totalLaborCost,
    upliftedLaborCost,
    totalExpenses,
    contingencyAmount,
    externalLevyAmount,
    totalAmount,
  };
};

/**
 * Calculates the total approved budget for a project using the latest approved version per quote group.
 */
export const calculateApprovedProjectBudget = (quotes: Quote[]): number => {
  const approvedQuotes = quotes.filter((q) => q.status === 'Approved' && Boolean(q.quoteGroupId));
  const latestVersions: Record<string, Quote> = {};

  for (const quote of approvedQuotes) {
    const existing = latestVersions[quote.quoteGroupId];
    if (!existing || quote.version > existing.version) {
      latestVersions[quote.quoteGroupId] = quote;
    }
  }

  const total = Object.values(latestVersions).reduce((sum, quote) => {
    return sum + calculateQuoteValues(quote).totalAmount;
  }, 0);

  return roundCurrency(total);
};
