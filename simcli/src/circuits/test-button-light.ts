// Step 1 of the validation ladder: the simplest possible circuit, to sanity-check the whole
// compile -> export -> copy -> game pipeline before trusting anything built on top of it.
// A button wired straight to a light: press and hold -> light on, release -> light off.

import { Circuit, Graph } from 'scrap-logic-core';

export function build(): Graph {
  const c = new Circuit();
  const btn = c.input('button', 'btn');
  c.output('light', 'lamp', btn);
  return c.graph();
}
