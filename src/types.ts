// Shared types for the abstract circuit graph -- the same {nodes, edges} shape used by
// build-blueprint.js and public/index.html, now with real type-checking.

export type GateType = 'AND' | 'OR' | 'XOR' | 'NAND' | 'NOR' | 'XNOR' | 'NOT';
export type PartType = GateType | 'button' | 'switch' | 'sensor' | 'timer' | 'light' | 'block';
export type IoKind = 'input' | 'output' | 'internal';

export interface NodeSpec {
  id: string;
  type: PartType;
  io: IoKind;
  label?: string;
  pos?: { x: number; y: number; z: number };
  mode?: number;
  seconds?: number;
  /** Hex RRGGBB (no '#'), e.g. "2D5FA6" -- the part's paint color. Defaults to DF7F01 if unset. */
  color?: string;
  [extra: string]: unknown;
}

export interface EdgeSpec {
  from: string;
  to: string;
}

export interface Graph {
  nodes: NodeSpec[];
  edges: EdgeSpec[];
}

export const GATE_TYPES: readonly GateType[] = ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'XNOR', 'NOT'];
export function isGateType(t: string): t is GateType {
  return (GATE_TYPES as readonly string[]).includes(t);
}
export function isManualInputType(t: PartType): boolean {
  return t === 'switch' || t === 'button' || t === 'sensor';
}
