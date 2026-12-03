# scrap-logic examples

Usage examples for [scrap-logic](../README.md), built against it as an ordinary dependency
(`"scrap-logic": "file:.."` in [package.json](package.json) -- change that to a git URL once you
copy this folder outside the main repo).

## Layout

- `circuits/*.ts` -- the circuit programs, e.g. `car-position.ts`. Each is a plain TS function,
  `build(opts) => Graph`, built against `scrap-logic`'s `Circuit`:
  - `car-position.ts` -- a binary position counter at configurable bit width, with a target
    switch bank, direction/stop lights, and a backplane.
  - `test-button-light.ts`, `test-gates.ts`, `test-flipflop.ts`, `test-toggle-counter-bit.ts`,
    `test-2bit-counter.ts` -- the step-by-step validation ladder used to confirm the core latch
    design in-game, simplest first, before trusting it inside `car-position.ts`.
- `test-scripts/*.simscript` + `test-scripts/gen-counter-test.js` -- stimulus scripts/tests
  driving the circuits above through `scrap-logic`'s `Sim` (see the root README for the tiny
  `set`/`tick`/`pulse`/`expect`/`print`/`reset` script language).
- `browser-editor/` -- a legacy/dev tool: a local HTTP server + browser page for visually
  editing a circuit graph and saving it straight into a real Scrap Mechanic blueprint folder,
  predating the TypeScript circuit-as-code approach the rest of this repo uses.

`circuits/` and `test-scripts/` are checked in; `dist/` (compiled JS) and `build/` (exported
graph/blueprint artifacts) are both generated and gitignored.

## Setup

```powershell
npm install
npm run build
```

Set `SM_BLUEPRINTS_DIR` (in a `.env` file at the repo root, or your shell) to your Scrap
Mechanic Blueprints folder -- see the root [README.md](../README.md).

## Usage

```powershell
npx sm-sim run build/car-position/graph.json --script test-scripts/car-position.simscript
npx sm-sim run "<path to a real blueprint.json>"

# compile and write to build/<name>/ only
npx sm-sim export dist/car-position.js --bits 4

# compile and copy straight into a real Scrap Mechanic blueprint folder
npx sm-sim export dist/car-position.js --bits 4 --new "Car Position Counter"
npx sm-sim export dist/car-position.js --bits 4 --id <existing-blueprint-folder-id>
```

`<path/to/compiled-circuit.js>` is any file path, resolved relative to your current directory.

`--width N` / `--thin` sets the internal-gate grid's layout (default square-ish; `--thin`
collapses it to a single flat row); `--sm-root <path>` overrides the Blueprints folder.

## Running the browser editor

```powershell
cd browser-editor
npm install   # resolves scrap-logic via this repo's own node_modules
# add a .env file next to server.js with SM_BLUEPRINTS_DIR, same as above
node server.js
```

Serves at `http://localhost:5177`.

## Adding a new example

Add `circuits/<name>.ts` exporting `build(opts): Graph`, built from `scrap-logic`'s `Circuit`
(see `car-position.ts` for a full example, including the proven latch-based bit cell and the
carry/comparator logic around it). Run `npm run build`, then export it as above.
