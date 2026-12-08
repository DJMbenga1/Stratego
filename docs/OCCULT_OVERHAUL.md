# The occult overhaul: sanity, rites, mutations and occult progression

The owner's brief of 7 December 2026 ("Revised sanity, rites, mutations and occult progression overhaul", 30 sections)
asks for three supernatural pillars beside the military game (Transformation: mutations; Intervention: rites;
Commitment: lore and pacts), sanity as a second currency, and seven milestones (0 to 6), each stopped for the owner's
approval. This file is the audit of the game against the brief, the plan and the status of each milestone. The sanity
rules themselves are written in `docs/SANITY.md` (Milestone 1: section 23).

**Status.** Milestone 0 verified (no code needed). Milestone 1 built, measured with every flag on, approved and folded
into the game with no flag. Milestones 2 and 3 built into the game (sections 4 and 5). The owner approved the rest (7 Dec 2026: "I trust you. Go with your gut on decisions, we
just want the game to be fun, and want these new systems to be interesting decisions for players. With those decisions,
push as you finish and implement everything in the original message"), each built straight into the game ("I don't
want flags, I want every change to just go straight into the main game without a way to turn it off"; the existing
flags are the game's default) and pushed to `main` as it finishes.

## 1. What the game already does (the audit)

Each line: the brief's section, what already accomplishes it, and the milestone that would extend it.

| Brief | Already in the game | Gap | Milestone |
|---|---|---|---|
| 1. Three pillars | Transformation: 4 mutations (Gills, Many-jointed, Lidless, Pale Hunger) bought for a named soldier in the Reading Room (`C.MUTATIONS`, `gainMutation`), the Changed (a recruit with a rare ability and a mutation, 12 sanity), the Order's tide-marks, the Well's mutation offers. Intervention: 9 rites (`C.RITES`), bought into the ritebook and read once a fight (`readRite`), three of them already earned actions through the grant system (The Hastened Step, The Drawn Blade, The Opened Eye). Commitment: 3 lore (cut the limit for good), 3 pacts (upkeep at each stair, a break Marks your strongest), 8 bargains (this floor's master). | Few items in each pillar; no persistent rite progression; no mutation synergies | 2 to 5 |
| 2. Preserve the game | The existing flags are the game's default; the overhaul's rules have none (the owner's decision); no faction mechanic is simplified | none | all |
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

## 3. Milestone 1: the sanity foundation (built; in the game)

The plan, as built. The rules are in `docs/SANITY.md` section 23; the measurements are there too.

**Affected files.** `js/run.js` (the accounts, the casualty book, the classified call sites, the rules in
`houseDrains`, `applyRevealCosts` and `endFight`), `js/content.js` (`routLines`, `routOf`, `listenerCharge`, `routedBy`,
the numbers in `C.SANITY`), `js/ui.js` (How to play, Fight rules, the tips and the army column),
`tools/playbot/sim.js` (read-only telemetry), `tools/playbot/sanity-sweep.js`, `test/occult-sanity.test.js` (new),
`package.json`.

**Architecture reused.** The one purse (`sanity()`; `sanityParts` pays several classes as one change, so the Laughing
Saint, the Three-Hand Confession and the Well see one change as before); the engine's casualty list
(`ev.casualties`) and fall causes; `turnEnd` and the side's turn count (`s.moves`) for "once a turn"; the fight's
run-side records (`f.fellUnits`, `f.down`). No second sanity system.

**Balance risks** (and what was measured, section 23): free early casualties make throwing pieces cheaper; the victory's
+2 lifts every floor's opening sanity; the Listeners' cap removes their bite where several stand; distinct counting
helps the Order's Raise above the rest. Each is one number in `C.SANITY`.

**Testing.** `test/occult-sanity.test.js` (18 tests); the whole suite; while it was a flag, the flag-off identity (48
matched descents equal to the commit before); the accounts reconcile
(start plus every change recorded equals the end, 80 descents); the matched-seed sweep with every flag on
(section 23.3, `tools/playbot/sanity-sweep.js`).

**Decisions** (the owner left them to judgment): every won fight but the last master returns 2; a repeated fall pays the
surcharge already reached; a small army that loses three quarters of its field has routed; the Listeners' cap stays and
the once-a-turn variant is dropped; the Well counts net spending; the Quiet Mind stops waiving a mutation's grief
(Milestone 4).

## 4. Milestone 2: supernatural army construction (built; in the game)

**The new mutations** (`C.MUTATIONS`, the brief's first group of eight; `js/occult.js` and the engine's hooks). Every
one is a change of the flesh: never offered to one of the Works' machines (the four old mutations keep their rule, any
mover), one copy only (a second adds nothing), with its power and its drawback printed together and a 12x12 icon of its
own (`js/art-icons.js`).

| Mutation | Power | Drawback | Where |
| --- | --- | --- | --- |
| Phase Flesh | steps through one of its side's movers beside it to the square beyond, as one step | no friend beside it lifts its rank (support, flanking, the counts) | `rawMoves`, the counts |
| Predatory Limbs | once a turn, after its attack destroys a horror, one step more, no attack | never draws back | `occultFlesh`, the draw-back rules |
| Second Heart | the first fall in a fight stands it up on its back row (after Hollow Return) | that first fall costs 2 sanity more | `secondHeart` |
| The Long Arm | attacks a horror two squares away in a line over one empty square; a win takes its square | never fields on the back row | `rawMoves`, the lineup |
| Stone Bones | defends one rank higher | after a turn it moves it rests through the next; an extra move never stirs it | the counts, `boneRests` |
| The Second Arm | once a fight, after it wins an attack, an attack on a horror beside it | 2 sanity, paid when taken | `occultFlesh`, the run |
| The Unblinking | once a turn, a Recon that teaches the first thing of a hidden horror keeps a Recon for another | 1 sanity a kept Recon, paid when drawn | `Engine.afterRecon`, the run |
| The Brood Within | the host's first fall leaves a shown 2 of the brood beside it, for that fight only | its falls cost 2 sanity more | `broodWithin` |

Gut calls: the brood is a 2 (a runner), not a 1 (an assassin or a martyr is too strong for free); Phase Flesh and
Stone Bones cannot share a body; the Unblinking needs a look that teaches something (no pencil mark yet), never at the
same horror twice; a price is offered only while the purse holds it and one more (`Engine.occultPurse`, the real game
alone: the horrors' views and search never see the purse).

**Targeted mutation drafts.** A mutation shelf is a draft of two mutations (three while Lucid) that some soldier of the
roster can take, bench and reserve included. You choose the mutation, then the soldier (`buyReading(run, i, { id, uid
})`); the recipient is checked again at purchase (`C.mutationFits`: a mover, flesh for the new eight, not held, nothing
it excludes); the price is the mutation's (`C.MUTATIONS[id].price`, 10 or 12, 2 more from Floor IV) and is paid once.
The draft lives on the shelf (saved with the run): reopening redraws nothing, a paid reroll draws another. Cutting a
mutation at a rest site is unchanged.

**The Changed.** A Changed shelf is a draft of two recruits (three while Lucid), each a role of flesh (assassin, runner,
seer, martyr, sapper, major, colonel, captain, rarely a warlord; never a Works machine) with one learned ability of tier
2 or 3 and one mutation, and more of both as the descent deepens (a second mutation 8% on Floor I, 12 points more a
floor; a third from Floor IV; a second ability 6%, 10 points a floor, 20 more while Lucid). Price (`C.changedPrice`):
7.5 + 1.5 a printed rank + 3 a mutation past the first + 2 an ability past the first, rounded (a rank 1 with one of
each 9, a 3 12, a 5 15), 2 more from Floor IV. The Last Page shuts the shelf.

**The Reading Rooms.** Half the rooms on a map are plain; half lean one way (`C.READING_ROOMS`, seeded by the room,
named on the map and in its tip): the Anatomist's Chamber (mutations and the Changed), the Forbidden Archive (lore and
rites), the Chained Lectern (two rites) and the Chamber of Bargains (pacts from Floor II, and bargains). One shop, four
leanings: the prices, the rerolls and the Witness Page are the Reading Room's.

| State | Shelves |
| --- | --- |
| Lucid, Steady | the room's two (plain: a rite, and a mutation draft or the Changed), and a wildcard of a kind not yet stocked |
| Shaken | a bargain that pays, the room's first, a bargain |
| Broken | a bargain that pays, the room's first |

A shelf that cannot be stocked falls back to its kin. Broken, nothing is free: the progression shelf is bought at its
price once the bargain has paid for it, in the same visit.

**The reward economy.** Under the revised rewards, from Floor II an elite's recruits hold one of the Changed two times
in five, a master's three in five, taken for its sanity price (`changedSpoil`, its own seed; the classic rewards keep
their cards).

**Tests.** `test/occult-mutations.test.js` (20 tests); `test/reading.test.js` (the Broken shop now keeps a progression
shelf).

## 5. Milestone 3: mutation builds (built; in the game)

**Ten more mutations** (`C.MUTATIONS`, the brief's second group; `js/occult.js`, the engine's hooks and the run's
ledger). Flesh only, one copy each, power and drawback printed together, a 12x12 icon each.

| Mutation | Power | Drawback | Price |
| --- | --- | --- | --- |
| Borrowed Skin | once a fight, after its attack destroys a horror that moves, it is hidden again wearing that horror's rank | the disguise torn off (any reveal, a fight) costs 2 sanity | 10 |
| Echo Flesh | its first fall in a fight tells whether each hidden horror around it outranks it, and the nearest soldier within 2 keeps a Recon | its fall costs 1 sanity more | 10 |
| Rooted Flesh | after a turn of yours in which it did not move, it defends one rank higher until it moves | nothing but its own move shifts it; it takes no extra move but an attack | 10 |
| The Unseen Mouth | once a fight, its attack destroying an identified horror of rank 5 or higher recovers 3 sanity | starts every fight face up | 10 |
| Impossible Anatomy | only a higher rank destroys it: a 1 striking first, the Giant-killer and the Dynamite fail (a tie is a tie) | its fall costs 3 sanity more; rank 4 or higher only | 12 |
| Borrowed Limbs | after its first move of a fight that is not an attack, one step more, no attack | that step shows it | 10 |
| Empty Flesh | once a fight, shown by the horrors or the house, it keeps a free step for this turn or your next | it never wears a disguise | 10 |
| The Deathless | once a fight, stood up again by anything of yours, it keeps a move that may attack (3 sanity to draw) | it never rises by itself; its fall costs 1 sanity more | 12 |
| The Hollow Carapace | the first trap in a fight that would destroy it leaves it standing where it stood (the trap stands) | attacks one rank lower | 10 |
| The Joined Flesh | fights one rank higher beside another mutated soldier of yours | one rank lower with none beside it | 10 |

**Exclusions** (`C.mutationFits`, read both ways): Borrowed Skin and Empty Flesh; Rooted Flesh with Borrowed Limbs
and with Predatory Limbs; Phase Flesh and Stone Bones (Milestone 2).

**Precedence** (the brief's section 10, each one tested in `test/occult-builds.test.js`):

- *Gills and the draw-backs; Predatory Limbs and Wary.* The drawback wins: neither draws back, from Wary, a lantern
  or any relic. The Hollow Carapace is not a draw-back (the piece stays where it stood), so Gills does not stop it.
- *Many-jointed and Fleet.* Fleet's runs stay straight; the diagonal is one square, the Many-jointed piece's own.
- *Lidless and Pale Hunger.* Pale Hunger shows the piece at the start (a cause Lidless lets through), and it feeds
  once a fight on each horror (`run.fight.fed`): hiding a horror and showing it again feeds nothing more.
- *Empty Flesh and disguises.* It never wears one: a mask, the Borrowed Skin or a relic's disguise passes it by.
  Shown at the start, or by its own Pale Hunger, it keeps no step.
- *Stone Bones and extra moves.* The rest holds against an extra move. An extra locked to the resting piece no
  longer waives the rest for the others (a bug found and fixed here).
- *Rooted Flesh and forced moves.* Swaps and shifts pass it by, and so does a kept step; the Perfect Specimen's move
  and any non-attacking extra cannot stir it. A master's Moving Day ordeal still swaps it: the ordeal is the floor's rule
  over every piece.
- *Second Heart and the Twice-Signed Certificate; the Deathless and risings.* Each stands it up once a fight; the
  Deathless keeps its move once a fight, whichever rising came, and never rises by itself.
- *Impossible Anatomy and the exceptions.* The assassin, the Giant-killer and the Dynamite all fail against it; a
  higher rank, a tie and a trap (but the Hollow Carapace) are what they were.
- *The Long Arm and traps.* Its reach is no way past a trap's rules: an attack on a trap two squares away is an
  attack on a trap.
- *The Brood Within and the reserve.* The brood is a reinforcement: where the Barracks Door is shut none crawls out.
  It is a piece of the fight, never of the roster, and leaves with the fight.

**The four old mutations** (the brief's section 8) were revised in pass 2 of the action economy, and those versions
are the game's (`js/expansions.js`, docs/ACTION_ECONOMY.md section 12): Gills steps on from the water once a fight,
Many-jointed strikes diagonally once a fight, Lidless keeps a Recon once a fight beside a hidden horror, and Pale Hunger
steps and attacks once a fight after destroying a hidden horror. Their printed drawbacks stand.

**Stacking** (the brief's section 10). Every mutation is binary: one copy, the Copying Press and the Twin Glass never
double one, and no drawback is lifted by a relic. A soldier may hold as many different mutations as fit (no cap). The
standard grief is one surcharge for a mutated soldier, whatever it holds; a mutation's own grief (Echo Flesh 1,
Impossible Anatomy 3, the Deathless 1, Second Heart 2, the Brood 2) is added on top.

**The flesh relics** (`C.RELICS`, no flag; each stacks by adding):

| Relic | Rarity | What it does |
| --- | --- | --- |
| The Flesh Catalogue | uncommon, 85 | each mutation 2 sanity less in the Reading Room, never under 4 (never one already under 4) |
| The Anatomist's Notes | rare, 120, Floor II | every three mutations the descent's soldiers take: a draft of three, one free for a soldier; one a floor a copy, the rest wait |
| The Black Anatomy | rare, 120, Floor II | a soldier attacks one rank higher for every two mutations it holds (no cap) |
| The Flesh Remembers | rare, 120, Floor II | the first soldier recruited each floor may take a mutation another soldier holds (who keeps it) |
| The Mindless Host | uncommon, 85 | a mutated soldier's fall: the standard grief 1 less (never a mutation's own, nor the toll, the Listeners or a rout) |
| The Perfect Specimen | rare, 120, Floor III | each soldier with four mutations or more keeps a move each fight, without attacking |

The Notes count a soldier-and-mutation pair once (`run.anatomy.taken`), so cutting a mutation and taking it again
counts nothing; the army a descent starts with and the Notes' own gifts never count. The Flesh Remembers counts the
first recruit of a floor when it comes, so dismissing and recruiting again gives nothing more. Both wait on the map
("The flesh waits", `run.boons`): choose the mutation, then the soldier, or leave it. The Black Anatomy, the Flesh
Remembers, the Mindless Host and the Perfect Specimen are offered only to an army with a mutation (`needs: mutations`).

**An Unnatural Lineage** (lore, 6 most sanity): the Changed come with one more mutation that fits them, at no price
(it adds nothing to their recruiting price; its drawback stands).

**Tests.** `test/occult-builds.test.js` (27 tests): every new mutation, the relics, the lore, and the brief's twelve
interactions. The playtest bot takes the boons (`tools/playbot/sim.js`).

## 6. The milestones after

4. Ritual progression: new rites, developed and forbidden variants, rite lore, the Order's Tide-Book kept unique.
5. Pacts and mental-state builds: more pacts, acquired high- and low-sanity benefits, sanity economics.
6. Integration and the power payoff.
