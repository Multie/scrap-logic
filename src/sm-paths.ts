// SM_BLUEPRINTS_DIR convention: no hardcoded default (that would bake in a Windows username and
// Steam64 id into this published package). Set it in a .env file in whatever project consumes
// this package (loaded from the current working directory -- see load-env.ts) or your shell.

import { loadEnvFile } from './load-env';

loadEnvFile();

export const BLUEPRINTS_ROOT = process.env.SM_BLUEPRINTS_DIR;
