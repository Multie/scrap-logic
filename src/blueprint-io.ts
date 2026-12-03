// Finding and loading an EXISTING real blueprint by its folder id OR its saved display name --
// the piece that was previously only reachable through the CLI's --merge-into flag. Exposed
// here so a circuit.ts program can call loadBlueprint()/mergeBlueprints() directly instead of
// only being able to merge as an export-time CLI step.

import * as fs from 'fs';
import * as path from 'path';
import { RealBlueprint, SHAPES, GATE_MODE_GUESS, Position } from './build-blueprint';
import { PartType } from './types';
import { BLUEPRINTS_ROOT } from './sm-paths';

export interface BlueprintInfo {
  id: string;
  name: string;
  description: string;
}

/** Lists every blueprint folder under `root` (default: SM_BLUEPRINTS_DIR) that has a readable
 *  description.json. Useful for figuring out a name/id to pass to loadBlueprint(). */
export function listBlueprints(root?: string): BlueprintInfo[] {
  const dir = root || BLUEPRINTS_ROOT;
  if (!dir) throw new Error('No Blueprints folder known: pass root, or set SM_BLUEPRINTS_DIR in a .env file or your shell.');
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d): BlueprintInfo | null => {
      const descPath = path.join(dir, d.name, 'description.json');
      if (!fs.existsSync(descPath)) return null;
      try {
        const desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
        return { id: d.name, name: desc.name, description: desc.description || '' };
      } catch {
        return null;
      }
    })
    .filter((x): x is BlueprintInfo => x !== null);
}

/** Resolves a blueprint folder by its literal id, or by matching description.json's saved name
 *  (case-insensitive) if no id-named folder exists. Throws a clear error -- listing what names
 *  ARE known -- if nothing matches, or if the name is ambiguous (several blueprints share it;
 *  the game itself only shows one of them, same issue noted in RESEARCH.md). */
export function findBlueprintDir(nameOrId: string, root?: string): string {
  const dir = root || BLUEPRINTS_ROOT;
  if (!dir) throw new Error('No Blueprints folder known: pass root, or set SM_BLUEPRINTS_DIR in a .env file or your shell.');

  const direct = path.join(dir, nameOrId);
  if (fs.existsSync(path.join(direct, 'description.json'))) return direct;

  const all = listBlueprints(dir);
  const byName = all.filter((b) => b.name.toLowerCase() === nameOrId.toLowerCase());
  if (byName.length === 1) return path.join(dir, byName[0].id);
  if (byName.length > 1) {
    throw new Error(`Multiple blueprints are named "${nameOrId}" (ids: ${byName.map((b) => b.id).join(', ')}) -- use one of those ids directly instead.`);
  }
  throw new Error(`No blueprint found named or with id "${nameOrId}". Known names: ${all.map((b) => b.name).join(', ') || '(none)'}`);
}

/** Loads an existing real blueprint.json by name or folder id -- see findBlueprintDir(). */
export function loadBlueprint(nameOrId: string, root?: string): RealBlueprint {
  const dir = findBlueprintDir(nameOrId, root);
  return JSON.parse(fs.readFileSync(path.join(dir, 'blueprint.json'), 'utf8'));
}

export interface BlueprintPartInfo {
  id: number;
  type: PartType;
  pos: Position;
  color: string;
}

// Same shapeId/mode reverse-mapping blueprint.ts's parseBlueprint() uses, duplicated here
// (small, and already duplicated once between those two files) rather than threading an extra
// shared import through for what's a ~10-line table build.
const GATE_SHAPE = SHAPES.AND;
const MODE_TO_GATE: Record<number, PartType> = {};
for (const [name, mode] of Object.entries(GATE_MODE_GUESS)) MODE_TO_GATE[mode] = name as PartType;
const SHAPE_TO_SIMPLE_TYPE: Record<string, PartType> = {};
for (const [type, shapeId] of Object.entries(SHAPES)) {
  if (shapeId === GATE_SHAPE) continue;
  SHAPE_TO_SIMPLE_TYPE[shapeId] = type as PartType;
}

/** Lists every wired part (anything with a controller -- gates, switches, sensors, buttons,
 *  timers, lights; NOT plain structural blocks, which have no controller/id at all) in a real
 *  blueprint, with its real controller id, inferred type, position, and paint color. This is
 *  what there IS to statically know about a loaded blueprint -- TypeScript can't type-check an
 *  arbitrary runtime JSON file's contents ahead of time, so this is also what `sm-sim describe`
 *  (see cli.ts) uses to generate a small .ts file with named constants for real autocomplete on
 *  a SPECIFIC blueprint's controller ids, regenerated whenever that blueprint changes. */
export function describeBlueprintParts(bp: RealBlueprint): BlueprintPartInfo[] {
  const out: BlueprintPartInfo[] = [];
  bp.bodies.forEach((body) =>
    body.childs.forEach((child) => {
      if (!child.controller || child.controller.id === undefined) return; // plain block, not addressable
      const type: PartType =
        child.shapeId === GATE_SHAPE ? MODE_TO_GATE[(child.controller.mode as number) ?? -1] ?? 'AND' : SHAPE_TO_SIMPLE_TYPE[child.shapeId] ?? 'block';
      out.push({ id: child.controller.id, type, pos: child.pos, color: child.color });
    })
  );
  return out.sort((a, b) => a.id - b.id);
}
