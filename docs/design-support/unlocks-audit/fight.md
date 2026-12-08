> Working report for docs/UNLOCKS_AUDIT.md (8 Dec 2026), kept as written. Line numbers refer to commit 9001a4d. Scratch scripts it names were not kept.

# Fight-layer audit: engine primitives and who uses them

Read-only audit of /home/user/Stratego (8 Dec 2026). Method: loaded `js/engine.js` + `js/content.js` in Node and dumped
every registered rule (315), action (67), grant source (137), flag (295) and `MOD_DEFAULTS` key (265); mapped each
rule's gate (`mod` / `quirk` / `always`) to its source (RELICS[].mods with `party`, STARTS[].mods, BOSSES doctrine,
`ord_*` ordeals, run-set mods in `js/run.js` fightGame 2312-2470); attributed every `fx.<helper>(` call site to its
enclosing rule id and checked by hand the ambiguous ones. Every "no users" claim below was confirmed by grep.

Classes used: **P** = player content open to every expedition (relics without `party`, abilities without `only` or with
`only:'specialist'`, mutations, rites, pacts, lore, mind relics, base rules); **E** = one expedition (STARTS doctrine,
signature, track, `party:` relics, `only:'<party>'` abilities, faction flags); **H** = horrors only (BOSSES doctrines,
wakes/twists, ORDEALS `ord_*`, terrors/bargains that arm the master).

Verdicts: UNUSED (no content at all), HORROR-ONLY, ONE-EXPEDITION-ONLY, THIN (1-2 P users), WELL-USED.

---

## 1. Inventory table

### 1a. Events (`EVENTS`, js/engine.js:836; `fire` js/engine.js:946)

| Event | Fired at | P users | E users | H users | Verdict |
|---|---|---|---|---|---|
| `fightEnd` | engine.js:3353 (`finish`) | none | none | none | **UNUSED** (0 of 315 rules listen) |
| `armyReduced` | engine.js:4108-4109, only when a committal waits or a master's wake is due | none | `committal` (Asylum, rules.js:3083) | `wake` (rules.js:2088) | **HORROR/ONE-EXPEDITION-ONLY**; not a general "army reduced" event |
| `reserveEntered` | engine.js:1138 | `secondMuster`, `watchChalk`, `lastRecruit` (relics) | - | - | THIN (3, all reserve-relic glue) |
| `deploy` | engine.js:1923 | `scoutReport`, `forbiddenIndex`, `glassCoffin` (relics), `clearedAisle` (rite) | - | - | THIN-OK (4) |
| `revealed` | engine.js:2053 | `shellGame`, `redCatalogue` (relics), `colonelsFace` (specialist), `xNewAbilities`, `xConversions` (abilities), `emptyFlesh` (mutation) | - | - | OK (6) |
| `entered` | engine.js:1136/1142 | `watchChalk`, `funeralBell`, `marchOfDead` (relics), `theDeathless` (mutation), `processionWalks` (rite), `xNewAbilities`, `xConversions` | `xExpeditions`, `xOrder` | - | WELL-USED |
| `moved` | engine.js:1289/3598/3625 | `groundreader`, `combatGrowth`, `xConversions` (abilities), `walkingWards`, `watchChalk`, `locksmithsHand` (relics) | `xDig`, `xWatch`, `watchmansReel`, `surveyorsCompass`, `movingFortress` | - | WELL-USED |
| `acted` (any action) | engine.js:1629 | `blackCommunion` (keys on `rite`), `bloodTithe`/`lanternInquiry` (charge bookkeeping), identification counters (`allSeeingCoin` etc.) | `xAsylum` (restraint/seize/recon acts), `xWorks` (flywheel/overdrive), Dig relics on `demolish`, Order relics on `raise`/`hymn`, Works on `overhaul`, Watch on `drawWire` | - | WELL-USED, but no P content reacts to Probe, Swap, Steel or "any signature" |
| `fightStart`, `attackResolved`, `killed`, `afterMove`, `turnEnd` | various | dozens each (39/59/68/61/48 rules) | many | ordeals, `wake` | WELL-USED |

### 1b. Rule hook kinds (registries js/engine.js:812-833, `defineRule` 837)

| Hook | P users | E users | H users | Verdict |
|---|---|---|---|---|
| `positional` (extra quirks from public positions) | `pincer` (rules.js:625) | - | - | **THIN (1)** |
| `rank` (`RANK_RULES`, rank a piece fights at) | `fourthRegiment` (rules.js:2108), `gildedStandard` (rules.js:4006) | - | ordeals `lookingGlass`, `turningGlass`, `outOfPlace`, `brand`, `pretender`, `heavyCoat`, `glutton`, `skinForSkin`, `ebb` | THIN for P; transforms (flip, per-ability coat, crown, ebb) **HORROR-ONLY** |
| `byFight` (fight read on the defender's square) | - | - | `outOfPlace` (rules.js:3337) | **HORROR-ONLY** |
| `gate` (a piece may not make a move) | - | - | `frost`, `pinning`, `wearyFeet`, `noRetreat`, `undertow`, `rider` | **HORROR-ONLY** |
| `holdsTurn` + `lapse` (side-level compulsion; turn actions barred) | - | - | `undertow` (3559), `rider` (3589) | **HORROR-ONLY** |
| `learns` (movement evidence -> `ruled` facts, `learnRuled`) | - | - | `frost`, `pinning` (freezeRule, rules.js:3277) | **HORROR-ONLY** |
| `alsoReveals` (`KIN_RULES`: showing one shows kin) | - | - | `familyLikeness` (rules.js:3686) | **HORROR-ONLY** |
| `flag` (`FLAG_RULES`) | `pactOfEquals`, `lastAmongMen` | `reinforcedSpring` (Watch) | `firstStitch` | THIN |
| `combat` stages (engine.js:2687, 2798-) | `salt`: saltCircle; `level`: greatLeveller; `law`: secondLaw, pactOfEquals; `stitch`: lastAmongMen | `barbed` stage: reinforcedSpring (Watch) | `close`: closeQuarters; `exception`: lesserHand; `iron`: wetPowder; `stitch`: firstStitch | stages `close`, `exception`, `iron` **HORROR-ONLY** |
| `growth` / `mark` | 18 / 13 relics, mutations, pact | GA/Kennel/Order/Dig relics | - | WELL-USED |
| `moves` (span rules) | `softShoes`, `walkingWards` | `lightFeet` (Burglars) | - | THIN-OK |
| `withdraws` / `rescue` / `drawsBack` | `wary`, `planchette`, `catalogue`, `lanternBack`, `armyWithdraw`, `immortalCoward` | `steel` (GA), `seasoned` (GA), `emergencyValve` (Works) | `anyWithdraw` (Watchman), `sapperWithdraw` (Follower) | WELL-USED |
| `call` (`callRule`: run calls a rule) | `fear` (Broken mind, rules.js:3999) | - | - | THIN (1, run-internal) |
| `binds`, `noMask`, `rises` | guards only | | ordeals | n/a (bookkeeping) |

### 1c. fx helpers (`makeFx`, js/engine.js:982-1063; applied in `applyEffects` 1109)

| fx helper | P users (rule id) | E users | H users | Verdict |
|---|---|---|---|---|
| `flood(rows)` (1031; `floodRows` 1201) | - | - | `drowningVault` (rules.js:3755) | **HORROR-ONLY** |
| `wake(side)` (1062; `wakeUp` 4159) | - | - | `wake` (rules.js:2093) | **HORROR-ONLY** |
| `falter(id)` (1036) | - | `falter` (GA morale, rules.js:3899/3908) | - | **ONE-EXPEDITION** |
| `hold(id,n)` (1033; `heldNow` 2104) | - | `restraint` signature (rules.js:2754/2768), `collectiveDelusion` (Asylum relic, catalog-relics.js:2013) | - | **ONE-EXPEDITION** (Asylum) |
| `convert(id,side)` (1042; `convertPiece` 1236) | - | `committal`, `authorise` (Asylum) | - | **ONE-EXPEDITION** |
| `borrow(id,side)` (1059) | - | `buyoff` (Burglars, rules.js:3882) | - | **ONE-EXPEDITION** |
| `fuse(a,b,to)` (1047; `fusePieces` 1253) | - | `hymn` (Order, rules.js:2662/2678) | - | **ONE-EXPEDITION** |
| `pool`/`spread` (1057) | - | `tidepool` (Order), `drownedKingdom` (Order relic) | - | **ONE-EXPEDITION** |
| `pile(id,host)` (1060) | - | `whistle`, `xKennel` (Kennel) | - | **ONE-EXPEDITION** |
| `steam(id,n)` (1040) | - | Works only: `steam`, `flywheel`, `brokenSpring`, `overdrive`, `emergencyValve`, `greatLocomotive`, `salvagersPatent`, `couplingPin`, `perpetualEngine` | - | **ONE-EXPEDITION** |
| `bump(side,key,n)` (1055) | - | `invisibleLabyrinth`, `salvagersHook` (Watch relics) | - | **ONE-EXPEDITION** |
| `place(id,r,c)` (1029) | - | `guillotine` (Watch relic, catalog-relics.js:2503) | (`floodRows` floats internally) | **ONE-EXPEDITION** |
| `mask(id,type)` (1025; in-fight disguise) | - | `bostonCallingCard` (Burglars, catalog-relics.js:1754) | - | **ONE-EXPEDITION** |
| `slay(id,killer)` of a horror | `finalOffering` rite slays only your own piece (rites.js:154) | `mob` (Kennel, rules.js:3055), `guillotine` (Watch) | `seenIsSpent` (ordeal; your piece) | **ONE-EXPEDITION** for "destroy a horror without a clash" |
| `skin(id,type)` (1027) | `borrowedSkin` (mutation, occult.js:171) | - | - | THIN (1) |
| `lend(id,add)` (1051) | `chosenMuster` (relic evolution, rules.js:763) | `fleshOfMany` (Order), `patentImmortality` (Works) | - | THIN (1 P) |
| `unzone` (993) | `survey` (Pilot's Sounding Lead, rules.js:1093) | - | - | THIN (1) |
| `barb` (1002) | `barbed` (ability, rules.js:1420) | - | - | THIN (1) |
| `terrain(r,c,lake)` | `fortify` (Engineer's Kit relic + Mason ability, rules.js:1356) | `demolish` (Dig), `movingEarth` (Dig relic) | `shelves` condition (combat.js:581) | THIN for P |
| `unmask` | `severedThread` (rite), `drawBanked` (bank), base swap/pressure | - | - | THIN |
| `swap(a,b)` | base tactical swap, `severedThread` rite, `drawBanked` (Unseen Hand) | - | `movingDay` (ordeal) | OK |
| `zone` (exact counts) | `cartographer`, `groundreader` (abilities), `survey` (relic), `pressure` (base) | `smokedMirror` (Dig), `scent` (Kennel) | - | OK; `atLeast` zones only from engine `trade` (engine.js:1424), `fx.zone` cannot write one |
| `trade` | trade action (Informer's Letters, Coal-Hole Cover, Thimblerigger's Cups, Misplaced Book rite) | `sleight` (Burglars), `elasticDefense` (Burglars relic) | - | WELL-USED |
| `learn`, `reveal`, `hide`, `count`, `combatMark`, `enter`, `arm`, `memo`, `shift`, `gain`, `spend`, `rand`, `pending` | many | many | some | WELL-USED |

### 1d. Engine functions outside fx (masters' twists and the like)

| Function | Where | P users | E users | H users | Verdict |
|---|---|---|---|---|---|
| `lampSweep` (reveal the 3x3 that hides most) | engine.js:4270 | - | - | Watchman, Mare (twist/burst `lamp`) | **HORROR-ONLY** |
| `followOne` (reveal the foe's last-moved piece) | engine.js:4289; `s.lastMoved` | - | - | Follower (`follow`), sellHour bargain (`pursuit`) | **HORROR-ONLY** (no content reads `lastMoved`; grep confirmed) |
| `shuffleHidden` (all own hidden pieces trade identities; foe forgets) | engine.js:4296 | - | (Sleight is 2-piece, Burglars) | Curator, Lodger, Unpicker, Sleeper, Mare | **HORROR-ONLY** |
| `mendOne` (a fallen piece returns hidden) | engine.js:4245 | (raise exists via Empty Grave rite, Debt of Blood pact) | Order raise | Restorer, Lodger, Unpicker | HORROR-ONLY as a function; concept used by P |
| `callOne` (reveal a random hidden foe) | engine.js:4261 | `exchangedFaces` rite (on your own side, rules.js:2396) | - | Vigil, Mourner, Sleeper (`call`/`call2`, `vigil`), grief (run.js:4622), Known Faces/nameFaces (run.js:2765) | mostly HORROR |
| `climb` twist (opponent's Volume shown at half losses) | engine.js:4119-4133 | - | - | Climber | **HORROR-ONLY** |
| `wakeUp` (mid-fight doctrine swap + burst at a threshold) | engine.js:4159; single `s.wake` slot | - | - | every waking master | **HORROR-ONLY** (engine single-slot) |
| `CHOOSERS` (opponent picks your piece) | engine.js:2238; ai.js:2438 | - | (Seize is the Asylum's inverse) | Rider, Moving Day | **HORROR-ONLY** |
| Tide turn (both Volumes shown at half losses, deep floors) | engine.js:4144-4150 | `borrowedHours` pact (tideDelay), `lateHour` rite (+Inscribed form step) | Order's tide credit | - | THIN (2) |
| Eyes in the Wall (`eyesLook` 4226, `turnsEyes`) | | Masonry Lens, Hand Mirror, Lidless, Lidless Watch | - | the Eyes are the horrors' | WELL-USED |

### 1e. Mods (`MOD_DEFAULTS`, js/engine.js:124-258)

| Mod | Meaning (engine comment) | P | E | H | Verdict |
|---|---|---|---|---|---|
| `underdogs` | 1s/2s +1 rank where a friend already flanks the foe (engine.js:2783, 3255) | - | - (Kennel's, retired 8 Dec) | - | **UNUSED** (no setter anywhere) |
| `tomeWarded` | the Volume kills an attacking assassin (engine.js:2828) | - | - | - | **UNUSED** (no setter; "kept for Salt Circle" per content.js:2632 but Salt Circle uses its own `salt` stage) |
| `captainTies` | your 6s win ties | - | - | Restorer, Mare | **HORROR-ONLY** |
| `warlordTies` | your 7s win ties | - | - | Unpicker, Mare | **HORROR-ONLY** |
| `anyWithdraw` | a pool of N draw-backs a fight for any piece (rules.js:139) | (Regulars' Manual sets `armyWithdraw`, a sibling) | - | Watchman | **HORROR-ONLY** |
| `extraWithdraw` | seers withdraw N more times (rules.js:64) | (Planchette: every seer attack) | - | Lodger | **HORROR-ONLY** (P has a stronger sibling) |
| `sapperWithdraw` | sappers withdraw once a fight (rules.js:79) | (Annotated Catalogue: every sapper attack) | - | Follower | **HORROR-ONLY** (P has a stronger sibling) |
| `forwardDeploy` (combat rule) | up to `FORWARD_MAX`=3 movers on the first neutral row (engine.js:1819-1821) | - (only traps: Surveyor's Pegs, Key-Shaped Casting Die) | - | horrors (run sets it enemy-only, engine.js:388) | **HORROR-ONLY** by design ("You may not", COMBAT.md 9) |
| `intent` (+ clue) | horrors' multi-turn plans and the public clue (ai.js) | - | - | horrors | HORROR-ONLY (AI) |
| `probe` (a count: `typeof m.probe === 'number'`, combat.js:251) | number of Probes a fight | base 1 only | - | base | lever **UNUSED** (no content raises it) |
| `support`, `swap`, `exploit`, `coord`, `pressure` | base combat rules | base only | GA `diagSupport` modifies support | base | levers **UNUSED** by content |
| `tunnel` | step under one lake | - | Dig | Sleeper (copies party doctrine) | ONE-EXPEDITION (+H copy) |
| `burrow`, `layWalls`, `demolish`, `shaft` | Dig | - | Dig | - | ONE-EXPEDITION |
| `pack`, `stackMax`, `mob`, `scent`, `whistle` | Kennel | - | Kennel | Moth-Mother (pack), Sleeper | ONE-EXPEDITION (+H) |
| `engines`, `engineFive`, `steam`, `train` | Works | - | Works | Climber (engineFive), Sleeper | ONE-EXPEDITION (+H) |
| `layLine`, `drawWire`, `strongroom` (wire: `springWire`, `wireCells`) | Watch | - | Watch + `needs:'wire'` Watch relics | - | ONE-EXPEDITION |
| `backstab`, `lightFeet`, `masksHold`, `sleight`, `buyoff`, `jemmy` | Burglars | - | Burglars | - | ONE-EXPEDITION |
| `holdDown`, `restraint`, `committal`, `seize`, `treatment`, `caseFiles` | Asylum | (`unreadable` also via the Inkless Contract, P) | Asylum | - | ONE-EXPEDITION |
| `formation`, `diagSupport`, `morale`, `memory`/`knownRanks`, `orders`, `forward`, `steel` | Grand Army | (`forward` also via Colonel Whitlock's Commission; `steel` offered every descent) | GA | Curator, Sleeper (formation) | mostly ONE-EXPEDITION |
| `hymn`, `offerings`, `drowned`, `tidepool` | Order | (`raise` via Debt of Blood pact, P) | Order | - | ONE-EXPEDITION |
| `pinningFire` | Gatling Crank | yes | - | - | P (freeze exists for P) |

### 1f. Grants (js/grants.js; GRANT_TYPES 63-72, sources from 82 on, 137 total)

| Grant type | P sources | E sources | H | Verdict |
|---|---|---|---|---|
| `swap` | `unseenHand` (flagged ability, expansions.js:59/90) | - | - | **THIN (1)** |
| `advance` | `vanguard` (ability), `paleHungerAdvance` (mutation), `rollingAdvance` (relic), `namelessPursuit` (rite) | - | - | THIN-OK (4) |
| `command` | relics `redCatalogue`, `chain`, `theOpening`, `generalsWhistle`; abilities `marshalOrder` (spec), `commandingPresence`, `xstandardBearer` | `forward` (GA), `commissioned` (GA) | - | OK, but **no mutation, rite, pact, lore or mind relic grants a Command** |
| `recon` | abilities, mutations, `thirteenthHour`/`emptySheath`, rites, lore `clearFlame` | Dig `surveyor`, Burglars `falseTrail`, Asylum `compulsion` | - | WELL-USED |
| `step`, `move`, `strike`, `act` | many | many | horrors' grants reuse `relentless`/`readiedBlade` (expansions.js:909-922) | WELL-USED |
| Grant origin `pact` | `circleBelow` only | | | THIN (1) |
| Grant origin `lore` | `clearFlame` only | | | THIN (1) |

The horrors' ceilings (`ACTION_CEILING` 8, `GRANT_CEILING` 16, `SOURCE_CEILING` 6; grants.js:108-112) bind them alone
(`Engine.uncapped`, engine.js).

### 1g. Battlefield conditions, objectives, victory registry (js/combat.js, js/run.js:2108-2138, engine.js:3831-3890)

| Feature | Where | P content that interacts | Verdict |
|---|---|---|---|
| The Forbidden Manuscript (first mover to end there is shown and moves again) | combat.js:442-505; dealt by `conditionOf` run.js:2116 | none (grep: no `manuscript` in any content file) | **UNUSED by content** |
| The Shifting Shelves (two passages toggle every 4 rounds) | combat.js:507-589 | none | **UNUSED by content** |
| The Breach (hold their back row a whole turn) | combat.js:591-670 | only the Cape Hunt's Game Book pays silver on reason `breach` (revisions.js:436, run-level) | THIN (1, run-level) |
| The Breaking (`rout`: movers fall to a third) | combat.js:671-745 | same Game Book only | THIN (1, run-level) |
| Victory registry (`defineVictory`) | engine.js:3832; entries `banner`, `movers`, `turns`, `stuck`, `apart` (3865-3890), `breach`, `rout` (combat.js:643, 721) | no content defines or alters a victory; `huntPays` also lists a dead reason `'objective'` | **UNUSED as a content lever** |
| Anti-stall pressure stages | combat.js:345-440 | none | UNUSED by content |
| Exploitation | combat.js:173-197 | none modifies | UNUSED by content |

### 1h. Feats (js/ui.js:2733 `sigFeats`; UI only, not in the engine; `Engine.present` is the clash display)

| Feat | Condition | Content keyed on the situation | Verdict |
|---|---|---|---|
| Assassination | a strike (1, Dynamite, Giant-killer) wins | Red Fuse, Black Powder (Dynamite evolutions), Clerk's Carbon (run) | OK |
| A Heroic Defence | horror attacks, your lower printed rank holds | none specifically (seatThief, Brotherhood, trap relics fire on any defensive kill; `clashOf` users in catalog-relics.js:251 key on attacking or losing) | **UNUSED** |
| Against the Odds | your attack beats 2+ printed ranks higher | Duelist's Purse (any higher), Rally Drum (`martyrsTestament`, any higher), Children's Crusade (rank 1 by rank) | OK (none uses the 2+ threshold) |
| n at a Stroke | 2+ horrors fall in one event of yours | none (no per-event kill counter in any content file) | **UNUSED** |
| Risen | a fallen piece stands | Tide-stained Psalter, Funeral Bell, Borrowed Uniform, March of the Dead, the Deathless, Procession, Book of Returning | WELL-USED |

### 1i. Ordeals (C.ORDEALS content.js:3514; rules rules.js:3245-3790) and their machinery

Each ordeal is a mod `ord_<id>` set on `side` (engine.js:381). Only three are `side:'enemy'` (help the horrors):
`firstStitch`, `glutton`, `turncoats`; the rest bend your pieces. No content path writes a mod onto the other side:
`emods` in run.js:2414 comes only from `bossDoctrine`, and no rule file writes `s.mods[opponent]` (grep confirmed;
the only cross-side read is the Hand Mirror check, rules.js:1220).

| Ordeal | Machinery | Player-side analog today | Verdict |
|---|---|---|---|
| frost / pinning | `gate` + `learns` (ruled facts) + bagged draws (`ordealDraw`) | Gatling Crank pins (P), Restraint (Asylum) | HORROR-ONLY machinery |
| wearyFeet, noRetreat | `gate` | none on horrors | HORROR-ONLY |
| undertow, rider | `gate` + `holdsTurn` + `lapse` (+ `CHOOSERS.pickPuppet`) | Seize (Asylum) | HORROR-ONLY |
| movingDay | `fx.swap` on the foe's pieces via `CHOOSERS.pickSwap` | none | HORROR-ONLY |
| seenIsSpent | `fx.slay` of the foe's best face-up piece per N losses | none | HORROR-ONLY |
| familyLikeness | `alsoReveals` | none | HORROR-ONLY |
| candles | memo squares that reveal on/near (radius) | Miner's Lamp (Dig artefact) | HORROR-ONLY (P has none) |
| drowningVault | `fx.flood` | none | HORROR-ONLY |
| lookingGlass / turningGlass | `rank` flip | Inverted Crown (partial) | HORROR-ONLY machinery |
| heavyCoat, pretender, ebb, brand, outOfPlace (`byFight`) | `rank` | none | HORROR-ONLY |
| skinForSkin (killer takes the victim's rank) | `rank` + memo | none | HORROR-ONLY |
| glutton (+1 rank per kill) | `rank` | Blooded (P ability) | covered |
| firstStitch (first lethal clash leaves it standing, shown: result `held`) | `stitch` stage + `flag` | Private's Pay Book (rank 1 only), Hollow Carapace (vs traps), Foolscap Pact (ties) | partial |
| closeQuarters | `close` stage | Second Law (drawback) | HORROR-ONLY stage |
| lesserHand (4+ ranks below wins; both sides when held) | `exception` stage | Giant-killer (vs 7, copies lower) | HORROR-ONLY stage |
| wetPowder (traps stop only rank < min) | `iron` stage | Forgery-sense (clears traps) | HORROR-ONLY stage |
| oldHabits | setup memory, start face up | none needed | HORROR-ONLY |
| turncoats (your benched fight for them) | `g.turned`, `turnKills` | Committal (Asylum), Buy-off (Burglars), Unnatural Host rite (P) | covered by P rite |
| Masters' extras: `wall` (AI setup walls the Volume, run.js:2509), `grief` (run.js:4622), `copy` (Mare's mirror host, run.js:2057, 2425) | run/AI | Mourner's Duplicate Leaf, Pier Glass (copies) | HORROR-ONLY (wall, grief) |

### 1j. State fields

| Field | Users | Verdict |
|---|---|---|
| `s.memo` (fx.memo ~290 calls) | everything | WELL-USED |
| `s.facts` (learn) | ~12 rules + engine | WELL-USED |
| `s.zones` (fx.zone) | 7 rules; `atLeast` zones only from engine trades | THIN for `atLeast` |
| `s.ruled` (`learnRuled`) | gates only (frost/pinning learns, give-way lapses) | HORROR-ONLY |
| `p.heldLoss` (holds), `p.falter` | Asylum / GA | ONE-EXPEDITION each |
| `s.lastMoved` | Follower twist, sellHour bargain | HORROR-ONLY |
| `s.extra` / `memo.xQueue` / `memo.bank` | grants, every source | WELL-USED |
| `s.wake` (one slot) | masters | HORROR-ONLY |
| `s.pools`, `s.burrow` | Order / Dig | ONE-EXPEDITION each |
| reveal causes `'lamp'`, `'memory'`, `'eye'`, `'tide'`, `'climb'` | masters / GA / Eyes / tide | as owners |

---

## 2. Call-outs

### 2.1 Events and hooks with no player listener
- **`fightEnd`**: zero listeners in 315 rules. Run-level relics read the result in run.js instead.
- **`armyReduced`**: only `wake` and `committal`; it is emitted only when one of those is pending (engine.js:4108), so
  it is not usable as-is for player content.
- **`positional`**: one user (`pincer`). **`byFight`, `gate`, `holdsTurn`/`lapse`, `learns`, `alsoReveals`**:
  ordeals only. **Combat stages `close`, `exception`, `iron`**: ordeals only.
- `acted`: no P content keys on Probe (O), Swap (C), Steel, or "your expedition's signature" generically (batch H
  relics restore charges but do not trigger on use).

### 2.2 Grant types and sources
- `swap` grant: only Unseen Hand. `command`: no mutation, rite, pact, lore or mind relic grants one. `advance`: four
  sources. Origins `pact` (Circle Below) and `lore` (Clear Flame) have one source each.
- Every one of the 137 grant sources has content behind it (checked `bayonet` -> Uncleaned Bayonet revision,
  `whisperingDark` -> mind relic).

### 2.3 Conditions, objectives, victory
- The Forbidden Manuscript and the Shifting Shelves: no content interacts. Breach and Breaking: only the Cape Hunt's
  Game Book (silver). `defineVictory` is open but no content adds a win. Pressure, Exploitation, Probe count, support
  and swap: base-only levers.

### 2.4 Master and ordeal machinery that could serve the player
lamp (3x3 reveal), follow (reveal the last mover), shuffle (mass hidden reshuffle with forget), climb (Volume shown at
half losses), mend, wake (threshold transformation), grief (learn on the foe's loss), frost/pinning (rank freezes with
public draws), wearyFeet/noRetreat/undertow/rider (gates and compulsion on a side), movingDay (forced swap),
seenIsSpent (attrition strike on face-up pieces), familyLikeness (kin reveal), candles (reveal zones on fall squares),
drowningVault (flooding rows), lookingGlass/heavyCoat/pretender/ebb/brand/outOfPlace (rank transforms),
skinForSkin (take the victim's rank), closeQuarters/lesserHand/wetPowder (combat stages), firstStitch (a general
"survive the first lethal clash, shown"), forwardDeploy (movers on the first neutral row), captainTies/warlordTies,
anyWithdraw/extraWithdraw/sapperWithdraw. Also two dormant mods with no setter: `underdogs`, `tomeWarded`.

Plumbing gap: to put any `ord_*` gate/rank rule or doctrine mod **on the horrors' side** from a player relic, run.js
`fightGame` needs a path from player relics into `emods` (today only `bossDoctrine`). The engine side already works
for either side (`gateOk` engine.js:2179 and `holders` read the piece owner's mods).

### 2.5 Feats nothing keys off
A Heroic Defence; n at a Stroke. (Against the Odds is near Duelist's Purse; Assassination and Risen are used.)
Feats live only in ui.js `sigFeats`, so content would need its own engine-side test (an `attackResolved` printed-rank
check; a per-event kill count in the event scope).

### 2.6 Underused fx/state
`fx.unzone`, `fx.barb`, `fx.skin`, `fx.lend` (one P user each); `fx.flood`, `fx.wake` (horror-only); `fx.falter`,
`fx.hold`, `fx.convert`, `fx.borrow`, `fx.fuse`, `fx.pool`/`spread`, `fx.pile`, `fx.steam`, `fx.bump`, `fx.place`,
`fx.mask` (one expedition each); `atLeast` zones (no fx writer); `s.ruled`, `s.lastMoved`, `s.wake` (horror-only).

---

## 3. Gaps against the standing rules (CLAUDE.md)

| Gap | Turning it into player content: conflicts? |
|---|---|
| `fightEnd` listener | None. Effects at that point cannot change the fight (arm is refused once over); only memo for the run. |
| `armyReduced` general event | None, but needs the engine to emit it on loss thresholds generally. |
| `positional` hook (e.g. a quirk granted by formation shape) | None; it reads public positions only, so pencil marks stay honest. |
| Gates on the horrors (No Retreat, Weary Feet, Frost for horrors) | Needs the emods path. `learns` writes movement evidence: allowed as a hint ("movement is a hint"), but a Frost-on-horrors gives strong inference from movement, so keep it printed and limited (learn mainly by attacking). Gates already give way (`gatesLapse`), so no hard lock. |
| Rider / Undertow on horrors (compel a horror) | Needs emods path + AI compliance (legalMoves already applies gates). Overlaps the Asylum's "control" (Seize): CLAUDE.md "Don't stamp one mechanic on every faction". |
| Family Likeness on horrors (show one, show its rank) | Reveal power-up: allowed only with printed limits / a price per use (no per-fight cap rule, 30 Nov/1 Dec). Triggered by an attack it reinforces learning by attacking. |
| lamp / follow / climb reveals | Reveal power-ups: allowed with printed limits and the usual sighting sanity. `climb` (free Volume at half losses) is the strongest; price it. |
| shuffle (mass reshuffle of your hidden pieces) | Honest (engine `forget`s). Overlaps Burglars' faces/Sleight: "Don't stamp one mechanic on every faction". |
| wake (threshold transformation for your side) | None by rule; engine has one `s.wake` slot tied to the master: needs engine work. |
| Rank transforms (flip, skin-for-skin, heavy coat on horrors, out-of-place "home ground") | Ranks 7-1: rank hooks clamp in fight ranks; printed ranks stay 7-1. "Fights N higher" is already used thrice (FACTION_CONTENT principle 2), so prefer the new kinds (flip, take-the-rank, home ground). |
| Combat stages close/exception/iron for the player | None; must be one-sided (`lesserHand` as an ordeal applies to both sides via `ordOf`). |
| firstStitch for your officers | None; `stitch` stage and the `held` result already exist (Private's Pay Book uses them). |
| forwardDeploy for the player | `FORWARD_MAX = 3` is a fixed number: a relic must stack per copy (no caps, docs/STACKING.md). Horrors' safety AI not needed for the player. 7x7 boards, two rows deep: forward squares are on the first neutral row, so setup stays two rows plus the exception (allowed: "I like exceptions"). |
| captainTies / warlordTies / anyWithdraw for the player | None; low novelty (ties and draw-backs are the most-used kinds). |
| `underdogs` revival | It was retired from the Kennel to stop "+1 rank" being stamped thrice (FACTION_CONTENT 1.2). Reviving it on a relic conflicts with that intent. |
| `tomeWarded` (Volume kills an attacking 1) | Overlaps Salt Circle (P) and the Watch's Volume-guarding theme; allowed. |
| Probe count, support, swap, Exploitation, pressure levers | Probe is once a fight: a relic exception is allowed ("I like exceptions"), stacking per copy. Probe answers stay honest (stationaryAnswer). No conflict. |
| Manuscript / Shelves / Breach / Breaking interactions | None; content is situational (conditions on about 2 fights in 3, objectives on 1 in 3, never a master's). |
| New `defineVictory` win for the player | None ("a lost fight ends the descent" untouched). |
| Heroic Defence / n at a Stroke triggers | None; need engine-side detection. |
| Expedition-only primitives (falter, hold, convert, borrow, fuse, pools, pile, steam, bump, wire, tunnel, burrow, in-fight mask) | Porting to all-expedition relics conflicts with "Every expedition plays differently ... Don't stamp one mechanic on every faction". Expedition-specific relics (`party:`) are fine. |
| Horror doctrines copying expedition rules | Already happens: the Sleeper takes the passive doctrine (`PASSIVE_DOCTRINE` = formation, tunnel, engineFive, pack; content.js:3168), despite FACTION_CONTENT principle 8 ("the horrors never hold expedition content"). Any new idea that hands horrors expedition rules should be checked against that. |
