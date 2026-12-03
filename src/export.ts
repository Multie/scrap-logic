// Runs a compiled circuit program (any .js file exporting build(opts): Graph), writes its graph
// + the real built blueprint.json into ./build/<name>/ (relative to the consuming project's
// current directory), and -- if asked -- copies that blueprint.json into an actual Scrap
// Mechanic blueprint folder (new or existing, edited in place). This is the "compiler":
// TypeScript circuit program -> graph -> real blueprint parts.

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { Graph } from './types';
import { BLUEPRINTS_ROOT, BLUEPRINT_PREFIX } from './sm-paths';
import { build as buildRealBlueprint } from './build-blueprint';

export interface ExportTarget {
  /** Create a brand-new blueprint folder with this display name. */
  newName?: string;
  /** Overwrite blueprint.json in place inside this existing blueprint folder id. */
  existingId?: string;
  /** Override the default Blueprints root (otherwise SM_BLUEPRINTS_DIR env var/.env). */
  smRoot?: string;
  /** Column count for the internal-gate grid (see build-blueprint.ts's layout()). Default is a
   *  square-ish footprint; a small number (e.g. 1-4) makes a thin, elongated strip instead --
   *  useful for fitting a build into a narrow vehicle. */
  cols?: number;
  /** Where to write graph.json/blueprint.json. Defaults to ./build/<name> under the current
   *  working directory (the consuming project's root when run via its own npm script/CLI). */
  outDir?: string;
  /** Prepended to `newName` so every blueprint this generator creates is easy to pick out in
   *  the game's Blueprints list. Defaults to the SM_BLUEPRINT_PREFIX env var/.env (empty if
   *  unset). Ignored for --id updates, which never touch the saved name. */
  prefix?: string;
}

export interface ExportResult {
  graphPath: string;
  blueprintPath: string;
  copiedTo?: string;
}

export function exportCircuit(circuitName: string, graph: Graph, target: ExportTarget = {}): ExportResult {
  const outDir = target.outDir || path.join(process.cwd(), 'build', circuitName);
  fs.mkdirSync(outDir, { recursive: true });

  const graphPath = path.join(outDir, 'graph.json');
  fs.writeFileSync(graphPath, JSON.stringify(graph, null, 2));

  const realBlueprint = buildRealBlueprint(graph, { cols: target.cols }); // throws on bad node types/refs
  const blueprintPath = path.join(outDir, 'blueprint.json');
  fs.writeFileSync(blueprintPath, JSON.stringify(realBlueprint));

  const result: ExportResult = { graphPath, blueprintPath };

  const root = target.smRoot || BLUEPRINTS_ROOT;
  if ((target.newName || target.existingId) && !root) {
    throw new Error('No Blueprints folder known: pass --sm-root, or set SM_BLUEPRINTS_DIR in a .env file in your project root, or your shell.');
  }
  if (target.newName) {
    const prefix = target.prefix !== undefined ? target.prefix : BLUEPRINT_PREFIX;
    // A trailing space in SM_BLUEPRINT_PREFIX would be the natural way to separate it from the
    // name, but .env values get trimmed on load (see load-env.ts), so that space never survives
    // -- add one automatically instead of relying on whitespace the user can't actually keep.
    const separator = prefix && !/\s$/.test(prefix) ? ' ' : '';
    const id = crypto.randomUUID();
    const dir = path.join(root as string, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'description.json'),
      JSON.stringify({ description: '', localId: id, name: prefix + separator + target.newName, type: 'Blueprint', version: 0 }, null, '\t')
    );
    fs.copyFileSync(blueprintPath, path.join(dir, 'blueprint.json'));
    result.copiedTo = dir;
  } else if (target.existingId) {
    const dir = path.join(root as string, target.existingId);
    if (!fs.existsSync(path.join(dir, 'description.json'))) {
      throw new Error(`Not a blueprint folder (no description.json found): ${dir}`);
    }
    fs.copyFileSync(blueprintPath, path.join(dir, 'blueprint.json'));
    result.copiedTo = dir;
  }

  return result;
}
