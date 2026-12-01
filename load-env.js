// Tiny .env loader, no dependency: reads KEY=VALUE lines from a .env file (default: one next
// to this file), skipping blank lines and lines starting with #. Only sets a var if it isn't
// already set, so a real environment variable always wins. Kept so SM_BLUEPRINTS_DIR (which
// otherwise bakes in your Windows username and Steam64 id) can live in a local, gitignored
// .env file instead of hardcoded in source or required as a one-off shell export every run.

const fs = require('fs');
const path = require('path');

function loadEnvFile(envPath) {
  envPath = envPath || path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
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

module.exports = { loadEnvFile };
