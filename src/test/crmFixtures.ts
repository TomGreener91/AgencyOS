import type { Opportunity, Quote } from '@/types';

/** Builds a minimal opportunity for unit tests. */
export const opp = (extra: Partial<Opportunity> = {}): Opportunity => ({
  id: 'o1',
  name: 'Opp',
  stageId: 'open',
  strategicValue: 'medium',
  stakeholderIds: ['p1'],
  projectIds: [],
  tagIds: [],
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  ...extra,
});

/** Builds an approved single-version quote whose total equals the given amount. */
export const approvedQuote = (projectId: string, amount: number): Quote => ({
  id: `q-${projectId}`,
  quoteGroupId: `g-${projectId}`,
  projectId,
  version: 1,
  description: '',
  status: 'Approved',
  dateCreated: '',
  items: [],
  percentageItems: [],
  expenses: [{ id: 'x', description: 'Fee', amount }],
  config: { upliftMultiplier: 1, contingencyPercent: 0, quoteDate: '' },
});
