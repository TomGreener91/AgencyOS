// The shape of an API route and how routes are combined. Each module owns a list of routes; index.ts joins them.
import type { Request } from 'firebase-functions/v2/https';
import type { z } from 'zod';
import type { Db } from '../db/client';
import type { Access, Caller } from './access';

/** What a route handler receives once the caller is checked and the body is validated. */
export type RouteContext<Body> = {
  db: Db;
  caller: Caller;
  params: string[];
  query: Request['query'];
  body: Body;
};

/** One API endpoint: its method and path, who may call it, the body it accepts and what it does. */
export type Route<Body> = {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  pattern: RegExp;
  access: Access;
  body?: z.ZodType<Body>;
  run: (ctx: RouteContext<Body>) => Promise<unknown>;
};

/** Joins each module's routes into the one table the API searches. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const defineRoutes = (...groups: Route<any>[][]): Route<any>[] => groups.flat();
