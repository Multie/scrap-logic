// Step 2 of the validation ladder: one instance of each of the 6 real gate modes, each driven
// by its own pair of switches into its own light. Two things this is FOR, both still flagged as
// guesses in RESEARCH.md:
//   1. Confirm the mode-name -> mode-number mapping (place each gate, check in-game what mode
//      number/name the HUD shows, and whether it matches the label below).
//   2. Confirm each gate's truth table by toggling its two switches and reading its light --
//      AND/OR/XOR/NAND/NOR/XNOR as described in RESEARCH.md's "Confirmed / well-supported"
//      section (confirmed from community sources, not yet from this project's own testing).

import { Circuit } from '../circuit';
import { Graph } from '../types';
import { GateType } from '../types';

const KINDS: GateType[] = ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'XNOR'];

export function build(): Graph {
  const c = new Circuit();
  for (const kind of KINDS) {
    const prefix = kind.toLowerCase();
    const a = c.input('switch', `${prefix}_a`);
    const b = c.input('switch', `${prefix}_b`);
    const g = c.gate(kind, [a, b], `${kind} test gate`);
    c.output('light', `${prefix}_out`, g);
  }
  return c.graph();
}
