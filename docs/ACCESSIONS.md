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
| `probedFell` | won, and a horror you Probed, took a Recon of (the Parley Flag's too) or revealed with the Spirit Trumpet fell in it |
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
| `killsOne`, `killsDescent`, `armyMax`, `silverHeld`, `salvageHeld`, `trapKills` | the skins' bests (docs/SKINS.md): one piece's kills, the descent's, the army owned, silver and salvage held, horrors your traps took in one won fight |
| `raised`, `ritesRead`, `dug`, `partsEarned`, `admitted`, `walkingEngine` | the skins' counts: the fallen raised, rites read, finds dug out in won fights, parts earned, horrors admitted, a Walking Engine fitted |
| `cleanMaster`, `fiveFellMaster`, `unseenMaster`, `shakenMaster` | a master slain with none of yours fallen, with five fallen, with five never seen, while Shaken |
| `party:<id>`, `mastersEver`, `winsEver` | set by `Run.metaAfterEnd`: the descent's expedition, the masters slain over every descent (`meta.slain`), the descents won |

The seals: `seal:<expedition>` is that expedition's best won Terror (−1 for none), `seal:any` the best of all. An
expedition's variant opens at its Terror 3 seal, its own event (the three that had none) at Terror 1, its gilt badges and
a page of its lore at Terror 5; the Hunter's Covenant at any Terror 1 seal.

## 4. The entries

`C.ACCESSIONS` is the list, with each deed's words; `docs/UNLOCKS_AUDIT.md` section 5 gives each card's design and the
feature it uses. In short: twelve masters' trophies (one for each master slain), three ways to win, two for the
battlefield conditions, four on events and actions, four feats, four new mutations, six for the descent, nine for
sanity, pacts and lore, then each expedition's variant, its event (the Grand Army, the Burglars, the Works) and its gilt
badges, and eighteen skins (`docs/SKINS.md`): two for each expedition, each opened with that expedition, and two for the
horrors, over every descent.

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
| C | The Thinned Veil, the Vigil's Frost, the Climber's Rope, the Spent Dream, the Headless Host (rites); the Lodger's Rent-Book, the Unpicker's Needle, the Mare's Bridle, the Twice-Told Tale, the Annotated Floor-Plan, the Garrison Diary | `js/rites.js` and `js/accessions.js` (the fight), `js/run.js` (placement, the descent), `test/accessions-c.test.js` |
| D | The Taken Mantle, the Mirrored Flesh, the Glass Skin, the Many Mouths (mutations) | `js/occult.js` (the fight), the engine's growth (`js/engine.js`), `test/accessions-d.test.js` |
| Skins | Two skins for each expedition (the Bronze Memorial, the Ghost Regiment; the Terracotta Host, Sealed in Amber; the Shadow Play, the Engraver's Plate; the Drowned, the Chapel Window; the Plague Year, the Taxidermist's Case; the Inkblot Test, the Porcelain Ward; the Blueprint, the Pour; Gaslight, the Silver Print) and two for the horrors (the Pale Congregation, the Ink Below) | `C.SKINS` (`js/content.js`), `js/skins.js` (the painters), `js/sprites.js` (`name~skin`), `js/ui.js` (the wheel's Skin, Settings, the Register), `test/skins.test.js`; `docs/SKINS.md` |
| E | The eight variants (the Colour Party, the Excavation, the Long Firm, the Hollow Choir, the Rat Pit, Bedlam, the Foundry, the Lamplighters); the Regimental Reunion, the Locked Reading Case, the Seized Boiler (rooms); each expedition's gilt badges and its page of lore (the Regimental History, the Site Notebook, the Fence's Daybook, the Tide Tables, the Stud Book, Dr. Fenwick's Casebook, the Pattern Book, the Night Roster) | `C.VARIANTS` and `C.startOf` (`js/content.js`), `js/accessions.js` (the Hollow Choir, Bedlam), `js/run.js` (the descent), `js/skin.js` (`rkg-*`), `test/variants.test.js`, `test/accessions-e.test.js` |

**The relic audit** (phase 5 of the engine rework, 10 Dec 2026; docs/RELIC_AUDIT.md) took nineteen of these relics out of
the game with their accessions: the Curator's Shelf-Mark, the Watchman's Lamp, the Follower's Glass, the Mourning Ring,
the Trespass Warrant, the Broken Colours, the Stack Key, the Copyist's Gloves, the Sealed Muster-Roll, the Warded Tome
(merged into Salt Circle), the Parley Flag, the Quartermaster's Chit, the Bell-Rope, the Gambler's Rosary, the Burial
Club Card, the Hearth-Stone and the Plumb-Line (batch B), the Lodger's Rent-Book and the Garrison Diary (batch C). Their
deeds open nothing now; a record that holds one keeps it, and a save that held the relic is paid back or given the
relic it merged into. Nine relic accessions stay. The notes below describe the batches as they were built.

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

Notes on batch C:

- Three rules gate the horrors' moves, a first for the game: the Vigil's Frost (`frostGate`), the Unpicker's Needle
  (`needleGate`) and the Mare's Bridle (`bridleGate`). Each is held on the horrors' side, set by the run from your
  book or your relics, and reads public facts only (the reading's memo, pieces marked moved, pieces shown), so the
  horrors' search sees the same legal moves on its view as the engine does on the state. Every gate gives way when
  nothing it allows is left, as the ordeals' do.
- The Needle compels beside a trap of yours they have seen (any piece of yours shown, from the second copy): a hidden
  trap would make the rule read what they cannot know.
- The Rent-Book and the Bridle are earned by their host's losses (every 2, `Engine.armyLoss`) and kept as uses of a
  free action (`/` and `\`). The Rent-Book's swap is Moving Day's, turned: not a move, and every note follows its piece.
  The Bridle is the Rider's, turned: one a turn; if the named horror cannot move, it is shown and their turn is free.
- The Twice-Told Tale gives the expedition's signature (`mods.twiceSig`, the Grand Army's Steel included) one more use
  once it is spent, a copy each; the run charges 4 sanity as that use is taken (`Run.taleDue`).
- The Thinned Veil is the second deploy rite: read at placement (again for one soldier more), it steps the soldiers of
  your front row nearest its centre onto the row ahead as the fight begins (`Engine.veilStep`), where it is open,
  never a runner, a trap or the Volume. The horrors see them step: each is marked moved.
- The Climber's Rope counts every mover their host fielded, fallen or standing; the Spent Dream chooses its horror as
  Seen Is Spent does (`Engine.spentNext`), from their shown horrors of rank 5 or more; the Headless Host wins for you
  at the end of their turn (`reason: 'headless'`), on their host's printed ranks and its fallen, which lie face up.
- The Annotated Floor-Plan and the Garrison Diary leave their choices on the map (`run.boons`, kinds `plan` and
  `lesson`); a plan is for its own floor only, and a room changes once.

Notes on batch D:

- Four flesh mutations, one copy each as every mutation, their power and drawback printed together; the Register deals
  them in every mutation draw (`Run.openIds`), so the Reading Room, the Anatomist's Notes and the rest see them once
  their deeds are done.
- The Taken Mantle and the Mirrored Flesh mark the soldier for the fight (`combatMark.mantle`, `combatMark.mirror`),
  set as the clash resolves; the engine's growth reads them, so the odds on screen and the horrors' search agree. The
  marks are public once a clash has shown the soldier, and a hidden soldier's flesh stays its own.
- The Mirrored Flesh turns its rank against a horror that moves only: a trap spends nothing (a 3 still clears it). A
  7 turned is a 1, so its first clash is its weakest.
- The Glass Skin shows the hidden horrors of the beaten one's rank beside it, attacking or defending (a power-up
  reveal with its printed limit: beside it, that rank); it starts face up as Pale Hunger does.
- The Many Mouths eats the highest shown horror beside it that moves and is lower than its rank (the Mantle's, if it
  took one): two at a stroke, which is its own deed. It never draws back, as Gills and Predatory Limbs.

Notes on batch E:

- A variant is a second face of its expedition (`STARTS[id].variant`), chosen on the wheel with V once its Terror 3
  seal is accessioned (`meta.variantPick`). `C.startOf(id, true)` lays it over the expedition: its fight rules (`mods`)
  and descent rules (`run`) over the expedition's, `false` or `0` taking one away; its doctrine, signature, track,
  field, units, silver and sanity replace. A descent keeps `run.variant`, and every read of the expedition goes through
  `Run.startOf(run)`. A variant shares its expedition's Terrors and seals: the ladder is the expedition's, whichever
  face climbs it.
- The Colour Party's order of the day is dealt on the fight's seed and kept (`mods.ordersDealt`); the Excavation chooses
  its ground from the floor's layouts until the fight begins (`Run.groundChoices`, `Run.chooseGround`; Ground, in Actions); the
  Long Firm prices every recruit card in silver, the draft's, the stair's and the Hangman's and Shipping Office's
  cards alike (`longFirmPrice`), and halves the buy-off (`Run.buyoffPrice`); the Rat Pit is never
  offered, promoted or joined above a 4 (`Run.rankFits`); the Foundry's steam builds twice as fast; the Lamplighters'
  strongroom needs one shown trap (`mods.strongroomOne`) and the cache gives a snare for every 3 salvage; with no wire,
  nothing that needs the wire is dealt them. A variant's doctrine, track and signature are what the rules panel prints
  (`C.rulesInForce` with `variant`).
- The Hollow Choir raises no one: a fallen soldier rises of itself, face up, on its back row (the square nearest where
  it fell; where the row is full, it stays down) as its side's next turn ends, once a fight each (`hollowChoir`).
  Bedlam is read, but every hidden mover (never one already shown) wears another kind's face as the
  fight begins, never more faces of a kind than the army holds (`Engine.maskRoom`), so the horrors' counts stay true:
  the masks hide, never lie, and a mask holds on a move (`masksHold`).
- The three rooms are their expeditions' own (`when`), sealed until the Terror 1 seal. The Regimental Reunion teaches
  the newest soldier that can learn one an ordinary ability a veteran knows; the Locked Reading Case deals two rites as
  the Spring Tide does, on its own seed; the Seized Boiler sells parts for sanity in two sizes.
- The gilt badges are each expedition's own badge in gold leaf (`js/skin.js` `rkg-*`), worn on the cards off the fight;
  the board keeps the plain badge. Each comes with a page of lore shelved only for its expedition (`LORE[id].party`,
  `C.GILT_LORE`), a small push to the expedition's own track, adding by copy. The Tide Tables need a raising
  (`needs: 'raising'`), so the Hollow Choir is never offered them.
