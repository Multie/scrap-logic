// Generic simulated test for car-position at any bit width: reset, count up to a target,
// verify stop-at-target (no overshoot), count back down to 1, then reset to 0.
// Usage: node test-scripts/gen-counter-test.js <bits> <targetDecimal>
const { Sim } = require('scrap-logic-core');

const bits = parseInt(process.argv[2], 10);
const target = parseInt(process.argv[3], 10);
const graph = require('../build/car-position/graph.json');

const sim = new Sim(graph);
function tbit(i) { return 'target_bit' + i; }
function dbg(i) { return 'dbg' + i; }
function currentValue() {
  let v = 0;
  for (let i = bits - 1; i >= 0; i--) v = v * 2 + (sim.getState(dbg(i)) ? 1 : 0);
  return v;
}
function pulse(settle) { sim.setInput('sensor', true); sim.tick(); sim.setInput('sensor', false); sim.run(settle); }

const settle = Math.max(30, bits * 6);

sim.setInput('reset', true);
sim.run(10);
sim.setInput('reset', false);
sim.run(settle);

for (let i = 0; i < bits; i++) sim.setInput(tbit(i), ((target >> i) & 1) === 1);
sim.run(settle);

let failures = 0;
function expect(label, actual, expected) {
  const ok = actual === expected;
  if (!ok) failures++;
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + label + ': expected ' + expected + ', got ' + actual);
}

expect('value after reset', currentValue(), 0);

for (let i = 0; i < target; i++) {
  pulse(settle);
  expect('value after pulse ' + (i + 1), currentValue(), i + 1);
}
expect('drive_stop at target', sim.getState('drive_stop'), true);
expect('drive_forward at target', sim.getState('drive_forward'), false);

// one more pulse must not overshoot
pulse(settle);
expect('value after overshoot-check pulse', currentValue(), target);

// count back down to 1
for (let i = 0; i < 1; i++) for (let j = 0; j < bits; j++) {} // no-op, placeholder for symmetry
for (let i = 0; i < 1; i++) {}
const downTo = 1;
for (let i = 0; i < bits; i++) sim.setInput(tbit(i), ((downTo >> i) & 1) === 1);
sim.run(settle);
expect('drive_backward engaged', sim.getState('drive_backward'), true);
let steps = 0;
while (currentValue() !== downTo && steps < target + 2) { pulse(settle); steps++; }
expect('value after counting down to ' + downTo, currentValue(), downTo);
expect('drive_stop after counting down', sim.getState('drive_stop'), true);

// reset
sim.setInput('reset', true);
sim.run(10);
sim.setInput('reset', false);
sim.run(settle);
expect('value after final reset', currentValue(), 0);

console.log(failures === 0 ? '\nAll expectations passed.' : '\n' + failures + ' expectation(s) failed.');
process.exit(failures === 0 ? 0 : 1);
