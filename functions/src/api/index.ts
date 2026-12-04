// The AgencyOS API: one HTTPS Function in front of Postgres. Each route checks the caller, validates
// its input, runs one query and returns JSON. The browser never talks to the database itself.
import type { Request } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { z } from 'zod';
import { connect, type Db } from '../db/client';
import { ApiError, authorise, type TokenVerifier } from './access';
import { defineRoutes, type Route } from './router';
import { crmRoutes } from './routes/crm';
import { meRoutes } from './routes/me';
import { adminRoutes } from './routes/admin';
import { settingsRoutes } from './routes/settings';
import { staffRoutes } from './routes/staff';
import { projectsRoutes } from './routes/projects';
import { quotesRoutes } from './routes/quotes';
import { deliveryRoutes } from './routes/delivery';
import { peopleOpsRoutes } from './routes/people-ops';
import { devRoutes } from './routes/dev';

const ROUTES = defineRoutes(
  meRoutes,
  crmRoutes,
  settingsRoutes,
  adminRoutes,
  staffRoutes,
  peopleOpsRoutes,
  projectsRoutes,
  quotesRoutes,
  deliveryRoutes,
  devRoutes,
);

let pool: ReturnType<typeof connect> | undefined;

// One small pool per Function instance, opened on the first request.
const database = (): Db => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set for the API.');
  pool ??= connect(url);
  return pool.db;
};

const CONFLICTS: Record<string, string> = {
  '23503': 'Something this refers to no longer exists. Refresh and try again.',
  '23505': 'That already exists.',
};

// Postgres reports constraint breaches by code, on the error itself or on the driver error Drizzle wraps.
const conflictMessage = (error: unknown): string | undefined => {
  for (let e = error, depth = 0; e && typeof e === 'object' && depth < 4; depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && CONFLICTS[code]) return CONFLICTS[code];
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
};

/** Routes one request and answers it with JSON, or a status and message the app can show. Tests and the local API pass their own database and token check. */
export async function handleApiRequest(
  req: Request,
  res: { status: (code: number) => { json: (body: unknown) => void } },
  db: () => Db = database,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  routes: Route<any>[] = ROUTES,
  verifyToken?: TokenVerifier,
): Promise<void> {
  const path = req.path.replace(/\/+$/, '') || '/';
  const route = routes.find((r) => r.method === req.method && r.pattern.test(path));
  if (!route) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  const started = Date.now();
  try {
    const params = path.match(route.pattern)?.slice(1) ?? [];
    const database = db();
    const caller = await authorise(database, req.headers.authorization, route.access, verifyToken);
    const body: unknown = route.body ? route.body.parse(req.body) : undefined;
    const result = await route.run({ db: database, caller, params, query: req.query, body });
    // A route that has nothing to say answers 204 with no body.
    if (result === undefined) res.status(204).json(undefined);
    else res.status(200).json(result);
    logger.info('[api]', { method: req.method, path, ms: Date.now() - started });
  } catch (error) {
    const conflict = conflictMessage(error);
    if (error instanceof ApiError) {
      res.status(error.status).json({ error: error.message });
    } else if (conflict) {
      res.status(409).json({ error: conflict });
    } else if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'The request was not valid.', issues: error.issues });
    } else {
      logger.error('[api] failed', { method: req.method, path, error: String(error) });
      res.status(500).json({ error: 'Something went wrong. Try again.' });
    }
  }
}
