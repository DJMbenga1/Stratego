# Stacking: relics and abilities taken without limit, and the two doublers

The architecture for the owner's decision of 2 December 2026:

> "I think we should let relics and abilities be taken an unlimited number of times with additive/multiplicative effects. The same relic or the same ability on the same unit should decrease their chance of showing up but not by a lot. Then we should add two rare relics: one that double all your relics and one that doubles all your pieces abilities"

Read against the frozen copy at commit 1e211bd (mid pass 6). Line numbers are that copy's. Each item's own n-copy rule (what Lantern x3 does) is the item team's specification: section 10 lists it in one line per item and records where this document changes it. This document covers what every item shares: the data, the plumbing, the offers, the doublers, the screen, the bot, the tests, the declaration rule and the order of work.

Invariant for every stage: **with one copy of everything and no doubler, every fight, draw and screen is exactly what it is today.** The existing 390 tests are the check (only the draw tests' fixed-seed expectations move, because the draw consumes the dice differently: section 3.6).

---

## 1. Data model

### 1.1 Relics: `run.relics` stays a list, repeats allowed
`run.relics = ['pallid_mask', 'lantern', 'lantern', 'twin_glass']`. Not a count map, for these reasons:
- `C.relicEffects(ids, party)` (content.js:400-410) already walks the list, and already sums numeric values. With repeats it counts copies for free. Verified in Node: `['funds','funds']` gives `silverPerWin: 24`.
- About 30 call sites read `run.relics.indexOf(id) >= 0` or `.some(...)` to mean "held". Those reads stay correct with repeats. A count map would mean rewriting every one of them, plus the save shape.
- The save does not change shape: `sanitize` (run.js:56-60) filters unknown ids element by element and keeps repeats.
- Order is kept, so the relic bar shows relics in the order they were taken.

New helpers in content.js, exported, used everywhere a number is wanted:
```js
relicCounts(ids)        // { id: n } in first-taken order (Object insertion order)
relicCount(ids, id)     // n held
relicMult(ids)          // F = 2^(copies of the Twin Glass), saturated (1.4)
effCount(ids, id)       // what the rules read: n, times F unless id is the Twin Glass itself
```
`Run.relicCount(run, id)` and `Run.effCount(run, id)` wrap them.

**`giveRelic` (run.js:203-207)** always pushes. It drops the `indexOf < 0` guard. Standing Orders: taking a copy of the order you hold adds a copy; taking a *different* order removes every copy of the old one (the filter at run.js:205 already does this: keep `h === id`, drop other orders).

**Removal** always removes one copy (`run.relics.splice(run.relics.indexOf(id), 1)`), never a filter. There is one removal site today: the Witch Bottle, run.js:1171, which filters **every** copy. That is the bug the item team flagged (section 10, witch_bottle).

### 1.2 Abilities: `u.quirks` stays a list, repeats allowed
`u.quirks = ['steady', 'steady', 'wary']`. Same reasons. `hasQuirk` (engine.js:226) stays true for "holds at least one". `Engine.trade` already swaps the `quirks` array whole (engine.js:509), and `viewFor` already copies it (engine.js:1546, 1559). Repeats cost nothing in the save.

New engine helpers (engine.js beside `hasQuirk`):
```js
quirkCount(p, q)      // copies in p.quirks
quirkN(s, p, q)       // what the rules read: quirkCount x abilityMult(s.mods[p.owner]), except a curse (1.3), saturated
```
`abilityMult(m) = m.abilityMult || 1`. It is set by `relicEffects` from the Copying Press (section 4) and is public, as every mod is.

### 1.3 The engine learns which abilities are curses
Engine has no copy of `QUIRKS`. content.js calls `Engine.setUndoubled(['marked'])` at load, built from `QUIRKS[q].curse`. `quirkN` skips the multiplier for those. That is the recommendation that a doubler never doubles a curse; section 12 asks the owner to confirm it.

### 1.4 Saturation: a representation bound, not a cap
Doublers compound (2^n), and a count can reach a loop bound. Two hazards:
- `withdrawSources` (engine.js:826-835) pushes one array entry per draw-back. Wary x2^20 would build a million-entry array per piece, and `Engine.trade` swaps it.
- `JSON.stringify(Infinity)` is `null`, so a save holding Infinity reloads as 0. engine.js already says "Infinity is never stored".

The rule: **a count is stored as `Math.min(n, bound)`, where `bound` is a number past which the fight or the run cannot tell the difference.** Three bounds:
- `Engine.MANY = 2 ** 20` for every multiplier and every effective count (relicEffects, `abilityMult`, `quirkN`). Powers of two below it stay exact.
- `Engine.fightBound(s, side) = s.maxTurns x maxMoves(s, side)` for anything spent within one fight: `fillUses` (engine.js:807-818), the per-source count in `withdrawSources`, `moveOnce`, barbs and `memo` charges. A side cannot spend more uses than it has moves. Pass 7's Signaller’s Flags makes `maxMoves` a function (section 2.6).
- Board geometry for reach. Every reach loop already stops at the edge (`movesFor`, and the walks in section 10). A radius is clamped to `rows + cols - 2` before it is written into event data, so `compareText` prints "within 14 squares" and not "within 1048576".

None of these limits what a player can do. Each limits only what is stored. It goes in CLAUDE.md's no-caps paragraph as one sentence: "counts saturate where nothing more could happen."

### 1.5 Saves: version 6
`run.js:40`: `VERSION = 6`, `MIN_VERSION = 4` (unchanged). `migrate(run)` (run.js:116-124) becomes a chain, `if (v < 5) migrate5(run); if (v < 6) migrate6(run);`. `migrate6`:
- `run.bottleBroken === true` becomes `run.bottlesBought = Math.max(1, run.bottlesBought|0)`, and `run.bottleWear = 0`. Both are optional fields, made on first use.
- A fight saved mid-battle (`run.fight.game`) keeps its `g.mods` as saved. Old boolean `true` values are read by `Engine.copies` as 1 (2.1), so nothing in `g.mods` needs rewriting.
- The `s.memo` shapes that change (section 2.5) are converted in place: `turnedEye.closed: ['r,c']` becomes `seen: { 'r,c': 1 }`; `coveredPit: { id, on }` becomes `{ ids: [id], on }`; `lastDispatch.list[i]` gains `left: 1`; `conscription.owed` stays a number (already counted in pieces at n=1). Each reader also accepts the old shape (`m.ids || [m.id]`), so a half-migrated object in a bot's sampled world cannot throw.
- `run.legendsOffered` keeps its meaning (offered this rotation, 3.4), so it needs no change.

`sanitize` needs no change for repeats. It must keep running `drawState` (run.js:84-88).

---

## 2. How counts reach the engine

### 2.1 One reader: `Engine.copies(m, k)`
```js
const copies = (m, k) => { const v = m && m[k]; return v === true ? 1 : v > 0 ? Math.min(MANY, +v) : 0; };
```
Every rule that wants a number reads `copies(s.mods[side], key)`, so three kinds of source read alike:
- relics: numbers from `relicEffects`;
- party doctrines: may be authored `true`, and come out of `relicEffects` as 1 (2.2);
- masters' doctrines (`C.bossDoctrine`, content.js:549): `true` as authored (the Mourner's `tiesWin`, the Vigil's `assassinKillsCaptain`, the Mare's two), read as 1.

Truthiness reads (`if (m.pincer)`, `held: m => !!m.prod`) stay correct for any count of 1 or more, and are left alone.

### 2.2 `relicEffects` counts and doubles (content.js:400-410)
```js
function relicEffects(ids, partyId) {
  const mods = {}, run = {}, P = partyId && STARTS[partyId];
  const counts = relicCounts(ids), F = relicMult(ids);              // F = min(MANY, 2^(Twin Glass held))
  const add = (into, k, v, n) => {
    if (typeof v === 'number') into[k] = num(into[k]) + v * n;
    else if (v === true) into[k] = num(into[k]) + n;                // a flag becomes a count
    else if (v != null && v !== false) into[k] = v;                 // an array or object (pack): set, as now
  };
  if (P) { for (const [k, v] of Object.entries(P.mods || {})) add(mods, k, v, 1); for (...P.run...) add(run, k, v, 1); }
  for (const [id, n] of Object.entries(counts)) {
    const R = RELICS[id]; if (!R) continue;
    const ne = id === 'twin_glass' ? n : Math.min(MANY, n * F);
    for (const [k, v] of Object.entries(R.mods || {})) add(mods, k, v, ne);
    for (const [k, v] of Object.entries(R.run || {})) add(run, k, v, ne);
  }
  mods.relicMult = F;                                                  // public: the screen and Rules in force read it
  mods.abilityMult = Math.min(MANY, 2 ** num(mods.copyingPress));      // section 4
  for (const k in mods) if (typeof mods[k] === 'number') mods[k] = Math.min(MANY, mods[k]);
  return { mods, run };
}
const num = v => (v === true ? 1 : +v || 0);
```
The party doctrine is never doubled (it is not a relic; section 12 asks the owner to confirm). Its `true` values come out as 1, which every truthiness read accepts.

**The relic records' mods become numbers** (`lanternBack: 1`, not `true`). The add rule above would turn `true` into a count anyway; the records are changed so that a record says what it means. The stack test (section 8) fails on a boolean `true` in a relic's `mods` unless that relic declares `kind: 'custom'` with a flag key listed in its declaration. Only `maskDebt` is listed: it stays one flag at any count (section 10).

### 2.3 `MOD_DEFAULTS` (engine.js:83-128)
Every relic key whose default is `false` becomes `0`: `tiesWin, mirror, assassinKillsCaptain, wardsMove, wardsHold, planchette, catalogue, lanternBack, exposeOne, falseColors, counterintel, coveredPit, elasticDefense, shellGame, survey, scoutReport, lastDispatch, turnedEye`, plus the keys pass 2 left out of the table (`transmission, tripwire, capturedOrders, prod, softShoes, pincer, forcedMarch, conscription, vengeance`), which are added at 0. New keys: `relicMult: 1, abilityMult: 1`, and pass 6/7/8's `fortify, saltCircle, walkingWards, pinningFire, breakthrough, chain, armyWithdraw: 0`.

These stay flags (doctrine or switch, never a relic count): `maskDebt, captainTies, warlordTies, tomeWarded, sapperWithdraw, formation, tunnel, masksHold, unreadable, engineFive, shaken, eyesTurned, pack`.

### 2.4 Every read of a relic mod, and what each needs
A grep over js/ and tools/playbot found 195 reads of the 29 relic mod keys. The full list is `modreads.txt` beside this file. The classes:

| Class | Example | Change |
|---|---|---|
| Truthy gate (`if (m.x)`, `!!m.x`, `held: m => !!m.x`, `canUse ... && !!view.mods[side].x`) | rules.js:407, 582, 639, 666, 702, 765-766, 827, 853-854; engine.js:999, 1001, 1412; ai.js:266, 506; deduce.js:184; run.js:791, 796, 821, 1017; ui.js (all); most of content.js; players.js (all) | none |
| Once a fight written as a flag: `uses: m => (m.x ? 1 : 0)` | rules.js:576 counterintel, 627 coveredPit, 664 elasticDefense, 739 survey, 1049 steel | `uses: m => Engine.copies(m, 'x')`. Steel keeps `m.steel ? 1 : 0`: Steel is Nerve's, not a relic |
| Numeric already | rules.js:99 anyWithdraw, 912 forward, 948 sleight, 1030 raise; engine.js:743, 757 masks | none |
| Reads a count that becomes n | rules.js:123-125 lantern `paid`; 917 forcedMarch `bonus`; engine.js:793, 1147 wardsMove/creeping `moveOnce`; 1401-1408 turnedEye `openEyes`; rules.js:761 scoutRoom; 815 lastDispatch; 455-480 conscription; 495-535 vengeance; 367 softShoes span; 373-399 pincer; 312-358 the three compare rules; 405-427 prod targets; 714/720 shell reach; engine.js:497 volumeMoves; 751/761/866 falseColors banner faces; 999-1000 wardsHold; 1001 the Quarrymen’s Dynamite; 1009-1015 tiesWin | each as its section 10 entry says |
| Compares a flag with `true` | run.js:216 `doctrineGives` (`JSON.stringify(P[k][key]) === JSON.stringify(v)`, numbers skipped) | becomes the doctrine counting as one held copy in the fade (3.2); the exclusion goes |
| Text | content.js 52-98 (`rules`), 559-618 (`doctrineLines`, `doctrineTypes`), 1059-1110 (`relicState`, `rulesInForce`), 1264-1412 (FIRED); ui.js:81, 1286, 1318, 1500-1504, 1525, 1565 | print the effective count through `stack.line(n)` (section 8), only where n > 1 |
| Strict `=== true` / `=== false` on a relic mod | none found (`grep -n "=== *true\|=== *false"` hits only opts and swaps) | none |

### 2.5 Uses, memo, extra moves
- **`s.uses` (n uses a fight).** `fillUses` (engine.js:807-818) stays. Each `uses(m)` returns `copies(m, key)` (or `k x copies`). `fillUses` stores `Math.min(n, fightBound)`. `usesLeft` (engine.js:269-276) is unchanged. `rulesInForce`'s "(k left)" already prints the count.
- **`s.memo` shape changes** (public, as now; each made on first use):
  - `lanternBack: { used }`, unchanged; `paid = used >= copies(m, 'lanternBack')`;
  - `turnedEye: { seen: { 'r,c': k } }`; an Eye is open while `k < S` (the Masonry Lens and the Hand Mirror's turned Eyes, section 10);
  - `coveredPit: { ids: [...], on }`;
  - `lastDispatch.list[i].left`;
  - `vengeance.chain: { id, left }`;
  - `fleet: { [pieceId]: used }`, written only when a run is taken (the leak guard in section 10, fleet).
- **Extra moves.** `MAX_MOVES_A_TURN = 3` (engine.js:587, 600) becomes `maxMoves(s, side) = 3 + max(0, copies(m, 'chain') - 1)`. `armRefusal` reads it. An extra that carries its own finite counter (`extra.counted`, the Fallen Officer’s Sword’s chain) skips the three-move test. That is an exception to a kept limit, and needs the owner's word (section 12). `doubleMovers` (rules.js:529-535) returns `times` so that the AI's `twoSteps`/`threatAt` (ai.js:222-229) can reach further.

### 2.6 Movement rules take a span function
`defineRule` (engine.js:252) accepts `moves.span` as a number of 2 or more, or as a function `m => n`. `stepReach` (engine.js:930-936) and `farTypes` (engine.js:941-945) evaluate it with the side's mods. Soft Shoes is the first user: `span: m => 1 + copies(m, 'softShoes')`. The Pedlar’s Barrow adds a trap case in `stepReach`. The Gull Row Wards adds `Engine.staticSteps(m)`.

### 2.7 Combat: precomputed counts in `fightOpts`
`decide` (engine.js:985-1025) runs millions of times in the AI's search. It must not count arrays. `fightOpts` (engine.js:1074-1085) adds:
```js
attN: { steady, sense, slayer, iron, grudge, barbed, ... },   // quirkN of the attacker for each ability decide reads
defN: { ... },
attTie, defTie,                                               // tie scores (2.8)
defBarbs,                                                     // barbs left on a defending trap
```
`steadyOf` already builds the positional quirks once per attack, and the tie sources are counted in the same pass. `outcome(att, def, o)`, when a test calls it with bare arrays and no `attN`, falls back to counting `o.attQuirks`, so the old tests run unchanged.

### 2.8 Ties: one score, the strongest single claim
The item team gave two formulas: the Star’s priority by its own count, and Steady's sum of every source. They do not agree when sources mix, and the sum changes today's results at n=1 (a Steady piece in the Grand Army's formation would beat the Mourner's `tiesWin`, where today they trade). The architecture takes **the strongest single claim**:
```
T(side, piece) = max( copies(m,'tiesWin'),
                      type==='captain' && copies(m,'captainTies'),  type==='warlord' && copies(m,'warlordTies'),
                      quirkN(piece,'steady'),
                      max over Rallying neighbours f of quirkN(f,'rally'),
                      formation ? copies(m,'formation') : 0,  pack-and-beside ? 1 : 0,  pincer anvil ? 1 : 0 )
higher T wins the tie; equal T trades; the winner is named by the source that gave the max (first in the order above)
```
At n=1 everything is 0 or 1, so the results are exactly today's. Medal x2 or Steady x2 beats any single source, as both item specs want. Two different single sources do not add. The sum is the alternative; section 12 asks the owner.

### 2.9 Deduce
- `ofView` (deduce.js:176-181) builds `farTypes` from `Engine.farTypes(view.mods[opp])`. That carries span functions, Light-footed reach (a per-piece fact: not public until a fight reveals it, as today), and Chalk's `mine` reach.
- A new `opts.moveMay: ['mine']` for a side whose public mods hold `wardsMove`, `walkingWards` (with `staticSteps`) or Creeping copies seen. A moved piece may then still be a trap. deduce.js:63 and 86-87 read it (the item team's Chalk entry; ROGUELIKE.md 5 entry 11's "Fix" is the same change).
- `shownMayOf` (deduce.js:184) is unchanged: The Wreckers’ False Light xn still reads "this face or a trap".
- Zones: The Pilot’s Sounding Lead replaces its own older zones for the same row (section 10, deep_recon), which keeps the zone list short at high n.

### 2.10 The horrors' AI reads the other side's public counts
Relics are public, so their counts are public, so the AI reads them from `view.mods`. Every AI read in ai.js goes through `Engine.*` helpers that take the mods: `stepReach` (ai.js:248-250, 479), `openEyes`/`eyeWatched` (500-507), `doubleMovers` (222-229), `ACTIONS.*.targets` (386, 427, 516). Each helper reads the counts, so the AI needs no new code, except:
- `dispatchRisk` (ai.js:266): weight `min(1, 0.25 x copies)`;
- `falseColors` value (ai.js:163): unchanged;
- `chooseSurvey` (ai.js:425): unchanged (its doubt threshold already stops repeats).

A piece's ability copies are on the other side's view only when a fight has revealed it (engine.js:1559). The AI's odds may therefore show a trade where the engine gives a win: the same honest blind spot as one hidden Steady today, never a leak.

### 2.11 Views
`viewFor` copies `mods` (engine.js:1522, `copyMods`), so counts, `relicMult` and `abilityMult` reach both views. Barbs left (`p.barbs`) join the opponent's view under the same condition as `quirks`. `VIEW_OWN` adds `barbs`.

---

## 3. Offers: "decrease their chance of showing up but not by a lot"

### 3.1 The number: `C.STACK_FADE = 0.8`
Each copy you hold multiplies an item's offer weight by 0.8. One copy: -20%. Two: -36%. Three: -49%. Five: -67%. The weight is never zero for a copy count. It is zero only when one more copy would change nothing (3.5).

0.8 over the owner's example of 0.75, because the pool already dilutes repeats. About 30 relics are in reward pools, about 13 of them commons. A held common is therefore already about 1 in 13 of the common cards. At 0.75, three copies would fall to 42% of base weight, which reads as "a lot". At 0.8 it is 51%. One constant serves relics, provisions and abilities. The fade counts **held** copies, never doubled ones: doubling is the doubler's effect, not something the player took again.

### 3.2 Relics: `relicPool` and `relicDraw` (run.js:220-223, 1284-1325)
- `relicPool` drops `run.relics.indexOf(id) < 0`. It keeps out the start rarity (The Plaster Mask; a second copy comes only from an event or the doubler) and provisions, and keeps `relicOpen` (floorMin, party, nerve).
- `doctrineGives` (run.js:212-217) no longer excludes. The doctrine counts as one held copy in the fade (`held(id) = relicCount + (doctrineGives ? 1 : 0)`). Today it excludes nothing but the Burglars' The Spare Plaster Mask, which they hold anyway.
- Inside the chosen rarity, every draw is weighted: `w(id) = (affinity ? affinity(run, id, held) : 1) x STACK_FADE ** relicCount(run, id) x (addsNothing ? 0 : 1)`, and `pickWeighted`. Today a draw without affinity is uniform (`pool[floor(rand x len)]`); weighting consumes the dice differently, so fixed-seed draw tests move (3.6).
- The rarity odds (`C.RELIC_ODDS`), rare pity (`PITY_RARE`), `LEGEND_TAKEN` and `LEGEND_PITY_FLOOR` are unchanged: holding copies changes which relic within a rarity, never the rarity.
- A rarity's pool now empties only when every relic in it adds nothing (3.5), so the fall-through and "the Relic lane offers a second piece" (run.js:1386) become very rare. Both stay.
- Affinity: `heldTags` (run.js:1261) stays a set. A second copy of a tag adds nothing (affinity is at most x2 anyway).

### 3.3 Rares rotate as before
`run.raresOffered` (run.js:1309-1313) is a cadence over offers, not a limit on holding. It stays: a rare offered is not offered again until every other open rare has been. A held rare re-enters the rotation like any other.

### 3.4 Legendaries rotate instead of "once a descent"
"Each legendary dealt once a descent" (run.js:1295, `legendsOffered`) would make a second Thimblerigger’s Cups impossible, against the decision. It becomes the same rotation as the rares: a legendary already offered is skipped until every open legendary has been offered, then `legendsOffered` empties. "At most one legendary on a screen" (`legOnScreen`) and the halving once one is held stay. The legendary pity (`!run.legendsOffered.length` at Floor III) still reads "none offered yet this descent". To keep that meaning, the reset clears a second list (`legendsRound`), not `legendsOffered`.

### 3.5 "Adds nothing": the one exclusion
Light-footed on a Fleet piece is already never offered (run.js:240), because the second adds nothing. Stacking generalises it. Each record's stack declaration has `max`: the effective count past which another copy changes nothing. An item at or past its `max` gets weight 0. That is the old principle, not a cap.
- From the item specs: The Quarrymen’s Dynamite 5; St. Wren’s Candle Stubs 3; Annotated Catalogue 3; Planchette 3; the Gatling Crank 4; the Lowell Mill Bell 6; Light-footed `1+n >= 7`; Giant-killer 7; Shade (none); Marked 3. A reach relic saturates at the board's diameter, 14.
- The check uses the **effective** count (`effCount`, after the Twin Glass), because that is what the rules read.
- A reward card for a saturated item is never dealt. A card already on screen is still taken: taking it is harmless.

### 3.6 Other relic sources
- **Trader** (`relicOffers`, run.js:1225-1232): the `not` list stays, so one relic never takes two cards on one screen. That is a display rule.
- **Finds** (`findDraw`): as relicDraw.
- **Events** drop their "not held" gates and give another copy: The Spare Plaster Mask (content.js:989), the Annotated Catalogue (996-999: the 3-into-6 branch becomes the event's second option, so the event is not lost), the Leaf (1033), the Hand Mirror (1046).
- **Provisions shelf** (`provisionPool`, run.js:1549-1551) drops the held filter and the `bottleBroken` exclusion. `openShop` (run.js:1544) draws `PROVISION_SHELF` provisions by `pickWeighted` without replacement, weight `STACK_FADE ** held`. Witch Bottle's price grows `x 1.5` per bottle bought this descent (`provisionPrice`, run.js:1553-1556; `C.PROVISIONS.witch_bottle.priceGrowth = 1.5`). This waits on the owner's nod (section 12).

### 3.7 Abilities: every way a piece gains one
- **`gainWhy`** (run.js:244-250) drops "It has X already". It keeps the fit test, and gains `addsNothing` (saturation from `QUIRKS[q].stack.max`, read against the effective count on that piece) with its own words: "Light-footed can carry it no further".
- **`rollAbility`** (run.js:252-261) drops the `have` skip. Weight: `TIER_WEIGHT[tier] x STACK_FADE ** quirkCount(have, q)`, 0 if it adds nothing. `not` (another choice on the same card) still skips, so a Teach card always shows two different abilities. Either may be one the piece already holds.
- **Another piece's abilities never lower the weight.** The fade reads the piece's own `have` only, so a piece may be offered an ability another piece holds at full weight.
- **Newcomers** (`newcomer`, run.js:268): `have = []`, so nothing changes.
- **`learnable` / `teachWhy` / `teachChoices` / `teach`** (run.js:383-400) follow `gainWhy`. "There is nothing left it can learn" now happens only when every fitting ability is saturated.
- **Study** (`studyChoices`, run.js:1573) and the tutor: unchanged beyond `gainWhy`. One lesson a visit stays.
- **Kills** (run.js:1142, `giveQuirk` at 2 and 5 kills) and the Terrier event (content.js:1027) go through `rollAbility`, so they fade.
- **Refit** (run.js:1240-1242, `refitWhy` 1430-1437): armour and gears are offered to a piece that already has Steady or Light-footed, short of saturation.
- **`keepAbilities`** (run.js:309-320) works per copy. Each copy the new role cannot run is turned separately, and `rollAbility` gets `keep.concat(old)` as `have`, so turned copies fade too.
- **Cleanse** (run.js:1598) removes **one** Mark. The trader's price is per Mark.
- **Marked by the event** ("Lie down a while", content.js:1011): no longer skips a Marked piece. It weights each piece `STACK_FADE ** marks`.
- **Strength** (`unitStrength`, run.js:519-524) already counts each tier-3 copy. It counts **held** copies, never the Copying Press's multiplier. Relics are not answered by the host today, and the Press is a relic. The host answers what you field, not what your relics make of it.

---

## 4. The two rare relics

### 4.1 The Twin Glass: every other relic counts twice
```js
twin_glass: { name: 'The Twin Glass', icon: 'r_twinglass', rarity: 'rare', price: 140, tags: [],
  text: 'A hand glass that gives back whatever is held before it, twice. Every other relic you carry counts as two.',
  mods: { twinGlass: 1 }, stack: { kind: 'mult', line: n => `Every other relic you carry counts as ${2 ** n}.` },
  works: 'Many relics, and many of one: a Lantern held twice is a Lantern held four times.', against: 'An expedition that carries little.',
  howto: 'The Twin Glass: every relic you carry but the Glass counts twice: twice the free draw-backs, twice the reach, twice the uses. Two Glasses count four times. It doubles the Copying Press as well.',
  links: { with: ['copying_press'], against: [] } },
```
- **Factor.** `F = 2^G`, where G is the number of Glasses held, saturated at MANY. One Glass: x2. Two: x4. Three: x8. Multiplicative, as the owner's "additive/multiplicative" allows. This is the natural reading of "doubles": a second doubling doubles again.
- **It does not double itself or another Glass.** If a Glass counted another Glass twice, two Glasses would make four, which double each other again, with no fixed point. With the exemption, k Glasses give 2^k, a definite number.
- **It doubles everything else in `run.relics`**: the start relic (The Plaster Mask x2: two free disguises), provisions (Stipend x2: +24 a win), Standing Orders and the Copying Press. The party doctrine is not a relic and is not doubled.
- **Copying Press under the Glass.** The Press is a relic, so the Glass doubles it: one Glass and one Press make the abilities count x4. That is the literal reading of "doubles all your relics". It is flagged to the owner because it compounds: G Glasses and P Presses give `2^(P x 2^G)`; two of each give x256. Saturation (1.4) keeps it representable, and no fight can tell x256 from x2^20 on most abilities.
- **Rarity** 'rare', as the owner said: no floorMin, in the rare rotation, price 140 (a rare is 110; it does nothing alone).
- **Both sides.** It is a run relic and the horrors have no run. A master holding it through a doctrine would use the same `relicEffects` arithmetic, but `bossDoctrine` does not go through `relicEffects`: a doctrine `twinGlass: 1` would do nothing unless that path is added. None is planned. Stated so that nobody assumes otherwise.

### 4.2 The Copying Press: every ability on your pieces counts twice
```js
copying_press: { name: 'The Copying Press', icon: 'r_press', rarity: 'rare', price: 140, tags: ['elite'],
  text: 'An iron letter press, its screw wound down on a book of wet tissue. Every lesson your pieces have learned is taken off in a second copy: each ability on your pieces counts as two.',
  mods: { copyingPress: 1 }, stack: { kind: 'mult', line: n => `Each ability on your pieces counts as ${2 ** n}.` },
  works: 'Pieces with abilities: a Steady 7 is Steady twice, a Wary seer draws back twice.', against: 'Marked pieces: the house’s mark is not copied. An army with few abilities.',
  howto: 'The Copying Press: every ability on your pieces counts twice, as if each had learned it twice. Two Presses count four times. The Marked curse is not copied. The horrors know you carry it, but not what a hidden piece has learned.',
  links: { with: ['twin_glass', 'q:wary', 'q:steady'], against: ['q:marked'] } },
```
- **Factor.** `abilityMult = 2^(effective Press count)`, saturated. `quirkN(s, p, q) = quirkCount(p, q) x abilityMult`, for every ability but a curse.
- **It does not change what is offered or what the host answers.** The fade and `unitStrength` read held copies (3.1, 3.7).
- **Honesty.** `abilityMult` is a public mod. On the horrors' view a hidden piece shows no abilities, so they know "whatever it holds counts twice" and nothing more. Once a fight reveals it, its list and the multiplier are both public, and the odds are exact.
- **Where the doubling shows.** Every ability with a count (section 10) has an x2 form, so the Press always does something: Steady's tie score 2, Wary two draw-backs, Fleet one extra run, Ironclad a margin of 2, Barbed two barbs, Creeping two steps.

### 4.3 Names and icons
Wrenhaven sets the voice. Wrenhaven's own `twinglass` gives a man a thing twice ("The glass has given you the black book twice", Wrenhaven build/src/js/integ57.js). Its copying press (`copypress271`, floor271) is a clerk's press of black iron. Both are 1890s New England objects, and neither uses a person's name.

Icons, added to `tools/port-wrenhaven.js` MAP (tile names checked against Wrenhaven build/src/js/tiles_plate.js, read-only):
| Icon | First choice | Alternatives |
|---|---|---|
| `r_twinglass` | `item.twinglass`, `{ zoom: 3 }` | `feat.twin`; `item.handglass`; `odd.stereoscope` (two plates seen as one: a good second name, "The Stereoscope") |
| `r_press` | `odd.copypress271`, `null` (furniture-sized: check the 32px read with `tools/sprite-preview.js`) | `odd.press`; `furn.standingpress`; `odd.linenpress`; `item.ef194_tintype` |
| `i_stack` (the "x" plaque's corner glyph, optional) | none: a plaque with pixel-font text needs no sprite | `feat.dead118.reflection` |

Other names, if the owner wants them: for the relics, "The Stereoscope" or "A Pier Glass"; for the abilities, "The Letter Book in Duplicate" or "The Drill-Book, Copied Fair".

### 4.4 FIRED sentences, Rules in force, coach tips
Neither doubler fires during a fight, but the doubling should be told once. Two `fightStart` rules (rules.js, `seen: 'all'`, depth 0) each return one entry, so the report shows them as the fight begins:
```js
FIRED.twinGlass   = (e, o) => e.side === o ? `The Twin Glass: every relic you carry counts as ${e.data.f} this fight.`
                                           : `The horrors' glass: every relic of theirs counts as ${e.data.f}.`;
FIRED.copyingPress = (e, o) => e.side === o ? `The Copying Press: every ability on your pieces counts as ${e.data.f}.`
                                            : `The horrors' press: every ability on their pieces counts as ${e.data.f}.`;
```
`RULE_NAMES`, `RULE_ICON` (`r_twinglass`, `r_press`) and `FIRED_KIND` ('rule') get entries. A FIRED line of a doubled rule adds no clause of its own: its numbers are already the effective ones ("the first 4 each fight are free").

Coach tips (ui.js `TIPS`, shown once each, by the existing `tip()`):
- `stack` (the first time a card offers a relic you hold): "You hold this already. Another copy adds to it: the card says what two would do. The same relic comes a little less often the more you hold."
- `abilityStack` (the first Teach card or gift of an ability the piece holds): "It knows this already. Learned twice, it works harder: the card says how."
- `twinGlass` (taking it): "The Twin Glass counts every other relic twice. A second Glass counts them four times."
- `copyingPress` (taking it): "The Copying Press counts every ability on your pieces twice. The Marked curse is not copied."

---

## 5. The screen (the Lamplit Archive)

No unicode icons, no × sign. The mark is the letter x and digits in the pixel font (`var(--px)`), set on a brass plaque from skin.js (`--sk-plq-you`, or `tag-eld` violet). A new skin asset `plq-count` (a small brass plaque, nine-slice, 2 CSS px a pixel, lit from the top left) joins `tools/skin-preview.html`.

- **Held and effective.** The plaque shows the **effective** count, which is what the rules use. In brass when it equals the held count; in **violet** (`tag-eld`, the colour the game already uses for the uncanny) when a doubler raised it. The tooltip says both: "Held 2. The Twin Glass doubles them: counts as 4." With one copy and no doubler there is no plaque.
- **Relic bar** (ui.js:833): one button per id from `C.relicCounts(run.relics)`, plaque at the icon's bottom right (where `.pc-badge` sits on chips, css 390). `data-id` stays the id. The relic card it opens prints `stack.line(n)`.
- **Relic cards** (reward, trader, find; ui.js:1003 and `relicNotes` 1970): a held relic's card has a line above its text, "You hold 2. A third:", and the text is `stack.line(n_eff + F)`, what you would have after taking it (F the Glass's factor). "Works with" from `relicLinks` is unchanged (it reads `held.relics`, repeats harmless).
- **The Army tab and the piece card** (ui.js:1001, 1551 `quirkLines`, `quirkChips` 140-141): duplicates grouped, "Steady x2", with the x2 line from `QUIRKS[q].stack.line(n)`. Doubled by the Press: violet "Steady x4". The hidden-horror card is unchanged: their abilities show only once revealed, as now.
- **The lineup chip badge** (ui.js:1075) is unchanged (a star for "has abilities").
- **Rules in force** (`rulesInForce`, content.js:1074-1110): one entry per relic id, name plus " x4" when effective n > 1, text `stack.line(n_eff)` plus `relicState`. The doublers get entries of their own. `left(key)`'s "(k left)" already prints counts. The Lantern line becomes "(k of n free spent)". Their side: `doctrineLines(m)` prints counts where a doctrine's value is above 1.
- **How to play** (ui.js ~1834-1880): one paragraph under the relics, "Relics and abilities stack": "You may hold any relic, or teach any piece any ability, more than once; each copy adds to the first, as its card says. The same one comes a little less often the more you hold. Two rare relics double: the Twin Glass every other relic, the Copying Press every ability on your pieces." Rules-first, as CLAUDE.md asks.
- **The rules text of a piece** (`Content.rules`, content.js:42-100) prints the n-copy forms where the effective count is above 1 ("Soft Shoes: up to three squares in a line").

Screenshots of the relic bar with x2/x4, a held card, a piece card with x2, and Rules in force, at phone and desktop width, before the screen stage is done.

---

## 6. The playtest bot and telemetry

### 6.1 Worth of a duplicate (tools/playbot/players.js:700-800)
`relicWorth(id, run)` gains a duplicate term. Let k = held copies.
```
dupFactor(kind, k) = add: 0.8^k  ·  custom: 0.6^k  ·  mult: 1  ·  0 when effCount >= stack.max
relicWorth(id, run) = (base worth as now) x dupFactor
```
`base` already holds tags, links and needs (`RELIC_NEEDS`, 716-723). The tag-sharing term is not counted again for a duplicate, since it shares its own tags.

The doublers' worth reads the run:
```
twinGlassWorth(run)   = 0.6 x Σ over other held ids of relicWorth(id, run) x copies x F   // what one more doubling adds
copyingPressWorth(run)= 0.5 x Σ over the last lineup's pieces Σ_q ABILITY_WORTH[tier(q)] x quirkCount x abilityMult
```
Both are near zero on Floor I with one relic, and grow with the build. That is the behaviour wanted from the bot: take a doubler when there is something to double.

`abilityWorth(qs)` (players.js:790) counts copies with `0.8^(k-1)` for each later copy. `runValue` (793-798) uses effective counts. `linkHeld` (729-735) is unchanged (it reads presence).

`RELIC_WORTH` (713, 748): the per-id table stays the one-copy worth.

### 6.2 What the bot does with counts in a fight
Its helpers read counts already through `Engine.*` (`usesLeft`, `canAction`, targets). Three places assume one copy:
- players.js:57 (Lantern: `lb` "free one spent"): `used < copies`;
- players.js:189 (wardsMove `moveOnce = 1`): use the engine's own `startBattle` value;
- players.js:496 (The Plaster Mask masks): unchanged (numeric).

### 6.3 Telemetry (tools/playbot/sim.js, analyze.js)
- `card(o)` (sim.js:247-262) adds `held` (copies held when offered) and `eff` (effective count) to a relic card, and `held` per ability on teach cards and gifted pieces.
- A run's record gains `stacks: { relics: { id: n }, relicMult, abilityMult, maxAbilityCopies, abilityCopies: { q: max on one piece } }` at the end of the descent.
- `analyze.js` gets a section `stacking`:
  - duplicate offered / taken rates by id;
  - a histogram of copies held at the end;
  - the win rate of runs that took a doubler against those that did not;
  - fights ended by the turn limit among runs with any effective count of 5 or more (a soft-lock watch);
  - the longest turn (moves in one turn) seen, for the Fallen Officer’s Sword and the Signaller’s Flags.
- **The forced-hold bot** (HANDOFF: the relics stage measured with one) gains `--hold id:n` (repeatable) and `--glass n`, so a stacked build can be measured directly: `node tools/playbot/batch.js --mode descent --kind smart --runs 40 --hold lantern:3 --out l3.json`.

Targets (to report, not to tune by): a duplicate offered on at least 15% of reward screens by Floor IV; a doubler offered in 30-50% of descents; no relic taken on over 70% of its duplicate offers (ROGUELIKE.md 6's "obvious pick" line, applied to duplicates).

---

## 7. Tests

New files, added to `npm test`:

**test/stack.test.js: the declaration and the n-copy sweep**
1. Every `RELICS` entry and every `QUIRKS` entry (curses included) has `stack` with `kind` in `{'add','mult','custom'}`. A `custom` has `line(n)`; `max` is null or an integer of 2 or more.
2. `stack.line(n)` for n = 2, 3, 5 and 20 returns a non-empty string, different from n=1's text for n=2. No em dash, no "×", nothing outside printable ASCII apart from the typographic apostrophe the game already uses.
3. For a relic of kind `'add'`: `relicEffects(Array(n).fill(id))` equals n times the one-copy value for every key (numbers), and has no boolean `true` in `mods`. The only exception is a key listed in `stack.flags`, which is `maskDebt` alone.
4. **The sweep.** For every relic and n ∈ {1, 2, 5, 20}, and for the two doublers on top (Glass x1 with the relic x2, giving 4): a seeded AI-against-AI fight, both sides holding n, on each floor's first layout. Run to the end. It must finish within `maxTurns`, with no throw, in under 1.5 s. After every move the existing "never misleading" check passes (the deception tests' helper: no fact or zone on either view is false). The same for every ability on every piece that fits it, at n = 1, 2, 5, 20.
5. **n=1 equivalence.** A snapshot taken before stage 1 (a JSON fixture of `outcome(att, def, opts)` over every type pair, for every subset of {Steady, Ironclad, Giant-killer, Grudge, Barbed, Forgery-sense} on each side and every relic and doctrine mod at one copy) equals the table after every stage.
6. **Saturation.** A run holding 30 Glasses and 30 Presses: `JSON.stringify(run)` round-trips with no `null` where a count was, and no array in the game state is longer than `fightBound`.

**test/doublers.test.js**
- The factors: Glass x1 gives 2, x2 gives 4; the Glass does not count itself; it doubles the Plaster Mask, the provisions and the Press; the Press x1 gives 2 and x2 gives 4; Glass x1 with Press x1 gives abilityMult 4. Marked is not doubled. The doctrine is not doubled (Burglars' `masks: 1` plus the Plaster Mask under a Glass gives 3).
- The fightStart entries, the FIRED text, `rulesInForce`, `relicCounts` order.
- The Glass doubles a Standing Order. A different order replaces every copy.

**Changes to existing suites**
- `draw.test.js`: held relics are offered (with Lantern x2, over 20,000 trader draws, its share is 0.64 ± 0.05 of an unheld uncommon's). Legendaries rotate, not once. A saturated relic is never drawn. The provisions shelf never shows one provision twice. Witch Bottle prices grow (once the owner agrees).
- `rewards.test.js` / `nocaps.test.js`: `gainWhy` allows a held ability; Teach shows two different abilities and may show a held one; `rollAbility` weights by `0.8^k` (measured); another piece's copies do not change the weight; `keepAbilities` per copy; Cleanse removes one Mark; refits are offered to a Steady piece.
- `army.test.js`: `unitStrength` counts held tier-3 copies and ignores the Press.
- `run.test.js`: a v5 save migrates (bottleBroken, memo shapes) and resumes mid-fight.
- Each relic's own suite (`intel`, `tools`, `tempo`, `deception-relics`, `reveals`, `nocaps`) gets its x2 cases from section 10's edges, on both sides.
- `rules.test.js`: views carry counts, `relicMult` and `abilityMult`; odds on the player's view and the engine agree with copies and the Press; a hidden piece's copies stay off the opponent's view.
- `bot.test.js` / `rewardbot.test.js`: `relicWorth` falls with copies and is 0 at saturation; doubler worth grows with the build.
- **Performance** (`reveals.test.js` already times Deduce): `decide` with `attN` maps is no slower than today (± 10%) over a million calls; a fight with every relic at n=20 on both sides finishes in under 3 s.

---

## 8. The rule for every future relic and ability

Every record in `RELICS` and `QUIRKS` declares how copies stack:
```js
stack: { kind: 'add' }                                    // every mod/run value is a count; n copies = n x one
stack: { kind: 'mult', line: n => '...' }                 // each copy multiplies (the doublers)
stack: { kind: 'custom', max: 3, line: n => '...',        // its own n-copy rule, in its rule code
         flags: ['maskDebt'] }                            // keys that stay one flag at any count (rare)
```
- `line(n)` is the sentence for n copies (n ≥ 2), as cards, Rules in force and the piece card print it. For `'add'` it may be left out: then `line(n)` is generated from `text` by a per-relic template where the text names a number, or the screen prints the text with "xn" on the plaque.
- `max` is the effective count past which a copy changes nothing (section 3.5). Leave it out when there is none.
- The rule code reads counts through `Engine.copies` / `Engine.quirkN`, never `!!m.x` for anything that should grow.
- **The test (stack.test.js items 1 to 4) fails for a record without a declaration**, for an `'add'` record whose mods are not numeric, and for any record whose fight at n = 20 throws, hangs or misleads. A new relic or ability cannot ship without one.
- CLAUDE.md gets one line under "No caps": "Every relic and ability stacks: each declares how (`stack`), and `test/stack.test.js` checks it." ROGUELIKE.md 5 gets one line per entry, "Stacks:", and the planned items (Engineer's Kit, Salt Circle, the Gull Row Wards, the Gatling Crank, the Storming Ladder, the Signaller’s Flags, the Lowell Mill Bell, the Regulars’ Manual, the pass 8 specialists) carry their declarations from section 10 when they are built.

---

## 9. Build stages (a few hours each)

Each stage ends green on `npm test`, and is committed and pushed to the session branch and `main` (CLAUDE.md). Stages 1 to 3 change no rule at n=1.

1. **Counting core (3 h).** `Engine.copies`, `MANY`, `fightBound`, `quirkCount`/`quirkN`, `setUndoubled`. `MOD_DEFAULTS` to numbers. `relicEffects` counting (no doubler relic yet; `relicMult` = 1). Relic records' mods to numbers. `relicCounts`/`effCount`. `giveRelic` pushing copies, Standing Orders replacing, the one-copy removal. Save v6 and `migrate6`. `withdrawSources` and `fillUses` bounded. The `stack` field on every record, with `line` and `max` from section 10. stack.test.js items 1, 3, 5 and 6 (the n=1 snapshot fixture is taken first, at the start of the stage).
2. **Offers (3 h).** `STACK_FADE`, `relicPool`/`relicDraw` weights, legendary rotation, `addsNothing` from `max`, events' gates, the provisions shelf by weight, `gainWhy`/`rollAbility`/Teach/Study/refit/`keepAbilities`/Cleanse/the Marked event. draw, rewards and nocaps tests. (Witch Bottle charges here if the owner agrees; otherwise it stays one a descent and its card says so.)
3. **Uses and charges (3 h).** The relics whose copies add uses or free spends: The Informer’s Letters, the Coal-Hole Cover (memo list), the False-Bottomed Valise (`volumeMoves`), the Pilot’s Sounding Lead (zone replace), the Runner’s Field Notes, the Missing Courier’s Dispatch (`left`), the Masonry Lens (per-Eye counts, `openEyes`), the Lantern, the Plaster Mask and the Spare Plaster Mask, the Hobnailed Boots, the Wreckers’ False Light (banner allowance), the Draft Wheel (loop), the Library’s Quarterly Draft, Laudanum, the Ratcatcher’s Tally Stick, Smelling Salts. Their x2 tests on both sides.
4. **Reach and ladders (4 h).** `hiddenWithin` for the Last Telegram, the Gamekeeper’s Tripwire and Captured Orders; the Prodding Rod's line; Soft Shoes (span functions in `defineRule`, `stepReach`, `farTypes`); the Netmender’s Pincers walk and `pincerAnvil`; the Quarrymen’s Dynamite; the Pedlar’s Barrow (with Deduce's `moveMay`); St. Wren’s Candle Stubs; the Catalogue and the Planchette (`drawsBack` with the result, hide at 3); the Hand Mirror (turned Eyes); the Leaf (both ways, Volume-safe); the Medal through the tie score; the Thimblerigger’s Cups reach. The never-misleading sweep for these.
5. **Abilities (4 h).** `fightOpts` `attN`/`defN`/tie scores; Steady, Rallying and the Star in one tie score (2.8); Forgery-sense and Barbed (clear level, barbs on the piece, spent in `applyMove`); Giant-killer, Ironclad and Grudge (levels and margin); Light-footed reach; Wary; the Fleet run; Two-faced (`freeMasks`); Creeping; Shade; Marked's ladder. The decide speed test.
6. **Extra moves (2 h, after the owner's word).** `maxMoves(s, side)`, the counted-extra exemption, the Fallen Officer’s Sword chain, `doubleMovers.times` and the AI's reach. If the owner keeps three moves a turn, the Fallen Officer’s Sword stacks to x2 and its card says "up to three moves in all".
7. **The doublers (3 h).** The two records, `relicMult`/`abilityMult` in `relicEffects`, the fightStart entries and FIRED text, the port of `r_twinglass` and `r_press` (`node tools/port-wrenhaven.js ../wrenhaven`), coach tips, doublers.test.js, stack.test.js item 4 with doublers on.
8. **The screen (3 h).** `plq-count` in skin.js and skin-preview, the relic bar grouped, held cards, piece cards, Rules in force, How to play, piece rules text. Screenshots at both widths.
9. **Bot and telemetry (3 h).** `dupFactor`, doubler worths, `abilityWorth` by copies, players.js count fixes, telemetry fields, the analyze section, `--hold`. A 40-run smart batch per party, and one with `--glass 1` and `--hold lantern:3`, reported to the owner as numbers, not tuned.
10. **Docs (1 h).** HANDOFF (decision 9: stacking), ROGUELIKE.md 5 "Stacks:" lines and section 10's record of the decision, CLAUDE.md's two lines, README's paragraph.

The pass 6 to 8 planned items are built later with their declarations. They do not block this pass.

---

## 10. Every item: its n-copy rule, and where this document changes the item team's specification

One line each. "As specified" means the item team's text stands. `n` is the effective count (held x Twin Glass), N an ability's `quirkN`.

**Relics**
- `pallid_mask` The Plaster Mask, custom, flags maskDebt: free disguises = sum of masks. As specified. A second copy comes only by the Glass or an event (rarity start).
- `many_faces` The Spare Plaster Mask, add: +1 free disguise per copy. Drop the event gate (content.js:989).
- `lantern` Bull's-eye Lantern, custom: the first n draw-backs a fight are free, then 2 sanity each. `paid: used >= copies`.
- `iron_resolve` The Cannon-Bronze Star, custom: tie strength n, through the single tie score of 2.8 (max of sources, where the item spec said priority by count: they agree for the Star alone).
- `silver_dagger` The Quarrymen’s Dynamite, custom, max 5: an attacking 1 destroys movers of rank `>= 7 - n` (2 and up).
- `dynamite` The Pedlar’s Barrow, custom, max 7: traps step up to n squares in a line; Deduce `moveMay`.
- `elder_sign` St. Wren’s Candle Stubs, custom, max 3: 1 holds 3s; 2 also holds Forgery-sense; 3 re-hides a trap after a kill.
- `grimoire` Annotated Catalogue, custom, max 3: 1 loss; 2 also a trade; 3 the 3 goes face down.
- `telescope` Planchette, custom, max 3: the same ladder for seers.
- `psalm` Hand Mirror, custom: 1 shuts the Eyes; 2 or more turns them, `S = turnedEye + mirror - 1` sights per Eye, 2 sanity each.
- `torn_page` the Leaf, custom: n of yours exposed (never the Volume: a change from today, flagged), n-1 of theirs revealed (never their back row, two always left hidden), sighting free.
- `transmission`, `tripwire`, `captured_orders`, custom, max 14: radius n (Manhattan), one firing, counts only; `hiddenWithin`.
- `prodding_rod` Prodding Rod, custom, max 7: first piece in a line within n squares.
- `soft_shoes` Soft Shoes, custom, max 7: span 1+n.
- `pincer` The Netmender’s Pincers, custom, max 7: anvil within n squares beyond, nothing between.
- `forced_march` The Hobnailed Boots, add (forward) and custom (the bonus is the last n uses).
- `conscription` The Draft Wheel, custom: n risings per third fall, a loop in one event.
- `vengeance` The Fallen Officer’s Sword, custom: the avenger moves 1+n times; needs the three-move exemption (stage 6).
- `false_colors` The Wreckers’ False Light, custom: up to n traps wear the Lullaby's face; the banner allowance in `checkMaskContradictions`.
- `counterintelligence`, `covered_pit`, `elastic_defense`, `deep_recon`, `last_dispatch`, `turned_eye`, add (uses): as specified. The False-Bottomed Valise’s `volumeMoves` bound is `max(1, n)`. The Missing Courier’s Dispatch and the Masonry Lens keep their price per use.
- `shell_game` The Thimblerigger’s Cups, custom, max 13: reach 1+n; targets and eligible read the same reach.
- `scout_report` The Runner’s Field Notes, add: room = runners x n.
- `funds`, `laudanum`, `athame`, `smelling_salts`, add: as specified (no code beyond the shared changes).
- `witch_bottle` Witch Bottle, custom: n charges, one breaks per loss (x F losses under the Glass, `bottleWear`), price x1.5 per bottle bought. Owner's nod needed.
- Planned: `engineers_kit` add (uses, connectivity and legal-move guards); `salt_circle` add (charges); `walking_wards` add (3n steps); `pinning_fire` custom, max 4 (the ladder, pass, double-pass end); `breakthrough` add (2n uses); `chain_of_command` add (3n links, `maxMoves` 2+n); `human_wave` custom, max 6 (wave ranks widen, places fixed at 2 by deploy squares); `professional_army` add (3n pool at 10 or fewer).
- New: `twin_glass` mult; `copying_press` mult.

**Abilities**
- `steady`, `rally`: N into the single tie score (2.8). Here the item spec's sum is replaced by the max of sources, so that n=1 stays as today.
- `sense` (clear level `L = 3?1:0 + N`) and `barbed` (barbs, `e = b - (L-1)`), custom: as specified.
- `quick`, custom, max at `1+N >= 7`: reach 1+N.
- `wary`, add: N draw-backs (bounded by `fightBound`).
- `fleet`, custom: N-1 extra runs a fight, memo on use.
- `grudge` (G vs R) and `iron` (margin I, level contests), custom: as specified.
- `slayer`, custom, max 7: ranks `>= 8 - S`.
- `twofaced` and pass 8's `decoy`, add: N-1 extra free disguises through `freeMasks`.
- `creeping`, add: N steps.
- `shade`, custom: x2 also when attacked; each copy past 2, a re-hide after a draw-back.
- `marked`, custom, max 3, never doubled: x2 abilities shown; x3 nothing hides it.
- Pass 8 (`signaller`, `warden` radius; `recruiter`, `mason`, `bodyguard` uses; `cartographer` rows): as specified.

---

## 11. What each layer reads, at a glance

| Layer | Reads | From |
|---|---|---|
| Run (offers, prices, provisions) | held counts (`relicCount`, `quirkCount`) | `run.relics`, `u.quirks` |
| Run (effects between fights: silver, sanity, bottle) | effective counts | `effects(run).run` (relicEffects, doubled) |
| Engine, rules, Deduce, AI, views | effective counts | `s.mods[side]` via `Engine.copies`; abilities via `Engine.quirkN` (x `abilityMult`) |
| Strength (host) | held tier-3 copies | `u.quirks` |
| Screen | both: plaque shows effective (violet when doubled), tooltip both | `run.relics`, `g.mods.player.relicMult/abilityMult` |
| Bot | held for fade, effective for worth | both |

---

## 12. Questions for the owner (each with the recommendation the build takes unless he says otherwise)

1. **The Twin Glass doubles the Copying Press** (one of each: abilities x4; two of each: x256). Recommended: yes, the literal reading. The alternative is that the Press is exempt like the Glass itself.
2. **A second doubler doubles again** (x4, x8). Recommended: yes. The alternative is additive (x3, x4).
3. **Curses are not doubled** (Marked). Recommended: not doubled.
4. **The party doctrine is not doubled** (only relics are). Recommended: not doubled.
5. **Ties: the strongest single claim, or the sum of claims?** Recommended: the strongest. It keeps every one-copy result as today. The sum would let a Steady piece in formation beat the Mourner.
6. **Witch Bottle.** You kept it "once a descent" on 1 December. Stacking suggests bottles as charges, each dearer (110, 165, 250, ...). Recommended: charges. If not, it stays one a descent, and its card says so.
7. **Three moves a turn.** The Fallen Officer’s Sword x3 and above, Fleet x2 with Forward!, and the Signaller’s Flags want more than three moves in a turn. Recommended: an exception for extra moves that count themselves down. If not, the Fallen Officer’s Sword stops growing at x2, and the card says "up to three moves".
8. **Legendaries.** "Once a descent" becomes a rotation, so that a second Thimblerigger’s Cups can be offered. Recommended: yes.
9. **A copy that would change nothing** (the Quarrymen’s Dynamite past x5, St. Wren’s Candle Stubs past x3) is not offered, as Light-footed is not offered to a Fleet piece today. Recommended: yes.
10. **The Leaf's own exposures skip your Volume** (today they can show it). Recommended: yes. It is a small change at one copy.

---

Files: this document, `ARCH.md`, and `modreads.txt` (every read of a relic mod key in js/ and tools/playbot, by key, with file and line, from the frozen copy), both in /tmp/claude-0/-home-user/bf1afbb7-1a7a-57c8-89c7-96a526d66b46/scratchpad/design/stack/.
