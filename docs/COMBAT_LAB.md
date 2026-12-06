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
