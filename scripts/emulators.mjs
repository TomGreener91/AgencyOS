// Starts the local Firebase emulators (Auth, Functions, Storage) for the demo project,
// keeping their data between runs in .firebase-emulator-data. The Functions bundle is built first,
// then rebuilt on change while the emulators run.
//   node scripts/emulators.mjs start          -> emulators only
//   node scripts/emulators.mjs exec <command> -> emulators, then <command> (e.g. vite) against them
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const PROJECT_ID = 'demo-agencyos';
const DATA_DIR = '.firebase-emulator-data';
const FUNCTIONS_DIR = 'functions';

// Every local setting lives in the root .env. The emulated API reads the ones it needs from the
// emulator's own environment, so they are handed over here.
const API_SETTINGS = ['DATABASE_URL'];
const localSettings = (() => {
  try {
    return parseEnv(readFileSync('.env', 'utf8'));
  } catch {
    return {};
  }
})();
const apiSettings = Object.fromEntries(
  API_SETTINGS.filter((name) => localSettings[name]).map((name) => [name, localSettings[name]]),
);
if (!apiSettings.DATABASE_URL) {
  console.warn('!  Set DATABASE_URL in .env (see .env.example), or the API cannot reach Postgres.');
}

const [mode = 'start', ...command] = process.argv.slice(2);
if (mode !== 'start' && mode !== 'exec') {
  console.error(`Unknown mode "${mode}". Use "start" or "exec <command>".`);
  process.exit(1);
}
if (mode === 'exec' && command.length === 0) {
  console.error('Pass the command to run against the emulators, e.g. "exec vite".');
  process.exit(1);
}

const runOrExit = (commandLine) => {
  const result = spawnSync(commandLine, { stdio: 'inherit', shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

if (!existsSync(`${FUNCTIONS_DIR}/node_modules`)) {
  runOrExit(`npm --prefix ${FUNCTIONS_DIR} install`);
}
runOrExit(`npm --prefix ${FUNCTIONS_DIR} run build`);

const functionsWatch = spawn(`npm --prefix ${FUNCTIONS_DIR} run build:watch`, {
  stdio: ['ignore', 'inherit', 'inherit'],
  shell: true,
});
const stopFunctionsWatch = () => {
  if (functionsWatch.exitCode !== null || functionsWatch.signalCode !== null) return;
  if (!functionsWatch.pid) return;
  if (process.platform === 'win32') {
    // On Windows a kill stops only the shell, not npm and esbuild under it, so end the whole tree.
    spawnSync('taskkill', ['/pid', String(functionsWatch.pid), '/t', '/f'], { stdio: 'ignore' });
  } else {
    functionsWatch.kill('SIGTERM');
  }
};
process.on('exit', stopFunctionsWatch);

const args = [`emulators:${mode}`, '--project', PROJECT_ID, '--export-on-exit', DATA_DIR];
if (existsSync(`${DATA_DIR}/firebase-export-metadata.json`)) args.push('--import', DATA_DIR);
if (mode === 'exec') args.push('--ui', `"${command.join(' ')}"`);

const child = spawn('firebase', args, {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, ...apiSettings, VITE_USE_FIREBASE_EMULATORS: 'true' },
});
child.on('exit', (code) => process.exit(code ?? 0));

// The emulator starts one API worker per request that arrives while the others are busy, and a cold
// worker can take over 30 seconds. The app sends several requests at once on load, so this starts
// WARM_WORKERS of them in parallel, each until the API itself answers (401: no sign-in token).
const WARM_WORKERS = 4;
const functionsRegion = () => 'us-central1';
const warmWorker = async (url, started) => {
  while (Date.now() - started < 180_000) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (response.status < 500) return true;
    } catch {
      // Not listening yet, or the worker is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return false;
};
const warmApi = async () => {
  const url = `http://127.0.0.1:5001/${PROJECT_ID}/${functionsRegion()}/api/me`;
  const started = Date.now();
  const warmed = await Promise.all(
    Array.from({ length: WARM_WORKERS }, () => warmWorker(url, started)),
  );
  const seconds = Math.round((Date.now() - started) / 1000);
  if (warmed.every(Boolean)) {
    console.info(`i  api: ${WARM_WORKERS} workers warm and answering (${seconds}s).`);
  } else {
    console.warn('!  api: did not answer within 3 minutes; the app will offer Retry.');
  }
};
void warmApi();
