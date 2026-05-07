import { Quote, QuoteLineItem, QuotePercentageItem, QuoteExpense } from '../types';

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
 * Calculates all derived financial values for a quote.
 */
export const calculateQuoteValues = (quote: Quote): CalculatedQuoteValues => {
  // 1. Base Labor Cost
  const baseLaborCost = quote.items.reduce((sum, item) => sum + (item.hours * item.rate), 0);
  const baseHours = quote.items.reduce((sum, item) => sum + item.hours, 0);

  // 2. Percentage Labor Cost
  // Percentage items typically calculated as a % of base hours/cost
  const percentageLaborCost = quote.percentageItems.reduce((sum, item) => {
    const calcHours = baseHours * (item.percentage / 100);
    return sum + (calcHours * item.rate);
  }, 0);

  const totalLaborCost = baseLaborCost + percentageLaborCost;

  // 3. Uplift
  const upliftedLaborCost = totalLaborCost * (quote.config.upliftMultiplier || 1);

  // 4. Expenses
  const totalExpenses = quote.expenses.reduce((sum, exp) => sum + exp.amount, 0);

  // 5. Contingency (Applied to Labor Only)
  const contingencyAmount = upliftedLaborCost * (quote.config.contingencyPercent / 100);

  const totalBeforeLevy = upliftedLaborCost + totalExpenses + contingencyAmount;

  // 6. External Levy (if applicable)
  const levyPercent = quote.externalLevyPercent || 0;
  const externalLevyAmount = totalBeforeLevy * (levyPercent / 100);

  const totalAmount = totalBeforeLevy + externalLevyAmount;

  return {
    baseLaborCost,
    percentageLaborCost,
    totalLaborCost,
    upliftedLaborCost,
    totalExpenses,
    contingencyAmount,
    externalLevyAmount,
    totalAmount
  };
};

/**
 * Calculates the total approved budget for a project by summing the latest version
 * of each unique approved quote group.
 */
export const calculateApprovedProjectBudget = (quotes: Quote[]): number => {
  const approvedQuotes = quotes.filter(q => q.status === 'Approved');
  
  // Use a map to keep only the latest version of each quote group
  const latestVersions: Record<string, Quote> = {};
  
  approvedQuotes.forEach(q => {
    if (!latestVersions[q.quoteGroupId] || q.version > latestVersions[q.quoteGroupId].version) {
      latestVersions[q.quoteGroupId] = q;
    }
  });

  return Object.values(latestVersions).reduce((sum, q) => {
    const { totalAmount } = calculateQuoteValues(q);
    return sum + totalAmount;
  }, 0);
};
