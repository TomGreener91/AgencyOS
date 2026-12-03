// Quote routes: a project's quote versions, saving and approving them, and the quote templates.
// Reading follows the Projects page; saving and approving need the quote actions that page has always checked.
import type { Quote } from '@/types';
import { eq } from 'drizzle-orm';
import * as t from '../../db/schema';
import { loadQuote, loadQuoteTemplates, loadQuotes } from '../../db/records/quotes';
import { approveQuote, saveQuote, updateQuote } from '../../db/writes/quotes';
import { ApiError, callerCan, type Access, type Caller } from '../access';
import type { Db } from '../../db/client';
import type { Route } from '../router';
import { quoteBody, quotesListQuery, type QuoteBody } from '../schemas/quotes';

const READ: Access = [['projects', 'view']];

const WRITE: Access = [
  ['projects', 'create_quote'],
  ['projects', 'approve_quote'],
];

const APPROVE: Access = [['projects', 'approve_quote']];

const gone = (): ApiError => new ApiError(404, 'That quote no longer exists.');

const NOT_APPROVER = 'Changing a quote status needs approval rights.';

/** Moving a quote to another status, or creating it Approved, is approving work; saving content is not. */
const requireApprover = async (db: Db, caller: Caller): Promise<void> => {
  if (!(await callerCan(db, caller, 'projects', 'approve_quote')))
    throw new ApiError(403, NOT_APPROVER);
};

/** Keeps each route's body type, so its handler sees the validated body. */
const route = <Body = undefined>(r: Route<Body>): Route<Body> => r;

/** The quote routes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const quotesRoutes: Route<any>[] = [
  route({
    method: 'GET',
    pattern: /^\/quotes$/,
    access: READ,
    run: async ({ db, query }) => ({
      quotes: await loadQuotes(db, quotesListQuery.parse(query).projectId),
    }),
  }),
  route({
    method: 'GET',
    pattern: /^\/quotes\/([\w-]+)$/,
    access: READ,
    run: async ({ db, params: [id = ''] }) => {
      const quote = await loadQuote(db, id);
      if (!quote) throw gone();
      return { quote };
    },
  }),
  route<QuoteBody>({
    method: 'POST',
    pattern: /^\/quotes$/,
    access: WRITE,
    body: quoteBody,
    run: async ({ db, caller, body }) => {
      const quote = body.quote as Quote;
      const [stored] = await db
        .select({ status: t.quoteVersion.status })
        .from(t.quoteVersion)
        .where(eq(t.quoteVersion.id, quote.id));
      // POST also replaces a stored version, so it follows the same rule as PUT.
      if (stored ? stored.status !== quote.status : quote.status === 'Approved')
        await requireApprover(db, caller);
      if (!(await db.transaction((tx) => saveQuote(tx, quote))))
        throw new ApiError(409, 'That quote belongs to another project or quote group.');
      return { quote: await loadQuote(db, quote.id) };
    },
  }),
  route<QuoteBody>({
    method: 'PUT',
    pattern: /^\/quotes\/([\w-]+)$/,
    access: WRITE,
    body: quoteBody,
    run: async ({ db, caller, params: [id], body }) => {
      if (id !== body.quote.id) throw new ApiError(400, 'The record does not match its address.');
      const [stored] = await db
        .select({ status: t.quoteVersion.status })
        .from(t.quoteVersion)
        .where(eq(t.quoteVersion.id, id));
      if (stored && stored.status !== body.quote.status) await requireApprover(db, caller);
      if (!(await db.transaction((tx) => updateQuote(tx, body.quote as Quote)))) throw gone();
      return { quote: await loadQuote(db, body.quote.id) };
    },
  }),
  route({
    method: 'POST',
    pattern: /^\/quotes\/([\w-]+)\/approve$/,
    access: APPROVE,
    run: async ({ db, params: [id = ''] }) => {
      if (!(await db.transaction((tx) => approveQuote(tx, id)))) throw gone();
      return undefined;
    },
  }),
  route({
    method: 'GET',
    pattern: /^\/quote-templates$/,
    access: READ,
    run: async ({ db }) => ({ quoteTemplates: await loadQuoteTemplates(db) }),
  }),
];
