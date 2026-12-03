# scrap-logic-samples

Sample circuits showing how to use [scrap-logic-core](https://github.com/Multie/scrap-logic-core),
which supplies everything below -- the `Circuit` builder, `Sim`, and the `sm-sim` CLI. This
folder has no library code of its own, only `src/circuits/*.ts` (the actual circuit programs)
and `test-scripts/*.simscript` (stimulus scripts for `sm-sim run`).

## Layout

- `src/circuits/*.ts` -- the circuit programs, e.g. `car-position.ts`. Each is a plain TS
  function, `build(opts) => Graph`, built against `scrap-logic-core`'s `Circuit`:
  - `car-position.ts` -- a binary position counter at configurable bit width, with a target
    switch bank, direction/stop lights, and a backplane.
  - `test-button-light.ts`, `test-gates.ts`, `test-flipflop.ts`, `test-toggle-counter-bit.ts`,
    `test-2bit-counter.ts` -- the step-by-step validation ladder used to confirm the core latch
    design in-game, simplest first, before trusting it inside `car-position.ts`.
- `test-scripts/*.simscript` + `test-scripts/gen-counter-test.js` -- stimulus scripts/tests
  driving the circuits above through `scrap-logic-core`'s `Sim` (see its own README for the
  tiny `set`/`tick`/`pulse`/`expect`/`print`/`reset` script language).

`src/` and `test-scripts/` are checked in; `dist/` (compiled JS) and `build/` (exported
graph/blueprint artifacts) are both generated and gitignored.

## Setup

```powershell
npm install
npm run build
```

This installs `scrap-logic-core` as a dependency (currently `file:../../scrap-logic-core` for
local development -- once that package has its own pushed repo, change `package.json` to point
`"scrap-logic-core"` at its git URL instead, e.g. `"git+https://github.com/<you>/scrap-logic-core.git"`).

Set `SM_BLUEPRINTS_DIR` (in a `.env` file at this repo's root, or your shell) to your Scrap
Mechanic Blueprints folder before exporting anything that should land in a real blueprint
folder -- see the root [README.md](../README.md).

## Usage

Everything here runs through the `sm-sim` CLI that `scrap-logic-core` installs
(`node_modules/.bin/sm-sim`, or `npx sm-sim` once this folder's `node_modules` exists):

```powershell
npx sm-sim run build/car-position/graph.json --script test-scripts/car-position-ts.simscript
npx sm-sim run "<path to a real blueprint.json>"

# compile and write to build/<name>/ only
npx sm-sim export dist/circuits/car-position.js --bits 4

# compile and copy straight into a real Scrap Mechanic blueprint folder
npx sm-sim export dist/circuits/car-position.js --bits 4 --new "Car Position Counter"
npx sm-sim export dist/circuits/car-position.js --bits 4 --id <existing-blueprint-folder-id>
```

`<path/to/compiled-circuit.js>` is any file path, resolved relative to your current directory --
it isn't limited to this folder's own `dist/circuits/`.

`--width N` / `--thin`, `--sm-root <path>`, coloring (`withColor()`/a trailing `color` arg), and
`backplane()` are all documented in `scrap-logic-core`'s own README -- this repo only uses them.

## Adding a new sample circuit

Add `src/circuits/<name>.ts` exporting `build(opts): Graph`, built from `scrap-logic-core`'s
`Circuit` (see `car-position.ts` for a full example, including the proven latch-based bit cell
and the carry/comparator logic around it). Run `npm run build`, then export it as above.
