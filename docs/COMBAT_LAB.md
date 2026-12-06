# Combat rehabilitation pass: the Battle Laboratory and the experiments

Status: experimental branch only (`claude/youthful-maxwell-6wijen`). Nothing here is on `main`, and nothing here is
approved as a permanent rule. The owner asked for this pass on 6 Dec 2026: make a fight fun on its own, measure it,
and try rule changes one at a time behind switches, with the classic rules as the control.

This file is the working design (what each switch does and where it lives) and, at the end, the report.

## 1. Principles

- **Classic is the control.** With every switch off, a fight is the fight on `main`: same moves, same events, same
  AI stream. `test/lab.test.js` plays matched seeds with all switches off and compares them against the untouched
  engine.
- **One switch per idea.** Every experiment is its own switch, so a comparison can isolate it. Nothing turns on
  another.
- **The rules stay public and honest.** Experimental rules ride the existing registry (`Engine.defineRule`,
  `Engine.defineAction`) and are held through side mods (`exp_<id>`), so both views, the horrors' sampled worlds
  (`Search.worldFromView`, the bot's own copy) and saves carry them with no new plumbing. Their state lives in
  `s.memo[side]`, which is public. Nothing reads a hidden rank: the horrors decide from `Engine.viewFor(g, 'enemy')`.
- **The laboratory never touches progression.** A lab fight is a run object with `run.lab` set. It is never written
  to `facedown.run`, never reaches the end-of-run meta (unlocks, Terrors, records), and its own saved settings and
  telemetry use separate keys (`nouwm.lab.*`).

## 2. Where things live

| Piece | File |
| --- | --- |
| Switch catalog, lab config, army builds, lab runs, telemetry | `js/lab.js` (browser `FD.Lab`, Node `require('./js/lab.js')`) |
| Experimental rules and actions (End turn, Probe, Swap, Exploitation, Pressure, the Manuscript, the Shelves) | `js/experiments.js`, installed after `js/rules.js` |
| Engine hooks (coordinated turns, supported attacks, forward deployment squares) | small, marked `EXPERIMENT` blocks in `js/engine.js` |
| Horror use of the experiments (second action, forward setups, intentions) | marked blocks in `js/ai.js` |
| The laboratory screen, telemetry capture, the interface switches | `js/ui.js`, `css/style.css` |
| Headless comparisons | `tools/lab/compare.js` |
| Tests | `test/lab.test.js`, `test/experiments.test.js` |

## 3. Switches

Rule switches (both sides alike, set on both sides' mods as `exp_<id>`):

| id | Name | What it does |
| --- | --- | --- |
| `coord` | Coordinated turns (variant B) | Each turn a side has a maneuver (move, no attack) and a tactical action (move or attack), by two different pieces, in either order; End turn skips the rest. |
| `exploit` | Exploitation (variant C) | Once a turn, when a piece defeats a horror that was already revealed, another piece may make a one-square step that does not attack (declinable). |
| `probe` | Probe | Once a fight, free: a piece of yours beside a hidden horror learns whether its rank is above, equal to or below its own. Stationary pieces never answer differently from movers. |
| `support` | Supported attacks | An attack on a piece that already stands beside another of the attacker's movers fights one rank higher. Not against traps or the Volume; never through the strike; never permanent. |
| `swap` | Tactical swap | Two adjacent movers of yours trade squares, in public, as the turn's action. |
| `forward` | Forward deployment | The horrors may place mobile pieces in their side's first neutral row (never in reach of your pieces on its first turn). |
| `pressure` | Anti-stall pressure | Rounds without progress narrow, then expose, both Volumes (warning at 4, a zone at 6, a smaller one at 9, both shown at 12). |
| `manuscript` | The Forbidden Manuscript | A marked square in the middle: the first side to end a move there reads it once. |
| `shelves` | The Shifting Shelves | Marked passages open and close every few rounds, telegraphed a round ahead. |
| `intent` | Horror intentions | The horrors keep a plan for several turns (pressure a lane, probe, hold, bait) instead of re-deciding from scratch. |

Interface switches (the screen only; on by default on this branch, each can be turned off in the laboratory):

| id | Name |
| --- | --- |
| `keepSel` | Keep the selected soldier selected after it moves and after the horrors' turn |
| `routes` | Routed movement: pick a far empty square and the soldier walks there, one legal move a turn, stopping on anything new |
| `context` | Contextual ability buttons beside the selected soldier |
| `targets` | Target marks on the attackable horrors of the selected soldier (favourable, uncertain, dangerous, known) |
| `callouts` | Deduction callouts beside a horror when its possibilities narrow |
| `pace` | Significance-based animation timing |
| `combo` | Activation highlights and the combo counter |

## 4. Telemetry

Kept by `Lab.telemetry()` in memory during a lab fight, written to `localStorage['nouwm.lab.log']` when it ends, and
exported as JSON from the laboratory. Time is split three ways: the horrors' computation (worker or sliced search),
presentation (scenes, slides and deliberate pauses), and the player's own decision time (input open, waiting for the
player). See section 8 for the fields.

## Presentation audit (main game)

Measured 6 Dec 2026, after the combat rules joined every fight (the horrors take up to two actions a turn). The
question: where does the time go between your input and the next moment you can act?

**Method.** `node tools/pace-audit.js --turns 10 --fights 2 --anim full,quick,off --file` serves the game over http
(the horrors think on their worker) and also opens it from the file (no worker: they think in 10 ms slices on the
page). It plays descent fights in Chromium by clicking the board as a player would: a soldier, then a lit square (an
attack about half the time), a second action when the turn allows one, End turn otherwise. The page records its own
timing points when asked (`window.__pace`, `paceMark` in js/ui.js): every event told, every think, every clash, every
moment the board opens again. The script only reads them. Three setups: a Floor I fight (skill 0), a Floor VI fight
with skill 9 forced (the deepest search), and the Floor I fight under the classic rules (`combat: {}`), 20 player
turns each.

**Caveat.** The machine had 4 cores at a load average of 10 to 15 (other agents' test suites), and headless Chromium
draws without a GPU, so animations and timers ran late: a clash designed for 493 ms took about a second. Read the
measured figures for proportions, not as what a quiet machine shows.

### The timeline, designed (full speed)

Quick halves the motion; Off plays none of it. Before, the fixed 35 ms was not scaled, and Off kept it.

| Step | Before | After |
| --- | --- | --- |
| Your quiet move | 157 ms slide (one square) | 60 ms, +10 a square, at most 100 |
| Wait before the horrors may play, after your last action | your slide + 35 ms (192); 200 after an action button; 250 after Prod, Survey, Fortify or a signature | what is left of your last event's presentation (at most 100 when quiet) |
| Their quiet move | 197 ms (one square, with a 40 ms cue) | 80 ms, +10 a square, at most 100 |
| Between their two actions | their slide + 35 (232), their second think overlapping it | their first action's own time (80-100 when quiet), the think overlapping it |
| A clash, either side | 367 to 503 ms whatever it showed; word and shards to about 700 | by what it showed: 150, 230, 360, 420, or 500 for a master's fall; each with a deadline |
| A master's wake read, then their move | 150 | 60 |
| A reload on their turn | 150 | 150 (a look at the board) |
| Their think | overlapped with the presentation; only its excess adds | the same |

### What changed (js/ui.js, css/style.css, js/skin.js)

- **Significance timing** (`PACE`, `presOf`). An event plays for its tier's time: a quiet move 60-100 ms, a clash the
  ranks on view foretold 150, a horror shown for the first time 230, an upset (a lower rank wins, a trap bites, a
  strike, a draw-back, a stitch) 360, a combo (two or more rule activations in one turn) 420, a master's fall 800 (a
  500 ms clash, then 300 ms with the board ringed before the end card). The clash keeps its steps, scaled to its tier,
  and has a deadline: a step that would run past it is cut, the rest drawn at once, so late frames do not stretch it.
  The tier reads only the event and what both sides saw; nothing here writes to the game.
- **No fixed pauses.** The horrors play as soon as your last event has played (`presLeft`), their second action as
  soon as their first has. Off waits for nothing but their think.
- **Skipping.** While the board is not yours, a click or a key skips the rest of the turn's presentation
  (`skipPresentation`): the clash ends, slides land, highlights and big words go, and their remaining actions play as
  soon as their thinks are done. Every event is still told, in order, with its report line and its callouts. A key that
  opens something to read (Fight rules, How to play, the menu, the report) opens it, and skips only during a clash.
- **Looking and queueing.** Hover cards work during their turn, as before. A soldier of yours pressed during their
  turn is chosen for when it comes back; an empty square pressed after it is queued (a brass ring) and played as the
  board opens, only if that soldier may still make that very quiet move. An attack is never queued: a horror pressed
  during their turn is only looked at, and an attack is decided on the board as it stands.
- **Highlights** (`paceLights`). The squares a rule acted on light for 900 ms (a brass ring, skin `hl-rule`). A rare
  moment lights for 1.5 s in violet and brass (`hl-rare`): a master's fall (the whole board is ringed), your supported
  attack over a higher rank, or a probe of yours on the horror whose fall won the fight. Two or more of your rules in
  one turn show "Combo n" on the brass count plaque. No sound was added.
- **Tried and dropped.** Yielding the page's own sliced think (file://) through a `MessageChannel` instead of
  `setTimeout(0)`, which browsers hold to 4 ms a step after five. A chain of messages kept the page from painting and
  its hover timers from firing during a long think, so the slices still yield through `setTimeout(0)`.

### Measured before and after

Median / p90 ms, on the worker unless said. Both builds ran side by side, at the same time, on the same machine, with
the same engine, horrors and seeds; only js/ui.js, css/style.css and js/skin.js differ. A single figure is one case.

| Case | Before | After |
| --- | --- | --- |
| Floor I, full speed: your first action an attack, the board open again | 1404 | 291 |
| Floor I, full speed: your last action, the board open again (hand-over) | 600 / 1221 | 241 / 632 |
| ... of which, to their first action | 259 / 432 | 97 / 214 |
| ... of which, their first action to their second | 290 / 361 | 113 / 188 |
| ... one think of theirs (wall time) | 88 / 140 | 57 / 113 |
| ... a clash, either side | 1124 / 1287 | 228 / 524 |
| Floor I, full speed, from the file (sliced think): hand-over | 591 / 1076 | 246 / 576 |
| Floor I, Quick: hand-over | 343 / 761 | 180 / 406 |
| Floor I, Off: hand-over | 108 / 174 | 90 / 142 |
| Floor I, classic rules (one move a turn), full speed: hand-over | 276 / 363 | 108 / 210 |
| Floor VI, skill 9, full speed: hand-over | 3332 / 3825 | 3018 / 3854 |
| ... one think of theirs (wall time) | 1624 / 1788 | 1509 / 1732 |
| Floor VI, skill 9, Off: hand-over | 650 / 1067 | 584 / 1075 |

What the numbers say:

- At Floor I the wait after your last action fell by about 60% at full speed and by about half at Quick. With Off it
  was already the horrors' think and little else.
- A clash now lasts close to its tier's time. Before, a clash took a second or more on this machine.
- At Floor VI with skill 9 the wait is the horrors' search: two decisions of about 1.5 s each at full speed, one after
  the other (the second cannot start before the first is played). The total fell by about a tenth.
- With animation on, the same search took 2.5 to 4 times as long on the worker as with Off (A/B runs on the same
  build: 0.86 to 1.3 s a decision against 0.34 to 0.36 s). With the CSS animations alone switched off it took 0.6 s.
  Without a GPU the idle animations (the pieces' breathing, the brackets, the motes) compete with the worker for four
  busy cores. Not changed: on a machine with a GPU they should cost far less. If it shows there too, pausing the idle
  animations while the horrors think is the lever.

### Left as it was

- **The horrors' search** is most of the wait in deep fights. Shortening it means a smaller search budget
  (`C.AI_SKILL` playouts, js/search.js), which changes their strength: the horrors' side, not the presentation's.
- **A first think over http** includes loading the worker (it is warmed after the fight's first paint).
- Not measured with CPU throttling or on a phone.
