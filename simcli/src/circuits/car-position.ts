// Car position-matching circuit, written as a plain TypeScript program against the Circuit
// builder (see ../circuit.ts) instead of a bespoke description language -- loops, arrays, and
// functions are just TypeScript's own.
//
// v2: each bit is now toggleLatchFromPulse() -- the cross-coupled AND+OR+NOR+NOR latch,
// confirmed working in-game at 1 bit (Test 3/4) and chained with a carry at 2 bits (Test 5).
// The original version used a 3-gate delay loop (XOR + stretch) per bit, which was simulated
// correct but never actually tested in-game; this replaces it with the architecture that has
// been. The carry/direction logic below (incPulse/decPulse, up/down carry chain) is unchanged
// -- it already produces a clean, narrow, direction-gated toggle pulse per bit, which is
// exactly what toggleLatchFromPulse wants.

import { Circuit, Signal } from '../circuit';
import { Graph } from '../types';

export interface CarPositionOpts {
  bits?: number;
}

// Color-codes the circuit by logical section (hex RRGGBB, no '#') so each part's role is
// visible at a glance in-game, not just in this source. Matches public/index.html's own
// legend colors (--input/--gate/--output) for consistency between the two tools.
const COLOR = {
  input: '1F8A5C', // target switches, sensor, reset
  byte: '2D5FA6', // the counted position itself: per-bit storage + its debug lights
  dir: 'B4391F', // the comparator and the resulting drive direction lights
};

export function build(opts: CarPositionOpts = {}): Graph {
  const bits = opts.bits ?? 4;
  const c = new Circuit();

  const { t, sensor, reset } = c.withColor(COLOR.input, () => ({
    t: c.inputArray('switch', 'target_bit', bits),
    sensor: c.input('sensor', 'sensor'),
    reset: c.input('button', 'reset'),
  }));

  const b: Signal[] = [];
  const nb: Signal[] = [];

  const { incPulse, decPulse } = c.withColor(COLOR.byte, () => {
    const edgePulse = c.edge(sensor);

    // Direction (gtPrev/ltPrev, from the comparator below) is ANDed in later via connect() --
    // deliberately kept here as a NARROW 1-tick pulse. Carries must sample each lower bit's
    // value exactly once, before that bit has had any chance to start flipping; widening this
    // shared pulse let a lower bit begin its own multi-tick flip while a higher bit's carry
    // gate was still reading it, corrupting the carry (simulated: 1 jumped straight to 6).
    const incPulse = c.gate('AND', [edgePulse], 'Increment pulse');
    const decPulse = c.gate('AND', [edgePulse], 'Decrement pulse');

    let upPrev: Signal | null = null;
    let downPrev: Signal | null = null;

    for (let n = 0; n < bits; n++) {
      let toggle: Signal;
      if (n === 0) {
        toggle = c.or(incPulse, decPulse);
      } else {
        const up: Signal = n === 1 ? b[0] : c.and(upPrev as Signal, b[n - 1]);
        const down: Signal = n === 1 ? nb[0] : c.and(downPrev as Signal, nb[n - 1]);
        const aInc = c.and(incPulse, up);
        const aDec = c.and(decPulse, down);
        toggle = c.or(aInc, aDec);
        upPrev = up;
        downPrev = down;
      }

      const bit = c.toggleLatchFromPulse(toggle, reset);
      const notBit = c.not(bit);

      b.push(bit);
      nb.push(notBit);
      c.output('light', `dbg${n}`, bit);
      if (n === 0) {
        upPrev = b[0];
        downPrev = nb[0];
      }
    }

    // gtPrev/ltPrev get connected into these further down, inside the COLOR.dir section --
    // intentional: that connection is direction logic feeding BACK into the counting mechanism,
    // so it's colored as part of "dir", while incPulse/decPulse themselves stay "byte".
    return { incPulse, decPulse };
  });

  c.withColor(COLOR.dir, () => {
    const nt = t.map((ti) => c.not(ti));

    let eqPrev: Signal | null = null;
    let gtPrev: Signal | null = null;
    let ltPrev: Signal | null = null;

    for (let i = bits - 1; i >= 0; i--) {
      const gtb = c.and(t[i], nb[i]);
      const ltb = c.and(nt[i], b[i]);
      const eqb = c.xnor(t[i], b[i]);

      if (i === bits - 1) {
        // MSB needs no seed: AND(TRUE,x)=x and OR(FALSE,x)=x, so skip straight to the bit's own signals
        eqPrev = eqb;
        gtPrev = gtb;
        ltPrev = ltb;
      } else {
        const eqgt = c.and(eqPrev as Signal, gtb);
        const gt = c.or(gtPrev as Signal, eqgt);
        const eqlt = c.and(eqPrev as Signal, ltb);
        const lt = c.or(ltPrev as Signal, eqlt);
        const eq = c.and(eqPrev as Signal, eqb);
        eqPrev = eq;
        gtPrev = gt;
        ltPrev = lt;
      }
    }

    c.connect(gtPrev as Signal, incPulse);
    c.connect(ltPrev as Signal, decPulse);
    c.output('light', 'drive_forward', gtPrev as Signal);
    c.output('light', 'drive_backward', ltPrev as Signal);
    c.output('light', 'drive_stop', eqPrev as Signal);
  });

  c.backplane('wood');
  return c.graph();
}
