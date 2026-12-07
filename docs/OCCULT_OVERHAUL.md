# The occult overhaul: sanity, rites, mutations and occult progression

The owner's brief of 7 December 2026 ("Revised sanity, rites, mutations and occult progression overhaul", 30 sections)
asks for three supernatural pillars beside the military game (Transformation: mutations; Intervention: rites;
Commitment: lore and pacts), sanity as a second currency, and seven milestones (0 to 6), each stopped for the owner's
approval. This file is the audit of the game against the brief, the plan and the status of each milestone. The sanity
rules themselves are written in `docs/SANITY.md` (Milestone 1: section 23).

**Status.** Milestone 0 verified (no code needed). Milestone 1 built behind the flag `sanityFoundation`, tested and
measured with every flag on, and on `main`; like every flag it is a base rule, played in every descent (the owner, 7 Dec
2026: "I want everything implemented into the game as the base rules"). Milestones 2 to 6 not begun.

## 1. What the game already does (the audit)

Each line: the brief's section, what already accomplishes it, and the milestone that would extend it.

| Brief | Already in the game | Gap | Milestone |
|---|---|---|---|
| 1. Three pillars | Transformation: 4 mutations (Gills, Many-jointed, Lidless, Pale Hunger) bought for a named soldier in the Reading Room (`C.MUTATIONS`, `gainMutation`), the Changed (a recruit with a rare ability and a mutation, 12 sanity), the Order's tide-marks, the Well's mutation offers. Intervention: 9 rites (`C.RITES`), bought into the ritebook and read once a fight (`readRite`), three of them already earned actions through the grant system (The Hastened Step, The Drawn Blade, The Opened Eye). Commitment: 3 lore (cut the limit for good), 3 pacts (upkeep at each stair, a break Marks your strongest), 8 bargains (this floor's master). | Few items in each pillar; no persistent rite progression; no mutation synergies | 2 to 5 |
| 2. Preserve the game | Every rule is behind a flag (`Engine.defineFlag`), the shipped game plays without them, the bots and tests run without them | none | all |
| 3. Sanity for small armies | The toll by printed kind and each expedition's reading (`C.tollOf`), the rout at a quarter and half (`C.routOf`), the roll call (6 clean, 3 at a quarter), the Listeners (+1 each), Haunts on a rout survived, the steady ceiling, the stare (on arrival since the rebalance), wakes, Broken's fear | The rout and roll call were drawn for fields of 10 to 20; armies now open at 5 to 9 (`docs/ARMY_FOUNDATION.md`); repeated deaths counted as new casualties; the Listeners uncapped; fear once a loss | **1 (built)** |
| 4. Central accounting, action timing | One purse (`sanity()`), the fight ledger (`f.resources`), the grief masters' loss (`res.sanityLoss`), completed-turn effects on `turnEnd` (fired once a turn by `checkEnd`), sightings only on a physical reveal (`Engine.reveal` adds to `ev.reveals`; deduction never pays) | No classes, no asked-vs-got, no event identity; a re-hidden horror paid again; fear exposed once a loss in a turn of many actions | **1 (built)** |
| 5. Sanity as a currency | It already buys Steel, Raise, the Reading Room's stock, Committal, the Dispatch, rerolls, retraining, Immersion; the Well turns spending into mutation offers | The shelves are thin; spending while Shaken/Broken is shut | 2 |
| 6. The Reading Room | One or two a floor (`stockReadingRooms`); three shelves from rite, rite, mutation, lore, bargain (+ pact from Floor II, + one more while Lucid); a reroll for 2; the Witness Page; Shaken or Broken shows only bargains that pay you (`openReading`) | Stock distribution; access while Shaken/Broken | 2 |
| 7. Targeted mutation drafts | The mutation card already names its soldier (`card.uid`); the Well queues mutation cards | No draft of several for one soldier | 2 |
| 8 to 11. Mutations: revisions, new ones, stacking, synergies | Grief on a fall (once a piece), Lidless's price, the cut (4 sanity); stacking reads `Engine.quirkN`; the flagged mutation forms (`js/expansions.js`) | New mutations, inheritance, synergy relics and lore | 2, 3 |
| 12. The Changed | One card, price 12 (`C.CHANGED`) | Roles, variety, recruitment rules | 2 |
| 13 to 17. Rites | Buy and read prices, kinds (free, deploy, attack), the Witness Page's stake and refund, the Order's reusable Tide-Book (two different rites a fight), rite-earned actions through the grant system | Evolution, developed and forbidden variants, rite lore | 4 |
| 18 to 20. High and low sanity builds, pacts, economy | Lucid (Asylum's Lucid Composure, the extra shelf), Shaken and Broken, the Laughing Saint, the Three-Hand Confession, the Patron’s Engraved Card, the Well, Laudanum, the Hungry Shelf, paying the treasury in sanity | Acquired high/low-sanity benefits, more pacts | 5 |
| 21. Expedition identities | Each expedition's toll reading; the Order's deferred tide's due, Raise, Evensong, Immersion, tide-marks; the Asylum's patients and staff, Committal, Admission, Transference, half-price sightings | Kept as they are; integrations later | 6 |
| 25 to 26. Presentation | The sanity tube, the army column's rout count, Fight rules' "Your mind", How to play's Sanity | Activation feedback for new effects | 2 to 6 |
| 27. Stacking and action generation | The grant system (`js/grants.js`): a pending list, decline, decline all, take another first, the horrors' ceilings, the player uncapped (`Engine.uncapped`) | none for Milestone 1 | 0 |

## 2. Milestone 0: the combat architecture (verified, 7 Dec 2026)

The action-grant architecture the occult effects will use is complete; no redundant occult action system is needed.
Checked against the brief's list:

- **Baseline and extra actions are distinguishable**: the extra action is its own slot (`s.extra`), the pending ones a
  list (`s.memo.xQueue`), under the `grants` flag (on in every new player's descent).
- **Several grants coexist**: two relics on one kill both come, in order (`test/grants.test.js`).
- **Completed-turn timing**: `checkEnd` fires `turnEnd` once a completed turn and counts it (`s.moves`); an earned
  action is no turn (`test/occult-sanity.test.js`, "an earned extra action is no completed turn").
- **Declined independently**: Decline (Z), Decline all (Y), Take another first (U).
- **The AI acts legally**: the horrors' ceilings (`SOURCE_CEILING`, `GRANT_CEILING`, `ACTION_CEILING`,
  `EMERGENCY_MOVES`); the bots' `illegal` count stays 0.
- **Resource costs**: a grant's price goes through the same purse (`sanity()`), now classed (Milestone 1).
- **Save and load**: the save is the whole run as JSON; pending grants and the bank were checked equal, with equal legal
  moves, after a round trip.
- **Hidden information**: an owner-only grant is taken out of the other side's view.

## 3. Milestone 1: the sanity foundation (built; awaiting approval)

The plan, as built. The rules are in `docs/SANITY.md` section 23; the measurements are there too.

**Affected files.** `js/run.js` (the accounts, the casualty book, the classified call sites, the flag's rules in
`houseDrains`, `applyRevealCosts` and `endFight`), `js/content.js` (`routLines`, `routOf`, `listenerCharge`, `routedBy`,
the levers `C.SANITY_FOUNDATION` and `applyFoundation`), `js/expansions.js` (the flag), `js/ui.js` (the flag-aware
lines of How to play, Fight rules, the tips and the army column), `tools/playbot/sim.js` (read-only telemetry),
`test/occult-sanity.test.js` (new), `package.json`.

**Architecture reused.** The one purse (`sanity()`; `sanityParts` pays several classes as one change, so the Laughing
Saint, the Three-Hand Confession and the Well see one change as before); the flag system and its lever pattern
(`C.SANITY_REBALANCE` / `applySanity` → `C.SANITY_FOUNDATION` / `applyFoundation`); the engine's casualty list
(`ev.casualties`) and fall causes; `turnEnd` and the side's turn count (`s.moves`) for "once a turn"; the fight's
run-side records (`f.fellUnits`, `f.down`). No second sanity system.

**Balance risks** (and what was measured, section 23): free early casualties make throwing pieces cheaper; the victory's
+2 lifts every floor's opening sanity; the Listeners' cap removes their bite where several stand; distinct counting
helps the Order's Raise above the rest. Each is one lever in `C.SANITY_FOUNDATION`.

**Testing.** `test/occult-sanity.test.js` (19 tests); the whole suite; the flag-off identity (48 matched descents equal
to the commit before, the eight expeditions, with standard rules and with every other flag); the accounts reconcile
(start plus every change recorded equals the end, 80 descents); the matched-seed sweep with every flag on
(section 23.3, `tools/playbot/sanity-sweep.js`).

## 4. The milestones after (not begun; each waits for approval)

2. Supernatural army construction: targeted mutation drafts, the Changed widened, the Reading Room's stock, access
   while Shaken and Broken, the reward economy, the first new mutations.
3. Mutation builds: synergy relics and lore, more mutations, inheritance, mutation-earned actions.
4. Ritual progression: new rites, developed and forbidden variants, rite lore, the Order's Tide-Book kept unique.
5. Pacts and mental-state builds: more pacts, acquired high- and low-sanity benefits, sanity economics.
6. Integration and the power payoff.
