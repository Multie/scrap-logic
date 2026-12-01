// Runs a compiled circuit program (dist/circuits/<name>.js, exporting build(opts): Graph),
// writes its graph + the real built blueprint.json into build/<name>/, and -- if asked -- copies
// that blueprint.json into an actual Scrap Mechanic blueprint folder (new or existing, edited in
// place). This is the "compiler": TypeScript circuit program -> graph -> real blueprint parts.

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { Graph } from './types';
import { BLUEPRINTS_ROOT } from './sm-paths';

interface BuildBlueprintModule {
  build: (graph: Graph, opts?: { cols?: number }) => unknown;
}
// scrapmechanic/simcli/{src,dist}/export.(ts|js) -> ../../build-blueprint.js (scrapmechanic/)
const { build: buildRealBlueprint } = require('../../build-blueprint') as BuildBlueprintModule;

const BUILD_DIR = path.join(__dirname, '..', 'build'); // simcli/build -- compiled artifacts, not SM blueprints

export interface ExportTarget {
  /** Create a brand-new blueprint folder with this display name. */
  newName?: string;
  /** Overwrite blueprint.json in place inside this existing blueprint folder id. */
  existingId?: string;
  /** Override the default Blueprints root (otherwise SM_BLUEPRINTS_DIR env var, then the hardcoded default). */
  smRoot?: string;
  /** Column count for the internal-gate grid (see build-blueprint.js's layout()). Default is a
   *  square-ish footprint; a small number (e.g. 1-4) makes a thin, elongated strip instead --
   *  useful for fitting a build into a narrow vehicle. */
  cols?: number;
}

export interface ExportResult {
  graphPath: string;
  blueprintPath: string;
  copiedTo?: string;
}

export function exportCircuit(circuitName: string, graph: Graph, target: ExportTarget = {}): ExportResult {
  const outDir = path.join(BUILD_DIR, circuitName);
  fs.mkdirSync(outDir, { recursive: true });

  const graphPath = path.join(outDir, 'graph.json');
  fs.writeFileSync(graphPath, JSON.stringify(graph, null, 2));

  const realBlueprint = buildRealBlueprint(graph, { cols: target.cols }); // throws on bad node types/refs
  const blueprintPath = path.join(outDir, 'blueprint.json');
  fs.writeFileSync(blueprintPath, JSON.stringify(realBlueprint));

  const result: ExportResult = { graphPath, blueprintPath };

  const root = target.smRoot || BLUEPRINTS_ROOT;
  if ((target.newName || target.existingId) && !root) {
    throw new Error(
      'No Blueprints folder known: pass --sm-root, or set SM_BLUEPRINTS_DIR in a .env file at the scrapmechanic/ root (see load-env.js) or your shell.'
    );
  }
  if (target.newName) {
    const id = crypto.randomUUID();
    const dir = path.join(root as string, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'description.json'),
      JSON.stringify({ description: '', localId: id, name: target.newName, type: 'Blueprint', version: 0 }, null, '\t')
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
