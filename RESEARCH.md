# Scrap Mechanic logic behavior - research notes

Small web-research pass on how the game's logic parts actually behave, done to replace
assumptions in `build-blueprint.js` with sourced information where possible. No official
Scrap Mechanic wiki page turned up directly in search results, so most of this comes from
community guides and player testing - confidence noted per item.

## Confirmed / well-supported

- **Tick rate: 40 ticks/second (1 tick = 0.025s).** Matches the assumption this whole project
  started from. Source: community logic-gate simulator notes.
- **Every Logic Gate has a fixed 1-tick output delay**, not configurable. This is what makes a
  single-input OR usable as a "delay buffer" (output = input, one tick later) and is also why a
  feedback loop through a gate is stable instead of oscillating instantly.
- **The Logic Gate part has exactly 6 modes: AND, OR, XOR, NAND, NOR, XNOR.** No separate NOT
  mode exists. Multiple independent guides and a player's own in-game testing (Steam forum post)
  agree on this list and on the semantics:
  - AND - active if ALL linked signals are active
  - OR - active if ANY linked signal is active
  - XOR - active if an ODD number of linked signals are active
  - NAND - active if ANY linked signal is inactive
  - NOR - active if ALL linked signals are inactive
  - XNOR - active if an EVEN number of linked signals are active
- **The gate aggregates over however many signals are actually wired to it - not a fixed 2
  inputs.** This means a single-input AND/OR is just an identity buffer (delayed 1 tick), and
  important for us: **a NAND or NOR with only one wired input already behaves as NOT** of that
  signal. One guide states this explicitly as the game's own documented workaround for "no NOT
  gate." This replaced an earlier, unnecessarily complex assumption in this project that NOT
  needed the same source wired into *both* of a gate's input ports - it doesn't; one wire is
  enough. `build-blueprint.js` was simplified accordingly.

## Still a guess, not confirmed

- **Which mode name maps to which numeric `mode` value** in `blueprint.json` (currently assumed
  AND=0, OR=1, XOR=2, NAND=3, NOR=4, XNOR=5, matching the order they're listed in guides). Needs
  an in-game check: place a gate, cycle its mode, read the HUD label, and see what number lands
  in the saved file.
- **UPDATE: button and sensor shapeIds were swapped, now fixed.** The original guesses (from
  reading the user's own LogicBoard file) attached the richer controller field set
  (`audioEnabled`/`buttonMode`/`color`/`colorMode`/`range`) to `button` and the minimal one
  (`controllers`/`id`/`joints`) to `sensor`, reasoning that a sensor is a plain read-only
  detector needing no configuration. Confirmed WRONG in-game (the "button" shapeId spawned as a
  Sensor part, for both this project's "Logic Test - Button Light" and the flip-flop test).
  Fixed in `build-blueprint.js`: swapped which shapeId `button`/`sensor` point to, AND swapped
  which controller field set each uses -- the rich one (range/color/audio) now belongs to
  `sensor`, which actually lines up with this file's OWN earlier, independently-sourced note
  below that sensors have a detection range and color-mode filtering. `switch`/`timer`/`light`/
  gates were not affected. Not yet re-confirmed in-game after the fix.
- **Shape GUIDs for button/switch/sensor/timer/light/gate/block** - these came from reading the
  user's own `LogicBoard` blueprint's JSON fields, not from any external source. Search for a
  public shapeId database (`QuestionableM/Blueprint-Converter`) came up empty - it only has a
  shader/material-type table, not part shapeIds.
- **Timer's own extra delay beyond its configured time.** Sources disagree: an older Fandom wiki
  revision says 2 ticks; a newer (2026) guide says 1 tick, same as a plain gate. Not needed for
  the current car-position circuit (its "1-tick delay" is done with a single-input OR gate
  instead of a Timer), but worth knowing if a Timer is used for real timing elsewhere.
- **Timer range:** 0-60 seconds, in a 40-tick (1s) coarse / 1-tick fine step, per one guide.
  Behavior at exactly 0 seconds isn't documented anywhere found.
- **Sensor detection range and color-mode behavior** - one guide gives 4-20 blocks across 5
  upgrade levels, but contradicts itself on the minimum elsewhere in the same source. Not
  resolved, and not currently load-bearing for anything we've built.
- **The `version` field in `blueprint.json`.** Established empirically earlier in this project
  (not from search): behaves like a per-save revision counter rather than a fixed schema
  version. A fresh blueprint this game build accepts uses `version: 1`.

## Confirmed by hands-on testing (not search), worth recording anyway

- **A part cannot be wired directly to itself (A->A)** -- confirmed by the user hitting this
  in-game with the Connect tool. A loop through a *different* second part (A->B->A) still works.
- **A 2-distinct-gate loop (A->B->A) ALSO doesn't work in-game** -- confirmed by the user testing
  the original `bN -> fbN -> bN` counter-bit feedback loop directly: "this exacly dont work / it
  needs one more block". A feedback loop needs a **minimum of 3 distinct gates**. Fixed in
  `build-blueprint.js`'s `buildCarPositionCircuit` by inserting a `bufN` single-input-OR buffer
  into every bit's loop, making it `bN -> bufN -> fbN -> bN` (3 gates). Whatever the in-game
  restriction actually checks (loop length? something else entirely?), 3 distinct gates is
  confirmed sufficient and is now this project's floor for any feedback loop.
- **A loop that's N gates long has an N-tick round-trip delay, and that changes how you must
  drive it** -- found by simulating the 3-gate-loop fix (see `public/sim.js`), not by search. A
  flip-flop built as `bit = XOR(fb, toggle)` with a 3-tick loop doesn't hold ONE value -- it
  behaves as **3 independent interleaved values**, one per tick-mod-3 "phase", because each
  phase of the loop only ever samples `toggle` on its own 1-in-3 ticks. A `toggle` pulse that's
  only 1-2 ticks wide hits just one phase, leaving the other two stale, so the bit drifts into
  inconsistent values instead of counting cleanly (reproduced in the simulator: bits went
  000->000->001->001->010->110 instead of counting up by 1 each pulse). The fix has two parts:
  1. Any pulse meant to toggle a bit through an N-gate loop must be stretched to last exactly N
     *consecutive* ticks (an OR of the pulse with 1-tick and 2-tick delayed copies of itself, for
     N=3), so every phase sees exactly one toggle.
  2. That stretching must happen on each bit's OWN toggle signal, individually, right before its
     flip-flop -- not on the shared increment/decrement pulse further upstream. Widening the
     shared pulse let the lowest bit finish flipping *during* the same pulse that a higher bit's
     carry-in gate was still reading it, corrupting the carry (observed: counting from 1 jumped
     straight to 6 instead of 2). Carry logic needs the lower bit's PRE-pulse value, so it must
     see a narrow (1-tick) pulse; only the final per-bit toggle needs widening.
  This is a timing/logic-design conclusion drawn from simulating the circuit, not an in-game
  observation -- worth confirming against the real game once this version is tested there.
- **The same rule applies to `reset`, not just the toggle pulse** -- found while simulating the
  isolated flip-flop test circuit (`simcli/src/circuits/test-flipflop.ts`). `reset` forces the
  bit low via `fb = AND(buf, NOT(reset))`, and that force has to reach all 3 loop phases just
  like a toggle does: holding `reset` active for only 1 tick cleared just one phase, leaving the
  bit's displayed value unchanged (reproduced in the simulator). Holding it for >=3 ticks cleared
  correctly. A human pressing a button holds it for far longer than 3 ticks (0.075s) without
  trying, so this is a non-issue for a player-operated reset button -- it would only bite
  something that *pulses* reset briefly and automatically (a startup reset, say), which nothing
  built so far does.
  Note this self-loop/loop-length restriction is a UI/tool restriction observed in-game; whether
  a hand-authored `blueprint.json` with a literal self-loop entry would even load is untested.
- **The saved `active` field is each gate's/switch's/timer's actual state the instant the
  blueprint spawns -- not just a cosmetic default.** Found diagnosing an in-game flicker in the
  isolated flip-flop test: a reference 4-gate latch the user provided (AND+OR+NOR+NOR,
  cross-coupled) had `active` values of `false,true,true,false`, which is EXACTLY the latch's
  own stable fixed point (solving its steady-state equations by hand gives the AND gate = 0
  always, and the two NOR gates as complementary bits -- either `(0,1,1,0)` or `(1,0,0,1)`, both
  valid, nothing else is). `build-blueprint.js` previously wrote `active:false` for every gate
  unconditionally, which is only safe for a loop whose all-false state happens to be a valid
  fixed point of its own equations (true for this project's simple delay-loop flip-flop, since
  `fb=buf=bit=0` is self-consistent when idle) -- but NOT true in general (the cross-coupled
  latch above has NO valid all-false state: forcing `C=D=0` makes both NOR gates immediately
  want to go back to 1). Spawning in an invalid state causes a visible flicker for a few ticks
  while it self-corrects into a real fixed point. Fixed by having `build-blueprint.js` run the
  circuit through the simulator for 200 ticks with every input left at its default (false) and
  baking the SETTLED state into each node's `active` field, instead of hardcoding false.
- **A toggle (or any edge-triggered) input MUST be edge-detected before driving a loop, even
  though a plain "pulse the toggle for 1 tick" test case can look correct in isolation.** Found
  the hard way: the isolated flip-flop test circuit flickered continuously in-game for as long
  as its "toggle" button was held, because it fed the raw (held) button straight into the
  pulse-stretcher -- a real button press lasts far longer than the loop's 3-tick period, so it
  kept re-triggering the toggle every period for as long as it was held. The counter never had
  this problem because its sensor input already goes through an edge detector
  (`edge_pulse = AND(sensor, NOT(sensor))`, confirmed clean down to 1 tick regardless of how
  long the raw signal is actually held -- verified in the simulator holding it for 8+ ticks).
  Fixed by adding the same edge detector in front of the flip-flop test's toggle input too
  (`Circuit.edge()` in `simcli/src/circuit.ts`). Takeaway: anything meant to toggle a loop once
  per "event" needs edge detection first; only a level signal that's SUPPOSED to be held (like
  `reset`, confirmed above to need >=3 ticks) should skip it.
- **The user's own in-game-proven flip-flop is a cross-coupled AND+OR+NOR+NOR latch, not a
  delay loop** -- decoded from a working reference blueprint they provided:
  `A=AND(C,D)`, `B=OR(A,C)`, `C=NOR(D)`, `D=NOR(B)`. Solving its steady-state equations by hand:
  `A` is always 0, and `C`/`D` are the two complementary stored bits (either `B=C=1,D=0` or
  `B=C=0,D=1` -- confirmed against the reference's own saved `active` fields, which matched the
  first of those exactly). The bit lives IN the latch itself; unlike this project's delay-loop
  flip-flop (`stretch()`), there's no "value circulating through N gates every tick" to keep in
  sync, so once set it just holds -- no loop-length-matched toggle pulse needed to merely HOLD
  a value. Per the user's own description: SET and RESET wire into the two NOR gates (forcing
  one low always flips to the other complementary state, confirmed by simulation), and the
  usable output is the OR gate (`B`), not the NOR gates directly.
- **Even this latch's SET/RESET pulse needs holding >=3 ticks to reliably commit** -- found by
  sweeping hold duration in the simulator: holding for 1-2 ticks left the state completely
  unchanged every time; 3+ ticks flipped it reliably, every time, regardless of exactly how long
  past 3 it was held. Matches the same "loop needs a few ticks to resettle" pattern as this
  project's other `reset` line. A full toggle input (as opposed to raw SET/RESET) therefore
  needs: edge-detect (`Circuit.edge()`) so a held button produces one event, THEN stretch that
  event to >=3 ticks (`Circuit.stretch()`), THEN gate it by the latch's own current output to
  decide SET vs RESET (`set = AND(wide, NOT(B))`, `clear = AND(wide, B)`). Implemented as
  `Circuit.toggleLatch()` in `simcli/src/circuit.ts`, confirmed correct for hold durations from
  1 to 60+ ticks and for both a too-short (1-tick, correctly ignored) and proper (>=3-tick,
  correctly applied) reset pulse.
- **This architecture is NOT fewer parts than the delay-loop design, despite the latch core
  being smaller (4 gates vs. 3).** A from-scratch toggle input on a pure SET/RESET latch needs
  edge-detect + stretch + two conditioning AND gates + a NOT on top of the 4-gate core (12
  internal gates total for one bit, vs. 9 for the delay-loop version) -- the delay-loop design's
  XOR got its own toggle condition "for free" as part of computing the next value, where this
  design needs that condition computed separately to decide which of SET/RESET to fire. Worth
  knowing before assuming "the proven in-game cell" automatically means "fewer blocks."
- **The cross-coupled latch's unforced resting state from an all-false spawn is "on" (B=1), not
  "off" -- confirmed deterministic, not random.** Found porting the full car-position counter
  onto toggleLatchFromPulse bits: every bit spawned showing 1 (the whole counter read as a
  nonzero garbage value) even though nothing had pulsed yet and `active` was already being
  baked in from a settle pass (see above) -- because that settle pass itself was unforced, and
  an unforced settle for this exact gate structure lands on B=1 every time (this is literally
  the same fixed point the very first decoded reference cell happened to be saved in). A single
  isolated bit or a short carry chain (Tests 3/4/5) never surfaced this because nobody checked
  what value it showed *before* pressing anything. Fixed generally, not just for this one
  circuit: `settledActiveStates()` in `build-blueprint.js` now holds any input literally named
  `reset` active for 10 ticks before running its normal unforced settle, so every circuit with a
  `reset` line bakes in a spawn state as if it already shipped cleared -- same convention a real
  counter needs anyway (clear it before trusting the count), just applied once at build time.
  Simulating a circuit built on this latch type should ALSO explicitly pulse `reset` before
  trusting its state -- the simulator itself has no equivalent of this baked-spawn-state fix,
  since it always starts every node at false with no bias at all.
- **General wiring compatibility:** no official list of "which part types can connect to which"
  turned up in search. What's clear from guides: switches/buttons/sensors/timers can all feed
  logic gates, gates can chain into other gates (series or parallel) to combine effects, and
  gate outputs can ultimately drive interactive parts (lights, seats, engines, bearings, etc.)
  the same way a raw switch/button signal would. No source described a type of part that
  *cannot* be wired as an input to a gate, or a gate output that cannot drive a given actuator.

## Sources

- [Scrap Mechanic Logic Gate Simulator](https://stevebenz.github.io/ScrapMechanicLogicGateSimulator)
- [GameBrief - Scrap Mechanic Advanced Building Guide](https://www.gamebrief.net/blog/scrap-mechanic-advanced-building-guide-2026)
- [GameWatcher - Scrap Mechanic logic gates, what are & how](https://gamewatcher.com/news/scrap-mechanic-logic-gates-what-are-how)
- [Scrap Mechanic Fandom - Timer (older revision)](https://scrapmechanic.fandom.com/wiki/Timer?oldid=7502)
- [Steam Community discussion thread](https://steamcommunity.com/app/387990/discussions/0/2448217320144200911)
- [Prodigy Gamers - Logic Gates: The Complete Automation Guide](https://prodigygamers.com/?p=35929)
