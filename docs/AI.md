# The horrors' new AI: the final design

> Copied into the repository on 2 December 2026 (the design's working files are kept in `docs/design-support/`: `ai-fast6.js`, `hsearch.js`, `bsearch.js`, `audit-ai2.js`, `audit-harness.js`, `STACKING-ARCH.md`, `modreads.txt`; line numbers refer to the commit named here, not to today's code).

Written against the frozen copy at commit ba11ff1 (a frozen copy). Line numbers are that copy's. It draws on the three studies (the AI audit in `design/audit/`, the search study in `design/ai-fast6.js`, `hsearch.js` and `bsearch.js`, and the curve and depth study in `design/floorstats.js` and `design/runs/`) and on three competing designs:
- Design 1, search first;
- Design 2, judgement first: named layers and a skill ladder;
- Design 3, a hybrid tuned for fun: temperaments, a planner and a gated search.

**The spine is Design 2.** It has named layers on a corrected one-ply scorer, a skill ladder held as data, a budget counted in playouts so that every device picks the same move, a main-thread job sliced into the pause the game already has, the AI's own random stream, a layout library whose layouts have names, and a bot yardstick that stays frozen. I chose it because it fixes both of the owner's complaints at every skill level without any search, it can ship in useful pieces, and every knob is a number in a table.

Grafted onto it:
- from Design 1: the honest Perfect-Information Monte Carlo search (common random numbers, a quiet move and a guard move forced in as candidates, successive halving, a symmetric leaf evaluation), the moth's scouting value, the Terror hook by rule flag, and the per-Terror `+1` shape;
- from Design 3: the search gated by situation at the middle skills, temperaments (masters have fixed ones), the phase changes Hunting and Holding, a small planner that answers the player's public relics, the "How they played" line on the end card, and the bench page for a phone.

Section 10 lists every choice made on the owner's behalf.

### The companion design, and who owns which number
This file is built together with `design/TERRORS.md` (the Terrors, the unlocking, the host curve and the saves). A completeness review on 2 December 2026 reconciled the two. Where they touch, each number lives in one place only, and the other file points to it:

| Subject | Owned by | The single source in code |
|---|---|---|
| The horrors' skill by floor, kind and Terror; temperature, noise, layers, search budget, `guardMs` | this file, 2.2 | `C.AI_SKILL`, `Run.aiProfile` |
| The search (`js/search.js`), its stream, the sliced job on the main thread, the hourglass | this file, 3.11-3.12 | `FD.Search`, `Run.enemyThink` |
| The Volume library, the Lullaby prior, `run.aiMemo`, `g.aiPlan` | this file, 3.3-3.5 | `C.HORROR_LAYOUTS`, `AI.weighBeliefs` |
| What the player is told about how the horrors play (rules strip, floor card, studs, coach tips `volume_moves`, `temper`, `think`, `hunting`, How to play "How the horrors play") | this file, 4 | `C.AI_SKILL[k].say` |
| AI targets and phone-cost targets | this file, 8 | `analyze.js --gate ai` |
| The five Terrors, the reserves, unlocking, `meta.terrors`, `terror(run)`/`hasTerror` | TERRORS.md, 2 and 6 | `C.TERRORS`, `C.TERROR` |
| The host curve (`SCALE_S`, `OVER_S`, `BOSSES[id].keep`, the 'squares' label, held levers) | TERRORS.md, 3.2 | `C.SCALE_S`, `C.OVER_S` |
| Save versions and migration | TERRORS.md, 6 | `run.js` `migrate` chain |
| Curve and ladder targets | TERRORS.md, 11 | `analyze.js --gate curve|ladder` |
| **The build order across both files** | TERRORS.md, 10 | |

TERRORS.md's earlier `C.BRAIN` tiers, Blob worker, "consider" plate, `cunning` tip and floor-card lines are withdrawn in favour of this file's ladder, sliced job, hourglass, `think` tip and `say` lines.


## 0. As built (read this first)

The design below was written against an older commit; this section is the record of what is in the code, and its table is **the one table of the AI's numbers and costs**. Line numbers here are today's (re-grepped on 2 December 2026); the line numbers in sections 1-11 are the design commit's.

### Passes built
| Pass (TERRORS.md 10) | Stages (section 9) | State |
|---|---|---|
| **P3 the moths** | S1 speed and yardstick, S2 moths and honest values | **built** (2 Dec 2026) |
| **P4 the Volume moves** | S3 the Volume library | **built** (2 Dec 2026) |
| **P5 sound play** | S4 | **built** (2 Dec 2026) |
| **P7 the search** | S5, S6 | **built** (2 Dec 2026): `js/search.js`, `Run.enemyThink`/`enemyCommit`, the sliced think in ui.js, the hourglass, `tools/ai-bench.html` |
| **P8 temperaments, planner** | S7 | **built** (2 Dec 2026): `C.TEMPERS`, `BOSSES[id].temper`, the mirror, `TEMPER` and `ANSWERS` in ai.js, the phase lines, the end card's line, five glyphs in skin.js |
| P9 tuning | S8 | later (the Terror hook is in as a flag: `Run.aiTerrorBonus` reads `aiSkill`/`aiSkillMasters` from `C.TERRORS` rules in force, and none exists yet) |

### Where it lives
- `js/ai.js`: the Volume library (P4: `SETUP` :123, `STAY` :139, `avoidOfficers` :151, `layoutWeights` :166, `chooseHorrorSetup` :191, `planOf` :367; `chooseSetup` :40 is the classic layout, unchanged), the constant blocks (`VOLUME_WORTH` :432, `LULL` :435, `VOI` :436, `MOTH` :439, `GUARD` :440, `HUNT` :441; P5: `SEVEN` :444, `CLOCK` :448, `BLUFF` :450, `MEMORY` :452, `ENDGAME` :455, `TWIST` :458, `SIGN` :461), the pencil-mark memo keyed by side (`beliefKey` :395), the fight tables of the speed port (`fightTable` :512), the situation (P5: `moversLeft` :577, `twistsDue` :593, `situation` :600, `positionKey` :634), `scoreMoves` :642 (the layers run only when `opts.profile` is given; the roles' stay, `stayCost` :953, only with `opts.plan`; P5's terms inside it: `oneDanger`/`sevenCost` :962-969, the endgame's hunter :986, `bold` :1040), `chooseMove` :1175 (`opts.why` gets the phase, the endgame, the lead and T), `weighBeliefs` :1203 (with `memo`), `asPlayerSees` :1254, `playerKnows` :1261.
- `js/search.js` (P7, `FD.Search`, loaded after ai.js in index.html and so in the bundle): `SEARCH` :29 (its own numbers), `worldFromView` :48, `sampleWorld` :82 (the Lullaby first from p', then the rest from the weighted marks within the army counts; a world must keep every zone, after 30 tries one that keeps the marks alone), `gateOpen` :133 (the `when` gates; the 'volume' gate reads public facts only, `AI.playerKnows`, since the think time shows on the screen), `job` :164 (the resumable think: one ply a unit, `step(ms)`, `result()`; common random numbers; successive halving; the guard), `searchMove` :302. In ai.js (P7): `EVAL` :1217 and `evaluate(s, side)` :1234 (the leaf), the pair cache in `fightTable` (`pairC` :544, a speed-up with no change of result: test 1 still matches the reference to 1e-9), and the guard term recorded on quiet moves (`info.guard`).
- `js/run.js` (P7): `enemyThink` :1370 (an action first, else `Search.job`), `aiStamp` :1389 (a thought made for another position is never played), `enemyCommit` :1391 (`ev.ai` gains `searched`, `cut`, `worlds`, `playouts`, `cands`, `ms`, `oneply`), `enemyMove` :1415 (both at once, no clock guard: Node, the tests, the bots). `run.aiSearchScale` (bot and tests only) multiplies the playouts; 0 plays one ply.
- `js/ui.js` (P7): `THINK` :706 and `horrorsThink` :707 (the think stepped in 10 ms slices with `setTimeout(0)` between, from the moment your move is handled; played when both it and the old pause are done; a stale token drops it), `enemyTurn` :733 (commits, or thinks again with a 1.6 s guard if the position moved, which it never should). `js/skin.js` `I['think']` :787 (the still hourglass, `--sk-think`, 10x12, iron caps and the horrors' violet sand; in `tools/skin-preview.html` with every image).
- **P8 (temperaments and the planner).** `js/ai.js`: `temperSetup` :371 (called at the end of `chooseHorrorSetup` :191, after every other draw: hungry's lane and its head, cunning's bait), `planOf` :421 (keeps `lane`, turns the bait's square into `bait`, the horrors' own id), `TEMPER` :525, `ANSWERS` :538, `answersHeld` :553 and `answersOf` :564 (the planner, from `view.mods` and `view.uses` with `Engine.copies`); inside `scoreMoves` :777 the temperament and the planner are read at :797 (`tmp`, `ans`, `pressT`), the lane and the home rows in `positional`, `voiK` :1015, `killK` :1017, `guardK` :1081, `baitStep` :1222, and the attack terms (patient's crossed piece, cunning's strike, the planner's strike and face charge, searching's wait); `weighBeliefs` :1457 (the still-friend weight against the False-Bottomed Valise). `js/content.js`: `BOSS_TEMPER` :1001 (each master's), layers `temper` from row 0 and `answers` from row 2 :1757, `TEMPERS` :1803, `TEMPER_MEMO` :1813, `TEMPER_MIRROR` :1817, `MIRROR` :1818, `TEMPER_PHASE` :1820, `ANSWER_LINES` :1823, `temperSay` :1837. `js/run.js`: `sanitizeMemo` :119 (`tempers`), `sanitizePlan` :131 (`temper`, `mirror`, `lane`, `bait`, `told`, `answered`), `lockLineup` :952, `rememberTemper` :1006, `aiTemper` :1016 (the draw, kept on the fight as `f.temper`), `enemyCommit` :1441 (the phase line once a fight, `g.aiPlan.answered`, `ev.ai.temper`), `endFight` :1523 (`summary.temper`, `mirror`, `answered`), `quickFight` :2256. `js/ui.js`: `TIPS` (`volume_moves`, `temper`, `think`, `hunting`) :59 and the Tips page's "The horrors" group :98, the phase line in the report :860, Fight rules' temperament line :1611, `temperGlyph` :2211 and the end card's `endHow` :2214, How to play's two new items. `js/skin.js` :798 `--sk-temper-hungry`, `-patient`, `-cunning`, `-searching`, `-mirror` (16x16, shown in `tools/skin-preview.html`). `test/tempers.test.js`.
- `js/content.js`: `AI_FLOOR`, `AI_KIND`, `AI_QUICK` :1751, `SEARCH` :1760 (the search budgets, read by `js/search.js` since P7), `AI_SKILL` rows 0-9 :1761, `AI_MASTER_SAY` :1788, `HORROR_LAYOUTS` :1794, `aiSkillOf` :1808, `aiProfileOf` :1814, `aiSay(skill, kind)` :1820, `aiFloorSay(act)` :1825.
- `js/run.js`: `sanitizeMemo` :119 and `sanitizePlan` :130 (keeps `hist`), `lockLineup` :943, `playerSetup` :981, `memoOf`/`remember`/`rememberLull` :989-1001 (`run.aiMemo`), `reshuffle` :1021, `aiRng` :1333, `aiSkill` :1340, `aiTerrorBonus` :1350, `aiProfile` :1357, `enemyMove` :1364 (`ev.ai`; the plan reaches the AI as `opts.plan`, the remembered Lullaby squares as `opts.memo`; each position they make is counted in `g.aiPlan.hist`), `aiMemoLull` :1391, `rememberPosition` :1395, `enemyBeliefs` :1404, `endFight` :1423, `quickFight` :2153.
- `js/ui.js`: the floor card's line (`.floor-ai`) :1425; Fight rules' line (`.rif-ai`, with a master's own) :1566; the end card's "How they played." line :2157; How to play's "How the horrors play" :2635.
- `js/engine.js`: `fightHalf`, `posRulesHeld`, `fightPair` (fightOpts split in two so the AI can keep halves), `shareOfView`, `hashOf`, `strength` in `VIEW_TOP`.
- `tools/playbot/ref-ai.js` (the frozen yardstick both bots play), `tools/playbot/telemetry.js` (the `=== horrors ===` block, with the placement rows and, from P5, the attack rate when behind early and late, the phases, endgame moves and what the 7 died to), `tools/browser-check.js` (with the floor card from P5), `test/fixtures/ai-ref.js` (ai.js as it was at f23b80c, for test 1), `test/ai-kit.js`, `test/ai-fast.test.js`, `test/honesty.test.js`, `test/horrors.test.js`, `test/setup.test.js` (P4), `test/sound.test.js` (P5).

### The one table: the horrors' numbers (first guesses unless marked "design")
| Block | Number | Value | What it does |
|---|---|---|---|
| skill | `AI_FLOOR` / `AI_KIND` / `AI_KIND_FIRST` | I-VI 0-5; fight 0, elite 1, master 2 (Floor I: elite 0, master 1; docs/combat-results/BALANCE.md) | design: `skill = floor + kind + Terror hook`, clamped 0-9 |
| skill | `AI_QUICK` | 4 | design: a quick fight (a preset) |
| row 0 (Wary) | temp / noise / probe margin / 7's loss | 0.45 / 0.35 / 0.6 / 1.6 | design; layers base, moth, guardFlat |
| row 1 (Watchful) | temp / noise / probe margin / 7's loss | 0.40 / 0.30 / 0.45 / 1.6 | design (margin between rows 0 and 2); adds guard, hunt |
| row 2 (Shrewd) | temp / noise / probe margin / 7's loss | 0.35 / 0.25 / 0.3 / 2.0 | design; adds `seven`, `clock`, `twists` (`twists` acts only where the view has a master's twists or wake) |
| row 3 (Cunning) | temp / noise | 0.30 / 0.20 | design; adds `bluff`, `memory` |
| rows 1-3, combat rules (`combat`) | the layer added / the search: when / playouts / min worlds / plies / width / halving / playTemp / guardMs | `endgame` / volume, endgame (row 3: attacks, volume, endgame) / 8 / 2 / 3 / 3 / no / 0.3 / 400 | **measured** 9 Dec 2026 (HANDOFF.md, "The horrors look ahead from Floor II"): without the Probe and Exploitation the smart bot won 56 of 80 Floor II fights at skill 1; with these 40, at skill 4 45; Floor IV 24 to 22 of 40. Only where the fight plays the combat rules (`AI.profileFor`); classic play keeps the rows as they were |
| row 4 (Seasoned) | temp / noise | 0.25 / 0.15 | design; adds `endgame` |
| rows 5-9 (Keen, Cold, Relentless, Merciless, Dreadful) | temp / noise | 0.20, 0.15, 0.10, 0.08, 0.05 / 0.10, 0.05, 0, 0, 0 | design; every layer (probe margin 0.3 and the 7's loss 2.0 from row 2 on) |
| search (P7) | rows 3 / 4 / 5 / 6 / 7 / 8 / 9: when / playouts / min worlds / plies / width / halving / playTemp / guardMs | attacks / 8 / 2 / 3 / 3 / no / 0.3 / 400; attacks, volume, endgame / 12 / 2 / 3 / 4 / no / 0.25 / 400; all / 16 / 2 / 3 / 4 / no / 0.25 / 1600; all / 20 / 3 / 3 / 5 / yes / 0.25 / 1600; all / 24 / 3 / 3 / 6 / yes / 0.2 / 1600; all / 28 / 3 / 3 / 6 / yes / 0.2 / 1600; all / 32 / 4 / 3 / 6 / yes / 0.2 / 1600 | **measured**: the design's counts (12-96 playouts, 4-6 plies, width up to 10) cost 0.5-0.8 s median and 1.7-2.7 s p95 a move in Node at skills 7-9; cut about four times (section 3.12's "lower the counts first") |
| search (P7) | `SEARCH.oneply` / `tempK` | 0.25 / 0.5 | design: a candidate's value is its mean over worlds + 0.25 x its one-ply score, chosen at temp x 0.5 |
| search (P7) | `batch` / `keep` / `minCut` | 2 / 2 / 2 | design: halving gives every survivor 2 more worlds a round, down to 2 candidates; a guard trip keeps the partial result when every survivor has 2 worlds |
| search (P7) | gates: `volNear` / `volMass` / `endT` / `endMovers` / `top` | 3 / 0.3 / 15 / 10 / 3 | design; `volMass` (review fixes): the 'volume' gate opens when the other side's honest marks give the pieces within `volNear` of a mover of theirs at least this chance of being the Volume (public facts only, since think time shows; 0.3 keeps the old gate's open rate, 67 of 300 recorded positions at skill 4) |
| search (P7) | candidates | the top `width` one-ply moves (refused ones never), plus the best quiet move, the best guarding move (largest `info.guard`) and the one-ply choice | design, but for the one-ply choice (first guess: so the move the search replaces is always weighed) |
| search (P7) | `attempts` | 30 | first guess: tries at a world that keeps every zone before one that keeps the marks alone |
| leaf (P7) | `EVAL` win / draw (for the horrors) / hidden officer 5+ / Volume danger within 2 (or a clear run) / pressure / clock from T / clock weight / a master woken in the look-ahead | 100 / 60 / 0.3 / 2.5 ÷ d (1.25 for a run) / 0.6 ÷ (1 + d) / 20 / 40 x (share - share) x (1 - T/20) / 4 x the turns left's share | design for win, draw, officer and clock; the Volume terms are the bot's (2.5 ÷ d, 0.6 ÷ (1 + d)); the wake's 4 is a first guess; a moth is worth `MOTH.base` + `perHidden` as in the scorer |
| think (P7) | `THINK.slice` / `show` / `guard` (ui.js) | 10 ms / 400 ms past the pause / 1.6 s | design |
| elite | temp | row's less 0.05 | design |
| Volume | `VOLUME_WORTH` | 30 | design: a capture's worth, unless the marks are sure (1000 then) |
| prior | back / front behind water / open front / corner | 1.0 / 0.5 / 0.15 / ×0.8 | design |
| prior | still friends | +0.25 each, at most ×1.75; off against the Asylum | design |
| late lane | τ(turn) | 0.25 − 0.13·min(1, turn/45) | design |
| lottery gate | share | 0.6 | design: a Volume chance that is more than 60% of an attack's good side needs τ |
| pull | toward a likely Lullaby | 0.8 (reference 2.2) | design |
| VOI | k / near my 6, 7 or Volume / moved | 0.5 / +0.5 / +0.3 | design |
| moth | base / per hidden piece (of 10) / the kept moth | 1.6 / 0.8 / 1.4 | design |
| moth | reserve freed when a Lullaby candidate reaches | 0.6 | design |
| moth | screen / its reach / stay before turn / stay | 1.0 / 4 / 30 / 0.6 | design |
| moth | a gated probe falls below the best quiet move by | 1.0 | first guess |
| guard | flat / near / k / K floor | 0.8 / 3 / 0.5 / 0.15 | design |
| hunt | danger on a hidden piece | 0.45 + 0.40·knownness | design |
| hunt | sure kill bonus / when danger under | **1.5** / 0.3 | design said 0.5: at temp 0.35-0.45 among some thirty moves a 0.5 lead was taken too seldom |
| filters | taken off a refused attack | 1000 | the softmax still picks the least bad when every move is refused |
| library | weights, Floors I-VI | Keep 0.30 → 0.15; Corner 0.16; Lake shadow 0.22; Open guard 0.10; Twin nests 0.15; Buried 0.10 | design, Corner 0.20 → 0.16 and Lake 0.20 → 0.22 to keep every corner square ≤ 15% |
| library | gates | skill 0: Keep, Corner, Lake only; Open, Twin, Buried from skill 1; Twin 2+ traps; Buried Floor IV+ | design; a wall master (Curator, Lodger) draws Buried, Corner, Lake only |
| library | traps beside the Volume, by layout | Keep 0.35, Corner 0.45, Lake 0.45 (×0.5 against the Pilot’s Sounding Lead); Twin and Buried always; Open never; a wall master always | first guess (the design always set them): the only way the "trap beside" row (35-60%) can hold |
| library | Lake shadow squares | a front-row square whose column has water between the zones; water directly ahead ×1.5 | the design's "lake directly ahead" exists on 8 of 18 boards; this has one on all 18 |
| memory | last two fights' layouts / Volume column within one of the last | ×0.4 / ×0.3 | design |
| answers | your 3+ moths: Buried, Corner / no 3s: Twin / the Dig's tunnels: Lake shadow | ×1.5 / ×1.5 / ×0.5 | design; the Dig's is new (public doctrine) |
| nests | a decoy nest's distance from the Volume | ≥ 3 columns | design |
| nests | decoys in Keep, Corner and Buried | from skill 0 (`SETUP.decoyFrom`) | first guess: without it the elimination rule found the Volume first in 53% of Floor I fights at turn 20; with it 18% |
| roles | sentinels by skill 0 / 1-3 / 4+ | 1 / 2 / 3, beside a nest or the Volume in turn (a nest first), never the 7 or a trap | design (the turn order is new) |
| roles | kept moth | one, from skill 1 (the screen's stay applies to it even with more moths left) | design |
| stay | sentinel / decoy | 1.5 / 3.0; 0 once it has moved or been shown, a piece of yours that may move is within 2, or from turn 40 | design (Hunting, Holding and the endgame are P5: `opts.phase`) |
| lanes | a front-row lane covered by a moth | 0.3 (classic 0.6) | design |
| seven (P5) | danger bar / price / the revealed 7's threat weight / its press once the 1s fall | p(beats the 7) ≥ 0.10 / p × 11 / 1.0 (others 0.85) / AGGRESSION ×2 | design; "p(1)" is read as the chance the piece beats the 7 by the fight table (Underdogs, ties, every public rule), not the chance it is a 1 |
| clock (P5) | press: behind with T under / AGGRESSION / a good attack / lead | 15 / ×(1 + (15 − T)/10) / its EV ×(that − 1) more / +20 × Δlead | design; the hide cost halved and the probe gate off while pressing |
| clock (P5) | press: losses cut / a fight that loses ground | to 0.5 at the limit / its lead loss ×0.25 | first guess: behind, the fight is lost as it stands |
| clock (P5) | Holding: ahead with T under / loss terms / a quiet step home (within 2 of the Volume) | 20 / ×1.5 / +0.3 | design |
| clock (P5) | Hunting: candidates likelier than / at most / holding together / pull | 0.15 / 3 / 0.6 of the Lullaby's chance / ×1.5 | design, but for the mass: without it the opening's back row counted as Hunting |
| clock (P5) | even shares / a timer master | the horrors' lead (a draw is the player's loss) / always ahead, guard ×2 | design (the draw reading is new) |
| clock (P5) | the other side's Walking Engines | strike nothing on the turn they rest (even turns) | answers a public doctrine |
| bluff (P5) | feint guards / a bold cheap piece / the hidden 7's cover | the guard term ×0.6 at each decoy nest still hidden / +0.15 a square toward a revealed mover worth ≤5, worth ≤2.5, read at ≥1.5 bits / 2.5 while a 1 may be hidden | design ("once a fight per piece" is not kept: the step stops beside the prey) |
| memory (P5) | a remembered square / one beside it / at most | +0.5 / +0.25 / ×2 | first guess (the design gave no numbers); only squares their view showed, every board of the descent |
| endgame (P5) | from / hunter / per square closed / a trade / a position made twice | ≤5 movers a side, or turn 40 / the cheapest mover that beats the likeliest candidate's kinds above 0.1, a 3 if p(trap) ≥ 0.25 / 0.4 / +10 × Δlead / −0.5 | design (the hunter's path is a walk round water and their pieces; the "or its path" trap test is not built) |
| endgame, combat rules (`ENDGAME`) | the hunter alone from skill 1 / its walk / the hunter / the first guard / the escort / a quiet round / End turn | a candidate at p ≥ 0.9, pressure's group of two (stage 3) or turn 40 (the trade rule stays at skill 4) / passes a piece of theirs at +2, +4 × the chance it loses to it / the lowest walk cost + 3 × the chance it may fail / an attack worth 0.4 × 3 × the chance it stands there / under two actions, the free mover likeliest to beat that guard (or a second hunter) at 0.75 of the step / the step × (1 + 0.1 × pressure's quiet count), at most ×3 / not while a move of the hunter's or escort's closes in | docs/ENDGAME_AUDIT.md 9-11 (measured there); classic play keeps the row above |
| objectives (`OBJ`, combat rules) | Breach: a piece of yours on their back row / their open back-row squares / an arrival / a row nearer / Rout: a stroke that breaks you / one that breaks them alone / below the line / the search's leaf | +40 × the chance it is removed / −12 × the arrival weight (steps 1, 2, 3: 1, 0.5, 0.2; a clear line a kind can run; 0.5 for a run along its row into a clear column, or down a line one piece of theirs blocks × the chance it beats that piece; a square one of theirs holds, × the chance the arriver beats it) × what no mover beside it could beat, read again for the lines a move opens or closes / +25 × the chance none of yours removes it / +0.15 in the last three rows / a win (sure: as the Volume, 1000; else +40 × the chance) / −40 × the chance, and a mover's exposure −40 × its removal chance / a mover ×(1 + 0.5 / (gap − 1)) / a piece standing unanswerable on the row ±30 (±10 the turn it arrives), ±3 × (1/gap) | first guess; tested in test/ai-endgame.test.js |
| the Volume's shield (`SHIELD`, combat rules, the horrors' own setup) | a raid's moves / mends / redraws | 2 (3 with the Hobnailed Boots and a Forward!) / 6 / 6 | measured: a first-turn raid could take the Volume in 40 of 240 setups (Floors I-VI, 40 each) before it, 4 after |
| the Volume's defence (`VGUARD`, combat rules, from skill 1) | the player model's floor / a raider's prep / the approach / the race / its depth / a turn further / the keeper: its weight / a known raider / its walk / the answer's span / a turn further / the chase | 0.35 / 0.5 / ×0.4 / ×0.3 / 3 turns / ×0.5 / ×0.3 / shown or marked one kind at 0.8 / 2 to 6 turns / 2 turns late in full / ×0.7 / a nearer one chased, 4 turns off in full | first guess, then measured (HANDOFF.md); heavier weights left the horrors passive |
| the read of your habits (`HABIT`, combat rules, every skill; skill 0 at half) | a kill / full activity / a menace / the counter's step / its wait / a wall's step / the rest's fear / a known piece / the share read from / a swarm from / to full over / the officers' pull to small prey / the hunted / a hunter / its step | as 2 moves / 4 / p(6 or 7) × activity ≥ 0.5 / 0.35 a square × the menace / 2 squares off where your piece beats it striking / 0.25 / danger ×(1 + 0.6 × the menace) / fallen, shown or marked one kind at 0.8, not a runner / 6 moves of their work / a share of 0.1 / 0.2 more / prey ×(1 + σ × p(1 to 3)) / your 2 busiest in their half at p(1 to 3) ≥ 0.6, not a likely runner / the nearest officer taking it at ≥ 0.7, one each / 0.4 a square × σ × p(1 to 3) | measured on the bot's play styles: plain play about even, a hard swarm won 37 → 30 of 40 (HANDOFF.md) |
| the doubt of a face from the start (`DISGUISE`, every skill; js/ai.js `faceDoubt`) | a face's lie / with the Plaster Mask, for each pair of faces past the free disguises / at most | 0.85 × the free disguises, shared over the faces / 0.5 / 0.95 | measured on the bot's disguised Volume: calibration and fights (HANDOFF.md) |
| the 1's worth while your 7 lives (`ONE_WORTH`, combat rules; js/ai.js `makeValuer`, the search's `worthIn`) | the worth | 6 (4 under the classic rules) | measured (HANDOFF.md) |
| twists (P5) | before its own shuffle / a mend within / a piece a twist named / a loss that wakes it / a kill that wakes the Mourner | cover 0 and +0.3 for a known piece / 2 moves: losses ×0.8 / +0.4 at EV ≥ 0 / ×0.7 / +0.5 × the chance of killing a mover | design for the first three; the wake terms are new |
| signatures (P5) | the Jemmy spent / a strapped piece / the Kennel's waiting pieces | cover ×0.85 off the back row / guards nothing / count as movers left | answers public signatures |
| temper (P8) | draw, Floors I-VI (ordinary fights and elites) | hungry 0.40, 0.30, 0.26, 0.24, 0.22, 0.20; patient 0.40, 0.30, 0.26, 0.24, 0.24, 0.24; searching 0.20, 0.26, 0.24, 0.24, 0.24, 0.24 (from skill 1); cunning 0, 0.14, 0.24, 0.28, 0.30, 0.32 (from skill 2) | first guess, shaped by the design ("Floor I is mostly Hungry and Patient"; the skill gates are the design's) |
| temper (P8) | the last two of the descent / the Asylum | ×0.4 / searching ×1.5 | design (the Asylum's is the planner's "Searching more likely") |
| temper (P8) | hungry: the lane's AGGRESSION / an officer (4, 5 or 6) a row down it | ×1.4 / +0.3 | design; the lane is drawn at setup among the lanes, the first already headed by an officer or whose head can trade places with a free officer (never a role's square) |
| temper (P8) | patient: more than `rows` from home / until fewer than `late` turns / an attack on a piece on their half / presses from | 3 rows: −0.3 / 25 / its gain ×1.3 / T < 20 (the clock's 15) | design for the first and third; `late` and the earlier press are first guesses, against the design's own risk 2 (the horrors turn passive) |
| temper (P8) | cunning: the bait in front of a hidden 6 or 7 / the 6 or 7 striking where the bait fell | +0.5 / +2 × its chance not to lose | design; the bait is a 4 or 5 set at the front row with a 6 or 7 behind it when the rows allow; off against the Lantern |
| temper (P8) | searching: a cheap piece's (worth ≤ 3, not a moth) fight teaches / a moth's probe or an officer's strike at a hidden piece | ×1.5 / −0.6 | design for the first; "moths only as hunters or strikers" and "officers wait for knowledge" as one charge, a first guess |
| answers (P8) | The Thimblerigger’s Cups / the Informer’s Letters (a use left) | what a fight teaches ×0.6 a copy (to 4); a certain kill of a shown piece +1 | design (the stacked count: more copies, ×0.6^n) |
| answers (P8) | The Wreckers’ False Light / disguises (`masks`) | an officer's strike at a doubted start face, with a moth or seer of theirs within 3 of it: −1.0 | design |
| answers (P8) | the Lantern / Steel (unspent) / the Shaft (unspent, their Volume beside water) | the guard term ×1.3 and cunning's bait off / ×1.15 / ×1.3 | design for the Lantern; Steel and the Shaft are new (the expeditions' signatures) |
| answers (P8) | The False-Bottomed Valise (a trade left) | the still-friend weight ×0.8; no pull closer than 3 squares to a likely Lullaby | design |
| answers (P8) | the Asylum (`unreadable`) | what a fight teaches ×1.4 | design |
| answers (P8) | The Draft Wheel / Overhaul (unspent) | a kill of a 1 or 2 ×0.6 (×0.85 more a further copy, to 4) / of a machine ×0.8 | design for the Draft Wheel; Overhaul is new |

### Costs (measured 2 Dec 2026)
| Measure | Value | Target |
|---|---|---|
| `scoreMoves`, 100 recorded and stress views, Node | 1.4 ms fast port, 4.8 ms reference (×3.4) | |
| a horror move in Node (`Run.enemyMove`, skills 0-2, Floors I-VI) | median 1.1 ms, p95 4-9 ms | p95 ≤ 120 ms |
| `chooseMove` with P5's layers, 200 recorded and stress views, Node, skills 0 / 2 / 4 / 7 / 9 | median 1.0 / 1.1 / 1.1 / 0.9 / 1.1 ms; p95 3.6 / 3.6 / 4.5 / 3.0 / 3.7 ms | |
| a horror move in Chromium (a Floor VI master, `tools/browser-check.js`), before the search | p95 14 ms; at 4× CPU throttle p95 15 ms | |
| **the search (P7)**, `Search.searchMove` forced on, 30 recorded views, Node, skills 5 / 7 / 9 | median 82 / 98 / 139 ms; p95 214 / 362 / 494 ms | ≤ 300 at 7, ≤ 450 at 9: **missed in Node** on the heaviest recorded views (early positions with many pieces) |
| the search in a fight, the smart bot's Floor VI masters (skill 7), Node | median 112 ms, p95 188 ms, 0 cut | |
| the think in Chromium, a Floor VI master's fight as the game slices it (`tools/browser-check.js`), skill 7 / 9 | unthrottled p95 108 / 127 ms; **at 4× throttle p95 451 / 808 ms**, max 451 / 808; 0 cut in 80 thinks; longest slice 11-15 ms unthrottled, 19-22 ms at 4× | ≤ 1.2 s / ≤ 1.6 s at 4×; ≤ 50 ms a slice: **met** (the bundle: 4× p95 425 / 522 ms, slices ≤ 31 ms) |

### Measured behaviour
See HANDOFF.md, "AI pass, moths stage", for the batch: the moth rows, the guard and free kills against the frozen smart bot, new horrors against `--horrors legacy` on the same seeds. The placement rows of P4 are in HANDOFF.md, "AI pass, volume stage" (2,000 setups a board in `test/setup.test.js`; the elimination rule and consecutive fights from the smart bot). P5's rows (timeouts, the 7, the late attack rate, masters, the ladder at skills 0-5) are in HANDOFF.md, "AI pass, sound stage". P8's (each temperament's timeouts and wins, ordinary fights on Floors II-VI and masters on Floors I-VI, against the search-stage build on the same seeds) are in HANDOFF.md, "AI pass, tempers stage". P7's (the search against the naive player and, on 32 Floor VI fights, against the smart bot with `--search 0` on the same seeds: timeouts 66% to 44%, the moth, guard and placement rows unchanged) are in HANDOFF.md, "AI pass, search stage".

### Differences from the design, and why
- **No profile plays the reference scorer exactly** (not "skill 4 without search"): every existing test and the bots' yardstick keep their meaning, and test 1 checks it move by move. The game always passes a profile.
- **The fast port keeps the engine's own halves** (`Engine.fightHalf`, `fightPair`) and interns them by content, instead of the prototype's copy of `steadyOf`: stacking since added counts, tie claims, Hold the line and Barnacled to `steadyOf`, and a copy would drift. With the Netmender’s Pincers held the whole fight is built by `fightOpts`, as before.
- **A kept fight table answers for its own key** (`RESG`): a table is kept across calls by both sides' mods and counters, and a half by its content (quirks, steadiness, ties, flags, an ordeal's ranks) and its combat marks (Blooded's wins, Battle Rhythm's streak, the catalog's marks). Where a growth rule is held (a catalog relic's rank that reads the turn, what a side knows or who stands where: `Engine.fightPair`'s growth) or the Perfect Reading, the board joins the key (the turn, each piece's square, life and what shows of it), so a table from another board is never read (test/ai-fast.test.js 2b). `AI.resetCaches` clears the tables and the marks' memo for a harness; the bots' simulator clears its yardstick's (`tools/playbot/ref-ai.js`) as each fight begins, which kept the same tables by the mods alone, so a batch's results had hung on which worker played which seed.
- **The telemetry's guard and kill rows are defined honestly for this board**: a turn counts as unguarded only when the Volume has an open square beside it (traps and water guard too), and a "free kill" is a sure kill of a revealed piece on a square no player piece that may move stands beside (the design's "certain kills" counted baits as well).
- **Answers to the expeditions** (signatures, field sizes, tracks) come through the public view only: their tie and rank rules are in every fight the scorer weighs (`fightOpts` reads `view.mods`), the Asylum turns the still-friend prior off, and the player model reads the public army counts (the Kennel's waiting pieces enter its counts as they enter). Answering a relic or doctrine by plan is P8.
- **The Volume library** (P4): the design's six layouts, with three changes measured against its own targets. (1) A layout's traps stand beside its Volume by a chance (Keep 0.35, Corner and Lake 0.45), not always: with the table as written, a trap stood beside the Volume in about 90% of setups, against the target's 35-60%. (2) The Lake shadow is any front-row square with water ahead in its column (×1.5 when directly ahead): "a lake directly ahead" of the horrors' front row exists on 8 of the 18 boards. (3) Keep, Corner and Buried also keep a decoy (a still 1, 2 or 3 three columns off, a Keep's second trap beside it) from skill 0, and the sentinels are dealt in turn beside a nest and the Volume: without that the elimination rule found the Volume first at turn 20 in 41-53% of fights. The design's "aim" (three still hidden pieces on the back row at turn 20) is not measured separately: the elimination rule is its test.
- **`g.aiPlan` holds `{ tpl, volume, roles: {id: 'sentinel' | 'decoy' | 'reserve'}, nests }`**; the design's `lane`, `temper`, `hist` and `bold` come with the passes that read them (P5, P8). `run.aiMemo = { v: 1, vols: [{floor, board, tpl, r, c}] (last 4), lull: [{board, r, c}] (last 6) }`; `tempers` comes with P8. The player's own default and Shuffle draw with skill 1's gates and no memory; the bot's `--horrors legacy` keeps the classic layout on both sides, so an A/B measures the build before the library.
- **Not built from S3**: the `volume_moves` coach tip (no coach in play: the owner's "little on the screen" rule); How to play's "How the horrors play" says it instead. The end card's "How they played." line is built (one line, after the fight). The Lullaby squares remembered (`run.aiMemo.lull`) are recorded but not read: `memory` in the prior is P5.
- **"How they play here"** is one line in Fight rules (T) (`C.aiSay(skill, kind)`, a master adding "This master knows its own twists."), one line on each floor's card (`C.aiFloorSay(act)`: the ordinary fights' line and "Elites play a step sharper, the master two steps.", on Floor I "Elites play the same, the master a step sharper."), and How to play's "How the horrors play" section; nothing new on the fight screen (the owner's "little on the screen" rule over section 4's studs and plates, which wait for their passes and may not be built at all; the `hunting` tip is not built, there being no coach in play).
- **Sound play (P5)** follows 3.7-3.8 with these readings, each measured or forced by the board:
  - *Behind and ahead.* A drawn fight is the player's loss, so even shares count as the horrors' lead (the design's "behind: share_me ≤ share_opp" would have them press for a draw they already hold).
  - *Hunting* needs its few candidates to hold 0.6 of the Lullaby's chance between them: at the opening the prior can lift two or three back-row pieces over 0.15, which is not a narrowed hunt.
  - *Holding* is the ahead terms with T under 20 only (the design's "Ahead:" had no bound, which would make the horrors passive all fight); a timer master is always ahead.
  - *Pressing* also cuts the loss price (to half at the limit) and counts a fight that loses ground at a quarter: behind, the fight is lost as it stands. Measured, these move little: most late positions behind have no attack that is not refused as hopeless (a known stronger piece), so the late attack rate stays low (HANDOFF, sound stage).
  - *The 7's danger* is the chance the piece beats the 7 by the fight table, so Underdogs, the Hymn's fused rank, ties and every public rule are in it; it is also used for the quiet step beside a hidden piece. Walking Engines do not touch it.
  - *Bluff's bold piece* has no "once a fight": its pull stops once it stands beside the prey.
  - *Memory* weighs a remembered square +0.5 and one beside it +0.25, at most ×2 (the design gave no numbers), from any board of the descent: the boards share their back rows.
  - *The endgame's* hunter walks round water and the other side's pieces; its own pieces are taken to stand aside in time, but for those that never move (under the combat rules, `walkWalls`: its Volume, and its traps while they cannot step), which are walls (7 December 2026: an escort's walk through its own Volume held a Watch master fight to its 199-round bound; docs/ENDGAME_AUDIT.md 12). The repetition count (`g.aiPlan.hist`, positions after each horror move, at most 120 kept) is the horrors' own and in no view.
  - *Twists* also read the wake: when one more fall would wake the master, a loss of that kind costs ×0.7 (every burst helps the horrors), and when one more of your movers would wake the Mourner a kill is worth +0.5 more. A turn-trigger wake is not weighed (it comes whatever anyone does).
  - *Signatures and stacked relics.* The horrors hold none of the signatures and answer them from the view: the Works' engines strike nothing on their resting turn; a piece strapped by the Restraint guards nothing (`heldTill`, public); once the Jemmy is spent one of their hidden pieces off the back row is known and they cannot tell which, so each keeps a little less cover; the Kennel's waiting pieces count as movers it has left. Every other signature (Steel, the Shaft, the Hymn, the Whistle, Overhaul) and every stacked relic reaches them only through the engine's own fights, moves and marks, which read counts through `Engine.copies`; no P5 term reads a relic directly.
- **The search budgets** of rows 3-9 were held as data through P5 (test 21 checks the one-ply move is the same with them taken out); since P7 `js/search.js` reads them. A quick fight plays skill 4 (the design's), and so searches when an attack is in its top three, a piece of yours is near its Volume, or the end is near.
- **Temperaments and the planner (P8)** follow 3.9-3.10 with these readings:
  - *Drawn on the fight's own seed* (`hashOf(f.seed, 'temper')`), not the setup's stream, so another temperament's setup is the same layout square for square; `temperSetup` draws after everything else and moves only role-free squares. Kept on the fight once drawn (`f.temper`), so Fight rules in the lineup and the fight say the same.
  - *Skill gates*: Floor I fights (skill 0) are hungry or patient, Floor I elites and Floor II fights add searching, cunning from skill 2: the design's rows. The `temper` layer is on from skill 0 and `answers` from skill 2 (`C.AI_SKILL` layers).
  - *Masters* keep the design's list; the Sleeper and the Mare mirror the expedition by id (`TEMPER_MIRROR`): the Grand Army and the Burglars searching, the Kennel and the Dig patient, the Order and the Works hungry, the Asylum cunning. Every expedition is public, so the mirror reads nothing hidden.
  - *Patient* would have the horrors turtle into the turn limit (the design's risk 2, and the stage's open problem); it keeps home only while more than 25 turns are left, and presses from 20 turns left instead of 15.
  - *Hungry's lane* is fixed at setup (a lane is a column with no water between the zones), not re-read each move as "the open column with the most unmoved player pieces": every column starts with as many of yours, and a lane that wandered would not be one lane.
  - *Cunning's bait* is the horrors' own 4 or 5 (an id in the plan); "whatever took the bait" is read as whatever stands on the square where the bait fell (the view keeps a fallen piece's square), struck by a 6 or the 7.
  - *The planner* reads only rules seen by both sides (`view.mods`, `view.uses`; `test/tempers.test.js` checks each key is an engine mod and no rule `seen: 'owner'`). Counted rules are answered only while a use is left, and a face (the Wreckers’ False Light, disguises) only while a face shown at the start still stands. Hymn and the Whistle are not answered: what each does is shown on the board as it happens (fused and revealed; dogs revealed), and the engine's fights already weigh it. `g.aiPlan.answered` lists what the planner weighed this fight (gathered at each horror move), and only that is named, on the end card.
  - *The words*: Fight rules (T) has one more line, the temperament with its glyph (the design's plate on the rules strip, moved off the fight screen by the owner's "little on the screen"); the end card's "How they played." begins with the temperament and ends with one clause for each rule answered; the report says "The horrors begin to hunt." or "The horrors hold what they have." once a fight. The studs and the coach tips are not built (no coach in play); the four tips (`volume_moves`, `temper`, `think`, `hunting`) are on How to play's Tips page.
- **The search (P7)** follows 3.11-3.12 with these readings:
  - *Counts, not the design's.* At the design's counts a skill 7 move took about 0.56 s median and 1.7 s p95 in Node, and skill 9 0.8 / 2.7 s, over every target; the counts are cut about fourfold and the plies to 3 (section 3.12: counts first, the worker only if they would fall below skill 5's row; they do not, so no worker is built). Measured against the naive player on the same seeds, skill 7 with the search won 66 of 84 fights on Floors III-V against 51 without it.
  - *The one-ply choice is drawn first* on the horrors' stream, exactly as `AI.chooseMove` draws it, and the search's own stream is drawn after it: a move the search does not run for (skills 0-2, a shut gate, a count of 0) is the very move it always was, and the honesty and determinism tests keep their meaning.
  - *Playouts* play the same profile (every layer of the row) at its `playTemp` and no noise, both sides; the horrors' side keeps its plan. Each side reads only its own view of the world, so hiding keeps its value. Actions are not played inside a world (the engine runs every twist, wake, tide and timer).
  - *Worlds* keep every zone the horrors have noted (exactly n of these, at least n of those), not only the marks of each piece; draw-backs are the other side's public rules' (`Engine.withdrawSources` on the world, with no hidden ability), walking traps from its mods; its facts are empty (what it knows is its own). The other side's False-Bottomed Valise count is not in a view, so a world starts it at 0.
  - *Piles* (the Kennel's pack): a view gives a pile's top the count of the dogs under it and marks the dogs under one as piled, but never which lies under which; a world deals each side's piled dogs to that side's tops in the view's order, as many as each count says, and keeps no copied count (`Search.dealPiles`, also the bot's worlds in tools/playbot/players.js). Until 7 December 2026 a world copied the count with no dogs under it, so its own views offered pile moves its state refused and a fallen top brought no dog up: the playouts ended early (in 4 full-stage classic Kennel fights with the smart bot, 2268 refused moves, 186 of them the horrors' search's, against 0 since; classic play changes only in positions with a pile: docs/ENDGAME_AUDIT.md 12; test/search.test.js "worlds and piles").
  - *The guard* counts the job's own working time (the sum of its slices), not the wall clock, so the pause between slices never trips it; in the game it is the row's `guardMs`; Node, the tests and the bot run without it (`Run.enemyMove`).
  - *The thinking line* is the status beside the turn (the fight's bar already says "The horrors move…"), not the report line, which keeps your last move's report: the hourglass and "The horrors weigh their move." replace "The horrors move…" once a think outlasts the pause by 0.4 s. The hourglass is iron and violet, 10x12, not the design's brass 12x16: the turn's own hourglass is brass already, and every new picture is to be unique; 10x12 at 2 CSS px fits the status line.
  - *A stale thought* is dropped twice over: the UI's token (Abandon, the title, a new fight, a reload) and `aiStamp`, the turn, both sides' move counts, whose turn and the extra move in hand, checked by `enemyCommit`.
  - *Not built:* the Blob worker (not needed: the throttled targets are met); the `think` coach tip (no coach in play); TERRORS.md's "The horrors consider" plate (withdrawn by the design).

---

## 1. Goals, tied to the owner's words

| The owner said (1 Dec 2026) | What this design does | Measured by (section 8) |
|---|---|---|
| "I want the AI to play better" (and earlier: "close to perfect", but honest) | The one-ply scorer loses its false incentives and gains expert habits, one layer each: guard the Volume, take free kills, the 7 fears the 1, read the clock, bluff, endgame technique, know the master's own twists. From the middle skills up, an honest search over worlds sampled from the horrors' own marks. | Against the frozen smart bot: unguarded-Volume turns 15% → ≤3%, certain kills taken 24% → ≥70%, timeouts 47% → ≤30%, and the player's win rate falls with every skill step. |
| "their moths fly straight into my units without much thought, every time" | The 1000-point Volume lottery goes. A private placement prior reweights the horrors' copy of the marks. Information is valued by what it is worth. A moth carries a scouting value and a reserve value, must pass a probe gate, and keeps a late lane for the Lullaby. On at every skill level, Floor I included. | First moth attack on turn 1-2: 90% → ≤20% of fights. Moths dead by turn 3: 65% → ≤25%. Moth attacks won: 7% → ≥25%. |
| "their 'flag' is always in the same spot" | The Volume is placed from a library of six named layouts. Layouts and columns used in recent fights are weighted down. Decoy nests, traps split between nests, and sentinels that stay still on purpose mean a still piece no longer points to the Volume. | Back row 100% → 55-80%. Trap beside the Volume 98% → 35-60%. Same column in consecutive fights ≤15%. The elimination rule's first pick at turn 20: 70% → ≤35%. |
| "progressively harder as you descend" | One skill number from the floor, the kind of fight and the Terror. It picks a row of `C.AI_SKILL`: temperature, noise, layers and search budget. Masters always sit two steps above their floor's fights (one on Floor I since 10 Dec 2026, its elites none: docs/combat-results/BALANCE.md). Because the ladder does not saturate the way the host does (16 squares, printed armies), it keeps rising when the player's growth outruns the host. A companion stage applies the curve study's host fixes. | Controlled fights (fixed army): the player's win rate falls on every floor by ≥5 points, masters below ordinary fights on every floor. |
| "Terrors … based on slay the spire's ascensions … up to Terror 5" | The Terror design owns the Terror list (TERRORS.md 2). This design gives it one hook: a Terror rule may carry `aiSkill: n` (every fight) or `aiSkillMasters: n`. **None of the five shipped Terrors carries it**: the skill already rises by floor at every Terror (TERRORS.md decision 2), and the hook is used only by the reserve "They Watch Closer" (`aiSkill: 1`), swapped in if a shipped Terror fails its gate. A hook, if used, buys thought, never knowledge. | The ladder test reaches skills 8-9; +1 skill lowers controlled win rates on Floors IV-VI by ≥5 points. |
| Phone, file://, no build step | A budget counted in playouts. Search runs as a resumable job sliced into the pause the game already has (600-1350 ms), on the main thread, with a wall-clock guard. No worker is needed to meet the budget. A Blob worker is a measured fallback plan, not a stage. | Chromium at 4× CPU throttle: p95 think time ≤1.2 s at skill 7 and ≤1.6 s at skill 9. Longest main-thread chunk ≤50 ms unthrottled. |

Standing rules kept: no caps on the player (every table here is a setting of the horrors' own); learn mainly by attacking (the horrors learn only as the player does); pieces never die between fights; a lost fight ends the descent; ranks 7 to 1; 8×8 boards; one doctrine and one track per expedition; pieces called by their role; the Lamplit Archive look; the 13-piece field cap and once-a-fight actions untouched.

Non-goals:
- no reading of hidden state;
- no change to the player's pencil marks;
- no new master actions (section 10, decision 9);
- no change to the Terror list beyond the hook.

---

## 2. The shape: one scorer, named layers, a ladder, a gated search

The horrors' policy is `AI.scoreMoves` (the fast port), corrected and extended by named layers. Each layer is a term or a filter in the score, or a step in setup, and has its own constant block at the top of `ai.js`. Skill decides which layers are on, the temperature, the noise and the search. One profile object carries it all:

```js
profile = { skill, temp, noise, layers: Set([...]), search: null | { when, playouts, minWorlds, plies, width, halving, playTemp, guardMs } }
```

### 2.1 Layers

| Id | Name | What it does | First skill |
|---|---|---|---|
| `base` | Honest values | Lullaby placement prior, Volume worth 30, value of information, hard filters | 0 |
| `moth` | Scouting economy | Scouting and reserve value, probe gate, late lane | 0 |
| `setup` | Volume library | Named layouts, decoy nests, sentinels (3 layouts at skill 0, all 6 from skill 1) | 0 |
| `guard` | Guard the Volume | Flat penalty from 0; the full exposure term from 1 | 0 / 1 |
| `hunt` | Take what is known | Hide cost scaled by what the player knows; sure-kill bonus | 1 |
| `seven` | The 7 fears the 1 | Double loss price, 1-danger at full weight | 2 |
| `clock` | Tempo and the turn limit | Strength-share arithmetic: press when behind, hold when ahead | 2 |
| `bluff` | Protect and bluff | Feint guards at decoys, bold cheap pieces, the hidden 7 kept hidden | 3 |
| `memory` | The descent remembers | Lullaby squares seen earlier this descent lean the prior; horror layout memory | 3 |
| `endgame` | Endgame technique | Hunter chosen per candidate, trade down when ahead, no repetition | 4 |
| `twists` | Master play | Reads public twist counters (shuffle, mend, vigil, lamp, timer) | every master from skill 2 |
| `temper` | Temperament | A per-fight weight set (section 3.9); masters have fixed ones | 1 (two temperaments at 0) |
| `answers` | Planner | Answers to the player's public relics and doctrine (section 3.10) | 2 |
| search | Honest PIMC | Section 3.11 | 3 |

The moth fix, the flag fix and the flat guard are on at skill 0, so Floor I stops looking silly without being made much harder.

### 2.2 The ladder: `C.AI_SKILL` (content.js)

`skill = clamp(FLOOR[act] + KIND[kind] + terrorBonus(run, kind), 0, 9)`, where:
- `FLOOR = [0, 1, 2, 3, 4, 5]` for Floors I to VI;
- `KIND = { fight: 0, elite: 1, boss: 2 }`;
- `terrorBonus` sums `aiSkill` over the run's Terror rules in force (`C.TERRORS.slice(0, Run.terror(run))`), plus `aiSkillMasters` on a master. It is 0 for the five shipped Terrors, so **the shipped game reaches skill 7 at most** (the Floor VI master), at every Terror. Skills 8 and 9 are headroom for the reserve "They Watch Closer" and are exercised by the ladder test.

A quick fight (a preset) plays skill 4, and no Terror applies to it.

Each row also carries `name` and `say`, the words the player is shown (section 4). This is the only table of the horrors' skill: TERRORS.md's floor-card line, the elite's and master's box, and the studs on the map all read it.

| Fight | I | II | III | IV | V | VI |
|---|---|---|---|---|---|---|
| Ordinary | 0 | 1 | 2 | 3 | 4 | 5 |
| Elite | 1 | 2 | 3 | 4 | 5 | 6 |
| Master | 2 | 3 | 4 | 5 | 6 | 7 |

| Skill | Plays at Terror 0 | temp | noise | Layers added | Search: when / playouts / min worlds / plies / width | Desktop ms (est.) |
|---|---|---|---|---|---|---|
| 0 | Floor I fights | 0.45 | 0.35 | base, moth, setup(3), guard(flat), temper(hungry, patient) | none | <1 |
| 1 | Floor I elites, Floor II fights | 0.40 | 0.30 | guard(full), hunt, setup(6), sentinels, temper(all but cunning); under the combat rules endgame too | none; under the combat rules volume, endgame / 8 / 2 / 3 / 3 | <1; under the combat rules ~64 median, ~306 p95 a decision (Node, Floor II) |
| 2 | Floor I master, Floor II elites, Floor III fights | 0.35 | 0.25 | seven, clock, answers, twists (masters), temper(all); under the combat rules endgame too | none; under the combat rules volume, endgame / 8 / 2 / 3 / 3 | <1; as row 1 |
| 3 | Floor II master, Floor IV fights | 0.30 | 0.20 | bluff, memory; under the combat rules endgame too | attacks / 8 / 2 / 3 / 3; under the combat rules attacks, volume, endgame | ~30 when it runs |
| 4 | Floor III master, Floor V fights | 0.25 | 0.15 | endgame | attacks, volume, endgame / 12 / 2 / 3 / 4 | ~60; ~202 median, ~469 p95 a decision (Node, Floor II) |
| 5 | Floor IV master, Floor VI fights | 0.20 | 0.10 | (all) | all / 16 / 2 / 3 / 4 | ~120 |
| 6 | Floor V master | 0.15 | 0.05 | | all / 20 / 3 / 3 / 5, halving | ~180 |
| 7 | Floor VI master | 0.10 | 0 | | all / 24 / 3 / 3 / 6, halving | ~250 |
| 8 | Terror headroom | 0.08 | 0 | | all / 28 / 3 / 3 / 6, halving | ~320 |
| 9 | Terror 5, Floor VI master | 0.05 | 0 | | all / 32 / 4 / 3 / 6, halving | ~380 |

- Elites play their skill with temp −0.05 and one more minimum world.
- `when: attacks` means the search runs when any of the one-ply top 3 is an attack.
- `volume` means a player mover stands within 3 squares of the horrors' Volume, or the guard term fired this move.
- Rows 1-3 carry `combat` additions (9 Dec 2026): where the fight plays the combat rules (every descent), `AI.profileFor` joins their layer (`endgame`) and puts their search in place of the row's own, at the scorer's and the search's way in. The Probe and Exploitation left the base rules that day, and the horrors had leaned on both: on the same seeds the smart bot's Floor II wins went from 45% to 70%. Skill 4 brought them to 56%; the endgame layer and a small search behind the volume and endgame gates alone, at skills 1-3, to 50%. Classic play keeps the rows as they were (the classic control's recorded fights).
- `endgame` means T < 15, or 10 or fewer movers alive in all.
- Otherwise the one-ply choice is played.
- `guardMs` is a wall-clock safety guard: 400 ms at skills 1-4 and 1600 ms at 5-9 (section 3.12). Tests and the bot pass `guardMs: Infinity`, so the count alone decides there.
- Desktop costs use the fast scorer's 2.7-4.8 ms per 6-ply playout measured in Chromium, with the budgets of their day (the budgets above are the code's, `C.AI_SKILL`, 9 Dec 2026). A phone is about 4× slower.

`ai.js` loads before `content.js` (index.html:22-23), so it never reads `C`. `run.js` builds the profile and passes it in `opts.profile`. With no profile, `AI.chooseMove(view)` plays a fixed reference profile (skill 4 without search), which tests and the naive bot use.

---

## 3. What changes, and where

### 3.1 Speed first: `js/ai.js` (no behaviour change)

Port `design/ai-fast6.js` into `scoreMoves` and `beliefs` (about 170 lines):
1. cache each piece's own-square `positional` and `threatAt`;
2. use numeric keys instead of the string keys built in `out()`;
3. build each side's half of the fight options from an occupancy grid, falling back to `Engine.fightOpts` when either side holds the Netmender’s Pincers;
4. store halves by content, with outcomes in `Int8Array` tables;
5. keep per-piece (kind, p, mover, value) arrays;
6. memoise `Deduce.ofView`, keyed by everything it reads, **the side included**, so the player's marks and the horrors' never share an entry.

The study measured `scoreMoves` at 0.25-0.35 ms (it was 6-8 ms), with 0 mismatches on 90 real and 432 stress views and identical search moves. The smart bot speeds up 10-15× too, and that is what makes measurement affordable.

### 3.2 Plumbing: `js/run.js`, `js/content.js`

- **`content.js`**: add `AI_SKILL` (the ladder as data), `HORROR_LAYOUTS` (section 3.5), `TEMPERS` (section 3.9), `BOSSES[id].temper`, and `ANSWER_LINES` (section 3.10). Export them at :1394.
- **`Run.aiProfile(run, f)`**: returns the profile from `f.kind`, `run.act`, the master id and the Terror rules in force, read through `Run.terror(run)` (TERRORS.md 6, built in the first pass, so this never reads `run.depth`). It stores `f.skill` on the fight at `setupFight`, so a mid-fight save keeps its skill. It is exported, and telemetry and the bot read it.
- **The AI's own stream**: `aiRng = Engine.makeRng(hashOf(f.seed, g.turnCount, g.moves.enemy, 'ai'))`, never `rngOf(run)`.
  - The AI's choices no longer move the run's stream, so rewards and maps do not depend on how the horrors played.
  - A mid-fight reload gives the same horror move.
  - Setup uses `Engine.makeRng(hashOf(f.seed, 'setup'))`.
  - The bot may still pass its own `rng`.
  - `f.seed` already exists (run.js:733) and is copied to `g.seed` (run.js:797). `hashOf` is new: a small FNV-1a mix of its arguments, exported as `Engine.hashOf` so `search.js` and the bot share it.
  - If `f.seed` is missing (an old save), derive one from `rngOf(run)` once at `lockLineup` and store it on `f`.
  - The other callers of `rngOf(run)` for setups move too: the player's reshuffle (run.js:840) uses `hashOf(f.seed, 'shuffle', n)` with `n` the shuffles so far, and the quick fight (run.js:1637-1638) uses its own seed. This is the stream TERRORS.md relies on; it defines no other.
- **`lockLineup` (run.js:809-823)**:
  - the horrors' line becomes `const hs = AI.chooseHorrorSetup(g, 'enemy', setupRng, { wall: f.wall, profile, memo: run.aiMemo, temper })`; then `Engine.placeArmy(g, 'enemy', hs.layout)`, then `g.aiPlan = planFor(g, hs.plan)`, mapping squares to the placed horror ids;
  - the player's line at :816 calls `AI.chooseHorrorSetup(g, 'player', …)` for the default layout (decision 4), with `{ classic: true }` on the first fight of the first descent. `run.js` cannot read `meta` (it lives in ui.js), so `startRun` passes `Run.newRun({ …, firstDescent: meta.runs === 0 })`, stored as `run.firstDescent`, and `lockLineup` uses classic when `run.firstDescent && run.stats.fights === 0`. The bot passes it through `cfg` too.
- **`Run.enemyThink(run)`**: returns a job `{ step(ms), done, result }`.
  1. `chooseAction` and `chooseTrade` come first, as at run.js:1059 today; a chosen action makes the job done at once.
  2. Otherwise the job runs the profile: one-ply, or `Search.job` when the profile's `when` holds.
  3. `Run.enemyCommit(run, job)` checks the move against `Engine.legalMoves` on the live game and falls back to `AI.chooseMove` if it is illegal. It then calls `act(run, move, estimate)` as today, and puts `ev.ai = { skill, temper, phase, searched, playouts, ms, cut, why }` on the event. `why` is one of kill, probe, hunt, guard, hold, plan, clock, quiet.
- **`Run.enemyMove(run, rng)`** keeps its signature. It runs the job to completion synchronously, so Node, the tests and the bot get the identical move.
- **`endFight`** writes the descent memory (section 3.5) and `summary.howTheyPlayed` (section 4).
- **The view**: add `strength` (both sides' fielded strength, `s.strength`) to `VIEW_TOP` (engine.js:1469). It follows from the public armies and risings, and adding it lets the AI call the engine's own share arithmetic. Export `Engine.shareOfView(view, side)`, built from `view.strength`, `view.armies` and `view.falls`. A test checks it equals `strengthShare(g, side)` on 300 positions.

### 3.3 `base`: honest values (ai.js `weighBeliefs`, `scoreMoves`)

**The Lullaby placement prior.** `AI.weighBeliefs(view, belief, profile, memo)` returns a reweighted copy of the Deduce marks. It is used only inside the AI, and Deduce is untouched.

For each hidden, living player piece `i` with marginals `p_i(t)`, the weight `w_i` is the product of:
- **row**: back row 1.0; front row with a lake directly ahead (from `lakeGrid`, never a hard-coded list) 0.5; open front row 0.15;
- **corner**: 0.8;
- **still neighbours**: `1 + 0.25 ×` the unmoved hidden friendly neighbours, at most 1.75. This term is off when `view.mods.player.unreadable` (the Asylum blanks the moved flags; engine.js:1517). That is the doctrine's point, and it is not to be "fixed";
- **memory** (layer `memory`): 1.5 on a square where the horrors' view showed the Lullaby in an earlier fight of this descent, and 1.2 one column off. Squares are mirrored to this board's rows from the player's side.

Then:
- `p'_i(banner) = p_i(banner)·w_i / Σ_j p_j(banner)·w_j`;
- every other kind is scaled: `p'_i(t) = p_i(t)·(1 − p'_i(banner))/(1 − p_i(banner))`;
- a piece with `p_i(banner) ∈ {0, 1}` is left as it is.

Every weight is positive, so **the support never changes**: no kind is made possible or impossible (tested). The row weights match the library's own marginal (section 3.5). The player's Shuffle draws from that library, so the prior is public behaviour anyone could count.

**Volume worth.** At ai.js:143 and :285 the capture counts `VOLUME_WORTH = 30` in an attack's expected value. The value 1000 is kept only where `p' = 1`.

**The lottery gate** (from Design 2). When `p'·30` is more than 60% of an attack's positive score, the attack needs `p' ≥ τ(t) = 0.25 − 0.13·min(1, turnCount/45)`; otherwise the Volume term is dropped for that move.

**The value of information** replaces `h·0.55 + (pv ≤ 2 ? 0.4 : 0)` at ai.js:293-294:
- `VOI(q) = 0.5 · (1 − p'_q(banner)) · Σ_t p_q(t)·|min(val_t,7) − μ_q| · prox(q)`, where `μ_q = Σ_t p_q(t)·min(val_t,7)`;
- `prox(q) = 1 + 0.5·[q within 2 of my 6, my 7 or my Volume] + 0.3·[q has moved]`.

So a piece narrowed to "a 2 or a 1" is barely worth probing, and one that may be a 7 or a 2 beside my officer is worth a great deal. The flat bonus for a cheap attacker goes.

**The pull toward unmoved pieces** at ai.js:243 (`dq.banner·2.2·w`) uses `p'` and drops to 0.8. The `endgame` layer and the Hunting phase raise it again toward the top candidate.

**Hard filters**, applied before choosing:
- F1: an attack whose chance to win or tie is 0, whose VOI is 0, and whose attacker cannot draw back;
- F2: an attack by a known weaker piece on a revealed stronger one, unless it draws back.

Both lift if they would leave no legal move.

**The 7, cautious at every skill**: on attacks into hidden pieces, the 7's loss multiplier at ai.js:287 is 1.6 below skill 2 (and 2.0 from `seven`).

### 3.4 `moth`: the scouting economy (`makeValuer`, `score`)

- **Value**: `val(runner) = 1.6 + 0.8·min(1, hiddenOpp/10) + 1.4·reserve`. `reserve` is 1 for the side's last moth (the last two from skill 3) while no Lullaby candidate has `p' ≥ 0.6` and an open or opening lane to the player's back row exists.
- **Probe gate**: a moth attack on a hidden piece must beat the best quiet move by a margin of 0.6 at skill 0, 0.3 at skill 2 and 0 from skill 5, after the moth's loss is counted at its full new value. It is exempt when:
  - the target is a revealed piece it beats (striker);
  - the target's `p' ≥ τ(t)` (hunter: the late lane, scored at full Volume worth);
  - the target can reach a horror officer or the horrors' Volume within 2 moves (screen);
  - the clock layer is pressing (section 3.7).
- **Seers before moths**: the horrors' 2-seers draw back from a lost attack (`Engine.drawsBack`), so `safe` already zeroes their loss. The new VOI makes that edge count, and probes shift to them.
- **Screen**: a moth standing in an open lane in front of its own Volume is charged 1.0 for leaving while a player mover stands within 4 squares.
- **The reserve moth** carries a stay cost of 0.6 for crossing the centre before turn 30 (from the plan, section 3.5).

### 3.5 `setup`: the Volume library (new `AI.chooseHorrorSetup`; `C.HORROR_LAYOUTS`)

`chooseHorrorSetup(s, side, rng, opts) → { layout, tpl, plan }`. The old `chooseSetup` stays exported unchanged, as `{ classic: true }` and for old callers and tests. In the table, rows count from the side's own back row.

| Layout (`tpl`) | Volume | Traps | Other | Weight, Floor I → VI |
|---|---|---|---|---|
| **Keep** (today's) | back row, inner | beside or in front | a piece in front | 0.30 → 0.15 |
| **Corner** | a back corner | on one or both of its neighbours | the remaining neighbour a sentinel | 0.20 |
| **Lake shadow** | a front-row square with a lake directly ahead | one beside it | the back square behind it a sentinel | 0.20 where the board has one, else shared out |
| **Open guard** (skill ≥1) | back row, no trap beside it | all traps in a decoy nest ≥3 columns away | two sentinels beside it, one a 5+ if fielded | 0.10 |
| **Twin nests** (2+ traps) | back row, inside one nest | split between two nests ≥3 columns apart | the other nest holds a still decoy (a 1, a 2 or a 3) | 0.15 |
| **Buried** (Floor IV+, and wall masters) | back row | both sides and in front | | 0.10 |

- At skill 0 only Keep, Corner and Lake shadow are drawn.
- Wall masters (`opts.wall`: the Curator, the Lodger) draw only from Buried, Corner with both neighbours trapped, and Lake shadow with its trap. With 3 or more traps, one goes to a decoy nest.
- **Memory**: the layouts of the last two fights are weighted ×0.4. Columns within one of the last fight's Volume column are weighted ×0.3.
- **The player's public army** (`view.armies.player`): 3 or more moths raises Buried and Corner ×1.5; no 3s left raises Twin nests ×1.5.
- **After the Volume and traps**, as today: cover open lanes in the front row (prefer moths at 0.3, not 0.6), with 3s and seers behind.
- **Roles in the plan**:
  - sentinels: 1 at skill 0, 2 at 1-3, 3 at 4+, chosen beside the Volume or a decoy nest, never the 7;
  - decoy: the still piece in a twin or open nest;
  - reserve: one moth, from skill 1;
  - volume: the Volume's id.
- **Stay costs** in `score`: a sentinel 1.5 and a decoy 3.0. Both fall to 0 when a player mover stands within 2 squares, from turn 40, or in Hunting, Holding or the endgame.
- **The aim**: at turn 20, at least 3 hidden horror pieces that never moved stand on the back row.
- **`g.aiPlan = { tpl, volume, roles: {id: role}, nests, lane, temper, hist: [last 8 move keys], bold: [] }`** holds only the horrors' own ids. `Engine.viewFor` never copies it. It reaches the AI as `opts.plan`, exactly as the horrors' own types already do.
- **`run.aiMemo = { v: 1, vols: [{floor, board, tpl, r, c}] (last 4), lull: [{board, r, c}] (last 6), tempers: [last 2] }`**. `lull` records the Lullaby's square only when the horrors' view showed it (a fight revealed it, the tide, a rule, or it was taken).

### 3.6 `guard` and `hunt`

**The player-knowledge model** (shared by guard, hunt and bluff):
- `AI.playerKnows(view)` runs `Deduce.ofView(publicViewOf(view))`, where `publicViewOf` builds the player's view of the horrors' pieces from public fields only: moved, movedFar, far, steps, revealed, seen, the falls and the army counts. Unrevealed types are set to null.
- The player's own facts (relics) are not in the horrors' view and are left out, so the model can only underestimate what the player knows. That is safe and honest.
- It is memoised with the fast port's key.

**Guard**:
- Flat (skill 0+): −0.8 when no horror mover stands beside the Volume and a player mover stands within 3 squares.
- Full (skill 1+): `exposure` is the sum, over player pieces that may be movers and could reach a square beside my Volume next turn (`Engine.stepReach`, clear lines, `twoSteps`), of the marks' chance that the piece has that reach. A move is charged `(exposure_after − exposure_before)·30·0.5·K`, where K is the player model's `p(Volume)` on my Volume, floored at 0.15.
- `AI.bannerExposed` and `AI.openLanes` (ai.js:87-97) do the line test.

**Hunt**:
- The hide cost at ai.js:295 becomes `HIDE_COST[type] · H_player(p)/H_max`.
- The target square's danger weight at ai.js:231 becomes `0.45 + 0.40·knownness`.
- A certain capture of a revealed player piece earns +0.5 when the danger at the destination is under 0.3.

### 3.7 `seven` and `clock`

**Seven**:
- The 7's loss multiplier is 2.0.
- Its revealed 1-danger factor in `threatAt` is 1.0.
- A quiet move that ends beside a hidden player mover with `p(1) ≥ 0.10` costs `p(1)·11` while the player's 1 is alive.
- Once the falls show the 1 gone, the 7's AGGRESSION doubles and these terms vanish.

**Clock**:
- `T = maxTurns − turnCount`; the shares come from `Engine.shareOfView`.
- Behind (`share_me ≤ share_opp`) with T < 15: positive attack EV and AGGRESSION × `(1 + (15 − T)/10)`, the hide cost halved, the probe gate off, and `+20·Δshare` for a fight that moves the shares.
- Ahead: loss terms ×1.5, and +0.3 for quiet moves near my own Volume. This is the Holding phase.
- A master that wins by a timer (the Climber's 40 turns, a public twist) is always treated as ahead, with the guard term doubled.

### 3.8 `bluff`, `endgame`, `twists`

**Bluff** (skill 3+):
- Feint guards: the guard pull applied at 0.6 to each decoy nest, so guarding does not point at the real one.
- A bold cheap piece: a hidden horror worth 2.5 or less that the player model still sees broadly (H ≥ 1.5 bits) gets +0.15 a step toward a revealed player piece worth 5 or less, once a fight per piece. It stops when adjacent, where `base` decides whether to attack.
- The hidden 7's hide cost rises to 2.5 while the player's 1 is alive and unknown.

**Endgame** (skill 4+): it begins when either side has 5 movers or fewer; under the combat rules also from turn 40 (`ENDGAME.turn`; classic play keeps the head-count alone, decision for decision as it was).
- Under the combat rules the hunter alone (its walk and the no-repetition term, not the trade rule) runs from skill 1 (the `hunt` layer) once the horrors know: a piece of yours at a Volume probability of 0.9 or more by their marks (shown, or the only candidate left), pressure's group of two (stage 3), or from turn 40. Its walk passes your pieces at a cost (more for one it may lose to), the hunter is the mover whose walk costs least, the first guard on the walk is an attack it is drawn to, a pressure group's nearest member is the candidate, under two actions a turn the other action is an escort for that guard or a second hunter, the step weighs more with each quiet round, and they do not end a turn while a move of the hunt still closes in. The general Volume pull walks the same road. docs/ENDGAME_AUDIT.md 9-11 has the measurements.
- The hunter: the cheapest mover that beats the top Lullaby candidate's likely kinds, a 3 when `p(mine) ≥ 0.25` on the candidate or its path. It earns +0.4 per square closed on its BFS path.
- Trade down only when the trade raises my share lead.
- −0.5 for recreating a position seen twice (`aiPlan.hist`).

**The objectives** (combat rules, `OBJ`; js/combat.js the Breach and the Rout), from squares, owners and the public counts only (`Engine.breachRow`, `Engine.routCount`, `s.memo.enemy.rout`), at every skill:
- the Breach: a piece of yours standing on their back row wins as their turn ends, so removing it is worth nearly a fight (shared among those standing), and with nothing able to reach it the Volume's lottery gate is lifted; each square of their back row but their Volume's is guarded, by the weight of your movers that may arrive there next turn (by walking steps, or a clear line a kind can run; a square one of theirs holds, by the chance the arriver beats it) times what no mover of theirs beside it could beat, and a kill of such a mover takes its weight off; the turn after counts half (a runner that runs along its row into a clear column, or down a line one piece of theirs blocks that it beats), and the arrivals are read again for each move that opens or closes a line, so a piece of theirs stepping out of your runner's column pays for it (9 Dec 2026: their seer stepped aside on Floor II seed 63 and your runner stood on their back row unanswered); one of theirs on your back row is worth the chance none of yours can remove it, and each row nearer in the last three a little;
- the Rout: a stroke that breaks you is a win (a sure one is valued as the Volume), one that breaks them alone a loss (an even trade they strike that breaks both wins: the striker wins), and one fall from their line every mover's exposure costs as a loss would; further from the lines a mover's worth in a fight grows as the gap narrows;
- the search's leaf reads the same on its sampled worlds (a piece standing unanswerable on the row, the gaps to the lines).

**The Volume's shield** (combat rules, `SHIELD`; js/ai.js `volumeShield`, `mendShield`): with two actions a turn
(coord) a setup is tried against a raid on its own board: a raider of each kind you field, standing on any free square
of your setup rows, making up to two moves (three with the Hobnailed Boots and a Forward!) and beating what it meets by
the fight table and your public rules; a raid also takes it when its moves leave the raider where it strikes the
Volume (beside it, or a runner down a clear line) and no piece of theirs strikes the raider first, beside it or down a
clear line, beating or trading it (9 Dec 2026: your runner beat their 1 beside the Volume with its second move and
took the Volume the next turn, Floor II seed 39); a setup a raid takes is mended (up to six swaps that stand a mover or a trap in the raid's way, keeping the Cleared Aisle's
traps off the front row and an officer off a square the setup avoids), else drawn again (up to six). Only the horrors'
own setup: your default setup, drawn by the same planner, is left as it was.

**The Volume's defence** (combat rules, `VGUARD`, the `guard` layer, skill 1 up; js/ai.js `lethal`, `approach`, `race`):
three counts of the chance a piece of yours reaches the horrors' Volume, each from the board, the marks and your
public rules, each weighed at the Volume's worth times the player model's chance you know it (never under 0.35), a move
by how far it raises or lowers them. Two moves of one piece of yours count where your public rules give them: the
Hobnailed Boots with a Forward! left, the Fallen Officer’s Sword's avengers, and under two actions a turn any extra move
that goes to a different piece, which may then take the turn's second action too (`extraTwice`: a Forward! left, the
Parade Mace, the Relay Baton, the Regimental Fife, the Rearguard’s Flask while you field six pieces that may move or
fewer). A relic among these gives it every turn, so the race and the keeper read a raider's arrival as half its walk
(`arrive`: k moves in k/2 turns, looking twice as far), where a Forward! spent once is a turn less (9 Dec 2026: under
the two actions your 4 took the Relay Baton's maneuver beside a horror each turn and struck with the turn's own,
walking to the Volume in six turns while their 6 came back a turn late). The general threat model reads the same
relics, Forward! aside (any piece of yours two squares off, an empty square between, may step and strike), and the
Skirmishers' Side Drum for your 1s and 2s alone (`drumTwice`); counting a Forward! left there made the horrors too
cautious on every first turn (Floor II 35 → 47 of 80 your wins) and was dropped:
- lethal: a piece that can strike it this turn (beside it, down a clear line, or with two moves of one piece);
- the approach: one that can arrive next turn on a square it strikes from (beside it, or a line it can run), where no
  mover of theirs beside that square beats or trades it and none beside the line can block it; with two moves, a step
  to an empty square first, then onto that square, empty or held by a piece of theirs it beats (before 9 Dec 2026 a
  guard on that square counted only as one move away: your 4 two squares off made Forward!'s extra move, beat their 3
  on the way in, and took the Volume the turn after, their 4 never stepping beside it);
- the race: one two or three turns from such a square, where no mover of theirs that beats or trades it can stand
  beside it in time (walks round water, through their own pieces that can step aside; never onto their own Volume or a
  trap, which no piece of theirs can stand on, so none answers from there); ×0.5 a turn further off;
- the keeper: one whose kind they know (shown, or marked one kind at 0.8) two to six turns' walk from a square beside
  the Volume (a way in no piece of theirs it does not beat holds) needs a mover of theirs that beats or trades it beside
  that way in, or on it, a turn before it arrives there, from anywhere on the board. Each way in is read by its own
  arrival: its lateness (the turns their nearest answer is late, over 2, at most 1), ×0.7 a turn further off. Your piece
  takes the way they answer latest, so it counts half its worst way and half the mean of its ways (answering one of two
  counts, answering both counts in full), times the chance it is that kind, weighed at 0.3. One already beside the
  Volume, or a move from a way in, is chased: their nearest answer's turns to stand beside it, over 4, at most 1. A move
  changes only its mover's own walk, so a known raider keeps a piece home that answers it. (The first keeper took the
  way answered soonest: a 4 beside one way read your 1 as answered while it walked in by the other.) The walks of the
  race and the keeper never stand a piece of theirs on its own Volume or a trap: before 9 Dec 2026 they did, and since
  the Volume is beside every way in, any piece of theirs beside it read as a turn from every way in, even one walled off
  on the far side (your shown 1 beside their Volume, their 4 beyond it, and their own 1 never called back).
Under the Shifting Shelves the passages that open as their turn ends are open for these counts, and at setup the Lake
shadow stands behind an Eye's water alone (shelving may open). A move that touches none of the squares the three counts
read keeps the baseline, so the counts cost little; classic play (`classic`) keeps the old guard.

**The read of your habits** (combat rules, `HABIT`, every skill, skill 0 at half; js/ai.js `habitsOf`; the owner,
8 Dec 2026: "If I'm moving a big rank 7 frequently the AI should send a counter, if I'm running a bunch of small low
ranks, the ai should send its larger units"). Which of your pieces do the work, from the public record alone: each
piece's moves (`steps`), the horrors your shown pieces took (their fallen's killers, by kind, shared among your pieces
shown as that kind; a kill counts as two moves) and the marks.
- A menace is one of yours likely a 6 or 7 (by the marks: in practice a shown one) times its activity (full at 4), at
  0.5 or more; the likeliest is read. Its counter is the mover of theirs likeliest to take it striking at the least
  cost (`code`: a 1 for your 7, their 7 for your 6), and it walks to it along the walk round water (0.35 a square times
  the menace); where your piece beats it striking first it stops two squares off, so your piece must come to it. Each
  hidden mover of theirs your piece loses or trades to striking (a martyr: it takes its killer down) walks up to it
  (0.25 a square), and every other piece of theirs fears it more (its danger ×1.6 at a full menace).
- The share reads the pieces of yours they know (fallen, shown, or marked one kind at 0.8), runners left out (every army
  scouts with its runners, and no officer catches one), once those pieces have 6 moves of work: your 1s to 3s' share of
  their work less their share of them. From 0.1 your small pieces do more than their part (σ full at 0.3), and their
  officers (the 4s to 6s, their 7 at half while a 1 of yours may stand) are drawn to your small pieces (the pull to prey
  ×(1 + σ × the chance it is a 1 to 3)); and each of your two busiest pieces likely (0.6) a 1 to 3, not likely a runner,
  that has come into their half gets a hunter, the nearest of their officers that takes it striking at 0.7 or more, one
  each, walking to it (0.4 a square times σ and that chance). A first read, the activity's mean rank less the army's,
  read every army's scouting as a swarm (a hidden piece's marks say only what the rest of the army is, so a shown idle
  piece, a disguised Volume, swung it); a push of the officers forward as well (their advance ×(1 + 0.6σ), hunters
  anywhere) cost them officers and fights (HANDOFF.md).
- Never under the classic rules; the clue reads none of it (`AI.publicClue`). test/ai-habits.test.js.

**Disguises doubted** (every skill, both rule sets; js/ai.js `faceDoubt`, `DISGUISE`). Your pencil marks (Deduce) trust a
face shown from the start unless it contradicts something, and so did the horrors' marks: a Volume worn as a 7 was
never one of the pieces they hunted (Floor II, where the bot wears that disguise in every fight: where their weighted
chance of your Volume said 0.89 it was your Volume 52% of the time, and where their marks were sure, 73%; their 24 hunts
of a hidden piece found it twice). Their marks now doubt it themselves, from your public rules alone (`view.mods`: your
free disguises, the Plaster Mask, the Leaf of the Forty-first Volume), and your marks are untouched:
- Each face from the start lies with chance 0.85 × your free disguises (with the Plaster Mask, 0.5 more for each pair of
  faces past them, the other of the pair its price), shared over your faces less the ones the Leaf shows true, at most
  0.95. A face of the Volume is never doubted (only the Wreckers' False Light may wear one, and Deduce doubts those).
- The marks are a mix of hypotheses: every face true; each face alone a lie (a hidden piece of any other kind: a
  disguise never wears its own); and, where two may lie, every face a lie. Each is read by Deduce, and the evidence
  decides first: only the hypotheses that keep the most of it (the fewest kinds of evidence dropped) are kept, and the
  chances share among them. Deduce, where the marks contradict, drops the moves' evidence before a face from the start
  (far, then moved, then the faces, then the rules), so a Volume worn as a 7 while the real 7 walks cost it every move,
  and the doubt waited on a clean board; now a walking 7 beside a worn 7 reads the face a lie outright.
- A face read so is marked doubted, as the False Light's are, so everything that takes a doubted face for a hidden
  piece does here too: the worlds of the search, the hunts, the answer to disguises (a cheap piece at the face first,
  from skill 2, which no longer waits for the False Light), the end card's list of what they believed.
- Measured (Floor II, 16 fights, the bot's Volume disguised in each): their weighted chance of your Volume matches how
  often it is: 0.88 against 89% where it is 0.7 or more, 0.54 against 49%, 0.35 against 30%, 0.25 against 36%; where the
  marks are sure, every time. Their hunts found your Volume 6 times in 11, your true Volume always one of the pieces
  they weighed (before the doubt: 2 in 24, and in 16 of them it was not one of them). test/ai-review.test.js.

**The 1's worth** (combat rules; `ONE_WORTH`): while your 7 lives, their 1 is worth 6 to them, not 4, so it is kept back
from your runners and cheap trades (before, it fell to your runners in 17 of 80 Floor II fights). Classic play keeps 4.

**The intention's clue** (combat rules, `intent`): on a public schedule the report carries one line, read from their
temperament and public facts alone, never a hidden kind (`AI.publicClue`; the words are js/content.js `INTENT_CLUES`,
picked by a hash):
- its type is the kind of intention their temperament forms (`INTENT_OF`: hungry a press, searching a probe, patient a
  hold, cunning a bait, none a probe; the temperament is drawn from the fight's seed, a master's is its own, and it is
  not shown on the screen, test/tempers.test.js, so the type is a hint of it), and a cunning host's bait turns to a
  probe once no 6 or 7 of theirs can still stand by the public count (their army less the 6s and 7s shown fallen);
- a press names the third of the board (`left`, `centre` or `right`) of the piece of yours a press of theirs would
  take now (`AI.pressTarget`, the target a fresh press takes: the piece their marks of your pieces hold likeliest your
  Volume); hold, probe and bait say `wide`, and their words name no place;
- the schedule (`AI.clueDue`; js/run.js sets `ev.clue`): at their first decision at or after every third turn of
  theirs (their public turn count: turns 0, 3, 6, ...), said only when it differs, by type or side, from the last clue
  said (`g.aiPlan.clued`, their own record, kept by a save).

Until 7 December 2026 it was said on the event that formed a new intention, a round after the last one ended, and an
intention ended when one of its pieces fell or changed sides, or when its pieces made no progress: the pieces are
chosen by the horrors' hidden kinds (a hold's two movers nearest their Volume), so "a clue came the round after their
piece fell" told that piece stood near the Volume. Now a piece of an intention that falls or changes sides gives its
place to the next mover the same rule takes (`intentRefill`, `intentPool`; a press, probe or bait ends as lost only
where none can), a press or probe without progress keeps its target till its time, and a bait ends `wait` rounds after
its fall, struck or cold: the endings read their target, the time and the bait's fall alone. For a while the clue then
read the intention in force at each scheduled round. The final review (7 December 2026) found that still told too
much: whether an intention was in force, which piece a probe went for and when it ended turn on their hidden kinds (a
probe whose target was just shown left a scheduled round silent in one world and said in another the player could not
tell from it). Since then the clue reads no intention at all, only the facts above; `AI.intentClue`, the old
reading, is kept for its tests. The side is never read from the intention's own pieces: the horrors choose them by
their hidden kinds, so their squares pointed at those kinds (review, 6 December 2026: a hold clue named the hidden
Volume's third 53% of the time against 36% by chance). Deals of their hidden kinds that the player cannot tell apart
give the same clue, the whole way through `Run.enemyMove`, and over whole fights say clues only on the scheduled rounds
(test/ai-endgame.test.js). A save keeps an intention whose piece has changed sides, ended or not, so the decision
after a reload is the same (`AI.sanitizeIntent`, test/ai-combat.test.js). Never under the classic rules.

**Supported attacks** (combat rules, `support`): the fight table (`fightFlags`) counts a supporter as the engine does,
by public facts alone (`Engine.knownMover`): a piece shown as a mover (a true face, not a disguise or a piece shown as
the fight began), or a hidden piece seen to move where its side's traps cannot walk and its movement can be read. So
the horrors' estimate, the odds on your screen and the clash agree, on the state and on every view.

**Twists** (every master from skill 2), from public counters (`view.twists`, `view.moves`, `view.wake`):
- the turn before the master's own shuffle (the Lodger, the Sleeper, the Mare): hide cost 0, and +0.3 for using pieces the player already knows;
- within 2 turns of a mend (the Restorer, the Unpicker): loss terms ×0.8;
- a piece just named by a vigil or the lamp (public as revealed): +0.4 for attacking it at EV ≥ 0;
- a timer master holds.

### 3.9 `temper`: temperaments and phases

A temperament is a weight set chosen once per fight on the setup stream. It is not a script.

| Temperament | Plan | Weights |
|---|---|---|
| **Hungry** | press one lane (the open column with the most unmoved player pieces) | AGGRESSION ×1.4 in the lane; officers +0.3 per row advanced in it; the lane gets an officer at setup |
| **Patient** | fortress | −0.3 for a mover ending more than 3 rows from home; attacks on pieces that have crossed the gap ×1.3; strongest clock weights |
| **Cunning** | bait | one horror 4 or 5 is bait: +0.5 for standing one square ahead of a hidden 6 or 7; the officer behind it +2 for striking whatever took the bait |
| **Searching** | probe | VOI ×1.5 for cheap pieces; moths only as hunters or strikers; officers wait for knowledge |

- **Ordinary fights** draw from `C.TEMPERS[t].w[floor]`. Floor I is mostly Hungry and Patient. The last two temperaments of the descent are weighted ×0.4.
- **Masters** have fixed temperaments (`C.BOSSES[id].temper`): the Curator patient, the Watchman searching, the Restorer cunning, the Lodger cunning, the Vigil cunning, the Follower hungry, the Mourner patient, the Unpicker patient, the Climber patient, the Moth-Mother hungry.
- **The Sleeper and the Mare** take *mirror*, which answers the expedition's doctrine:
  - Formation → searching;
  - the Pack → patient;
  - Tunnels → patient;
  - Every face a lie → searching;
  - the tide → hungry;
  - Unreadable → cunning;
  - the Engine → hungry.
- **Phases**, worked out from the view each move:
  - opening: the first 6 horror moves;
  - middle: the default;
  - **Hunting**: 3 or fewer Lullaby candidates with `p' > 0.15`, or T < 15 while behind;
  - **Holding**: T < 20 while ahead, or a timer master's limit is near.
  - The report line says once "The horrors begin to hunt." or "The horrors hold what they have."

### 3.10 `answers`: the planner (a short table in ai.js)

`view.mods.player` is public, and the scorer already reads it through `fightOpts` for ties, Formation and the Netmender’s Pincers, so those need no answer. The planner answers only what the one-ply scorer cannot see:

| Player mod | Answer |
|---|---|
| shellGame, counterintel | VOI ×0.6 (what is learned may be hidden); certain kills on revealed pieces +1 |
| falseColors, masks (public counts) | an officer is charged 1.0 for attacking a start face when a moth or seer could probe it first. Faces are still believed in the marks. |
| lanternBack | probes are not punished: guard term ×1.3, Cunning's bait off |
| elasticDefense | prior neighbour weight ×0.8; Lullaby hunting from 3+ squares |
| unreadable | VOI ×1.4; Searching more likely |
| conscription | kills of 1s and 2s worth ×0.6 |

`aiPlan.answers` lists the mods that changed a weight this fight, and only those are shown on screen. Each entry is checked at build time against the mod names in `rules.js`. If an id has been renamed by the stacking work, the answer reads the stacked count (more copies, a stronger answer: VOI ×0.6^n).

### 3.11 The search: new `js/search.js` (FD.Search, UMD, after ai.js)

This is `hsearch.js` and `bsearch.js` made into a module, taking a view only.
- **`Search.job(view, profile, plan, rng)`** is resumable. `step(ms)` advances playouts **one ply at a time**, so a chunk never runs past one ply. `best()` returns the move.
- **Candidates**: the top `width` from `AI.scoreMoves` (noise off), plus two forced entries: the best quiet move and the best Volume-guarding move. A moth attack must then beat the safe move inside the worlds. Hard-filtered moves are never candidates.
- **Worlds**: `sampleWorld(view, weighted, rng)` draws the Lullaby first from `p'`, then each other hidden player piece from the weighted marks, within the public army counts. It builds the world with `worldFromView`, using view fields only:
  - facts and zones are the horrors' own;
  - the player's withdraws and moveOnce are guessed from public mods;
  - `ruleRng` and `rngState` are reseeded from the search stream;
  - `history` is empty, so the Asylum's movement cannot be rebuilt;
  - a masked piece keeps its face unless the marks doubt it (the Wreckers’ False Light);
  - hidden abilities are `[]` until a fight has shown them.
- **Playouts**: D plies. Each side plays `AI.chooseMove(viewFor(world, side))` at the profile's `playTemp` (0.3 at skill 3, 0.25 at 4-6 and 0.2 from 7), noise off. Each side sees only its own view of the world, so hiding keeps its value. The engine runs every twist, wake, tide and timer in the world. **Common random numbers**: one playout seed per world, shared by every candidate.
- **Leaf**: `AI.evaluate(world, 'enemy')`, symmetric, moved from `tools/playbot/players.js:40` without the player's run-level costs:
  - terminal: win +100, loss −100; a draw +60 for the horrors, because a draw ends the descent;
  - material by `val`;
  - +0.3 for each hidden own officer of rank 5+;
  - moths at their scouting value;
  - own-Volume safety: − for each opposing mover with a clear line, or a path of ≤2, to my Volume;
  - pressure: + my movers' closeness to the world's Lullaby;
  - clock: if T ≤ 20, `+(1 − T/20)·40·(share_me − share_opp)`;
  - a waking master is worth + in proportion to the turns left.
- **Choice**: the mean over worlds, plus 0.25 × the one-ply score, at temperature `profile.temp × 0.5`. With `halving`: all candidates × 2 worlds, then the best half × 2 more, and so on to 2, within the playout count.
- **Fallback**: if no world can be sampled, or `guardMs` passes before every surviving candidate has 2 worlds, the one-ply move is played and `cut` is set.

### 3.12 The phone: `js/ui.js` (ui.js:440-455)

- **The budget is a count, not a clock.** Every device picks the same move from the same stream whenever the guard does not trip. `guardMs` is a safety net only, and every trip is counted in `ev.ai.cut`.
- **`enemyTurn` becomes two steps**:
  1. When the player's move is handled, start `Run.enemyThink(run)` and step it in 10 ms slices with `setTimeout(0)` between them.
  2. Commit when both the job and the existing pause (600, 1100 or 1350 ms) are done.
  - A result whose `fightToken` is stale is dropped. `ui.busy` covers the whole think.
  - After a reload, ui.js:1360 restarts the turn, and the private stream gives the same move.
- **The thinking line**: if the job outlasts the pause by 400 ms, the report line reads "The horrors weigh their move." under a still brass hourglass (`--sk-think`, drawn in `skin.js`, 2 CSS px a pixel, lit from the top left, added to `tools/skin-preview.html`). It does not move. This is the only "thinking" sign: TERRORS.md's "The horrors consider" plate is withdrawn.
- **Input while thinking**: `ui.busy` already blocks board moves. The rules strip (T), the army tab (P), Esc and the tips stay live; Abandon (A) cancels the job by bumping `fightToken`. A test checks that pressing every key in `FIXED_KEYS` during a think neither throws nor moves a piece.
- **`tools/ai-bench.html`** runs the search on six fixed views (from `design/views.json`) at skills 3, 5, 7 and 9 and prints ms per move. The owner can open it from GitHub Pages on his phone.
- **Not built**: a Blob Web Worker. The study measured that it works on file://, in the bundle and in a sandboxed iframe. It is the fallback plan if the throttled p95 misses its target after the slice and the counts have been tuned (section 9, risk 3).
- **`tools/build-artifact.js`** adds `js/search.js` after `js/ai.js`, as does `index.html`.

---

## 4. How a player sees it (the Lamplit Archive)

- **The rules strip** (ui.js:1081 `rulesBox`) gains one line under the doctrine, headed **How they play here**:
  - the temperament on a small iron plate with its 16×16 pixel glyph (Hungry, open jaws; Patient, a shelf stack; Cunning, a palm-up hand; Searching, a shuttered lantern; Mirror, a cracked glass);
  - a row of ten iron studs with the lit ones in brass (`--sk-stud-on`, `--sk-stud-off`);
  - the skill's `say` line (listed under "The `say` lines" below; one table for the strip, the floor card and the boxes);
  - one "They know your …" line per answered relic (`C.ANSWER_LINES`).
  - It is shown on the lineup step too, so the lineup can answer it. At 390 px it wraps under the doctrine with no horizontal scroll.
- **The map and the floor card**: each floor's card (ui.js:916 `floor-intro`) gains one line, "How they play here:", with the studs for the floor's ordinary fights and that skill's `say`. An elite's and a master's node title and box add "It plays a step sharper" (elite) or "two steps sharper" (master), with their studs. This replaces TERRORS.md's `FLOOR_RULES` lines ("rash", "wary"…), which are not built.
- **The `say` lines** (`C.AI_SKILL[k].say`, rules-first, the highest band reached is shown):
  - 0: "They scout with care and hide their Volume anew each fight."
  - 1: "They guard their Volume and take what they know."
  - 2: "They count the turns and fear your 1."
  - 3-4: "They look ahead before they strike."
  - 5-9: "They weigh every move."
  - a master adds: "This master knows its own twists."
- **The end card** (ui.js:1679 `renderOver` and the fight summary) gets one line, "How they played", for example: "Patient. Their Volume stood in a corner behind two traps. The nest at f1 was a decoy." The fight is over, so nothing is given away.
- **"Show what the horrors believe"** (settings, ui.js:1727, 1909) shows the weighted guess under the sub-head "Their guess (they weigh where your pieces stand)". The player's own marks remain Deduce's.
- **Coach tips** (ui.js:50 `TIPS`), each shown once, Stratego first:
  - `volume_moves` (first battle): "The horrors hide their Volume in a new place each fight: the back row, a corner, behind water, or among traps. Some of their pieces stand still on purpose."
  - `temper` (first fight with the line shown): "Every host has a temperament, shown under How they play here. Hungry hosts come down one lane; patient ones wait for you."
  - `think` (first fight at skill 3+): "These horrors look ahead, using only what they have seen of your pieces. Hide what matters; show what misleads." (This replaces TERRORS.md's `cunning` tip.)
  - `hunting` (the first Hunting phase): "They think they have narrowed down your Lullaby. Guard it, or let them strike a decoy."
- **How to play** (ui.js:1743) gains a short section, **How the horrors play**, in five lines:
  1. They never see your hidden pieces. They keep pencil marks as you do, and learn as you do, by attacking.
  2. They guess your Lullaby is at the back. A Lullaby behind water is a fair bluff.
  3. Their Volume may be anywhere in their two rows, and a still piece is not proof.
  4. Each host has a temperament. Near the turn limit they count the strength left.
  5. They think harder on deeper floors and in elites' and masters' fights; each floor's card shows how hard. They never cheat.
  
  It sits next to TERRORS.md's "Going deeper" section (which covers the host's strength and the Terrors), and neither repeats the other.
- **No new keys.** The rules strip already opens with T.
- **Art** (all in `js/skin.js`, each shown in `tools/skin-preview.html`, no gradients, glows, rounded corners, emoji or unicode): `--sk-stud-on` and `--sk-stud-off` (5×5 art pixels), five temperament glyphs at 16×16 on the existing iron plate (`--sk-temper-hungry`, `-patient`, `-cunning`, `-searching`, `-mirror`), and the hourglass `--sk-think` (12×16). No sprite in `js/art-*.js` changes.
- **Lore** is one clause per temperament, at most.

---

## 5. Rules for honesty (each is tested in section 7)

1. **Views only.** Every AI and search entry point takes `Engine.viewFor(g, 'enemy')`, plus the horrors' own `aiPlan` and the `run.aiMemo` of what their views showed. No AI function receives `g`.
2. **Indistinguishability.** Two games with the same horror view but different hidden player kinds give the same setup, move and search result for the same stream, at skills 0, 4, 7 and 9.
3. **The pencil marks never lie.** Deduce is unchanged. The prior only reweights inside Deduce's support. The memo is keyed by side. `Deduce.ofView(viewFor(g,'player'))` is identical before and after every horror move.
4. **The prior uses only public behaviour**: square geometry, the player's moved and far flags, the library's own odds (which the player's Shuffle uses), and Lullaby squares the horrors' view showed earlier this descent.
5. **Sampled worlds are reseeded**: the horrors cannot see the future of a shuffle, a vigil or the tide.
6. **Unreadable stays unreadable**: no history in worlds, and the neighbour prior is off.
7. **Owner-only rules stay hidden**: a test fails if the AI reads a mod or use whose rule is `seen: 'owner'`.
8. **The plan is the horrors' own**: `aiPlan` holds no player id and is never in the player's view or drawn on the board before the end card.
9. **Skill buys thought, never facts.** A Terror that reveals the player's pieces does it through `Engine.callOne`, which marks the reveal in both views.
10. **The AI's stream is its own**: it never draws on the run's stream during a fight.

---

## 6. Data and saves

| Where | Field | Made |
|---|---|---|
| `content.js` | `AI_SKILL`, `HORROR_LAYOUTS`, `TEMPERS`, `BOSSES[id].temper`, `ANSWER_LINES` | static |
| `run` | `run.aiMemo` (section 3.5) | on first use |
| `run.fight` | `f.seed` if missing | at `lockLineup` |
| `run.fight.game` | `g.aiPlan` | at `lockLineup` |
| view | `strength` | engine |

- **No VERSION bump of its own** for the AI. Every field is optional. `sanitize` (run.js:46) drops a malformed `aiMemo` or `aiPlan`, and a missing `f.skill` is recomputed by `Run.aiProfile`.
- A mid-fight save with no plan is played with no roles: weaker, but legal.
- The Terror pass bumps VERSION first (TERRORS.md 6, the version chain shared with the Ordeals and Stacking designs); these fields ride inside whatever version is current when they land, and need no migrate step.
- `meta` gains only the new tip ids.
- **Seeds**: the private stream and the new setups change what a seed gives. HANDOFF says so.

---

## 7. Tests (`npm test`; search tests use tiny counts so the suite stays quick)

`npm test` runs an explicit list of files (package.json's `test` script), not a glob. **Every new test file below, and TERRORS.md's `terror.test.js` and `curve.test.js`, is added to that list in the stage that writes it**, or it never runs. Stage-end checks also open the bundle (`npm run build`, then `dist/none-of-us-may-wake.html` from file://).

`test/honesty.test.js` is one file shared by both designs: it holds tests 3-7 here and TERRORS.md 7's honesty items (the views-only check on every path including Terror 5, and a seeded `Sim.playDescent` at Terror 3 that gives identical results twice). TERRORS.md does not write a second file of that name.

**`test/ai-fast.test.js`** (stage 1)
1. The fast `scoreMoves` against a frozen reference copy (`test/fixtures/ai-ref.js`, ba11ff1's ai.js) on 60 recorded views (`test/fixtures/views.json`, from `design/views.json`) and 100 generated stress views, with the profile set to the reference: 0 mismatches at 1e-9.
2. The Deduce memo never serves one side another side's entry.

**`test/honesty.test.js`**
3. Indistinguishability: 300 positions from seeded fights. Re-deal the player's hidden kinds to another arrangement the horrors' view allows, at skills 0, 4, 7 and 9, and compare `chooseHorrorSetup`, `chooseMove`, `Search.job(...).best()` and `chooseAction`.
4. Proxy the view to log every key read: no hidden field and no owner-only mod is read.
5. Prior support: for 300 views, the support equals Deduce's, the `p'(banner)` sum to 1 while the Lullaby is hidden, and known pieces are unchanged.
6. The marks are untouched across a whole fight played by skill 9.
7. `aiPlan` holds no player id; `viewFor(g,'player')` has no `aiPlan`; a fight screen render contains no role.

**`test/horrors.test.js`** (constructed positions, each with its stream set)
8. Moths: in 200 fresh Floor I fights at skills 0, 3 and 7, a moth attacks an unmoved hidden piece on the horrors' first move in ≤10%. A moth beside a revealed player 5 never attacks it. The last moth stays home with no candidate above τ, and flies a clear line at a candidate with `p' ≥ 0.3`.
9. Free kill: a revealed player 2 beside a hidden horror 5 with nothing covering it is taken at skill 1 and up.
10. The 7: a revealed horror 7 does not step beside a moved hidden piece with `p(1) ≥ 0.3`, and may once the 1 is in the falls.
11. Guard: the only piece in front of the Volume does not leave while a player moth faces it in that column (skill 1+).
12. Clock: at turn 55, behind, a positive-EV attack is taken; ahead, a coin-flip attack is declined. Attacks are at least 1.5× more frequent at turn 50 behind than at turn 10.
13. Endgame: with 4 movers each, the hunter's path shortens over 5 moves.
14. Answers: with the Thimblerigger’s Cups a revealed weaker piece is struck that turn; with the Wreckers’ False Light an officer does not attack a start face that a moth could probe.

**`test/setup.test.js`**
15. 2,000 setups per board (all 18 floor boards), wall on and off:
    - legal (`placeArmy` does not throw), and lanes covered;
    - back row 55-80%;
    - corners together ≥10%;
    - no column above 25%;
    - no square above 15%;
    - a trap beside the Volume 35-60%;
    - each layout appears where its board allows;
    - wall masters wall;
    - the same stream gives the same layout.
16. Memory: over 200 two-fight sequences, the second Volume shares the first's column ≤15%.
17. `{ classic: true }` reproduces today's distribution exactly.

**`test/search.test.js`**
18. The search always returns a legal move, is deterministic for a stream and count, and gives the one-ply move at count 0. It handles an armed extra move, Forward! and a master waking mid-playout. With a mocked clock it falls back past `guardMs` and sets `cut`. `chooseAction` and `chooseTrade` still come first.
19. `Run.enemyThink` stepped in 10 ms slices gives the same move as `Run.enemyMove`.
20. `Engine.shareOfView` equals `strengthShare` on 300 positions.

**Ladder and data**
21. `AI_SKILL`: temperature never rises, each skill's layers include the one before, the skill never falls with floor, kind or Terror, a master is at or above its floor's fights, and the clamp holds.

**Saves**
22. A mid-fight save without `aiPlan` resumes and plays. A garbage `aiMemo` is dropped. A save made mid-think (the job not committed) resumes on the horrors' turn and plays the same move as an unbroken run.

**Words and screen**
23. `C.AI_SKILL[k].say` exists for every row; the floor card, the rules strip and a master's box print the line of the fight's own skill; no printed line names a number from `C.AI_SKILL`.
24. Every coach tip id added here (`volume_moves`, `temper`, `think`, `hunting`) is in `TIPS` and fires once; How to play contains the "How the horrors play" heading.
25. Every new `--sk-*` token named in section 4 is defined by `skin.js` and appears in `tools/skin-preview.html` (a string check, as the existing skin tests do).

**Existing tests to update**: run.test.js:308-320 (masters set up at every skill), and any seed-pinned horror moves in tempo.test.js, wake.test.js and bot.test.js. The deception tests rerun unchanged: masks must still fool.

**Browser check** (`tools/browser-check.js`, Playwright with the preinstalled Chromium, not in `npm test` and not a package dependency; one script shared with TERRORS.md 7's screenshots of the seals, the set-out sheet and the HUD tag), on file://index.html and on the bundle:
- 40 horror moves on Floor VI at skill 7 and at skill 9 under `Emulation.setCPUThrottlingRate` 4;
- p95 think time, the longest chunk (PerformanceObserver long tasks), and cut rate;
- the board stays responsive;
- a stale result after a reload is never applied.

---

## 8. Measurement: the bot and analyze.js

- **Frozen yardstick.** `tools/playbot/ref-ai.js` is the fast port with the reference profile and ba11ff1's constants. The smart bot's candidates and playouts (players.js:202, :228) and the naive player use it, so improving the horrors never moves the bot. Its policy is recorded in each output file.
- **Telemetry.** Port `design/audit/harness.js` into `tools/playbot/telemetry.js`, fed by `ev.ai`. For each horror move it records skill, temper, phase, attack, attacker kind, target knownness, `p'`, VOI, result, Volume layout and square, whether the Volume was unguarded, whether a sure kill was available and taken, share and T, ms, playouts and cut. For each fight it records the first moth attack's turn, moths alive at turns 3 and 10, the elimination rule's rank of the true Volume at turns 1, 10 and 20 (`design/audit/vol.js`), the 7's cause of death, timeouts, and attacks in turns 1-15 and 46-60.
- **`batch.js` flags**: `--horrors legacy|new` (legacy = ba11ff1's ai.js, for matched A/B), `--skill N` (force), `--ai-off guard,bluff,…` (ablation), `--terror N`. These are the only AI flags: TERRORS.md's `--cfg '{"brain":…}'` is not built. The telemetry module is one file for both designs; TERRORS.md 8 adds its curve fields (S, H, met, bound, relics, Terror) to the same per-fight record, and its floor snapshots (`--mode floor --from snaps.json`) are how the per-floor rows below are measured with enough Floor V-VI entries.
- **`analyze.js`** gains a `=== horrors ===` block that prints each metric against its target, marked PASS or FAIL, plus a curve table (wins by floor and kind, and the share of descents each floor ends).
- **All targets are against the smart bot** at `{samples:2, depth:3, width:4}` on matched seeds. The naive bot is reported too, but it is the same AI on both sides and is never evidence on its own.

### Targets

| Metric | Base ba11ff1 | Target |
|---|---|---|
| First moth attack on turn 1-2 (share of fights with one) | 85-90% | ≤ 20% |
| Moths dead by turn 3 / turn 10 | 61-65% / 74-79% | ≤ 25% / ≤ 50% |
| Moth attacks won | 6-9% | ≥ 25% |
| Moth attacks into a known stronger piece with no draw-back | rare | 0 |
| Volume on the back row | 100% | 55-80% |
| Largest Volume column share / largest square share on a board | 16.7% / – | ≤ 25% / ≤ 15% |
| Corners together | ~6% | ≥ 10% |
| A trap beside the Volume | 97-98% | 35-60% |
| Same Volume column in consecutive fights of a descent | high | ≤ 15% |
| Elimination rule first at turn 20 / top two | 70% / 87% | ≤ 35% / ≤ 55% |
| Turns with the Volume unguarded and a player mover within 3 | 15.2% | ≤ 3% |
| Certain kills taken | 24% | ≥ 70% |
| The 7 lost on its own attack into a hidden piece | 13 of 120 fights | ≤ 5 of 120 |
| Timeouts | 47.5% | ≤ 30% |
| Attacks in turns 46-60 against 1-15, when behind | 1.0× | ≥ 1.5× |
| **Controlled fights** (Grand Army, fixed extras, no relics, 24 per row): ordinary fights, Floors I-VI | 100/100/75/83/58/75 | about 88/80/70/60/52/45; each floor ≥5 points under the last; Floor I ≥ 82% |
| Controlled: masters, Floors I-VI | 83/67/58/17/17/17 | about 72/62/52/42/34/28; below the same floor's ordinary fights; Floor VI ≤ 35% |
| **Ladder test** (one board and army, skills 0-9, 40 fights each) | – | non-increasing within ±5 points; skill 9 ≥ 30 points under skill 0 |
| Terror hook (+1 skill), controlled Floors IV-VI | – | ≥ 5 points lower |
| **Real descents** (84, seven expeditions × 12): share of Floor I entries that end the descent | 40% | interim gate after the AI passes, before the host curve: ≤ 30%. The final gate is TERRORS.md 11's curve table (12-20% on Floor I, rising to 30-45% on Floor VI) |
| Real descents: share ending per floor entered, Floors III-VI | 24/45/33/25 (saw-tooth) | rising (final numbers: TERRORS.md 11) |
| Node ms per horror move, p95, skills ≤4 / skill 7 / skill 9 | 5 (no search) | ≤ 120 / ≤ 300 / ≤ 450 |
| Chromium at 4× throttle, p95, skill 7 / skill 9 | – | ≤ 1.2 s / ≤ 1.6 s |
| Longest main-thread chunk, unthrottled | – | ≤ 50 ms |
| Guard trips (cut) at 4× throttle | – | ≤ 10% of searched moves at skill 7, ≤ 2% at skills ≤ 5; 0 in Node, tests and the bot (no guard there) |
| Honesty mismatches, errors, illegal moves | 0 | 0 |

The controlled and descent targets for Floors III-VI need the companion host fixes (stage 8). Without them, the AI alone cannot outpace a roster that doubles. `--horrors legacy` A/B shows which part did what.

---

## 9. Stages (each a few hours; at the end of each: `npm test` and `npm run build` pass, the bundle opens from file://, then commit and push to the session branch and fast-forward `main`, per CLAUDE.md)

These stages are units of work. **The order they are built in, interleaved with the Terror stages, is TERRORS.md section 10** (the merged build order, passes P1-P9). In short: the Terror frame and the five Terrors come first (P1-P2), then S1-S2 (P3), S3 (P4), S4 with the floor card's skill line (P5), TERRORS.md's host curve (P6), S5-S6 (P7), S7 (P8), and the tuning and docs with S8 (P9).

**S1. Speed and yardstick.**
- Port `design/ai-fast6.js` into `js/ai.js` (`scoreMoves`, `beliefs`) with the Deduce memo keyed by side.
- Freeze `tools/playbot/ref-ai.js` (the fast port at ba11ff1's constants) and point the smart and naive bots at it.
- Add the AI's own stream (`f.seed`, `aiRng`, `setupRng`) in run.js, and `strength` in `VIEW_TOP` with `Engine.shareOfView`.
- Port the audit hooks into `tools/playbot/telemetry.js`, with the `=== horrors ===` block in analyze.js and the `--horrors legacy` flag.
- Tests 1, 2 and 20. No behaviour change apart from seeds.
- Record a baseline battery against the smart bot (6 floors × fight and master × 12, plus the controlled rows) in HANDOFF.

**S2. Moths and honest values.**
- `C.AI_SKILL` with skills 0-2 (no search yet), `Run.aiProfile`, `opts.profile`.
- In ai.js: `weighBeliefs` (the prior without memory), `VOLUME_WORTH`, the lottery gate, VOI, hard filters, the moth's scouting and reserve value, probe gate, screen and late lane, the cautious 7, the player-knowledge model, `hunt`, and the flat and full `guard`.
- Point "Show what the horrors believe" at the weighted guess.
- Tests 3-6 and 8-11 (honesty with skills 0-2).
- Measure the moth rows, guard and certain kills against the smart bot.
- This answers the owner's first complaint.

**S3. The Volume library.**
- `AI.chooseHorrorSetup` with the six layouts and `C.HORROR_LAYOUTS`, decoys, roles and stay costs, `g.aiPlan`, `run.aiMemo` (layouts, columns, Lullaby squares seen) with sanitize.
- The player's default layout and Shuffle use the library, with `classic` on the very first fight of the first descent.
- The end card's "How they played" line and the `volume_moves` tip.
- Tests 7 and 15-17, 22.
- Measure the placement rows and the elimination rule.
- This answers the second complaint.

**S4. Sound play.**
- `seven`, `clock` (with phases), `bluff`, `memory` in the prior, `endgame`, and `twists`.
- Skills 0-9 in `AI_SKILL` (search rows inert until S5).
- The words that make the ramp visible: the floor card's "How they play here" line with studs and `say`, the elite's and master's step-sharper line, the `hunting` tip, How to play's "How the horrors play", the studs in skin.js and skin-preview.
- Tests 10, 12, 13, 21 and 23.
- Measure timeouts, late attacks, the 7 and the ladder test at skills 0-2.
- First natural point to ship the improved horrors to players.

**S5. The search (Node).**
- `js/search.js`: job with per-ply steps, candidates with the forced quiet and guard entries, `sampleWorld` from the weighted marks, honest-view playouts, common random numbers, halving, `AI.evaluate`, and the `when` gates.
- `Run.enemyThink`, `enemyCommit` and `ev.ai`; `enemyMove` runs the job synchronously.
- Load it in index.html and `tools/build-artifact.js`.
- Tests 3 (skills 4, 7, 9), 18 and 19.
- Run the ladder test (skills 0-9) and the controlled rows; tune the search columns only.

**S6. The browser.**
- `enemyTurn` split into a sliced job with the pause overlap and the stale-token guard.
- The thinking line and `--sk-think` in skin.js and skin-preview.
- `tools/ai-bench.html`; `tools/browser-check.js` under 4× throttle on file:// and the bundle.
- If p95 misses, lower the skill 6-9 playout counts first. Build the Blob worker only if counts would fall below the skill 5 row.
- Screenshots at 390 px and on desktop.

**S7. Temperaments, planner and words.**
- `C.TEMPERS`, `BOSSES[id].temper`, mirror, the temperament weights in `score` and setup, and the phase report lines.
- `ANSWERS` and `C.ANSWER_LINES`, with mod names checked against rules.js and the stacking counts.
- The temperament plate and its glyphs on the "How they play here" line (skin.js, skin-preview), and the `temper` and `think` tips (the studs, `say`, `volume_moves`, `hunting` and How to play came in S3-S4).
- Tests 14, 24 and 25.
- Measure that the temperaments do not raise timeouts above target.

**S8. Terror hook and tuning** (the host curve itself is TERRORS.md 3.2, built in pass P6; this stage does not re-cut `SCALE_S`).
- The Terror hook: `terrorBonus` reads `aiSkill` and `aiSkillMasters` from `C.TERRORS` rules in force (0 for the shipped five), and the reserve "They Watch Closer" is defined with `aiSkill: 1`, switched off.
- Run the full batteries (controlled, 84 descents, ladder, Terror 0 against +1) against section 8.
- Tune `C.AI_SKILL`, layer constants and layout weights only.
- Report every miss in HANDOFF. Update README, ROGUELIKE section 7 and HANDOFF.

---

## 10. Decisions taken without the owner

1. **Spine: judgement first, search on top.** The fixes for both complaints are heuristic and on at every skill. Search starts at skill 3 (the Floor II master, and Floor IV fights), not on Floor I. This is because Floor I already ends 40% of descents, and the search study showed even a small search cuts the player's Floor I wins from 80% to about 50%.
2. **Budget by playout count; main-thread slicing, no worker.** Every device chooses the same move. The pause the game already has hides the think. The Blob worker stays a measured fallback plan.
3. **The AI's own random stream**, from the fight seed and the turn. Rewards no longer depend on how the horrors played, and a reload replays the same move. Every seed's outcome changes once; HANDOFF says so.
4. **Your Shuffle and default layout use the same library** as the horrors, except the very first fight of the first descent, which keeps the classic layout so the coach's first lesson (Lullaby at the back) holds. A player who never rearranges is therefore not an easy mark, and the horrors' prior is honest public behaviour.
5. **The horrors remember within a descent**, from skill 3, but only Lullaby squares their own view showed. They also remember their own layouts, to vary them. Nothing carries between descents.
6. **The skill is shown**: studs, a temperament plate and one phrase under "How they play here", plus studs on the map. This makes "harder as you descend" visible and teaches the player what to expect.
7. **Temperaments are in, and masters have fixed ones.** They give each fight a readable face and vary the horrors without scripts. The Sleeper and the Mare take a temperament that answers your expedition's doctrine.
8. **A small planner** answers only what the scorer cannot already see (knowledge-hiding relics, faces, the lantern, the False-Bottomed Valise, Unreadable, the Draft Wheel), and names only what it answered.
9. **No new master actions.** The Ordeals design (`design/BOSS_MODIFIERS.md`) and the Terror design own the masters' printed rules. `chooseAction` and `chooseTrade` already play any action they grant. The Ordeals' own AI helpers (`AI.pickSwap`, `AI.pickPuppet`) are written in this file's style (views only, the AI stream) and join `honesty.test.js` when that design lands.
10. **The Terror hook is a rule flag, unused by the shipped five.** Reconciled with TERRORS.md (decision 2 there): the skill rises with the floor at every Terror, so no shipped Terror adds skill. The hook stays for the reserve "They Watch Closer" (`aiSkill: 1`). The earlier recommendation (Terror 2 +1, Terror 5 +1 masters) is withdrawn; it would also have put skill 9 (the heaviest phone cost) into the shipped game.
11. **A draw is worth +60 to the horrors in the search**, near a win, because a draw ends your descent. The clock term and the timeout target keep this from turning into turtling.
12. **The companion host fixes are TERRORS.md's** (section 3.2, pass P6), not repeated here; the descent targets cannot be met by play alone.
13. **The Asylum stays unread.** Its blanked movement turns off the neighbour prior, and the horrors are weaker against it by design.
14. **No save VERSION bump of its own.** Every AI field is optional and made on first use, inside the version the Terror pass sets.
15. **One skill table for both designs.** `C.AI_SKILL` (skills 0-9, masters two steps above their floor's fights, elites one; on Floor I one and none, docs/combat-results/BALANCE.md) replaces TERRORS.md's `C.BRAIN` (tiers 0-5). Search begins at skill 3, so Floor III fights and the Floor I master play one-ply, where `BRAIN` had them search.
16. **The main-thread sliced job replaces TERRORS.md's Blob worker.** One code path on every host. The worker stays the measured fallback (section 3.12).
17. **The Floor I softening and the AI pass are tuned together.** The AI's interim Floor I gate (section 8, at most 30% of entries end the descent) and TERRORS.md's final curve (12-20%) both bind Floor I. Where they pull apart, the curve wins, and skill 0 is softened first (temperature, then layouts) before any host number moves.

## 11. Risks

1. **Floor I becomes the wall.** Mitigations: skill 0 keeps a high temperature, the flat guard only and no search, and the gate holds Floor I ordinary fights at ≥82% in controlled fights. If Floor I's end share rises, the first levers are dropping Lake shadow and Corner at skill 0, then raising temp.
2. **The horrors turn passive.** Sentinels, decoys, Patient and the draw value could raise timeouts. The stay costs fall away under threat, from turn 40 and in Hunting or Holding, and the timeout target watches for it.
3. **Phone time.** The counts are calibrated on a desktop. Chunks are one ply, and the guard keeps a partial result with at least 2 worlds. The cut rate is logged. Tune the counts first, then the worker.
4. **Yardstick drift.** The bots are frozen to `ref-ai.js`. Every A/B names its bot policy.
5. **Leaks through the memo or the plan.** The memo is keyed by side; tests 2-7 cover the rest.
6. **The stacking and Ordeals work moves mod names and adds master rules.** The planner reads names checked at build time. The search runs every rule through the engine, so new rules are understood in the worlds without AI code.
7. **Complexity.** ai.js grows from 456 lines to about 1,000, and search.js is about 350. Each layer is a named function with its own constant block, so S8 tunes numbers, not code.
