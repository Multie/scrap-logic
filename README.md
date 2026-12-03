# scrap-logic

Sample circuits and usage examples for
[scrap-logic-core](https://github.com/Multie/scrap-logic-core) -- a TypeScript library +
simulator + CLI for building and compiling Scrap Mechanic logic circuits. This repo has no
reusable library code of its own; everything here is written against that package.

Not an official Axolot Games / Scrap Mechanic product.

## What's here

- **`simcli/`** -- the main samples: `src/circuits/*.ts` (a binary position counter at
  configurable bit width, plus a step-by-step validation ladder of isolated test circuits --
  flip-flop, 2-bit counter, gate truth tables -- used to confirm the core latch design in-game
  one piece at a time) and `test-scripts/*.simscript` (stimulus scripts for `sm-sim run`). See
  [simcli/README.md](simcli/README.md).
- **`server.js` + `public/`** -- a legacy/dev tool: a local HTTP server + browser page for
  visually editing a circuit graph and saving it straight into a real Scrap Mechanic blueprint
  folder, predating the TypeScript circuit-as-code approach `simcli/` now uses. Kept for
  interactive exploration; `simcli/`'s compiled-circuit workflow is the recommended path.
- **`RESEARCH.md`** -- sourced + in-game-confirmed findings on how Scrap Mechanic's logic parts
  actually behave (gate timing, feedback-loop constraints, latch spawn states, part shapeIds).
  Shared with (and kept in sync with) scrap-logic-core's copy.

## Setup

```powershell
cd simcli
npm install
npm run build
```

Set `SM_BLUEPRINTS_DIR` in a `.env` file at this repo's root (gitignored) or your shell, e.g.:

```
SM_BLUEPRINTS_DIR=C:\Users\<you>\AppData\Roaming\Axolot Games\Scrap Mechanic\User\User_<your Steam64 id>\Blueprints
```

Then see [simcli/README.md](simcli/README.md) for running the samples.

To run the legacy browser editor instead: `npm install` at this repo's root, then `npm start`
(serves at `http://localhost:5177`).

## License

GPL-3.0 -- see [LICENSE](LICENSE).
