// Tick-based logic simulator for the abstract circuit graph ({nodes, edges}).
//
// Matches the timing rules confirmed in RESEARCH.md: every gate has a fixed 1-tick output
// delay, so a loop through gates (bN -> bufN -> fbN -> bN) is stable instead of oscillating
// instantly. This is modeled as a synchronous update: each tick(), every node's NEXT state is
// computed purely from the CURRENT state of its sources, then all states are committed at once.
//
// Manual inputs (switch/button/sensor) are externally controlled via setInput() and hold their
// value across ticks -- they have no gate delay themselves, matching how a real switch/sensor
// simply reports its current state. There is no real circuit terrain/sensor-passing simulated
// here; toggling a "sensor" node by hand is how you simulate the car passing a height-step.
//
// GUESSES (not confirmed in-game, flagged so they're easy to find and correct):
//   - light's activation rule (treated as OR of its wired sources -- matches how every circuit
//     built so far only ever wires one source into a given light, so OR vs AND is moot there).
//   - timer's countdown behavior (counts ticks while its input is active, fires once the
//     configured `seconds*40` tick threshold is reached, resets the moment the input drops).
//     No circuit built so far depends on a Timer's exact behavior (the project uses a
//     single-input OR as its 1-tick delay buffer instead), so this is unverified and unused by
//     anything load-bearing.

function createSim(graph){
  var nodes = (graph && graph.nodes) || [];
  var edges = (graph && graph.edges) || [];
  var byId = {};
  nodes.forEach(function(n){ byId[n.id] = n; });

  var incoming = {};
  nodes.forEach(function(n){ incoming[n.id] = []; });
  edges.forEach(function(e){ if(incoming[e.to]) incoming[e.to].push(e.from); });

  var state = {};
  var timerCounters = {};
  var tickCount = 0;

  function resetState(){
    state = {};
    nodes.forEach(function(n){ state[n.id] = false; });
    timerCounters = {};
    tickCount = 0;
  }
  resetState();

  function isManualInput(n){ return n.type === 'switch' || n.type === 'button' || n.type === 'sensor'; }

  function setInput(id, value){
    var n = byId[id];
    if(!n) throw new Error('Unknown node: ' + id);
    if(!isManualInput(n)) throw new Error('Node "' + id + '" is not a manual input (type=' + n.type + ')');
    state[id] = !!value;
  }

  function computeNext(n){
    if(isManualInput(n)) return state[n.id];
    if(n.type === 'block') return false;

    var ins = incoming[n.id].map(function(srcId){ return !!state[srcId]; });

    if(n.type === 'NOT'){
      // synthesized from a single-input NAND/NOR in the real build -- just negate the one input
      return ins.length ? !ins[0] : true;
    }
    if(n.type === 'light'){
      return ins.some(Boolean); // GUESS, see file header
    }
    if(n.type === 'timer'){
      var active = ins.some(Boolean);
      var threshold = Math.max(1, Math.round((n.seconds || 1) * 40));
      if(active){
        timerCounters[n.id] = (timerCounters[n.id] || 0) + 1;
        return timerCounters[n.id] >= threshold;
      }
      timerCounters[n.id] = 0;
      return false; // GUESS, see file header
    }

    var activeCount = ins.filter(Boolean).length;
    switch(n.type){
      case 'AND':  return ins.length > 0 && activeCount === ins.length;
      case 'OR':   return activeCount > 0;
      case 'XOR':  return (activeCount % 2) === 1;
      case 'NAND': return !(ins.length > 0 && activeCount === ins.length);
      case 'NOR':  return !(activeCount > 0);
      case 'XNOR': return (activeCount % 2) === 0;
      default:     return false;
    }
  }

  function tick(){
    var next = {};
    nodes.forEach(function(n){ next[n.id] = computeNext(n); });
    state = next;
    tickCount++;
  }

  function run(n){ for(var i = 0; i < n; i++) tick(); }
  function getState(id){ return !!state[id]; }
  function getTick(){ return tickCount; }
  function manualInputs(){ return nodes.filter(isManualInput); }

  return {
    setInput: setInput,
    tick: tick,
    run: run,
    getState: getState,
    getTick: getTick,
    reset: resetState,
    manualInputs: manualInputs,
    nodes: nodes,
    edges: edges
  };
}

if(typeof module !== 'undefined' && module.exports){ module.exports = { createSim: createSim }; }
if(typeof window !== 'undefined'){ window.createSim = createSim; }
