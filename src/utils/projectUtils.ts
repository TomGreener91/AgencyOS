import { Quote } from '../types';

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

  return Object.values(latestVersions).reduce((sum, q) => sum + q.totalAmount, 0);
};
