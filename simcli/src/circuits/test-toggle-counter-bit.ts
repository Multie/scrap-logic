// Step 4 of the validation ladder: Circuit.toggleLatch() -- the edge-detect + stretch +
// conditional-SET/RESET wrapper around the now-confirmed-working srLatch() core -- tested on
// its own before it gets buried inside a carry chain. This is the actual building block the
// counter needs: the real sensor only pulses briefly as the car passes a height step (not a
// long held press like Test 3's buttons), so the bit cell must turn that into a clean, reliable
// toggle regardless of how long the pulse happens to last. Confirmed in the simulator for hold
// durations from 1 to 60+ ticks (see RESEARCH.md); this is the first time it's tested in-game.
//
// Press+release "pulse" (any duration) -> light flips and STAYS flipped. Press again -> flips
// back. HOLD "reset" (>=3 ticks) -> light goes off.

import { Circuit } from '../circuit';
import { Graph } from '../types';

export function build(): Graph {
  const c = new Circuit();
  const pulse = c.input('button', 'pulse');
  const reset = c.input('button', 'reset');
  const bit = c.toggleLatch(pulse, reset);
  c.output('light', 'bit', bit);
  return c.graph();
}
