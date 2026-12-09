# The roguelike layer: armies, modifiers and rewards

This plan turns the descent into an army-building roguelike without loosening the Stratego at its centre. It answers the owner's nine-point brief and his later ruling that **revealing hidden pieces is allowed as a power-up**. It merges three design angles (intelligence and deception; fortification and engineering; mobility and the army economy), written on 30 November 2026. It was revised the same day after two reviews; again on 1 December 2026, after the owner removed the listening mechanic (horrors make no sounds) and took the Ranks box, the Inspect panel and the Field notes off the fight screen; and a third time the same day, after the owner replaced the Command budget with a flat cap of 13 pieces and horrors that scale on the strength you field (section 4). All three sets of changes are listed at the end of section 10. Nothing in it is built yet.

Each item names the files and functions it touches. Line numbers are as of commit c19e5c2 (the sounds' removal) and will drift; the function names are the anchor. `js/ui.js` numbers are the least reliable, because the fight screen is being reworked. Each pass in section 9 fits in one session.

It sits beside `docs/VARIETY.md`, it does not replace it:
- VARIETY item 1 (masters' doctrines) is built. This plan reuses that path: a master's doctrine is mods on the horrors' side, and so is any rule from this pool given to a master later.
- VARIETY item 13 (callings) folds into the Drill lane of the reward screen (section 6).
- VARIETY item 3 (Nerve) **must** land before the two power-ups that charge sanity (the Missing Courier’s Dispatch, the Masonry Lens). They are scheduled after it (pass 6).
- VARIETY still builds on sounds in places written before their removal: its principle 2 ("Sounds are the model"), the room tell that names heard sounds (item 5, `roomTell`'s `heard`, `run.sounds` dealt in `newRun`) and its "Sounds through the door" exclusion. Those parts are stale since c19e5c2, and nothing in this plan depends on them.
- VARIETY's "Dropped" list said "no new way to see a hidden piece". The owner has since overruled that for earned power-ups. Section 2 says how reveals stay limited, and section 10 asks him to approve the new wording of the CLAUDE.md rule.

## 1. Where we are

### The loop
- Six floors. Each has a map of three rows of rooms and then the master. A descent visits four nodes a floor: about 15 fights in all, plus traders, rest sites, recruits and events.
- A fight is Stratego on an 8×8 board, set up two rows deep, three layouts per floor (`Engine.BOARDS`). Seven ranks: 7, 6, 5, 4, 3 (clears traps), 2 (runner or seer), 1 (assassin or martyr), plus traps and the Volume (the player's is the Lullaby).
- Learning is by attacking. Hints: movement (a mover is not a trap or the Volume; a runner runs) and pencil marks (`Deduce`) that show exactly what each hidden horror could still be. Horrors make no sounds: the listening mechanic is gone (`run.sounds`, `run.heard`, `Run.learnSounds`, `C.SOUNDS` and `C.SOUND_KINDS` no longer exist). At c19e5c2 `js/ui.js` still holds dead sound text that never runs or is never reached in a fight (the `sound` coach tip at 58, `ev.learned` at 288, `SOUND_LINE` at 382-391, the "heard" fact at 924-926, the "What you have heard" column at 1032-1047) and one live line, the How to play bullet at 1190; pass 1 removes them if the fight-screen rework has not.
- One outright reveal already ships: the Asylum's track, **Case files**. Each master destroyed opens a file, and every later fight starts with one more hidden horror revealed, never the Volume, up to 3 (the party flag `STARTS.asylum.run.caseFiles`, read as `effects(run).run.caseFiles`; the count `run.mastersSlain`, raised in `endFight` at run.js:523; the reveal loop in `Run.beginFight`, run.js:354-361).
- The fight screen: the board in the middle, flanked by the two army columns (yours left, theirs right, by rank; horrors grey until found, the fallen crossed out). Above it a one-line report holds the latest event. Hovering or tapping a piece, an army-column entry or an Eye opens a details card beside the board, never over it. The party action buttons sit in a row under the board. There is no Ranks box, no Inspect panel and no Field notes. That is the owner's ruling; at c19e5c2 `ui.js:690-692` still draws all three (`renderInspect`, `renderRanksBox`, `ui.log`), and the rework in progress removes them. This plan assumes the new screen.
- At the turn limit (60), the side with more surviving movers wins (`checkEnd`, engine.js:619-625: 100 a mover plus its rank).
- Smart bot, Grand Army, depth 0: 53% of descents and 96% of fights won, median 31 turns.

### Army persistence is already in, and stays
- `Run.endFight` (run.js:489) stands every fallen piece up again after a won fight. "As in Stratego, a fight is a fight."
- A lost or drawn fight ends the descent. The Witch Bottle turns one loss into a retreat.
- Nothing in this plan changes either rule. Losses inside a fight stay real: a fallen piece is gone for the rest of that fight. This plan makes some losses feed rules (the Last Telegram, the Draft Wheel, the Fallen Officer’s Sword, the Missing Courier’s Dispatch), so a sacrifice buys something.
- The only lasting loss is one the player chooses: dismissing a piece (section 4).

### What already bends the rules
| System | Where | Count |
|---|---|---|
| Relics | `Content.RELICS`, merged by `relicEffects` into `mods` (engine) and `run` flags | 18 (17 and the start relic) |
| Abilities | `Content.QUIRKS`, rolled on new pieces, tiers 1-3, plus the Marked curse | 13 + 1 |
| Expedition doctrine and track | `Content.STARTS[party].mods` / `.run` | 7 parties (`STARTS.library` is the Grand Army under its old id, kept for old saves) |
| Masters | `Content.BOSSES`: doctrine (`bossDoctrine`) and twists (`Engine.checkEnd`) | 12 |
| Party actions | Forward!, sleight, raise (`Engine.useForward`, `sleight`, `raiseOne`) | 3 |
| Information | disguises (`canMask`, `maskRoom`), withdrawals, the tide, the Eyes, the Asylum's Case files | |

### What is weak
1. **Fielding is not a choice.** Every board holds 16 deploy squares, so 15 pieces and the Volume always take the field. `defaultFielded` sorts by a fixed order with the trap last. Grand Army plus three recruits fields no trap by default.
2. **Quantity is neutral.** The horrors scale with your mover count (`C.SCALE`), so one more cheap piece brings roughly one more horror.
3. **Abilities are never chosen.** They are always rolled (`rollAbility`).
4. **Several choices are not choices.** Stair reinforcements are automatic. Camp: Train beats Rest because sanity barely matters. Events: "pay sanity, gain X" nearly always wins.
5. **Relics that rarely matter:** Service Revolver (only 7 against 7), Salt Line (narrow), Laudanum, Smelling Salts, the Ratcatcher’s Tally Stick.
6. **No shared rule machinery.** Every rule is an inline `if` spread over `startBattle`, `movesFor`, `outcome`, `fightQuirks`, `applyMove` and `checkEnd`. The fight's text cannot say which rule decided a fight.
7. **Information leaks and drift**, which must be fixed before any new rule reads or writes facts:
   - Piece ids encode setup order: `e0` is always the banner, `e1..` the traps.
   - `viewFor` copies every piece field, so a new field is public by default. `killedBy` already leaks the type of a re-hidden Shade.
   - `sleight` does not clear the opponent's facts.
   - `canMask` lets any piece wear the Volume's face. The AI then rules the real Volume out.
   - The fight inputs are built in four places that drift: `Engine.fightQuirks` (415), `AI.posQuirks` (ai.js:112, misses Rallying) as used by `AI.estimate` (124) and the `out` helper inside `scoreMoves` (190), and `oddsOpts` (ui.js:126).
   - Deduce rules out a trap for any moved piece, so the AI's marks are wrong when a Chalk-in-the-Pocket trap walks.
   - Case files reveal in `Run.beginFight` straight through `Engine.reveal`, outside the engine and with `rand(run)`: nothing marks the face as a rule reveal in the horrors' view, and no cap counts it with other reveals.
   - `sampleWorld` (players.js:69, the `clone(g)` at 85) clones the true game, so the bot's rollouts can read hidden state.
8. **The bot does not use** Forward!, sleight, raise, refits or reserves. Its telemetry does not record offers, so there are no pick rates.

## 2. Principles

1. **A modifier is a conditional exception to an existing rule.** It names a moment ("when your 2 is destroyed", "when the fight starts", "once a fight, instead of moving") and the rule it bends. No +1 ranks, no hit points, no percentages in combat. Combat stays deterministic: a modifier may change who wins a tie, who takes part, or what a fight reveals, and it is always printed.
2. **It must change what a good decision is.** Each one changes the value of an existing rank, a placement or a sacrifice. A modifier that only scales a number does not go in.
3. **Both sides run one path, with one exception.** Every rule is switched on by a key in `s.mods[side]` (or an ability on a piece) and runs through the same engine code for either side, so a master can carry any rule from this pool as its doctrine. The exception: a rule that would make an observer forget what it watched (Shade today) stays a player-only ability and is never given to a master. Every other identity change writes an honest zone fact instead (3.6), so the marks stay exact for a human and the AI alike.
4. **Every rank keeps its Stratego role.** No new ranks. A specialist is an existing rank plus a named ability.
5. **Pieces never die between fights; a lost fight ends the descent.** Lasting loss only by choice (Dismiss).
6. **Every expedition keeps one doctrine and one track.** Relics add to a party and never replace its doctrine. A relic that extends a doctrine is offered **only to the party that owns it** (the Hobnailed Boots only with Forward!, the False-Bottomed Valise only with sleight). No relic hands another party a doctrine.
7. **Boards stay 8×8, set up two rows deep, three layouts a floor.** No rule places a piece outside the deploy rows at setup, and no rule changes a deploy row.
8. **Clarity.** Every firing is named in the one-line report above the board, with the relic's icon, and what it taught stays on the piece's details card with its reason (3.9). Every rule in force is listed before deployment, for both sides. Every card says what it works with and what it works against.
9. **Choice over automatic upgrades.** Rewards are a small hand of cards with real costs.
10. **Every new thing ships with:** pixel art (an `r_*` relic icon or an ability badge), one coach tip, one How to play line, a test, and the bot taught to use it. Rules-first text: the card leads with the rule.

### How intelligence works

There are three tiers. Attacking stays the main and surest way to learn.

**Tier 1, proof: attacking.** Every fight reveals both pieces. It is the only source with no cap.

**Tier 2, partial information.** It never names a piece. It rules kinds out, and it is always true:
- comparisons ("rank 4 or higher", "outranks the piece that destroyed your 2");
- neighbourhoods (for each hidden horror beside a square, one comparison: The Last Telegram, Captured Orders, the Gamekeeper’s Tripwire);
- counts over a zone ("1 trap left in their front row");
- mover or static ("not a trap").

Each one is written as an exclusion into `s.facts[observer][id]` (or a zone into `s.zones`) by `fx.learn` / `fx.zone`. Deduce reads both and stays exact: the pencil marks get tighter, never wrong. Bluffing survives, because a partial fact leaves several kinds open. Partial information is budgeted too: section 8 counts a horror as **identified** when its candidates reach one kind, whatever the cause, and caps how early that may happen.

**Tier 3, outright reveals: power-ups.** The owner has allowed these. Each one follows seven rules:
1. **Earned and costed, at a fixed price** printed on the card that no other rule waives: a runner's life and 2 sanity (the Missing Courier’s Dispatch), the turn and the prodder's identity (Prodding Rod), 2 sanity a sight (the Masonry Lens), a master destroyed for each file (Case files). The Leaf's free sights and Smelling Salts do not waive these prices. Case files also pay a sighting's ordinary sanity, as every sighting does today; that part is not the card's price, so the Leaf and Smelling Salts still apply to it.
2. **Capped per rule:** each card names its own uses a fight.
3. **Capped in total: Sights.** Every side starts each fight with **3 Sights** (`s.uses[side].sights`, a public counter shown under each army column: "Sights 3/3"). Every outright reveal by a rule spends one, from any source, the Asylum's Case files included: they are spent first, when the fight starts, so an Asylum with three files has no Sight left for power-ups that fight. At 0, a rule that would reveal does nothing (its report line says "no Sight left") and an action that would reveal cannot be used. Fights, the tide, twists, the Eyes watching your pieces, exposeOne, Marked and the depth-5 `callOne` do not spend Sights.
4. **Public:** the revealed piece is marked `seen: 'rule'` in both views. The horrors know it is known and stop paying to hide it.
5. **Never aimed at the Volume:** no power-up reveal can show the Volume. (One exception since 9 Dec 2026: the Spirit Trumpet, the legendary relic that took the Probe's place as a base rule, reveals any hidden horror beside a piece of yours, the Volume too, as the owner worded it.) The Missing Courier’s Dispatch never reaches the opponent's back row; the Masonry Lens’ Eyes stand in the middle rows; Prodding Rod reveals only traps, and only with a revealed 3 standing beside the target; Case files never pick the Volume (as today). The Volume is found by attacking or by the tide.
6. **Never a kill:** a revealed 6 still needs your 7.
7. **Budgeted:** a typical build reveals at most one horror a fight without attacking, and the Sights cap holds the strongest at three. The Asylum reaches three through Case files alone from its third master on; they buy nothing more (no kill, never the Volume, no Sight left over). Section 8 sets the targets.

Re-hiding is the other side of the same coin: The Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise, the Thimblerigger’s Cups and the existing Shade. Every re-hide or identity trade (except Shade) writes what is still true as facts and zones (3.6), so marks loosen and never lie. **At most one Volume relocation a fight, from all sources together**, and only the False-Bottomed Valise can do it.

## 3. Architecture

One rule registry, one engine path, both sides.

### 3.1 Files
| File | Change |
|---|---|
| `js/rules.js` (new) | The registry: every rule's mechanics, as `install(Engine)`. Loaded right after `engine.js` in `index.html`. In Node, `engine.js` calls `require('./rules.js')(Engine)` after setting `module.exports`. `tools/build-artifact.js` inlines it with no change, because it inlines every `<script src>`. |
| `js/engine.js` | `defineRule`, `fire`, `ACTIONS`, `useAction`, `explain`, `fightOpts`, a shared `fightQuirks`, `reachOf`, `learn`, `forget`, `trade`, `enterPiece`, `prodOne`; `reveal(s, p, cause)`; counters (including Sights) in `startBattle`; a whitelist `viewFor`; shuffled ids in `placeArmy`; the time limit scored by the share of strength standing (`Engine.STRENGTH`) in `checkEnd`. Deletes `senseAround`. |
| `js/deduce.js` | `deduce(pieces, army, facts, opts)` with `opts.zones`, `opts.staticSteps`, `opts.shownMay`, `opts.farTypes`; relaxation reordered (section 7). |
| `js/ai.js` | Uses `Engine.fightOpts` and `Engine.reachOf`; `makeValuer` reads each rule's `ai.value`; `chooseSetup` takes `avoid` and `spreadTraps`; new `AI.freeActions(view)` and `AI.chooseDeploy(view)`; handles extra-move states and passes. |
| `js/run.js` | `Run.TRIGGERS` for run-level rules; the cap and strength scaling (`strengthOf`, `hostList`, `shrinkSteps`, `defaultFielded` from `run.lineup`, `benchAdd`/`benchRemove`/`benchSwap`, the roster cap, the two-step deploy); reward lanes, pity, the stair choice, camp Study and Dismiss; `relicDraw(run, source)` replacing bare `giveRandomRelic`; Case files moved out of `beginFight` into the registry (3.8); `sanitize` on load. |
| `js/content.js` | Relic records gain `tags`, `works`, `against`, `floorMin`, `party`, `order`; `FIRED[rule](entry, observer)` sentences; new `QUIRKS`; `SPECIALISTS`; `CAP`, `ROSTER_CAP`, `SCALE_S`, `OVER_S`, `TRAP_STRENGTH`, `STRENGTH_RARE`, `RARITY_ODDS`, `PROVISIONS`. `C.rules` lists player relic effects on a rank. |
| `js/ui.js`, `css/style.css` | `handleEvent` loops over `ev.fired` into the one-line report; one button per action in the row under the board; the two-step deploy with the lineup bar ("Pieces 13/13 · Horrors: ...") and the horrors' army column updated live; new offer cards; a "Rules in force" card; the Sights counter under each army column; fact badges and per-ability badges on the board; the details card shows why each fact holds, and scrolls. Nothing is added back to the side of the screen: the board stays the largest thing on it. |
| `js/art-icons.js` | One `r_*` icon per new relic, one badge per ability, a barricade tile, a Sight pip. |
| `tools/playbot/*` | Action candidates, deploy actions, fielding, reward scoring, a view-built `sampleWorld`, telemetry (section 8). |
| `test/rules.test.js` (new) | Added to `npm test`. |

### 3.2 A rule
```js
// js/rules.js
Engine.defineRule({
  id: 'transmission',            // also the key in s.mods[side] unless `mod` or `quirk` is given
  quirk: null,                   // or an ability id: active per piece that carries it
  uses: m => 2,                  // per-fight count, put into s.uses[side][id] by startBattle; omit for no limit
  seen: 'all',                   // 'all': both sides are told and the counter is public; 'owner': only the holder
  reveals: false,                // true: every reveal it makes spends a Sight and passes the Sights check
  depth: 1,                      // the deepest event depth its effects may need (checked at registration, 3.3)
  on: {                          // hooks (3.3)
    killed(s, ctx, side, fx) {
      if (/* condition */) { fx.learn(side, id, types, 'transmission'); return { ids: [...], data: {...} }; }
    },
  },
  moves: { extend(view, p, list) {}, filter(view, p, list) {} },   // optional, view-computable only
  combat: { stage: 'tie', apply(r, att, def, o) { return r; } },   // optional, pure
  positional(view, p, foe, attacking) { return []; },              // optional: extra quirks, public facts only
  action: null,                  // optional (3.4)
  ai: { value(view, side, type) {}, reach(view, q) {}, hideCost(view, side, p) {}, setup(view, side) {} },
});
```
- A rule is **active for a side** when `s.mods[side][rule.mod || rule.id]` is set (relics, doctrines and master doctrines all set mods), or, for an ability rule, when a living piece of that side carries the quirk (`ctx.piece` is then that piece).
- `fx` is the only way a rule changes the game. Effects are queued and applied after every rule has tested the hook:

| `fx` call | Does | Built on |
|---|---|---|
| `fx.learn(obs, id, types, why)` | adds excluded types to `s.facts[obs][id]` and `{rule, out}` to `s.factWhy[obs][id]` | `s.facts` (deduce `exclude`) |
| `fx.zone(obs, ids, type, n, why)` | a count over a set of pieces (3.6) | new `s.zones[obs]` |
| `fx.reveal(id, cause)` | `reveal()`, then `checkMaskContradictions`; for a `reveals` rule, spends a Sight first and refuses at 0 | `reveal` (engine.js:280) |
| `fx.hide(id)` | face down again, `forget` (Shade only) | the Shade pattern (509) |
| `fx.trade(aId, bId, eligible)` | identity trade at fixed squares, both face down, facts rewritten (3.6) | `sleight` (558) |
| `fx.enter(side, spec, {revealed, near})` | a piece stands up on the back row | `raiseOne` / `mendOne` generalised into `enterPiece` |
| `fx.arm(side, extra)` | an extra move (3.5); granted only if a legal move exists under its lock | Forward! (523-530) |
| `fx.terrain(r, c, lake)` | raises or clears a lake square | `s.lakeGrid` |
| `fx.spend(side, id)` | spends one use | `s.uses` |

### 3.3 Events
| Event | Emitted from | `ctx` |
|---|---|---|
| `deploy` | start of `startBattle`: applies the deploy choices each side queued (`s.deployChoices[side]`) | `{ choice }` |
| `fightStart` | end of `startBattle`, before `checkMaskContradictions` (engine.js:254-277) | `{}` |
| `moved` | `applyMove` after the position update, non-attacks (476-491) | `{ piece, from, to, span, how: 'step'|'run'|'tunnel'|'pack' }` |
| `attackResolved` | `applyMove` after `resolve` and the withdraw block (493-505) | `{ attacker, defender, result, would, by }` |
| `killed` | the kill block (506-514), once per fallen piece; also kills a rule causes | `{ piece, killer, cause }` |
| `revealed` | `reveal(s, p, cause)` (280), the one place every reveal passes | `{ piece, cause: 'fight'|'start'|'eye'|'twist'|'tide'|'rule' }` |
| `afterMove` | 516-522 | `{ mover }` |
| `turnEnd` | `checkEnd`, per side, counted in `s.moves[side]` (replaces the enemy-only `s.enemyMoves` at 594) | `{ side }` |
| `fightEnd` | `finish()` (430) | `{ winner, reason }` |

Hooks that are not events:
- `moves`: `movesFor` (317) calls `extend` and `filter`. These see only a view: positions, owners, the mover's own type, `mods`, public `uses`, `extra`. That keeps `legalMoves(view)` equal to the engine's check in `applyMove` (453).
- `combat`: `Engine.explain(att, def, o)` runs the existing ordered pipeline of `outcome` (381-409) with rule stages slotted in by name (`exception`, `iron`, `tie`, `grudge`, `barbed`, `salt`). It returns `{ result, by: [stage ids] }`.
- **One builder for `o`.** `Engine.fightOpts(viewOrState, att, def, attacking)` builds every input `explain` reads: mods, quirks (through the shared `fightQuirks`), positions for the Netmender’s Pincers, public counters (`o.attUses`, `o.defUses`, e.g. Salt Circle's charge). Pass 1 replaces all four call sites with it: `applyMove`, `oddsOpts` (ui.js:126), `AI.estimate` and the `out` helper in `scoreMoves` (ai.js, with `posQuirks` deleted), and through them `Deduce.attackOdds`. A test checks that, on random positions, the odds computed from the attacker's view put full weight on the result `resolve()` gives on the state whenever the defender is known.
- `positional`: `Engine.fightQuirks(viewOrState, p, foe, attacking)` replaces the three copies. When called for an opponent piece on a view, rules that read hidden abilities are skipped. This also fixes the missing Rallying line in the AI.

**Order and loops.**
- `Engine.fire(s, event, ctx, ev)` runs the acting side's rules first, then the other side's, each in declaration order. The result is deterministic.
- A rule fires at most once per event per move, per side (per piece for ability rules).
- Effects a rule causes emit their own events at depth 1. Rules run at depth 0 or 1 only. `defineRule` refuses a rule whose effects could need depth 2 (its `depth` field), and if a depth-2 trigger is still cut at run time, `fire` pushes an `ev.fired` entry ("The Thimblerigger’s Cups: no effect, chained too deep") so nothing is dropped silently. A test asserts that entry never appears with the shipped rules.
- Every extra-move source shares one cap on the horrors' turn: at most three moves in one turn. Your turn has no cap (the owner, 7 December 2026: "Do not limit the players fun or ability to make a broken build"); each source keeps its own limits.
- Rule randomness uses its own stream, `s.ruleRng`, seeded in `createGame`, so `nextRand` sequences (twists, raise, shuffles) and seeded tests do not shift. Rules prefer fixed tie-breaks or the holder's choice to randomness anyway.
- **An extra move is an ordinary move to an observer:** positions, `moved`, `steps` and `far` update exactly as for a turn's move (the Asylum's unreadable still hides movement from the horrors), so it tells nothing beyond what the public `extra` and `uses` already say.

### 3.4 Actions
`Engine.ACTIONS` holds every player-facing action: the existing Forward!, sleight and raise, plus Prod, Survey, Fortify, Trade and Stay. Each is `{ id, key, kind: 'free'|'turn', canUse(view, side), targets(view, side), apply(s, side, target, fx) }`.
- `Engine.useAction(s, side, id, target)` re-checks the target against `targets(viewFor(s, side), side)`.
- `ui.renderActions` draws one button per usable action. Today all party actions share one `action` slot (ui.js:834-847) and hide each other.
- The AI (`AI.freeActions`) and the bot enumerate the same list from their view.
- Keys, free in a fight today: Q (party action, as now), K Prod, Y Survey, J Fortify, I Trade, Z Stay, U pick a target at deploy. E stays for VARIETY's Steel.
- **A piece that prods, surveys, fortifies or builds is revealed** (cause `'act'`, which spends no Sight). The act shows what it is, so the rule says so: the turn and the piece's cover are the price. Deduce never has to hold "a 3, or something with a hidden ability".

### 3.5 Extra moves
- `s.extra[side] = { armed, lock: 'different'|{ only: id }|{ among: ids }|{ not: [ids] }, noAttack, noHidden, noVolume, src }` replaces `forwardFirst`, `forwardArmed` and the lazy `forwardLeft`.
- `s.movedThisTurn[side]` resets when the turn passes.
- `movesFor` (323) and `applyMove` (455) read it, and `viewFor` exposes it. Today the view omits the Forward! state, so an AI side holding Forward! would pick the locked piece and throw "Illegal move".
- **`fx.arm` grants the extra move only if a legal move exists under its lock.** Otherwise nothing is armed, the rule's use is not spent, and the report says why ("The Storming Ladder: no empty square"). Forward! already checks `hasRealMove` before it arms (engine.js:521); every source now does.
- **End checks run after every move, free or not:** the movers check, the capture check and the twist counters. Today free moves skip `checkEnd`.
- **The stuck check ignores an extra-move lock.** If an armed side has no move under the lock (a piece boxed in after it was armed), the extra move lapses; the fight goes on with the other side's turn. `finish(s, opponent, 'stuck')` in the free branch (engine.js:524-527) is replaced by that lapse.
- **The AI sees the whole budget.** `Engine.reachOf(view, q)` counts, for the opponent, every extra move it can still get this turn and next: an armed `extra`, Forward! uses left, and the rules it holds that arm on a kill (the Storming Ladder, the Signaller’s Flags: "kill, then move again"). A test checks that the AI never leaves a known piece of its own where a two-move reach of a known opponent piece can take it, when it had a move that avoided it.

### 3.6 Facts and identity changes
- `Engine.learn`, `Engine.forget(s, ids)` and `Engine.trade` become the only writers of `s.facts`, `s.factWhy` and `s.zones`.
- Shade, `raiseOne`, `mendOne` and `shuffleHidden` call `forget`.
- **A zone** is `{ ids, type, n, why }`: exactly `n` of the pieces in `ids` are of `type`. When a member is revealed or falls, it is removed from `ids` and, if it was of `type`, `n` drops by one. `forget` deletes every zone that holds a forgotten id, whole, so a shuffle (the Lodger, the Sleeper, the Mare) never leaves a stale count. A test runs the Lodger's shuffle across a live zone.
- **Unseen trades** (sleight, the Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise, the Thimblerigger’s Cups). The opponent must not learn which pieces traded, and must keep exactly what is still true. `Engine.trade(s, side, aId, bId, eligible)` swaps types, abilities and units at fixed squares (ids stay on their squares), puts both face down and clears their masks. Then, for the opponent, over the public `eligible` set:
  1. Each eligible piece's exclusions become the **intersection** of the exclusions of all eligible pieces, where a revealed piece counts as "every type but its own". Every eligible piece now holds the old type of some eligible piece, so whatever all of them were not, each still is not.
  2. For each type that was revealed among the eligible pieces, a zone over `eligible` with that type and count.
  3. The firing is announced to both sides ("Their pieces near the Picket may have traded").
  Wiping facts on only the two traded ids would tell the AI which two they were; a bare wipe would throw away what both sides saw. This is exact for a human and the AI alike.
- **Who may trade.** Traps and the Volume are never a trade partner for the Informer’s Letters, the Thimblerigger’s Cups or the Coal-Hole Cover’s partner, and never for the Burglars' sleight (as now: `sleightPieces` leaves the banner out). Only the False-Bottomed Valise moves the Volume, once a fight, and only while it is hidden: a Volume revealed by the tide or Salt Circle stays revealed. Because the eligible set is public and the partner restriction is the holder's own, the restriction tells the opponent nothing.
- **Moved flags stay with the square.** A trade partner that is never a trap or the Volume keeps "a moved piece is not static" true for both squares.

### 3.7 Views
`viewFor` (715) moves from `Object.assign` to a whitelist:
- **Public, per piece:** `id`, `owner`, `r`, `c`, `alive`, `revealed`, type when known, `moved` and `movedFar` (unless unreadable), `far` (the longest straight move it has made, derivable from public moves), `steps` (how many times it has moved, for every piece), `pinned`, `seen`.
- **`seen` is `'start'`, `'fight'` or `'rule'`.** Every face that exists when the fight starts carries `'start'`: masks, Two-faced, Decoy, the Wreckers’ False Light, Marked, the Leaf's `exposeOne` and the depth-5 `callOne`. A disguise is never told apart from a real face: masks are set only at deploy, so no face appears mid-fight without a fight, an Eye, a twist, the tide or a rule, and those are always true. `'fight'` marks a fight reveal; `'rule'` marks an Eye, a twist, the tide or a power-up.
- **Public, per side:** `mods`, `uses` (except rules with `seen: 'owner'`; Sights are always public), `extra`, `withdrawLeft`, `lakeGrid`.
- **Hidden:** `quirks` (but see section 7: abilities of a piece revealed by a fight become public, if the owner agrees; Bodyguard's always does), `mask`, `unit`, `kills`, `withdraws`, `moveOnce`, and `killedBy` once the killer has gone face down again.
- `opts.shownMay` (the Wreckers’ False Light) reads only the holder's public mods, never a per-piece flag: with the Wreckers’ False Light held, every `'start'` face of a non-mover kind may also be a trap.
- `placeArmy` numbers pieces by a seeded permutation, not by layout order, so ids stop naming the banner, and lists them in `s.pieces` in id order, so a view's piece order does not name it either.
- `viewFor` copies `mods` and `lakeGrid` instead of passing them by reference.

### 3.8 Run-level rules
`Run.TRIGGERS` covers rules that live outside a fight: `fieldCap` (the Lowell Mill Bell’s two extra places for 1s and 2s, and its limit on 6s and 7s), `fightSetup` (the Regulars’ Manual’s check on the lineup's size), `fightWon`, `reward`, `stair`, `camp`. Same shape (`{ id, run: flag, on: {...} }`), read through `effects(run).run`. These are player-only, like silver and sanity. A run-level rule that changes what happens in a fight sets an engine mod at fight start, so the horrors' view and the "Rules in force" card show it: The Regulars’ Manual sets `armyWithdraw` when you field 10 pieces or fewer, and the Asylum's Case files set `caseFiles: min(3, run.mastersSlain)`.

**Case files move into the registry (pass 1).** A `fightStart` rule, `caseFiles` (`reveals: true`, `seen: 'all'`), reveals that many hidden horrors, never the Volume, through `fx.reveal(id, 'rule')`. Each spends a Sight and is marked `seen: 'rule'` in both views, so the horrors know those pieces are known. It picks with `s.ruleRng` instead of `rand(run)`. The start note keeps its `casefile` kind for the report, Run still charges each sighting's ordinary sanity (`applyRevealCosts`), and `beginFight` loses its loop. It is a track, so it stays player-only and is never given to a master.

### 3.9 How a firing is shown
- Each firing pushes `ev.fired.push({ rule, side, ids, data, seen })`. Start-of-fight notes use the same shape. `ev.reveals` becomes complete, because every reveal passes through `reveal()`, so Run stops diffing `revealedSet` (run.js:378-402).
- `Engine.firedFor(ev, observer)` drops `seen: 'owner'` entries for the other side.
- `Content.FIRED[rule](entry, observer)` returns one rules-first sentence: "The Last Telegram: of the two horrors beside the Hive, one outranks it and one does not."
- `ui.handleEvent` (294) loops over the entries. The one-line report above the board shows the move's most important sentence (a reveal first, then a fact, then anything else), with the relic's icon and a `rule` colour. When one move fires more than one rule, the line ends "+2 more", and hovering or tapping the line opens that move's full list in the details-card slot beside the board. There is no history log: what a firing taught stays on the pieces (below). On narrow screens the line clips with an ellipsis; the list shows each sentence whole. It calls `tip('rule_' + id)` on the first firing, so the coach explains each rule once.
- `describeClash` reads `ev.attack.by`, so Ironclad, Grudge, Barbed, the Netmender’s Pincers, Salt Circle and formation ties are named. Today the clash line says only who won.
- **Before deployment:** a "Rules in force" card lists both sides' rules (party doctrine and track, relics, Standing Order, the master's doctrine), generated from the same records, plus each side's Sights (and how many Case files will spend). During deployment it fills the details-card slot while nothing is hovered; in the fight a "Rules" chip in the fight head reopens it. It never covers the board.
- **Details cards** (hover or tap a piece or its army-column entry): a fact shows its reason ("The Gamekeeper’s Tripwire: rank 4 or higher"). A piece with a fact gets a small badge on the board ("≥4"). A zone shows on each member's card ("1 of these 3 is a trap"), and hovering one member outlines the others.
- **Where each thing is explained.** The report line says what just happened. The piece's details card keeps what is known about it and why, for the rest of the fight. The coach explains a rule the first time it fires. The "Rules in force" card lists every rule in play. How to play holds one line per rule, and the relic's own card (hover its icon) the full text.
- **The endcard** counts each relic's firings that fight.

### 3.10 Saves
- All new state is plain JSON on `g`, `g.mods` or `run`: `s.uses`, `s.extra`, `s.moves`, `s.movedThisTurn`, `s.factWhy`, `s.zones`, `s.deployChoices`, `s.ruleRng`, `p.seen`, `p.steps`, `p.far`, `p.pinned`, `u.trackSteps`, `run.lineup`, `run.pity`, `run.raresOffered`, `run.order` (Standing Order), `run.fight.host`, `run.fight.report`, `u.drill`.
- `run.version` goes to 4 (run.js:43; gates at ui.js:522 and 1425). Older saves are not resumed, as today.
- `Run.sanitize(run)` drops unknown relic and quirk ids on load. Today an unknown id crashes rendering at a dozen `C.RELICS[id]` / `C.QUIRKS[q]` lookups.
- The report line and the last move's firings are saved on `run.fight.report`, so a reload shows them. What was learned needs no log: it is saved as facts and zones on the game.

## 4. Army building

The owner's decisions of 1 December 2026, after the audit (`docs/AUDIT-ARMY-LIMIT.md`), replace the Command budget of the earlier revisions. There is no Command, no price on a piece and no limit that grows. You field up to 13 pieces from a roster that keeps growing, and the horrors answer the strength of the 13 you chose. The player counts one thing, pieces, as in Stratego; the horrors' answer is shown, not calculated.

### 4.1 The cap
- **Up to 13 pieces of any kind, plus the Volume, on every floor.** `C.CAP = 13`. Any mix: 13 movers, or 9 movers and 4 traps, or fewer than 13. The 16 deploy squares stay as they are, so two or more squares of your two rows stay empty; the horrors keep all 16 (15 pieces and their Volume).
- **The cap never grows.** No reward, relic, floor or track raises it. Only the Lowell Mill Bell bends it, for 1s and 2s alone (section 5, 32). Collecting pieces means choosing, never fielding more.
- **Every starting party is 13 pieces**, so the first recruit already makes a choice. The audit's walks (the smart bot's choices, every fight counted as won, so upper bounds) put rosters at 17.9 pieces at Floor II, 20.7 at III, 23.6 at IV and 27.9 at V; the roster has no limit (section 10, no caps), so more and more of it sits out each fight.
- **No limit on 7s.** You may field as many as you own. The horrors answer each one (4.2), and a lineup with three or more 7s meets a second assassin. (the Lowell Mill Bell, a Standing Order the player chooses, limits his 6s and 7s to two as its price.)
- **Promotions you choose** (Promote, camp Train, the trader's Training) need no room and are never refused for strength. The promoted piece weighs more, so the horrors answer it at the next lineup. It still pays: a higher rank wins fights the old rank lost, and on Floors I-III an ordinary fight answers less than the whole gain (4.2's fight ratio is below 1 there).
- **Track promotions are never answered.** The Grand Army's `fieldPromote` and the Works' rank refit were free under Command because they raised the limit by their cost; with no limit to raise, they keep that intent another way: `u.trackSteps` counts the ranks a track gave a piece, and the scaling weighs the piece as its rank lowered by that many steps along `C.PROMOTE` (a 4 the Grand Army raised to a 5 weighs as a 4). A chosen promotion of that piece then weighs from there up. A track is never a penalty. The turn limit still scores the piece at its real rank, because it measures what stands on the board.
- **Commission is dropped.** It was Command toward your limit that the horrors did not scale on. With a flat cap it has nothing to act on, and either adaptation breaks a decision: "+1 to the cap" would make the field grow over a descent, which the cap exists to stop, and "a piece the horrors do not answer" would be hidden free strength the live preview could not explain. Its places on reward screens go to Teach (section 6).
- **The Levy is adapted, not dropped** (4.5): a Marked runner that weighs nothing in the horrors' scaling. Its old "costs no Command" made it a free body; under the cap it costs a place, and its face, which starts every fight known, is the price for a body the horrors do not answer.

### 4.2 The horrors scale on strength
- **Strength.** Every piece you field has a hidden weight. The movers use `Engine.STRENGTH`, the table pass 1 builds in `js/engine.js` for the turn limit (`{ warlord: 5, captain: 4, colonel: 3, major: 2, sapper: 2, runner: 1, seer: 1, assassin: 1.5, martyr: 1.5 }`). It has no trap entry, because the turn limit counts movers only, so the scaling adds a trap weight of 1 (`C.TRAP_STRENGTH`) and counts the Volume as 0.

| Piece | 7 | 6 | 5 | 4 | 3 | runner | seer | assassin | martyr | trap | Volume |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Weight | 5 | 4 | 3 | 2 | 2 | 1 | 1 | 1.5 | 1.5 | 1 | 0 |

  - A tier-3 ability adds 1 to the scaling only (`C.STRENGTH_RARE`); the turn limit reads the table alone.
  - A track-raised piece weighs as its rank before the track (4.1); a Levy weighs 0 (4.5).
  - The audit's case for these values (its fights used the plan's old prices, 7=4, 6=3 and trap 2): a fortress of five traps fell from 83% to 25% of its fights when the host followed strength, and came back to 55% at the same trap weight once the turn limit was scored by strength share; a trap weight of 1 is proposed so that a wall costs places rather than horrors, and was not measured in fights. 13 officers still won 75-78% under those flatter top weights, which is why the 7 and the 6 weigh 5 and 4.
  - Starting parties weigh 25 to 27 (the Grand Army 26, the Dig 27, the Burglars 25.5, the Order 25.5, the Kennel 25, the Asylum 25, the Works 26), close to their old Command, so the scale of every number below carries over.
- **The horrors' budget.** `S_f` is the strength you field. The host's movers may weigh `H = round(S_f × C.SCALE_S[k][act]) + d`, where `d` is 2 at depth 1 and deeper (today's one extra mover, in strength). `H` is never more than `S_f + C.OVER_S[k][act] + d` (today's limit adds the depth's extra mover too, run.js:274) and never below the floor's own minimum host (the encounter's base army from `C.enemyArmy`: its 7, its traps, its Volume and the floor's mover count). The horrors' movers weigh on the same table; their traps and Volume come from the encounter, as today, and do not count against `H`.
  - `C.SCALE_S` replaces the head-count `C.SCALE`. First values: fight `[0.80, 0.85, 0.95, 1.0, 1.05, 1.1]`, elite `[0.9, 0.95, 1.05, 1.1, 1.15, 1.2]`, master (Floors I-V) `[0.9, 0.95, 1.0, 1.05, 1.1]`. The fight row keeps today's host for a starting party: today the Grand Army's 13 meet horror movers weighing 20.6, 22.3, 24.2, 24.9, 27.4 and 27.6 on Floors I to VI, ratios 0.79, 0.86, 0.93, 0.96, 1.05 and 1.06 (Floors IV and VI sit a little above today's, which today's 12-mover ceiling holds down). The elite row is a first guess and is harder than today from Floor III: today's elite host for the Grand Army weighs 24.9, 24.5, 23.7, 23.8, 26.6 and 27.0 (ratios 0.96, 0.94, 0.91, 0.92, 1.02, 1.04; its extra trap takes a mover's square), so the row gives about 1.5 less on Floor I, the same on II and 3 to 5 more on III to VI. Pass 3 checks it against the elites' win rates.
  - `C.OVER_S` replaces the head-count `C.OVER` and is counted in strength: fight `[2, 2, 2, 4, 4, 4]`, elite `[2, 4, 4, 4, 4, 6]`, master `[2, 2, 4, 4, 4, 6]` (the old `OVER_C` values, since strength and Command sit on nearly the same scale). It binds only for strong lineups deep down: ordinary fights on Floor VI from about 40 strength; elites on Floor V from about 27 (a starting party's Floor V elite sits right at it) and Floor VI from about 30, and on Floor IV from about 40; masters on Floor V from about 40.
  - Tuned in pass 3. The player never counts these numbers, so retuning them changes nothing he has learned.
- **Building the host for the strongest lineup.** `hostList(run, k, act, seed)` at `setupFight` starts from the floor's minimum host and records an ordered, seeded list of build steps until the budget `H_max` is spent, where `H_max` is the budget of the **strongest lineup the roster can field** (its 13 heaviest pieces; 15 under the Lowell Mill Bell). Each step adds one mover drawn from `MOVER_WEIGHTS[act]` (with the encounter's bias), or, when their 16 squares are full, raises its lowest-ranked mover one rank (a 1 or a 2 becomes a 3, then 3 → 4 → 5 → 6 → 7; an assassin is raised like any 1, except those the roster's 7s call for). **No caps (section 10):** the host may hold any number of 7s, and a 6 is raised beside any number of them; the old two-7 limit, the drawn 7 turned into a 6 and the spared assassin are gone. If the roster owns a 7, the build leaves one square free for a kept assassin, two if it owns three or more (below). The old cheapest-first deletion (run.js:276-281) and `growArmy` are gone. The list and its seed are saved on `run.fight.host`.
- **Shrinking it, monotonically.** `shrinkSteps(host)` is that same list read backwards. The host for your lineup's budget `H` is the longest prefix of the build whose movers weigh `H` or less, never shorter than the floor's minimum. So one more strength on your side only ever adds a horror or raises one, and one less only ever removes or lowers one. Toggling a piece in the lineup is choosing a strength, never re-rolling an encounter. This is the audit's measured host (draw until the budget is spent, raise when the squares are full), read as a prefix.
- **What a lineup meets** (first values, by script against `C.enemyArmy` and `MOVER_WEIGHTS`, not fights; Floor II): the Grand Army's 13 (26) meet about 11 horror movers, as today; 13 cheap pieces (18) about 7 or 8, which is already the floor's minimum host; a 9-piece elite (25.5) about 11, against its 8 movers; a 13-piece fortress with four traps (25.5) about 11, against its 9 movers; 13 officers (37.5) the full 13, raised until about three in four of them are 4s or better. The audit measured the same shape in its fights' hosts: 7.7 horror movers for 13 cheap pieces, 12.9 for 13 officers.
- **The kept assassin.** If you field a 7, the host keeps an assassin; if you field three or more 7s, it keeps two (assassins already in the prefix count). A missing one is added after the prefix, in the square the build left free for it, and does not count against `H`. So the prefix follows your strength alone and the kept assassins follow your 7s alone, and neither re-rolls anything. (Counted against `H`, an assassin added for a 6 swapped to a 7, one more strength, could cost the prefix its last step, which would break the rule above.) With no limit on 7s, the assassin is Stratego's own answer to a stack of them: more of the piece that kills a 7, not a rule against owning one.
- **The masters.** A master of Floors I-V keeps its printed army as its minimum host and grows on `C.SCALE_S.boss` with the same build and prefix. The Floor VI masters (the Sleeper, the Mare) copy your **locked** lineup piece for piece and add their one or two, which is monotone by construction; today they copy `defaultFielded` before you choose. The copy keeps every 7 you field (it is your army, so the build's two-7 limit does not apply) and adds no kept assassin: it has exactly your assassins, and its 16 squares are already full.
- **What is shown.** The count of your pieces, and the horrors' army as your lineup would meet it, updated live: the bar reads "Pieces 13/13 · Horrors: one 7, three officers, seven others", and their army column lists every kind with its count, traps and Volume included, as every fight already shows it. The coach explains it once ("The horrors answer the strength you field: stronger pieces bring more horrors, or stronger ones"), and How to play has the same line.
- **What stays hidden.** The weights, `S_f`, `H`, `H_max`, the ratios and the build list. No chip, card or screen prints a weight or a price. The player learns what a piece costs by watching the horrors' column move when he fields it.
- **Two-step deploy.** Because the horrors depend on the lineup, deployment has two steps.
  1. *Lineup:* the board is empty. You choose who fields from the roster (4.3); the bar and the horrors' army column update with every change. The "Rules in force" card fills the details slot while nothing is hovered.
  2. *Placement:* when you lock the lineup, the host is fixed (the prefix for your `H`) and placed by `AI.chooseSetup`, called on a copy of the board that holds **no player pieces**, so it can never read your layout. Your pieces then take the default layout, as today, and you place them, set disguises, pick the Runner’s Field Notes targets and switch the Masonry Lens. The lock is final for that fight: there is no going back to the lineup, and the horrors are never placed again.
- Today a bench swap is unseen by the scaling; afterwards every lineup meets its own host.

### 4.3 Fielding
- **The default lineup.** `defaultFielded(run)` (run.js:231) starts from `run.lineup`, the last lineup you locked (the uids still on the roster), and keeps its size, so an elite that fielded 10 is offered 10 again. It fills a place only when one has fallen free (the first fight, or a lineup piece dismissed), by `FIELD_ORDER`, strongest first.
- **New pieces go to the bench**, so the horrors never change without your choosing.
- **The bench** is the roster less the lineup. The lineup step shows two rows of chips, the lineup and the bench, with no prices. Tapping a chip moves it across; `benchAdd`, `benchRemove` and `benchSwap` (325) work only in the lineup step. `benchAdd` refuses a 14th piece and the button says why ("13 of 13: take one out first"). After the lock, nothing moves between them.
- **Keeping a trap.** When the default fills a place and the army owns a trap but the lineup holds none, the first trap goes in. This fixes the zero-trap default: under today's fielding no trap took the field in 204 of 210 lineups on Floor II and 210 of 210 from Floor III. A lineup the player locked without a trap is kept as he left it. A trap weighs 1, as a runner does, so it costs a place and little in horrors.
- **`run.lineup`** is saved with the run; `run.fight.host` saves the build list, so a reload in the lineup step shows the same preview.

### 4.4 Recruiting, replacing, dismissing
- **No roster cap** (section 10, no caps; it was 20, `C.ROSTER_CAP`, until 1 December 2026). Every source adds its piece: rewards, recruit rooms, the trader, the stair, events and the Kennel's Whelp.
- **Dismiss:** a free choice, never forced: at camp, at the trader, and on every screen that offers pieces (a reward, a recruit room, the stair). It pays a flat 5 silver for a piece that has fought at least one fight, and nothing for one that has not, so a reward card cannot be turned straight into silver. It is the only lasting loss, and it is chosen. A dismissed lineup piece frees its place (4.3).
- **Take silver** (the decline option on a reward screen) pays 10 on Floors I-II, 15 on III-IV and 20 on V-VI, so declining stays a real option deep down.
- **Retrain** (VARIETY item 13, callings): sideways within a rank (runner and seer, assassin and martyr) at camp. It keeps abilities. Animals and machines stay their kind.
- **Teach:** pick one of two rolled abilities for a piece you name (reward Drill lane, camp Study, trader service at 45 silver). **Teach offers tiers 1 and 2 only.** Tier 3 comes only from master gifts and from abilities earned by kills.
- **No ability limit** (section 10, no caps): a piece holds any number of abilities. An ability's fit still decides what is offered (Ironclad to ranks 3-6, Creeping and Barbed to traps; Light-footed is not offered to a Fleet piece, since it adds nothing), but never blocks a promotion: a promoted, retrained or Order Book piece keeps every ability its new role runs, and one it cannot run becomes another of the same tier.
- **No price in strength on a recruit.** A card names the piece and any ability and prints no weight (the trader still sells its pieces for silver, as today). What it brings shows in the horrors' column when you field it.
- **Where pieces come from:** the Recruit lane of every fight reward, recruit rooms (3 offers, at least one specialist), the trader (five unit slots: light, middle, heavy, trap, specialist), the stair (a choice, section 6), events.

### 4.5 Specialists
A specialist is an existing rank plus a named ability. It is offered under its role name ("Picket (2) · Signaller"), weighs like its rank in the horrors' scaling (+1 for a tier-3 ability), takes one place like any piece, and uses its party's sprite for the rank plus the ability's badge. No new ranks, so `INFO`, `makeValuer`, `UNIT_WORTH`, `Engine.STRENGTH` and the host lists stay intact.

**New abilities** (added to `Content.QUIRKS`, so they also roll on ordinary newcomers):
| Ability | Tier | Fits | Rule |
|---|---|---|---|
| Signaller | 2 | 2s | When it is destroyed, attacking or defending, the Last Telegram fires for it (it spends one of that rule's uses if you hold it). |
| Decoy | 1 | traps | Starts every fight disguised as one of your movers, free of your disguise count. |
| Recruiter | 2 | 3s, 4s | Once a fight, when it destroys a horror, your lowest fallen runner or seer stands up again, face up, on your back row. |
| Cartographer | 1 | 3s | When it clears a trap, you learn how many traps are left in the row that trap stood in (their front row or their back row). |
| Mason | 2 | 3s | Once a fight, instead of moving, it can raise or clear one barricade (as Engineer's Kit). It is revealed (3.4). |
| Bodyguard | 2 | 4-7 | Once a fight, while it is revealed, when a horror attacks a hidden piece of yours beside it, the two trade squares before the fight and the Bodyguard fights instead. The guarded piece stays hidden. A revealed Bodyguard's ability is always public, so the odds the horrors see are right. |
| Warden | 2 | traps | When it destroys a horror that attacked it, the Gamekeeper’s Tripwire fires for it (it spends one of that rule's uses if you hold it). |

Ghost (a mover whose movement the horrors could not read) is cut: it was the Asylum's doctrine on one piece, and it hid a move both sides watched.

**Named specialists** (fixed combinations, offered at recruit rooms and in the trader's specialist slot):
| Specialist | Is | Plays as |
|---|---|---|
| Forlorn Hope | martyr with Fleet | a guided martyr that runs at a revealed officer; the horrors read it as a runner |
| Lancer | 4 or 5 with Light-footed | shock troops that bluff as runners |
| Vedette | seer with Fleet | a long scout that still draws back once |
| Colour Guard | 5 with Rallying | the anchor of a tie-winning line |
| Levy | runner, Marked, **weighs 0 in the horrors' scaling** | a body whose cost is a place and its face: it starts every fight known, probes as a known piece and brings no horror. Never a martyr or assassin. The floor's minimum host bounds a lineup of many Levies. |
| Pioneer Charge | trap with Creeping | a trap that walks into place |
| Signal Picket | runner with Signaller | the probe for a reconnaissance army |

### 4.6 How compositions play
These emerge from what the player is dealt; none is a class. Under a flat cap every style has the same 13 places, so a style is a choice of **what fills them and what the horrors answer**. "First to a place" names the piece the style keeps when places are short. The old rule that no style's best value may be a 1 is dropped: 1s weigh 1.5, more than a 2, so they are never a cheap filler.

| Style | Typical lineup | Strength (start ≈ 26) | Meets (Floor II, first values) | First to a place | How it plays |
|---|---|---|---|---|---|
| Swarm | 13 pieces, many 2s, a few 1s, one or two officers | about 18 | about 7-8 horror movers | runner, seer | **Outnumbers a smaller host**, not "more pieces than anyone": 13 cheap pieces against 7 or 8 horrors. Probe everything; trade cheaply; anvils and pinners everywhere. The turn limit scores the share of strength left, so stalling with bodies does not pay. The Lowell Mill Bell adds two places for 1s and 2s. |
| Elite | 9-11 pieces, three or four officers, specialists, places left empty | 25-30 | about 11 to 13, more than its own movers | 5 | **Meets more and stronger horrors** than it has pieces. Withdrawals and abilities carry it; a small army is easier for the horrors to read. The Regulars’ Manual rewards fielding 10 or fewer. |
| Fortress | four or five traps, Barbed and Creeping traps | about 25 | about 11, against 8 or 9 movers | trap | Make the Volume costly to reach, punish their 3s, sense from traps. Traps weigh 1, so walls cost places, not horrors. |
| Raiders | runners, Fleet and Light-footed pieces, extra moves | about 21 | about 8-9 | Lancer 4 | Strike before they can answer; win fast. |
| Scouts | runners, seers, 3s with tools, intelligence relics | about 21 | about 8-9 | 3 | Narrow every hidden horror before committing anything; partial facts and a few earned reveals carry it. |
| Liars | disguises, Decoys, traps that look like movers | about 25 | about 11 | Decoy trap | Make the horrors waste attacks; keep an unmoved reserve to trade identities. |

**Targets** (pass 3, then pass 9):
- Fixed-lineup fights as the audit ran them (the game's AI on both sides, 40 fights a lineup on Floors II and III, the turn limit scored by strength share), with its 15-piece swarm, fortress and fast lineups cut to 13: every style within 15 points of the starting party's win rate, and at most 25 points between the best and the worst style. On Floor II the audit measured 58 points under today's head-count scaling and turn limit, and 32 under strength scaling with flatter weights and the turn limit scored by share.
- Timeouts at 10% or less for every style (section 8).
- In the smart bot's descents, at least 3 of the 6 styles each make up 10% or more of won descents, per expedition as well as overall (section 8).
- The bot's own fielding puts a trap on the board in at least half its lineups when the roster owns one (under today's fielding: 6 of 210 on Floor II, none after).

**Shapes to watch:**
- **The elite.** It meets the host its strength buys with fewer bodies. The audit's 9-piece elite fell from 88% to 40% of its fights when the host followed strength, and the steeper top weights may push it lower. If pass 3 confirms it, the first lever is a small allowance for places left empty (each empty place lowers `H` by a fixed amount, `C.EMPTY_S`, first value 1), before any weight changes.
- **The swarm deep down.** A swarm of about 18 meets the floor's minimum host on every floor at depth 0. On Floors I-III the two are close (it buys 14, 15 and 17; the minimums weigh about 14, 16 and 18). From Floor IV the minimum binds outright (about 21, 24 and 26 on Floors IV to VI, against the 18, 19 and 20 it buys; `d` adds 2 at depth 1 and deeper), so there a swarm stops meeting a smaller host than the floor's own. Pass 3 decides whether to lower the minimum for Floors IV-VI.
- **The officer wall.** Deep floors may answer a strong lineup with ten officers out of twelve horrors. That is the scaling working; the check is that such fights stay winnable (section 8's masters and timeouts), not that they are rare.
- **Stacked 7s.** With no limit on 7s, three or four of them meet at most two horror 7s and two assassins. Watch fights won by lineups with three or more 7s (section 8).

## 5. The modifier pool

36 modifiers: 15 common (42%), 11 uncommon (31%), 7 rare (19%), 3 legendary (8%). 10 are existing relics kept, 26 are new (the 26 are the nine of pass 2, five of pass 5, seven of pass 6 and five of pass 7). The Plaster Mask stays as the start relic and is not in the pool. Two are offered to one party only: The Hobnailed Boots (the Grand Army) and the False-Bottomed Valise (the Burglars).

**Changes to existing relics:**
- **Retired:** Service Revolver (only 7 against 7; its `warlordTies` stays as a master doctrine) and Salt Line (narrow; replaced by Salt Circle).
- **Moved to the Provisions shelf at the trader** (never in reward pools, so a reward card is always a rule change): The Library’s Quarterly Draft, Laudanum, the Ratcatcher’s Tally Stick, Smelling Salts, Witch Bottle. The shelf rules are in section 6.
- **Re-rarity:** The Spare Plaster Mask and the Bull's-eye Lantern go from rare to uncommon.
- **Dead mods deleted:** `lantern`, `extraGaze`, `sapperGaze` in `MOD_DEFAULTS`.
- **Fix:** relic ids are cross-wired with their names (`silver_dagger` is the Quarrymen’s Dynamite, `dynamite` is the Pedlar’s Barrow). Rename them under save version 4.

Each entry: rule (the card text), mechanism, what it changes, synergies. Tags drive reward affinity (section 6): `probe`, `intel`, `deceive`, `fort`, `engineer`, `tempo`, `flank`, `swarm`, `elite`, `attrition`, `trap`.

### Common (15)

**1. The Last Telegram** (new; probe, intel)
- *Rule.* When your 2 is destroyed by a horror of rank k (no count since the no-caps pass), you learn for each hidden horror beside that horror whether it outranks it. If a trap destroyed your 2, nothing is learned.
- *Mechanism.* `killed`, when the fallen piece is the holder's rank-2 piece and the killer has a rank (not a trap; the Volume never destroys anything). A draw-back is not a death, so it does not fire. For each hidden opponent piece orthogonally beside the killer: `fx.learn(owner, id, outranks ? typesAtOrBelow(k) : typesAbove(k))`, where traps and the Volume count as not outranking. `seen: 'all'`, so the public counter (2 a fight) tells the horrors how much is left. No randomness.
- *FIRED.* "The Last Telegram: of the two horrors beside the Hive (5), one outranks it and one does not."
- *Changes.* A 2's death buys a map of the killer's neighbourhood. Probing into a cluster beats probing a lone piece. A seer that draws back learns nothing extra, so the choice between a runner and a seer as the probe gets sharper.
- *Synergies.* Signaller, Signal Picket, the Draft Wheel (a returned 2 can die again), Captured Orders (it reads a won exchange as this reads a lost one), the Gamekeeper’s Tripwire, the Kennel's runners. *Against:* the walled masters, whose traps destroy most probes.

**2. The Gamekeeper’s Tripwire** (new; replaces Listening Post; intel, fort, trap)
- *Rule.* When one of your traps destroys a horror (no count since the no-caps pass) that attacked it, you learn for each hidden horror beside the square that horror attacked from whether it is rank 4 or higher.
- *Mechanism.* `killed`, when the fallen piece is the opponent's, the killer is a trap of the holder and `cause` is `'fight'`. The square is the attacker's `from` square (`ctx.from`, which `applyMove` adds to the `killed` context from the move). For each hidden opponent piece orthogonally beside it, not counting the trap's own square: `fx.learn(owner, id, high ? typesBelow(4) : typesAtOrAbove(4))`, where traps and the Volume count as below 4. `seen: 'all'`: the kill is a public fight and leaves the trap revealed, so the public counter (3 a fight) tells the horrors nothing they could not see. No randomness.
- *FIRED.* "The Gamekeeper’s Tripwire: of the three horrors behind the fallen Sitter, one is rank 4 or higher."
- *Changes.* A trap in the front line becomes a sensor as well as a wall: the horror that walks into it maps the formation behind it. Fielding a trap forward pays twice, at the cost of not guarding the Volume. It is defensive intelligence with no sacrifice, but the horrors must come to you, and their 3 clears a trap without firing it, so their 3 becomes the piece to find.
- *Synergies.* Warden, the Last Telegram, the Coal-Hole Cover (the kill fires the wire, then the trap slips aside), the Pedlar’s Barrow and the Gull Row Wards (carry the wire forward), the Wreckers’ False Light and Decoy (a disguised trap invites the attack), the Order's, the Asylum's and the Works' two traps. *Against:* a host rich in 3s.

**3. The Runner’s Field Notes** (new; intel, probe)
- *Rule.* When the fight starts, for each runner you field (up to three), you learn whether a horror in their front row that you picked at deployment is rank 4 or higher.
- *Mechanism.* A deploy action (key U) in the placement step, after the lineup is locked and the horrors are placed (4.2), so a picked square always holds the piece you picked. The choices are queued in `s.deployChoices` and applied by the `deploy` event through `fx.learn`. The answers arrive when the fight starts, after your placement; they cannot move your pieces. The AI version (`AI.chooseDeploy`) picks the target with the most uncertainty.
- *Changes.* Partial information that never names a piece. "Officer" marks a target for an assassin, the Quarrymen’s Dynamite or a Giant-killer. "Not an officer" marks a safe lane for a runner. Runners gain worth at deployment.
- *Synergies.* The Quarrymen’s Dynamite, Giant-killer, the Signaller’s Flags, the Lowell Mill Bell, the Missing Courier’s Dispatch.

**4. Prodding Rod** (new; engineer, probe, trap)
- *Rule.* Instead of moving, as often as you like (no count since the no-caps pass; each prod is a turn and the prodder's face), your 3 (or a piece with Forgery-sense) prods one hidden horror beside it: a trap is revealed; anything else is marked "not a trap". The prodding piece is revealed.
- *Mechanism.* A turn-using action (key K). New `Engine.prodOne(s, p, targetId)` prods exactly one target, through `fx.reveal(id, 'rule')` for a trap (spending a Sight, at most 2 trap reveals a fight across all pieces) or `fx.learn(side, id, ['mine'])`. The prodder is revealed (3.4), so the horrors see a 3, or a piece with Forgery-sense, honestly. `senseAround` (engine.js:286-298, which sensed all four neighbours and wrote `s.facts` directly) is deleted with the other dead code. `seen: 'all'`. With no Sight left (Case files can spend them all), the action is not offered. It was called Sounding Rod in the first draft; renamed so that nothing in the game speaks of sounds.
- *Changes.* The 3 stops gambling on which back-row piece is the trap and maps a wall one turn at a time, at the price of showing itself. The walled masters (Curator, Lodger) become a puzzle instead of a coin flip.
- *Synergies.* Annotated Catalogue, Cartographer, the Pilot’s Sounding Lead, the Dig's tunnels, the Hobnailed Boots (prod, then act on the answer). *Against:* Case files at three (no Sight left for a trap).

**5. Soft Shoes** (new, redesigned; deceive, tempo)
- *Rule.* Your 1s may move two squares in a straight line across an empty square. The horrors know it: a piece of yours that moved two squares may be a 1 or a runner.
- *Mechanism.* `moves.extend` for the holder's assassins and martyrs (view-computable: positions and the public mod). Deduce gets `opts.farTypes` for that side: a piece whose `far` is 2 may be a runner, an assassin or a martyr; `far` of 3 or more is still a runner (or a Fleet or Light-footed piece, as today). Nothing is hidden: positions and the rule are public, so the marks stay exact for any observer.
- *Changes.* The assassin closes on the 7 a turn sooner, and a two-square move no longer proves a runner, so the horrors cannot spend a 3 on every short dash. A runner's long run still reads as a runner.
- *Synergies.* Forlorn Hope, the Quarrymen’s Dynamite, the Draft Wheel, the Fallen Officer’s Sword, the Gatling Crank (a martyr reaches the far side faster).

**6. The Hobnailed Boots** (new; extends Forward!; Grand Army only; tempo)
- *Rule.* One more Forward! a fight. Your Forward! may move the same piece twice if its first move is not an attack.
- *Mechanism.* Offered only to a party whose doctrine sets `mods.forward`. `mods.forward` is numeric, so `relicEffects` adds 1. New `forcedMarch`: when Forward!'s first move is not an attack, the `s.extra` lock is `{ only: p.id }` or `'different'` (player's choice). Each step is one square, so `movedFar` is never set and deduce stays exact. It needs the multi-action row. `reachOf` counts the two moves for an opponent holding it.
- *Changes.* A heavy piece steps and strikes in one turn, so the horrors get no reply between the approach and the attack. A revealed 7 two squares from its prey is an immediate threat. The Walking Engine can only march on odd turns.
- *Synergies.* The Netmender’s Pincers, the Gatling Crank, the Fallen Officer’s Sword, the Signaller’s Flags, Light-footed.

**7. The Netmender’s Pincers** (new; flank, swarm)
- *Rule.* Your attacking piece wins a tied fight if another of your pieces stands on the square just beyond the horror, in the line of the attack.
- *Mechanism.* A `positional` rule in the shared `fightQuirks`: when attacking, take the direction from the attacker's square to the target's (runner lines and tunnels give the same direction). If the square beyond holds a living friend, add `steady`. Positions are public, so the odds in the UI, the AI and the bot are right.
- *Changes.* The Stratego tie (7 against 7, 2 against 2) gets a geometry: hammer and anvil. A cheap piece that slips behind the horror line becomes the anvil, so runners matter beyond scouting. It differs from the Grand Army's formation, which counts a friend beside the attacker; the card prints the overlap.
- *Synergies.* The Gatling Crank (a pinned horror is always pincered), the Hobnailed Boots, the Dig's tunnels, the Kennel's two-square dogs, Colour Guard.

**8. The Draft Wheel** (new; attrition, swarm)
- *Rule.* Every third piece of yours that falls (the no-caps pass: three falls pay for each rising, where it was once a fight), your lowest-ranked fallen 1 or 2 stands up again, face up, on the empty square of your back row nearest where it fell.
- *Mechanism.* `killed` counts losses per side. On the third, `fx.enter(side, fallen, { revealed: true, near })`. It is face up because the horrors saw it fall and the choice is public. If the back row is full it does nothing and keeps the use. Then `checkMaskContradictions`.
- *Changes.* The first probes are partly refunded, so trading early stops costing tempo. A returned martyr takes a second killer; a returned runner probes again.
- *Synergies.* The Last Telegram, the Missing Courier’s Dispatch (a runner that dies twice), Recruiter, the Lowell Mill Bell, the Order's raise.

**9. The Storming Ladder** (new; tempo, elite)
- *Rule.* Twice a fight, after your piece destroys a horror by attacking, it may at once step one square to an empty square, or stay. A piece that steps stays face up.
- *Mechanism.* `killed` with `cause: 'fight'` and the holder as attacker: `fx.arm(side, { lock: { only: p.id }, noAttack: true, src: 'breakthrough' })` with `ev.free`, granted only if an empty square is beside it (3.5); otherwise the use is kept. Stay is the Z action (`Engine.declineExtra`). If the piece steps, Shade does not re-hide it for that kill: the step happens in plain sight.
- *Changes.* A winning attacker usually stands revealed in contact and gets traded off. Now it steps back out of reach or presses on, still known.
- *Synergies.* Ironclad, the Signaller’s Flags (the Storming Ladder resolves first), the Netmender’s Pincers. *Against:* Shade (it does not hide a piece that steps).

**10. The Quarrymen’s Dynamite** (kept; `assassinKillsCaptain`)
- *Rule.* Your 1 that destroys the 7 by striking first also destroys a 6 the same way.
- *Changes and synergies.* The Runner’s Field Notes and the Last Telegram now tell you where the officers are. With Soft Shoes the 1 arrives a turn sooner.

**11. The Pedlar’s Barrow** (kept; `wardsMove`)
- *Rule.* Each of your traps may move one square at a time, as often as you like (the no-caps pass; it was once a fight).
- *Fix.* Deduce must allow a trap for a piece that stepped once on a side holding it (`opts.staticSteps`, section 7). Today the AI's marks are wrong when a trap walks.
- *Synergies.* The Wreckers’ False Light, the Coal-Hole Cover, the Gamekeeper’s Tripwire (a trap that walks forward to be attacked), the Gull Row Wards (its legendary form).

**12. St. Wren’s Candle Stubs** (kept; `wardsHold`)
- *Rule.* Your traps also stop 3s.
- *Synergies.* Salt Circle, the Wreckers’ False Light. Its card says Barbed traps are partly redundant with it.

**13. Annotated Catalogue** (kept; `sapperWithdraw`)
- *Rule.* Every attack of your 3s that goes wrong draws back instead (the no-caps pass; it was once a fight, `catalogue`).
- *Synergies.* Prodding Rod, Cartographer, Mason (a 3 that survives to engineer).

**14. Planchette** (kept; `extraWithdraw`)
- *Rule.* Every attack of your seers that goes wrong draws back instead (the no-caps pass; it was twice a fight, `planchette`).
- *Synergies.* The Runner’s Field Notes (probe the marked officer twice), Bull's-eye Lantern.

**15. Hand Mirror** (kept; `mirror`; offered from Floor III, where the Eyes are)
- *Rule.* Eyes in the Wall cannot see your pieces.
- *Synergies.* Upgraded by the Masonry Lens. Anti-synergy with the Thimblerigger’s Cups, which wants your pieces seen; the card says so.

### Uncommon (11)

**16. The Spare Plaster Mask** (kept; was rare; `masks: 1`)
- *Rule.* One more free disguise a fight (since the no-caps pass, the Plaster Mask allows any number, each past the free ones showing one of your other pieces).
- *Synergies.* The Wreckers’ False Light, the Informer’s Letters, the Burglars.

**17. Bull's-eye Lantern** (kept; was rare; `anyWithdraw: 1`)
- *Rule.* Every attack of yours that goes wrong draws back instead. Both pieces are still revealed. The first each fight is free; each after it costs a turn: the horrors make two moves, by different pieces, on their next (the no-caps pass: a price per use where it was once a fight; `lanternBack`, `turnOwed`).
- *Synergies.* The Runner’s Field Notes (probe the marked officer safely).

**18. The Fallen Officer’s Sword** (new; tempo, elite)
- *Rule.* When one of your 5s, 6s or 7s is destroyed, on your next turn one of your pieces that stood beside it may move twice. It does not stack.
- *Mechanism.* `killed`: record the fallen officer's living neighbours. On the holder's next turn, `fx.arm(owner, { lock: { among: neighbours }, src: 'vengeance' })` after the first move, which narrows the lock to `{ only: id }` of the piece that moved, if it was one of them. Granted only if that piece has a legal second move. It is public, so `reachOf` adds the second move for an armed opponent. It is not Forward!: one avenger moves twice, two pieces never move.
- *Changes.* Losing an officer buys one hard reply from the piece that watched it fall, so where your officers stand together matters.
- *Synergies.* Grudge on an officer, the Hobnailed Boots, the Netmender’s Pincers, Bodyguard, the Order's raise.

**19. The Coal-Hole Cover** (new; fort, trap, deceive)
- *Rule.* Once a fight, when one of your traps destroys an attacker, it may trade places unseen with an unmoved hidden piece of yours beside it. The horrors know the trap is one of the two.
- *Mechanism.* `killed`, defender branch, holder's choice (the AI and the bot decide by `ai.value`): `Engine.trade(side, trap, partner, [trap, ...unmoved hidden neighbours of the trap])`. The partner is never another trap or the Volume. By 3.6 the horrors keep a zone "1 trap among these" and the intersection of what they knew. Honest for any observer, so it could be given to a master.
- *Changes.* A trap can kill twice, but the square that killed is not forgotten: the horrors know the trap is still close. Fielding three or four traps becomes a plan.
- *Synergies.* The Gull Row Wards and the Pedlar’s Barrow (kill, slip aside, walk away), the Gamekeeper’s Tripwire (the kill fires the wire before the trade), Barbed traps.

**20. The Wreckers’ False Light** (new; extends the Plaster Mask; deceive, trap)
- *Rule.* Your traps may wear disguises free of your disguise count, and one of them may wear your Lullaby's face. The horrors know any face you show may hide a trap.
- *Mechanism.* In `canMask` (225), traps skip the `masksUsed` check and are not counted by it. The Volume's face is allowed only for a trap of a side holding the Wreckers’ False Light. **Pass 1 closes the default:** no piece may wear the Volume's face otherwise (today any can, and the AI then rules out the real Volume). `maskRoom` still caps every face. When the holder has the Wreckers’ False Light, deduce for the observer treats every `'start'` face as `{shown type, trap}` (`opts.shownMay`, read from the public mod only). A disguised trap never moves, so only a fight or a count contradiction breaks it.
- *Changes.* Traps become active decoys: one disguised as a 1 invites an attack, one disguised as a 6 holds a lane, one disguised as the Lullaby splits the Volume hunt. The horrors' answer is to spend a 3.
- *Synergies.* St. Wren’s Candle Stubs, Salt Circle (two "Lullabies" that each punish an attacker), Decoy, the Pedlar’s Barrow with the Burglars' masksHold (a walking "Lullaby").

**21. Captured Orders** (new; replaces Cipher Book; intel, elite)
- *Rule.* Twice a fight, when your piece destroys a horror by attacking, you learn for each hidden horror beside the square it fell on whether it outranks the horror you destroyed. A trap or the Volume counts as not outranking it.
- *Mechanism.* `killed`, when the fallen piece is the opponent's, the killer is the holder's attacking piece and `cause` is `'fight'`. A trap's kill, a draw-back or a tie does not fire it. The Quarrymen’s Dynamite’s 1 taking a 6 is an ordinary attacking kill (`assassinKillsCaptain`, engine.js:389, makes the 1 win that one fight) and fires it like any other. Rank k is the fallen horror's, which the fight revealed. For each hidden opponent piece orthogonally beside the fallen piece's square: `fx.learn(owner, id, outranks ? typesAtOrBelow(k) : typesAbove(k))`. `seen: 'all'`, with a public counter (2 a fight). Its facts land in the same `killed` batch that arms the Storming Ladder or the Signaller’s Flags link, so the extra move is chosen knowing them. No randomness; a fight rule, so a master could carry it.
- *FIRED.* "Captured Orders: of the two horrors beside the fallen Sitter (4), neither outranks it."
- *Changes.* A winning attack is worth more than the kill: it reads the line around it. Killing a high piece shows where the higher ones are not; killing a low piece sorts its neighbours into officers and the rest. It rewards attacking into clusters, and it is the attacking counterpart of the Last Telegram, which pays for a loss.
- *Synergies.* The Last Telegram (both ends of every exchange), the Storming Ladder and the Signaller’s Flags (learn, then spend the extra move on the answer), the Runner’s Field Notes, the Quarrymen’s Dynamite, the Regulars’ Manual (three safe attacks a fight), Case files (a horror known at the start is a kill planned before the first move).

**22. The Pilot’s Sounding Lead** (new; intel, engineer)
- *Rule.* Once a fight, instead of moving, your 3 surveys: you learn how many traps stand in the horrors' front row and how many in their back row. The surveying 3 is revealed.
- *Mechanism.* A turn-using action (key Y): `fx.zone(side, hiddenIdsInFrontRow, 'mine', n)` and the same for the back row, with n counting hidden traps only (revealed and fallen ones are already known). Rows, not halves: the Volume always stands on the back row, so a row count never points at the Volume's side of the board. When the opponent holds it (or Cartographer), `AI.chooseSetup` gets `spreadTraps`: the chance a trap is set beside the Volume drops from 75% to 50%.
- *Changes.* You know whether their front line is mined before you send runners, and how many traps guard the back row before you send 3s. It costs a turn and shows a 3.
- *Synergies.* Prodding Rod, Cartographer, the Dig's tunnels, Fleet runners.

**23. The Informer’s Letters** (new; deceive)
- *Rule.* Once a fight, a revealed piece of yours and an unmoved hidden piece of yours beside it trade identities unseen, and both go face down. The horrors know the revealed rank is one of the two. Neither may be a trap or your Lullaby.
- *Mechanism.* A free action (key I): `Engine.trade(side, a, b, [a, b])`. By 3.6 the horrors keep the zone "one of these two is the 6" plus the intersection of their facts, so a human and the AI know the same thing. Announced to both sides. It differs from the Burglars' sleight, which never touches a revealed piece; for the Burglars the card says so.
- *Changes.* A revealed 7 or 6 is no longer a fixed target: the horrors must split their attention between two squares. Keeping an unmoved reserve beside the front matters. The masters' reveal twists can be partly undone.
- *Synergies.* The Burglars' sleight, the Grand Army's formation, Bodyguard (guard, then vanish), the Thimblerigger’s Cups, the Leaf.

**24. The Gatling Crank** (new; flank, swarm)
- *Rule.* A horror with your pieces on two opposite sides of it (left and right, or in front and behind) is pinned: its only moves are attacks on those two pieces. A side whose only moves are pinned attacks may pass instead. A side with two movers or fewer cannot be pinned.
- *Mechanism.* `moves.filter` in `movesFor` for the opponent of the holder, skipped when that side has two movers or fewer. When every legal move of a side is a pinned attack, `legalMoves` adds `{ pass: true }`, which `applyMove` accepts and the stuck check counts as a move. Positions and owners only, so it works on views and the AI's moves equal the engine's. `p.pinned` is public. `ev.fired` names the pin when a horror's options shrink.
- *Changes.* Holding a piece in place becomes a tactic. Two cheap pieces freeze a revealed 7 away from your Lullaby. A pin never forces a suicide: the horrors may wait it out, so a pin buys tempo, not a won endgame.
- *Synergies.* The Netmender’s Pincers, the Hobnailed Boots, martyrs and Grudge as pinners, the Draft Wheel, the Kennel's dogs and the Dig's tunnels to reach the far side.

**25. Engineer's Kit** (new; engineer)
- *Rule.* Once a fight, instead of moving, your 3 can raise a barricade on an empty square beside it or clear a square of shelving or water beside it. Never an Eye, never in a deployment row, never cutting the board in two. The 3 is revealed.
- *Mechanism.* A turn-using action (key J): `fx.terrain`. A search from each deploy zone must still reach the other, or the square is not offered. Tunnels pass under barricades (they are lakes). `capacity()` is untouched, because deploy rows are excluded.
- *Changes.* Cut a runner lane, make a chokepoint in front of your traps, or open a flank. The 3 becomes the army's engineer, so a second or third 3 earns its place.
- *Synergies.* Mason, the Dig's tunnels, the Masonry Lens (funnel horrors past an Eye), Prodding Rod.

**26. Salt Circle** (new; replaces Salt Line; fort)
- *Rule.* The first horror to attack your Lullaby each fight is destroyed, unless it is a 3, which takes the Lullaby as usual. Then your Lullaby is revealed. With St. Wren’s Candle Stubs, a 3 is destroyed too.
- *Mechanism.* A `combat` stage `salt` before capture: if the defender is the Volume and `o.defUses.saltCircle > 0`, use the trap result (with `wardsHold` if held). The charge is a public counter, so `explain` stays a pure function of view-readable inputs built by `fightOpts`. It is spent in `applyMove`. The revealed Lullaby can never be re-hidden (3.6).
- *Changes.* The Volume can be bait. Traps are freed from guard duty for sensing or decoys. The horrors' 3 becomes their Volume hunter.
- *Synergies.* St. Wren’s Candle Stubs (no piece takes it on the first attack), the Wreckers’ False Light. *Against:* The False-Bottomed Valise (a revealed Lullaby cannot move).

### Rare (7)

**27. The Cannon-Bronze Star** (kept; `tiesWin`)
- *Rule.* Ties go to you: when ranks are equal, only the horror dies.
- *Synergies.* Overlaps with the Netmender’s Pincers and formation. The card says so.

**28. Leaf of the Forty-first Volume** (kept; `exposeOne`, `noRevealSanity`)
- *Rule.* Seeing horrors in a fight costs no sanity. One of your pieces starts each fight exposed. (Power-up sights still cost their printed price.)
- *Synergies.* The Thimblerigger’s Cups (a trade at the start), the Informer’s Letters.

**29. The Missing Courier’s Dispatch** (new; the first reveal power-up; probe, attrition; ships after VARIETY's Nerve)
- *Rule.* Twice a fight, when one of your runners is destroyed, you may pay 2 sanity to reveal a hidden horror of your choice within two squares of where it fell. Not its killer, and never one on their back row.
- *Mechanism.* `killed` for a runner of the holder. Candidates: hidden opponent pieces at Manhattan distance 1-2 from the square, not the killer, not on the opponent's back row (`AI.chooseSetup` always puts the Volume there, so the Volume is never a candidate and skipping a piece hints at nothing). The player picks one or declines; `fx.reveal(id, 'rule')` spends a Sight; the 2 sanity is spent as Steel's is, whatever the Leaf or Smelling Salts say. `checkMaskContradictions` runs after. *AI:* no change to kill values. When the opponent holds it, `ai.value` adds a small positional penalty for the AI's own unrevealed officers standing within two squares of its contact line, so it keeps them back rather than refusing to take runners. *Grief masters:* the sanity spent teaches the Mourner and the Mare a piece, as every sanity loss does; the card's "Works against" line and the master box say so.
- *Changes.* An outright reveal: earned (a runner dies), costed (2 sanity, a Sight), capped (twice). Where a runner dies now matters as much as what it hits.
- *Synergies.* The Draft Wheel (die twice), the Lowell Mill Bell, the Runner’s Field Notes, the Signaller’s Flags, the Gatling Crank (a runner pinner dies beside its target). *Against:* Case files (they spend the Sights first).

**30. The Masonry Lens** (new; extends Hand Mirror; offered from Floor III; intel, engineer; ships after VARIETY's Nerve)
- *Rule.* The Eyes in the Wall watch the horrors instead of you. From your first move on, each Eye reveals the first hidden horror that stands beside it, then closes for the fight. Each sight costs 2 sanity. At most two sights a fight. Switch it on or off for each fight before you place.
- *Mechanism.* `eyesLook` (632) takes the watched side: the opponent of a side holding `turnedEye` and switched on, else the player. It is not called in `beginFight` for the turned direction, so nothing is seen before the first move (f6c's Eye at (2,0) beside the horrors' (1,0) no longer fires at setup). Each Eye records `closed` in `s.eyesClosed`. Each sight spends a Sight and 2 sanity, not waived by the Leaf's `noRevealSanity` or Smelling Salts. The switch is a placement-step toggle, defaulting off against the Mourner and the Mare. *AI:* when the opponent holds it, `AI.chooseSetup` gets an `avoid` list of squares beside Eyes for hidden officers, and positional scoring keeps hidden horrors off open Eye squares; since each Eye sees once, it stops costing the AI lanes once it has closed.
- *Changes.* The Eye squares become your watchtowers for one sighting each: you choose when to spend them by where you herd the horrors.
- *Synergies.* Engineer's Kit (barricade so the only lane passes an Eye), the Signaller’s Flags (a sighted horror is a legal link). *Against:* the Mourner and the Mare (each sight's sanity teaches them a piece; the card and the master box print it), Hand Mirror (replaced), Case files (they spend the Sights first; the card says so to the Asylum).

**31. The False-Bottomed Valise** (new; extends sleight; Burglars only; deceive, fort)
- *Rule.* Once a fight, while your Lullaby is hidden, it trades places unseen with a hidden piece of yours that has not moved and stands within two squares of it (counting steps, not diagonals).
- *Mechanism.* Offered only to a party holding `sleight`. A free action (key I). `Engine.trade(side, volume, b, eligible)`, where `eligible` is **every unmoved hidden piece of the side**, whatever the Volume's square, so the set reveals nothing about where it stands. The partner must be within Manhattan distance 2 (the holder's restriction, hidden). By 3.6 the horrors keep the intersection of their facts on the eligible pieces; the zone "the Volume is among these" is already true. Refused for a revealed Volume (the tide, Salt Circle). The one Volume relocation a fight (section 2).
- *Changes.* The setup square stops being final. A half-mapped wall can be abandoned in one action. It rewards a still back line, which pulls against attacking with back pieces.
- *Synergies.* The Wreckers’ False Light, the Coal-Hole Cover, the Burglars' sleight (which stays banner-free). *Against:* Salt Circle (after it fires, the Lullaby is revealed and cannot move).

**32. The Lowell Mill Bell** (new; a Standing Order; swarm)
- *Rule.* You may field two pieces beyond the cap (15 and your Lullaby, every deploy square) if every piece past the 13th is a 1 or a 2. You field at most two 6s and 7s together. The horrors still answer the strength of every piece you field.
- *Mechanism.* `Run.TRIGGERS.fieldCap` in `benchAdd` and `defaultFielded`: the 14th and 15th places take only runners, seers, assassins and martyrs, and a third 6 or 7 is refused with the reason on the button. The extra pieces weigh as any piece (4.2), so they bring their share of horrors, and `H_max` is built for 15. It is the one rule that bends the cap, and only for the cheapest ranks. **Standing Orders:** you hold at most one, and taking another replaces it.
- *Changes.* 15 pieces, mostly cheap, with a few 5s. Officers turn from the core into a luxury; Giant-killer and Grudge 2s become stars. It fields more pieces, not a weaker host, and the time limit scores the share of strength left, so it must fight to win.
- *Synergies.* The Last Telegram, the Draft Wheel, the Missing Courier’s Dispatch, the Gatling Crank, the Netmender’s Pincers, Levy.

**33. The Regulars’ Manual** (new; a Standing Order; elite)
- *Rule.* When you field 10 pieces or fewer besides your Lullaby, three times a fight a piece of yours that loses an attack draws back instead, unless a trap destroyed it.
- *Mechanism.* A `fightSetup` trigger reads the locked lineup: at 10 pieces or fewer, Run sets the engine mod `armyWithdraw: 3`, a public pool spent in `applyMove`'s losing branch after the piece's own withdrawals, and never against a trap. At 11 or more it sets nothing, and the lineup bar says so ("The Regulars’ Manual: field 10 or fewer"). Because it is an engine mod, the horrors' view, their threat model and the "Rules in force" card all show it. The horrors still scale on the strength you field, so a few strong pieces meet a host their strength buys, more horrors than they have pieces.
- *Changes.* Few pieces; three probes a fight that survive but reveal themselves. Abilities and Teach matter more. A small army is easier to read, which is the built-in cost.
- *Synergies.* The Storming Ladder, the Fallen Officer’s Sword, Ironclad, Bodyguard, the Runner’s Field Notes (three safe probes at the marked officers).

### Legendary (3)

**34. The Thimblerigger’s Cups** (new; deceive)
- *Rule.* Twice a fight, when one of your pieces is revealed without a fight, on your next turn it may trade identities, free and unseen, with an unmoved hidden piece of yours within two squares. Both go face down. Neither may be a trap or your Lullaby.
- *Mechanism.* `revealed` with a cause other than `fight` (`start`, `eye`, `twist`, `rule`; never `tide`, which only reveals the Volume): the id goes to `s.shellReady[side]` unless it is a trap or the Volume. A free action (key I): `Engine.trade(side, a, b, eligible)` with `eligible` = `a` plus every unmoved hidden piece of the holder within Manhattan distance 2 of `a`. By 3.6 the horrors keep a zone "the 6 is one of these" and the intersection of their facts. Announced. No loop: a trade never reveals anything.
- *Why it changes a run.* The masters' reveal twists (Vigil, Watchman, Follower, Moth-Mother, Unpicker), the Eyes, the Leaf and Marked pieces all become local repositioning. A curse becomes an asset. An unmoved reserve near the front becomes the core of the army.
- *Synergies.* The Leaf, Marked pieces and Levies, the Informer’s Letters. Anti-synergy: Hand Mirror.

**35. The Gull Row Wards** (new; extends the Pedlar’s Barrow; fort, trap)
- *Rule.* Your traps walk: each may move one square at a time, up to three times a fight, never attacking, and still destroys whatever attacks it. The horrors know a piece of yours that has moved three times or fewer may be a trap.
- *Mechanism.* `moves.extend` lets a trap step while its `steps` is under 3 (they never attack, because a trap is not a mover in `INFO`). `moverCount` still ignores traps, so the movers end-check is unchanged. Deduce gets `opts.staticSteps: { mine: 3 }` for that side: a moved piece with `steps` ≤ 3 may be a trap; more is proof of a mover. `steps` is public for every piece (3.7).
- *Why it changes a run.* Traps become moving walls that push a minefield forward, seal a lane mid-fight or escort the Lullaby, for three steps each. Most pieces that keep moving are provably not traps, so the horrors keep attacking.
- *Synergies.* The Coal-Hole Cover, the Gamekeeper’s Tripwire (a wire that walks to the front), Barbed traps, the Wreckers’ False Light with masksHold. A draw still loses, so you still need movers.

**36. The Signaller’s Flags** (new; tempo, flank)
- *Rule.* Three times a fight, when a piece of yours destroys a horror by attacking, another of your pieces that has not moved this turn may move at once. A chained move may attack only a revealed piece, never the Volume. No more than three moves in one turn (since 7 December 2026 the horrors' cap alone: your turn has none).
- *Mechanism.* `killed` with `cause: 'fight'`: `fx.arm(side, { lock: { not: movedThisTurn }, noHidden: true, noVolume: true, src: 'chain' })` with `ev.free`, granted only if such a move exists. Three links a fight, a public counter. The three-move cap covers every extra-move source. The Storming Ladder resolves first if both apply. `reachOf` reads the links left (3.5) **before the rule ships**, with its test.
- *Why it changes a run.* Certainty becomes tempo: every known target (from attacks, the Missing Courier’s Dispatch, the Masonry Lens, Case files, the tide) is a possible link. It cannot snowball: three links a fight, never onto a hidden piece or the Volume.
- *Synergies.* The Missing Courier’s Dispatch, Captured Orders, Case files, the Storming Ladder, the Netmender’s Pincers, the Fallen Officer’s Sword, the Hobnailed Boots.

### Dropped, and why
- **Forward Posts** (set up beyond the deploy rows): breaks "set up two rows deep".
- **Surveyor's Chain** (move lakes before each fight): it overrides the floor's three layouts. A later candidate only if the owner wants it.
- **The Mole** (reveal a front-row horror and make it lose to your 1s and 2s): the strongest reveal and a new combat exception. Held for the second wave.
- **Signal Flare** and **Dead Letter Office**: a third runner reveal, and the Missing Courier’s Dispatch for every loss. They overlap, and Dead Letter would dominate with the Lowell Mill Bell.
- **Hit and Run** (runners withdraw from distance): a numeric withdrawal.
- **Entrenched** (attack two squares away): a new kind of move that the threat model and the player both struggle to read.
- **Sally Port** (a reserve enters mid-fight): the army list grows mid-fight. The Draft Wheel covers in-fight returns.
- **Honour Guard** (relic): kept as the Bodyguard ability.
- **Barbed Wire** (all traps barbed): weak alone, and Barbed already exists as an ability in the trader's trap slot.
- **Ghost** (ability) and the first **Soft Shoes** (1s unreadable): both handed out the Asylum's doctrine, and both hid a move both sides watched.
- **A free per-fight trap count by board halves** (the first Pilot’s Sounding Lead): traps cluster by the Volume, so it pointed at the Volume's half every fight for free.
- **Second wave**, after the checkpoint: Field Headquarters (a revealed 7 lets its neighbours draw back), Powder Train (trap blasts), Interior Lines (move through your own pieces), Passage of Lines (swap two adjacent friends), Swift Victory (a fast win adds a reward card), Garrison Drill (benched pieces train).

### Synergy map
Groups of pieces, relics and abilities that tend to grow together. Nothing locks a run into a group. Every one of the 33 non-legendary modifiers sits in at least one row (a few in two); the legendaries cut across.

| Strategy | Core | Grows with | The surprise |
|---|---|---|---|
| Sacrificial reconnaissance and attrition | The Last Telegram, the Missing Courier’s Dispatch, the Draft Wheel | Signaller, Signal Picket, runners, Planchette, Bull's-eye Lantern | The Draft Wheel plus the Missing Courier’s Dispatch: one runner dies twice and reveals twice (two Sights) |
| Espionage, deception and intelligence | The Wreckers’ False Light, the Informer’s Letters, Captured Orders, the Runner’s Field Notes | The Spare Plaster Mask, the False-Bottomed Valise, the Leaf, Decoy, the Burglars, the Asylum's Case files | The Thimblerigger’s Cups plus the Leaf plus Marked pieces: every curse becomes a free trade |
| Fortification and territory | The Coal-Hole Cover, Salt Circle, the Gamekeeper’s Tripwire, St. Wren’s Candle Stubs | The Pedlar’s Barrow, Warden, Pioneer Charge, Barbed and Creeping traps | The Wreckers’ False Light plus Salt Circle plus St. Wren’s Candle Stubs: two "Lullabies" that each destroy their first attacker |
| Mobility, aggression, flanking | The Hobnailed Boots, the Netmender’s Pincers, the Storming Ladder, the Fallen Officer’s Sword, Soft Shoes | Lancer, Fleet, Light-footed, the Grand Army, the Kennel | The Gatling Crank plus the Netmender’s Pincers: a pinned horror is always pincered |
| Elite units and abilities | The Regulars’ Manual, Bodyguard, the Storming Ladder | The Cannon-Bronze Star, Ironclad, Teach, Colour Guard, the Works' Engine | The Regulars’ Manual plus the Runner’s Field Notes: three safe probes straight at the marked officers |
| Low ranks that add up | The Lowell Mill Bell, the Gatling Crank, the Draft Wheel | The Quarrymen’s Dynamite, Levy, Forlorn Hope, Giant-killer 2s, Grudge 1s | Soft Shoes plus Forlorn Hope: a martyr that closes before it can be read |
| Battlefield manipulation and engineering | Prodding Rod, Engineer's Kit, the Pilot’s Sounding Lead, the Masonry Lens | Hand Mirror, Mason, Cartographer, Annotated Catalogue, the Dig | Engineer's Kit plus the Masonry Lens: barricade until the only lane passes an Eye |

Legendaries cut across groups. The Gull Row Wards turns a fortress into a raider. The Signaller’s Flags turns intelligence into tempo. The Thimblerigger’s Cups turns being seen into hiding.

**Redundancies and anti-synergies, printed on the card:** St. Wren’s Candle Stubs against Barbed traps; the Cannon-Bronze Star against the Netmender’s Pincers and formation; Hand Mirror against the Thimblerigger’s Cups; the Masonry Lens replaces Hand Mirror's effect; the Storming Ladder against Shade; Salt Circle against the False-Bottomed Valise; the Missing Courier’s Dispatch and the Masonry Lens against the grief masters; the Missing Courier’s Dispatch, the Masonry Lens and Prodding Rod's trap reveal against Case files (they share the Sights).

## 6. Reward choices

### Where choices appear
| Screen | Today | New |
|---|---|---|
| Ordinary fight | 2 units + relic/promote/unit + refits | **3 cards, one per lane**, plus "Take silver" (10/15/20 by floor) |
| Elite | 2 relics + gifted piece | 3 cards: two relics (at least one uncommon or better) and a specialist (tier 2+); 30% of the time a Teach card (tier 2) replaces one relic |
| Master, Floors I-V | 2 relics + gifted tier-3 piece | 3 cards: a relic (uncommon or rare, 50/50), a gifted tier-3 specialist, and a rare-or-legendary card |
| Master, Floor VI | 2 relics + gifted tier-3 piece | none: the descent is won (`afterReward` already ends it); a score screen shows the relics' firings over the descent |
| Recruit room | 1 of 3 units | 1 of 3, at least one a specialist; one card offers a choice of two abilities (tiers 1-2) |
| Stair | 2-3 units, automatic | take 2 of 4 (3 of 5 from Floor V); any one may be swapped for a Teach card (tiers 1-2), shaping a piece instead of adding one |
| Camp | Rest or Train | one of Rest, Train, Study (Teach), Retrain, Dismiss; Whelp for the Kennel |
| Trader | 4 units, 3 relics, services | 5 unit slots (adds specialist), 3 relics (never legendary), the Provisions shelf, services: inn, Training, Cleanse, Teach (45), Dismiss (5 silver) |

**The three lanes of an ordinary fight's reward:**
1. **Recruit:** a piece. Any ability is named. The card prints no price and no weight: what the piece brings shows in the horrors' army column when you field it (4.2). The roster has no limit (4.4).
2. **Relic:** a modifier.
3. **Drill:** shape what you have. One of:
   - Teach: one of two abilities (tiers 1-2) for a piece the card names;
   - Promote: a named piece, with the calling choice (VARIETY 13);
   - Retrain sideways;
   - Refit (the Works).

   (Commission is gone with Command: 4.1 says why.)

"Take silver" replaces "Take nothing", so declining is a real option. The same screen always asks "more pieces, a new rule, or better pieces?"

### Which pool each source draws from
`Run.relicDraw(run, source)` replaces bare `giveRandomRelic(run)` calls. Every caller names its source:
| Caller | Pool |
|---|---|
| Relic lane, elite, master, trader | the rarity tables below, with pity and the caps |
| The Dig's finds (`fx.run.finds`, run.js:522) | a pick of two cards from the ordinary relic-lane table for the floor, with legendaries and Standing Orders left out; not counted toward pity |
| Events ("Open your family's drawer", "Under a pillow") | one common, as today, never a Standing Order |
| Provisions | the shelf only; never from a relic draw |

A Standing Order is only ever taken from a card the player chose, so a find or an event can never silently replace one.

### Rarity odds for a relic card (weights common / uncommon / rare / legendary)
| Source | Floors I-II | III-IV | V-VI |
|---|---|---|---|
| Ordinary fight, relic lane | 70 / 26 / 4 / 0 | 55 / 33 / 11 / 1 | 45 / 37 / 16 / 2 |
| Elite | 0 / 75 / 25 / 0 (Floor II: 0 / 65 / 25 / 10) | 0 / 62 / 28 / 10 (III), 0 / 62 / 35 / 3 (IV) | 0 / 55 / 40 / 5 |
| Master, card 1 | uncommon 50 / rare 50 | same | same |
| Master, card 3: chance of legendary, else rare | I 0%, II 25% | III 35%, IV 35% | V 45% |
| Trader | two commons; one uncommon (70%) or rare (30%) | same | rare 40% |

### Cadence and pity
- **Rare pity:** `run.pity.rare` counts relic cards dealt below rare **on reward screens** (not the trader, not finds or events) since the last rare or better. At 8, the next reward relic card is rare.
- **Rare rotation:** a rare already offered this descent is not offered again until every other rare the party may hold has been offered (`run.raresOffered`).
- **Legendary pity:** if no legendary has been offered by the end of Floor II, Floor III's master deals one.
- **Caps:**
  - at most one legendary on a screen;
  - each legendary offered at most once a descent;
  - after one is taken, legendary chances halve for the rest of the descent.
- **Expected per descent:** about 17 reward screens (the Floor VI master gives none), 6-8 relics taken, 4-5 distinct rares offered, about 2 legendaries offered (the first usually by Floor III) and 0.6-1 taken. A build takes shape by Floor III.
- Taking a legendary at a master means passing on the gifted specialist and the other relic. That is the cost.

### Emergence without scripting
- One card on each screen is drawn with affinity: weight × (1 + 0.33 per tag it shares with relics and abilities the player holds), at most ×2. Tags the party's doctrine already implies do not count (deceive for the Burglars, tempo for the Grand Army, trap for nobody by default; the list sits on `STARTS[party].tags`). The other cards ignore tags. Builds grow but are never guaranteed, and a pivot is always on offer.
- Every card prints "Works with:" and "Works against:" lines from `Content.RELICS[id].works` / `.against` and the player's holdings ("Works with: Signaller (you have one): its fall transmits too").
- **Exclusions:**
  - Standing Orders replace each other;
  - The Hobnailed Boots only with Forward!, the False-Bottomed Valise only with sleight;
  - Hand Mirror and the Masonry Lens only from Floor III;
  - The Missing Courier’s Dispatch and the Masonry Lens not dealt until VARIETY's Nerve is built (`C.NERVE` flag);
  - a relic the party's doctrine already gives is never offered.

### The Provisions shelf
- Each trader visit shows **two** provisions drawn from the shelf, not all of them.
- The Witch Bottle appears only from Floor III, at 110 silver, and still at most once a descent (as today). A lost fight ending the descent makes it the strongest single item in the game, so it must not be a Floor I default.
- The Library’s Quarterly Draft’s price rises with the floor (it pays back less the later it is bought).
- Telemetry tracks the share of descents that buy each provision; target at most 60% for each.

### Avoiding obvious picks
- No card prints a weight or a price in strength (the trader's silver prices stay). The cost of a stronger piece is the stronger host it meets, which the lineup step shows live; the cost of any new piece is a place among 13 when you field it (the roster has no limit).
- Lanes make the choice a different kind of thing, not a bigger number.
- Take silver makes every card cost the silver passed up, and Dismiss pays too little to turn a card into silver.
- Telemetry logs every offer and pick. A card picked more than 70% or less than 10% of the times it is offered gets retuned.
- Retiring the economy relics to the Provisions shelf removes the most common dead picks.

## 7. The horrors' AI and Deduce

### General changes
1. **Views stay the boundary.** The AI is only ever called with `viewFor` (run.js:468-474). The whitelist (3.7) and shuffled ids come first. `AI.chooseSetup` is called on a board with no opponent pieces (4.2).
2. **Shared rule functions.** `AI.posQuirks` is deleted; the AI calls `Engine.fightOpts` on the view. `threatAt`'s reach (ai.js:206-229) becomes `Engine.reachOf(view, q)`. It counts pack reach, tunnels, Light-footed and Fleet as public possibilities, Soft Shoes' two-square 1s, an armed `extra`, Forward! uses left, kill-armed extra moves (the Storming Ladder, the Signaller’s Flags links left), the Fallen Officer’s Sword, and rule `ai.reach`.
3. **Values from rules.** `makeValuer` (144) adds `RULES[id].ai.value(view, side, type)`:
   - The Missing Courier’s Dispatch: a positional penalty on the AI's own hidden officers near the contact line; kill values unchanged;
   - Salt Circle and the Wreckers’ False Light raise the AI's own 3;
   - engineFive zeroes the assassin;
   - The Gatling Crank raises its own martyrs as pinners;
   - The Masonry Lens: hidden horrors off open Eye squares.
4. **Actions.** `AI.freeActions(view)` runs in `Run.enemyMove` (run.js:468) before `chooseMove`. It uses whatever actions a master's doctrine gives: The Informer’s Letters when its 7 is revealed and threatened, the Storming Ladder steps, Stay, pass. `AI.chooseDeploy(view)` picks deploy targets (most uncertainty).
5. **Extra moves** are just another turn on the view: `chooseMove` runs again while `extra[side].armed`.
6. **Abilities of a piece revealed by a fight become public** (both sides). Today the view strips quirks even after a reveal, so the AI keeps attacking a revealed Ironclad with exceptions. This needs the owner's nod (section 10), because it changes what a reveal shows. A disguised piece shows no abilities. Bodyguard is always public on a revealed piece, whatever the ruling.
7. **The AI never reads hidden fields.** Every test that runs the AI uses only views. The horrors carry no abilities and no masks, so the player's marks are never misled; the AI's marks are misled only by the player's deliberate bluffs (masks, Two-faced, Decoy, Light-footed, Fleet, Creeping), which is the point of them.

### Deduce changes
- `opts.zones` (the Pilot’s Sounding Lead, Cartographer, every trade). Class keys in `solve` (deduce.js:57-68) also carry zone membership. At the leaf, a split is kept only if, for every zone, the count of its hidden members of `type` equals `n` (n already reduced by known members, 3.6). It stays exact and cheap at 16 pieces; it is timed on a phone.
- `opts.staticSteps` (the Pedlar’s Barrow: 1, the Gull Row Wards: 3, Creeping: per its rule). The `allowed` filter (deduce.js:61-62) keeps `mine` for a moved piece of a side whose public mods let traps step, while `p.steps` is within the limit. This fixes today's wrong marks.
- `opts.farTypes` (Soft Shoes): which kinds a given `far` allows.
- `opts.shownMay` (the Wreckers’ False Light): a `'start'` face counts as a candidate `{shown, mine}`, not a certainty.
- Facts from rules come with `factWhy`, read only by the UI.
- **Relaxation (deduce.js:33-45) is reordered.** When the facts contradict, it drops movement facts first (moved, movedFar, far), then masks, and keeps rule facts and zones unless they alone are inconsistent. Today step 4 drops every `exclude`, so one bluff would erase all rule information. A rule fact or zone can never be the cause of a contradiction, because each is true (section 8 tests it).

### Per mechanic
| Mechanic | Modifiers | View | Deduce | AI |
|---|---|---|---|---|
| Comparisons and exclusions | The Last Telegram, the Gamekeeper’s Tripwire, Captured Orders, the Runner’s Field Notes, Prodding Rod | `facts[side]` | `exclude`, as today | reads its own facts when a master carries the rule |
| Zone counts | The Pilot’s Sounding Lead, Cartographer | `zones[side]` | `opts.zones` | the same |
| Outright reveals | The Missing Courier’s Dispatch, the Masonry Lens, Prodding Rod (traps), Case files | `seen: 'rule'`, Sights | revealed, as today | drops hide cost on a known piece; positional answers (Eyes, contact line) |
| Re-hides and trades | The Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise, the Thimblerigger’s Cups, sleight | announced firing; facts rewritten by `trade` with zones | exact: intersection plus zones | sees the announcement; must not diff ids |
| Re-hide by forgetting | Shade (player-only) | announced; `forget` | loosens | blinder than a human on that piece, by design, so never given to a master |
| Disguised traps | The Wreckers’ False Light, Decoy | `seen: 'start'`, like every face | `opts.shownMay` from the public mod | doubts start faces when the opponent holds it |
| Extra moves | The Hobnailed Boots, the Fallen Officer’s Sword, the Storming Ladder, the Signaller’s Flags | `extra`, `uses` | none | `reachOf` adds the full budget; plays extra turns |
| Movement rules | The Gatling Crank, the Gull Row Wards, Soft Shoes | positions, mods, `steps`, `far`, `pinned` | `opts.staticSteps`, `opts.farTypes` | legal moves (and pass) from the view |
| Tie and stage rules | The Netmender’s Pincers, Salt Circle, the Cannon-Bronze Star | mods, positions, public counters | odds via `explain(fightOpts)` | the same |
| Defender swap | Bodyguard | the guard is revealed and its ability public | none | odds through `fightOpts` |
| Terrain | Engineer's Kit, the Masonry Lens | `lakeGrid` (copied), `eyesClosed` | none | already plays on `lakeGrid`; `clearLine` reads it |
| Run-level | The cap, strength scaling, Standing Orders, Case files | not in the fight (the Regulars’ Manual and Case files as mods) | Case files as `seen: 'rule'` reveals | the host is built from strength, before the AI places it; a case-file piece is known, as after any reveal |

**Symmetry checks.** Every engine rule must run identically with the mod on the enemy side: a mirrored position gives a mirrored result. Rules that stay deliberately one-sided (Shade, the Asylum's unreadable, Case files, the cap and strength scaling, rewards) are listed as such.

## 8. Balance and testing

### Targets (smart bot, depth 0 unless stated)
| Measure | Now | Target |
|---|---|---|
| Descents won (Grand Army) | 53% | 40-55% |
| Ordinary fights won | 96% | 96-98% |
| Median fight length | 31 turns | 26-36 |
| Timeout endings | not tracked | 10% or less overall **and for every style in 4.6** (gates passes 3 and 7) |
| Horror identities learned by attack, median fight | nearly all | 65% or more of **identified** horrors (below); at least 45% for the top tenth of builds |
| Candidates of the median hidden horror at turn 15 | not tracked | 3 kinds or more |
| Volume candidates at the first attack on it | not tracked | median 3 squares or more, by cause |
| Outright reveals by power-ups a fight | 0, except the Asylum's Case files (up to 3) | median 1 or fewer (the Asylum after its third master: 3, all Case files); never above 3 (the Sights cap) |
| Relics taken per descent | not tracked | 6-8 |
| Distinct rares offered per descent | not tracked | 4-5 |
| Legendaries offered / taken per descent | 0 | about 2 / 0.6-1.0, the first offered by Floor III in most descents |
| Pick rate of each card when offered | not tracked | 10-70% |
| Each relic's lift (offered and taken against offered and skipped, same floor; descents won) | not tracked | none above +20 points, none below -10; legendaries judged per fight held, not per descent |
| Rule firings for holders | not tracked | each relic fires in at least 1 fight in 3 |
| Standing Orders | not in game | each within ±8 points of baseline |
| Build spread | not tracked | at least 3 of the 6 styles in section 4.6 each make up 10% or more of won descents, **per expedition** as well as overall |
| Provisions | not tracked | no provision bought in more than 60% of descents |
| Horrors' attacks per turn against the Gull Row Wards holders | not tracked | at least 70% of the baseline |
| Masters | 80-100% | per VARIETY: 85-92% each |

**Identified** means Deduce gives the horror a single candidate kind (100%; a second report uses 90%). The cause credited is the source of the last fact that narrowed it: an attack, a power-up reveal (Case files included), a rule fact, a zone, or count elimination. So a board solved by stacked partial facts is counted, not hidden behind "no reveals".

An exceptional run is allowed: a top build may win far more often. The target is that no single relic or style wins regardless of what else the run holds.

### Bot work (prerequisite for any tuning)
- `players.js`:
  - search candidates for every action in `Engine.ACTIONS`, including the existing Forward!, sleight and raise, which the bot ignores today, and the pass;
  - deploy actions (targets by uncertainty), the Masonry Lens switch;
  - extra-move turns.
- **Fielding:** choose up to 13 from the roster. `hostList` is deterministic, so the bot can price a lineup exactly by the host it meets: greedy by worth against that host, then compare two lineups by short rollouts. It must sometimes field fewer than 13 or a trap when that wins (the target in 4.6).
- **Rewards:** replace the stale `RELIC_WORTH` (it still lists `hounds_nose` and `field_glasses`) with a tag scorer plus short rollouts, as the bot already does for events. Learn Teach, Dismiss, Standing Orders and the Provisions shelf.
- **`sampleWorld` from the view.** Today it clones the true game (players.js:69, the `clone(g)` at 85), so it copies `rngState`, `s.ruleRng`, the horrors' owner-only counters, `s.deployChoices`, `s.shellReady` and the true enemy `extra` locks. It is rebuilt from `viewFor(g, 'player')` plus the sampled types. It reseeds `rngState` and `ruleRng`, and sets the opponent's hidden counters to their maximum. A test checks that two true states with the same player view give identical sampled worlds.

### Telemetry to add
- `sim.js`:
  - tally `ev.fired` per rule per fight;
  - reveals by cause (`fight`, `rule:<id>`, `eye`, `twist`, `tide`, `act`), Sights spent;
  - identities by cause of last narrowing; candidates per hidden horror at turn 15; Volume candidates at the first attack on it;
  - the most moves in one turn; chained turns;
  - ties decided by each stage (`ev.attack.by`);
  - pieces fielded, places left empty, traps fielded, the strength fielded and the horrors' strength met (`S_f`, `H`, and whether the floor minimum or `OVER_S` bound it), the style (from tags held);
  - timeouts and their scores;
  - the horrors' attacks per turn;
  - the party (not only `cfg.start`).
- `sim.js`, reward logging: every offer (screen, floor, cards with kind, id, rank, abilities, rarity) and the pick; provisions bought.
- `analyze.js`, new reports:
  - `relicLift`: survivorship-safe, comparing runs offered X on floor k that took or skipped it; for legendaries, also per fight held;
  - `ruleFires`;
  - `pickRates`;
  - `buildStyles`, from tags held at the end, per expedition;
  - `infoSources`;
  - `rares`: distinct rares offered per descent;
  - legendary offered and taken, and the floor of the first offer;
  - `timeouts`, per style;
  - `provisions`.
- **Flags printed by `analyze.js`:**
  - DOMINANT: lift above 20 points;
  - DEAD: fires in fewer than 1 fight in 3, or held in under 5% of won descents when offered;
  - OBVIOUS: picked above 70%;
  - IGNORED: picked below 10%;
  - STALL: a style's timeouts above 10%.

### Tests (`test/rules.test.js`, plus additions to the engine and run tests)
- **Per rule:**
  - it fires on its condition;
  - it writes exactly the expected facts, zones, reveals or moves (Prodding Rod prods exactly one target);
  - it does not fire when blocked;
  - its uses are spent once, and a use is kept when `fx.arm` finds no legal move;
  - it runs mirrored with the mod on the enemy side;
  - its `FIRED` sentence exists for both observers and is at most 100 characters, so it fits the one-line report.
- **Never misleading,** restated as two properties:
  1. For the player as observer (the horrors carry no abilities or masks), over 300 random fights with every engine rule on for both sides: after every move, the true type of each hidden horror has non-zero probability in `Deduce.deduce(view)`, and `relaxed` is false.
  2. For any observer: every fact or zone written by `fx.learn`, `fx.zone` or `trade` is true of the true state until `forget` drops it. Run once with the intersection step of `trade` disabled, to prove the test catches stale facts.
  The AI-side bluffs (masks, Two-faced, Decoy, Light-footed, Fleet, Creeping) are tested separately: they may mislead the AI's movement and face facts, and the relaxation order keeps the rule facts and zones.
- **No leaks:**
  - `viewFor` output contains no field outside the whitelist;
  - ids carry no type (over 200 seeds, `e0` is the Volume about 1 time in 16);
  - with masks on, the view cannot tell a masked piece from a Marked one (same `seen`, same fields);
  - a `seen: 'owner'` firing changes nothing in the opponent's view;
  - `AI.chooseSetup` gives the same placement whatever the player's pieces are.
- **View and engine agree:** every turn, `legalMoves(viewFor(s, side))` equals the engine's legal moves for that side, including pins, passes, extra-move locks and the Gull Row Wards; and `fightOpts` odds on the view put full weight on `resolve()`'s result whenever the defender is known.
- **Extra moves:** The Storming Ladder with the winner boxed in neither loses the fight nor locks up; the use is kept. A free move that empties the opponent's movers ends the fight at once. The AI never leaves a known piece where a known opponent piece's two-move reach takes it when another move avoided it.
- **No infinite loops:** 200 fights with every relic held by both sides:
  - no exception;
  - no turn with more than three moves by one side; no more than three chain links a fight;
  - every fight ends by `maxTurns`;
  - rule depth never exceeds 1, and the "chained too deep" entry never appears.
- **Caps:** never more than 3 power-up reveals a fight per side; never more than one Volume relocation; the Missing Courier’s Dispatch never offers a back-row piece; the Thimblerigger’s Cups, the Informer’s Letters and the Coal-Hole Cover never take a trap or the Volume as partner; a tide- or Salt-Circle-revealed Volume never goes face down; Case files spend one Sight each, never reveal the Volume, and with three files no other rule reveals that fight.
- **Zones:** the Lodger's shuffle across a live zone deletes it; a cleared trap lowers `n`.
- **Time limit:** scored by the share of strength standing; a 13-piece swarm that has lost a third of its strength loses to a host that has lost a quarter.
- **Saves:** mid-fight `JSON.parse(JSON.stringify(run))` with every rule active, then continue: identical results. `sanitize` drops unknown ids.
- **Terrain:** Engineer's Kit never disconnects the zones (exhaustive over every layout and square).
- **The cap and strength:**
  - every start is 13 pieces and fields whole;
  - default fielding keeps a trap, and keeps the size of the last locked lineup;
  - a 14th piece is refused (the Lowell Mill Bell: a 14th and 15th only if they are 1s or 2s, and a third 6 or 7 refused);
  - a 21st piece on the roster asks for a Dismiss first;
  - the host's prefix is monotonic in strength (one more strength never removes or lowers a horror), the kept assassins follow the count of 7s alone and always find their reserved square, and the host is deterministic for the same seed and lineup;
  - the preview shown in the lineup step is the host placed at the lock;
  - a fielded 7 always faces an assassin, and three or more 7s face two (Floor VI's copies aside, which mirror your own);
  - a third and fourth 7 are allowed; a third ability on a 6 or 7 is refused; Ironclad never rolls on a 7;
  - a track-raised piece weighs as its rank before the track; a Levy weighs 0; a tier-3 ability adds 1;
  - no lineup is moved after the lock, and `AI.chooseSetup` at the lock gives the same placement whatever the player's pieces are;
  - The Regulars’ Manual’s mod is set at 10 pieces or fewer and never at 11.
- **Rewards:**
  - lane structure;
  - pity fires at 8, and only on reward screens;
  - no rare re-offered before every rare has been;
  - no screen deals two legendaries; the Floor VI master deals none;
  - Standing Orders replace each other, and a find or event never replaces one;
  - finds draw no legendary;
  - The Hobnailed Boots and the False-Bottomed Valise only to their parties;
  - Dismiss pays 5 or nothing.

### Trivialised encounters to watch
| Combination | Worry | Check |
|---|---|---|
| The Thimblerigger’s Cups | Vigil, Watchman, Follower, Moth-Mother | each master's win rate, held against not |
| Case files with the Signaller’s Flags or the Quarrymen’s Dynamite | the Asylum's late fights decided by targets known at turn 1 | the Asylum's win rate by files held; fights won in under 15 turns |
| Salt Circle with St. Wren’s Candle Stubs | Volume unassailable early | fights won by capture for the horrors |
| The Gull Row Wards, the Coal-Hole Cover | a passive AI | horrors' attacks per turn; timeouts |
| The Signaller’s Flags, the Hobnailed Boots | one-turn wins; the one-ply AI's blind spot | fights decided in a single chained turn; the Climber's and the Restorer's win rates |
| The Lowell Mill Bell, Engineer's Kit | stalling to the limit | timeouts per style |
| The Regulars’ Manual | risk-free probing | Volume candidates at the first attack; walled masters' win rates |
| Stacked 7s (no limit on 7s) | three or four 7s overrun the host (since the no-caps decision the host may answer with any number of 7s of its own) | win rate and fight length of lineups with three or more 7s; the host's assassins |
| Levies | a lineup of known runners meets only the floor's minimum host | fights won by lineups holding three or more Levies |
| The Masonry Lens, the Missing Courier’s Dispatch with grief masters | feeding the Mourner and the Mare | their win rates, held against not |
| The Gatling Crank | zugzwang endgames | passes per fight; fights won right after a pass |

## 9. Order of passes

Each pass ends with `npm test` green, the build working, a browser check of anything visible, a commit pushed to the session branch and fast-forwarded to `main`, and the numbers recorded in `HANDOFF.md`.

| Pass | Work | Check |
|---|---|---|
| 1 | **Groundwork, no new content.** Hygiene: shuffled ids, whitelist `viewFor` (no `killedBy` leak, `seen: 'start'` for every start face, public `steps` for every piece, copies of `mods` and `lakeGrid`), `sleight` through `Engine.trade` (facts rewritten, not kept), no Volume face for disguises, `fightOpts` replacing all four builders (fixes Rallying in the AI and the bot's odds), dead mods and `senseAround` removed, the **time limit scored by the share of strength standing** (`Engine.STRENGTH`), `sampleWorld` from the view, and the sounds' leftovers brought in line with their removal if that work has not done it: README's "Finding out" line (32) and Asylum row (63), HANDOFF's lines 16, 26, 29, 36, 47 and 48, `js/ui.js`'s dead sound text and its How to play bullet (section 1), and the dead gaze path (`p.gazes`, its `movesFor` branch at engine.js:355-360 and ui.js:399's "A seer listens" line), which nothing turns on since `extraGaze` and `sapperGaze` are deleted. Machinery: `js/rules.js` with `defineRule` and `fire` (depth check); `s.uses` set in `startBattle` (replacing three lazy counters) with Sights; `s.extra` (Forward! moved onto it) with the arm guard and end checks after every move; `reveal(s, p, cause)` with a complete `ev.reveals`; zones in `s.zones` and Deduce; the relaxation order; `explain()` and `ev.attack.by`; `ev.fired`, `Content.FIRED`, the `handleEvent` loop into the one-line report ("+n more" and the move's list in the details-card slot), named tie rules in the report; Shade, withdrawals, exposeOne, Marked and Case files (spending Sights, on `s.ruleRng`) ported to the registry as proof; one button per action; save version 4 with `sanitize` and the saved report (`run.fight.report`). Telemetry: `ev.fired` tally, offers logged, party, reveals by cause, identities by cause, timeouts. | The new leak, view-agreement, odds and save tests; bot win rates within noise of today's (ids reshuffle seeds, so compare at 40 descents); timeouts recorded. |
| 2 | **First batch of nine modifiers:** The Last Telegram, the Gamekeeper’s Tripwire, Prodding Rod, Soft Shoes, the Hobnailed Boots, the Netmender’s Pincers, the Draft Wheel, the Fallen Officer’s Sword, Captured Orders. Retire the Revolver and Salt Line. Each with an `r_*` icon, a `FIRED` sentence, a coach tip, a How to play line, a test, and the bot (action candidates for Prodding Rod and the Hobnailed Boots, worth by tags). The "Rules in force" card, fact badges and fact reasons on the details cards. **Texts:** propose to the owner the new CLAUDE.md wording for "Learn by attacking" (section 10) and ship it only with his approval, updating `README.md` ("Finding out...") and `HANDOFF.md` ("All reveal tools were removed", which Case files already contradict) in the same commit. | Forced-hold runs (`playFloorFight` with `cfg.relics`): each fires in at least 1 fight in 3; identities by attack at 65% or more; candidates at turn 15; no illegal move; the never-misleading tests with these rules. |
| 3 | **The cap and fielding:** `C.CAP` (13) and `C.ROSTER_CAP` (20), Dismiss, `defaultFielded` from `run.lineup` with a kept trap, new pieces to the bench, `benchAdd`/`benchRemove`/`benchSwap` in the lineup step only, `run.lineup` and `run.fight.host` saved, strength (`Engine.STRENGTH`, `C.TRAP_STRENGTH`, `C.STRENGTH_RARE`, `u.trackSteps`; the Levy's 0 comes with the Levy in pass 8), `hostList` and `shrinkSteps` (the build list and its prefix), `C.SCALE_S` and `C.OVER_S` (both with the depth's `d`) replacing `C.SCALE` and `C.OVER`, the kept assassins outside `H` in reserved squares, `C.EMPTY_S` only if the elite check calls for it, the masters on the same build (Floor VI copying the locked lineup), the two-step deploy (horrors placed at lineup lock, no player pieces on the board), the lineup bar and the horrors' live army column, the coach tip and How to play line, the ability limits; Commission and the 7s cap are not built. The bot learns fielding. | Descents at 40-55%; ordinary fights at 96-98%; pieces fielded, places left empty, strength fielded and met per floor; no zero-trap default; **timeouts at 10% or less for every style**; the style targets in 4.6 (fixed-lineup fights first, then the elite and the deep swarm checked). |
| 4 | **Reward choices:** the three lanes, Teach (tiers 1-2, also in the elite's and the stair's old Commission places), Take silver by floor, the elite and master screens (none on Floor VI), the stair choice, camp Study, Retrain (VARIETY 13) and Dismiss, rarity tables, pity at 8 on reward screens, rare rotation, legendary cadence, `relicDraw` for every caller (finds, events), capped affinity with doctrine tags left out, Works-with and Works-against lines, the Provisions shelf (two a visit, the Witch Bottle from Floor III), the trader's specialist slot. The bot's tag scorer and rollouts. | Pick rates 10-70%; relics taken 6-8 per descent; distinct rares 4-5; first legendary by Floor III; Train no longer taken at over 80% of camps; provisions at 60% or less; build spread per expedition. |
| 5 | **Deception:** The Wreckers’ False Light (with `shownMay`), the Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise (Burglars), the Thimblerigger’s Cups (legendary). Trades with zones, the partner rules, the one Volume relocation, the Trade action (I). | Never-misleading tests with trades; reveal-twist masters' win rates with the Thimblerigger’s Cups; legendary pick rate. |
| 6 | **Fortification, engineering and the reveal power-ups** (after VARIETY's Nerve pass is built and tuned): The Pilot’s Sounding Lead (Survey, key Y, row zones, `spreadTraps`), the Runner’s Field Notes (deploy actions, key U), Engineer's Kit (Fortify, key J, connectivity test, barricade art), Salt Circle, the Gull Row Wards (deduce `staticSteps`, which also fixes the Pedlar’s Barrow’s marks), the Missing Courier’s Dispatch, the Masonry Lens (the switch, closing Eyes, `avoid` in `chooseSetup`). | Deduce time per move on a phone under 50 ms; fights won by Volume capture; Volume candidates at first attack; horrors' attack rate with the Gull Row Wards; reveals per fight within the targets; the grief masters with and without the two power-ups. |
| 7 | **Mobility and composition:** The Gatling Crank (with pass), the Storming Ladder (Stay, key Z), the Signaller’s Flags (`reachOf` budget test first, then the rule; three-link and three-move tests), the Lowell Mill Bell (`fieldCap`: two extra places for 1s and 2s, at most two 6s and 7s), the Regulars’ Manual (`armyWithdraw` at 10 pieces or fewer). | Standing Orders within ±8 points; fights decided in one chained turn; median turns 26-36; **timeouts at 10% or less for every style**; the Climber's and the Restorer's win rates. |
| 8 | **Specialists:** the seven new abilities, an ability badge for every ability (replacing the generic star), the named specialists at recruit rooms and the trader (the Levy weighing 0 in the scaling, 4.5), abilities public once revealed by a fight (if the owner agrees). | Specialist pick rates; build spread (3 of 6 styles at 10% or more of wins, per expedition). |
| 9 | **Checkpoint:** all seven expeditions, 14 descents each, at depth 0 and 2. Run `relicLift`, the DOMINANT, DEAD, OBVIOUS, IGNORED and STALL flags. Retune rarities, uses and odds. Record everything in `HANDOFF.md`. | The targets table in section 8. |
| 10 | **Second wave**, only after the checkpoint: one or two of Field Headquarters, The Mole, Powder Train, Interior Lines, Swift Victory, Garrison Drill. Then give masters rules from the pool as doctrines (for example the Moth-Mother with the Missing Courier’s Dispatch, a master with the Gatling Crank), never Shade, the Asylum's unreadable or Case files. | As pass 9, per addition. |

**Order with `docs/VARIETY.md`:** VARIETY's pass 1 telemetry overlaps this plan's pass 1, so do them together. VARIETY's Nerve (its pass 3) must be built before this plan's pass 6, which holds both sanity-charged power-ups. VARIETY's room work (items 4-7) can run between passes 3 and 5.

## 10. Open questions for the owner

### The owner's decisions (1 December 2026), which override the sections above where they differ
- **No caps** (later on 1 December 2026): "I don't like caps on things, we shouldn't have any caps. If players want to break the game, they should be allowed." Asked which limits go: "Relics as long as it's balanced, horror limit, ability limit. Keep once a fight and the 13 piece cap for now." So: **nothing limits how many pieces you own, how many abilities a piece holds, or what the horrors may field; a relic's use is limited only where it would break a fight, and then by a price per use rather than a count. The 13-piece field cap and once-a-fight actions stay for now.** Gone: the roster cap of 20 (`C.ROSTER_CAP`, the full-roster refusals, the stair's "only what fits", events closing when full, the bot's dismissals); "a 6 or a 7 carries at most two abilities" and every count of abilities (Teach, rolls, refits, the Order Book, gifts, kills); the horrors' "at most two 7s" (in the build and in `C.enemyArmy`), "never raise an assassin" and "no 6 raised beside two 7s". Kept: Dismiss, a free choice at a rest site, the trader and every screen that offers pieces; the host's strength scaling (`SCALE_S`, `OVER_S`, the build and its prefix, the kept assassins), which is the answer to what you field and not a cap; an ability's fit, which still decides what is offered (Ironclad to 3s to 6s, trap abilities to traps). **A promotion is never refused for an ability**: the piece keeps every ability the engine can run on its new role (`C.abilityRuns`; every mover ability runs on every mover, so an Ironclad 6 becomes an Ironclad 7, a Fleet 5 a Fleet 6), and one it cannot run is turned into another of the same tier, told on screen (`Run.keepAbilities`); Retrain and the Order Book's jump keep them the same way. **The relics' counts** (the relics stage, measured with the forced-hold bot, HANDOFF.md): gone where the count never bound a fight (the Last Telegram, the Gamekeeper’s Tripwire, Captured Orders, Prodding Rod, the Planchette, the Annotated Catalogue, the Pedlar’s Barrow); replaced by a price per use where no count broke a fight (the Bull's-eye Lantern: every losing attack draws back, the first each fight free, each after it costing a turn (the other side's next turn has two moves); the Plaster Mask: any number of disguises, each past the free ones showing one of the holder's other pieces as the fight starts; the Draft Wheel: a rising at every third fall). Kept: Forward! (the Hobnailed Boots adds a second), Sleight and Raise, as once-a-fight actions; the masters' doctrines (the Watchman's two shared draw-backs, the Lodger's, the Follower's); the Asylum's Case files (up to three, a track); the Witch Bottle (once a descent, a provision).
- **Exceptions are welcome** (1 December 2026, asked whether the Lowell Mill Bell may field past the 13-piece cap): "That's fine I like exceptions." The Lowell Mill Bell keeps its two extra places for 1s and 2s beyond the cap; its "at most two 6s and 7s" is a limit and goes under the no-caps rule unless it breaks a fight, when it becomes a price.
- **No cap on reveals.** There is no "Sights" budget: each reveal power-up works on its own printed limits (uses a fight, price), and stacking reveal relics may light up much of the board. Drop `s.uses` Sights, the three-a-fight cap and every "spends a Sight" clause; keep each power-up's own uses and price.
- **The Asylum's Case files stand on their own** (no budget to count against).
- **The turn limit scores the share of strength still standing** (question 3: yes; the weights are `Engine.STRENGTH`, now that Command is gone). A draw is still a loss.
- **Abilities become public once a fight reveals the piece** (question 2: yes).
- Questions 5 to 10 take this plan's recommendation unless the owner says otherwise.
- **No Command (1 December 2026, after an audit).** The army limit is a **flat cap: up to 13 pieces of any kind, plus the Volume, on every floor**, picked and swapped from a roster that keeps growing. The horrors **scale on the strength you field** (a hidden weight per piece; the horrors' resulting army is shown live while you choose your lineup), so swarms and traps stay worth fielding. **No limit on 7s.** The turn limit is scored by the **share of strength still standing**, on the same weights. Section 4 is rewritten for this, and every other section now speaks of the cap or strength (the third revision, below).
- **Masters bring ordeals (2 December 2026):** "bosses should have modifiers like balatro"; the design is `docs/ORDEALS.md` (26 ordeals, one dealt from each master's deck), approved with both its defaults, and built: it replaces the masters' asleep twists, keeps their doctrines and wakes, and gives the Terrors a hook (sealed and second ordeals) that their pass switches on.
- **Relics and abilities stack (2 December 2026):** "let relics and abilities be taken an unlimited number of times". A relic may be held any number of times and an ability any number of times by one piece, each copy adding to the first by the rule its record declares (`stack`), a held copy offered a fifth less often; two rare relics double, the Twin Glass every other relic and the Copying Press every ability (never a curse); the Witch Bottle becomes charges (110, 165, 250 silver). The design, every item's n-copy rule and the owner's answers are `docs/STACKING.md`; where it differs from section 5's entries, it overrides them.


1. **The standing rule's wording.** CLAUDE.md says "Learn by attacking. No tool reveals a hidden piece outright." Proposed: "**Learn by attacking.** Attacking is the main and surest way to learn a hidden piece. A few earned, limited power-ups may reveal one outright (at most three a fight, the Asylum's Case files included); movement and other partial hints never name a piece on their own." Approve, or reword? Pass 2 ships it only with approval. The current text ("movement and sounds are hints") is already stale: sounds are gone, and Case files already reveal outright.
2. **Abilities public once a fight reveals the piece** (7, item 6). Today they stay hidden even after a reveal. Make them public?
3. **The time limit.** Today the side with more movers wins at turn 60. This plan scores the share of strength each side still has on the board, so a swarm cannot win by hiding. Agree? (A draw is still a loss.) *Answered: yes.*
4. **Case files and the Sights.** This plan counts Case files as outright reveals: each spends one of the fight's three Sights when the fight starts, so an Asylum with three files cannot use the Missing Courier’s Dispatch, the Masonry Lens or Prodding Rod's trap reveal that fight. The alternative is to leave the track outside the Sights (up to six outright reveals a fight for an Asylum holding the power-ups). Count them, or exempt the track?
5. **The Asylum's doctrine.** "The horrors see none of your movement" hides a move both sides watched, so the AI is blinder than a human against the Asylum. Keep it as is (player-only, never given to a master), or narrow it to "a run never marks a runner"?
6. **Sanity as the price of a reveal.** The Missing Courier’s Dispatch and the Masonry Lens cost 2 sanity a sight, which feeds the Mourner and the Mare. Keep sanity as the currency once Nerve lands, or use a separate per-descent stock?
7. **Party-only relics.** The Hobnailed Boots (the Grand Army) and the False-Bottomed Valise (the Burglars) are offered to one party each. Is a relic that only one expedition can see acceptable, or should they be legendaries open to all, one per descent?
8. **Bodyguard swaps squares** with the piece it guards. That is the only rule in the plan that moves a piece in the other side's turn. Keep it, or cut it?
9. **The one-line report.** With the Field notes gone, a move that fires several rules shows its first sentence and "+n more"; the full list, for that move only, opens beside the board. Is one move enough, or should that list keep the last few turns?
10. **The Gamekeeper’s Tripwire’s threshold.** It tells "rank 4 or higher", as the Runner’s Field Notes does. "Is it a 3" would be the sharper answer for a fortress, but a yes names a piece, so it would be an outright reveal and spend a Sight. Keep the rank-4 comparison?
11. **Track promotions keep their old weight** (4.1): a piece the Grand Army or the Works raised is weighed by the horrors at its rank before the track, so a track is never answered. The alternative is to weigh every piece at its rank and let the track pay for itself in fights. Keep the old weight?
12. **Commission dropped, Levy weighing nothing** (4.1, 4.5). Commission has no limit to act on and its places go to Teach; the Levy is a Marked runner the horrors do not answer. Agree, or cut the Levy too?
13. **The Lowell Mill Bell and the Regulars’ Manual under the cap** (section 5): The Lowell Mill Bell lets the 14th and 15th places hold 1s and 2s and limits 6s and 7s to two; the Regulars’ Manual gives its three draw-backs when you field 10 or fewer, instead of capping you at 10. Agree?

### What changed in the third revision (1 December 2026)
- **Command removed** by the owner's decision after the audit (`docs/AUDIT-ARMY-LIMIT.md`). Section 4 is rewritten: a flat cap of 13 pieces plus the Volume on every floor (`C.CAP`), the roster cap of 20 and Dismiss kept, no prices on any piece or card, no limit on 7s.
- **The horrors scale on strength** (4.2): hidden weights (`Engine.STRENGTH`, a trap 1, the Volume 0, a tier-3 ability +1); `H = round(S_f × C.SCALE_S) + 2 at depth 1+`, capped by `C.OVER_S` and floored at the floor's minimum host; `hostList` records a seeded build list up to the strongest lineup the roster can field, and `shrinkSteps` reads it backwards, so the host for a lineup is a prefix and a stronger lineup only adds or raises a horror; one kept assassin for a fielded 7, two for three or more, outside `H` in squares the build leaves free; the masters of Floors I-V grow on the same build, and Floor VI's copy the locked lineup; the horrors' army is shown live at lineup ("Pieces 13/13 · Horrors: one 7, three officers, seven others") and every number stays hidden; the two-step deploy kept.
- **Fielding** (4.3): `defaultFielded` keeps the last locked lineup and its size, fills only places that fell free, keeps a trap; new pieces go to the bench; bench moves only before the lock.
- **Dropped:** the Command table and limits, `commandCost`, `run.command`, `run.commandBonus`, `run.commission`, Commission (its elite and stair places go to Teach), the two-7 cap, track promotions raising the limit, the price on every chip and card. **Adapted:** track promotions keep their pre-track weight (`u.trackSteps`); the Levy weighs 0; the Lowell Mill Bell’s two extra places for 1s and 2s with at most two 6s and 7s; the Regulars’ Manual’s draw-backs at 10 pieces or fewer.
- **Compositions** (4.6) restated for 13 places: the swarm outnumbers a smaller host, the elite meets more and stronger horrors; a strength and a host per style; targets for fixed-lineup fights (every style within 15 points of the starting party, best-to-worst at most 25), a trap-fielding target, and shapes to watch (the elite, with an empty-place allowance as the first lever; the swarm against the floor minimum from Floor IV; the officer wall; stacked 7s).
- **Elsewhere:** the turn limit is scored by the share of strength standing (3.1, pass 1, tests, section 10); `Run.TRIGGERS.fieldCap` replaces `fieldCost` (3.8); saves drop the Command fields and add `u.trackSteps` (3.10); reward cards print no price (section 6); the bot fields by pricing each lineup's host, telemetry records strength fielded and met (section 8); tests for the cap and strength replace the Command tests; trivialised-encounter rows for stacked 7s and Levies; pass 3 rewritten; open questions 11 to 13.

### What changed in the second revision (1 December 2026)
- **Sounds removed** with the listening mechanic. Gone: every sound in the hints (1, 2), the `learnSounds` drift item and its group inference, the `hear` change in 3.3 (replaced by "an extra move is an ordinary move to an observer"), the `run.fight.sounds` hook in `forget`, `learnSound` in `Run.TRIGGERS`, `SOUND_KINDS` in 4.5, sounds in Deduce's relaxation order, the identification cause "a sound", the Cipher Book exclusions and tests, and the old open question 4 (sounds per floor).
- **Listening Post** (common) is replaced by **The Gamekeeper’s Tripwire** (common; intel, fort, trap): a trap's kill tells, for each hidden horror beside the attacker's square, whether it is rank 4 or higher. **Warden** now fires the Gamekeeper’s Tripwire for its trap.
- **Cipher Book** (uncommon) is replaced by **Captured Orders** (uncommon; intel, elite): a winning attack tells, for each hidden horror beside the fallen one, whether it outranks it. No party or floor limit.
- **Sounding Rod** is renamed **Prodding Rod** (action Prod, `Engine.prodOne`); its rule is unchanged.
- The **Listeners** style is renamed **Scouts**. Rarity spread (15 / 11 / 7 / 3) and the synergy map keep their shape, with the new cards in the old cards' rows; every synergy line that named a removed card now names a replacement or drops it.
- **Case files** written into the plan: an outright reveal that spends a Sight each (rules 1, 3, 5 and 7 in section 2), ported to the registry in pass 1 on `s.ruleRng`, marked `seen: 'rule'`, player-only, never a master's doctrine; a drift item in section 1; *Against* lines on the Missing Courier’s Dispatch, the Masonry Lens and Prodding Rod; a reveals target, a caps test, a trivialised-encounter row; open question 4.
- **Fight screen.** No Ranks box, Inspect panel or Field notes: firings go to the one-line report ("+n more" opens the move's list beside the board), facts and zones live on the details cards with their reasons and on board badges, "Rules in force" is a card in the details slot at deployment and behind a chip in the fight, the Sights counter sits under the army columns, and a save keeps `run.fight.report` instead of the log. 3.9 now says where each interaction is explained. New test: every `FIRED` sentence fits the report (100 characters). New open question 9.
- Line anchors in `run.js` moved to commit c19e5c2.
- **Checked against the code at c19e5c2** (same day): Case files' flag is `STARTS.asylum.run.caseFiles` through `effects(run).run`, not a field on `run`; the Quarrymen’s Dynamite makes a 1 win against a 6, it is not a double kill, so Captured Orders' Quarrymen’s Dynamite clause was rewritten; the pool is 10 kept relics and 26 new, not 11 and 25 (the pass list confirms 26); `Content.RELICS` holds 18, not 19; eight modifiers missing from the synergy map's rows added to its "Grows with" column (Planchette, Bull's-eye Lantern, the False-Bottomed Valise, the Leaf, the Pedlar’s Barrow, the Cannon-Bronze Star, the Quarrymen’s Dynamite, Hand Mirror), so every non-legendary modifier sits in a row (the claim that most sit in two was false); Case files' ordinary sighting sanity still follows the Leaf and Salts; `AI.out` named the `out` helper in `scoreMoves`; anchors fixed (`sampleWorld` players.js:69, save gate ui.js:1425); "log" wording moved to the report; leftover sounds noted in `ui.js`, HANDOFF, README and VARIETY; and the fight screen's three removed boxes noted as still drawn at c19e5c2 (`ui.js:690-692`). `STARTS.library` is an alias of the Grand Army for old saves, so seven parties is right.

### What changed in the first revision (30 November 2026)
Where these entries speak of Command, prices or limits, the third revision has replaced them with the cap and strength.
- **Time limit** scores Command share, not heads; free pieces count at base price for scaling; a per-style timeout gate at passes 3 and 7.
- **Scaling:** `C.OVER_C` in Command; the host built once, shrunk by a fixed monotonic sequence (no bench scumming); a kept assassin against a 7; the horrors placed at lineup lock on a board with no player pieces; a two-step deploy so the Runner’s Field Notes targets are stable. The "elite faces cheaper horrors" claim is restated on Command alone.
- **Prices:** martyr, assassin and trap 2; runner and seer 1; limits raised to `[28, 30, 33, 35, 38, 40]`; Levies are runners only; track promotions are free of Command; Commission is Command the horrors do not scale on, at most 4.
- **Reveals:** a shared Sights counter (3 a fight, public), fixed printed prices that the Leaf and Salts do not waive, the Missing Courier’s Dispatch and the Masonry Lens moved after Nerve (pass 6); the Masonry Lens: one sight an Eye, nothing before the first move, two a fight, a per-fight switch; the Missing Courier’s Dispatch: holder's choice within two squares, never the back row, no kill-value penalty; Sounding Rod (now Prodding Rod): one target, at most two traps, the prodder revealed; acting pieces (Prod, Survey, Fortify, Mason) are revealed.
- **Re-hides:** `trade` rewrites facts as an intersection plus zones (exact for human and AI); traps and the Volume are never partners; one Volume relocation a fight (the False-Bottomed Valise, Burglars only, hidden Volume only, eligible set independent of the Volume's square); the Thimblerigger’s Cups limited to two squares; the Coal-Hole Cover is now an honest trade with a neighbour; Shade stays the one player-only forgetting rule.
- **Views:** no `'shown'` tag; every start face is `'start'`; `steps` public for every piece; `tags` replaced by `pinned`; `fightOpts` for every odds caller; zones defined with reduction and whole-zone forgetting; relaxation reordered; never-misleading restated as two properties.
- **Extra moves:** armed only if a legal move exists; end checks after every move; the stuck check ignores locks; `reachOf` counts the full budget; the Signaller’s Flags capped at three links, no hidden or Volume targets; the Storming Ladder steps stay face up; the Fallen Officer’s Sword is one avenger moving twice, not Forward!.
- **The Last Telegram** fires only on a death, twice a fight, never for a trap kill; FIRED and synergy lines corrected.
- **Cipher Book** was limited to one fight, Floors I-IV, never the Asylum, with group inference for everyone (both since removed with the sounds).
- **The Pilot’s Sounding Lead** is a turn-using survey by rows, with trap spreading in `chooseSetup`.
- **The Gatling Crank** allows a pass and spares a side's last two movers.
- **The Gull Row Wards** three steps a trap; the Regulars’ Manual three shared draw-backs as a public engine mod, never against a trap.
- **Soft Shoes** redesigned as an honest two-square move for 1s; Ghost cut; the Hobnailed Boots and the False-Bottomed Valise limited to their doctrine's party.
- **Rewards:** pity at 8 on reward screens only; master card 1 uncommon or rare; rare rotation; legendary chances earlier, pity at the Floor III master, no Floor VI master reward; affinity capped at ×2 without doctrine tags; `relicDraw` names every caller's pool (finds are a pick of two, no legendaries or Standing Orders); the Provisions shelf shows two a visit with the Witch Bottle from Floor III; Dismiss pays 5 or nothing; Take silver scales by floor; Teach offers tiers 1-2; Ironclad ranks 3-6; at most two abilities on a 6 or 7.
- **Metrics:** "identified" by Deduce with the cause of the last narrowing; candidates at turn 15; Volume candidates at first attack; distinct rares; provisions; the horrors' attack rate; legendary lift per fight held; build spread per expedition; Warden once per horror and Listening Post's counter shown to its holder (both since replaced by the Gamekeeper’s Tripwire).
- **Bot:** `sampleWorld` built from the view, with reseeded streams and maxed hidden counters.
