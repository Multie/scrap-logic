# scrap-logic

Build, simulate, and compile Scrap Mechanic logic circuits as plain TypeScript. A circuit is
just a TS function that takes a `Circuit` and calls its methods -- ordinary TypeScript (loops,
arrays, functions) gives you reusable modules and bulk wiring for free, so there's no separate
description language to learn.

Not an official Axolot Games / Scrap Mechanic product. See [RESEARCH.md](RESEARCH.md) for
sourced + in-game-confirmed notes on how the game's logic parts actually behave.

## What's here

- **`Circuit`** (`src/circuit.ts`) -- the builder: `input()`, `and()`/`or()`/`xor()`/`nand()`/
  `nor()`/`xnor()`/`not()`, `output()`, a proven cross-coupled latch (`srLatch()`,
  `toggleLatch()`/`toggleLatchFromPulse()`), pulse shaping (`edge()`, `stretch()`), per-part or
  per-section coloring (`withColor()`), and an auto-sized mounting `backplane()`.
- **`Sim`** (`src/sim.ts`) -- a tick-based logic simulator (1-tick gate delay, matching the real
  game) for testing a circuit before it ever touches Scrap Mechanic.
- **`build()`** (`src/build-blueprint.ts`) -- compiles an abstract circuit graph into a real
  `blueprint.json` (shapeIds, controller wiring, auto layout, settled spawn states).
- **`parseBlueprint()`** (`src/blueprint.ts`) -- the inverse: reverse-maps a real built
  `blueprint.json` back into the abstract graph, so you can simulate the actual build artifact.
- **`sm-sim` CLI** (`src/cli.ts`) -- `sm-sim run <file.json>` simulates a graph or a real
  blueprint against a small stimulus script (see `src/script.ts`); `sm-sim export
  <path/to/your-compiled-circuit.js>` compiles it into a real blueprint and optionally copies it
  straight into a Scrap Mechanic blueprint folder.
- **`examples/`** -- usage examples: a binary position counter (`examples/circuits/car-position.ts`),
  the step-by-step validation ladder of isolated test circuits used to confirm the core latch
  design in-game one piece at a time, and a legacy browser-based visual editor
  (`examples/browser-editor/`). See [examples/README.md](examples/README.md).

## Usage

This isn't published to the npm registry -- install it straight from git:

```powershell
npm install git+https://github.com/Multie/scrap-logic.git
```

(or, for local development against an unpushed copy, `npm install file:../scrap-logic`).

Write your own circuit against the builder:

```ts
// my-circuit.ts
import { Circuit, Graph } from 'scrap-logic';

export function build(): Graph {
  const c = new Circuit();
  const btn = c.input('button', 'btn');
  c.output('light', 'lamp', btn);
  return c.graph();
}
```

Compile it with your own `tsc`, then:

```powershell
npx sm-sim export ./dist/my-circuit.js --new "My First Circuit"
```

Set `SM_BLUEPRINTS_DIR` (in a `.env` file in your project root, or your shell) to your Scrap
Mechanic Blueprints folder first, e.g. on Windows:

```
SM_BLUEPRINTS_DIR=C:\Users\<you>\AppData\Roaming\Axolot Games\Scrap Mechanic\User\User_<your Steam64 id>\Blueprints
```

Optionally also set `SM_BLUEPRINT_PREFIX` (same `.env` file or shell) to prepend a tag to every
NEW blueprint this generator creates, so they're easy to pick out in the game's Blueprints list,
e.g. `SM_BLUEPRINT_PREFIX=[scrap-logic]` turns `--new "Hello"` into `"[scrap-logic] Hello"` (a
separating space is added automatically). Pass `--prefix <str>` to `sm-sim export` to override
it for one call. Only applies to `--new`; `--id` updates overwrite `blueprint.json` in place and
never touch the saved name.

### Merging into an existing blueprint

```powershell
npx sm-sim export ./dist/my-circuit.js --merge-into "<existing blueprint name or id>" --new "My Circuit + Base"
```

Adds the generated circuit onto an existing (e.g. hand-built) blueprint's real parts: controller
ids are shifted so they don't collide with what the base blueprint already uses, and the
generated section is positioned just past the base's own bounding box along X by default (pass
`--offset x,y,z` for a specific position instead). The source blueprint is never touched --
`--merge-into` always writes the combined result as a NEW blueprint (`--new` is required with
it, and it can't be combined with `--id`). `--merge-into`/`--id` both accept either a blueprint's
folder id or its saved display name.

### Wiring into a specific existing part

`--merge-into` by itself just places the generated section nearby -- to actually wire a
generated part to a SPECIFIC existing one (e.g. an existing button driving a newly generated
light), you need that existing part's real controller id first:

```powershell
npx sm-sim describe "<existing blueprint name or id>" --out ids.ts
```

Prints every wired part's real controller id (type, position, color), and `--out` also writes a
small generated `.ts` file with named constants for them -- real editor autocomplete on that
SPECIFIC blueprint's ids, which is the practical workaround for TypeScript not being able to
type-check an arbitrary runtime JSON file ahead of time. Re-run it (overwriting the same file)
whenever the source blueprint changes.

Leave the generated part's source unwired (`c.output('light', 'lamp')`, no second argument --
see `examples/circuits/wire-into-existing.ts`) and supply it externally:

```powershell
npx sm-sim export ./dist/my-circuit.js --merge-into "<existing>" --new "<combined name>" --wire <existingControllerId>:lamp
```

`--wire` is repeatable. The existing controller's own `controllers` array gets the generated
part's (shifted) id appended -- same as if you'd connected them in-game with the Connect tool.

See [examples/](examples/) for runnable samples, including `--width`/`--thin` layout, coloring,
and the backplane.

## License

GPL-3.0 -- see [LICENSE](LICENSE).
