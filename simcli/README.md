# sm-simcli

Node/TypeScript tooling for the Scrap Mechanic logic circuits in this project: a simulator, and
a "compiler" that's just plain TypeScript.

## Layout

- `src/circuit.ts` — the circuit-building library. A circuit is a TS function that takes a
  `Circuit` and calls `.input()`, `.and()`/`.or()`/.../`.not()`, `.output()`, etc. Ordinary
  TypeScript (loops, arrays, functions) gives you reusable modules and bulk wiring for free —
  there's no separate language or parser.
- `src/circuits/*.ts` — the actual circuit programs, e.g. `car-position.ts`. Each exports
  `build(opts) => Graph`.
- `src/sim.ts` — tick-based logic simulator (1-tick gate delay, matching RESEARCH.md).
- `src/blueprint.ts` — reverse-maps a REAL built `blueprint.json` back into the abstract graph,
  so you can simulate the actual build artifact, not just the pre-build spec.
- `src/export.ts` + `src/cli.ts` — the pipeline: compiled circuit program → graph → real
  `blueprint.json`, written under `build/<name>/`, optionally copied into an actual Scrap
  Mechanic blueprint folder.
- `test-scripts/*.simscript` — stimulus scripts for `sm-sim run` (see `src/script.ts` for the
  tiny `set`/`tick`/`pulse`/`expect`/`print`/`reset` language).

`src/` is checked in; `dist/` (compiled JS) and `build/` (exported graph/blueprint artifacts) are
both generated and gitignored.

## Setup

```powershell
npm install
npm run build
```

`npm run build` is the entire "bundler" step here — just `tsc`. There's no need for anything
heavier (Gradle, webpack, etc.): this is a handful of CommonJS modules run directly by Node.

## Usage

Inspect or simulate a graph or a real blueprint:

```powershell
node dist/cli.js run build/car-position/graph.json --script test-scripts/car-position-ts.simscript
node dist/cli.js run "<path to a real blueprint.json>"
```

Compile a circuit program and write it to `build/<name>/` only:

```powershell
node dist/cli.js export car-position --bits 4
```

Compile and copy straight into a real Scrap Mechanic blueprint folder:

```powershell
# brand-new blueprint
node dist/cli.js export car-position --bits 4 --new "Car Position Counter"

# overwrite an existing one in place (game picks it up on re-select, no reload needed)
node dist/cli.js export car-position --bits 4 --id <existing-blueprint-folder-id>
```

`--width N` sets the internal-gate grid's column count directly (default is a square-ish
layout); `--thin` is shorthand for collapsing it to a single row -- a long, flat strip instead
of a boxy block, for fitting into a narrow vehicle.

`--sm-root <path>` overrides the Blueprints folder (otherwise `SM_BLUEPRINTS_DIR` env var, then
the hardcoded default in `src/sm-paths.ts`).

## Coloring

Every `gate()`/`input()`/`output()` call takes an optional trailing `color` (hex `RRGGBB`, no
`#`) to paint that one part. For coloring a whole section at once, wrap it in
`c.withColor('2D5FA6', () => { ...build that section... })` -- every part created inside gets
that color unless it passes its own explicit `color`. Nests cleanly (an inner `withColor`
temporarily overrides an outer one). `car-position.ts` uses this to color-code the target
switches/sensor/reset, the counted position's own bits + debug lights, and the comparator +
drive-direction lights as three distinct colors, matching `public/index.html`'s own legend
colors for consistency between the two tools. Unset, everything defaults to `DF7F01`.

## Backplane

Call `c.backplane('wood' | 'concrete')` once, anywhere, after building the rest of the circuit.
It adds a single flat structural slab auto-sized (with 1-unit padding) to cover every other
part, one unit below the plane everything is placed on -- a mounting surface instead of a pile
of unconnected floating parts. Sizing happens in `build-blueprint.js` (not `circuit.ts`), since
real positions aren't known until its `layout()` runs. `material` currently only picks a color
(`wood` -> `9B683A`, `concrete` -> `A6A6A6`) -- only one structural-block shapeId is
confirmed/guessed at all (see RESEARCH.md); a real "concrete" part would need its own shapeId
from an in-game export.

## Adding a new circuit

Add `src/circuits/<name>.ts` exporting `build(opts): Graph`, built from `../circuit.ts`'s
`Circuit` API (see `car-position.ts` for a full example, including a reusable per-bit flip-flop
and a pulse-stretcher helper). Run `npm run build`, then `export <name>` as above.
