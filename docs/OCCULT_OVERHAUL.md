# The occult overhaul: sanity, rites, mutations and occult progression

The owner's brief of 7 December 2026 ("Revised sanity, rites, mutations and occult progression overhaul", 30 sections)
asks for three supernatural pillars beside the military game (Transformation: mutations; Intervention: rites;
Commitment: lore and pacts), sanity as a second currency, and seven milestones (0 to 6), each stopped for the owner's
approval. This file is the audit of the game against the brief, the plan and the status of each milestone. The sanity
rules themselves are written in `docs/SANITY.md` (Milestone 1: section 23).

**Status.** Milestone 0 verified (no code needed). Milestone 1 built, measured with every flag on, approved and folded
into the game with no flag. Milestones 2 to 6 built into the game (sections 4 to 8): the overhaul is complete. The owner approved the rest (7 Dec 2026: "I trust you. Go with your gut on decisions, we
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
| Stone Bones | defends one rank higher | after a turn it attacks it rests through the next; an extra move never stirs it (Milestone 6: after a turn it moved, measured too dear) | the counts, `boneRests` |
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
| The Unseen Mouth | each time its attack destroys an identified horror of rank 5 or higher, 3 sanity back (once a fight before the occult audit, docs/OCCULT_AUDIT.md) | starts every fight face up | 10 |
| Impossible Anatomy | only a higher rank destroys it: a 1 striking first, the Giant-killer and the Dynamite fail (a tie is a tie) | its fall costs 3 sanity more; rank 4 or higher only | 12 |
| Borrowed Limbs | after its first move of each turn that is not an attack, one step more, no attack (once a fight before the occult audit) | that step shows it | 10 |
| Empty Flesh | each time it is shown by the horrors or the house, it keeps a tactical action for this turn or your next (a free step once a fight before the occult audit) | it never wears a disguise | 10 |
| The Deathless | once a fight, stood up again by anything of yours, it keeps a move that may attack (3 sanity to draw) | it never rises by itself; its fall costs 1 sanity more | 12 |
| The Hollow Carapace | the first trap in a fight that would destroy it leaves it standing where it stood (the trap stands) | attacks one rank lower | 10 |
| The Joined Flesh | fights one rank higher beside another mutated soldier of yours | one rank lower with none beside it | 10 |
| The Many Names | for your tactics that name a rank, it is every rank: it sets each off and may take each one's action (phase 6b of docs/ENGINE_REWORK.md) | none: its price | 12 |

The Register (docs/ACCESSIONS.md, batch D) adds four more, each sealed until its deed:

| Mutation | Power | Drawback | Price |
| --- | --- | --- | --- |
| The Taken Mantle | its attack destroying a horror that moves and outranks it takes that rank for the fight | its fall costs 2 sanity more | 12 |
| The Mirrored Flesh | its first attack on a horror that moves is fought at its rank turned (8 less its rank) | one rank lower for the rest of the fight | 10 |
| The Glass Skin | beating a horror that moves shows the hidden horrors of that rank beside it | starts every fight face up | 10 |
| The Many Mouths | its winning attack also fells the highest shown lower horror beside it that moves | never draws back; its fall costs 2 sanity more | 12 |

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

## 6. Milestone 4: ritual progression (built; in the game)

Rites become a progression: nineteen new rites in three grades, developed forms of the six first rites, a
classification every rite prints, and ten pages of rite lore. The rules are in `js/rites.js` (what each new rite does,
`Engine.RITE_DEFS`; the forms' hooks; the rules that resolve a rite later in a fight), the printed lines in
`js/content.js` (`RITES`, `RITE_FORMS`, `RITE_CLASS`), and the run's side (forms kept, prices, the lore) in `js/run.js`.

**Every reading is one of the fight's readings.** A rite is a free action (V) and spends one of the fight's readings
(`mods.rite`, one a fight and one more a copy of the Unburnt Margin). What a rite keeps goes to the kept actions (the
bank, drawn with J) or is armed as an extra move at once; a kept action never reads another rite, so the readings are
never bypassed (tested).

**The grades.** Ordinary rites are on the shelves from Floor I, developed rites from Floor II and forbidden rites
from Floor III (`C.RITES[id].floorMin`, read by the Reading Room, the rite drafts and Spring Tide).

| Rite | Grade | Buy / read | What it does |
| --- | --- | --- | --- |
| The Empty Grave | ordinary | 5 / 6 | a fallen soldier stands up again, face down, on your rows (never the Volume, the Vessel or a soldier of the fight only) |
| The Borrowed Step | ordinary | 3 / 4 | a piece and every other of its rank on the board each keep a maneuver (grown in phase 6b of docs/ENGINE_REWORK.md) |
| The Unwritten Rank | ordinary | 3 / 4 | a soldier's next attack is fought two ranks higher |
| The Borrowed Face | ordinary | 3 / 4 | a shown soldier is hidden again; the horrors forget their marks of it |
| The Severed Thread | ordinary | 2 / 2 | two soldiers side by side trade squares, free of the turn's move (both seen to move, as any swap) |
| The Witness Below | ordinary | 2 / 3 | name a rank: the next attack on a hidden horror tells you right or wrong; right returns the price and 2 more |
| The Warped Aisle | ordinary | 2 / 3 | once, a soldier steps across one square of water or wall to the empty square beyond (the terrain stays) |
| The Teeth Beneath | ordinary | 3 / 3 | a trap keeps two free steps |
| The Final Offering | developed | 4 / 3 | a soldier given up (its fall paid as any); another's next attack is higher by its rank |
| The Summoning | developed | 4 / 5 | a soldier of the roster not in the fight enters face down on the back row (an entry: the Barracks Door shuts it out) |
| The Stolen Second | developed | 5 / 5 | a piece keeps three tactical actions (two in phase 6b, three in the occult audit, docs/OCCULT_AUDIT.md) |
| The Echoed Order | developed | 5 / 5 | name a tactic you hold: this turn each action it gives is given twice; read again on it, once more (phase 6b) |
| The Unfinished Gesture | developed | 4 / 4 | when the soldier's next attack wins, it may attack again at once, and goes on while it wins (the occult audit) |
| The Borrowed Eye | developed | 4 / 4 | a soldier keeps three Recons, each at a different horror (two before the occult audit) |
| The Procession of the Dead | developed | 4 / 4 | this turn, each soldier that stands up again keeps a tactical action for the turn (a free step before the occult audit) |
| The Circle of Ash | developed | 4 / 5 | a soldier and its friends beside it are warded to the end of your next turn: no 1 striking first destroys one, and no martyr takes one with it |
| The Unholy Muster | forbidden | 8 / 10 | up to three fallen soldiers with a mutation stand up again, the highest first |
| The Hour Without End | forbidden | 7 / 8 | this turn, a move without attacking and an Act, each for any soldier (each one choice for all) |
| The Nameless Pursuit | forbidden | 6 / 6 | a soldier is shown and keeps an Advance: a move, then an attack; for the rest of the fight each horror it destroys by attacking gives it a tactical action (the occult audit) |
| The Unnatural Host | forbidden | 6 / 6 | two shown 1s for this fight only (no roster, no toll, no reward; the Barracks Door shuts them out) |

**The classification** (the brief's section 13; `C.RITES[id].cls`): when it is read (battle or deployment), whether it
waits on an attack, that reading is free and never a baseline action, the action it keeps (Step, Move, Act, Strike,
Recon, Advance, or none), what waits in the fight, what it targets, how long it lasts, and its limit (one of the
fight's readings). The Reading Room's card prints it.

**The forms** (the brief's sections 14 and 15; `C.RITE_FORMS`). The six first rites develop: Inscribed (form 1) and
Forbidden (form 2); the Misplaced Book has only the first.

| Rite | Inscribed | Forbidden |
| --- | --- | --- |
| The True Name | a right name: the surviving attacker moves again at once, no attack | also, each hidden horror that moves beside it where it stands is shown |
| The Cleared Aisle | a sapper keeps a free step for your first turn | that sapper also keeps an attack for later |
| The Misplaced Book | the strongest soldier beside the Volume's new square keeps a free step for this turn | (none yet) |
| The Quiet Mind | the rout and the Listeners charge 1 less, once a fight | one mutation's grief also forgiven, once a fight |
| The Exchanged Faces | a Recon for any soldier (one choice for all) | each hidden horror beside the shown one is compared with it |
| The Late Hour | when the tide first turns, a free step for any soldier, that turn | the tide waits three losses more instead of two |

A form is a copy's, not the rite's. Another expedition holds an improved copy as `id:form` (`run.riteForms`): the
best copy is read first and spent with its form. The Order's Tide-Book keeps its rites, so it keeps the form it
inscribed (`run.riteTier`); the Reading Room offers the Order a rite it holds only to inscribe it one form higher, and
a rite draft (below) inscribes a held rite one form higher. The Order stays the only expedition that keeps its rites.

**The Reading Room's forms.** A rite on a shelf may come Inscribed from Floor II (one in five) and Forbidden from
Floor III (about one in sixteen), each form 3 and 6 sanity dearer (`C.RITE_FORM_PRICE`). The form is chosen on its own
seed, so the shelf's draw is what it was.

**The rite lore** (each stacks by adding; the limit is what it costs off most sanity):

| Lore | Limit | What it does |
| --- | --- | --- |
| The First Language | 5 | each rite 1 sanity less to read a copy, never under 1 |
| The Endless Verse | 6 | every third reading of the descent, a rite draft (three, one free); one a floor a copy, the rest wait |
| The Bound Testament | 4 | the Reading Room's forms come more often (Inscribed +20%, Forbidden +10% a copy) |
| The Hollow Scripture | 4 | after a reading, the next mutated soldier of yours to fight (attack or defence) is a rank higher a copy |
| The Heretic's Gospel | 5 | each master beaten, a rite draft a copy |
| The Book of Returning | 4 | a soldier a rite stood up costs 2 a copy less at its next fall (its toll and grief; never the rout or the Listeners) |
| The Final Chapter | 7 | once a fight a copy, the third reading on is read a form higher; a rite with none returns 2 sanity |
| The Doctrine of the Open Vein | 5 | once a fight a copy, a payment of your own will (a spend or a rite read: Raise, Steel, a seizing, a reading; never a toll or a loss) of 5 or more at once in battle keeps a move without attacking or a Recon for a mutated soldier (one choice) |
| The Book of the Unchanged | 4 | once a fight, a soldier with no mutation destroying a horror returns 2 a copy |
| The Geometry of Teeth | 4 | once a fight a copy, a trap that destroys a horror (or its wire) keeps a free step; offered only to an army with traps |

A rite draft waits on the map with the flesh's boons ("The book waits", `run.boons`): take one of three rites, or
leave it. The playtest bot takes the first.

**Decisions made here** (the owner's "go with your gut"): the Hollow Scripture applies to the next mutated soldier to
fight, so the player chooses it by play; the Final Chapter lifts a form where one exists and otherwise refunds 2; the
Unnatural Host's 1s are shown and temporary, so they are a tempo play and never an army; the Circle of Ash wards
against the two exceptions to rank (the 1's strike and the martyr), never against a higher rank; the Borrowed Step is
a full move and the Hastened Step (pass 2) one square. The Misplaced Book's Forbidden form is left for later: no
second form of it was good enough to print.

**Tests.** `test/occult-rites.test.js` (38 tests): every new rite, every form, the classification, the lore, the
reading limit against kept actions, the True Name never inherited by an extra attack, the Witness's refund, the
Circle of Ash, the Summoning and the Barracks Door, the Reading Room's forms and prices, the Order's inscription, and
the drafts.

## 7. Milestone 5: pacts and mental-state builds (built; in the game)

Pacts become long commitments, and a state of mind becomes something to build on. The pacts and lore are printed in
`js/content.js` (`PACTS`, `PACT_WHEN`, `LORE`), the seven relics in `RELICS`; what happens in the fight is in
`js/minds.js` (ranks and the Ordered Mind), what happens around it in `js/run.js`.

**When a pact pays** (`C.PACTS[id].when`, printed on its card and its seal): from the next fight, after each master
you defeat, from the next floor down, or in every Reading Room. Nothing is paid as a pact is signed, so signing,
renouncing and signing again gives nothing. The upkeep is paid at every stair (the pact stair, as before); a pact
broken or unpaid marks your strongest soldier, as before, and pays nothing more. A floor's gifts go only to the pacts
kept at its stair. No gift comes after the last master (the descent is over). Copies stack by adding. A pact is
offered only where it could pay (`needs`: the Hollow Throne mutations, the Borrowed Hourglass rites, the Circle Below
traps). Pacts open from Floor II, as before.

| Pact | Upkeep | When | What it does |
| --- | --- | --- | --- |
| The Endless Muster | 4 | after a master | a recruit draft of three (one free), waiting on the map |
| The Choir Below | 3 | a new floor | a rite draft (one of three, free), waiting on the map |
| The Flesh Covenant | 5 | after a master | a mutation draft (choose the mutation, then the soldier); it counts as acquired (the Anatomist's Notes read it) |
| The Nameless Legion | 4 | Reading Rooms | the Changed more often: the core shelf is a mutation draft half as often a copy, the wild shelf the Changed as often more, and a draft of the Changed one recruit larger a copy |
| The Borrowed Regiment | 3 | each fight | one of the Changed for the fight: a 1, 2 or 3 of the Changed roles with one mutation, face down on your rows where there is room (never the roster, no toll, no reward; the Barracks Door shuts it out) |
| The Hollow Throne | 5 | each fight | your officers (printed rank 4 and up) with a mutation fight a rank higher, attack and defence |
| The Debt of Blood | 4 | each fight | a raising more, after the expedition's own, for 3 sanity (the Raise's own price is 6) |
| The Unseen Patron | 6 | after a master | a relic draft of three (one free), waiting on the map |
| The Borrowed Hourglass | 4 | each fight | a rite reading more (the reading's price, the book and the Order's rules unchanged) |
| The Circle Below | 3 | each fight | your trap nearest the horrors keeps a free step as the fight begins |
| The Last Covenant | 5 | a new floor | a mutation lent to a soldier of yours for the floor (`u.lent`): its flaw too, never an acquisition, never inherited, taken back at the next floor; unclaimed, it lapses with its floor |

The three first pacts keep their rules. The Long Table's place is a real place against the horrors' preset hosts
(their composition never reads your field), a reinforcement where the board is full. Borrowed Hours delays only the
tide (`tideDelay`): the stalemate's own pressure is untouched.

**The minds.** Each effect says when it reads the mind: as the fight is set up, as an attack is fought (live, from the
purse the fight sees, `s.sanity`), as a move ends, as sanity is paid, or as the fight ends. Each once-a-fight benefit
is counted, so healing and spending again never refreshes it. The thresholds are the game's: Lucid at three quarters
and at least 24, Shaken under a quarter, Broken at 0; "under half" is its own line. Broken keeps its consequences.

| For | Item | Kind | When it reads | What it does |
| --- | --- | --- | --- | --- |
| Lucid | The Clear Flame | lore (limit 4) | the fight's setup | each of your 2s keeps a Recon (one choice) |
| Lucid | The Ordered Mind | rare relic, Floor II | after the move | an officer's first won attack each fight keeps an Act for a friend beside it (one choice) |
| Lucid | The Physician's Lantern | uncommon relic | the fight's end | when the roll call pays, 2 more |
| Shaken | The Whispering Dark | uncommon relic (mutations) | any change, in battle | the first time a fight is under half, your mutated soldiers keep a move without attacking (one choice) |
| Shaken | The Broken Seal | rare relic, Floor II (mutations) | as the attack is fought | Shaken or Broken: a mutated soldier attacks a rank higher |
| Shaken | The Last Thought | lore (limit 4) | as it is paid | while Shaken, the first payment of your own will each fight returns 2 of it; it still costs at least 1 |
| Shaken | The Edge of Madness | uncommon relic | the fight's end | a win ended under a quarter: 8 more silver |
| Shaken | The Dark Assembly | rare relic, Floor II | the fight's setup | under half: one of the Changed for the fight (as the Borrowed Regiment) |
| Shaken | The Unquiet Champion | rare relic, Floor II (mutations) | as the attack is fought | Shaken or Broken: a soldier of three mutations or more defends two ranks higher |

**The gifts on the map** (`run.boons`) grow: recruits (the Muster), relics (the Patron), a mutation lent for the floor
(the Last Covenant), beside the Notes, the Flesh Remembers and the rite drafts. The box says "Gifts wait" when they are
mixed. The playtest bot takes a recruit of the highest rank and the first of a draft.

**Decisions made here** (the owner's "go with your gut"): the Last Thought returns 2 after the payment rather than
lowering a price beforehand, so it reads every payment of your own will alike (a Raise, Steel, a seizing, a reading)
and the Open Vein reads what was paid after it; the Circle Below's trap is the one nearest the horrors, the first to
matter; the Debt of Blood gives any expedition a raising, so the Raise is no longer the Order's and the Works' alone,
at a price; the Hollow Throne reads the printed rank, so a promoted 3 is an officer and a disguised 4 is not less one.

**Tests.** `test/occult-minds.test.js` (21 tests): the catalogue (upkeep, when, seals, stacking), each mind rule in a
built position (in and out of its state, in attack and defence), the fight's start (the Changed of a fight, the Clear
Flame, the Circle Below, the Whispering Dark never refreshed), the Last Thought, the Debt's price (each Raise charged
the price it showed as it was asked), the Hourglass,
the Lantern and the Edge, the master's and the floor's gifts, nothing after the last master, the lent mutation never
an acquisition and taken back, a broken pact still marking, the Nameless Legion's shelves, and every gift on the map
kept through a save (a save had dropped the rite, recruit, relic and covenant gifts and the lent list: fixed).

## 8. Milestone 6: integration and the power payoff (built; in the game)

The occult systems together: the horrors' independence proved, the expeditions' own integrations, the feedback a
descent gives about what it built, and the Battle Laboratory's occult builds.

**The horrors never read your occult.** `test/occult-integration.test.js` deals the same fight twice for every
expedition, at a fight, an elite and a master, on Floors I and III: once with an ordinary army and once with a
mutation on every mover, rites, lore, seven pacts (the Long Table twice), the occult relics and the Twin Glass. The
horrors' host, their mods and where they stand are identical (108 cases). What is explicitly supernatural stays: an
admitted horror that relapses still joins the host outside its budget (`test/reading.test.js`), and the Borrowed
Regiment, the Dark Assembly and the Unnatural Host still raise the Changed on your side only.

**The expeditions' own.**

| Expedition | What the brief asks | What the game does |
| --- | --- | --- |
| The Grand Army Post | Command actions stay distinct from supernatural ones | Every kept action names its origin in the grant registry (`GRANT_SOURCES[src].origin`: command, relic, rite, mutation, lore, pact), and the hint names its source |
| The Dig | Excavation may turn up forbidden lore, rare rites, mutation drafts, beside the finds | Each find may turn up something more (`C.DIG_FIND`, a quarter of finds, seeded by the fight): a rite draft or the Anatomist's Notes (a mutation draft), free, left on the map with the other gifts. The find is still paid as before. Phase Flesh steps through a friend; the Dig's tunnels and burrows are its own |
| The Burglars' Crew | No unrestricted silver-to-sanity | The inn's price rises with each night (audited, unchanged) |
| The Order of the Quiet Tide | Binding and the Hymn against mutations and kept actions; the tide's due | The Binding now keeps a mutation once and keeps its exclusions (one the keeper holds or cannot take goes with the vessel), and a mutation lent for the floor stays lent, so binding never keeps it (a fix: binding had made the Last Covenant's lent mutation permanent). The Hymn joins two pieces for the fight only; nothing is written back to the army. The tide's due is settled as the fight ends, so no extra action settles it. The Tide-Book stays the only reusable book |
| The Ratcatcher's Kennel | Supernatural animals; swarm mutations that need no chain of attacks | The dogs (the Kennel's 7, runners and martyrs) take flesh mutations; the Brood Within and the Joined Flesh work standing still |
| The Alienist's Asylum | Relapse kept; Admission against the Changed | Relapse unchanged (outside the host budget); Admission's price audited against the Changed (Milestone 2) |
| The Machinist's Works | Machines never take flesh; occult steps never bypass rest or the train | `C.mutationFits` refuses a flesh mutation on a machine; a kept step reads the soldier's own moves (`Engine.movesFor`), so a resting engine or a piece in a train stays put |
| The Wrenhaven Watch | Supernatural trap steps never sweep a horror; the Guillotine's exception | A trap's kept step goes only to an empty square beside it, never an attack; the Guillotine is untouched |

**Feedback.** Every kept action of the occult (the rites, the minds relics, the Clear Flame, the Circle Below) is in
the grant registry, so the action's hint says what gave it and to whom. Every rule of the occult names itself when it
fires (checked: none is nameless). The Army tab opens with "The occult" (`Run.occultStats`): soldiers changed,
mutations held and taken, the Changed recruited, rites held, inscribed and read, the limit given to lore, pacts and
their upkeep, sanity paid in Reading Rooms and in upkeep, and the kept actions of the occult drawn. A row that is
nothing is left out, and a descent that never touched the occult shows no box. Each bot descent records the same
rows (`out.occult`), and the sanity sweep keeps them.

**The Battle Laboratory's occult builds** (`node tools/playbot/lab.js --occult 1`, `docs/combat-results/LAB-OCCULT.md`).
Each build of the brief's section 22, and six of its hybrids, fights 40 Floor III fights on matched seeds twice: as
the bare army (the same party, the same added units, the same state of mind) and with its parts. The parts are given,
not bought, so the table reads what they do in a fight; what pays between fights (a master's gift, a floor's, the
Reading Room) is not in it, and the Indebted build holds only the pacts that act in a fight. The player is the
playbot with its quick choices (no search): it reads the rites its build lists, first with a target first, and takes a
kept action as soon as one is open, but a kept free step only forward onto a square with no horror beside it.

| Build | Party | Parts | Won plain / built | Turns | Attacks | Occult firings | Kept actions taken | Casualties | Decisions and actions | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fleshLegion | library | 12 | 60% / 65% | 19.7 / 19.5 | 4.0 / 4.4 | 0.0 / 2.1 | 0.0 / 0.2 | 3.6 / 3.6 | 40.4 / 40.5 | 0 |
| forbiddenChoir | order | 11 | 95% / 100% | 14.2 / 14.2 | 2.8 / 2.6 | 0.0 / 2.0 | 0.0 / 1.8 | 2.5 / 2.3 | 28.8 / 35.2 | 0 |
| indebted | grandarmy | 5 | 55% / 53% | 20.4 / 24.1 | 4.0 / 4.3 | 0.0 / 0.1 | 0.0 / 0.0 | 3.3 / 4.5 | 43.0 / 50.7 | 0 |
| lucid | asylum, lucid | 4 | 68% / 57% | 23.2 / 23.3 | 4.4 / 4.2 | 0.0 / 0.0 | 0.0 / 0.5 | 4.0 / 4.1 | 47.8 / 48.7 | 0 |
| madCongregation | asylum, shaken | 8 | 55% / 53% | 21.6 / 21.3 | 4.1 / 4.2 | 0.0 / 1.5 | 0.0 / 1.0 | 4.1 / 3.8 | 45.1 / 46.3 | 0 |
| immortalOfficers | grandarmy, shaken | 8 | 60% / 60% | 18.4 / 19.4 | 3.9 / 4.2 | 0.0 / 0.6 | 0.0 / 0.0 | 3.4 / 2.7 | 38.4 / 39.3 | 0 |
| brood | kennel, shaken | 7 | 78% / 95% | 16.1 / 7.8 | 5.3 / 4.3 | 0.0 / 1.6 | 0.0 / 0.0 | 4.1 / 2.3 | 32.7 / 17.7 | 0 |
| procession | order | 8 | 95% / 78% | 14.2 / 19.3 | 2.8 / 4.2 | 0.0 / 3.4 | 0.0 / 3.4 | 2.5 / 2.9 | 28.8 / 46.9 | 0 |
| minefield | watch | 5 | 60% / 50% | 22.3 / 24.3 | 4.4 / 3.9 | 0.0 / 1.2 | 1.1 / 3.0 | 4.1 / 4.5 | 48.9 / 55.5 | 0 |
| unchanged | grandarmy, lucid | 3 | 60% / 68% | 20.7 / 22.7 | 4.1 / 5.4 | 0.0 / 0.0 | 0.0 / 0.0 | 3.3 / 3.2 | 43.8 / 46.9 | 0 |
| mutatedAssassins | burglars | 6 | 43% / 48% | 14.1 / 15.0 | 4.1 / 4.3 | 0.0 / 2.0 | 0.0 / 1.0 | 4.2 / 4.1 | 28.7 / 33.6 | 0 |
| ritualSwarm | kennel | 6 | 85% / 88% | 16.5 / 15.3 | 5.3 / 5.0 | 0.0 / 1.0 | 0.0 / 1.0 | 4.1 / 3.6 | 33.2 / 34.5 | 0 |
| occultEngineering | works | 5 | 48% / 53% | 17.6 / 16.7 | 3.8 / 3.8 | 0.0 / 1.4 | 1.0 / 1.9 | 3.4 / 3.0 | 39.1 / 39.5 | 0 |
| lucidPurse | grandarmy, lucid | 4 | 57% / 57% | 20.5 / 20.7 | 4.1 / 4.2 | 0.0 / 0.0 | 0.0 / 0.6 | 3.4 / 3.5 | 43.2 / 44.1 | 0 |
| pactOfficers | grandarmy | 5 | 60% / 63% | 21.0 / 19.0 | 4.1 / 4.4 | 0.0 / 0.2 | 0.0 / 0.0 | 3.4 / 3.3 | 44.2 / 38.9 | 0 |
| sacrificialIntel | asylum | 6 | 68% / 65% | 23.5 / 21.1 | 4.4 / 4.2 | 0.0 / 1.2 | 0.0 / 1.6 | 4.0 / 4.0 | 48.4 / 48.8 | 0 |

What the table says, read with its sample (40 fights an arm: a difference under about ten points is noise):

- **The Brood** is the clearest gain (78% to 95%): the Changed of the Dark Assembly and the Borrowed Regiment end
  fights in half the turns.
- **The Immortal Officers and Stone Bones.** The first run had the officers at 40% against 60% bare; taking the
  mutations off one at a time found Stone Bones (33% when it was the only mutation): resting after every move halved
  a soldier's tempo for one rank in defence. It now rests after a turn it attacks. The same army is level with the
  bare army (60%), and Stone Bones alone is at 57%. A few mutated officers with no action engine fight as well as the bare army in these
  hands; what they buy is survival (Second Heart, Impossible Anatomy), which a fight's win rate reads poorly.
- **The Procession on the Order** loses ground (95% to 78%). The Order's Flood leaves a pool where a soldier of yours
  falls, and the first horror to step in drowns; a soldier stood up again takes its pool with it (`dryPools`), and
  each reading's sanity can drop the mind below Lucid, where the flood stops spreading. Standing the dead up trades
  the Order's flood for the soldier: a real choice the Order already makes with its Raise, and one the bot does not
  weigh. The same build on the Grand Army gains (56% to 63% on 32 seeds). The readings' half of this is settled
  below (the owner's decision, 8 Dec 2026).
- **The Living Minefield** (60% to 50%) gives its traps steps the bot spends early; the trap steps never attack, so the build's
  worth is in where a player walks them.
- **Ritual builds** (the Choir, the Ritual Swarm) and **hybrids** sit level with their bare army in a fight; their
  readings are a few kept actions each fight (about two), not a chain.
- The Lucid build (68% to 57%) and the Unchanged (60% to 68%) sit near their bare army: a clear mind pays mostly
  outside the fight (the Reading Room's extra shelf), which the table does not read. The Lucid build's drop is at the
  edge of the sample and worth a second look with a player.

**Late in the descent** (`--floor 5 --seeds 20`, the same bot; a sample of 20, so read only large differences):

| Build | Party | Parts | Won plain / built | Turns | Attacks | Occult firings | Kept actions taken | Casualties | Decisions and actions | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fleshLegion | library | 12 | 50% / 40% | 24.6 / 23.6 | 4.8 / 4.4 | 0.0 / 2.0 | 0.0 / 0.2 | 4.7 / 4.1 | 54.0 / 52.5 | 0 |
| forbiddenChoir | order | 11 | 90% / 70% | 17.8 / 21.8 | 3.0 / 3.6 | 0.0 / 2.0 | 0.0 / 2.0 | 2.5 / 3.5 | 36.2 / 51.5 | 0 |
| indebted | grandarmy | 5 | 45% / 45% | 22.6 / 23.4 | 4.3 / 4.5 | 0.0 / 0.0 | 0.0 / 0.0 | 4.4 / 4.5 | 49.2 / 51.0 | 0 |
| lucid | asylum, lucid | 4 | 30% / 40% | 24.6 / 23.6 | 4.6 / 4.5 | 0.0 / 0.1 | 0.0 / 0.6 | 5.7 / 5.4 | 52.5 / 50.9 | 0 |
| madCongregation | asylum, shaken | 8 | 25% / 30% | 21.3 / 17.7 | 4.4 / 4.5 | 0.0 / 1.3 | 0.0 / 1.0 | 4.9 / 4.8 | 46.1 / 40.6 | 0 |
| immortalOfficers | grandarmy, shaken | 8 | 55% / 50% | 24.8 / 15.0 | 5.5 / 4.3 | 0.0 / 0.4 | 0.0 / 0.0 | 4.7 / 3.4 | 54.2 / 32.1 | 0 |
| brood | kennel, shaken | 7 | 35% / 75% | 21.3 / 14.3 | 5.9 / 5.8 | 0.0 / 1.7 | 0.0 / 0.0 | 5.7 / 4.6 | 47.4 / 32.8 | 0 |
| procession | order | 8 | 90% / 65% | 17.8 / 21.2 | 3.0 / 5.2 | 0.0 / 3.1 | 0.0 / 3.3 | 2.5 / 3.6 | 36.2 / 51.1 | 0 |
| minefield | watch | 5 | 25% / 35% | 23.2 / 25.6 | 3.7 / 4.0 | 0.0 / 1.2 | 0.9 / 2.2 | 5.3 / 5.1 | 53.3 / 59.7 | 0 |
| unchanged | grandarmy, lucid | 3 | 45% / 45% | 22.6 / 22.6 | 4.3 / 4.3 | 0.0 / 0.0 | 0.0 / 0.0 | 4.4 / 4.4 | 49.2 / 49.2 | 0 |
| mutatedAssassins | burglars | 6 | 30% / 20% | 17.2 / 15.7 | 4.3 / 3.8 | 0.0 / 2.0 | 0.0 / 1.0 | 4.7 / 4.9 | 36.5 / 36.7 | 0 |
| ritualSwarm | kennel | 6 | 55% / 55% | 20.3 / 21.1 | 5.6 / 6.2 | 0.0 / 1.0 | 0.0 / 1.0 | 5.5 / 5.8 | 44.9 / 49.5 | 0 |
| occultEngineering | works | 5 | 30% / 20% | 18.4 / 19.8 | 3.4 / 3.7 | 0.0 / 1.3 | 1.0 / 2.0 | 3.6 / 3.8 | 40.9 / 46.3 | 0 |
| lucidPurse | grandarmy, lucid | 4 | 45% / 40% | 22.6 / 24.4 | 4.3 / 4.5 | 0.0 / 0.0 | 0.0 / 0.9 | 4.4 / 4.3 | 49.2 / 52.8 | 0 |
| pactOfficers | grandarmy | 5 | 45% / 60% | 22.6 / 21.9 | 4.3 / 5.0 | 0.0 / 0.3 | 0.0 / 0.0 | 4.4 / 3.6 | 49.2 / 46.4 | 0 |
| sacrificialIntel | asylum | 6 | 30% / 30% | 24.7 / 21.5 | 4.6 / 4.2 | 0.0 / 1.4 | 0.0 / 1.8 | 5.7 / 5.3 | 52.9 / 51.2 | 0 |

The Brood's lead grows (35% to 75%) and the pact officers gain (45% to 60%). The Order's two builds fall further
(90% to 70% and 65%): each reading costs sanity, and the Order's flood spreads only while the mind is Lucid, so the
expedition that is the foremost at rites pays for its readings with its flood. This was the overhaul's main open
balance question; the owner settled it (below).

**Found and fixed while measuring.** A stack overflow: a resting engine (the Works' Walking Engine, the Barnacled)
and a resting Stone Bones soldier each asked whether anything else could move, and asked each other without end.
One test of stillness (`stillNow` in `js/engine.js`) now serves the three rules that rest unless nothing else could
move (the engine, Stone Bones, the Restraint's hold) and the swap; a still piece is never asked. Tested with the case
that overflowed.

A slow bank: the stack sweep's everything fight (every relic held twenty times, so every count saturates at
`Engine.MANY`) ran at about 1.5 seconds a step against an allowance of 32 milliseconds. Bisected to Milestone 3: the
Perfect Specimen kept one bank entry a copy, a million of them, copied on every event. Three sources kept one a copy
(the Perfect Specimen and the Whispering Dark, relics; the Clear Flame, a lore page); each now keeps one counted entry a soldier (`n`, as the
catalog's kept steps do), and a counted group (the Clear Flame's and the Whispering Dark's one choice for all) gives
up a copy from each of its soldiers when one is drawn (`drop` in `js/revisions.js`). What a player holds and draws is
unchanged; the everything fight runs at about 19 milliseconds a step. Tested in `test/occult-builds.test.js`.

**Decisions made here** (the owner's "go with your gut"): the Dig's find turns up something more a quarter of the
time, as a free draft beside the find, never instead of it; the Binding drops a mutation the keeper cannot hold
rather than turning it into another ability (a mutation is flesh, not training); Stone Bones rests after an attack,
not after a move (above); a soldier stood up again still dries its pool, as the Order's card prints (the readings'
cost to the flood was the owner's to settle, below); the lab gives a build its parts free, so it measures the parts
and not their price.

**Tests.** `test/occult-integration.test.js` (7 tests): the horrors' independence (108 cases), the Dig's finds, the
grant registry, the occult statistics and the kept actions they count, the Binding with mutations, and the two still
pieces. `test/occult-mutations.test.js` and `test/occult-builds.test.js`: Stone Bones rests after an attack and walks
after a step.

**What is left for people to judge.** The brief's own word: automated play establishes correctness and balance
indicators, not fun. The table's bot plays the occult plainly (it never weighs the Order's flood against a rising,
walks traps early, reads rites in a fixed order); the builds' real strength is in a player's hands, and in what pays
between fights. Acquisition rates over whole descents were not measured in this pass beyond the bot descents'
statistics; the sanity sweep now records each descent's occult rows for that.

**The Order's readings and its flood (the owner's decision, 8 Dec 2026).** The flood's two lines (half sanity for a
pool, Lucid for spreading) read the purse live, and the Tide-Book's readings are paid from it, so the more the Order
read, the less its flood did. Four answers were tried on matched seeds (smart bot, 100 fights on Floor III and 60 on
Floor V): the readings' price counted toward the flood ("credit"); a soldier stood up again keeps its pool; each reading
spreads the flood once; and the first two together.

| Win rate | Plain Order | Procession | Forbidden Choir |
| --- | --- | --- | --- |
| Floor III, before | 92% | 83% | 95% |
| Floor III, credit | 92% | 89% | 95% |
| Floor V, before | 88% | 65% | 73% |
| Floor V, credit | 88% | 80% | 90% |

Keeping the pool alone moved the Procession little (87% and 68%); spreading on a reading changed nothing (the bot
reads before any pool has stood a turn); credit and kept pools together put the Procession above the plain Order
(97% and 88%). The owner chose credit: **sanity spent on rites this fight still counts toward your flood** (the
Order's card prints it). The flood reads the purse plus what the fight's readings paid and was not given back
(`g.tideCredit`, kept by `tideCredit` in `js/run.js`: a reading adds what the purse gave, after the Gibbering Idol's
refund and the Last Thought's 2 and never below 0; the Final Chapter's 2 and the Witness Below's returned stake take
theirs back later), never above the limit
(`Engine.floodSanity`, `Engine.floodHigh`, `Engine.floodLucid`). Only the flood reads it: the mind itself, the
Reading Room, the Shaken lines and every other rule read the purse as it is. Losses, haunts and the rout lower the
flood as before, and Raise still dries its pool, as printed. The plain Order, which reads no rites in the lab, is
unchanged (92% and 88%); its flood fires as often as before (about 12 a fight), and the Procession's goes from about
5 to 10. Tested in `test/expeditions.test.js` (the two lines, the limit, the horrors' view never carries it) and
`test/occult-rites.test.js` (an Order reading keeps the flood Lucid; a loss lowers it; the Witness Below's and the Final
Chapter's refunds take their share back; the Last Thought's 2 are never counted).

