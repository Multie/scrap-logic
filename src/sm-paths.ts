// SM_BLUEPRINTS_DIR convention: no hardcoded default (that would bake in a Windows username and
// Steam64 id into this published package). Set it in a .env file in whatever project consumes
// this package (loaded from the current working directory -- see load-env.ts) or your shell.

import { loadEnvFile } from './load-env';

loadEnvFile();

export const BLUEPRINTS_ROOT = process.env.SM_BLUEPRINTS_DIR;

// Optional prefix prepended to every NEW blueprint's name (see export.ts), so everything this
// generator creates is easy to pick out in the game's Blueprints list. Not applied to --id
// updates, which overwrite blueprint.json in place and leave the saved name untouched.
export const BLUEPRINT_PREFIX = process.env.SM_BLUEPRINT_PREFIX || '';
