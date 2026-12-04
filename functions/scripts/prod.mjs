// Runs one of the db: scripts against the production database: DATABASE_URL comes from
// functions/.env.prod instead of .env.local. Usage: node scripts/prod.mjs <script> [args...]
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const PROD_ENV_FILE = '.env.prod';
const [script, ...args] = process.argv.slice(2);
if (!script) throw new Error('Usage: node scripts/prod.mjs <script> [args...]');
if (!existsSync(resolve(import.meta.dirname, '..', PROD_ENV_FILE))) {
  throw new Error(`Create functions/${PROD_ENV_FILE} with the production DATABASE_URL first.`);
}

console.info(`Using functions/${PROD_ENV_FILE}: the PRODUCTION database.`);
const passThrough = args.length ? ` -- ${args.join(' ')}` : '';
const result = spawnSync(`npm run ${script}${passThrough}`, {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, DB_ENV_FILE: PROD_ENV_FILE },
});
process.exit(result.status ?? 1);
