// Same SM_BLUEPRINTS_DIR convention as server.js -- kept here too since export.ts needs it and
// importing server.js (which starts an HTTP server on require) would be wrong. No hardcoded
// default: that would bake in a Windows username and Steam64 id. Set SM_BLUEPRINTS_DIR in a
// .env file at the scrapmechanic/ root (gitignored, see ../../load-env.js) or your shell.

import * as path from 'path';

const { loadEnvFile } = require('../../load-env') as { loadEnvFile: (p?: string) => void };
loadEnvFile(path.join(__dirname, '..', '..', '.env'));

export const BLUEPRINTS_ROOT = process.env.SM_BLUEPRINTS_DIR;
