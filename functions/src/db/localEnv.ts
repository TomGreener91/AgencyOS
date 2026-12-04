// Where the db: scripts find DATABASE_URL. Local development keeps every setting in the repo's one
// root .env; a DATABASE_URL set in the shell wins, to aim a script at another database on purpose.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

/** The repo's single local settings file, shared by the web app, the emulator and the db: scripts. */
export const LOCAL_ENV_FILE = new URL('../../../.env', import.meta.url);

/** Resolves DATABASE_URL and whether it came from the shell, so destructive scripts can ask for a flag. */
export function resolveDatabaseUrl(
  shellEnv: Partial<Record<string, string>> = process.env,
  file: URL = LOCAL_ENV_FILE,
): { url: string | undefined; fromShell: boolean } {
  const fromShell = shellEnv.DATABASE_URL?.trim();
  if (fromShell) return { url: fromShell, fromShell: true };
  try {
    return {
      url: parseEnv(readFileSync(file, 'utf8')).DATABASE_URL?.trim() || undefined,
      fromShell: false,
    };
  } catch {
    return { url: undefined, fromShell: false };
  }
}
