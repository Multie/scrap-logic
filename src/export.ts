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
import { build as buildRealBlueprint, computeControllerIdOf, RealBlueprint, Position } from './build-blueprint';
import { mergeBlueprints } from './merge';
import { loadBlueprint, findBlueprintDir } from './blueprint-io';

export interface ExportTarget {
  /** Create a brand-new blueprint folder with this display name. */
  newName?: string;
  /** Overwrite blueprint.json in place inside this existing blueprint (folder id OR its saved
   *  display name -- see blueprint-io.ts's findBlueprintDir()). */
  existingId?: string;
  /** Merge the generated circuit INTO this existing blueprint's real blueprint.json (folder id
   *  OR saved display name; controller ids and positions shifted to avoid colliding with what's
   *  already there -- see merge.ts) and write the combined result as a NEW blueprint, leaving
   *  this source untouched. Requires `newName`; mutually exclusive with `existingId`. */
  mergeInto?: string;
  /** Position offset for the generated section when `mergeInto` is used. Default: placed just
   *  past the existing blueprint's own bounding box along X (see merge.ts). */
  offset?: Position;
  /** With `mergeInto`: wires an EXISTING controller's output into a GENERATED node, referenced
   *  by its abstract Circuit node id (the id you gave e.g. `c.output('light', 'lamp')`). Find
   *  the existing controller's real id with `sm-sim describe`. */
  wireFromExisting?: { existingControllerId: number; toNode: string }[];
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

  let realBlueprint: RealBlueprint = buildRealBlueprint(graph, { cols: target.cols }); // throws on bad node types/refs

  const root = target.smRoot || BLUEPRINTS_ROOT;
  if ((target.newName || target.existingId || target.mergeInto) && !root) {
    throw new Error('No Blueprints folder known: pass --sm-root, or set SM_BLUEPRINTS_DIR in a .env file in your project root, or your shell.');
  }

  if (target.mergeInto) {
    if (target.existingId) throw new Error('mergeInto and existingId are mutually exclusive -- a merge always writes a NEW blueprint, never overwrites the source.');
    if (!target.newName) throw new Error('mergeInto requires newName -- the merged result is written as a new blueprint, leaving the source untouched.');
    const base = loadBlueprint(target.mergeInto, root); // accepts a folder id OR a saved display name
    realBlueprint = mergeBlueprints(base, realBlueprint, {
      offset: target.offset,
      wireFromExisting: target.wireFromExisting,
      additionControllerIdOf: target.wireFromExisting?.length ? computeControllerIdOf(graph) : undefined,
    });
  }

  const blueprintPath = path.join(outDir, 'blueprint.json');
  fs.writeFileSync(blueprintPath, JSON.stringify(realBlueprint));

  const result: ExportResult = { graphPath, blueprintPath };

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
    const dir = findBlueprintDir(target.existingId, root); // accepts a folder id OR a saved display name
    fs.copyFileSync(blueprintPath, path.join(dir, 'blueprint.json'));
    result.copiedTo = dir;
  }

  return result;
}
