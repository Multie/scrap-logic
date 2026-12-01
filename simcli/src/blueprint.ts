// Reverse-maps a REAL built blueprint.json (bodies[0].childs, real parts/shapeIds/controllers)
// back into the abstract {nodes, edges} graph the simulator understands. This is the inverse of
// build-blueprint.js's build() -- it lets the CLI simulate the actual build artifact (catching
// any bug the build step itself might introduce), not just the pre-build abstract spec.
//
// Reuses build-blueprint.js's own SHAPES/GATE_MODE_GUESS tables (required at runtime, not
// duplicated) so this never silently drifts from what the builder actually emits.

import { Graph, NodeSpec, PartType } from './types';

interface BuildBlueprintModule {
  SHAPES: Record<string, string>;
  GATE_MODE_GUESS: Record<string, number>;
}

// scrapmechanic/simcli/{src,dist}/blueprint.(ts|js) -> ../../build-blueprint.js (scrapmechanic/)
const { SHAPES, GATE_MODE_GUESS } = require('../../build-blueprint') as BuildBlueprintModule;

const GATE_SHAPE = SHAPES.AND; // all 6 gate types share this one shapeId
const MODE_TO_GATE: Record<number, PartType> = {};
for (const [name, mode] of Object.entries(GATE_MODE_GUESS)) MODE_TO_GATE[mode] = name as PartType;

const SHAPE_TO_SIMPLE_TYPE: Record<string, PartType> = {};
for (const [type, shapeId] of Object.entries(SHAPES)) {
  if (shapeId === GATE_SHAPE) continue; // gates resolved by mode, not shapeId, below
  SHAPE_TO_SIMPLE_TYPE[shapeId] = type as PartType;
}

interface RawController {
  id: number;
  mode?: number;
  controllers?: { id: number }[] | null;
}
interface RawChild {
  shapeId: string;
  controller?: RawController;
}
interface RawBlueprint {
  bodies: { childs: RawChild[] }[];
}

export function isRawBlueprint(data: unknown): data is RawBlueprint {
  return !!data && typeof data === 'object' && Array.isArray((data as RawBlueprint).bodies);
}

export function isAbstractGraph(data: unknown): data is Graph {
  return (
    !!data &&
    typeof data === 'object' &&
    Array.isArray((data as Graph).nodes) &&
    Array.isArray((data as Graph).edges)
  );
}

export function parseBlueprint(bp: RawBlueprint): Graph {
  const nodes: NodeSpec[] = [];
  const edges: { from: string; to: string }[] = [];

  for (const body of bp.bodies) {
    for (const child of body.childs) {
      const ctrl = child.controller;
      if (!ctrl) continue; // plain structural block -- no logic, no id to reference it by

      const id = 'n' + ctrl.id;
      let type: PartType;
      if (child.shapeId === GATE_SHAPE) {
        type = MODE_TO_GATE[ctrl.mode ?? -1] ?? 'AND';
      } else {
        type = SHAPE_TO_SIMPLE_TYPE[child.shapeId] ?? 'block';
      }

      const io = type === 'switch' || type === 'button' || type === 'sensor' ? 'input' : type === 'light' ? 'output' : 'internal';

      nodes.push({ id, type, io, label: `${type}#${ctrl.id}` });

      for (const down of ctrl.controllers || []) {
        edges.push({ from: id, to: 'n' + down.id });
      }
    }
  }

  return { nodes, edges };
}
