// Tiny .env loader, no dependency: reads KEY=VALUE lines from a .env file (default: the
// current working directory), skipping blank lines and lines starting with #. Only sets a var
// if it isn't already set, so a real environment variable always wins. Lets SM_BLUEPRINTS_DIR
// (which bakes in a Windows username and Steam64 id) live in a local, gitignored .env file in
// whatever project consumes this package, instead of hardcoded in source.

import * as fs from 'fs';
import * as path from 'path';

export function loadEnvFile(envPath?: string): void {
  const resolved = envPath || path.join(process.cwd(), '.env');
  if (!fs.existsSync(resolved)) return;
  const lines = fs.readFileSync(resolved, 'utf8').split(/\r?\n/);
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eq = trimmed.indexOf('=');
    if (eq === -1) return;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (process.env[key] === undefined) process.env[key] = value;
  });
}
