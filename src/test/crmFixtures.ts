import type { Project, Quote } from '@/types';

/** Builds a minimal pre-sale project for unit tests. */
export const proj = (extra: Partial<Project> = {}): Project => ({
  id: 'pr1',
  organisationId: 'c',
  name: 'Project',
  description: '',
  status: 'Lead',
  startDate: '',
  dueDate: '',
  defaultUpliftMultiplier: 1,
  personIds: ['p1'],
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
