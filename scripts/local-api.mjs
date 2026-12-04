// `npm run dev:local`: the app against the local API (functions/src/local/localApi.ts), with no
// Firebase emulators, Java or database. The API keeps the sample data in memory and reloads it
// at every start. Sign in by picking a sample staff member on the login screen.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const FUNCTIONS_DIR = 'functions';
const PORT = process.env.LOCAL_API_PORT || '5005';
const API_URL = `http://127.0.0.1:${PORT}`;
const READY = 'Local API ready';

if (!existsSync(`${FUNCTIONS_DIR}/node_modules`)) {
  const install = spawnSync(`npm --prefix ${FUNCTIONS_DIR} install`, {
    stdio: 'inherit',
    shell: true,
  });
  if (install.status !== 0) process.exit(install.status ?? 1);
}

const children = [];

// On Windows a kill stops only the shell, not npm and node under it, so end the whole tree.
const stop = (child) => {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
};
const stopAll = () => children.forEach(stop);
process.on('exit', stopAll);
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

const api = spawn(`npm --prefix ${FUNCTIONS_DIR} run local-api`, {
  stdio: ['ignore', 'pipe', 'inherit'],
  shell: true,
  env: { ...process.env, LOCAL_API_PORT: PORT },
});
children.push(api);

let appStarted = false;
api.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  if (appStarted || !String(chunk).includes(READY)) return;
  appStarted = true;
  // Extra arguments go to Vite, e.g. `npm run dev:local -- --open`.
  const app = spawn(['npx vite', ...process.argv.slice(2)].join(' '), {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, VITE_LOCAL_API_URL: API_URL },
  });
  children.push(app);
  app.on('exit', (code) => process.exit(code ?? 0));
});
api.on('exit', (code) => {
  if (!appStarted) console.error('The local API stopped before it was ready.');
  process.exit(code ?? 1);
});
