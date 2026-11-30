// Starts the local Firebase emulators (Auth, Firestore, Functions, Storage) for the demo project,
// keeping their data between runs in .firebase-emulator-data. The Functions bundle is built first,
// then rebuilt on change while the emulators run.
//   node scripts/emulators.mjs start          -> emulators only
//   node scripts/emulators.mjs exec <command> -> emulators, then <command> (e.g. vite) against them
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const PROJECT_ID = 'demo-agencyos';
const DATA_DIR = '.firebase-emulator-data';
const FUNCTIONS_DIR = 'functions';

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
  env: { ...process.env, VITE_USE_FIREBASE_EMULATORS: 'true' },
});
child.on('exit', (code) => process.exit(code ?? 0));
