// Tick-based logic simulator -- typed port of public/sim.js. See that file's header for the
// timing model (every gate has a fixed 1-tick delay, synchronous commit per tick) and the
// GUESSES it flags (light = OR of sources, timer's countdown behavior). Keep the two in sync;
// this is the one meant to run standalone against real build output, that one runs live in the
// browser editor against the abstract graph only.

import { Graph, NodeSpec, isManualInputType } from './types';

export class Sim {
  private byId = new Map<string, NodeSpec>();
  private incoming = new Map<string, string[]>();
  private state = new Map<string, boolean>();
  private timerCounters = new Map<string, number>();
  private tickCount = 0;

  constructor(private graph: Graph) {
    for (const n of graph.nodes) {
      this.byId.set(n.id, n);
      this.incoming.set(n.id, []);
    }
    for (const e of graph.edges) {
      const list = this.incoming.get(e.to);
      if (list) list.push(e.from);
    }
    this.resetState();
  }

  resetState(): void {
    this.state = new Map(this.graph.nodes.map((n) => [n.id, false]));
    this.timerCounters = new Map();
    this.tickCount = 0;
  }

  setInput(id: string, value: boolean): void {
    const n = this.byId.get(id);
    if (!n) throw new Error(`Unknown node: ${id}`);
    if (!isManualInputType(n.type)) {
      throw new Error(`Node "${id}" is not a manual input (type=${n.type})`);
    }
    this.state.set(id, !!value);
  }

  getState(id: string): boolean {
    return !!this.state.get(id);
  }

  getTick(): number {
    return this.tickCount;
  }

  manualInputs(): NodeSpec[] {
    return this.graph.nodes.filter((n) => isManualInputType(n.type));
  }

  private computeNext(n: NodeSpec): boolean {
    if (isManualInputType(n.type)) return !!this.state.get(n.id);
    if (n.type === 'block') return false;

    const ins = (this.incoming.get(n.id) || []).map((srcId) => !!this.state.get(srcId));

    if (n.type === 'NOT') {
      return ins.length ? !ins[0] : true;
    }
    if (n.type === 'light') {
      return ins.some(Boolean); // GUESS, see public/sim.js header
    }
    if (n.type === 'timer') {
      const active = ins.some(Boolean);
      const threshold = Math.max(1, Math.round(((n.seconds as number) || 1) * 40));
      if (active) {
        const next = (this.timerCounters.get(n.id) || 0) + 1;
        this.timerCounters.set(n.id, next);
        return next >= threshold;
      }
      this.timerCounters.set(n.id, 0);
      return false; // GUESS, see public/sim.js header
    }

    const activeCount = ins.filter(Boolean).length;
    switch (n.type) {
      case 'AND':
        return ins.length > 0 && activeCount === ins.length;
      case 'OR':
        return activeCount > 0;
      case 'XOR':
        return activeCount % 2 === 1;
      case 'NAND':
        return !(ins.length > 0 && activeCount === ins.length);
      case 'NOR':
        return !(activeCount > 0);
      case 'XNOR':
        return activeCount % 2 === 0;
      default:
        return false;
    }
  }

  tick(): void {
    const next = new Map<string, boolean>();
    for (const n of this.graph.nodes) next.set(n.id, this.computeNext(n));
    this.state = next;
    this.tickCount++;
  }

  run(n: number): void {
    for (let i = 0; i < n; i++) this.tick();
  }
}
