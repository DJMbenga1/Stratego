> Working report for docs/UNLOCKS_AUDIT.md (8 Dec 2026), kept as written. Line numbers refer to commit 9001a4d. Scratch scripts it names were not kept.

# Run (descent) and meta layer audit: primitives and who uses them

Read-only audit of /home/user/Stratego at the current checkout (8 Dec 2026). Line numbers are `js/run.js` unless another
file is named. Every "no users" claim was checked with grep (section 5 lists the checks) and, where it mattered, with a
scratch Node script that loads the real modules (scratch scripts, not kept; no repo file edited).

Scope: the run layer (map, rooms, rewards, trader, camp, events, stair, economies, sanity purse, boons, pacts, minds,
Reading Room) and the meta layer (`meta` in `js/ui.js`, `metaAfterEnd`). The in-fight engine is another auditor's.

---

## 0. Headline findings

1. **No content unlock system exists.** `meta` (`js/ui.js:71`) stores `runs, wins, bestAct, unlocked, v, terrors,
   carriedAll, terrorNote, startPick`. `meta.unlocked` holds only `deep` (ui.js:3301) and `win` (run.js:481), and
   **nothing reads either** (grep: only the two writers and test/terror.test.js:136). Expedition unlocks
   (`STARTS[id].unlock`) are bypassed by `ALL_EXPEDITIONS_OPEN = true` (ui.js:4237). Terrors are the only live meta
   progression.
2. **A loss cannot write meta today.** `recordRunEnd` (ui.js:3295-3310) calls `Run.metaAfterEnd`, then on a loss does
   `Object.assign(meta, beforeMeta)` (ui.js:3305), which replaces `meta.unlocked` and `meta.terrors` with their old
   copies. Any achievement unlock earned in a lost descent would be thrown away unless that line changes.
3. **27 expedition-only abilities are unreachable in real descents (latent bug).** Every run.js call of
   `C.earnableFor(run.flags, run.start)` (lines 1074, 1212, 1513, 3038, 3072, 3284, 5656, 6557) passes `run.start`, but
   `newRun` (368) sets only `run.startId`; `run.start` is never assigned anywhere (grep). So `earnableFor(flags,
   undefined)` drops every flagged `only: <party>` ability: Grand Army 5 (commissioned, entrenched, seasoned,
   regimentalColours, leadFromFront), Dig 5, Burglars 5, Kennel 6, Asylum 6. Scratch check: 300 descents x 5 Teach rolls
   offered 0 of them as built, 25 of 27 once `run.start` was set in memory. Tests only call `earnableFor` with an
   explicit party (test/expansions.test.js:295), so they pass. Fixing it shifts seeded reward streams.
4. **Two dormant run hooks are read but never set:** `effects(run).run.ambushSanity` (act, 3695) and
   `effects(run).run.silverPerDeath` (act, 3706). One relic line each would bring them to life.
5. **Relic curses are a dormant hook:** `R.curse` is honoured by machineCopies (889), sellWhy (6235, "No one will buy
   it") and eatWhy (6286), but no RELICS entry has `curse` (script check). The only curse anywhere is the ability
   `marked`.
6. **No relic grants an expedition's run track.** None of the 32 doctrine run keys (`fence, binding, litters, workshop,
   trapworks, mentions, parts, salvage, buried, finds, digSite, cache, follows, runts, raise, rites, ...`) is set by any
   relic's `run:` block (script check). Because `relicEffects` (content.js:2718) merges relic `run:` with the doctrine's,
   a relic with `run: { fence: true }` or `run: { binding: true }` would light up the camp card or the fence with no
   engine change (the UI renders those cards from `Run.effects(run).run.*`). The in-fight layer already does this
   (many_faces -> `masks`, contract_silence -> `unreadable`).
7. **Sanity classes are reports only.** `SANITY_KINDS` (692) has 16 classes; no rule reads the accounts (the code's
   own comment at 673, docs/SANITY.md 23.1; grep shows only `occultStats` reading `srcs`). The only live class logic is
   the `VOLUNTARY` group (693: spend, ritePurchase, riteReading, pact) inside `sanityParts` (745-761), read by two lore
   items (lastThought, openVein), and `wellSpend` (3222) for well_of_madness.

---

## 1. Inventory table

Verdicts: UNUSED (no player content), ONE-EXPEDITION-ONLY, THIN (one or two player sources or triggers), WELL-USED.

### 1a. Map and rooms

| Feature / primitive | Where defined | Player-content users | Expedition-only users | Terror / horror-only users | Verdict |
|---|---|---|---|---|---|
| Map generator: rows, room weights, linking | `ROW_KINDS` 1280, `generateMap` 1309 | none: no relic, pact or lore adds, removes or converts a room (generateMap reads effects only for digSite, 1373) | Dig: dig site flag | Terror 1 `crowdHalls` 1287 (one more elite) | UNUSED by content |
| Fight room | 1809, `setupFight` 2142 | everything in-fight | | | WELL-USED |
| Elite room as a trigger | 1809, 2145; rewards 5546/5571; `CHANGED_SPOIL` 5479 | none (no fx read keys on `f.kind==='elite'`; no RELICS/LORE/PACTS text says "elite") | Order `riteElite` 5035 | `Engine.horrorGrants` (expansions.js:909) gives elites Relentless; reserve `knownFaces` 2763 (off) | ONE-EXPEDITION-ONLY (+horror) |
| Master fight (after-master payouts) | `masterBoons` 4130; heal 4994 | pacts endlessMuster, fleshCovenant, unseenPatron; lore hereticsGospel; 8 bargains (this floor's master) | Order `riteMaster`; Asylum case files via `run.mastersSlain` (2335) | ordeals, Terror 3/5 sealed/second ordeals | WELL-USED |
| Unknown room (events) | `eventPool` 6614, `eventChoose` 6656; `C.EVENTS` content.js:3913 | only spare_wick (`eventWick` 6659). The curio (6636) is an economy rule | 10 of 22 events gated by `run.startId`: Watch, Dig, Kennel, Asylum, Order (2 each). None for Grand Army, Burglars, Works | | THIN |
| Rare rooms (3% once a descent) | 6614-6624 | 2 events (unclaimedDispatch, commissionLedger); no content changes the odds | | | THIN |
| Recruit room and its 6 themes | `recruitRoom` 5377, `recruitDraft` 5382, `RECRUIT_ROOMS` content.js:784 | unfinished_portrait (declining, 5652); relic `links.with` role weights (5384); beggars_crown, flesh_remembers (any recruit) | | | THIN (nothing changes a theme or the count; no Changed theme) |
| Quartermaster's Visit room | 1364-1371 (one fight on one floor II-V), 1817-1826 | none | none | none | UNUSED |
| Trader / Antiquary | `shopOffers` 6016, `openShop` 6061, `relicOffers` 5190, `buy` 6183 | benefactor, letters_of_credit, counterseal, unholy_treasury, quartermaster (promotion discount), mercenary_charter, the 5 provisions, philosophers_error / broken_press / unfinished_machine (any relic taken) | Burglars: `fence`, `discount`, sell, black_market, black_auction, crooked_contract | | WELL-USED |
| Trader services: inn, training, tutor, cleanse | `serviceAvailable` 6081, `SERVICES` 6125 | pact hungryShelf closes the inn | | Terror 2 cuts the inn | THIN (no content improves a service) |
| Camp: Rest, Train, Study | 6521-6531; ui.js:6558-6561 | feast_of_victory (rest restores 0) | | Terror 2 rest -5 | THIN |
| Camp extras | ui.js:6564-6577 | relic_eater, laughing_saint, "Cut it out" (any mutation) | Binding + Immersion (Order), Mentions (GA), Workshop/Scrap/Possession (Works), Trapworks (Watch), Litters (Kennel), Transference (Asylum) | | ONE-EXPEDITION-ONLY each |
| Retrain (camp, drill card) | `retrain` 1204, `campRetrain` 6539, `drillOffer` 5461 | none | | | UNUSED by content |
| Dismiss | `dismiss` 858 | none | | | UNUSED by content |
| Reading Room, 4 leanings + plain | `stockReadingRooms` 1406, `openReading` 1604, `readingDraw` 1531, `buyReading` 1710; `READING_ROOMS` content.js:2765 | flesh_catalogue, well_of_madness, lore boundTestament, pact namelessLegion; minds (Lucid +1 draft, Shaken/Broken shelves 1611) | Order inscribes forms | bargains are the former Terror reserves | WELL-USED |
| Dig site (map feature) | `markDigSite` 1380, 2201, 2735 | none | Dig | | ONE-EXPEDITION-ONLY |
| The stair (new floor) | `afterReward` 5891-5931 | pacts choirBelow, lastCovenant (via `settlePacts` 5971 -> `floorBoons` 4144); anatomistsNotes recheck | Kennel `follows` 5913 | sanityRebalance stairRestore | THIN (no relic fires on the stair) |
| Pact stair (upkeep, break -> Marked) | `breakPact` 5965, `settlePacts` 5971 | 14 pacts | | | WELL-USED |
| Witch Bottle retreat | endFight 5073-5080, 5149-5155 | witch_bottle provision only | Order tide due also settles on a retreat (5085) | | THIN |

### 1b. Economies and tracks

| Feature / primitive | Where defined | Player-content users | Expedition-only users | Terror / horror-only users | Verdict |
|---|---|---|---|---|---|
| Silver | `silver` 775 | many (funds, athame, duelists_purse/gilded_duel, gilded_blade, perfect_expedition, grand_hunt, edge_of_madness, kings_ransom, letters_of_credit, pact hungryShelf...) | Burglars silverMult, discount, buyoff (2345, hard startId) | | WELL-USED |
| Sanity purse | `sanity` 731, `sanityParts` 734 | many | | | WELL-USED |
| Parts (`run.parts`) | earn 5038-5044; spend refits 5208, Workshop 6425-6470, Scrap 6513, Overhaul 4255, factory 5622 | none | Works doctrine + interchangeable_gear, salvagers_patent, factory_below; ability salvageArm | | ONE-EXPEDITION-ONLY |
| Salvage (`run.trapParts`) | 382, trapBag 2741, cache 4079, earn 5045, Trapworks 6485 | none | Watch doctrine; events watchLocker, watchGate | | ONE-EXPEDITION-ONLY |
| Post-fight find (`findDraw` 5350) | endFight 5028 | the 'find' draw source is also used by the Quartermaster room (1822) | Dig doctrine (`finds`, `findsSure`); event fallenGallery (`queueFind` 1271) | | ONE-EXPEDITION-ONLY |
| Buried finds, dug, Folly | beginFight 2734; `buryFinds` 4323; `digAt` 4331; endFight 4999-5013 | none | Dig: archaeologists_folly, surveyors_journal, ability excavator; event oldTrench (`extraFinds`) | | ONE-EXPEDITION-ONLY |
| Artefacts | `artefactFor` 4352; relics smoked_mirror, miners_lamp, curse_tablet (`artefact:true`, party dig) | none (relicPool excludes artefacts, 1017) | Dig | | ONE-EXPEDITION-ONLY |
| Dig occult finds (`C.DIG_FIND`, content.js:422) | `digOccult` 4037 | none | Dig | | ONE-EXPEDITION-ONLY |
| Litters, follows, runts, underfoot | `canWhelp` 6305 (needs `STARTS[startId].animals`), 5913, 1091, 2008 | none | Kennel + breeding_cage, endless_litter, alphas_death; events whelpingBox, ratPit (`litterBonus`) | | ONE-EXPEDITION-ONLY |
| Raising track (`run.rites`, riteElite/riteMaster, raiseCost) | `ownRaises` 3713, endFight 5035 | pact debtOfBlood (any expedition), conscription, martyrs_testament, recruiter | Order; Works Overhaul | | THIN |
| Tide's due | houseDrains 4554, endFight 5085 | none | Order | | ONE-EXPEDITION-ONLY |
| Case files, `run.mastersSlain` | fightGame 2334 | none | Asylum; event nightPorter (`extraCaseFiles`) | | ONE-EXPEDITION-ONLY |
| Admission, Transference | `admit` 6564 (hard `startId !== 'asylum'`), `nightChoices` 6587 (hard startId) | admission_ledger (party asylum) | Asylum | | ONE-EXPEDITION-ONLY (hardcoded) |
| Veterans, field promotion, memory, Mentions | endFight 4923-4960; `mentionWhy` 6376 | none general | GA + colonels_epaulettes, colonels_will | | ONE-EXPEDITION-ONLY |
| Fence / sell relics | shopOffers 6023, `sellWhy` 6230, `sell` 6260 | none | Burglars + black_auction, black_market | | ONE-EXPEDITION-ONLY |
| Bonus drafts after a victory (`catalogOwed`) | `oweCatalog` 4217, `nextCatalogReward` 5842 | assassin <- executioners_contract; specialist <- mercenary_charter; engineer <- salvagers_pact; relic <- benefactor; clerk <- clerks_carbon | market <- black_auction (Burglars) | | THIN (one source per kind) |
| Post-fight cards (`queueCard` 3242, `catalogQueue`) | 3242-3252 | 13 relics (black_auction, book_of_names, broken_standard, cracked_mirror, devils_commission, factory_below, humble_standard, ledger_departed, nameless_dead, price_of_loyalty, stolen_inheritance, unfinished_portrait, well_of_madness) + curio + Dig find | | | WELL-USED |
| Evolutions | `C.EVOLUTIONS` content.js:2636; `evolutionCard` 5529 | 9 bases, 18 branches | broken_spring branches (Works) | | THIN delivery (only a master's card, Floor III+, 1 master in 3) |
| Specialists | `C.SPECIALISTS` content.js:792; `pickSpecialist` 5360 | trader slot, recruit drafts, mercenary_charter | none party-specific; none carries a mutation | | WELL-USED |
| Expedition-only abilities (27 flagged `only:<party>`, non-track) | `earnableFor` content.js:821 | | intended for their expedition, never dealt (finding 3) | | UNUSED (bug) |
| Ambush pay | act 3690-3700 | athame (`ambushSilver`) | | | THIN; `ambushSanity` hook UNUSED |
| `silverPerDeath` | act 3706 | none (no setter) | | | UNUSED hook |
| Relic curse (`R.curse`) | 889, 6235, 6286 | none | | | UNUSED hook |
| Marked curse + cleanse service | 5982, 6083, 6220 | none pays off; producers: niche event, a broken pact, the Levy | | | THIN |
| Haunts | `haunt` 1252; charge 1807; clear 6521/6215; master 4974; rout 5093 | none (3 events create one) | | | UNUSED by content |
| Rout's steady ceiling (`floorRouted`) | 5090-5094, 5901 | none | | | UNUSED by content |
| Roll call | endFight 5054-5064 | laudanum, lore rollNames, physicians_lantern | | | WELL-USED |
| Dead doctrine key `STARTS.asylum.run.treatment` | content.js:3852 | (no reader of `run.treatment`; `mods.treatment` is the live one) | | | dead data |

### 1c. Occult systems, run side

| Feature / primitive | Where defined | Player-content users | Expedition-only users | Terror / horror-only users | Verdict |
|---|---|---|---|---|---|
| Mutations and drafts | `gainMutation` 3092, `mutationRecipients` 1491, readingDraw 1531, `C.MUTATIONS` content.js:432 (22) | Reading Room, anatomists_notes, pact fleshCovenant, well_of_madness, cracked_mirror, the Changed | Works Possession 6465, Asylum Transference, event lockedWard, Dig finds | | WELL-USED |
| Mutation draft "choose mutation, then soldier" | readingDraw 1543, boonChoices 3163 | as above | | | WELL-USED |
| Lent mutation (`u.lent`) | claimBoon 3197-3203, `covenantEnds` 4150 | pact lastCovenant only | | | THIN (one source) |
| Inheritance boon | `fleshRemembers` 3151 | flesh_remembers only | | | THIN |
| The Changed (`C.changedPrice`) | `changedRecruit` 1500, `changedSpoil` 5480 | Reading Room shelves, elite/master spoils, pacts namelessLegion, borrowedRegiment; lore unnaturalLineage; relic dark_assembly | | | WELL-USED |
| Rite book and drafts | readingDraw, `riteDraft` 4027, `giveRite` 4168 | lore hereticsGospel, endlessVerse; pact choirBelow; 3 relics with `needs:'rites'` | Order Tide-Book; event springTide; Dig finds | | WELL-USED |
| Rite forms (`run.riteForms`, `run.riteTier`) | `storedForm` 3900, `shelfForm` 1581, `C.RITE_FORMS` content.js:2815 | Reading Room (Floor II/III), lore boundTestament, finalChapter | Order inscribes | | THIN: only 6 of 28 rites have forms |
| Lore (16) | `C.LORE` content.js:2882; bought only at 1729/1751 | 16 lore | | | WELL-USED, but one source (Reading Room) |
| Pacts (14) and `when` | `C.PACTS` content.js:2914, `C.PACT_WHEN` 2934 | fight 8, master 3, floor 2, room 1 | | | `room` and `floor` THIN |
| Bargains (8) | `C.BARGAINS` content.js:2903; `bargainAvailable` 1472 | 8 | | 4 were Terror reserves (`TERROR_RESERVES` content.js:3747, all off) | WELL-USED (this floor's master only) |
| Boons on the map (`run.boons`) | 3132-3219, 4037, 4130-4166; validated by `boonOk` 140 | see section 2d | Dig finds | | mixed |
| States of mind | `mindOf` 4438; Engine.mindLucid/mindShaken engine.js:487; js/minds.js | Lucid: clearFlame (lore), ordered_mind, physicians_lantern, Reading Room +1 draft, first rite -1 (3921). Shaken/Broken: broken_seal, unquiet_champion, lastThought, edge_of_madness; under half: whispering_dark, dark_assembly; under a quarter: gibbering_idol | Asylum composure while Lucid (2340, hard startId) | | WELL-USED; Steady UNUSED |
| Sanity classes | `SANITY_KINDS` 692, `account` 702 | see section 2b | | | 12 of 16 UNUSED as triggers |
| Occult report | `occultStats` 2809 | report only | | | n/a |

### 1d. Terror and horror-only run features (for contrast)

| Feature | Where | Player analogue |
|---|---|---|
| Crowded Halls: converts or adds an elite room | `crowdHalls` 1287 | none: no content reshapes the map |
| Lean Nights: maxSanity -6, rest -5, inn -5 | newRun 407, `restAmount` 6275, `innRestore` 6274 | none raises rest or inn |
| Host Swells: budget scale | `budgetParts` 1929 | none touches host size |
| Sealed / Two Ordeals | `dealOrdeals` 522, `ordealsFor` 580 | bargains tradeOrdeal, harshForm, lightSleep |
| Horrors' grants (Relentless, Readied Blade on elites/masters) | expansions.js:909 | player gets them only as tier-2/3 abilities |
| Old Habits reads your past setups | `recordSetup` 567, `oldSetupFor` 572 | GA `run.remembered` (memory of their types) is the only player-side memory |
| Turncoats read your bench | `turncoatsNow` 2017 | none |
| AI memo (tempers, lulls) | `remember` 2661, `aiTemper` 2628 | none |

---

## 2. Specific gaps

### 2a. Room kinds or map features no relic touches

- **Quartermaster's Visit** (1364-1371, 1817): no relic, pact, lore or event reads it. UNUSED.
- **Elite rooms** as a trigger: no player content keys on an elite (only the Order's riteElite and the horrors' grants).
- **The map itself**: no content adds a room, converts one, reveals routes, or changes `ROW_KINDS`; only Terror 1
  and the Dig's dig site flag change it.
- **Unknown rooms**: one relic (spare_wick). No relic adds an option, changes the pool, or raises the rare odds.
  Three expeditions (Grand Army, Burglars, Works) have no events of their own; no event pays in lore, pacts, bargains,
  boons or rites for anyone but the Order (springTide).
- **Recruit rooms**: only unfinished_portrait reads the room; themes never change; the Changed never appear there.
- **Rest site**: of the general actions, Rest has one modifier (feast_of_victory), Train, Study, Retrain and Dismiss none.
- **Trader services**: no relic changes the inn, the tutor, training or cleansing (only hungryShelf closes the inn).
- **The stair**: no relic fires on a new floor (pacts only).
- **Dig site**: Dig only.

### 2b. Sanity classes no content gains from or keys off

Classes (`SANITY_KINDS`, 692): spend, loss, toll, rout, listener, sight, house, master, mutation, ritePurchase,
riteReading, pact, limit, refund, recovery, due. No rule reads the accounts (673; docs/SANITY.md 23.1).

| Class | Keyed by content? |
|---|---|
| spend, ritePurchase, riteReading, pact | yes, as the VOLUNTARY group only (693): lore lastThought (refund, 758) and openVein (761), in battle; well_of_madness counts spending through separate `wellSpend` calls (3222) |
| refund | produced by lastThought and the Witness Page; nothing keys off it |
| recovery | modified at source, not by class: well_of_madness halves every gain (740) |
| toll, rout, listener, sight, house, master, mutation, limit, due, loss | **none key off the class**. Some content changes amounts at the source (quietMind rite and mindlessHost on the toll; torn_page, smelling_salts, Asylum sightHalf on sight; bookOfReturning on a risen soldier's fall), but nothing pays out "when you pay house/master/listener/due/limit". |

Candidate hooks: a relic that pays back a share of `house` (stare, Eye, Haunts) or `master` (a wake); one that reads
`limit` given to lore; an Order-friendly one on `due`; one keyed on `refund`.

### 2c. Pact `when` triggers

`C.PACT_WHEN` (content.js:2934) has four: fight (8 pacts: hungryShelf, longTable, borrowedHours, borrowedRegiment,
hollowThrone, debtOfBlood, borrowedHourglass, circleBelow), master (3: endlessMuster, fleshCovenant, unseenPatron),
**floor (2: choirBelow, lastCovenant)**, **room (1: namelessLegion)**. No `when` exists for a rest site, the trader, an
unknown room, an elite, a recruit room, or a rout/roll call. Pact `needs` is used 3 times (mutations, rites, traps).
Pacts open from Floor II (readingDraw 1549).

### 2d. Boon kinds in `run.boons`

| Kind | Sources | Count |
|---|---|---|
| `notes` (mutation draft) | anatomists_notes (relic, 3141), fleshCovenant (pact, 4135), digFind (Dig, 4047) | 3 |
| `rite` (rite draft) | hereticsGospel (lore, 4133), endlessVerse (lore, 4166), choirBelow (pact, 4146), digFind (Dig) | 4 |
| `recruit` | endlessMuster (pact, 4134) | **1** |
| `relic` | unseenPatron (pact, 4139) | **1** |
| `covenant` (lent mutation) | lastCovenant (pact, 4147) | **1** |
| `inherit` | flesh_remembers (relic, 3155) | **1** |

No boon kind exists for lore, a pact, a bargain, an ability lesson, a promotion, silver, sanity, parts or salvage. A
new kind needs edits in `boonOk` (140), `boonChoices` (3160), `claimBoon` (3177) and the UI.

### 2e. Economies only one expedition reads

Parts (Works), salvage and the cache (Watch), finds, buried finds, artefacts, the dig site and the Dig's occult finds
(Dig), litters, follows, runts and underfoot (Kennel), the raising track and the tide's due (Order; the Debt of Blood
pact is the only crossover), case files and Admission (Asylum), veterans, field promotion and Mentions (Grand Army),
the fence and selling (Burglars). Silver and sanity are the only shared currencies. No general relic converts into or
out of parts, salvage, finds or litters (script check: no relic `run:` sets a doctrine key).

Two kinds of track:
- **Effects-keyed** (a relic's `run:` block could grant them as they are): fence, binding, mentions, workshop (and
  Scrap), trapworks, litters (also needs two `STARTS[startId].animals`; only Dig, Order and Kennel have that list),
  parts, salvage, buried, finds/findsSure, digSite, cache, follows, runts, underfoot, raise/raiseCost, rites/riteElite/
  riteMaster, caseFiles, sightHalf, discount, silverMult, heavy, veterans, fieldPromote, tideDue. The `...Why` strings
  say "Only the Burglars fence relics" and similar, so they would need new wording.
- **Hardcoded on `run.startId`** (need a code change first): Admission (6565), Transference and Immersion
  (6591-6592; ui.js:6564-6565), Evensong (5065), Asylum composure (2340), Burglars buyoff (2345), Asylum admissions list
  (4977), the Watch's trap kits (addUnit 788).

### 2f. Meta-level hooks that could carry unlocks

- `meta` (ui.js:71) is free-form JSON in localStorage (`facedown.meta`), saved by `saveMeta` (ui.js:75); `meta.v` is the
  migration version (ui.js:77-93 shows the pattern).
- `meta.unlocked` is an empty-ish object already present in every meta (default `{}` at ui.js:71); its two keys are
  write-only. A natural home for content unlocks.
- `Run.metaAfterEnd(meta, ev)` (run.js:472) is pure and tested (test/terror.test.js:122-140); `ev` is only
  `{ startId, terror, won, act }` (ui.js:3303). `recordRunEnd` has the whole `run` in scope (stats, army, relics,
  ritebook, pacts, lore, `run.mastersSlain`, `run.anatomy.taken`, `run.stats.changed/readings/occultDraws`,
  `Run.occultStats(run)`), so richer achievements only need a richer `ev`.
- `run.newlyOpen` (ui.js:3306) already lists what a descent opened, for the end screen: a ready pattern for "newly
  unlocked".
- `meta.bestAct`, `meta.wins`, `meta.runs` are kept on a loss (written before `beforeMeta`).
- Design notes already ask for this: docs/VARIETY.md:45 ("Unlocks add to the pools and do not make later runs easier"),
  VARIETY.md:791-794 ("Case files": `meta.files`, `meta.masters`, `Run.newRun({ unlocks })` so a seed stays pure),
  docs/FACTION_CONTENT.md:147 ("Achievements as unlocks ... a relic for the pool"), docs/DESIGN.md:59 (Balatro-style).

### 2g. Content-family counts (script over `C.*` with every standard flag)

**Relics: 290.** By rarity: common 50, uncommon 66, rare 133, legendary 35, provision 5, start 1.
- Party: 67 (Works 10, Watch 10, Dig 10, Burglars 8, Grand Army 8, Kennel 7, Order 7, Asylum 7); general 223, of which
  201 are dealable (not provision, start or evolution).
- General by rarity: common 38, uncommon 44, rare 113, legendary 22 (+5 provisions, 1 start).
- `floorMin`: 9 at Floor II, 103 at Floor III. `flag`: 169 (all standard). `nerve`: 2. Standing Orders (`order`): 2.
  Artefacts: 3 (Dig). Evolution branches: 18 over 9 bases.
- `needs` (37): traps 7, wire 7, mutations 7, withdraw 4 (always true in a descent, 989), rank1 4, rites 3, raise 1,
  reserve 1, low 1, readable 1, rankRelic 1.
- `run:` hooks: 82 relics, each its own key (no key is shared); mods-only 206; neither 2 (museum_one_object,
  last_page). No relic has `curse`.
- Tags: attrition 74, elite 69, tempo 48, swarm 38, intel 35, fort 31, engineer 29, trap 28, deceive 24, flank 24, probe 19.
- Mind relics: 7 (ordered_mind R/F2, physicians_lantern U, whispering_dark U/mutations, broken_seal R/F2/mutations,
  edge_of_madness U, dark_assembly R/F2, unquiet_champion R/F2/mutations). Flesh relics (`needs:'mutations'`): 7.

**Abilities (QUIRKS): 128** = 22 mutations + 40 earnable general (the run pool) + 1 curse (marked) + 8 specialist-only
+ 57 party-only (Works 12, Watch 9, Order 8, Asylum 7, Kennel 6, Grand Army 5, Dig 5, Burglars 5; 19 of them `track`).
Tiers among the 102 tiered: tier 1 28, tier 2 56, tier 3 18.

**Mutations: 22.** None has a party, floor gate, rarity or flag; 18 flesh-only; 5 carry extra grief; 3 have an in-fight
cost; 6 have exclusions. Prices 10 (17) or 12 (5).

**Rites: 28.** Ordinary 17 (3 behind the riteActions flag), developed 7 (Floor II), forbidden 4 (Floor III). Kinds:
free 25, deploy 1 (clearedAisle), attack 2 (trueName, witnessBelow). Forms: 6 rites (5 with two forms, misplacedBook one).

**Lore: 16** (1 with `needs`: geometryTeeth traps; 2 with `max`). **Pacts: 14** (when: fight 8, master 3, floor 2,
room 1; needs 3). **Bargains: 8** (4 cost, 4 pay). **Events: 22** (2 rare, 10 expedition-only, 10 general).
**Specialists: 17** (10 exceptional; none party-only). **Recruit room themes: 6. Reading Room leanings: 4. Provisions: 5.**

---

## 3. Existing unlock gates and how a meta unlock plugs in

### 3a. Gates that exist now (all per descent, none per profile)

| Content | Gate | Where |
|---|---|---|
| Relic | `relicOpen`: not an evolution branch; `floorMin`; `party`; `nerve`; `flag`; `needs` | run.js:970-971, `needsMet` 976-997 |
| Relic | rarity `start` and `provision` never drawn; `artefact` only from Dig finds; `order` never from finds or events | `relicPool` 1015-1019, relicDraw 5293 |
| Relic | evolution branches: own filter (flag, party, floorMin) and master card only | `evolutionBranches` 5515 |
| Provision | floor only | `provisionPool` 6092 (does not call relicOpen) |
| Ability | tier, `only`, `flag`, `track`, `curse` | `EARNABLE` / `earnableFor` content.js:817-821 |
| Mutation | `C.mutationFits` (flesh/machine, excludes, minRank) only | content.js:476 |
| Rite | grade `floorMin` (II, III), `flag` (riteActions); forms by floor (`FORM_FLOOR` 1577) | readingDraw 1552, riteDraft 4029, `C.riteOffered` content.js:2877 |
| Lore | `needs`, `max`, limit floor | readingDraw 1556 |
| Pact | Floor II, `needs` | readingDraw 1549, 1559 |
| Event | `when(run)` (startId, act, army), rare 3% | eventPool 6614 |
| Specialist | `exceptional` (legendary card, Floor III+ or master) | recruitDraft 5406 |
| Expedition | `STARTS[id].unlock` `{floor}`/`{win}` from meta | ui.js `partyOpen` 4238 (bypassed by `ALL_EXPEDITIONS_OPEN`, 4237) |
| Terror | `meta.terrors[id].won` | `terrorOpen` run.js:468 |

`R.flag` should not carry unlocks: `Engine.standardFlags()` turns every flag on in every descent (setFlags 417), and
`'classic'` turns them all off for tests.

### 3b. Minimal plug-in for a meta unlock (exact functions)

1. **Content:** an optional `unlock: '<key>'` on a RELICS, LORE, PACTS, RITES, MUTATIONS, QUIRKS, EVENTS or SPECIALISTS
   record, plus a table (e.g. `C.UNLOCKS = { key: { name, text, earned(ev) } }`) in content.js.
2. **Run state, seed-pure:** `newRun` (run.js:368) copies `opts.unlocks` to `run.unlocks` (frozen at the start, saved
   with the run; `sanitize` 49 does not whitelist run fields, so it survives a save). A helper
   `unlockOpen(run, rec) = !rec.unlock || !!(run.unlocks && run.unlocks[rec.unlock])`. With no `opts.unlocks`, locked
   content is never dealt, so the seeded fixtures (test/fixtures/rewards-classic.json, the stack sweeps) and the bots do
   not move; a bot or lab run can pass every key.
3. **Relics, one line:** add `&& unlockOpen(run, R)` to `relicOpen` (run.js:970). That gates every relic card in one
   place: `relicPool` -> `relicDraw` (reward lanes, elite and master spoils, the Antiquary, the fence, finds, events'
   random relics, the curio, the Unseen Patron's boon, benefactor and market drafts), `artefactFor` 4356,
   `machineCopies` 890, `collectList` 5673, the engineering drafts 5880. Also add it to `evolutionBranches` 5515 (own
   filter) and `provisionPool` 6092 if a provision can be locked. Events that name a relic (`giveRelic`) bypass it, which
   is right.
4. **Occult:** `readingDraw` 1550-1560 (rite, lore, pact, bargain shelves) and `riteDraft` 4027 (rite boons). Mutations
   are listed with `Object.keys(C.MUTATIONS)` in six places: `mutationRecipients` 1491 (covers Reading Room drafts,
   notesDraft, boons), `changedRecruit` 1517, `hostSoldier` 4060, `possessions` 6417, `nightChoices` 6593, readingDraw
   1543. A `mutationIds(run)` helper would cover them.
5. **Abilities:** route the nine `C.earnableFor(run.flags, run.start)` calls (1074, 1212, 1513, 3038, 3072, 3284, 5656,
   6557, and rollAbility) through one `earnable(run)` that passes `run.startId` and filters `unlockOpen`. That also
   fixes finding 3, but it changes the reward stream for five expeditions (fixtures).
6. **Events and specialists:** `eventPool` 6615 (`eligible`), `recruitDraft` 5406 and `pickSpecialist` 5360.
7. **Meta:** ui.js `startRun` 350 passes `unlocks: meta.unlocked`; `recordRunEnd` (ui.js:3295) passes a richer `ev` to
   `Run.metaAfterEnd` (run.js:472), which sets `next.unlocked[key] = true` for each `C.UNLOCKS[key].earned(ev)`; the
   loss restore at ui.js:3305 must keep `unlocked` (restore only `terrors`); show new keys like `run.newlyOpen`
   (ui.js:3306); bump `meta.v` if a migration is needed. `test/terror.test.js` already tests `metaAfterEnd` purely.

---

## 4. Ideas the unused or thin primitives suggest (not designs, just where content could attach)

- Relics using dormant hooks: `ambushSanity` (ambushes restore sanity), `silverPerDeath` (a fallen soldier pays silver),
  a `curse` relic (strong but unsellable and uneatable; e.g. given by a broken pact or an event).
- Crossover relics (rare, unlockable) that grant a track by `run:` alone: a fence for anyone, a Binding for anyone,
  Mentions, Trapworks with a starting salvage, a dig site, the Workshop with parts.
- Room relics: Quartermaster's Visit (one more card, or a second visit), elite rooms (an elite pays a boon), the map
  (convert a room, see a room's leaning), events (one more option, a rare-room chance), the inn, tutor and cleanse,
  Retrain and Dismiss payoffs, the stair (a relic that fires on each new floor).
- Sanity-class relics: pay back part of `house` (Eyes, stare, Haunts) or `master` (wakes), read `limit` given to lore,
  Haunts as a resource.
- Pacts with new `when`: rest site, trader, unknown room, elite; more `floor` and `room` pacts.
- New boon kinds or sources: lore, a pact, a lesson; second sources for recruit, relic, covenant and inherit boons;
  events that leave boons.
- Rite forms for the 22 formless rites; a second `deploy` rite; mutation grades (developed/forbidden, like rites).
- Events for the Grand Army, Burglars and Works; events paying in lore, pacts or mutations for every expedition.
- A Steady-mind payoff (the middle state has none).

---

## 5. Verification of "no users" claims

- `ambushSanity`, `silverPerDeath`: `grep -rn "ambushSanity\|silverPerDeath" js/` shows only the readers (run.js:3695,
  3706) and a UI filter (ui.js:2899).
- No relic has `curse`; no relic `run:` sets a doctrine key; no relic `run:` key is shared: Node script over `C.RELICS`.
- `run.start` never assigned: `grep -rn "\.start = \|run\.start=" js/ tools/ test/` (only ui.js animation fields);
  reachability: `reach.js`/`reach2.js` in the scratchpad.
- `meta.unlocked.*` readers: `grep -rn "unlocked\.deep\|unlocked\.win\|unlocked\[" js/ tools/` shows only the writers.
- `STARTS.asylum.run.treatment`: `grep -rn "run\.treatment" js/` is empty.
- Quartermaster room: `grep -rn "'quartermaster'" js/` shows only the map (run.js:1364-1370, 1817, 5378) and UI labels.
- Elite: `grep -n "'elite'" js/rules.js js/catalog-relics.js js/expansions.js ...` shows only horrorGrants; the fx-reader
  map (`fnmap.js`) shows no relic key read inside an elite-only branch.
- Lore and pacts acquired only in `buyReading` (run.js:1751-1752): `grep -n "pacts ||= \[\])\|lore ||= {})"`.
- Content text searches for dismiss, retrain, haunt, stair, wake, elite, quartermaster, upkeep: 0 hits in RELICS,
  LORE, PACTS, MUTATIONS, RITES (scratch script).
- Every `effects(run).run.<key>` reader mapped to its function: `fnmap.js` (scratchpad).
