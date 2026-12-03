// The circuit-building library. A "circuit program" is just a TypeScript function that takes a
// fresh Circuit and calls its methods -- ordinary TS gives you variables, arrays, loops, and
// functions-as-reusable-modules for free, so there's no separate language or parser here. The
// output is the same {nodes, edges} Graph that sim.ts and build-blueprint.js already consume.

import { Graph, NodeSpec, EdgeSpec, PartType, GateType } from './types';

export type Signal = string; // a node id -- just a handle you pass around and wire up

export class Circuit {
  private nodes: NodeSpec[] = [];
  private edges: EdgeSpec[] = [];
  private seen = new Set<string>();
  private counter = 0;
  private currentColor: string | undefined;

  private freshId(prefix: string): string {
    this.counter++;
    return `${prefix}${this.counter}`;
  }

  private addNode(id: string, type: PartType, io: 'input' | 'output' | 'internal', label?: string, extra?: Record<string, unknown>): Signal {
    if (this.seen.has(id)) throw new Error(`Duplicate node id: ${id}`);
    this.seen.add(id);
    const color = (extra && (extra.color as string | undefined)) ?? this.currentColor;
    this.nodes.push({ id, type, io, label: label ?? id, ...(extra || {}), ...(color !== undefined ? { color } : {}) });
    return id;
  }

  /** Colors every part created inside `fn` (unless it passes its own explicit `color`) with
   *  this one hex `RRGGBB` string (no `#`) -- e.g. `c.withColor('2D5FA6', () => { ...build the
   *  counter bits... })` to make a whole section visually distinct in-game. Nests: a withColor
   *  inside another temporarily overrides it, then restores the outer one. */
  withColor<T>(color: string, fn: () => T): T {
    const prev = this.currentColor;
    this.currentColor = color;
    try {
      return fn();
    } finally {
      this.currentColor = prev;
    }
  }

  /** Add one more wire from an existing signal into an existing node. Lets a gate's input list
   *  grow after creation -- e.g. an AND gate created early that only gets its second input once
   *  some later part of the circuit (like a comparator) has been built. */
  connect(from: Signal, to: Signal): void {
    this.edges.push({ from, to });
  }

  // ---- inputs ----
  input(type: 'switch' | 'button' | 'sensor' | 'timer', name: string, extra?: Record<string, unknown>, color?: string): Signal {
    return this.addNode(name, type, 'input', name, color !== undefined ? { ...extra, color } : extra);
  }
  inputArray(type: 'switch' | 'button' | 'sensor' | 'timer', namePrefix: string, count: number, color?: string): Signal[] {
    return Array.from({ length: count }, (_, i) => this.input(type, `${namePrefix}${i}`, undefined, color));
  }

  // ---- outputs ----
  /** `source` is optional -- omit it to leave the output unwired within this graph, e.g.
   *  because it'll be fed from a SEPARATE blueprint's existing part via export.ts's --wire
   *  (see merge.ts), not from anything generated here. */
  output(type: 'light' | 'block', name: string, source?: Signal, color?: string): Signal {
    const id = this.addNode(name, type, 'output', name, color !== undefined ? { color } : undefined);
    if (source !== undefined) this.connect(source, id);
    return id;
  }
  outputArray(type: 'light' | 'block', namePrefix: string, sources: Signal[], color?: string): Signal[] {
    return sources.map((s, i) => this.output(type, `${namePrefix}${i}`, s, color));
  }

  // ---- gates ----
  /** Low-level: create a gate node with whatever inputs you have right now (can be none --
   *  use connect() later to add more, e.g. for a direction-gated enable computed downstream).
   *  `color` (hex `RRGGBB`, no `#`) overrides withColor()'s current color for just this gate. */
  gate(kind: GateType, inputs: Signal[] = [], label?: string, color?: string): Signal {
    const id = this.freshId(kind.toLowerCase() + '_');
    this.addNode(id, kind, 'internal', label ?? `${kind}(${inputs.join(',')})`, color !== undefined ? { color } : undefined);
    inputs.forEach((s) => this.connect(s, id));
    return id;
  }
  and(...inputs: Signal[]): Signal { return this.gate('AND', inputs); }
  or(...inputs: Signal[]): Signal { return this.gate('OR', inputs); }
  xor(...inputs: Signal[]): Signal { return this.gate('XOR', inputs); }
  nand(...inputs: Signal[]): Signal { return this.gate('NAND', inputs); }
  nor(...inputs: Signal[]): Signal { return this.gate('NOR', inputs); }
  xnor(...inputs: Signal[]): Signal { return this.gate('XNOR', inputs); }
  /** A single-input NAND already behaves as NOT -- confirmed in RESEARCH.md, no separate NOT mode exists. */
  not(input: Signal): Signal { return this.gate('NAND', [input], `NOT(${input})`); }
  /** A single-input OR is just its input delayed by the gate's own 1-tick delay -- a free buffer. */
  buf(input: Signal): Signal { return this.gate('OR', [input], `BUF(${input})`); }

  /** Clean 1-tick pulse on a RISING edge of `sig`, regardless of how long sig is actually held --
   *  critical for anything driving a toggle flip-flop (see stretch() below): a raw HELD signal
   *  (a real button press, or a sensor overlapping for several ticks) re-triggers the toggle
   *  every loop period for as long as it's held, which looks exactly like flicker. Confirmed by
   *  testing in-game: the isolated flip-flop test circuit flickered until its toggle input went
   *  through this first (see RESEARCH.md). */
  edge(sig: Signal): Signal {
    const notSig = this.not(sig);
    return this.and(sig, notSig);
  }

  /** Stretches an isolated 1-tick pulse into exactly `ticks` consecutive ticks -- needed to
   *  drive a flip-flop whose feedback loop is `ticks` gates long (see RESEARCH.md: "loop length
   *  changes how you must drive it" -- a loop of N gates has an N-tick round-trip, so anything
   *  narrower than N ticks only reaches one of the loop's N interleaved phases). */
  stretch(sig: Signal, ticks = 3): Signal {
    const taps: Signal[] = [sig];
    let cur = sig;
    for (let i = 1; i < ticks; i++) {
      cur = this.buf(cur);
      taps.push(cur);
    }
    return this.or(...taps);
  }

  /** The cross-coupled AND+OR+NOR+NOR latch itself, with set/reset wired directly into the two
   *  NOR gates and the output read from the OR gate -- exactly as described from the user's
   *  own working in-game reference blueprint, no edge-detection or pulse-shaping needed. Holding
   *  `set` or `reset` for any duration is safe (forcing is idempotent -- see RESEARCH.md), but
   *  each needs holding for >=3 ticks to actually commit a change. */
  srLatch(set: Signal, reset: Signal): Signal {
    const C = this.gate('NOR', [], 'latch C');
    const D = this.gate('NOR', [], 'latch D');
    const A = this.and(C, D);
    const B = this.or(A, C);
    this.connect(D, C); // C = NOR(D, reset)
    this.connect(B, D); // D = NOR(B, set)
    this.connect(reset, C);
    this.connect(set, D);
    return B;
  }

  /** A toggle flip-flop built on a cross-coupled AND+OR+NOR+NOR latch -- the bit lives IN the
   *  latch itself (two complementary stored states), unlike stretch()'s delay-loop flip-flop
   *  where the value circulates through gates each tick. Confirmed against a known-working
   *  in-game reference blueprint (see RESEARCH.md): A=AND(C,D), B=OR(A,C), C=NOR(D,reset,R),
   *  D=NOR(B,S), output = B. Toggling needs its own SET/RESET pulse held >=3 ticks to reliably
   *  commit (confirmed by sweeping hold duration in the simulator -- 1-2 ticks isn't enough),
   *  so `toggle` is edge-detected and stretched internally; it can be held for any duration.
   *  `reset`, if given, should be HELD (not pulsed) to force the bit to 0, same as the
   *  delay-loop version. */
  toggleLatch(toggle: Signal, reset?: Signal): Signal {
    return this.toggleLatchFromPulse(this.edge(toggle), reset);
  }

  /** Same as toggleLatch(), but for a trigger that's already a clean, isolated pulse (e.g. a
   *  carry condition ANDed with another bit's own edge pulse) instead of a raw signal that
   *  still needs edge-detecting itself. Use this when chaining bits with a carry: edge-detect
   *  the incoming pulse ONCE, AND it with the carry condition for each higher bit, and feed
   *  each of those into this -- edge-detecting an already-narrow pulse again would just be
   *  redundant, not wrong, but this skips it. */
  toggleLatchFromPulse(triggerPulse: Signal, reset?: Signal): Signal {
    const C = this.gate('NOR', [], 'latch C');
    const D = this.gate('NOR', [], 'latch D');
    const A = this.and(C, D);
    const B = this.or(A, C);
    this.connect(D, C); // C = NOR(D, ...)
    this.connect(B, D); // D = NOR(B, ...)
    if (reset) this.connect(reset, C);

    const wide = this.stretch(triggerPulse, 3);
    const notB = this.not(B);
    const set = this.and(wide, notB); // only sets (forces D low -> B rises) when currently low
    const clear = this.and(wide, B); // only clears (forces C low -> B falls) when currently high
    this.connect(set, D);
    this.connect(clear, C);

    return B;
  }

  /** Adds a single flat structural slab sized to fit underneath everything else in the circuit
   *  -- a mounting surface, so the gates aren't a pile of unconnected floating parts. Just a
   *  marker here: actual positions aren't known until build-blueprint.js's layout() runs, so
   *  that's where the real bounding box gets computed and the real block gets sized. Call this
   *  once, anywhere, after adding the rest of the circuit. `material` only picks a color for
   *  now -- only one structural-block shapeId is confirmed/guessed at all (see RESEARCH.md); a
   *  real "concrete" shapeId would need to come from an in-game export. */
  backplane(material: 'wood' | 'concrete' = 'wood'): void {
    const id = this.freshId('backplane_');
    this.nodes.push({ id, type: 'block', io: 'internal', label: `Backplane (${material})`, backplane: true, material });
    this.seen.add(id);
  }

  graph(): Graph {
    for (const e of this.edges) {
      if (!this.seen.has(e.from)) throw new Error(`Edge references unknown signal "${e.from}"`);
      if (!this.seen.has(e.to)) throw new Error(`Edge references unknown signal "${e.to}"`);
    }
    return { nodes: this.nodes, edges: this.edges };
  }
}
