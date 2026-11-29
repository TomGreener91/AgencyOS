// Starts the local Firebase emulators (Auth, Firestore, Storage) for the demo project, keeping their
// data between runs in .firebase-emulator-data.
//   node scripts/emulators.mjs start          -> emulators only
//   node scripts/emulators.mjs exec <command> -> emulators, then <command> (e.g. vite) against them
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const PROJECT_ID = 'demo-agencyos';
const DATA_DIR = '.firebase-emulator-data';

const [mode = 'start', ...command] = process.argv.slice(2);
if (mode !== 'start' && mode !== 'exec') {
  console.error(`Unknown mode "${mode}". Use "start" or "exec <command>".`);
  process.exit(1);
}
if (mode === 'exec' && command.length === 0) {
  console.error('Pass the command to run against the emulators, e.g. "exec vite".');
  process.exit(1);
}

const args = [`emulators:${mode}`, '--project', PROJECT_ID, '--export-on-exit', DATA_DIR];
if (existsSync(`${DATA_DIR}/firebase-export-metadata.json`)) args.push('--import', DATA_DIR);
if (mode === 'exec') args.push('--ui', `"${command.join(' ')}"`);

const child = spawn('firebase', args, {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, VITE_USE_FIREBASE_EMULATORS: 'true' },
});
child.on('exit', (code) => process.exit(code ?? 0));
