// Generates a real Scrap Mechanic blueprint.json from an abstract circuit graph (the same
// {nodes, edges} shape circuit.ts's Circuit.graph() produces). Ported from the original
// standalone build-blueprint.js: now uses this package's own Sim class directly instead of a
// second, nearly-identical simulator implementation that used to live at public/sim.js for the
// browser editor -- one simulator, used both to settle spawn states here and to run tests.

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { Graph, NodeSpec, PartType, GateType } from './types';
import { Sim } from './sim';

// Confirmed (see RESEARCH.md): the real Logic Gate part has 6 modes -- AND, OR, XOR, NAND, NOR,
// XNOR -- and aggregates however many signals are actually wired to it (not a fixed 2 inputs).
// There is no single-input NOT mode, but a NAND or NOR with only ONE input already behaves as
// NOT. 'NOT' stays a type in this abstract spec for readability; build() just gives it one edge
// like anything else and emits it as a single-input NAND underneath.
const GATE_SHAPE = '9f0f56e8-2c31-4d83-996c-d00a9b296c3f';
export const SHAPES: Record<PartType, string> = {
  AND: GATE_SHAPE, OR: GATE_SHAPE, XOR: GATE_SHAPE, NAND: GATE_SHAPE, NOR: GATE_SHAPE, XNOR: GATE_SHAPE,
  NOT: GATE_SHAPE,
  // button/sensor were swapped here originally -- confirmed wrong in-game (the "button" shapeId
  // spawned as a Sensor part for both the flip-flop test and the earlier Button Light test).
  // Controller field shapes below are unchanged, only the shapeIds are swapped.
  button: '1e8d93a4-506b-470d-9ada-9c0a321e2db5',
  switch: '7cf717d7-d167-4f2d-a6e7-6b2c70aa3986',
  sensor: '20dcd41c-0a11-4668-9b00-97f278ce21af',
  timer: '8f7fd0e7-c46e-4944-a414-7ce2437bb30f',
  light: 'ed27f5e2-cac5-4a32-a5d9-49f116acc6af',
  // Seen in the user's own LogicBoard blueprint as a plain structural block (frame/walls).
  // NOT confirmed to be the "Wood" material specifically -- could be a generically-colored
  // Plastic/Frame block. Check in-game what material it reports and tell me if it's wrong.
  block: 'df953d9c-234f-4ac2-af5e-f0490b223e71',
};

// Gate names are confirmed (AND/OR/XOR/NAND/NOR/XNOR); this ORDER -> mode number mapping is
// still a guess (assumed to match the order they're listed in) -- confirm in-game by cycling
// a placed gate's mode and tell me the real numbers so this can be corrected. NOT has no
// mode of its own; it's built from NAND, see GATE_SHAPE comment above.
// Deliberately has no 'NOT' entry -- there is no real NOT mode (see NOT_IMPLEMENTED_AS below),
// and blueprint.ts's reverse-mapper depends on an unknown/missing mode NOT resolving here.
export const GATE_MODE_GUESS: Record<Exclude<GateType, 'NOT'>, number> = { AND: 0, OR: 1, XOR: 2, NAND: 3, NOR: 4, XNOR: 5 };
const NOT_IMPLEMENTED_AS: Exclude<GateType, 'NOT'> = 'NAND';

function isGate(type: PartType): type is GateType {
  return ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'XNOR', 'NOT'].includes(type);
}

// Every gate/switch/timer has a saved `active` field -- the game uses it as that part's state
// the instant the blueprint spawns. Always writing `active:false` is only safe for a loop that
// has a single valid fixed point reachable from all-false; some loops (e.g. a cross-coupled
// latch, where exactly one of two complementary gates must be high) have NO valid state where
// everything is false, so spawning all-false starts them in a genuinely inconsistent condition
// that visibly flickers for a few ticks while it self-corrects (confirmed by testing in-game,
// and reproduced in the simulator -- see RESEARCH.md). Settling the circuit here, with every
// manual input left at its default false, and baking the result in as each node's initial
// `active` removes that spawn-time flicker instead of just tolerating it.
const SETTLE_TICKS = 200;
const RESET_HOLD_TICKS = 10;
function settledActiveStates(spec: Graph): Record<string, boolean> {
  const sim = new Sim(spec);
  // A cross-coupled latch (srLatch/toggleLatch, see circuit.ts) has TWO valid resting states
  // and settles to a SPECIFIC one of them from an unforced all-false start -- confirmed, for
  // this exact gate structure, to be B=1 (the "on" state), not B=0. Left alone, every bit of a
  // multi-bit counter built from these would spawn showing a nonzero value every time, with no
  // flicker (so the earlier fix wouldn't catch it) but still wrong. If the spec has a `reset`
  // input, hold it active first, as if the circuit shipped already cleared, THEN let everything
  // else settle unforced -- same convention a real flip-flop counter needs anyway (clear it
  // before trusting the count), just applied once at build time instead of needing a player to
  // press it personally before first use.
  if (spec.nodes.some((n) => n.id === 'reset')) {
    sim.setInput('reset', true);
    sim.run(RESET_HOLD_TICKS);
    sim.setInput('reset', false);
  }
  sim.run(SETTLE_TICKS);
  const settled: Record<string, boolean> = {};
  spec.nodes.forEach((n) => {
    settled[n.id] = sim.getState(n.id);
  });
  return settled;
}

export interface LayoutOpts {
  cols?: number;
}

export interface Position {
  x: number;
  y: number;
  z: number;
}

function layout(spec: Graph, opts?: LayoutOpts): Record<string, Position> {
  const internal = spec.nodes.filter((n) => n.io === 'internal' && !n.pos);
  const ioNodes = spec.nodes.filter((n) => n.io !== 'internal' && !n.pos);
  const pos: Record<string, Position> = {};
  spec.nodes.forEach((n) => {
    if (n.pos) pos[n.id] = n.pos;
  });

  // Pack internal nodes into a grid, 1 unit apart. Square-ish by default (narrowest footprint
  // overall); opts.cols overrides the column count directly for a thinner (fewer columns,
  // longer) or wider (more columns, shorter) build -- e.g. cols:1 is a single-file strip.
  const cols = opts && opts.cols ? Math.max(1, opts.cols) : Math.max(1, Math.ceil(Math.sqrt(internal.length)));
  internal.forEach((n, i) => {
    pos[n.id] = { x: i % cols, y: 10, z: Math.floor(i / cols) };
  });

  // spread io nodes far apart along a separate rail so they're easy to find & wire to real parts
  ioNodes.forEach((n, i) => {
    pos[n.id] = { x: i * 5, y: 10, z: -6 };
  });

  return pos;
}

export interface RealController {
  id?: number;
  controllers?: { id: number }[] | null;
  [key: string]: unknown;
}
export interface RealChild {
  color: string;
  pos: Position;
  shapeId: string;
  xaxis: number;
  zaxis: number;
  bounds?: Position;
  controller?: RealController;
}

function buildChild(node: NodeSpec, controllerId: number, position: Position, downstreamIds: number[], settledActive: boolean): RealChild {
  const shapeId = SHAPES[node.type];
  if (!shapeId) throw new Error('Unknown node type: ' + node.type);

  if (node.type === 'block') {
    // Plain structural block: no controller, no wiring -- just geometry to test placement/visibility.
    return {
      color: (node.color as string) || '9B683A',
      pos: position,
      shapeId,
      xaxis: 1,
      zaxis: 3,
      bounds: (node.bounds as Position) || { x: 1, y: 1, z: 1 },
    };
  }

  const controllers = downstreamIds.length ? downstreamIds.map((id) => ({ id })) : null;
  const active = !!settledActive; // see settledActiveStates() -- not just a hardcoded false

  let controller: RealController;
  if (isGate(node.type)) {
    const modeKey: Exclude<GateType, 'NOT'> = node.type === 'NOT' ? NOT_IMPLEMENTED_AS : node.type;
    const mode = node.mode !== undefined ? node.mode : GATE_MODE_GUESS[modeKey];
    controller = { active, controllers, id: controllerId, joints: null, mode };
  } else if (node.type === 'button') {
    // Minimal controller -- a plain momentary press, nothing to configure. This field set was
    // previously (wrongly) attached to the 'sensor' type; swapped alongside the shapeId fix.
    controller = { controllers, id: controllerId, joints: null };
  } else if (node.type === 'switch') {
    controller = { active, controllers, id: controllerId, joints: null };
  } else if (node.type === 'sensor') {
    // range/colorMode/audioEnabled match RESEARCH.md's independently-sourced sensor features
    // (detection range, color filtering) -- this field set was previously (wrongly) attached
    // to the 'button' type; swapped alongside the shapeId fix.
    controller = { audioEnabled: false, buttonMode: true, color: 'EEEEEE', colorMode: false, controllers, id: controllerId, joints: null, range: 2 };
  } else if (node.type === 'timer') {
    controller = { active, controllers, id: controllerId, joints: null, seconds: node.seconds || 1, ticks: 0 };
  } else if (node.type === 'light') {
    // A light's controller.color is the EMITTED color when lit -- respect node.color here too
    // so a colored light actually glows that color, not just a differently-painted fixture.
    controller = { color: node.color || 'DF7F01', coneAngle: 0, controllers, id: controllerId, joints: null, luminance: (node.luminance as number) || 50 };
  } else {
    throw new Error('No controller template for type: ' + node.type);
  }

  return {
    color: node.color || 'DF7F01', // the part's own paint color -- see Circuit.withColor()/color args
    pos: position,
    shapeId,
    xaxis: 1,
    zaxis: 3,
    controller,
  };
}

// Backplane material -> color. Both currently share the one guessed structural-block shapeId
// (see SHAPES.block above) -- this only tints the color. A real "concrete" shapeId would need
// to come from an in-game export of an actual Concrete block.
const BACKPLANE_COLOR: Record<string, string> = { wood: '9B683A', concrete: 'A6A6A6' };

// Sizes and positions a single backplane node to cover every OTHER node's position, with a
// 1-unit padding, sitting one unit below the y=10 plane every gate/part is placed on (see
// layout() above) -- a flat slab underneath everything, not overlapping any part.
function backplaneChild(material: string, positions: Record<string, Position>): RealChild {
  const pts = Object.values(positions);
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const minZ = Math.min(...pts.map((p) => p.z));
  const maxZ = Math.max(...pts.map((p) => p.z));
  const padding = 1;
  return {
    color: BACKPLANE_COLOR[material] || BACKPLANE_COLOR.wood,
    pos: { x: minX - padding, y: minY - 1, z: minZ - padding },
    shapeId: SHAPES.block,
    xaxis: 1,
    zaxis: 3,
    bounds: { x: maxX - minX + 1 + padding * 2, y: 1, z: maxZ - minZ + 1 + padding * 2 },
  };
}

export interface RealBlueprint {
  bodies: { childs: RealChild[] }[];
  joints: unknown[];
  version: number;
}

// The controllerId assigned to each non-backplane node, in declaration order (1-based) -- the
// same numbering build() uses internally. Exposed so callers (see export.ts's --wire) can
// resolve an abstract Circuit node id to the real controller id it will end up with, e.g. to
// wire a newly generated node to a SPECIFIC existing controller from an unrelated blueprint
// (see merge.ts) rather than just appending the generated section nearby.
export function computeControllerIdOf(spec: Graph): Record<string, number> {
  const nodes = spec.nodes.filter((n) => !n.backplane);
  const controllerIdOf: Record<string, number> = {};
  nodes.forEach((n, i) => {
    controllerIdOf[n.id] = i + 1;
  });
  return controllerIdOf;
}

export function build(spec: Graph, opts?: LayoutOpts): RealBlueprint {
  const backplaneNodes = spec.nodes.filter((n) => n.backplane);
  const nodes = spec.nodes.filter((n) => !n.backplane);
  const circuitSpec: Graph = { nodes, edges: spec.edges };

  const positions = layout(circuitSpec, opts);
  const controllerIdOf = computeControllerIdOf(spec);

  const downstream: Record<string, number[]> = {};
  nodes.forEach((n) => {
    downstream[n.id] = [];
  });
  // The real Logic Gate aggregates over however many signals are actually wired to it
  // (AND = all active, OR = any active, ...), not a fixed 2 inputs -- confirmed by community
  // sources, which also confirm a single-input NAND/NOR already behaves as NOT with no need
  // to duplicate the wire. So a plain one-edge-per-connection model is correct as-is.
  spec.edges.forEach((e) => {
    downstream[e.from].push(controllerIdOf[e.to]);
  });

  const settled = settledActiveStates(circuitSpec);
  const childs = nodes.map((n) => buildChild(n, controllerIdOf[n.id], positions[n.id], downstream[n.id], settled[n.id]));

  if (backplaneNodes.length && Object.keys(positions).length) {
    backplaneNodes.forEach((bn) => childs.push(backplaneChild(bn.material as string, positions)));
  }

  // NOTE: observed empirically -- a freshly authored blueprint.json this game build accepts
  // uses version:1; the game itself rewrote one of our version:4 test files down to 1 after
  // loading it with a "created for a later version" warning. Treat this as a save-revision
  // counter, not a fixed schema constant, and not as something to copy from other blueprints.
  return { bodies: [{ childs }], joints: [], version: 1 };
}

export function writeBlueprint(blueprintObj: RealBlueprint, name: string, blueprintsRoot: string): string {
  const id = crypto.randomUUID();
  const dir = path.join(blueprintsRoot, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'blueprint.json'), JSON.stringify(blueprintObj));
  fs.writeFileSync(
    path.join(dir, 'description.json'),
    JSON.stringify({ description: '', localId: id, name, type: 'Blueprint', version: 0 }, null, '\t')
  );
  return dir;
}

// Overwrites blueprint.json inside an EXISTING blueprint folder, leaving description.json
// (name/id) untouched. The game picks this up live if you re-open/reselect the blueprint
// in the Blueprints menu -- no full game reload needed, unlike creating a brand-new folder.
export function updateBlueprintInPlace(blueprintObj: RealBlueprint, existingDir: string): string {
  if (!fs.existsSync(path.join(existingDir, 'description.json'))) {
    throw new Error('Not a blueprint folder (no description.json found): ' + existingDir);
  }
  fs.writeFileSync(path.join(existingDir, 'blueprint.json'), JSON.stringify(blueprintObj));
  return existingDir;
}
