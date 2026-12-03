import { ApiRequestError, apiGet, apiSend } from '@/services/api.service';
import type { Quote, QuoteTemplate } from '@/types';

const NOT_FOUND = 404;

const address = (id: string): string => `/quotes/${encodeURIComponent(id)}`;

/** Lists the quote versions of one project, or of every project when `projectId` is 'all'. */
export const getQuotesByProject = async (projectId: string): Promise<Quote[]> =>
  (await apiGet<{ quotes: Quote[] }>('/quotes', projectId === 'all' ? undefined : { projectId }))
    .quotes;

/** Reads one quote version; undefined when it doesn't exist. */
export const getQuoteById = async (id: string): Promise<Quote | undefined> => {
  try {
    return (await apiGet<{ quote: Quote }>(address(id))).quote;
  } catch (err: unknown) {
    if (err instanceof ApiRequestError && err.status === NOT_FOUND) return undefined;
    throw err;
  }
};

/** Saves a quote version, creating its group when it is new, and returns the stored version. */
export const addQuote = async (quote: Quote): Promise<Quote> => {
  if (!quote.projectId) throw new Error('Quote must have a projectId to be saved.');
  if (!quote.quoteGroupId) throw new Error('Quote must have a quoteGroupId to be saved.');
  return (await apiSend<{ quote: Quote }>('POST', '/quotes', { quote })).quote;
};

/** Saves an existing quote version and returns the stored version. */
export const updateQuote = async (quote: Quote): Promise<Quote> => {
  if (!quote.projectId) throw new Error('Quote must have a projectId to be updated.');
  if (!quote.quoteGroupId) throw new Error('Quote must have a quoteGroupId to be updated.');
  return (await apiSend<{ quote: Quote }>('PUT', address(quote.id), { quote })).quote;
};

/** Approves a quote version and activates its project when it was still pre-active. */
export const approveQuote = async (quote: Quote): Promise<void> => {
  if (!quote.projectId || !quote.quoteGroupId) {
    throw new Error('Quote is missing projectId or quoteGroupId.');
  }
  await apiSend<void>('POST', `${address(quote.id)}/approve`);
};

/** Lists the reusable quote templates. */
export const getQuoteTemplates = async (): Promise<QuoteTemplate[]> =>
  (await apiGet<{ quoteTemplates: QuoteTemplate[] }>('/quote-templates')).quoteTemplates;
