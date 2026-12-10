# Terrors, the Descent Curve and the Horrors' Skill: the final design

> Copied into the repository on 2 December 2026 (the design's working files are kept in `docs/design-support/`: `ai-fast6.js`, `hsearch.js`, `bsearch.js`, `audit-ai2.js`, `audit-harness.js`, `STACKING-ARCH.md`, `modreads.txt`; line numbers refer to the commit named here, not to today's code).

Base: frozen commit ba11ff1 (`a frozen copy`). Line numbers refer to it. Numbers come from the three studies (the AI audit, the search study, the curve and depth study). The spine is Design 2 (Angle B), with these grafts from Design 1 (Angle A): Terror 1's extra elite, the wax seals on the expedition cards, the simpler migration, and the Vault pair as the first reserve.

**Companion design.** This file is built together with `design/AI.md`. A completeness review on 2 December 2026 reconciled the two, and the table at the top of AI.md says which file owns each number. In short: AI.md owns the horrors' skill (`C.AI_SKILL`, skills 0-9), the search and its stream, the main-thread sliced job, the hourglass, the Volume library and the AI's words and targets; this file owns the Terrors, unlocking, the host curve, saves, and **the build order for both files (section 10)**. Where this file once defined `C.BRAIN`, a Blob worker, a "consider" plate, a `cunning` tip, floor-card skill lines or its own AI targets, those are withdrawn and point to AI.md.

**Sibling designs.** `design/BOSS_MODIFIERS.md` (the masters' Ordeals) and `design/stack/STACKING.md` (relics and abilities without limit) are also unbuilt and also touch `masterPlan`, the sighting cost and the save version. Section 6 sets one version chain for all of them, and sections 2 and 2.6 say how each Terror treats an Ordeal.

## 0. Why this spine

| Test | Design 1 | Design 2 | Taken |
|---|---|---|---|
| The owner's words | Faithful StS shape (more elites, double boss) | Ties the Terrors to the AI request, one rule per level | Design 2's frame, with Design 1's StS-faithful Terror 1 |
| Honesty | Good | Better: playout-count budget, its own stream, a guard in `searchMove`, a test that the player's marks are byte-identical | Design 2 |
| Fun | The relic weight taxes the player's power, the owner's "no caps" spirit argues against it; the Vault pair is long | Each Terror must change a decision; reserves and a swap rule | Design 2, with no relic weight |
| Phone | Deadline-only budget, so not reproducible | Count budget, worker, sliced fallback, deadline as a safety valve | Design 2 |
| Testability | Good targets | Floor snapshots fix the thin deep-floor samples (84 descents gave about 8 Floor VI entries); a pure `metaAfterEnd` | Design 2 |
| Staging | New rules land after the curve | Old rules renamed first, new rules late | Changed: the new five Terrors need no AI work, so they ship in stage 2 |

Design 2 used its own Terror 1 slot for "the horrors think a floor deeper". This design drops it to the reserves. The owner asked for the horrors to play better at every level, not only for players who opt in, so the skill goes into the curve (section 3.1), which runs at Terror 0 too. Making the AI one tier smarter is also the costliest Terror on a phone and the hardest to tune.

## 1. Goals, tied to the owner's words

| The owner said (1 Dec 2026) | What this design does |
|---|---|
| "I want the AI to play better. right now their moths fly straight into my units" | AI.md (passes P3-P7) removes the cause: the 1000 × p(Volume) term (ai.js:285) and the flat information bonus (ai.js:293-294). Targets (AI.md 8): a first moth attack on turn 1 or 2 in at most 20% of fights (today 85-90%), and moths dead by turn 3 at most 25% (today 61-65%). |
| "their 'flag' is always in the same spot" | AI.md 3.5 replaces the Volume part of `chooseSetup` with a library of six named layouts, decoy nests, sentinels that stay home, and `run.aiMemo` of recent layouts and columns. Targets (AI.md 8): the Volume in the back row in 55-80% of setups (today 100%), the same column in consecutive fights at most 15%, and the elimination rule ranking it first at turn 20 at most 35% (today 70%). |
| "the game to become progressively harder as you descend" | Two ramps that the 16 squares do not cut off. **Skill:** AI.md's `C.AI_SKILL`, one step a floor, elites one step and masters two above (section 3.1). **Strength:** a re-cut `SCALE_S`/`OVER_S`, with masters raised past their printed armies (section 3.2). Target: the chance that a floor ends a descent rises on every floor, from 12-20% on Floor I to 30-45% on Floor VI (today a saw-tooth of 40/42/24/45/33/25%). |
| "each expedition to have 'Terrors' ... based on slay the spires ascensions ... after you win a run with an expedition, it should allow to do 'Terror 1' ... up to Terror 5" | Five Terrors per expedition. A win at Terror n with expedition X opens Terror n+1 for X only. Terror n keeps every rule below it. Each rule is one printed line, either an enemy buff or a debuff on the player. |
| Standing rules (CLAUDE.md) | The design keeps all of them. It adds no cap. The 13-piece field cap, the 8×8 boards (three layouts a floor), ranks 7 to 1 and the once-a-fight actions are untouched. Pieces never die between fights, and a lost fight ends the descent. Learning stays mainly by attacking. No Terror reveals a horror, and none takes a way of learning from the player. Each expedition keeps one doctrine and one track, and both work at every Terror. The look stays the Lamplit Archive. |

A Terror passes only if it changes a decision the player makes. A Terror that only lengthens play (more turns, more hit points, hidden counts the player cannot answer) is rejected.

## 2. The five Terrors

> Out of date: section 14 overrides this section (Sealed Ordeals and Two Ordeals replaced Light Sleepers and Known
> Faces). `docs/UNLOCKS_AUDIT.md` section 6 has the Terrors as they play now, every expedition (the Watch included) at
> every Terror, and the bugs and proposals of the audit of 8 December 2026.

`C.TERRORS` in js/content.js. Each line is printed word for word on the set-out sheet, in the HUD tag's list, in Rules in force (T), and in a master's or elite's box where it applies.

| # | Name | Line | Kind |
|---|---|---|---|
| 1 | Crowded Halls | **Every floor holds one more elite fight.** | map: risk and reward |
| 2 | Lean Nights | **You go down with 6 less sanity, and a night's rest restores 5 less.** | player debuff |
| 3 | Light Sleepers | **Every master wakes sooner, and its twists come a turn sooner. The Climber gives you 5 turns fewer.** | master buff |
| 4 | The Host Swells | **The horrors answer your lineup with a tenth more strength, masters included. A Floor VI master raises one copied piece a rank.** | enemy buff |
| 5 | Known Faces | **Every elite and master starts the fight knowing two of your pieces, never your Lullaby and never a disguised piece. You see which.** | information debuff |

`TERROR = { rest: 5, sanity: 6, wakeTurns: 5, wakeCount: 1, every: 1, climber: 5, scale: 1.1, over: 2, known: 2 }`. Every number is named and has a comment.

### Terror 1: Crowded Halls
- **Why it is fun.** It is Slay the Spire's Ascension 1. It changes routing, which is the map's best decision, and an elite pays richly (run.js:1341-1345: a relic, a second relic or a Teach card, and a gifted piece), so the player can take it as a risk or route round it. The bot wins 77-100% of elites, so the step is real but fair.
- **Built.** In `generateMap` (run.js:421), after the event guarantee (:449-452) and **before the linking loop (:453)**, when `hasTerror(run, 1)`: turn one more node into an elite, using `rand(run)`. Candidates, in order of preference:
  1. a `fight` in row 2;
  2. a `fight` in row 1 that is not already the elite;
  3. a `recruit`, or an `event` that is not the floor's only event, in rows 1 or 2;
  4. a `shop` that is not the floor's only shop, or a `camp` that is not the floor's only camp, in rows 1 or 2.
  
  Never row 0, never the floor's only camp, only shop or only event, never the master. **If no candidate stands** (it can happen: row 1 `[event, elite, shop]` with row 2 `[camp, shop, camp→…]`; the earlier claim that one always exists was wrong), a new elite node is added to row 2 at the widest gap in `x` (rows hold 3-4 nodes, so 5 at most), with id `${act}-2-e`. The linking loop then links it like any node. Floor VI has elites (`C.ELITES` act 6), so the rule applies there too. A test runs 2,000 seeds per floor and checks exactly one more elite each time.
- **Measure.** Elites fought per descent rise by 0.6-1.0 (the player may route round them). Descents won fall 5-15% relative.

### Terror 2: Lean Nights
- **Why it is fun.** Sanity never bites at Terror 0: in 84 descents no fight began shaken. Under Lean Nights the Nerve rules come alive. Steel becomes a budgeted spend. At a camp, Rest competes with Train and Study. The Order's 6-sanity raise becomes a price. The shaken rule starts to appear on Floors IV-VI.
- **Built.**
  - `newRun`: `maxSanity` and `sanity` go down by 6 (old Depth 4's first half). Apply this only in `newRun`, never on load.
  - `restAmount` (run.js:1574) returns `C.SANITY.rest − 5`, at least 6. `campRest` follows it.
  - The inn is the trader's paid service, not an event: `SERVICES.rest` (run.js:1529, text "Recover 12 sanity.", price 30) applied at run.js:1565 (`sanity(run, 12)`). Both read a new `innAmount(run)`, `12 − 5 = 7` under Lean Nights, and the service's text is generated from it ("Recover 7 sanity."). The price stays 30.
  - Old Depth 4's "+1 on every sighting" is dropped. It did most of Depth's work by charging for horrors that cost 0 to see, which is tedious. It goes to the reserves as Dread, limited to horrors that already cost sanity. The Stacking design's Smelling Salts reads that bonus as `depthBonus`; it becomes `dreadBonus(run)`, 0 unless the Dread reserve is switched on.
- **Measure.** Fights begun shaken reach 3-10% on Floors IV-VI. Steel uses per fight fall 10-30%. Camp Rest is chosen 40-65% of the time.

### Terror 3: Light Sleepers
- **Why it is fun.** A master fight becomes a race: the player plans a strike before the wake instead of grinding. The waking condition is printed in the master's box, so the player can read the clock.
- **Built.** In `masterPlan` (run.js:150-158), replace `depth >= 3` with `hasTerror(run, 3)` for `every − 1` (at least 2) and for the Climber's `maxTurns − 5`. Lower the wake as well:

  | `wake.when` | At Terror 3 |
  |---|---|
  | `turn n` | n − 5 (the Watchman 20 → 15, the Sleeper 15 → 10) |
  | `fallen n` or `moversLost n` | n − 1, at least 1 |
  | `half` (the Vigil's martyrs) | wakes one martyr sooner: the count that stood, halved, minus 1, at least 1 |

  `C.wakeOf` and `twistRules` print from the plan, so the box shows the lowered numbers. Three wakes are already at 1 and do not move: the Curator's (`fallen mine 1`), the Restorer's (`fallen warlord 1`) and the Mare's (`fallen captain 1`); their twists still come a turn sooner. The Climber and the Moth-Mother have no wake; the Climber loses 5 turns and the Moth-Mother's lamp comes every 2nd turn instead of every 3rd.

  Every wake at Terror 3, from content.js:731-795: the Watchman turn 20 → 15; the Sleeper turn 15 → 10; the Lodger and the Follower 4 movers lost → 3; the Mourner 3 of yours lost → 2; the Unpicker 3 movers lost → 2; the Vigil half its martyrs, less one.

  **The masters' own text.** `BOSSES[id].text` is shown as the fight's encounter text (run.js:707 `enc = { name: b.name, text: b.text }`) and carries numbers: "Every fifth turn" (the Restorer, the Lodger, the Unpicker), "Every fourth turn" (the Vigil), "every third turn" (the Follower, the Moth-Mother), "within 40 turns" (the Climber). At old Depth 3 these were already wrong. The numbers become placeholders filled from the plan (`{every:mend}`, `{maxTurns}`, written out as words: "fifth", "fourth"), done by `C.bossText(b, plan)`; a test renders every master's text at Terror 0 and 3 and checks its numbers match `masterRules`.

  **Ordeals.** If `design/BOSS_MODIFIERS.md` has landed, Terror 3 also brings every Ordeal with an `every` a turn sooner (that design already says this of "depth 3"; it reads `hasTerror(run, 3)`).
- **Measure.** Masters won fall 6-12 points. Masters woken rise to 75-85% (66% today). Master timeouts do not rise.

### Terror 4: The Host Swells
- **Why it is fun.** The lineup screen already shows the horrors' army live as you choose. A tenth more makes what you field matter: leaving a place empty (`EMPTY_S`), fielding a trap, and bringing the 3s that clear traps all become real plays. It scales with your own strength, so a weak roster is never taxed flat.
- **Built.**
  - In `budget()` (run.js:539) and `hostBudget()` (:678), replace `DEPTH_S`. The ratio becomes `SCALE_S × 1.1` and the cap becomes `OVER_S + 2`. Both apply after the floor's minimum.
  - The floor's minimum host (`C.enemyArmy`) gets one `PROMOTE` raise for each full 2 strength the multiplier added. This makes the rule bite where the minimum binds.
  - Masters take it through `keep` (section 3.2b).
  - `copyArmy` (run.js:685) raises the copy's lowest raisable mover one `PROMOTE` step, chosen deterministically by `FIELD_ORDER`.
  - Old Depth 1's +2 is retired: it was absorbed (16.0 strength met against 15.8).
  - No-caps check: `OVER_S` is the budget's ceiling relative to your own strength, which the no-caps pass explicitly kept (HANDOFF.md:435, "Kept: the budget scaling"); it limits no kind or count of horror. Terror 4 raises it and adds no limit.
- **Measure.** The ratio of strength met to strength fielded rises 0.08-0.12 on every floor and kind, except the Floor VI copies, which get +1 rank. Ordinary fights won fall 2-5 points.

### Terror 5: Known Faces
- **Why it is fun.** The horrors start ahead in knowledge, which turns the usual opening around. Because you see which two pieces they know, you can bait with them, pull them back, or Sleight them. Never knowing the Lullaby keeps it from being a loss before the first move. Never choosing a disguised piece keeps "Every face a lie" alive.
- **Built.**
  - In `beginFight` (run.js:852), replace `run.depth >= 5 && f.kind === 'boss'` with `hasTerror(run, 5) && (f.kind === 'boss' || f.kind === 'elite')`.
  - `Engine.callOne(s, side, cause, filter)` (engine.js:1409) gains an optional filter, `p => p.type !== 'banner' && !p.mask`. It is still a real reveal, with cause `'start'`, on the horrors' side.
  - The start report reads "They know two of your pieces." Each known piece carries the existing seen-by-them mark.
  - `masterRules` (run.js:163) prints the line for a master. An elite's fight shows `C.doctrineLines` in its box (ui.js:1009), so `rulesBox` gains a Terror line for elites from `Run.fightTerrorLines(run, f)`, which both kinds use.
  - Where Ordeals (BOSS_MODIFIERS.md) say "depth 5's two known pieces" (Old Habits, Family Likeness), they mean these, drawn after the Ordeal's own start reveals.
  - Learn-by-attacking check: this reveals your pieces to the horrors, not theirs to you; your way of learning (attacking) is untouched, and the reveal is shown, so your marks and theirs both stay true.
- **Measure.** Elites and masters won each fall 4-10 points. At Terror 5 the best expedition still wins at least 3% of descents.

### Reserves, and the swap rule
**Swap rule.** At pass P9 (section 10), a Terror is replaced by the reserve nearest its system if, measured alone against Terror 0, either:
- it moves its own target by less than half its band; or
- it cuts descents won by more than 40% relative.

The four reserves Light Sleepers, Known Faces, Harsh Ordeals and Dread are in the game as Reading Room bargains (Let it sleep light, Name two faces, Take the harsh form, Pay the dread). Each changes this floor's master fight and is paid for in sanity given now. The reserve switches stay off; a bot may still name them in `opts.reserves`.

| Reserve | Line | Touches |
|---|---|---|
| The Vault Keeps Both | When the first master of the Vault falls, the second takes the field at once. | `endFight` on act 6: `run.vaultPair`, `setupFight` with the other `BOSS_POOL[6]`, back to the lineup (Design 1's T5) |
| They Watch Closer | The horrors think as they would one floor deeper. | the rule carries `aiSkill: 1` (AI.md 2.2's hook): skill + 1, up to 8 for a Floor VI master (9 is never reached by one reserve). Phone cost is AI.md's skill 8 row |
| Harsh Ordeals | Every master's Ordeal takes its harsh form. | only once `BOSS_MODIFIERS.md` has landed: its hook 1, `ordealsFor(run, act)` |
| A Second Ordeal | Masters on Floors IV-VI bring a second Ordeal. | only once Ordeals have landed: their hook 2, with `C.ORDEAL_EXCLUDE` |
| Dread | Seeing a horror that already costs sanity costs 1 more. | `applyRevealCosts` (run.js:894), only where base > 0 |
| The Tide Comes Early | In ordinary fights on Floors III-VI the tide turns at turn 28. | `board.tide` |
| Open Eyes | One more Eye in the Wall on every board from Floor II. | Eyes, on squares chosen from the board's own lakes |
| Thin Pickings | Reward screens on Floors I-III show two cards, not three. | `rewardOptions` |
| Twin Doctrines | Each master also fights by the doctrine of its floor's other master. | `C.bossDoctrine`, merged mods |

### Every expedition at every Terror
No Terror reads or edits `C.STARTS[...].mods` or `.run`.

| Expedition | T1 elites | T2 Lean Nights | T3 wakes | T4 swell | T5 known |
|---|---|---|---|---|---|
| Grand Army (Formation, Forward!, field promotions) | more kills feed promotions | none | Forward! is the race tool | none | none |
| Dig (Tunnels, Finds) | more wins, more Finds | none | none | none | none |
| Burglars (masks, Sleight, the take) | elites pay ×1.5 silver | starts at 36 and feels it most: watch it | none | none | masked pieces are never chosen; Sleight can move a known piece's identity |
| Order (raise for 6, Rites) | none | the raise competes with Steel and Rest: the intended tension | none | none | none |
| Kennel (pack, Litters) | none | whelping is not a rest, so it is a choice against resting | none | none | none |
| Asylum (Unreadable, Case files) | none | starts at 48, so it has a buffer | none | none | they know two, you know up to three |
| Works (Walking Engine, Refits) | more kills, more parts | none | none | refit raises weigh as today | none |

**Gate.** At Terror 5, each doctrine action and track still fires per fight at 70% or more of its Terror 0 rate (`analyze.js` `ruleFires`, `trades`).

## 3. The curve within a descent (every Terror, Terror 0 included)

### 3.1 The horrors' skill: AI.md's `C.AI_SKILL` (one table for both designs)
The skill ramp is defined once, in AI.md 2.2, and this file does not restate its numbers. The review of 2 December 2026 withdrew this section's earlier `C.BRAIN` tiers (0-5, elites and masters one tier up, search from tier 2), `BRAIN_MS`, `Run.brainTier`, `f.brain` and `Run.enemyMoveAsync` with a Blob worker, because AI.md's ladder, `guardMs` and sliced job cover the same ground and two tables would drift.

What this file relies on from AI.md:
- **The ramp.** `skill = clamp(floor − 1 + kind + terrorBonus, 0, 9)`, kind 0 for an ordinary fight, 1 for an elite, 2 for a master. Ordinary fights run 0 to 5 from Floor I to VI, elites 1 to 6, masters 2 to 7. It applies at every Terror, Terror 0 included (decision 2).
- **No shipped Terror adds skill.** `terrorBonus` is 0 for Terrors 1-5. The reserve "They Watch Closer" carries `aiSkill: 1`.
- **Search** starts at skill 3 (the Floor II master, Floor III elites, Floor IV fights), with a playout count per skill and `guardMs` as a phone safety valve only.
- **The stream** is AI.md 3.2's (`f.seed`, the turn and the move count), never `rngOf(run)`, so the horrors' play never shifts rewards, maps or Terror 1's extra elite.
- **The browser.** `Run.enemyThink` is stepped on the main thread in 10 ms slices inside the game's existing pause (ui.js:440-455); a Blob worker is built only if the 4× throttle check fails after the counts are lowered.
- **What the player is told.** The floor card's "How they play here" line (studs and the skill's `say`), the elite's and master's step-sharper line, the still hourglass "The horrors weigh their move.", and the `think` coach tip (AI.md 4).
- **The bot** keeps the synchronous `Run.enemyMove`, which runs the job to completion.

### 3.2 The horrors' strength
All of this is in `js/content.js` and `js/run.js`.

**(a) A steeper `SCALE_S`/`OVER_S` from Floor III, and a softer Floor I** (content.js:413-422):

| | I | II | III | IV | V | VI |
|---|---|---|---|---|---|---|
| fight SCALE_S | 0.78 | 0.84 | 0.94 | 1.04 | 1.14 | 1.24 |
| fight OVER_S | 2 | 2 | 3 | 4 | 5 | 6 |
| elite SCALE_S | 0.88 | 0.94 | 1.04 | 1.13 | 1.22 | 1.30 |
| elite OVER_S | 2 | 3 | 4 | 5 | 6 | 7 |
| boss SCALE_S | 0.85 | 0.94 | 1.02 | 1.10 | 1.18 | (copy) |
| boss OVER_S | 2 | 3 | 4 | 5 | 6 | (copy) |

**(b) Masters grow past their printed armies.**
- `C.BOSSES[id].keep` lists the signature pieces that are never raised: the Vigil's martyrs, the Moth-Mother's runners, and the Climber's warlord (its Walking Engine).
- In `hostList` (run.js:616), `protect` becomes `base ? keepOf(bossId, army) : ...`, so every other piece can climb `PROMOTE` once the 16 squares are full.
- This closes the measured shortfalls under budget: 4.6 strength on Floor III, 9.5 on IV and 18.2 on V. Today the Floor V masters meet you at a ratio of 0.65.
- A test checks that every `keep` still holds after the raises.

**(c) Telemetry.** `hostBudget` reports `bound: 'squares'` when the 16 squares bind, so the cap no longer hides under the label 'scale'.

**(d) Held levers.** These are in the code but switched off. Pass P9 switches them on, in this order, only if a gate fails.
- If Floor I's chance of ending a descent is still above 20%:
  1. the Watchman wakes on turn 24, not 20;
  2. the Curator shuffles every 5, not 4.
- If the curve is still flat from Floor IV:
  1. `SANITY.rest` by floor: `[15, 15, 14, 13, 12, 12]`;
  2. `ACTS[].mines` of 4 on Floors V-VI.
- Relics stay weightless, as a deliberate choice (Decision 6). `RELIC_S` is the last resort, and the owner's word is needed before it goes in.

## 4. Honesty rules
1. **The horrors read only views.** `chooseMove`, `Search.job` (AI.md 3.11), `chooseHorrorSetup` (on a board with no player pieces), `chooseAction` and `chooseTrade` take only `Engine.viewFor(g, 'enemy')`, `Deduce`, the horrors' own `g.aiPlan` and `run.aiMemo` (AI.md 5). No Terror, skill or curve lever passes `run` or `g.pieces` to AI code. `Search.job` throws if a hidden player piece in its input carries a `type`.
2. **Pencil marks never lie, and this work never changes them.**
   - The placement prior weights only the horrors' own copy of the marks and their sampled worlds.
   - The prior models public behaviour: rows, neighbours and stillness, plus `run.aiMemo.lull` (saved; AI.md 3.5), the squares where the horrors' own view showed the player's Lullaby in earlier fights of this descent.
   - The player's `Deduce` output is byte-identical with the prior on and off, and a test checks this.
3. **Terror 5 is a real reveal.** It uses `Engine.callOne` with cause `'start'`, is shown to the player, and never picks the Lullaby or a masked piece.
4. **The horrors still place first** (run.js:815), on the setup stream `hashOf(f.seed, 'setup')` (AI.md 3.2), before the player's lineup exists.
5. **A line states its whole rule.** Hidden weights stay hidden, as every weight is today, but each line says which way they move. The live army on the lineup screen shows the effect.
6. **The deadline never decides a move in tests or the bot.** Their budget is a count (`guardMs: Infinity`).
7. **The symmetries stay as they are.** The Asylum's Unreadable is one-sided. Masks still mislead the horrors' marks. The horrors' decoys and sentinels mislead only the player's inferences, never the marks.

## 5. How the player sees it (the Lamplit Archive)
- **Expedition card** (`renderStarts`, ui.js:830-851).
  - The global `.depth-box` goes.
  - Under the track line there is a row of six wax seals: "Came back up", then Terror 1-5. These are new `js/skin.js` tokens, 9×9 art pixels at 2 CSS px a pixel, lit from the top left, in three states: unearned (`--sk-seal-off`, dim iron), won (`--sk-seal-on`, brass) and Terror 5 won (`--sk-seal-top`, violet). All three are shown in `tools/skin-preview.html`.
  - Beside the seals, a small iron tag reads "Terror n open", or nothing.
  - The seals and the tag fit on one row at 390 px.
- **Set-out sheet.**
  - With any Terror open, Set out opens a catalogue-card paper panel in an oak frame for that expedition.
  - Its rows run 0..open. Row 0 reads "No Terror: the descent as first made". Every other row shows the Terror's name on a violet plate and its line in plain text. Choosing Terror n inks rows 1..n and dims the rest, so the stacking is visible.
  - Keys, each shown on a keycap: 0-5 choose a row, Up and Down move, Enter sets out, Esc goes back.
  - How the keys are wired: the sheet is a `modal`, so the key dispatcher (ui.js:2386-2389) searches `#modal` first. Each row carries a fixed `data-key` equal to its Terror number ("0" to "5"); the rows are **not** added to `NUMBERED` (ui.js:2297), which would number them 1, 2, … and put "No Terror" on key 1. Up and Down get a small branch beside the lineup's arrow handling (ui.js:2372) while `modal.kind === 'terror'`. The Set out button carries `data-key="Enter"`, and Esc closes the sheet through `cancelAll` (ui.js:2287). On the starts screen the cards' Set out buttons keep their numbered keys 1-7 (`begin` is in `NUMBERED`).
  - The global `[` and `]` (ui.js:2186-2188 and :2295) are removed, which ends their clash with page-prev and page-next.
  - The pick is remembered per expedition.
  - An expedition with nothing open sets out at once, as today.
  - At 390 px rows are at least 44 px tall, with no sideways scroll.
- **HUD.** The tag at ui.js:786 becomes `.terror-tag` "Terror n" on the blood-iron plate (`--sk-tag-bad`, already in skin.js). Tapping or focusing it lists the lines in force. Rules in force (T) gains a "Terror n" section, built by `C.rulesInForce` (ui.js:1083) from a new `terror` field in its argument.
- **The floor card** (ui.js:916) lists the Terror lines that act on this floor (Crowded Halls, and Light Sleepers or Known Faces on the master's line) once, at the floor's start, under the floor's own rules.
- **End card.** A won descent adds "Terror 3 opens for the Kennel." At Terror 5 it reads "The Kennel has come back up from every Terror."
- **Title meta line** (ui.js:818). "Terrors won: the Dig 2 · the Kennel 1", listing at most three expeditions, then "and n more".
- **Coach** (`TIPS`, each said once).
  - `terrorOpen`, on the starts screen: "You came back up. This expedition can now set out at Terror 1: one more rule against you. Win at a Terror to open the next, up to 5. Each expedition keeps its own."
  - `terrorRun`, at the first fight at Terror 1 or higher: "Terror n is in force: its rules are under Rules in force (T)."
  - (The skill tips `volume_moves`, `temper`, `think` and `hunting` are AI.md 4's; this file's earlier `cunning` tip is withdrawn.)
- **How to play** (ui.js:1789) gains a section, "Going deeper":
  1. "Each floor down, the horrors field more against the strength you bring." (How hard they think is AI.md's "How the horrors play" section, beside this one.)
  2. "Win a descent with an expedition to open its next Terror. Each Terror adds one rule against you and keeps the ones before it. There are five."
  3. "Each expedition keeps its own Terrors."
- **CSS.** `.depth-*` (style.css:805-810) becomes `.terror-*`. Use `--sk-*` nine-slice variables only: no gradients, glows, rounded corners, emoji or unicode icons.
- **Art**, all in `js/skin.js` and shown in `tools/skin-preview.html`: `--sk-seal-off`, `--sk-seal-on`, `--sk-seal-top` (9×9 art pixels), the violet name plate for a Terror row (reuse `--sk-tag-eld`, which is violet, rather than a new token), and the set-out sheet's frame (the existing oak frame and catalogue-card paper). No sprite changes.

## 6. Data and saves
- **Content.**
  - Add `TERRORS` (each entry `{ n, id, name, line, aiSkill?, aiSkillMasters? }`), `TERROR`, the reserves (`TERROR_RESERVES`, each switched off), `bossText`, the re-cut `SCALE_S`/`OVER_S` and `BOSSES[id].keep`. The skill table `AI_SKILL` is AI.md's.
  - `DEPTHS` stays one release as `TERRORS.map(t => t.line)`, and `DEPTH_S` as 0, so old callers and the bot keep working. Remove both in pass P9.
  - Export everything at content.js:1394.
- **Run.**
  - `newRun({ terror })` clamps it to 0..5 and reads `opts.depth` when `terror` is absent.
  - `terror(run)` returns `run.terror ?? run.depth ?? 0`, and `hasTerror(run, n)` returns `run.terrorSet ? run.terrorSet.includes(n) : terror(run) >= n`. Export both. `run.terrorSet` (a list) is made by `newRun` only when `opts.bot` is set, for the bot's "each Terror alone"; the UI never passes it, and `sanitize` drops it from a player's save.
  - The reserves are rules in `C.TERROR_RESERVES` with `on: false`; `hasReserve(run, id)` reads `run.reserves` (bot-only, the same way), so P9 can measure a reserve before it is swapped into the five.
  - Every `run.depth` read (run.js:132, 146, 154, 157, 163, 540, 678, 852, 894, 1574) goes through them.
  - **One version chain for three designs.** The Ordeals design and the Stacking design each also claim `VERSION = 6`. Whichever lands first takes 6, the next 7, and so on; `MIN_VERSION` stays 4. `migrate` becomes the chain Stacking describes (`if (v < 5) migrate5(run); if (v < 6) migrate6(run); …`; today's `migrate`, run.js:116, must run for version 4 only). The Terror step is written to be order-free: it is keyed by the fields, not the number (`if (run.terror == null) { run.terror = Math.min(5, run.depth | 0); delete run.depth; }`), and runs inside whichever step this pass adds, so it is correct whichever design ships first.
  - `sanitize` clamps `run.terror` to 0..5.
  - Start-of-descent effects (Terror 2's −6) happen only in `newRun`, so a migrated run keeps its sanity exactly as saved. The ongoing rules follow the new ladder from the next fight or floor. A migrated run's end card says once: "This descent began before the Terrors; it counts as Terror n."
- **Meta** (`facedown.meta`).
  - `meta.terrors = { [startId]: { won: -1..5, pick: 0..5, carried: 0..5 } }`, plus `meta.carriedAll` (0..5) from the migration below: an expedition with no entry yet (one unlocked later, or added in a later build) is read as `{ won: -1, pick: 0, carried: meta.carriedAll || 0 }`, so a carried Depth reaches expeditions opened after the migration.
  - Locked expeditions show no seals and no tag; their row appears when they open.
  - Open is `min(5, max(won + 1, carried))`. The pure function `Run.metaAfterEnd(meta, { startId, terror, won, act })` returns the new meta, and `recordRunEnd` (ui.js:611-613) calls it.
  - A win sets `won = max(won, terror)`. A loss changes nothing.
  - `'library'` counts as `grandarmy`.
  - `meta.wins` and `meta.unlocked.win` stay, so the Works still opens on any win (`partyOpen`, ui.js:822-828).
- **Migrating `meta.depth`** (once, when `meta.v < 2`, which then becomes 2).
  - `meta.carriedAll = min(5, meta.depth || 0)`. Every expedition open now gets `carried = meta.carriedAll` and `pick = min(meta.depthPick || 0, carried)`. `won` stays −1, so no seal is lit that was not won under the Terrors. A meta with no `depth` (most players) gets `carriedAll = 0` and no note.
  - A one-time note on the starts screen reads: "Your old Depth n carries over: every expedition may set out up to Terror n. Seals are won anew."
  - `meta.depth` and `meta.depthPick` are then deleted.

## 7. Tests (`npm test`: Node, fast, deterministic)

`npm test` runs the explicit list in package.json's `test` script; `terror.test.js` and `curve.test.js` are added to it in the pass that writes them. The honesty tests live in AI.md's single `test/honesty.test.js` (AI.md 7), which takes this file's items below.

**New `test/terror.test.js`:**
1. `TERRORS` has five entries numbered 1..5, with unique ids and one line each.
2. Each Terror changes only its own rule, comparing Terror n with n−1 on the same seed:
   - T1: over 2,000 seeds per floor, exactly one more elite on every floor, never in row 0, never the only camp, shop or event, never the master; when no candidate stands, the added node is linked from row 1 and links to the master; the run's later floors and rewards are unchanged by the horrors' play (AI stream);
   - T2: sanity is 6 lower at the start, a camp rest gives 10, the trader's inn service gives 7 and its card says 7, and a loaded save's sanity is unchanged;
   - T3: every `every` is lowered by 1 (at least 2), each wake is lowered per the table, the Curator, the Restorer and the Mare stay at 1, the Climber's `maxTurns` is 35, and every master's encounter text (`C.bossText`) prints the same numbers as `masterRules` at Terror 0 and 3;
   - T4: `budget()` uses the ×1.1 ratio and +2 cap, the minimum host is raised, and a Floor VI copy has exactly one piece one step higher;
   - T5: an elite and a master each start with exactly 2 `known` notes, never the banner and never a masked piece (Burglars with three faces worn), and an ordinary fight has none; with fewer than two eligible hidden pieces it reveals what it can and does not throw.
3. Stacking: Terror 5 has every effect of Terrors 1-4.
4. `metaAfterEnd`:
   - a win at Terror 2 with the Dig opens Terror 3 for the Dig only, and the Kennel is unchanged;
   - a loss opens nothing;
   - a win at Terror 5 stays at 5;
   - `library` counts as `grandarmy`;
   - the Works still opens on any win.
5. Migration:
   - `{depth: 3, depthPick: 2}` gives every expedition carried 3, pick 2 and won −1, and runs once;
   - a v5 run with `depth: 4` loads as `terror: 4` with its sanity unchanged and plays a fight without error;
   - a save at the current version round-trips; the Terror step is idempotent and gives the same result whether it runs before or after the Ordeals' or Stacking's step;
   - a meta with no `depth` gets `carriedAll` 0 and no note; an expedition unlocked after the migration reads `carriedAll`.
6. Every expedition plays one scripted fight at Terror 5 with no throw, and its doctrine's rule fires.
7. `terrorSet` (the bot's "one Terror alone", section 8): `hasTerror(run, n)` is true only for the listed n; `newRun` ignores it unless `opts.bot` is set, and the UI never passes it.
8. The set-out sheet's rows carry `data-key` "0" to "5" and none of them is in `NUMBERED`; the global `depth-up`/`depth-down` keys are gone from `FIXED_KEYS`; every new tip id (`terrorOpen`, `terrorRun`) is in `TIPS`; How to play has "Going deeper" (string checks on ui.js, as lineup.test.js already does).

**New `test/curve.test.js`:**
- (The skill ladder's monotonicity is AI.md's test 21.)
- `SCALE_S` and `OVER_S` never fall by floor.
- Every `keep` names types that are in its army and holds after raises.
- A master's raised host on Floors III-V meets at least 90% of its budget.
- `hostBudget` labels 'squares' when the squares bind.

**Items for AI.md's `test/honesty.test.js`** (not a second file):
- The AI receives views only, on every path (Terror 5's start reveals, every skill, the sliced job's input).
- `Search.job` returns the same move for two true states that share the same enemy view, given the same seed and a count budget.
- The player's `Deduce` marks are byte-identical with the prior on and off.
- A seeded `Sim.playDescent` at Terror 3, with search skills reached, gives identical results twice.

**Rewrites:**
- run.test.js:214-229 and :308-320;
- army.test.js:19 and :113; :454 becomes "ui.js never names `TERROR`'s numbers";
- lineup.test.js:202-206 (the /Floor VI/ wording moves to T4's line);
- wake.test.js:40-43 and :195-212 move to T3 with the new wake table;
- tools.test.js:160 (the +1 sighting) moves to the Dread reserve, behind a flag that stays off.

**Playwright at 390 px and 1280 px** (AI.md's shared `tools/browser-check.js`, not in `npm test`), with screenshots looked at before a stage is called done:
- the seals, locked and open cards;
- the set-out sheet at open 0, 2 and 5, and its keys (0-5, Up/Down, Enter, Esc);
- the HUD tag and its list;
- the floor card with its Terror lines and AI.md's "How they play here" line;
- the end card's "Terror n opens" line;
- no sideways scroll.

## 8. How the bot and analyze.js measure it
- **Plumbing.**
  - `sim.js` (:263, :330) and `players.js` (:853) take `cfg.terror`, with `cfg.runDepth` kept as an alias.
  - `batch.js` gains `--terror n` and `--terror-only n` (sets `cfg.terrorSet = [n]`, passed to `newRun` with `bot: true`, for "each Terror alone"). The AI's flags (`--horrors legacy|new`, `--skill N`, `--ai-off …`) are AI.md 8's; the earlier `--cfg '{"brain":…}'` is not built.
  - The bot sets out at a Terror the same way a player does: `sim.js` calls `newRun({ terror })`; the bot's map routing already weighs elites, so Crowded Halls needs no bot change.
  - The bot plays against `tools/playbot/ref-ai.js` for its own candidates and playouts (AI.md 8), so the yardstick does not move when the horrors improve.
  - Telemetry per fight (one module, `tools/playbot/telemetry.js`, shared with AI.md) records:
    - the floor, kind, Terror and `f.skill`;
    - S, H, met and bound;
    - relics at the floor's start;
    - horror ms per move (p50 and p95) and deadline truncations;
    - the audit's AI measures.
- **Floor snapshots.**
  - With `cfg.snapshots`, `sim.js` writes the saved run at each floor's start.
  - `batch.js --mode floor --from snaps.json --floor k --runs N` resumes each snapshot with a reseeded `rngState` and plays that floor only.
  - Snapshots are made from Terror 0 descents, once per AI or curve version, with at least 60 entries per floor.
- **analyze.js.**
  - `curve`: by floor, the chance the floor ends a descent (with a 90% interval), fights won by kind, timeouts, met/fielded, sanity lost, fights begun shaken, and skill.
  - `ladder`: Terror 0..5 by expedition, with descents won, mean floor reached, and each Terror's own measure.
  - The AI measures by floor are AI.md 8's `=== horrors ===` block (gate `ai`); there is no separate `aiq`.
  - `--gate curve|ladder|ai` exits non-zero on a failed target. The gates run at bot stages, not in `npm test`.
- **The ladder run.** Terror 0..5 × 7 expeditions × 6 paired seeds, which is 252 descents, plus each Terror alone against Terror 0. Use the smart bot at `{"samples":2,"depth":3,"width":4}`, in background shares (`JOBS`). Recalibrate once at full settings before calling it done.
- **Reading the bot.** The Burglars and the Asylum are judged by fights won, not descents, because the bot cannot use deception or hidden movement well. Gains measured against the naive bot are not evidence on their own, since it is the same AI on both sides; the smart bot is the yardstick.

## 9. The AI pass: what this design relies on (governed by AI.md)
AI.md is the AI design; it governs the scorer's internals, the numbers and the tests. This file relies on these behaviours, all reading only views, and names where each is specified:

1. **The moth reflex** (AI.md 3.3-3.4): the private Lullaby prior (back row 1, a front row behind a lake 0.5, an open front row 0.15, still neighbours, `run.aiMemo.lull`), `VOLUME_WORTH` 30 with the lottery gate, the value of information by rank, the moth's scouting and reserve values, and the probe gate. (This section's earlier constants, a front row of 0.15 only and VOI_K 0.15 from `audit/ai2.js`, were the prototype's; AI.md's are the ones built.)
2. **The Volume's place** (AI.md 3.5): six named layouts on the setup stream (not the run's stream), decoy nests, sentinels and stay costs, the walled masters' layouts, and `run.aiMemo.vols`.
3. **The guard term** (AI.md 3.6), **the clock term with Hunting and Holding** (3.7, 3.9), **free kills and the cautious 7** (3.6-3.7).
4. **Speed and search** (AI.md 3.1, 3.11-3.12): the `ai-fast6.js` port, `Search.job` on the AI's own stream with a playout count, the symmetric leaf that counts the turn-limit share, and the main-thread sliced job.
5. **The skill ladder** (AI.md 2.2), which section 3.1 here relies on.

## 10. The build order for both designs
This is the single build order for this file and AI.md. AI.md's S1-S8 are units of work placed into these passes. Every pass ends the same way: `npm test` passes (new test files added to package.json's list), `npm run build` passes and the bundle opens from file://, screenshots at 390 px and 1280 px of anything visual are looked at, README/HANDOFF lines touched by the pass are updated, then a commit pushed to the session branch and fast-forwarded to `main` (CLAUDE.md). The owner has something playable after P2 (ascensions), P3 (moths), P4 (the Volume) and P6 (a rising curve).

**P1. The Terror frame** (3-4 h; behaviour unchanged).
- *Content and run.* Add `C.TERRORS` (five entries with the old Depth rules mapped 1:1 for this pass only), `C.TERROR`, `Run.terror(run)`, `Run.hasTerror(run, n)` and the bot-only `terrorSet`, and route every `run.depth` read through them (run.js:132, 146, 154, 157, 163, 540, 678, 852, 894, 1574). `newRun({ terror })` reads `opts.depth` when absent. Keep `C.DEPTHS`/`DEPTH_S` as aliases.
- *Saves.* Turn `migrate` into the guarded chain (section 6) and add the field-keyed Terror step in the next free version; `sanitize` clamps `run.terror`. Add `meta.terrors`, `meta.carriedAll`, `meta.v`, `Run.metaAfterEnd` (pure) and the once-only `meta.depth` migration with its starts-screen note; `recordRunEnd` and `startRun` (ui.js:158, 606-613) use them.
- *Screens and art.* Seals in skin.js and skin-preview; the seal row and "Terror n open" tag on each card; the set-out sheet as a modal with fixed `data-key` 0-5, Up/Down, Enter, Esc; remove `depth-up`/`depth-down` and their `[`/`]`; the HUD `.terror-tag` and its list; Rules in force's Terror section; the end-card and title lines; tips `terrorOpen` and `terrorRun`; How to play "Going deeper"; `.depth-*` CSS renamed `.terror-*`.
- *Bot and tests.* `cfg.terror` (alias `runDepth`) in sim.js, players.js:853, batch.js `--terror`/`--terror-only`. Rewrite the old Depth tests (run, army, lineup, wake, tools), and write `terror.test.js` items 1, 4, 5, 7, 8.

**P2. The five Terrors** (2-3 h).
- *Rules.* Replace the mapped rules with section 2: Crowded Halls in `generateMap` before linking, with the added-node fallback; Lean Nights in `newRun`, `restAmount`, `campRest` and the trader's inn (`innAmount`, generated card text); Light Sleepers' wake table and `every − 1` in `masterPlan`, plus `C.bossText` placeholders for the masters' encounter text; The Host Swells' ×1.1 and +2 in `budget`/`hostBudget`, the minimum-host raises and the Floor VI copy raise; Known Faces on elites and masters through `Engine.callOne`'s new filter, with `Run.fightTerrorLines` for the elite's box. Old Depth 4's sighting rule goes behind the off Dread flag (`dreadBonus`); the reserves are defined, switched off.
- *Tests.* `terror.test.js` items 2, 3 and 6 (each Terror alone on one seed, stacking, all seven expeditions at Terror 5 with their doctrines firing).
- *Measure, briefly.* 42 paired descents at Terror 0 and 5 against the old Depth 5 numbers, to catch a Terror that does nothing or breaks a descent; tuning waits for P9.

**P3. The horrors stop throwing moths** (AI.md S1 + S2; 6-8 h).
- *Speed and yardstick (S1).* Port `ai-fast6.js` into ai.js with the Deduce memo keyed by side; freeze `tools/playbot/ref-ai.js` and point both bots at it; add `Engine.hashOf`, the AI stream and setup stream (`f.seed`), `strength` in `VIEW_TOP` with `Engine.shareOfView`; `tools/playbot/telemetry.js` with the `=== horrors ===` block and `--horrors legacy`; AI.md tests 1, 2, 20; record a baseline battery in HANDOFF.
- *Moths and honest values (S2).* `C.AI_SKILL` rows 0-2 (with `name` and `say`), `Run.aiProfile` and `f.skill`; in ai.js `weighBeliefs`, `VOLUME_WORTH` and the lottery gate, VOI, the hard filters, the moth's values, probe gate, screen and late lane, the cautious 7, the player-knowledge model, `hunt`, the flat and full guard; "Show what the horrors believe" shows the weighted guess. AI.md tests 3-6 and 8-11 (in `honesty.test.js` and `horrors.test.js`). Measure the moth rows, the guard and certain kills against the smart bot.

**P4. The Volume moves** (AI.md S3; 4-5 h).
- *Setup.* `AI.chooseHorrorSetup` with `C.HORROR_LAYOUTS` (Keep, Corner, Lake shadow, Open guard, Twin nests, Buried), decoys, roles, stay costs, `g.aiPlan`, `run.aiMemo` with sanitize; the player's default and Shuffle use the library, classic on the first fight of the first descent (`run.firstDescent`).
- *Words and tests.* The end card's "How they played" line and the `volume_moves` tip; AI.md tests 7, 15-17 and 22; measure the placement rows and the elimination rule.

**P5. The horrors play soundly, and the ramp shows** (AI.md S4 plus its floor-card words; 4-5 h).
- *Play.* `seven`, `clock` with the Hunting and Holding phases, `bluff`, `memory` in the prior, `endgame`, `twists`; `C.AI_SKILL` rows 0-9 (search rows inert until P7).
- *Words.* The floor card's "How they play here" line with studs and `say`, the elite's and master's step-sharper line, the `hunting` tip, How to play's "How the horrors play" (studs art in skin.js). AI.md tests 10, 12, 13, 21, 23; measure timeouts, late attacks, the 7 and the ladder at skills 0-2.

**P6. The host curve** (3-4 h plus bot time).
- *Host.* Re-cut `SCALE_S`/`OVER_S` (section 3.2a), `BOSSES[id].keep` with the master raises in `hostList`, the 'squares' label; the held levers built switched off.
- *Yardstick.* Snapshot mode in sim.js and batch.js, analyze `curve` and `--gate curve`, `curve.test.js`; run the first Terror 0 curve (with the P5 horrors) and record it in HANDOFF.

**P7. The search** (AI.md S5 + S6; 6-8 h).
- *Node (S5).* `js/search.js` (`Search.job`, per-ply steps, forced quiet and guard candidates, weighted worlds, honest playouts, common random numbers, halving, `AI.evaluate`, the `when` gates); `Run.enemyThink`, `enemyCommit`, `ev.ai`; load it in index.html and `tools/build-artifact.js`. AI.md tests 3 at skills 4, 7, 9, 18, 19; the ladder test at skills 0-9 and the controlled rows.
- *Browser (S6).* `enemyTurn` split into the sliced job inside the existing pause with the stale-token guard; the hourglass and "The horrors weigh their move."; `tools/ai-bench.html`; `tools/browser-check.js` at 4× throttle on file:// and the bundle. If p95 misses, lower skills 6-7's playouts first; build the Blob worker only if counts would fall below skill 5's row. Screenshots at 390 px.

**P8. Temperaments, planner and the rest of the words** (AI.md S7; 4-5 h).
- *Play.* `C.TEMPERS`, `BOSSES[id].temper`, mirror for the Sleeper and the Mare, the temperament weights, the phase report lines, the planner (`ANSWERS`, `C.ANSWER_LINES`, mod names checked against rules.js and any stacked counts).
- *Words and art.* The temperament plate and glyphs on the rules strip, the `temper` and `think` tips, AI.md tests 14, 24, 25; check that temperaments keep timeouts under target.

**P9. The ladder, tuning and the docs** (with AI.md S8; 4-6 h plus bot time).
- *Measure.* The Terror ladder (Terror 0-5 × 7 expeditions × 6 paired seeds, and each Terror alone with `--terror-only`), the floor-snapshot curve, AI.md 8's AI rows, and the phone check.
- *Tune, in this order.* `C.AI_SKILL` (temperature, then playouts), then `SCALE_S`/`OVER_S`, then `C.TERROR`; switch on held levers, or swap a Terror for a reserve (They Watch Closer uses AI.md's `aiSkill` hook), only where a gate and the swap rule say.
- *Docs.* Remove the `DEPTHS`/`DEPTH_S` aliases; update README, HANDOFF ("Depth 1-5" becomes Terrors; the seed change from the AI stream), ROGUELIKE.md sections 7 and 10, VARIETY.md section 15; report every first-guess number still standing, and every missed gate, to the owner.

## 11. Numeric targets
Smart bot at `{"samples":2,"depth":3,"width":4}`, unless stated otherwise.

**The curve at Terror 0** (floor snapshots, at least 60 entries per floor, all expeditions pooled):

| Measure | I | II | III | IV | V | VI |
|---|---|---|---|---|---|---|
| Chance the floor ends the descent | 12-20% | 15-24% | 18-28% | 22-32% | 26-36% | 30-45% |
| Ordinary fights won | ≥ 95% | ≥ 94% | 92-97% | 90-96% | 88-95% | 85-93% |
| Elites won | 85-93% | 83-92% | 80-90% | 77-88% | 74-86% | 70-84% |
| Masters won | 80-90% | 77-88% | 72-85% | 67-80% | 62-76% | 55-72% |
| Timeouts | ≤ 15% each floor (today 20% overall, 40-46% on the II and IV masters) | | | | | |

- Each floor's chance is at least the previous floor's minus 3 points, and Floor VI's minus Floor I's is at least 15 points.
- Descents won at Terror 0: 10-22% (today 7%).
- No expedition is below 0.4× the median.

**The ladder** (paired seeds, at least 42 descents per Terror):
- Each step cuts descents won by 10-35% relative, or mean floor reached by 0.10-0.40. No step cuts more than 40%.
- At Terror 5 the best expedition wins at least 3%.
- Each Terror alone hits its own band:
  - T1: elites fought +0.6 to +1.0 per descent;
  - T2: fights begun shaken 3-10% on Floors IV-VI, and Rest chosen 40-65%;
  - T3: masters won −6 to −12 points, and woken 75-85%;
  - T4: met/fielded +0.08 to +0.12;
  - T5: elites and masters won −4 to −10 points.
- Doctrines and tracks fire at Terror 5 at 70% or more of their Terror 0 rate.

**The AI and its cost** are AI.md 8's targets, which are the only AI and phone targets (the moth rows, the Volume's placement, the guard, certain kills, the clock, the controlled fights by skill, Node p95 ≤ 120 ms at skills ≤ 4, ≤ 300 ms at skill 7, Chromium at 4× throttle ≤ 1.2 s at skill 7, no main-thread chunk over 50 ms, guard trips ≤ 2% at skills ≤ 5). This file's earlier AI table and worker cost row are withdrawn.

## 12. Risks
- **The new AI makes Floor I too hard.** Skill 0 keeps a high temperature and no search (AI.md 2.2), the held Floor I levers wait, and the 12-20% gate decides; where AI.md's interim gate and this curve pull apart, the curve wins and skill 0 is softened first (AI.md decision 17).
- **The bot is not a human.** Its forward and bait traps were built for the old moth reflex. Recalibrate at full settings, and ask the owner to play Terror 0 and Terror 1 on Floors I-III.
- **Phone cost.** The shipped five Terrors add no skill, so the heaviest shipped fight is the Floor VI master at skill 7 (AI.md: about 250 ms desktop, about 1 s on a phone, sliced inside the pause). If p95 fails, AI.md lowers skills 6-7's playouts first, and only then builds the Blob worker. The reserve They Watch Closer would reach skill 8 and must pass the same phone check before it is swapped in.
- **Stream drift.** The horrors have their own stream (AI.md 3.2), so their play never moves maps or rewards. Seeds still lay out differently from earlier builds (T1, the new constants, the moved setup stream), which HANDOFF says once.
- **Three designs claim save version 6.** The chain and the field-keyed Terror step (section 6) make the order free; the pass that lands second takes the next number.
- **Lean Nights as a grind.** Its band is a ceiling too. If it overshoots, swap the rest clause for Dread.
- **Terror 5 and the Burglars.** Masked pieces are excluded. Watch the Burglars' fights won at Terror 5.
- **Masters losing their identity as they grow.** `keep` plus a test.
- **The AI and the curve stacking into a wall on Floors V-VI.** Tune `C.AI_SKILL` before `SCALE_S`, and re-measure both together.
- **Noise in the samples.** About ±6 points at 60 entries. Add snapshots for Floors V-VI before tuning on them.

## 13. Decisions taken without the owner
1. **The Terror lineup:** Crowded Halls, Lean Nights, Light Sleepers, The Host Swells, Known Faces, in that order. The Vault pair, "They Watch Closer", Dread, an earlier tide, Open Eyes, Thin Pickings, Twin Doctrines, and (once Ordeals land) Harsh Ordeals and A Second Ordeal are reserves, and the swap rule decides at P9.
2. **The horrors' skill rises with the floor at every Terror, and is not itself a Terror.** The owner asked for better play generally.
3. **Unlocking.** A win at Terror n opens Terror n+1 for that expedition only. A loss opens nothing. The grand army's old alias `library` counts as the Grand Army. Any win still opens the Works.
4. **Old Depth carries over** to every expedition as open levels, with no seals lit. The alternative, assigning it to one expedition the player picks, was rejected as extra UI for a one-time event.
5. **Old Depth 4's "+1 on every sighting" is dropped** (Dread, a reserve, limits it to horrors that already cost).
6. **Relics carry no hidden weight in the host's answer.** The owner's no-caps word ("If players want to break the game, they should be allowed") argues against taxing power. It is a last resort that needs his word.
7. **Known Faces never reveals the Lullaby or a disguised piece**, and it applies to elites as well as masters.
8. **The floor card says how sharp the horrors are**, through AI.md's "How they play here" line (studs and the skill's `say`), so the curve is felt and stays rules-first. An elite says it plays a step sharper, a master two.
9. **Sanity at Terror 0 is not re-cut.** A rest taper and a fourth trap on Floors V-VI are held levers.
10. **Floor I is slightly softer** (fight 0.78, boss 0.85), because Floors I and II end most descents today. The Watchman and Curator softenings are held levers.
11. **The search budget is a playout count on its own seeded stream** (AI.md 3.2, 3.12). `guardMs` (400 ms at skills 3-4, 1600 ms from 5) is only a phone safety valve.
12. **No animation on the thinking sign.** AI.md's still hourglass and "The horrors weigh their move." show when a think outlasts the pause by 400 ms; the "consider" plate is not built.
13. **Wax seals** (iron, brass, violet) mark Terrors won on each card. The picker lives in a set-out sheet with keys 0-5, and the global `[`/`]` are removed.
14. **Terror 3 lowers wakes by turns −5 and counts −1** (at least 1). The Curator's and Mare's wakes at 1 stay.
15. **Terror 2's rest cut also applies to the inn event** (12 becomes 7).
16. **A descent saved before the Terrors keeps its number** as a Terror and its saved sanity, and follows the new rules from its next fight or floor.
17. **The new Terrors ship in P2, before the AI passes**, so the owner has them at once. The AI and curve work then retunes against them (section 10).
18. **The masters' own actions** (the audit's finding 8: The Thimblerigger’s Cups for the Lodger, the False-Bottomed Valise for the Moth-Mother) are left for a later content pass. They are not needed for any gate here.

Supporting files are in `docs/design-support/ (some study files were not kept) `: `audit/` (the hooks, `ai2.js`), `ai-fast6.js`, `hsearch.js`, `bsearch.js`, the `runs/` data, and the curve scripts.
19. **One skill table, one stream, one thinking sign, one honesty test file, one telemetry module** for both designs, owned by AI.md (the review of 2 December 2026). `C.BRAIN`, `BRAIN_MS`, `brainTier`, `f.brain`, `Run.enemyMoveAsync`, the Blob worker, the "consider" plate, the `cunning` tip, the `FLOOR_RULES` skill lines, `--cfg brain` and `aiq` are not built.
20. **Masters play two steps above their floor's fights and elites one** (AI.md's ladder), not one tier as this file first proposed.
21. **The save version is shared** with the Ordeals and Stacking designs, through a guarded migrate chain and a Terror step keyed by fields, not by number.
22. **Terror 3 and Terror 5 reach the Ordeals** if they have landed: Ordeals with an `every` come a turn sooner, and Known Faces' two reveals are the "depth 5" reveals that design names. Harsh Ordeals and A Second Ordeal are reserves, not shipped Terrors.
23. **The masters' encounter text prints its numbers from the plan** (`C.bossText`), so Light Sleepers never leaves "Every fifth turn" on a master that now acts every fourth.

## 14. The owner's words after this design was written (1-2 December 2026), which override it

Built 3 December 2026 (saves version 13). The five rules below are in the game, longer floors and the host curve with them. The calibration gates in item 1 are unmeasured: the owner playtests balance.

1. **Calibration.** (Floor VI's part retired, 10 Dec 2026: after the engine rework the late floors are the payoff of a built engine, and the owner chose to keep them so, "we shouldn't punish players for building a good build"; docs/combat-results/BALANCE.md.) "I want the game to be hard obviously but not impossible except for like floor 6, Terror 5 should be really hard." So the curve's targets in section 11 move: at Terror 0, floors I to V are hard but fair and each ends fewer descents than Floor VI by a wide margin; Floor VI is the wall. First-guess gates with the full bot as the skilled player (reduced bot numbers scaled in pass 9): descents won at Terror 0 about 30-40%; chance a floor ends the descent about I 5-8%, II 7-10%, III 8-12%, IV 10-14%, V 12-16%, VI 30-40%; each Terror lowers descents won; Terror 5 about 5-10%.
2. **The AI never cheats** (standing rule; section 4 already keeps it).
3. **A Terror seals the Ordeals** (BOSS_MODIFIERS.md): "Maybe 1 terror can make the ordeals hidden until the fight", and "terrors are additive not replacements". The shipped five become:
   1. Crowded Halls: every floor holds one more elite fight.
   2. Lean Nights: you go down with 6 less sanity, and a rest restores 5 less.
   3. Sealed Ordeals: a master's Ordeal is hidden (its deck shown) until the battle begins, after the lineup is locked.
   4. The Host Swells: the horrors field a tenth more strength, masters included.
   5. Two Ordeals: every master brings a second Ordeal from its deck (or the pool), and under Terror 3 it is sealed too.
   Light Sleepers and Known Faces move to the reserves. Terrors 3 and 5 need the Ordeals built first, so the Ordeals pass comes before the Terror rules.
4. **Longer floors** ("the floors should probably be 1-2 nodes longer per route. Floor 1 can stay shorter"): rows of rooms before the master by floor: I 3, II-III 4, IV-VI 5 (`C.FLOOR_ROWS`), built with the host curve (P6) and tuned with it.
5. **Stacking** (STACKING.md) lands before all of this; every Terror and Ordeal rule declares how it reads counts where it touches relics or abilities.

## 15. The new ladder (owner, 8 December 2026)

The owner: "think of creative alternative terrors to use instead since they feel weak/outdated now." The first five
asked the player for nothing new: one more elite, a smaller purse, a hidden ordeal, a bigger host, a second ordeal.
Each was a number turned up. The new five each change a decision the player makes: how to spend a turn, what to give
up at a stair, where to set up, when a horror is really gone, and how to pace Floor VI. They stay additive (Terror 3
plays the first three), and each is written in `C.TERRORS` with its one printed line. The audit behind the change is
`docs/UNLOCKS_AUDIT.md` section 6.

| n | Terror | What it does | Where |
|---|---|---|---|
| 1 | **The Press** | In every fight the horrors' strongest piece fights with Relentless (after it wins an attack, it attacks again, once a fight); in an elite or master fight their two strongest do. The horrors' own grants already make an elite's or master's strongest Relentless, so there the Press adds the next. The horrors also play Exploitation (once a turn, when one of theirs destroys a piece of yours that was already revealed, another of theirs may step one square; no base rule since 9 Dec 2026). | `Engine.terrorPress` (js/terrors.js), from `Run.beginFight`; Exploitation by `Run.terrorCombat` |
| 2 | **The Tithe** | At each stair down you choose what the house takes: one of your relics, 8 sanity, 40 silver, or a soldier, who sits out the floor below (benched, never lost). A price you cannot pay is not offered; when nothing can be paid, nothing is taken. | `Run.titheOptions`, `Run.payTithe`, the `tithe` screen |
| 3 | **They Remember** | Old Habits (an ordeal) stands in every elite and master fight: a piece of yours set where one of its rank (or a trap, or your Lullaby) stood at the start of your last fight starts face up. A master remembers your last three setups. The set-up you vary is the counter, as the ordeal's own text says. In every fight the horrors may also Probe once (a horror beside a hidden piece of yours learns whether it ranks above, level with or below it, and you learn the same of that horror; no base rule since 9 Dec 2026). | `Run.rememberOrdeal`, `C.TERROR.remember`; the Probe by `Run.terrorCombat` |
| 4 | **The Unquiet Host** | In every fight the first horror to fall rises again, hidden, on their back row; from Floor IV, the first two (`C.TERROR.unquiet`). It rises once the move that felled it has ended. You saw it fall, so your notes keep what it is. | the `unquiet` rule (js/terrors.js), `mods.enemy.terror_unquiet` |
| 5 | **The Vault Keeps Both** | Floor VI keeps both its masters. When the first falls, the second wakes at once with no rest between. A piece that fell to the first cannot be fielded against the second, and both masters' ordeals take their harsh form. | `Run.vaultSecond`, `run.lastFell` |

**Honesty.** Every one of them is public: the line is printed on the expedition picker, How to play lists all five,
and the fight's rules column names the Press and the Unquiet Host when they act. The horrors learn nothing from them
that they could not see.

**The old five are reserves** (`C.TERROR_RESERVES`: Crowded Halls, Lean Nights, Sealed Ordeals, The Host Swells, Two
Ordeals), with the four older ones (Light Sleepers, Known Faces, Dread, Harsh Ordeals). The bots may still name any of
them (`opts.reserves`), so a balance comparison with the old ladder stays possible. A descent saved under the old
ladder keeps its Terror number and plays the new rules from its next fight.

**Fixed with the change** (`docs/UNLOCKS_AUDIT.md` 6.3): a sealed ordeal's Turncoats no longer show in the host column
before the battle; ordeals already met earlier in a descent are not dealt again as a second; the old Terror 5's harsh
forms reach the last floor only; and a lineup screen never lists a soldier the Tithe benched.

**Measuring.** The gates of section 14 item 1 stand for the new five as for the old: the owner playtests. Measured
after the engine rework (10 Dec 2026, `docs/combat-results/BALANCE.md`, The Terrors after the rework): the bot won 3 of
16 descents at Terror 5 against 9 at Terror 0, Floor I ending about four in ten at Terror 5 (one in seven at Terror 0)
and Floor II three of the seven that reached it; the Press, They Remember and the Unquiet Host each cost Floor I 15 to
25 points alone. Nothing was changed.
`node tools/playbot/batch.js --mode descent --terror 5 --runs 40` measures a Terror; `--terror-only n` measures one alone.
