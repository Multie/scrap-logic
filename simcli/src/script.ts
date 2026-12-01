// A tiny line-oriented stimulus language for driving the simulator from a file, so a test case
// is a readable script instead of a JSON blob. One instruction per line; blank lines and lines
// starting with # are ignored.
//
//   set <id> <0|1>        set a manual input (switch/button/sensor) and leave it held
//   tick [n]              advance n ticks (default 1)
//   pulse <id> <settle>   set <id>=1 for one tick, then 0, then run <settle> more ticks
//   expect <id> <0|1>     assert a node's current state; throws (nonzero exit) if it doesn't match
//   print <id> [id...]    print one or more nodes' current state plus the tick counter
//   reset                 reset the whole simulator back to tick 0, all state false

export type Instruction =
  | { op: 'set'; id: string; value: boolean; line: number }
  | { op: 'tick'; n: number; line: number }
  | { op: 'pulse'; id: string; settle: number; line: number }
  | { op: 'expect'; id: string; value: boolean; line: number }
  | { op: 'print'; ids: string[]; line: number }
  | { op: 'reset'; line: number };

function parseBool(tok: string, line: number): boolean {
  if (tok === '1' || tok === 'true' || tok === 'on') return true;
  if (tok === '0' || tok === 'false' || tok === 'off') return false;
  throw new Error(`Line ${line}: expected 0/1/true/false, got "${tok}"`);
}

export function parseScript(text: string): Instruction[] {
  const out: Instruction[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parts = trimmed.split(/\s+/);
    const op = parts[0];
    switch (op) {
      case 'set':
        if (parts.length !== 3) throw new Error(`Line ${line}: "set <id> <0|1>"`);
        out.push({ op: 'set', id: parts[1], value: parseBool(parts[2], line), line });
        break;
      case 'tick':
        out.push({ op: 'tick', n: parts[1] ? parseInt(parts[1], 10) : 1, line });
        break;
      case 'pulse':
        if (parts.length !== 3) throw new Error(`Line ${line}: "pulse <id> <settleTicks>"`);
        out.push({ op: 'pulse', id: parts[1], settle: parseInt(parts[2], 10), line });
        break;
      case 'expect':
        if (parts.length !== 3) throw new Error(`Line ${line}: "expect <id> <0|1>"`);
        out.push({ op: 'expect', id: parts[1], value: parseBool(parts[2], line), line });
        break;
      case 'print':
        if (parts.length < 2) throw new Error(`Line ${line}: "print <id> [id...]"`);
        out.push({ op: 'print', ids: parts.slice(1), line });
        break;
      case 'reset':
        out.push({ op: 'reset', line });
        break;
      default:
        throw new Error(`Line ${line}: unknown instruction "${op}"`);
    }
  }
  return out;
}
