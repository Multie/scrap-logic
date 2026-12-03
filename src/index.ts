// Public API surface for `import ... from 'scrap-logic'`. The CLI (sm-sim) is the other
// half of this package -- for most usage you'll write a circuit.ts against Circuit, build it
// with your own tsc, and run `sm-sim export ./dist/your-circuit.js ...` rather than importing
// build-blueprint.ts directly, but it's exported here too for programmatic use.

export { Circuit, Signal } from './circuit';
export { Sim } from './sim';
export { Graph, NodeSpec, EdgeSpec, PartType, GateType, IoKind } from './types';
export { build, writeBlueprint, updateBlueprintInPlace, computeControllerIdOf, SHAPES, GATE_MODE_GUESS, RealBlueprint, RealChild, RealController, Position, LayoutOpts } from './build-blueprint';
export { parseBlueprint, isRawBlueprint, isAbstractGraph } from './blueprint';
export { parseScript, Instruction } from './script';
export { BLUEPRINTS_ROOT, BLUEPRINT_PREFIX } from './sm-paths';
export { loadEnvFile } from './load-env';
export { listBlueprints, findBlueprintDir, loadBlueprint, describeBlueprintParts, BlueprintInfo, BlueprintPartInfo } from './blueprint-io';
export { mergeBlueprints, MergeOpts } from './merge';
