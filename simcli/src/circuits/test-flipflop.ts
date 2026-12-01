// Step 3 of the validation ladder, v3: the plainest possible version -- exactly the user's own
// working in-game reference cell (AND+OR+NOR+NOR), with two raw buttons wired directly into the
// two NOR gates and the OR gate's output straight to a light. No edge detection, no pulse
// stretching: holding either button for >=3 ticks (any real button press) is all it takes, and
// holding longer is harmless (forcing is idempotent -- see RESEARCH.md). This replaces the
// over-built toggle-from-a-single-button version, which needed 12 gates of pulse-shaping on top
// of the latch for no real benefit once a plain SET/RESET design already does the job in 4.
//
// Hold "set" (>=3 ticks) -> light turns on and stays on. Hold "reset" (>=3 ticks) -> light goes
// off and stays off. Holding either for longer, or pressing the one already active, does nothing.

import { Circuit } from '../circuit';
import { Graph } from '../types';

export function build(): Graph {
  const c = new Circuit();
  const set = c.input('button', 'set');
  const reset = c.input('button', 'reset');
  const bit = c.srLatch(set, reset);
  c.output('light', 'bit', bit);
  return c.graph();
}
