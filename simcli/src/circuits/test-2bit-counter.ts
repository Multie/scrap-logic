// Step 5 of the validation ladder: a 2-bit up-counter chaining two toggleLatch bits with a
// carry condition, built on the now-confirmed toggleLatch (Test 4) and srLatch (Test 3) cells.
// bit0 toggles on every pulse. bit1 only toggles when bit0 was already 1 at the moment of the
// pulse (the carry) -- same ripple-carry idea as the full counter, just 2 bits and no
// direction/target logic yet, to validate carry chaining on its own first.
//
// Press+release "pulse" repeatedly (any hold duration) -> dbg0/dbg1 should count
// 00 -> 01 -> 10 -> 11 -> 00 -> 01 -> ... HOLD "reset" (>=3 ticks) -> back to 00.

import { Circuit } from '../circuit';
import { Graph } from '../types';

export function build(): Graph {
  const c = new Circuit();
  const pulse = c.input('button', 'pulse');
  const reset = c.input('button', 'reset');

  const pulseEdge = c.edge(pulse);

  const bit0 = c.toggleLatchFromPulse(pulseEdge, reset);
  const carry = c.and(pulseEdge, bit0);
  const bit1 = c.toggleLatchFromPulse(carry, reset);

  c.output('light', 'dbg0', bit0);
  c.output('light', 'dbg1', bit1);
  c.backplane('wood');
  return c.graph();
}
