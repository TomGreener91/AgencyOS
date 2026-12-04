// `npm run local-api` (started by `npm run dev:local` in the repo root): the real API routes on a plain
// Node server, over PGlite, an in-memory Postgres loaded with the sample data at every start. No
// Firebase, emulator or database to set up; everything is gone when it stops.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Request } from 'firebase-functions/v2/https';
import { handleApiRequest } from '../api';
import { DB_OPTIONS, type Db } from '../db/client';
import { seedSample } from '../db/seed';
import { localTokenVerifier } from './localTokens';

const HOST = '127.0.0.1';
const PORT = Number(process.env.LOCAL_API_PORT) || 5005;

// Lets the dev routes (Hard Reset DB) run here, as they do in the emulator.
process.env.AGENCYOS_LOCAL_API = 'true';

const client = new PGlite();
const db = drizzle(client, DB_OPTIONS) as unknown as Db;
await migrate(db as never, { migrationsFolder: resolve(process.cwd(), 'db/migrations') });
await seedSample(db);

const database = (): Db => db;
const verifyToken = localTokenVerifier(database);

const readBody = async (req: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? (JSON.parse(text) as unknown) : undefined;
};

const queryOf = (params: URLSearchParams): Record<string, string | string[]> => {
  const query: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    query[key] = values.length > 1 ? values : (values[0] ?? '');
  }
  return query;
};

const reply = (res: ServerResponse, status: number, body: unknown): void => {
  if (body === undefined) {
    res.writeHead(status).end();
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
};

const server = createServer((req, res) => {
  // The app runs on Vite's port, so this answers cross-origin calls from any local page.
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }

  void (async () => {
    const url = new URL(req.url ?? '/', `http://${HOST}`);
    let body: unknown;
    try {
      body = await readBody(req);
    } catch {
      reply(res, 400, { error: 'The request body was not valid JSON.' });
      return;
    }
    const request = {
      method: req.method,
      path: url.pathname,
      query: queryOf(url.searchParams),
      headers: req.headers,
      body,
    } as unknown as Request;
    await handleApiRequest(
      request,
      { status: (code) => ({ json: (payload) => reply(res, code, payload) }) },
      database,
      undefined,
      verifyToken,
    );
  })().catch((error: unknown) => {
    console.error('[local-api] request failed', error);
    if (!res.headersSent) reply(res, 500, { error: 'Something went wrong. Try again.' });
  });
});

const stop = (): void => {
  server.close();
  void client.close().finally(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

server.listen(PORT, HOST, () => {
  console.info(`Local API ready on http://${HOST}:${PORT} (in-memory sample data)`);
});
