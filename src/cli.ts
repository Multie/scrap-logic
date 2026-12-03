#!/usr/bin/env node
// CLI entry point. Usage:
//   sm-sim run <file.json> [--script path.simscript] [--trace]
//   sm-sim export <path/to/compiled-circuit.js> [--bits N] [--width N | --thin]
//                  [--new "Blueprint Name" | --id <existingBlueprintId>] [--sm-root <path>]
//
// run: <file.json> can be EITHER a real built blueprint.json (bodies[...]) OR an abstract
// circuit graph (nodes/edges, e.g. a blueprint's schematic.json sidecar) -- auto-detected.
// Without --script, it just loads the graph, lists manual inputs, and exits.
//
// export: runs ANY compiled circuit module (a .js file -- usually the tsc output of your own
// circuit.ts program built against this package's Circuit builder) that exports build(opts):
// Graph, writes its graph + the real blueprint.json under ./build/<name>/ (relative to your
// current directory), and if --new or --id is given, copies that blueprint.json into an actual
// Scrap Mechanic blueprint folder. <path/to/compiled-circuit.js> is resolved relative to your
// current directory, same as any other file argument -- it does NOT need to live inside this
// package; it's your own project's compiled circuit.

import * as fs from 'fs';
import * as path from 'path';
import { Sim } from './sim';
import { parseBlueprint, isRawBlueprint, isAbstractGraph } from './blueprint';
import { parseScript, Instruction } from './script';
import { Graph } from './types';
import { exportCircuit } from './export';
import { loadBlueprint, describeBlueprintParts, BlueprintPartInfo } from './blueprint-io';

function loadGraph(filePath: string): Graph {
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (isAbstractGraph(raw)) return raw;
  if (isRawBlueprint(raw)) return parseBlueprint(raw);
  throw new Error(`${filePath} is neither an abstract graph ({nodes,edges}) nor a blueprint ({bodies}).`);
}

function fmtState(sim: Sim, id: string): string {
  return `${id}=${sim.getState(id) ? 1 : 0}`;
}

function runScript(sim: Sim, instructions: Instruction[], trace: boolean): number {
  let failures = 0;
  for (const instr of instructions) {
    switch (instr.op) {
      case 'set':
        sim.setInput(instr.id, instr.value);
        if (trace) console.log(`[t=${sim.getTick()}] set ${instr.id}=${instr.value ? 1 : 0}`);
        break;
      case 'tick':
        sim.run(instr.n);
        if (trace) console.log(`[t=${sim.getTick()}] ticked ${instr.n}`);
        break;
      case 'pulse':
        sim.setInput(instr.id, true);
        sim.tick();
        sim.setInput(instr.id, false);
        sim.run(instr.settle);
        if (trace) console.log(`[t=${sim.getTick()}] pulsed ${instr.id} (settled ${instr.settle})`);
        break;
      case 'expect': {
        const actual = sim.getState(instr.id);
        const ok = actual === instr.value;
        if (!ok) failures++;
        console.log(
          `${ok ? 'OK  ' : 'FAIL'} line ${instr.line}: expected ${instr.id}=${instr.value ? 1 : 0}, got ${actual ? 1 : 0} (t=${sim.getTick()})`
        );
        break;
      }
      case 'print':
        console.log(`[t=${sim.getTick()}] ` + instr.ids.map((id) => fmtState(sim, id)).join(' '));
        break;
      case 'reset':
        sim.resetState();
        if (trace) console.log('reset');
        break;
    }
  }
  return failures;
}

function cmdRun(args: string[]): void {
  if (args.length < 1) {
    console.error('Usage: sm-sim run <file.json> [--script path.simscript] [--trace]');
    process.exit(1);
  }

  const filePath = path.resolve(args[0]);
  const scriptIdx = args.indexOf('--script');
  const scriptPath = scriptIdx !== -1 ? path.resolve(args[scriptIdx + 1]) : null;
  const trace = args.includes('--trace');

  const graph = loadGraph(filePath);
  console.log(`Loaded ${filePath}: ${graph.nodes.length} nodes, ${graph.edges.length} edges.`);

  const sim = new Sim(graph);

  const manual = sim.manualInputs();
  console.log(`Manual inputs (${manual.length}): ` + manual.map((n) => `${n.id} (${n.type})`).join(', '));

  if (!scriptPath) {
    console.log('No --script given; nothing to run. Pass one to drive the simulation.');
    return;
  }

  const instructions = parseScript(fs.readFileSync(scriptPath, 'utf8'));
  const failures = runScript(sim, instructions, trace);

  if (failures > 0) {
    console.error(`\n${failures} expectation(s) failed.`);
    process.exit(1);
  } else {
    console.log('\nAll expectations passed.');
  }
}

function argValue(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  return i !== -1 ? args[i + 1] : undefined;
}

/** Every value following each occurrence of a repeatable flag, e.g. `--wire a --wire b`. */
function argAllValues(args: string[], flag: string): string[] {
  const out: string[] = [];
  args.forEach((a, i) => {
    if (a === flag) out.push(args[i + 1]);
  });
  return out;
}

function cmdExport(args: string[]): void {
  if (args.length < 1) {
    console.error(
      'Usage: sm-sim export <path/to/compiled-circuit.js> [--bits N] [--width N | --thin] [--new "Name" | --id <existingId> | --merge-into <existingId> --new "Name" [--offset x,y,z] [--wire <existingControllerId>:<nodeId>]...] [--sm-root <path>] [--prefix <str>]'
    );
    process.exit(1);
  }

  const modulePath = path.resolve(args[0]);
  if (!fs.existsSync(modulePath)) {
    console.error(`No such file: ${modulePath} -- is your own circuit.ts built? (tsc / npm run build in your project)`);
    process.exit(1);
  }

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require(modulePath) as { build: (opts: Record<string, unknown>) => Graph };
  if (typeof mod.build !== 'function') {
    console.error(`${modulePath} does not export a build(opts) function.`);
    process.exit(1);
  }

  const circuitName = path.basename(modulePath, path.extname(modulePath));

  const bitsStr = argValue(args, '--bits');
  const opts: Record<string, unknown> = {};
  if (bitsStr) opts.bits = parseInt(bitsStr, 10);

  const graph = mod.build(opts);
  console.log(`Compiled "${circuitName}": ${graph.nodes.length} nodes, ${graph.edges.length} edges.`);

  const widthStr = argValue(args, '--width');
  // --thin collapses the internal-gate grid to a single row (a long, flat strip instead of a
  // square-ish block) without needing to know/guess the exact internal node count -- any
  // column count at least that large has the same effect (see build-blueprint.ts's layout()).
  const cols = args.includes('--thin') ? 999999 : widthStr ? parseInt(widthStr, 10) : undefined;

  const offsetStr = argValue(args, '--offset');
  let offset;
  if (offsetStr) {
    const [x, y, z] = offsetStr.split(',').map((n) => parseFloat(n));
    offset = { x: x || 0, y: y || 0, z: z || 0 };
  }

  // --wire <existingControllerId>:<generatedNodeId>, repeatable -- see merge.ts's wireFromExisting.
  const wireFromExisting = argAllValues(args, '--wire').map((spec) => {
    const [idStr, toNode] = spec.split(':');
    if (!idStr || !toNode) throw new Error(`--wire "${spec}" isn't "<existingControllerId>:<nodeId>"`);
    return { existingControllerId: parseInt(idStr, 10), toNode };
  });

  const result = exportCircuit(circuitName, graph, {
    newName: argValue(args, '--new'),
    existingId: argValue(args, '--id'),
    mergeInto: argValue(args, '--merge-into'),
    offset,
    wireFromExisting: wireFromExisting.length ? wireFromExisting : undefined,
    smRoot: argValue(args, '--sm-root'),
    prefix: argValue(args, '--prefix'),
    cols,
  });

  console.log(`Wrote ${result.graphPath}`);
  console.log(`Wrote ${result.blueprintPath}`);
  if (result.copiedTo) console.log(`Copied blueprint.json into ${result.copiedTo}`);
  else console.log('No --new or --id given -- not copied into any Scrap Mechanic blueprint folder.');
}

// Keeps generated .ts identifiers readable and unique: TYPE_id, e.g. LIGHT_9. Not meant to be
// meaningful beyond that -- blueprint.json carries no human-given per-part name to draw from.
function partKey(p: BlueprintPartInfo): string {
  return `${p.type}_${p.id}`;
}

function cmdDescribe(args: string[]): void {
  if (args.length < 1) {
    console.error('Usage: sm-sim describe <nameOrId> [--sm-root <path>] [--out <file.ts>]');
    process.exit(1);
  }

  const bp = loadBlueprint(args[0], argValue(args, '--sm-root'));
  const parts = describeBlueprintParts(bp);

  console.log(`${parts.length} wired part(s) in "${args[0]}":`);
  parts.forEach((p) => console.log(`  id=${p.id}\ttype=${p.type}\tpos=(${p.pos.x},${p.pos.y},${p.pos.z})\tcolor=${p.color}`));

  const outPath = argValue(args, '--out');
  if (outPath) {
    // TypeScript can't type-check an arbitrary runtime JSON file ahead of time -- this is the
    // workaround: a small generated file with named constants gives real autocomplete on THIS
    // specific blueprint's controller ids, to pass as --wire's <existingControllerId>. Re-run
    // this command (overwriting the same file) whenever the source blueprint changes.
    const lines = [
      `// Auto-generated by \`sm-sim describe ${args[0]}\`. Re-run to refresh after the source blueprint changes.`,
      `export const ControllerIds = {`,
      ...parts.map((p) => `  ${partKey(p)}: ${p.id},`),
      `} as const;`,
      `export type ControllerName = keyof typeof ControllerIds;`,
      '',
    ];
    fs.writeFileSync(path.resolve(outPath), lines.join('\n'));
    console.log(`\nWrote ${path.resolve(outPath)}`);
  }
}

function main(): void {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const rest = args.slice(1);

  if (cmd === 'run') return cmdRun(rest);
  if (cmd === 'export') return cmdExport(rest);
  if (cmd === 'describe') return cmdDescribe(rest);

  console.error(
    'Usage:\n' +
      '  sm-sim run <file.json> [--script path.simscript] [--trace]\n' +
      '  sm-sim export <path/to/compiled-circuit.js> [--bits N] [--width N | --thin] [--new "Name" | --id <existingId> | --merge-into <existingId> --new "Name" [--offset x,y,z] [--wire <existingControllerId>:<nodeId>]...] [--sm-root <path>] [--prefix <str>]\n' +
      '  sm-sim describe <nameOrId> [--sm-root <path>] [--out <file.ts>]'
  );
  process.exit(1);
}

main();
