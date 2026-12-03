// Merges a generated circuit's real blueprint output into an EXISTING real blueprint.json (a
// hand-built or otherwise already-saved construct), so you can add a generated section onto
// something you already have in-game without losing it. Two things have to be made to coexist,
// since both sides were built independently with no knowledge of each other:
//   1. Controller ids: the generated side's buildChild() always numbers its own controllers
//      starting at 1, which very likely collides with ids already used by the base blueprint.
//      Every generated controller's own `id` AND every `controllers[].id` reference INSIDE the
//      generated side get shifted by the same amount, so the generated section's internal
//      wiring stays self-consistent while no longer colliding with the base.
//   2. Positions: without an explicit offset, the generated section would spawn overlapping
//      wherever the base blueprint's own (x,y,z)=(0,0,0)-relative coordinates put it. Placing it
//      just past the base's own bounding box along X is a reasonable default (next to, not
//      inside, whatever's already there) -- pass your own `offset` to put it somewhere specific.

import { RealBlueprint, RealChild, Position } from './build-blueprint';

export interface MergeOpts {
  /** Shifts every generated part by this much. Default: placed just past the base's own
   *  bounding box along X (margin 3), with y/z unchanged. */
  offset?: Position;
}

function boundingBox(childs: RealChild[]): { min: Position; max: Position } {
  const min: Position = { x: Infinity, y: Infinity, z: Infinity };
  const max: Position = { x: -Infinity, y: -Infinity, z: -Infinity };
  childs.forEach((c) => {
    if (!c.pos) return;
    min.x = Math.min(min.x, c.pos.x);
    min.y = Math.min(min.y, c.pos.y);
    min.z = Math.min(min.z, c.pos.z);
    max.x = Math.max(max.x, c.pos.x);
    max.y = Math.max(max.y, c.pos.y);
    max.z = Math.max(max.z, c.pos.z);
  });
  return { min, max };
}

function maxControllerId(childs: RealChild[]): number {
  let max = 0;
  childs.forEach((c) => {
    if (c.controller?.id !== undefined) max = Math.max(max, c.controller.id);
  });
  return max;
}

export function mergeBlueprints(base: RealBlueprint, addition: RealBlueprint, opts: MergeOpts = {}): RealBlueprint {
  const baseChilds = base.bodies[0]?.childs ?? [];
  const additionChilds = addition.bodies[0]?.childs ?? [];

  const idShift = maxControllerId(baseChilds);
  const offset =
    opts.offset ??
    (() => {
      const baseBox = boundingBox(baseChilds);
      const addBox = boundingBox(additionChilds);
      const margin = 3;
      const dx = Number.isFinite(baseBox.max.x) && Number.isFinite(addBox.min.x) ? baseBox.max.x - addBox.min.x + margin : 0;
      return { x: dx, y: 0, z: 0 };
    })();

  const shiftedAddition: RealChild[] = additionChilds.map((child) => {
    const shifted: RealChild = {
      ...child,
      pos: { x: child.pos.x + offset.x, y: child.pos.y + offset.y, z: child.pos.z + offset.z },
    };
    if (child.controller) {
      shifted.controller = {
        ...child.controller,
        id: child.controller.id !== undefined ? child.controller.id + idShift : undefined,
        controllers: child.controller.controllers ? child.controller.controllers.map((c) => ({ id: c.id + idShift })) : child.controller.controllers,
      };
    }
    return shifted;
  });

  return {
    bodies: [{ childs: [...baseChilds, ...shiftedAddition] }, ...base.bodies.slice(1)],
    joints: [...(base.joints || []), ...(addition.joints || [])],
    version: base.version, // keep the base's own (already game-valid) version, not the generated side's
  };
}
