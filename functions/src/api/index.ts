// The AgencyOS API: one HTTPS Function in front of Postgres. Each route checks the caller, validates
// its input, runs one query and returns JSON. The browser never talks to the database itself.
import type { Request } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { z } from 'zod';
import { connect, type Db } from '../db/client';
import { organisationActivity, peopleByLastTouched } from '../db/queries/crm';
import { ApiError, authorise } from './access';

type Route = {
  method: 'GET';
  pattern: RegExp;
  run: (db: Db, req: Request, params: string[]) => Promise<unknown>;
};

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const limit = z.coerce.number().int().min(1).max(200).default(25);

const ROUTES: Route[] = [
  {
    method: 'GET',
    pattern: /^\/crm\/people$/,
    run: async (db, req) => {
      await authorise(db, req.headers.authorization, 'crm');
      const query = z.object({ limit }).parse(req.query);
      return { people: await peopleByLastTouched(db, query) };
    },
  },
  {
    method: 'GET',
    pattern: /^\/crm\/organisations\/([\w-]+)\/activity$/,
    run: async (db, req, [organisationId]) => {
      await authorise(db, req.headers.authorization, 'crm');
      const query = z
        .object({
          limit,
          from: day.optional(),
          to: day.optional(),
          afterDate: day.optional(),
          afterId: z.string().optional(),
        })
        .parse(req.query);
      const after =
        query.afterDate && query.afterId ? { date: query.afterDate, id: query.afterId } : undefined;
      return organisationActivity(db, { organisationId: organisationId ?? '', ...query, after });
    },
  },
];

let pool: ReturnType<typeof connect> | undefined;

// One small pool per Function instance, opened on the first request.
const database = (): Db => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set for the API.');
  pool ??= connect(url);
  return pool.db;
};

/** Routes one request and answers it with JSON, or a status and message the app can show. Tests pass their own database. */
export async function handleApiRequest(
  req: Request,
  res: { status: (code: number) => { json: (body: unknown) => void } },
  db: () => Db = database,
): Promise<void> {
  const path = req.path.replace(/\/+$/, '') || '/';
  const route = ROUTES.find((r) => r.method === req.method && r.pattern.test(path));
  if (!route) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  const started = Date.now();
  try {
    const params = path.match(route.pattern)?.slice(1) ?? [];
    res.status(200).json(await route.run(db(), req, params));
    logger.info('[api]', { method: req.method, path, ms: Date.now() - started });
  } catch (error) {
    if (error instanceof ApiError) {
      res.status(error.status).json({ error: error.message });
    } else if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'The request was not valid.', issues: error.issues });
    } else {
      logger.error('[api] failed', { method: req.method, path, error: String(error) });
      res.status(500).json({ error: 'Something went wrong. Try again.' });
    }
  }
}
