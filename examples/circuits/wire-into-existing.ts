// Demonstrates wiring a generated part to a SPECIFIC existing controller in another blueprint,
// instead of just appending the generated section nearby. The light here has NO source wired
// within this graph -- its source is an existing part (e.g. a button someone placed in-game),
// supplied externally via `sm-sim export`'s --merge-into + --wire.
//
// Workflow (see the root README's "Merging into an existing blueprint" section):
//   1. sm-sim describe <existing blueprint name or id> --out ids.ts
//      -> prints every wired part's real controller id, and writes a small typed file so you
//         get real autocomplete on them (TypeScript can't type-check an arbitrary runtime JSON
//         file ahead of time -- this generated file is the workaround).
//   2. npm run build (compiles this file)
//   3. sm-sim export dist/wire-into-existing.js --merge-into <existing> --new "<combined name>"
//      --wire <existingControllerId>:lamp
//      -> merges this light into the existing blueprint, with the existing part's output wired
//         straight into it, and writes the result as a NEW blueprint -- the source is never
//         touched.

import { Circuit, Graph } from 'scrap-logic';

export function build(): Graph {
  const c = new Circuit();
  c.output('light', 'lamp'); // source comes from --wire, not from anything generated here
  return c.graph();
}
