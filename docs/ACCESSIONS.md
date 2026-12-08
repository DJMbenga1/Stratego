# The Register: accessions

The owner, 8 December 2026: "We can add the unlock system for future use but I want everything unlocked for me right
now." The audit that proposed it is `docs/UNLOCKS_AUDIT.md` (sections 4 and 5).

## 1. What it is

An **accession** is a card of the game (a relic, a rite, a mutation, a pact, a page of lore, an event, an expedition's
variant, an expedition's gilt badges) that is **sealed** until its **deed** is done once, in any descent, won or lost.
Sealed, it is in no pool: a descent never deals it. Once accessioned it may be dealt in every descent from then on, held,
stacked and doubled like any other card. Nothing already in the game is sealed: a player with nothing accessioned plays
exactly the game there was before the register.

The title screen's **The Register** lists every entry by family: its name once open, and its deed while sealed. A deed
is a goal ("Slay the Curator."), never advice. The end card names what a descent accessioned.

**Everything is open for the owner now.** `ALL_ACCESSIONS_OPEN` (js/ui.js) deals every accession whatever the meta
holds, as `ALL_EXPEDITIONS_OPEN` opens every expedition; the register still records each deed, so turning the switch
off later keeps what was earned. The bots deal every accession too (`tools/playbot/batch.js`, `--unlocks none` for a new
player's pools); the tests deal none unless a test names them (`Run.newRun({ unlocks: 'all' })`), so every recorded seed
plays as before.

## 2. How it plugs in

| Piece | Where |
|---|---|
| The register: each entry's family, record id, deed words and test (`done(d)`) | `C.ACCESSIONS` (js/content.js) |
| The record an entry seals, and its key on the record (`rec.unlock`) | `C.accessionRecord`, set at load |
| A descent's deeds, kept as they happen | `run.deeds` (`Run.deed`, `Run.deedMax`, `Run.deedsOf`) |
| A fight's deeds, kept on the fight until it ends | `run.fight.deeds` (`Run.noteDeeds` after each move and action, `Run.endDeeds` as it ends) |
| The seals the meta holds (each expedition's best won Terror), read as deeds | `Run.sealDeeds` (`seal:<id>`, `seal:any`) |
| What a finished descent opens, won or lost | `Run.metaAfterEnd` → `meta.accessions`, `meta.lastAccessioned` |
| What a descent may be dealt | `run.unlocks` ('all', or the meta's map), read by `Run.unlockOpen` and `Run.openIds` in every draw: relics (`relicOpen`), abilities (`earnable`), rites, mutations, the Changed, lore, pacts, bargains (the Reading Room's shelves and every other draw over those tables), events (`eventPool`) |

## 3. The deeds

A deed is a key in `run.deeds`, counted (`n` times in one descent) or kept as a best (`deedMax`).

| Deed | Kept when |
|---|---|
| `slay:<master>` | a master's fight is won |
| `winBy:breach`, `winBy:rout` | a fight is won by the Breach, or by their rout |
| `breachTen` | won by the Breach by your tenth turn |
| `oneStruckSeven` | won, and a 1 of yours struck down their 7 in it |
| `trapTookOne` | won, and one of their 1s fell to a trap of yours in it |
| `probedFell` | won, and a horror you Probed fell in it |
| `unseenFive` | won with five of your pieces (not the Volume) never shown |
| `allShown` | won with every soldier you fielded shown or fallen |
| `fiveFellWon` | won with five of your pieces fallen |
| `familyWin` | won under Family Likeness |
| `houseEight` | won after the house (the stare, the Eyes) took 8 sanity or more in it |
| `shelvesTwice` | won after the Shifting Shelves changed twice |
| `swapsThree` | won after three tactical swaps of yours |
| `earnedTurn` | won after three earned actions of yours in one turn (moves under a grant, kept actions taken) |
| `eliteWon`, `eliteFloors` | an elite won; the most floors of one descent with an elite won |
| `wokeSlain`, `masterGlass`, `signatureMaster` | a master slain after it woke; under the Looking-Glass or the Turning Glass; in a fight in which you used your signature |
| `manuscript` | the Forbidden Manuscript read in a fight, won or lost |
| `heroic` | a Heroic Defence: one of yours of lower printed rank holds against a horror that attacked it |
| `stroke` | two or more horrors fall to one move or action of yours |
| `ambushThree` | a third ambush in one fight |
| `steadyStart` | a fight begun Steady |
| `quartermaster`, `rested`, `rareRoom` | the Quartermaster visited; a rest site; a rare room met |
| `hauntsDeep` | Floor IV reached carrying three Haunts |
| `bargains` | a Reading Room bargain struck |

The seals: `seal:<expedition>` is that expedition's best won Terror (−1 for none), `seal:any` the best of all. An
expedition's variant opens at its Terror 3 seal, its own event (the three that had none) at Terror 1, its gilt badges and
a page of its lore at Terror 5; the Hunter's Covenant at any Terror 1 seal.

## 4. The entries

`C.ACCESSIONS` is the list, with each deed's words; `docs/UNLOCKS_AUDIT.md` section 5 gives each card's design and the
feature it uses. In short: twelve masters' trophies (one for each master slain), three ways to win, two for the
battlefield conditions, four on events and actions, four feats, four new mutations, six for the descent, nine for
sanity, pacts and lore, then each expedition's variant, its event (the Grand Army, the Burglars, the Works) and its gilt
badges.

## 5. Rules for a new accession

- It is a card like any other: it declares how its copies stack (`stack`), its rules read counts through
  `Engine.copies` and `Engine.quirkN`, and it is honest (it never makes a note lie).
- Its deed is one of section 3's, or a new key kept by `Run.deed` where the thing happens; the register entry gives
  the words, which are a goal, never advice.
- Its record is in its own table; the register sets `rec.unlock`, and the draws do the rest.
- `test/unlocks.test.js` checks the register; the card's own rules are tested with the rest of its family.

## 6. What is built

| Batch | Cards | Where |
|---|---|---|
| B | The Curator's Shelf-Mark, the Watchman's Lamp, the Restorer's Thread, the Follower's Glass, the Moth-Mother's Wick, the Mourning Ring; the Trespass Warrant, the Broken Colours; the Stack Key, the Copyist's Gloves; the Sealed Muster-Roll, the Sounding Cane, the Warded Tome; the Medal for Gallantry, the Reaper's Ledger, the Parley Flag; the Quartermaster's Chit, the Bell-Rope, the Gambler's Rosary, the Burial Club Card; the Hearth-Stone, the Plumb-Line; the Grammar of Waking and the Book of Exchanges (lore); the Hunter's Covenant, the Night-Sexton's Bargain, the Wanderer's Oath and the Marshal Below (pacts); the Hand of Glory and its bargain, Take the bound thing | `js/accessions.js` (the fight), `js/run.js` (the descent), `test/accessions-b.test.js` |

Notes on batch B:

- The Shelf-Mark, the Lamp and the Follower's Glass are paid as the Dig's artefacts are (`Run.ARTEFACT_PRICE`: 5, 4
  and 3 sanity), refused when the price would leave nothing.
- The Follower's Glass keeps the horror that moved last on its holder's own memo (a move is seen by both sides; an
  unreadable army shows no id of it), so the views are unchanged.
- The Mourning Ring owes a look as a heavy change of sanity happens (`run.fight.griefOwed`) and pays it as the event
  closes (`mourn`, beside the Mourner's grief), on the fight's own dice.
- A cursed relic is never dealt (`relicPool`); the Hand of Glory comes only from its bargain, once, and is never sold
  or eaten. Its rule is in the engine's `canReveal`: your pieces are shown by a clash or by your own act on your turn.
- The new pacts' upkeep is paid at the stair, as every pact's is; their `when` says where they pay (`C.PACT_WHEN`:
  an elite, a rest site, an unknown room).
