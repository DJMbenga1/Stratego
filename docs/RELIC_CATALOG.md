# The relic catalog: audit and expansion

The owner's revised relic catalog of 7 December 2026 (about 153 relic concepts, 16 evolution branches, a reward
economy, the action and casualty terms) is a plan for several passes. This page is the audit of that plan against the
repository, the order it is built in, and what each batch built. The catalog's own text is the design; this page
records how the game answers it and every change made on the way.

Everything here is **behind a flag**, as the action economy is (docs/ACTION_ECONOMY.md section 3): each new relic has a
flag of its own in the group `catalog` (`js/catalog-relics.js`, `Engine.XFLAGS`), is dealt only while its flag is on, and plays
only while its flag is on (a held catalog relic whose flag is off gives nothing: `Content.relicEffects` reads the run's
flags). A descent with every flag named off plays the classic relics. Settings, Experimental rules, had **New relics from
the catalog** (every catalog flag, and the grant system they lean on) until 7 Dec 2026. Since then every flag is a base rule of the game (the
owner: "I want everything implemented into the game as the base rules that all other features will be built upon"):
`Engine.standardFlags` is every flag, every descent plays the catalog, and Settings has no Experimental rules. A test
compares with the classic relics by naming the flags off (`flags: ['classic']`, or `'-id'` for one).

## 1. What the repository held

**Relics.** 105 records: the start relic, 5 provisions and 99 dealt as cards (18 common, 19 uncommon, 58 rare, 4
legendary). The catalog's long-term target (about 60 common, 55 uncommon, 35 rare, 20 legendary, counting what exists)
asks for many more commons and uncommons and **fewer rares than the game already has** (58 against 35). Adding the
catalog's 54 rare concepts would take the rare pool past 100. So:

- Commons and uncommons are built first (the catalog says so too).
- A new rare or legendary is built only where it changes how a fight is played (the Wrenhaven Spirit Level, the Tide-Line Gospel),
  never as filler.
- Whether some of today's 58 rares should be dealt as uncommons is the owner's call, after play: the catalog forbids
  changing a rarity without reviewing how the relic performs, and nothing here does.

**Infrastructure the catalog asks for, and what was there.**

| Catalog requirement | State before this work | What this work does |
| --- | --- | --- |
| Unified action grants (types, sources, pending list, provenance, ceilings, the bank) | built (`js/grants.js`, `js/revisions.js`), behind `grants` | used as it is; no catalog relic adds a pairwise exception |
| Combat outcome categories (genuine tie, converted tie, mutual destruction, revenge, exact rank differences) | `decide` returned only a result and the stages that decided it | `decide` records an authoritative snapshot of the clash (section 3) |
| Rest-of-fight and next-engagement rank marks | per-piece `combatMark` for named rules only | two catalog marks the growth reads (section 3) |
| Per-soldier development counters across fights | `u.kills`, `u.fights` | `u.dev`, a record per soldier the catalog relics write (section 3) |
| Faction-only relics | `R.party` read by `relicOpen`, never used | used by the faction relics (`party`) |
| Mechanic eligibility (never offer a relic the army cannot use) | none | `R.needs`, read by `relicOpen` (section 3) |
| Relic flags | flags for revisions and abilities only | group `catalog`; `relicOpen` and `relicEffects` read them |
| Revised reward economy (no relic for an ordinary win, elites a relic, Antiquary shops, the two rarity tables) | **not built**: every win deals a relic card by `C.RELIC_ODDS` | **built, a base rule** (the flag `rewardEconomy`, on in every descent; [REWARD_ECONOMY.md](REWARD_ECONOMY.md); simulations in [REWARD_SIM.md](REWARD_SIM.md)) |
| Evolutions | one architecture: the Quarrymen’s Dynamite’s two branches on a master's screen | a registry of bases and branches (`Content.EVOLUTIONS`) on the same card; **all 16 of the catalog's branches built, parts E1 and E2** (section 4) |
| Temporary abilities (the Struck-Through Roll (spec: The Company of One), the Misfits’ Tintype (spec: The Assembly of Misfits)) | none (a held ability is permanent) | **built, batch H1** (`lendAbilities`) |
| Explicit permanent sacrifice (the Pawnbroker’s Ticket (spec: The Cursed Exchange), Laughing Saint) | none | **built, batch H2** (`useAction`'s exchange, `offerToSaint`; the soldier leaves the roster for good, after you confirm) |
| Several wires (Widow's Web) and the sweep (Guillotine) | one wire, `wireRedraw` under its flag | **the sweep built, batch I7** (the Guillotine); several wires are the Spare Spool's segments (`main`, a standard rule since 7 Dec 2026), into which the Widow's Web is consolidated; the Guillotine, the Watch-House Roster (spec: The Watch That Never Ends) and the Watch’s Pole Lantern (spec: The Living Perimeter) read every segment (section 4, batch I7) |

## 2. The overlap audit

Every concept of the catalog against what exists. **Built** names the batch; **Planned** means no overlap blocks it;
**Overlap** names what it must stay apart from; **Name** marks a name too close to an existing one, kept unless the owner
renames it. Section 5 of the catalog (consolidated and dropped proposals) is followed as written: none of those names
exists in the repository except the established Funeral Bell, which is kept.

### Universal, common

| Concept | Status | Notes |
| --- | --- | --- |
| The Thirteen-Hour Watch (spec: The Thirteenth Hour) | **Built, batch F** | a Recon on the first draw-back; apart from Opportunist (another's Strike) and Mercy Ledger (sanity) |
| The Unopened Dispatch Case (spec: Orders Never Delivered) | **Built, batch D** |  |
| Twin Graves | **Built, batch A** | |
| The Town Common Bell (spec: The Stalemate Bell) | **Built, batch A** | |
| The Second-Prize Rosette (spec: A Narrow Defeat) | **Built, batch A** | |
| The Slinger’s Pebble (spec: David’s Stone) | **Built, batch D** | positive identification, apart from the Last Telegram’s comparisons |
| The Poacher's Glove | **Built, batch F** | overlap: Creeping, Drop Grate; a chosen trap needs a placement choice like the Runner’s Field Notes’ |
| The Miskatonic Handbell (spec: Pavlov’s Bell) | **Built, batch D** | apart from the Gamekeeper’s Tripwire, Bell Snare, Warden (comparisons) |
| The Eye-Struck Penny (spec: The All-Seeing Coin) | **Built, batch D** | needs the identification count (the Curator’s Red Catalogue’s, deduped by piece) |
| The Cartographer's Eye | **Built, batch B** | Name: the sappers' **Cartographer** ability; apart from the Runner’s Field Notes |
| The Dissection Notebook (spec: Notes from the Dissection) | **Built, batch D** | identification count |
| The Almshouse Crown (spec: The Beggar’s Crown) | **Built, batch B** | |
| The Drummer Boys’ Sticks (spec: The Forgotten Regiment) | **Built, batch B** | |
| The Boy’s Enlistment Card (spec: The Last Recruit) | **Built, batch E** | apart from the Sergeant’s Roll-Call Board (the reserve's neighbour) |
| The Borrowed Uniform | **Built, batch B** | apart from the Tide-stained Psalter (sanity) and Deathless Advance (a step) |
| The Papier-Mache Mask (spec: The Abandoned Face) | **Built, batch E** | apart from Colonel's Face (nearby assassins) |
| The Empty Sheath | **Built, batch F** |  |
| The Mass Grave Register (spec: The Nameless Dead) | **Built, batch G** | Name: The Book of Aliases; needs the training offer to carry an inherited lesson |
| The Library’s Shelf-List (spec: The Forbidden Index) | **Built, batch D** | apart from the Exchanged Faces rite (one each) |
| The Painted-Over Portrait (spec: The Forgotten Face) | **Built, batch D** | apart from Shade, the Informer’s Letters, the Thimblerigger’s Cups |
| Dead Man's Wire | **Built, batch F** |  |

### Universal, uncommon

| Concept | Status | Notes |
| --- | --- | --- |
| The Coward's Medal | **Built, batch B** | |
| The Flat-Noted Bugle (spec: The False Retreat) | **Built, batch F** |  |
| The Martyr's Finger | **Built, batch A** | |
| The Will on the Casualty List (spec: The Last Testament) | **Built, batch G** | apart from the Mess Wager Book |
| The Garrison Collection Plate (spec: Blood Tithe) | **Built, batch H1** | faction charges are `s.uses`; "spent" is the fight's starting count less what is left |
| The Travelling Snare | **Built, batch C** | Overlap: the Watch's Ratchet refit (a step per kill, one trap); this is every trap's, a relic |
| The Locksmith's Hand | **Built, batch F** |  |
| The Anatomist's Lens | **Built, batch D** |  |
| The Coroner’s Lantern (spec: The Lantern of Inquiry) | **Built, batch H1** | |
| The Unranked Ration Card (spec: The Common Man) | **Built, batch F** | apart from the Ropewalk Petition (a shared pool) |
| The Orphanage Banner (spec: The Children’s Crusade) | **Built, batch B** | apart from the Mess Wager Book (every third win over a higher rank) |
| The Private’s Pay Book (spec: The Last Among Men) | **Built, batch E** |  |
| The Cracked Mirror | **Built, batch G** | needs a mutation offer outside the Reading Room |
| The Gibbering Idol | **Built, batch H1** | |
| The Three-Hand Confession (spec: The Madman’s Testament) | **Built, batch G** |  |
| The Unfinished Breviary (spec: The Unfinished Prayer) | **Built, batch G** | apart from the Unburnt Margin |
| The Black Glass Chalice (spec: The Black Communion) | **Built, batch F** |  |
| The Probate Stamps (spec: The Inheritance Tax) | **Built, batch G** |  |
| The Unsigned Statement (spec: The Witness) | **Built, batch D** | Name: the Reading Room's Witness Page |
| The Overdue Notice (spec: The Price of Knowledge) | **Built, batch D** |  |
| The Cracked Alembic (spec: The Philosopher’s Error) | **Built, batch G** |  |

### Universal, rare and legendary

Every rare and legendary concept is **Planned** unless named here. They wait for the commons and uncommons, and for the
infrastructure section 1 lists as not built (temporary abilities, permanent sacrifice, the reward economy).

| Concept | Status | Notes |
| --- | --- | --- |
| The Wrenhaven Spirit Level (spec: The Great Leveller) | **Built, batch A** | a combat stage (section 3) |
| The Foolscap Pact (spec: Pact of Equals) | **Built, batch E** | Overlap: Seasoned (a veteran's tie draws back) |
| The Empty Uniform | **Built, batch H2** | apart from Hollow Return and Drowned |
| The Dormitory Key (spec: The Empty Barracks) | **Built, batch E** | apart from the Regulars’ Manual (draw-backs) |
| The Inkless Contract (spec: The Contract of Silence) | **Built, batch H1** | never offered to the Asylum (its doctrine already reads as unreadable movement) |
| The Two Extra Mess Tins (spec: The Forbidden Muster) | **Built, batch H1** | apart from the Lowell Mill Bell (1s and 2s, a Standing Order) |
| The Officers’ Pier Glass (spec: The Mirror Battalion) | **Built, batch H2** | Overlap: the Mourner's Duplicate Leaf (a copy of a defeated horror) |
| The Spiked Iron Crown (spec: The Bloodied Crown) | **Built, batch E** | Overlap: the Old Post’s Standard (every mover higher, with a drawback); kept apart by its price |
| The Asylum Circlet (spec: The Crown of Delirium), the Regimental History’s Last Page (spec: The Last Page), the Struck-Through Roll (spec: The Company of One), the Oilcloth Will (spec: The Black Testament) | **Built, batch E, G, H2** | the Regimental History’s Last Page needs every relic's personal form audited; the Struck-Through Roll needs temporary abilities |

### Faction relics

Every faction concept is **Planned** except those below. A faction relic carries `party` and is dealt only to it.

| Concept | Expedition | Status | Notes |
| --- | --- | --- | --- |
| The Old Collar | Kennel | **Built, batch B** | |
| The Tide-Line Gospel (spec: The Gospel of Rebirth) | Order | **Built, batch B** | |
| Spool of Black Wire | Watch | **Built, batch C** | Overlap: the Extended Spool refit (one redraw while its trap stands); this is the relic, two a fight |
| The Watchman's Reel | Watch | **Built, batch C** | Name: The Watchman's Chalk |
| The Watch-House Map (spec: Invisible Labyrinth) | Watch | **Built, batch I7** | apart from laying a trap behind (a step): set beside a soldier, no move; two a copy |
| The Salvager's Hook | Watch | **Built, batch I7** | Overlap: the flagged Recover the Line (every third trap kill, two a fight); both add (`fx.bump`) |
| The Watch-House Roster (spec: The Watch That Never Ends) | Watch | **Built, batch I7** | the wire and each segment rewired by Draw the Wire's own test, as what it was; `max: 1` |
| The Widow's Web | Watch | **Consolidated into the Spare Spool** | `main`'s Spare Spool (standard since 7 Dec 2026) is its whole effect: a trap joined to the wire as a segment, sharing an anchor, each segment lethal and cut alone; a second relic would duplicate it |
| The Wrenhaven Guillotine | Watch | **Built, batch I7** | an action that uses the turn; a straight stretch (the wire or a segment) only; never the Volume (shown) |
| The Fever Ward Bell (spec: The Bell Without End) | Watch | **Built, batch I7** | temporary snares (`temp`), no salvage for them; the Door shuts them out, as the Breeding Cage's Terrier |
| The Drill Sergeant’s Pace Stick (spec: The Unbroken Line) | Grand Army | **Built, batch F** | overlap: `steelStep` (Steel's own step); this is a friend's |
| Colours of the Old Regiment | Grand Army | **Built, batch E** | Overlap and Name: the Regimental Colours ability |
| The Nailed General Order (spec: The Order of No Retreat) | Grand Army | **Built, batch E** | Name: the No Retreat ordeal |
| The Surveyor's Journal | Dig | **Built, batch I2** | Overlap: the Excavator ability (a sanity a find, at the win); the Journal's 3 come as the find is uncovered |
| The Bricked-Up Tin Trunk (spec: The Buried Hoard) | Dig | **Built, batch I2** | the spec's 24 silver a fight as three squares, 8 each |
| The Navvy’s Pick (spec: The Endless Pick) | Dig | **Built, batch I2** | apart from the charges of batch H1 (the Garrison Collection Plate (spec: Blood Tithe), the Lantern): Pick and shovel only, every second square |
| The Pencilled Plan (spec: The Moving Earth) | Dig | **Built, batch I2** | Laying the walls in battle, kept from a square dug out |
| The Undercroft Catalogue (spec: The Library Beneath the Library) | Dig | **Built, batch I2** | the burrow as networks (`burrowPairs`) |
| The Archaeologist’s Monograph (spec: The Archaeologist’s Folly) | Dig | **Built, batch I2** | |
| Surveyor's Compass | Dig | **Built, batch F** | Name: Surveyor's Chain, Whitlock's Surveyor's Pegs, the Surveyor ability |
| The Unpriced Auction Catalogue (spec: The Black Auction) | Burglars | **Built, batch I3** | Overlap: the Key to Tallow Court (rare, every third relic fenced); the Auction Catalogue’s is a choice one rarity lower for every relic sold, and never sold again |
| The Salvager's Patent | Works | **Built, batch I6** | Name: the Harbor-Master’s Grant; steam for a restored engine only, its first kill's parts paid at a win |
| The Interchangeable Gear | Works | **Built, batch I6** | the rest site's Workshop only (not the refit cards); a fitting at half earns no discount |
| The Coupling Pin | Works | **Built, batch I6** | the train's lead only (its cars cannot attack); one steam a car a turn a copy |
| The Foundry Plan (spec: The Factory Below) | Works | **Built, batch I6** | a recruit's card priced in parts; the Regimental History’s Last Page (spec: The Last Page) shuts it |
| The Patent Drawing of a Man (spec: The Patent of Immortality) | Works | **Built, batch I6** | Overlap: the Overhaul itself; a Workshop fitting lent for the fight (batch I4's `lend`), never the soldier's |
| The Model Engine Under Glass (spec: The Perpetual Engine) | Works | **Built, batch I6** | Overlap: Full steam's roll-on, which stays as it was; `max: 1` |
| The Breeding Cage, the Whelping Basket (spec: The Endless Litter) | Kennel | **Built, batch I1** | Overlap: Den Mother and the Kennel's litters (after a master, at a rest site); the Cage's Terrier is for one fight, the Litter's after any win with three dogs standing |
| The Alpha’s Studded Collar (spec: The Alpha’s Death) | Kennel | **Built, batch I1** | apart from the Oilcloth Will (spec: The Black Testament) (any soldier, every ability) and the Broken Colour-Staff (spec: The Broken Standard) (a veteran, two, chosen) |
| The Colonel's Epaulettes | Grand Army | **Built, batch I1** | the Veterans' milestones only, never the veteran mark Colours of the Old Regiment reads |
| The Broken Colour-Staff (spec: The Broken Standard) | Grand Army | **Built, batch I1** | narrower than the Oilcloth Will (spec: The Black Testament): a veteran, two abilities, the heir chosen among those that fought |
| The Colonel's Will | Grand Army | **Built, batch I1** | the milestone abilities only (5th, 15th, 25th kill), not the flagged Veterans' choice |
| The Boston Calling Card | Burglars | **Built, batch I3** | beside the doctrine's three disguises (deploy only) and the Sleight: a disguise won back in the fight, put on free |
| The Crooked Purse | Burglars | **Built, batch I3** | reads the bribe (Buy, 40 silver); the price is the run's, written while held |
| The Two-Handed Bill of Sale (spec: The Crooked Contract) | Burglars | **Built, batch I3** | beside the take's 25% off: a quarter more, one purchase at a time |
| The Stolen Signet (spec: The Stolen Inheritance) | Burglars | **Built, batch I3** | the Red Fuse's assassination; apart from the Alpha’s Studded Collar (spec: The Alpha’s Death) and the Broken Colour-Staff (spec: The Broken Standard) (one's own fallen) |
| The Turncoats’ Ledger (spec: The Price of Loyalty) | Burglars | **Built, batch I3** | the bribe stays a fight's loan without it; the Regimental History’s Last Page (spec: The Last Page) shuts it |
| The Salt-Stained Altar | Order | **Built, batch I4** | a soldier given up: the Hymn's vessel or a Martyr fallen attacking, never an ordinary fall |
| The Inked Tide Chart (spec: The Black Estuary) | Order | **Built, batch I4** | apart from Offerings (a raising every second fall of yours): a horror drowned |
| The Drowned Rosary | Order | **Built, batch I4** | apart from Offerings: risings, not falls; a use spent given back, as batch H1's charges |
| The Seawater Gospel (spec: Gospel of the Returned) | Order | **Built, batch I4** | apart from the Tide-Line Gospel (spec: The Gospel of Rebirth) (a rank a rising): a mutation |
| The Many-Named Anatomy Chart (spec: The Flesh of Many) | Order | **Built, batch I4** | Overlap: the Hymn itself joins both pieces' abilities in the one that stays; the Anatomy Chart gives them to the one sung away |
| The Breakwater Crown (spec: The Drowned Kingdom) | Order | **Built, batch I4** | apart from the tide's spread (Lucid): a ring a horror drowned |
| The Unfinished Casebook | Asylum | **Built, batch I5** | reads the Restraint and the Night Nurse’s Report; the horrors it shows count for Clinical Insight |
| The Admission Ledger | Asylum | **Built, batch I5** | Overlap: the Empty Ward (consolidated into it by the catalog); admission's price given back |
| The Leather Restraints | Asylum | **Built, batch I5** | one more Restraint (G) a copy |
| The Day-Room Clock (spec: The Lucid Interval) | Asylum | **Built, batch I5** | one more Seize (H) a copy; the Seize is under half sanity already, so it adds no baseline action |
| The Doctor's Thesis | Asylum | **Built, batch I5** | the catalog's identifications (batch D); its credit comes off the Seize, Committal and the Night Nurse’s Report |
| The Clawed Case File (spec: The Reversal of Diagnosis) | Asylum | **Built, batch I5** | admitted horrors only; development on the soldier's record, as the Coward's Medal's |
| The Night Nurse’s Report (spec: The Collective Delusion) | Asylum | **Built, batch I5** | a counted action (W); the Restraint's own hold, for every shown horror two of yours stand beside |

### Evolutions

The 16 branches extend the Quarrymen’s Dynamite’s architecture (a master's screen, the base relic held with no branch yet). None is
dealt by an ordinary draw. Part E1 built the first four bases' branches below on the base as the repository plays it,
part E2 the other four's (section 4): every branch is built.

| Branch | Base | Status | Note |
| --- | --- | --- | --- |
| The Book of Pardons | Mercy Ledger | **Built, part E1** | on the classic Ledger (sanity); the revised Ledger's movement is not in the repository |
| The Book of Cowards | Mercy Ledger | **Built, part E1** | the same; it reads the draw-back itself, so it adds to either Ledger |
| The Listening Wire | The Gamekeeper’s Tripwire | **Built, part E1** | shows only horrors still hidden, so none is shown twice |
| The Wireman's Purse | The Gamekeeper’s Tripwire | **Built, part E1** | |
| The Spare Slips (spec: The People’s Muster) | The Draft Wheel | **Built, part E1** | built into the Draft Wheel’s own rising; a muster's soldier raises no more |
| The Picked Slips (spec: The Chosen Muster) | The Draft Wheel | **Built, part E1** | its lent ability and free step; no rank bonus (the catalog drops it) |
| The Engineer’s Wheeled Gabion (spec: The Wandering Bastion) | Engineer's Kit | **Built, part E1** | the Kit's own uses again, free; clearing never refunds a find |
| The Engineer’s Iron Mantlet (spec: The Iron Bastion) | Engineer's Kit | **Built, part E1** | the Kit's barricades only, attacked only |
| The Bell Tower’s Fee Box (spec: The Toll of Returning) | Funeral Bell | **Built, part E2** | Raise's sanity and the Overhaul's parts; only what is paid counts as lost |
| The Funeral Bell’s Rope (spec: The March of the Dead) | Funeral Bell | **Built, part E2** | widens the Bell's step (never two for one soldier); a kept step and a rank |
| The Spring-Loaded Valve (spec: The Divided Current) | Broken Spring | **Built, part E2** | the Works' only; written into the Spring's action, under the classic and the revised Spring |
| The Spring-Latched Firebox (spec: The Central Furnace) | Broken Spring | **Built, part E2** | the Works' only; written into the steam rule; only steam built that turn moves, once |
| Crane’s Gold-Stitched Purse (spec: The Gilded Duel) | Duelist's Purse | **Built, part E2** | the Purse's bounty again a copy |
| Crane’s Blank Coin (spec: The Master’s Duel) | Duelist's Purse | **Built, part E2** | counted on the soldier (apart from the Mess Wager Book’s army-wide count) |
| The Bench by Twin Graves (spec: The Silent Graves) | Twin Graves | **Built, part E2** | Twin Graves' tie, the Wrenhaven Spirit Level’s included |
| The Spade at Twin Graves (spec: The Open Graves) | Twin Graves | **Built, part E2** | returns once the move is done; yields to the Twice-Signed Certificate (spec: The Two Deaths) and keeps its use |

## 3. Infrastructure built

- **Catalog flags** (`js/catalog-relics.js`): `Engine.defineFlag(id, { group: 'catalog', relic })` for each relic; the relic's
  record carries `flag`. `Run.setFlags` takes `group:catalog` to switch on the group with `grants`.
- **Dealing and playing.** `relicOpen` deals a flagged relic only while its flag is on, a `party` relic only to its
  expedition, and a relic with `needs` only when the army can use it (`Run.needsMet`: `traps`, `wire`, `raise`, `rank1`,
  `withdraw`). `Content.relicEffects(ids, party, flags)` leaves out a flagged relic whose flag is off.
- **The clash record.** `decide` writes, for the game's own fights only (`explain`, never the horrors' search), what the
  clash was: the two ranks fought at (`ra`, `rd`, after every growth), and a `kind`: `rank` (decided by the ranks),
  `tie` (equal ranks, both fall), `tieWon` (equal ranks, a tie claim decided it), `levelled` (the Wrenhaven Spirit Level made it
  a tie), `revenge` (a martyr, a Grudge or a Hollow took its killer), `strike` (a 1, a Giant-killer or the Quarrymen’s Dynamite),
  `trap`, `capture`, `iron`, `close` (Close Quarters' "both", which is not a tie) or `other`. It is passed to the rules
  with `attackResolved` (`ctx.clash`) and never stored on the event, so no view or save holds it.
- **Catalog rank marks.** `combatMark.finger` (the Martyr's Finger, on the horror: negative, the rest of the fight),
  `combatMark.rebirth` (the Tide-Line Gospel, the rest of the fight) and `combatMark.uniform` (the Borrowed Uniform, the
  next clash, attacking or attacked, which spends it), each read by the growth as a named step. A piece's marks are
  public (`VIEW_PUBLIC`), as Blooded's wins are: they say what happened in the open, never a hidden rank.
- **The level stage.** `decide` runs a combat stage `level` (registered only by the Wrenhaven Spirit Level) after the plain
  comparison and every growth, before the strikes, Ironclad, the tie claims and the revenges.
- **The base rules.** The catalog's flags were switched by Settings, Experimental rules (`group:catalog`: every
  catalog flag and `grants`) until 7 Dec 2026, when every flag became a base rule and the setting went.
- **Soldier development.** `u.dev[key]` on a roster soldier: counts and the fights they came from, written after a fight
  (`Run.catalogAfterFight`), so a milestone needs new fights (the Coward's Medal counts distinct fights).
- **Payouts.** A catalog rule's entry carries `data.silver` or `data.sanity`; the run pays it (`Run.act`), and the entry
  is rewritten to what was actually paid (sanity stops at its limit).

## 4. The batches built

### Batch A: ties and precise defeats

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| Twin Graves (`twin_graves`) | common | 6 silver when one of your soldiers and a horror both fall in an ordinary tie (equal ranks, or a tie the Wrenhaven Spirit Level (spec: The Great Leveller) made). | 6 more a copy |
| The Town Common Bell (spec: The Stalemate Bell) (`stalemate_bell`) | common | Once a round, 2 sanity when one of yours fights a horror at equal ranks: a tie, a tie won by a rule, or one the Wrenhaven Spirit Level (spec: The Great Leveller) made. A martyr's or a Grudge's revenge is no tie. | 2 more a copy |
| The Second-Prize Rosette (spec: A Narrow Defeat) (`narrow_defeat`) | common | 6 silver when one of yours loses an ordinary fight by exactly one rank, twice a fight. | twice more a fight a copy |
| The Martyr's Finger (`martyrs_finger`) | uncommon | When one of yours loses an ordinary fight by exactly two ranks, the horror that beat it fights two ranks lower for the rest of the fight; each horror once. | each horror once more a copy |
| The Wrenhaven Spirit Level (spec: The Great Leveller) (`great_leveller`) | rare | A fight between your soldier and a horror whose ranks differ by exactly two is a tie, and the rules that win ties may win it. Strikes, traps and revenges are untouched. | each copy widens it by one: x2 two or three apart |

Decisions:
- **What counts as a loss.** A soldier that draws back from a fight it would lose (Wary, the Lantern, Steel) still lost
  the fight: The Second-Prize Rosette pays and the Martyr's Finger marks. Both read the snapshot's ranks, never ranks recounted
  after the fight.
- **Defending counts.** Each relic reads a clash your soldier fought, attacking or attacked.
- **The Wrenhaven Spirit Level and its neighbours.** It runs after the plain comparison and every growth, before Ironclad, the
  tie claims and the revenges: a strike (a 1 on the 7, a Giant-killer, the Quarrymen’s Dynamite) wins as before; Ironclad, which only
  changes a win, has nothing to change; Steady, Rallying, a formation, the Netmender’s Pincers and the Cannon-Bronze Star may win the tie;
  the Old Post’s Standard gives the tie to the horrors, as it gives every tie; support and Underdogs are growths and are
  counted before the difference is read. A levelled tie that both survive is not possible (a tie destroys both, or a
  claim decides it). The record keeps the difference it levelled.
- **The Spirit Level and the Finger** never meet on one fight: a difference of two is a tie under the Spirit Level, not a loss.
- **The Spirit Level and the revenges.** A fight the revenges decide (a martyr, a Grudge or a Hollow on the losing side) is
  left to them: both fall as before, and the record says `revenge`, so the Town Common Bell and Twin Graves do not count it.
- **The record's ties.** A tie Ironclad makes (`iron`) or Close Quarters' "both" (`close`) is a converted tie, not a
  genuine one: neither Twin Graves nor the Town Common Bell counts it.
- **Copies past the printed limit.** The Second-Prize Rosette’s two a fight, the Finger's once a horror and the Reel's two
  redraws each grow with copies; nothing else limits them (the owner's no-caps rule).

### Batch B: the army and its development

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Cartographer's Eye (`cartographers_eye`) | common | As each fight starts, two hidden horror movers are revealed (never a trap or the Volume); each sighting costs its usual sanity. | two more a copy |
| The Almshouse Crown (spec: The Beggar’s Crown) (`beggars_crown`) | common | The first rank 1 you recruit on each floor learns one more ability. | one more ability a copy |
| The Drummer Boys’ Sticks (spec: The Forgotten Regiment) (`forgotten_regiment`) | common | As each fight starts, recover 2 sanity for each rank 1 you field, at most 6. | the cap and each payment add up |
| The Borrowed Uniform (`borrowed_uniform`) | common | The first of yours to rise again in each fight fights two ranks higher in its next fight. | each copy, one more riser |
| The Coward's Medal (`cowards_medal`) | uncommon | A soldier that draws back from a losing attack in three different fights learns an ability, without a promotion. | the ability a copy |
| The Orphanage Banner (spec: The Children’s Crusade) (`childrens_crusade`) | uncommon | When your rank 1 wins an ordinary fight by its rank, it learns an ability once the fight is won (once a fight for each soldier). | one more ability a copy |
| The Old Collar (`old_collar`, the Kennel) | uncommon | A dog of rank 1 or 2 that stands at the end of three won fights learns an ability, without a promotion. | the ability a copy |
| The Tide-Line Gospel (spec: The Gospel of Rebirth) (`gospel_of_rebirth`, the Order) | rare | Each time one of yours rises again, it fights one rank higher for the rest of the fight, up to three. | three more a copy |

### Batch C: traps and wire

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Travelling Snare (`travelling_snare`) | uncommon | When one of your traps destroys a horror and stands, it may move one square once more this fight (a trap that walks freely keeps a free step instead, once a round). | one more a copy |
| Spool of Black Wire (`spool_black_wire`, the Watch) | common | Draw the Wire may be drawn twice more in each fight, to reconnect a cut wire or move a standing one. | two more a copy |
| The Watchman's Reel (`watchmans_reel`, the Watch) | uncommon | Every second time one of your traps moves, Draw the Wire may be drawn once more, twice a fight. | twice more a fight a copy |

### Batch D: identification and what it pays

**Identified** (the catalog's terms): a horror shown by a fight, a rule or an act (never one known as the fight began,
`seen: 'start'`), or narrowed to a single kind by its side's pencil facts (the Curator’s Red Catalogue’s test). Each relic keeps the
horrors it has counted in its own memo, by piece, so a horror hidden and shown again is counted once a fight. The rules
read identifications after every move (either side's), after every action, and as each turn ends.

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Unopened Dispatch Case (spec: Orders Never Delivered) (`orders_never_delivered`) | common | 6 silver for a draw-back from a horror already shown, the first two in each fight. | two more a copy |
| The Slinger’s Pebble (spec: David’s Stone) (`davids_stone`) | common | The first defeat by three ranks or more in each fight shows the two hidden movers nearest it. | two more movers a copy |
| The Miskatonic Handbell (spec: Pavlov’s Bell) (`pavlovs_bell`) | common | Each trap’s first kill shows the hidden mover nearest it, at most two a fight. | two more a copy |
| The Eye-Struck Penny (spec: The All-Seeing Coin) (`all_seeing_coin`) | common | Every third horror identified pays 6 silver, at most 18 a fight. | both add up |
| The Dissection Notebook (spec: Notes from the Dissection) (`notes_dissection`) | common | Every third horror identified restores 3 sanity. | 3 more a copy |
| The Library’s Shelf-List (spec: The Forbidden Index) (`forbidden_index`) | common | Three horror movers shown before you arrange; the horrors see three of yours as the fight starts. | three more each a copy |
| The Painted-Over Portrait (spec: The Forgotten Face) (`forgotten_face`) | common | Once in each fight (A), one of your shown soldiers is hidden again and forgotten. | one more a copy |
| The Overdue Notice (spec: The Price of Knowledge) (`price_of_knowledge`) | uncommon | Each horror identified pays 5 silver and costs 1 sanity. | both add up |
| The Unsigned Statement (spec: The Witness) (`the_witness`) | uncommon | A soldier whose attack shows a hidden horror fights two ranks higher against that horror for the rest of the fight. | two more ranks a copy |
| The Anatomist’s Lens (`anatomists_lens`) | uncommon | Destroying a horror it already knew in three fights teaches a soldier an ability. | one more ability a copy |
| The Blank Accession Book (spec: The Empty Catalogue) (`empty_catalogue`) | rare | Each horror identified fights one rank lower for the rest of the fight, once a horror. | one more rank a copy |
| The Self-Annotating Octavo (spec: The Book That Reads Back) (`book_reads_back`) | rare | The first three of yours the horrors identify in each fight each show one of their hidden movers. | three more a copy |
| The Many-Pupilled Glass Eye (spec: The Omniscient Eye) (`omniscient_eye`) | rare | Pay 10 sanity (D) to show every hidden horror mover; their sightings cost nothing more. | the price falls by 2 a copy, to 2 |

Decisions:
- **The sightings' price.** A horror a relic shows costs its usual sighting sanity (as the Cartographer's Eye's do), except
  the Many-Pupilled Glass Eye’s, whose price replaces them. The Library’s Shelf-List’s horrors are shown before you arrange (the
  horrors are placed first, on the fight's own seed, so locking a lineup again shows the same three) and paid for as the
  fight begins.
- **The Unsigned Statement** credits an attack: the soldier that attacked a hidden horror and showed it (it drew back, or the horror
  fell). A horror shown by a rule, or by attacking you, has no witness.
- **Counts that grow with copies.** The Painted-Over Portrait’s once a fight, the Octavo’s three and the Handbell’s two grow with copies,
  as batch A's counts do. The Many-Pupilled Glass Eye has no count: once it has looked there is nothing left to show.
- **What the horrors may read.** What you know is yours: the memos of the relics that count your identifications (the
  Penny, the Notebook, the Notice, the Lens and the Lens's record) are kept from the horrors' view (`Engine.PRIVATE_MEMO`, since
  batch E). A memo of what both sides saw (the Blank Accession Book’s lowered horrors, the Octavo’s count) stays public.

### Batch E: rank

Each relic is a **growth** (a rule's `growth(s, p, foe, offense, mods, type, hyp)`, read by fightPair for every clash, so
the clash, the odds on screen and the horrors' search agree), a **mark** a rule sets on a piece (`combatMark`, read the
same way), or a **stage** of the one combat pipeline. A growth or mark counts only against a mover: a trap, the Volume and
every strike are as they were. The board shows a piece's catalog marks as one badge (`Engine.catalogMarks`).

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Boy’s Enlistment Card (spec: The Last Recruit) (`last_recruit`) | common | A reserve called up after a loss fights two ranks higher in its first attack. Dealt only with a relic that calls reserves (`needs: 'reserve'`). | two more ranks |
| The Papier-Mache Mask (spec: The Abandoned Face) (`abandoned_face`) | common | A soldier whose disguise comes off (shown or broken) fights two ranks higher in its next attack, once a soldier. | two more ranks |
| The Private’s Pay Book (spec: The Last Among Men) (`last_among_men`) | uncommon | The first rank 1 a clash would destroy in each fight stands: nothing falls where it alone would, the horror alone where both would. | one more soldier |
| Colours of the Old Regiment (`colours_old_regiment`) | uncommon, Grand Army | A soldier beside a veteran (five kills or more, the first milestone) fights one rank higher. | one more rank |
| The Mummer’s Crown (spec: The Inverted Crown) (`inverted_crown`) | rare | Ranks 1 to 3 fight two higher, 5 to 7 two lower. | both grow |
| The Stairwell Pendulum (spec: The Pendulum) (`pendulum`) | rare | Attacks fight two higher on the odd rounds, one lower on the even; the swing is told as each turn of yours begins. | the swing grows, the back-swing stays one |
| The Redrawn Order of Battle (spec: The Broken Hierarchy) (`broken_hierarchy`) | rare | One rank for each lower-ranked soldier of yours beside it, at most two. | two more at most |
| The Dormitory Key (spec: The Empty Barracks) (`empty_barracks`) | rare | One rank for every two places left empty as the fight starts (the field, within the board's room), at most three. | all of it again |
| The General’s Dark Spectacles (spec: The Blind General) (`blind_general`) | rare | Attacks on horrors you have not identified fight two higher. | two more ranks |
| The Glass Coffin (`glass_coffin`) | rare | Every mover of yours starts shown, and fights one higher while shown. | one more rank |
| The Foolscap Pact (spec: Pact of Equals) (`pact_of_equals`) | rare | The first of yours in each fight that would fall in a tie (equal ranks or levelled) stands; the horror alone falls. | one more tie |
| The Spiked Iron Crown (spec: The Bloodied Crown) (`bloodied_crown`) | legendary | Two ranks higher; each piece of yours that falls tolls 2 sanity more. | both grow |
| The Asylum Circlet (spec: The Crown of Delirium) (`crown_of_delirium`) | legendary | One rank for every fifth of the most sanity that is gone. | one more rank a fifth |
| The Scratched Photograph (spec: The Last Man Standing) (`last_man_standing`) | legendary | Each distinct soldier of yours that has fallen makes the rest fight one rank higher. | one more rank a soldier |
| The Underlined Primer (spec: The Second Law) (`second_law`) | legendary | Your soldiers win at equal ranks; a win by rank over a lower horror destroys both. | one is all |
| The Paste Crown (spec: The False King) (`false_king`) | legendary | Crown a rank 1 as you arrange (T): it starts shown and fights as a 7. | one more crowned |
| The Deserter’s Discharge Paper (spec: The Immortal Coward) (`immortal_coward`) | legendary | Each soldier draws back from its first losing attack; each draw-back of yours makes that soldier fight one lower. | one more draw-back each |
| The Nailed General Order (spec: The Order of No Retreat) (`order_of_no_retreat`) | legendary, Grand Army | Nothing of yours draws back; a horror that beats your attack by rank fights lower by your soldier's printed rank. | the lowering times the copies |
| The Rat King’s Crown (`rat_kings_crown`) | legendary, Kennel | A dog on top of a pile fights one higher for each dog under it. | one more rank a dog |

Decisions:
- **The law stage.** decide gained a stage `law`, after the tie claims and before the revenges. The Underlined Primer runs first
  (a strike, a trap and the Volume are never touched; its equal-rank win is the clash kind `tieWon`, its "both" the new
  kind `law`, which no tie relic pays for), then the Foolscap Pact, which takes a tie of equal ranks or a levelled one
  (`levelled` is passed to the later stages now) and never the Underlined Primer’s "both" (its ranks were not equal). A
  martyr's or a Grudge's revenge comes after both and is its own: the Pact does not prevent it and is not spent by it.
- **The Private’s Pay Book** is a stage after the First Stitch, and its "held" is played as the Stitch's is (a draw-back that
  spends nothing). No fall happens, so nothing that counts a casualty, a rising or a reserve is moved by it.
- **The Nailed General Order** shuts every draw-back off at the engine: the rescues are never asked and no piece is given
  a counted draw-back (Steel, Wary, a seer's own, the Lantern, the Catalogue, and with them the Mercy Ledger's sanity for drawing back); Steel
  is not offered. Its card says so.
- **The Deserter’s Discharge Paper** is a withdraw rule (one draw-back a mover a copy, reported under its own name); its lowering
  counts every draw-back of yours, whatever gave it.
- **The Asylum Circlet** reads the purse the fight holds (`g.sanity`, set as the fight starts and after every change),
  which the horrors' view never carries: their search counts none of it, and nothing of your purse reaches them.
- **The Paste Crown** is public as soon as it is crowned (its memo; the soldier is shown as the fight starts), so the
  horrors' search fights it as a 7 too.
- **The Dormitory Key** is counted once, by the run, as the fight starts (`memo.emptyBarracks`, public: both sides see the
  field); a loss never adds to it. The veterans Colours reads are marked on their pieces by the run at the same moment.
- **The Papier-Mache Mask’s** list of disguises is kept from the horrors' view.

### Batch F: actions

These came only once the grant system and the bank worked (batches A to E play through both). Most **keep** their action
in the bank (`memo.bank`, drawn with J: js/revisions.js drawBanked): a free step is taken at once and is no move of the
turn's; a look (recon) compares the soldier with a hidden horror beside it, as a probe does; a kept attack or move is
armed as the turn's extra move, locked to its soldier (before the turn's first move it waits for that move). A kept
attack named "on a horror you know" may go only to a horror shown or narrowed to one kind (the extra move's new
`knownTarget`), never the Volume. Three arm at once and ask the grant system first (`Engine.grantBlocked`,
`Engine.grantOpen`): the Locksmith's Hand, the Night-Ward Speaking Tube and the Locomotive Builder’s Plate. A kept action lapses as your next
turn ends where its rule says so: a turn of yours is mostly one move, so what is kept on it waits for the next.

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Thirteen-Hour Watch (spec: The Thirteenth Hour) (`thirteenth_hour`) | common | The first draw-back in each fight keeps a look for that soldier, until your next turn ends. Needs a way to draw back. | one more draw-back |
| The Empty Sheath (`empty_sheath`) | common | The first horror you knew (shown, or narrowed to one kind, before the attack) and destroy in each fight keeps a look for the soldier that destroyed it, or for one beside it with a hidden horror in reach. | one more kill |
| The Poacher’s Glove (`poachers_glove`) | common | Choose a trap as you arrange (P): it may step two squares more as the fight starts (where traps walk freely, two free steps kept). Needs a trap. | one more trap |
| Dead Man’s Wire (`dead_mans_wire`) | common | The first soldier of yours to fall beside a trap of yours in each fight gives that trap two steps. Needs a trap. | one more fall |
| The Drill Sergeant’s Pace Stick (spec: The Unbroken Line) (`unbroken_line`) | common, Grand Army | The first draw-back by Steel in each fight keeps one free step for a soldier beside it (a choice: drawing one drops the rest). | one more draw-back |
| The Kennel’s Nesting Box (spec: The Nesting Instinct) (`nesting_instinct`) | common, Kennel | A dog that comes out from under a fallen dog keeps an attack on a horror you know, until your next turn ends. | one more attack a dog |
| The Flat-Noted Bugle (spec: The False Retreat) (`false_retreat`) | uncommon | A soldier that draws back fights two higher in its next attack and keeps its Battle Rhythm; the first in each fight keeps an attack on a horror you know, which gives no other. | both grow |
| The Locksmith’s Hand (`locksmiths_hand`) | uncommon | A trap's first step on each turn of yours gives the turn its move back. Needs a trap. | one more step a turn |
| The Unranked Ration Card (spec: The Common Man) (`common_man`) | uncommon | As each fight starts, each rank 1 fielded keeps a free step for itself. Needs a rank 1. | one more step each |
| The Black Glass Chalice (spec: The Black Communion) (`black_communion`) | uncommon | Each rite read in battle keeps a free step or a look for one mutated soldier; the first in each fight may keep an attack on a horror you know instead. Needs a rite. | one more attack |
| The Gnawed Whistle (`gnawed_whistle`) | uncommon, Kennel | The first dog to destroy a horror on each turn of yours lets another dog within two squares step one square nearer the kill. | one more kill a turn |
| The Mourning Band (spec: The Funeral Procession) (`funeral_procession`) | rare | When a soldier of yours falls, a soldier beside it may step into its square, once a round. | one more a round |
| The Night-Ward Speaking Tube (spec: The Other Voice) (`other_voice`) | rare | Once in each fight (M), pay 6 sanity for one more move or attack. | one more use, 6 sanity each |
| The General’s Sealed Envelope (spec: The General’s Last Order) (`generals_last_order`) | rare, Grand Army | When your highest-ranked soldier falls, every other soldier keeps a free step and fights two higher in its next clash. | one more fall |
| Surveyor’s Compass (`surveyors_compass`) | rare, Dig | A soldier coming out of a tunnel, a shaft or a burrow for the first time in each fight keeps one more move or attack. | one more each |
| The Watch’s Pole Lantern (spec: The Living Perimeter) (`living_perimeter`) | rare, Watch | A horror the wire destroys keeps a free step for each trap holding the stretch that destroyed it, once a round. Needs the wire. | one more a round |
| The Siege Wheel (spec: The Moving Fortress) (`moving_fortress`) | rare, Watch | Once a turn, when a soldier of yours steps, a trap beside the square it left may step after it. Needs a trap. | one more a turn |
| The Locomotive Builder’s Plate (spec: The Great Locomotive) (`great_locomotive`) | legendary, Works | Once a turn (R), while a train is coupled, its lead engine takes three steam from the engines behind it (the last first) for one more move or attack of its own. | one more a turn |

Decisions:
- **No new action economy.** Every batch F action goes through what was there: the bank, `armExtra`, the grant gates and
  the pending list. With the grants flag off the classic single slot refuses an extra move while another is armed, as
  it always did, so an action armed at once can find the slot taken and give nothing.
- **"Once in each fight", never "once a fight".** The counts are a copy each (`memo`), so a second copy is a second use;
  the Night-Ward Speaking Tube is limited by its price, 6 sanity a use (js/run.js `otherVoiceWhy`, paid as the Many-Pupilled Glass Eye’s is).
- **The Poacher's Glove's choice** and **the Empty Sheath's list** of known horrors are kept from the horrors' view
  (`Engine.PRIVATE_MEMO`); the bank was private already.
- **The Gnawed Whistle's step** must close on the kill (`toward`: a square strictly nearer by rows and columns), and the
  **The Mourning Band’s** must be into the fallen soldier's square (`to`). A step whose square is taken waits.
- **The Flat-Noted Bugle** keeps Battle Rhythm's streak through a draw-back (js/rules.js combatGrowth). An attack made with
  its kept attack keeps no other (the event's spent extra move names its source).
- **The General’s Sealed Envelope** counts "highest" among the movers standing as it falls: a tie for highest counts.

### Batch G: development and inheritance (the run's part)

These act between fights, as a won fight ends (js/run.js `catalogDevelop`, after the lessons of batch B) or as sanity
moves (`sanity()`), so a fight plays exactly as it did: only the Duelling Pistol Case counts anything in the fight, the ties
of each soldier of yours (`memo.unfinishedDuel`, from the clash record). What a relic teaches is learned at once by a
soldier that can hold it; what it offers waits behind the main reward as its own card (`run.catalogQueue`, shown by
`nextQueuedCard`): a lesson (choose who learns it), a mutation (choose who takes it) or a relic reward. A lesson or a
mutation card is passed for nothing (`passOnly`: no silver for passing it); the Burial Book’s relic card pays as a relic card
always has.

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Mass Grave Register (spec: The Nameless Dead) (`nameless_dead`) | common | The first soldier of yours down as a won fight ends, each floor, leaves one of its abilities as a free lesson after the reward: a soldier that can learn it takes it. The fallen keeps its own. | 2 lessons a floor. |
| The Will on the Casualty List (spec: The Last Testament) (`last_testament`) | uncommon | Win a fight in which two or more of your soldiers fell (each counted once), and a soldier standing at its end learns an ability. | 2 abilities a fight. |
| The Probate Stamps (spec: The Inheritance Tax) (`inheritance_tax`) | uncommon | Win, and the first soldier of yours down as the fight ends pays 3 silver for each of its ranks and 2 for each ability it holds, at most 24. | paid 2 times, at most 48. |
| The Cracked Mirror (`cracked_mirror`) | uncommon | Win a fight with less than half your most sanity left, and a soldier standing at its end may take a mutation, free, once a floor. | 2 mutations a floor. |
| The Three-Hand Confession (spec: The Madman’s Testament) (`madmans_testament`) | uncommon | The first time in the descent your sanity falls under three quarters of its most, under a half and under a quarter, a soldier of yours learns an ability each time. | 2 abilities at each mark. |
| The Unfinished Breviary (spec: The Unfinished Prayer) (`unfinished_prayer`) | uncommon, needs rites | The first mutation one of your soldiers takes each floor keeps one more reading of a rite: a fight that holds it has one more reading, which leaves the rite in your book. Each reading costs its sanity. | 2 readings kept. |
| The Duelling Pistol Case (spec: The Unfinished Duel) (`unfinished_duel`) | rare | Win a fight with two ties or more in it (equal ranks, or a tie the Wrenhaven Spirit Level (spec: The Great Leveller) made), and a soldier of yours that tied, if it stands at the end, learns two abilities. | 4 abilities a fight. |
| The Flour-Sack Flag (spec: The Humble Standard) (`humble_standard`) | rare | Win with no soldier of yours above rank 3 in the fight (a reserve that came on counts), and a free lesson follows the reward. | 2 lessons a fight. |
| The Silver Pyx (spec: The Last Communion) (`last_communion`) | rare | Win with one mover of yours left standing, and it learns two abilities. | 4 abilities. |
| The Sexton’s Burial Book (spec: The Ledger of the Departed) (`ledger_departed`) | rare | Every five of your soldiers that fall over the descent (each counted once in each fight) add a relic reward after a won fight, at most one a floor. | at most 2 a floor. |
| The Hathorne Hill Well (spec: The Well of Madness) (`well_of_madness`) | rare | Every sanity you recover comes back at half. Every 10 sanity you spend of your own will (Steel, rites, sightings you pay for, the Reading Room) offers a mutation to a standing soldier after a won fight, one a fight. | sanity still comes back at half; up to 2 mutations a fight. |
| The Spliced Portrait (spec: The Shattered Self) (`shattered_self`) | rare | Each mutation one of your soldiers takes also teaches it an ability. | 2 abilities a mutation. |
| The Victory Banquet Menu (spec: The Feast of Victory) (`feast_of_victory`) | legendary | Every win teaches a soldier standing at its end an ability. Resting at a rest site restores no sanity; nothing else changes. | 2 abilities a win. |
| The Oilcloth Will (spec: The Black Testament) (`black_testament`) | legendary | The first soldier of yours down as a won fight ends, each floor, passes each of its abilities (once each) to a soldier standing that can take it. The fallen keeps its own. | 2 soldiers a floor. |

Decisions:
- **"The first soldier down"** is the first of yours to fall in the fight (`f.fellUnits`, in order); it is no lost
  soldier, since pieces never die between fights. The Mass Grave Register and the Oilcloth Will count each floor
  (`run.nameless`, `run.testament`), the Cracked Mirror each floor (`run.mirror`); copies add uses in the floor.
- **Every mutation goes through one door** (`gainMutation`): the Reading Room, the Cracked Mirror and the Well's cards.
  The Spliced Portrait and the Unfinished Breviary read it there, so no source of a mutation is missed.
- **The Hathorne Hill Well** counts only sanity you spend of your own will (`wellSpend`: Steel, rites, paid sightings, the
  Reading Room, the Night-Ward Speaking Tube), never a loss or a Haunt; what it halves is every gain, the rest sites' and the inns'
  included.
- **The Three-Hand Confession** fires once at each mark in the descent (`run.madman`), however often sanity crosses it.
- **The Victory Banquet Menu** leaves the rest site's other services as they were; only its sanity is gone.

### Batch G2: the run's economy and what comes into your hands

These act between fights too, so no fight plays differently. One door takes a relic (js/run.js `acquireRelic`): a
relic you chose or bought, from a reward, the trader, a find or an event. A copy a relic makes (`giveRelic` alone: the
Cracked Alembic’s common, the Mechanism’s copy, the Book of Aliases’ mask) is never taken, so nothing here feeds on its
own output. The Museum’s Bell Jar and the Regimental History’s Last Page are counted where every relic's count is (`C.effCount`, with the
run's flags): both read the copies held, never an effective count, and neither touches the Twin Glass, the Copying Press
or each other (`C.MULTIPLIERS`). Neither has in-fight mods, so the stack sweep, which passes the Glass and the Press
separately, leaves them out as it leaves the doublers.

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Cracked Alembic (spec: The Philosopher’s Error) (`philosophers_error`) | uncommon | Each rare relic you take (a reward, the trader, a find or an event) brings a common relic with it, drawn at random. What it brings brings nothing more. | 2 common relics with each rare. |
| The Sitter’s Sketch (spec: The Unfinished Portrait) (`unfinished_portrait`) | rare | Pass a recruitment (a screen that offers soldiers) and a soldier of yours may learn an ability one of the offered soldiers holds, instead. | 2 abilities a pass. |
| The Twice-Written Muster Book (spec: The Book of Names) (`book_of_names`) | rare | Each soldier you recruit may inherit an ability a soldier of yours already holds; the one who held it keeps it. | 2 abilities a recruit. |
| The Schoolroom Slate (spec: The School of the Unpromoted) (`school_unpromoted`) | rare | A promotion a card offers (a reward or a veteran’s choice) may be taken as two abilities for that soldier, at its own rank, instead. | 4 abilities instead. |
| The Blank Commission (spec: The Unwritten Commission) (`unwritten_commission`) | rare | Each soldier you recruit of rank 3 or higher joins one rank lower on the line of rank (a 3 joins as a seer) and learns a rare ability it can hold. | still one rank lower; 2 rare abilities a recruit. |
| The Beetle Drawer (spec: The Obsessive Collector) (`obsessive_collector`) | rare | A relic reward may be taken as one more copy of a relic you hold of the same rarity instead. | a second copy changes nothing. |
| The Broken Press (`broken_press`) | rare | Each relic you take that you already hold (a reward, the trader, a find or an event) teaches a soldier of yours an ability. | 2 abilities a copy. |
| The Tooth-Lidded Box (spec: The Relic Eater) (`relic_eater`) | rare | At a rest site, feed it a relic you hold (not the one you began with, nor a curse): the relic is gone, and a soldier you choose learns three abilities. Once a night; the night stays yours. | 2 relics a night. |
| The Recruiting Sergeant’s Handbill (spec: The Devil’s Commission) (`devils_commission`) | rare | After every won fight, one more recruitment follows the reward. Every soldier you recruit costs 3 sanity; passing costs nothing. | 2 more recruitments a win; still 3 sanity a soldier. |
| The Patron’s Engraved Card (spec: The Monstrous Patron) (`monstrous_patron`) | rare | From Floor III, a won fight’s reward offers one more card: a rare relic. Each rare relic you take lowers your most sanity by 3 (never under 12). | 2 more rare cards a reward; still 3 a rare. |
| The Paper-Crowned Strongbox (spec: The King’s Ransom) (`kings_ransom`) | rare | Take 300 silver now. A won fight no longer pays its own silver; what relics, deeds and your expedition pay still comes. It cannot be sold. | 300 silver for each copy as it comes; a won fight still pays none of its own. |
| The Treasurer’s Scales (spec: The Unholy Treasury) (`unholy_treasury`) | legendary | At the trader, pay for a recruit, a relic or a provision with sanity, 1 for every 5 silver of its price. Not a provision that saves or gives back sanity; what you pay for in sanity cannot be sold. | 1 sanity for every 10 silver. |
| The Half-Drawn Mechanism (spec: The Unfinished Machine) (`unfinished_machine`) | legendary | Every third different relic you take (a reward, the trader, a find or an event) makes another copy of a relic you hold, drawn at random; the copies it makes count for nothing. | 2 copies every third relic. |
| The Museum’s Bell Jar (spec: The Museum of One Object) (`museum_one_object`) | legendary | Every three copies you hold of a relic count as four. Not the Twin Glass, the Copying Press, the Regimental History’s Last Page (spec: The Last Page) or itself. | every three copies count as 5. |
| The Regimental History’s Last Page (spec: The Last Page) (`last_page`) | legendary | Every other relic you hold counts twice (not the Twin Glass, the Copying Press or the Museum’s Bell Jar). No soldier joins you again, even once the page is gone. | every other relic counts 4 times. |

Decisions:
- **The Regimental History’s Last Page’s ban is permanent** (`run.lastPage`, set as a copy comes in): eaten by the Tooth-Lidded Box or sold, the
  page's doubling goes and the ban stays. Every door is shut: a recruit card (`offerWhy` names the page), the trader, the
  Devil's recruitment, the Asylum's admissions, litters, the Reading Room's changed recruit and the events whose option
  brings a soldier (`recruits: true`; `addUnit` refuses as the last guard). Reserves already held, the fallen getting up
  after a fight and soldiers raised in a fight are no recruits.
- **The Paper-Crowned Strongbox** pays its 300 for each copy that comes into your hands, a relic's copy too, once; the Twin Glass
  pays nothing. It cannot be sold, eaten or copied by the Mechanism, so its silver never comes back free of the drawback.
  The fight's own silver is drawn as always and then not paid, so nothing else in the run moves.
- **The Treasurer’s Scales** pays for the trader's cards only (recruits, relics, provisions), never a service, never a
  provision whose rules touch sanity (Laudanum, Smelling Salts), never the last sanity; the Counterseal's sanity for a
  first relic is not paid back on a sanity purchase; a relic bought with sanity cannot be sold (`run.sanityBought`).
- **The Patron’s Engraved Card’s** card is a rare or nothing (a draw that falls to another rarity is dropped); the most sanity
  never falls under the Reading Room's floor (12).
- **The Beetle Drawer** offers, on a reward's relic card, up to four relics you hold of its rarity that may still be
  dealt to you, the most held first. A copy taken so is taken (the Broken Press reads it).
- **The Schoolroom Slate** is a choice on the cards that offer a promotion (a reward's promotion card, a
  veteran's choice); the trader's Training and the rest site's Train are bought or chosen promotions, not offered ones.
- **The Blank Commission** reads the line of rank downwards (a 3 to a seer); a specialist, a levy, a 2, a 1 or a
  trap joins as offered and learns nothing. Abilities the lower role cannot run turn as a promotion's do.
- **Cards** these relics make (the Twice-Written Muster Book, the Sitter’s Sketch, the Handbill’s recruitment) wait with batch G1's: after the
  reward, or as a recruit room or the trader is left.

### Batch H1: the expedition's charges, abilities lent for a fight, the closed door and the silence

These play in the fight. A **charge** is a use of an expedition action the fight gave (its signature, Raise, Pick and
shovel, Steel: js/catalog-relics.js `CHARGES`, the side's own signature first, Steel last): The Garrison Collection Plate and the Coroner’s
Lantern give back a use spent, never past what the fight gave (`giveCharges`); with none spent the charge is owed (the
rule's memo, yours alone) and restores the next use spent as that action resolves (`acted`). An ability **lent** for a
fight (js/run.js `lendAbilities`, before `Engine.startBattle`, so a counted ability's uses are filled) replaces the
piece's quirks list and never its unit's, so nothing lent outlasts the fight, counts as learned or feeds a development
relic; the piece's card says what it holds for this fight only (memo.lent, yours alone).

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Garrison Collection Plate (spec: Blood Tithe) (`blood_tithe`) | uncommon | Every third soldier of yours to fall in a fight gives back one spent use of an expedition action (your signature, Raise, Pick and shovel, Steel). With none spent, it waits for the next one spent. | 2 spent uses back for every third to fall. |
| The Coroner’s Lantern (spec: The Lantern of Inquiry) (`lantern_inquiry`) | uncommon | The first rank 7 horror you identify in each fight gives back one spent use of an expedition action (your signature, Raise, Pick and shovel, Steel). With none spent, it waits for the next one spent. | The first 2 rank 7 horrors identified in each fight. |
| The Gibbering Idol (`gibbering_idol`) | uncommon | The first rite you read in each fight while under a quarter of your sanity is paid back in full. | The first 2 rites in each fight. |
| The Two Extra Mess Tins (spec: The Forbidden Muster) (`forbidden_muster`) | rare | Your expedition fields two more soldiers. Each soldier fielded past your usual line costs 4 sanity as the fight starts. | 4 more places, 4 sanity each. |
| The Misfits’ Tintype (spec: The Assembly of Misfits) (`assembly_misfits`) | rare | If no two movers you field share a rank, each starts the fight with one more ability, for that fight only. | 2 more abilities each. |
| The Speaker’s Gavel (spec: The Parliament of Fools) (`parliament_fools`) | rare | As you arrange, choose one of three common abilities (key L). For every three rank 1 and 2 movers you field, each of them it fits takes it, for that fight only. | 2 copies of the motion for every three. |
| The Barracks Door (spec: The Door That Closes) (`door_closes`) | rare | Every mover you field starts the fight with one more ability, for that fight only. No reserve or reinforcement enters while the fight lasts; the fallen may still rise. | 2 more abilities each. |
| The Inkless Contract (spec: The Contract of Silence) (`contract_silence`) | rare | The horrors learn nothing from your soldiers’ movement. You take no look of your own: no Prodding Rod, survey, the Runner’s Field Notes, the Missing Courier’s Dispatch, Jemmy, the Many-Pupilled Glass Eye (spec: The Omniscient Eye), Eyes on the horrors or kept look. | One contract binds as much as 2. |

Decisions:
- **The Lantern's 7** is the highest printed rank, never the highest the horrors field: that would tell you what they
  hold. A horror shown by a fight, a rule or an act counts, and so does one your notes narrow to a 7.
- **The Gibbering Idol** reads your sanity before the rite (under a quarter of your most), and its price is never paid,
  so the Hathorne Hill Well counts nothing of it. The Lucid discount applies first; the rest is what is paid back.
- **The Two Extra Mess Tins** adds two places a copy to the expedition's field (`fieldCap`), within the board's room (the
  rest wait and come out as ever). Each soldier fielded past the usual line, on the board or waiting, costs 4 sanity as
  the fight starts, counted by the Well as spending. The horrors' budget and the Dormitory Key read the field without the
  Mess Tins’ places, so places it adds and you leave empty weaken nothing and raise nothing.
- **The Misfits’ Tintype and the Barracks Door** lend an ability of tier 1 or 2 a piece can hold, drawn as a
  lesson is. The Door shuts every fresh piece for its holder in battle (js/engine.js `enter`, js/rules.js `kennelOut`): a
  reserve called up, a waiting soldier, a new piece; a fallen piece raised by its id still rises.
- **The Speaker’s Gavel** offers three common abilities a rank 1 or 2 of the lineup could take, drawn on the fight's
  seed (never the run's stream), and its motion cycles with L as you arrange (the first stands until you choose). Each
  full three rank 1 and 2 movers fielded give each of them it fits one copy: six give two.
- **The Inkless Contract** holds the Asylum's unreadable movement (the same rule, so it is never offered to the
  Asylum: `needs: 'readable'`) and shuts every look you could choose to take, through one bar on actions
  (`Engine.barAction`, read by `canAction` and `deployAction`, so neither you nor the horrors are offered one): the
  Prodding Rod, a survey, the Runner’s Field Notes, the Missing Courier’s Dispatch, the Jemmy, the Many-Pupilled Glass Eye, the Eyes turned on the
  horrors, every kept look and a look in place of an earned action. What shows of itself (a fight, a rule) still shows,
  and an earned Act may still move or attack.

### Batch H2: what rises, what is copied, what is given up

These raise the fallen, copy a soldier, lend a champion every reserve's ability, lay a relic on one soldier and take a
soldier for good. A soldier given up (the Pawnbroker’s Ticket, the Laughing Saint) leaves the roster for good, and you
confirm it first; nothing else here outlasts the fight. A copy or a risen soldier is **shown**: the horrors know what
came back, never what it was before. Each choice made as you arrange (keys Y, I and Z) is kept in your own memo, never
in the horrors' view (`Engine.PRIVATE_MEMO`).

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Empty Uniform (`empty_uniform`) | rare | The first soldier of yours beaten by exactly one rank in each fight comes back, shown and with its abilities, on an empty square of your back row. With none empty, it comes back when one is, until your next turn ends. | The first 2 beaten by one rank in each fight. |
| The Pawnbroker’s Ticket (spec: The Cursed Exchange) (`cursed_exchange`) | rare | Once in each fight (key F), give up a soldier of your reserve of equal or higher rank, for good, and a fallen soldier of yours rises, shown, on your rows. You confirm before it is done. | 2 exchanges in each fight. |
| The Laughing Saint (`laughing_saint`) | rare | At a rest site, offer it a soldier. Once in the descent, a loss that would leave you no sanity takes that soldier instead, for good, and leaves you 5 sanity. Never a soldier fighting, never your last. | 2 times in the descent. |
| The Officers’ Pier Glass (spec: The Mirror Battalion) (`mirror_battalion`) | legendary | As you arrange, choose a soldier (key Y). A copy of it, its rank and abilities, joins the fight on an empty square of your rows, if there is one. The copy learns nothing and is gone after the fight. | 2 soldiers copied. |
| The Struck-Through Roll (spec: The Company of One) (`company_of_one`) | legendary | As you arrange, choose a champion (key I). For the fight it holds one ability it can hold from every soldier that moves left in your reserve. | 2 champions. |
| The Twice-Signed Certificate (spec: The Two Deaths) (`two_deaths`) | legendary | Each soldier of yours comes back, shown, on your rows after its first death in each fight, if there is an empty square. Its second death is a death. | Each comes back after its first 2 deaths. |
| The Reliquary of Flesh (`reliquary_flesh`) | legendary | As you arrange, lay a rank relic you hold on a soldier (key Z). For the fight it counts twice for that soldier, and not at all for the rest. | 2 relics, each on its own soldier. |

Decisions:
- **The Empty Uniform** marks the soldier as the clash is settled (`attackResolved`, before the fallen leave the board)
  and stands it up again once it has fallen (`killed`), so a revenge or a trap after the clash is not counted. With no
  empty back-row square it is owed until your next turn ends, then lapses.
- **The Twice-Signed Certificate and the Empty Uniform** raise a soldier of the roster by its own id, so the Barracks Door never
  shuts them; neither raises a copy or any piece without a unit (`p.temp`). The Twice-Signed Certificate’s death with no empty square is
  spent all the same.
- **The Pawnbroker’s Ticket** is a counted action, as the Storming Ladder is (`uses`, one an exchange a copy): the soldier given
  up is in your reserve (never one fighting), of equal or higher rank than the one raised, and leaves the roster for good
  as the fight goes on (js/run.js `useAction`). The choice is shown and confirmed before anything is done.
- **The Laughing Saint** takes its offering at a rest site (the camp's card), never a soldier on the board and never the
  last soldier you have. It reads every loss of sanity (js/run.js `sanity()`): one that would leave you none leaves you 5
  and takes the soldier, once a copy in the descent. With no offering, nothing is saved.
- **The Officers’ Pier Glass’ copy** is a temporary piece (`p.temp`, no unit): it holds the soldier's rank and abilities,
  learns nothing, counts for no relic's development and leaves after the fight. It is placed as the lineup is locked,
  before the fight begins, so the Barracks Door does not shut it out.
- **The Struck-Through Roll** lends its champion, for each mover left in the reserve, one of that soldier's abilities the
  champion can hold (never a curse), drawn at random: the same lending as the Misfits’ Tintype (batch H1), so nothing
  outlasts the fight.
- **The Reliquary of Flesh** reads one of the catalog's rank relics you hold (the Mummer’s Crown, the Stairwell Pendulum and the
  rest, `Engine.RELIQUARY_KEYS`) and doubles it for one soldier and stops it for every other (`Engine.PIECE_MODS.hook`,
  read wherever a rule reads a piece's side mods). With a second copy a second relic goes on its own soldier.

### Batch I1: the Grand Army's veterans and the Kennel's pack

The first faction sub-batch (docs/RELIC_CATALOG.md section 2, faction relics). Each is dealt only to its expedition
(`party`). A **veteran** is a soldier of five kills or more (two before 8 Dec 2026), the Veterans' first milestone and the mark Colours of the Old
Regiment reads; a **dog** is one of the Kennel's pack (`C.STARTS.kennel.animals`: the Mastiff, the Terriers, the Mad
Dog). Permanent soldiers only: a piece the fight made (`p.temp`), a borrowed horror or a levy never counts and never
learns. Five of the six are the run's (js/run.js `veteranMilestones`, `catalogDevelop`); the Breeding Cage plays in the
fight (js/catalog-relics.js).

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Colonel's Epaulettes (`colonels_epaulettes`) | uncommon | Each ability a veteran learns by its kills comes two kills earlier: at the 3rd, 13th and 23rd kill, not the 5th, 15th and 25th. None comes twice. (Two kills, not one, since the milestones moved, 8 Dec 2026.) | Each ability 4 kills earlier, never before the 1st. |
| The Broken Colour-Staff (spec: The Broken Standard) (`broken_standard`) | rare | The first veteran of yours (five kills or more) down as a won fight ends, each floor, leaves two of its abilities: for each, you choose a soldier that fought and stands to learn it. The veteran keeps its own. | The first 2 veterans down each floor. |
| The Colonel's Will (`colonels_will`) | legendary | Each ability a veteran learns by its kills is learned too by another soldier of yours that can take it (the one holding fewest abilities). What it learns this way teaches no one else. | 2 other soldiers learn each ability. |
| The Breeding Cage (`breeding_cage`) | uncommon | Every third dog of yours to fall in a fight brings a Terrier onto your rows, shown, for that fight only: the first in each fight. A dog counts once; a Terrier it brought never counts. | The first 2 Terriers in each fight. |
| The Whelping Basket (spec: The Endless Litter) (`endless_litter`) | rare | Win a fight with three or more of your dogs standing, and a Terrier joins the pack for good. | 2 Terriers a win. |
| The Alpha’s Studded Collar (spec: The Alpha’s Death) (`alphas_death`) | rare | The first time each floor that your highest-ranked dog in a fight is down as you win it, each other dog of yours that fought and stands learns one of its abilities. The fallen dog keeps its own. | The first 2 times each floor. |

Decisions:
- **The Epaulettes** keep a soldier's milestones passed on it (`u.dev.vet`) from the first fight it ends under them, so
  a milestone already taken, at the old count or the new, never comes twice, and losing the relic later repeats
  nothing. A soldier that came in past a milestone at the old count (two kills, say) has it already. With neither the
  relic nor that record, the milestones are read as before and nothing is written on the soldier. The veteran mark
  (two kills) is unchanged: the Epaulettes move the abilities, not who is a veteran.
- **The Colonel's Will** gives the ability to the soldier of the roster holding fewest abilities that can take it (then
  the roster's order), a copy each, never the veteran itself, a levy or one already given it: no draw, so it spends
  nothing of the descent's random stream. Only the milestone abilities count (the flagged Veterans' choice is a
  promotion's alternative, not a milestone).
- **The Broken Colour-Staff** draws two of the veteran's ordinary abilities that a soldier standing could take (the run's
  stream, only while held), and queues a lesson card for each (`lessonCard` with a pool): up to three soldiers that
  fought and stand, yours to choose, or pass. A floor's turn is spent only when something is left.
- **The Breeding Cage's Terrier** is a fresh piece of the fight (`p.temp`, no unit): it enters shown on your rows (the
  back row first) and is gone after the fight. A dog raised and fallen again counts once; a Terrier the Cage brought, a
  copy made by the Officers’ Pier Glass and a soldier that is no dog never count. The Barracks Door shuts the Terrier out (the dog
  still counts), and with no empty square that third dog brings none. Its count is kept in your memo, never the
  horrors' view (`Engine.PRIVATE_MEMO`).
- **The Alpha** is the highest printed rank among the permanent dogs fielded (a reserve that came on counts); with
  several at that rank, the first of them down. Each other dog that fought and stands learns one of its abilities it
  can take, drawn; a floor's turn is spent only when one learns.
- **The Whelping Basket’s Terrier** is a recruit as the Kennel's litters are (`recruitUnit`), so the Regimental History’s Last Page shuts it.

### Batch I2: the Dig's finds, its digging and its burrows

The second faction sub-batch, dealt only to the Dig (`party: 'dig'`). A square **dug out** is one Pick and shovel knocks
down (the action `demolish`, read as it resolves: the `acted` event); a **find** is one of the Dig's buried finds,
hidden in the shelving as each fight begins and held by the run alone (`run.fight.buried`), never by either side's
view. Four play in the fight (js/catalog-relics.js, and the burrow in js/rules.js and js/engine.js); the Journal and
the Monograph are the run's (js/run.js `digAt`, `beginFight`, `endFight`).

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Surveyor's Journal (`surveyors_journal`) | common | Each buried find you uncover restores 3 sanity at once, whether or not the fight is won. | 6 sanity a find. |
| The Bricked-Up Tin Trunk (spec: The Buried Hoard) (`buried_hoard`) | common | The first three different squares you dig out in each fight pay 8 silver each. A square raised again and dug out again pays nothing more. | The first 6 squares in each fight. |
| The Navvy’s Pick (spec: The Endless Pick) (`endless_pick`) | uncommon | Every second different square you dig out in a fight gives back a use of Pick and shovel. A square raised again and dug out again counts once. | 2 uses back, never more than you spent. |
| The Pencilled Plan (spec: The Moving Earth) (`moving_earth`) | uncommon | Each of the first two squares you dig out in each fight keeps a move of the earth: on a later turn, for no move or action, move a shelf of the middle rows to an empty square there. The board is never cut in two. | The first 4 squares in each fight. |
| The Undercroft Catalogue (spec: The Library Beneath the Library) (`library_beneath`) | rare | Your burrow may be cut twice more in each fight: once the first two mouths are joined, two more make a second burrow of their own. A mouth leads only to the other mouth of its own burrow. Either side may step through. | 2 more burrows. |
| The Archaeologist’s Monograph (spec: The Archaeologist’s Folly) (`archaeologists_folly`) | legendary | Twice as many finds are buried in each fight. Each find you keep as you win costs 3 sanity; one that would leave you none is left in the spoil. | 3 times the finds, 3 sanity each kept. |

Decisions:
- **Different squares.** The Trunk, the Pick and the Pencilled Plan each keep the squares they have counted (your memo,
  never the horrors' view: `Engine.PRIVATE_MEMO`), so an obstacle raised again on the same square (an Engineer's Kit, a
  move of the earth) and dug out again is never a new one. The spec's 24 silver a fight is the Trunk’s three squares a
  copy, 8 each, paid through the catalog's purse (`catalogPay`).
- **The Navvy’s Pick** gives back what was just spent (`fx.gain`, never past the uses the fight gave), a use a copy,
  at the second, fourth, sixth different square.
- **The Pencilled Plan** keeps its move instead of spending it at once: Pick and shovel ends the turn (unless the flagged
  maneuvers keep it), so the move of the earth waits for a later turn of yours, banked with no lapse, and is a free
  action (no move, no action of the turn's; under two actions a turn it is neither). It moves a shelf of the middle rows,
  as Laying the walls does at placement: never an Eye, a barricade, a burrow's mouth or flood, never onto a piece or a
  mouth once cut, and never so the board is cut in two or either side is left nothing to do (the Engineer's Kit's own
  check, `Engine.barricadeOk`). The move itself is public (the shelf moves in plain sight); what is kept is yours. A
  buried find in the shelf moves with it, still unknown to anyone (js/run.js `actionCosts`). Shown on the board as the
  placement walls are (a shelf, then a lit square).
- **The Undercroft Catalogue** makes the burrow a list of networks: the mouths in the order they were cut, each
  two a network (js/engine.js `burrowPairs`; `burrowPair` is the first). The third mouth is cut only once the first two
  are joined, so no mouth is ever ambiguous; a step into a mouth comes out by its own network's other mouth only, one
  square as before, and nothing chains. A network whose shelf is dug out stands no more; the other still stands. Each
  copy adds two uses of the burrow and one network. With no Library the burrow is what it was (two mouths, one network),
  and the flagged burrow run now fires as any network is joined (with one network, as before).
- **The Surveyor's Journal** pays as the find is uncovered (Pick and shovel or a tunnel under it), won or lost; the
  Excavator ability still pays its own sanity at the win. Under the Hathorne Hill Well the recovery is halved, as every
  recovery is.
- **The Archaeologist’s Monograph** buries the finds once more a copy (`buryFinds`, as many as the middle rows' shelving
  holds), drawn on the run's stream only while held. "Recovering" a find is keeping it as the fight is won: 3 sanity
  each, counted as spent (the Hathorne Hill Well). A find whose price would leave you no sanity is left in the spoil, not
  taken (the descent is never lost to a find, and the Laughing Saint is never called on for one); a lost fight keeps
  nothing and costs nothing.

### Batch I3: the Burglars' crew

The second faction sub-batch built (section 2, faction relics), all six dealt only to the Burglars (`party`). Three play
in the fight (js/catalog-relics.js): the Boston Calling Card, the Crooked Purse and the Stolen Signet’s record.
Three are the run's (js/run.js): the Two-Handed Bill of Sale at the trader, the Unpriced Auction Catalogue at the fence, and the Turncoats’
Ledger and the Stolen Signet’s lesson as a fight is won (`crewAfterFight`, called from `catalogDevelop`). Each
in-fight count is kept in your memo and never in the horrors' view (`Engine.PRIVATE_MEMO`), and each firing is seen by
its owner alone.

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Boston Calling Card (`boston_calling_card`) | common | The first attack of yours in each fight that wins as a backstab, or made in a disguise, gives back a disguise. In the fight, free of the turn, a hidden soldier of yours that moves may put it on: a face your army could show. | The first 2 such attacks in each fight each give back a disguise. |
| The Crooked Purse (`crooked_purse`) | uncommon | The first horror destroyed by a horror you bribed, in each fight, gives back half that bribe in silver. | The first 2 horrors so destroyed in each fight. |
| The Two-Handed Bill of Sale (spec: The Crooked Contract) (`crooked_contract`) | uncommon | A relic bought at the trader takes a quarter off the next recruit you buy; a recruit bought takes a quarter off the next relic. Something bought at a discount gives none. | 2 quarters off the next one; all of it at four. |
| The Unpriced Auction Catalogue (spec: The Black Auction) (`black_auction`) | rare | Each relic you sell to the fence offers a choice of relics one rarity lower (none for a common). A relic won this way can never be sold. | 2 choices for each relic sold. |
| The Stolen Signet (spec: The Stolen Inheritance) (`stolen_inheritance`) | rare | The first time in each fight that your assassin attacks and destroys a horror already shown, above rank 1 and holding an ability, the assassin may learn one of its abilities for good when the fight is won. | The first 2 assassinations in each fight. |
| The Turncoats’ Ledger (spec: The Price of Loyalty) (`price_of_loyalty`) | legendary | A horror you bribed that stands when a fight is won may join your roster for good, keeping the abilities it can hold, for 40 silver more. | Each joins for 10 silver less a copy past the first, never under 10. |

Decisions:
- **The Boston Calling Card** counts an attack of yours (never a bribed horror's) that wins as a backstab (the
  Burglars' own, from the horror's side) or that a disguised piece made. Its disguise is put on through a free action
  (`bostonCallingCard`, key C, held only with the relic, and no counted use: the disguises waiting are the memo's) by a
  hidden soldier of yours that moves, wears no face, was never bought and that no rule bars from a face
  (`Engine.unmaskable`). The face is a moving rank other than its own that the army holds and has room to show
  (`Engine.maskRoom`, the deploy's count); where faces do not hold (no `masksHold`), only a face that could have moved as
  far as the piece has. The choice reads only what both sides can see (the army's counts, the piece's public steps),
  never the horrors' private facts: a face the horrors have already disproved for that piece simply does not fool
  them, as a deploy's would not. The engine gains one effect for it, `fx.mask` (a face put on in the fight), which
  touches nothing else.
- **The Crooked Purse** reads each bribe's price from your memo (`memo.bribes`, by the bought piece), written by the run
  as the bribe is paid and only while the Purse is held; a bribe with no price written down (a built position, a
  bribe paid before the Purse came) gives nothing back. Half is rounded down; the silver is paid by the catalog's payout
  (`catalogPay`), on either side's move.
- **The Two-Handed Bill of Sale** keeps the discounts waiting on the run (`run.contract`: one for the next recruit, one for the
  next relic). A purchase at a discount spends its own and gives none, so the two never feed each other, and a second
  full-price purchase does not raise a discount already waiting. The discount is on the shelf's price after the
  Quartermaster’s Requisitions’ (`Run.shelfPrice`, which the shop shows), and the Treasurer’s Scales’ sanity price reads it too.
- **The Unpriced Auction Catalogue** draws each choice as an event's relic is drawn (never a legendary, never a Standing Order,
  nothing toward pity) at exactly the rarity below, and only while a relic of that rarity is left to draw: the draw never
  falls to another rarity. It uses the descent's random stream only while held. A relic taken from the auction is
  marked (`run.auctioned`, copies by relic) and the fence refuses it, so the auction never feeds itself; a bought copy of
  the same relic can still be sold.
- **The Stolen Signet** counts the Red Fuse's assassination (an assassin attacks a horror above rank 1 and wins)
  of a horror already shown before the attack, by an assassin of the roster (never a piece the fight made or a bought
  one). The horror's abilities were the fight's to show (an attack shows them); what the assassin can learn is filtered
  as the fight is won: an ordinary ability (earnable, common to rare, never a curse) it can hold, offered as a lesson
  card, passed for nothing.
- **The Turncoats’ Ledger** offers each bribed horror standing as a won fight ends (never the Volume) as a recruit card
  with its price on its head; the purse is checked as it is taken, and the card waits if it is short. It keeps the
  ordinary abilities its role can hold. The Regimental History’s Last Page shuts it: no card is offered. The bribe stays a fight's loan
  without it, and the card shows the horror's role only after the fight is over.

### Batch I4: the Order of the Quiet Tide's sacrifices, floods and risings

The fourth faction sub-batch, dealt only to the Order (`party: 'order'`). A soldier **given up** is one of yours you
give by your own act: the one the Hymn sings away (it falls, cause `hymn`), or a Martyr of yours that falls in an attack
it made; an ordinary fall is never one. A horror **drowned** is one that steps onto a flood of yours (killed, cause
`tide`). A **rising** is any soldier of yours standing up again by its id (the engine's `rises` hook: the Raise, the
Drowned, the Twice-Signed Certificate, the Pawnbroker’s Ticket and the rest). Five play in the fight (js/catalog-relics.js); the Altar's
halving is paid by the run (js/run.js `riteCost`, `readRite`) and the Gospel's mutation kept by it (`returnedAfterFight`).

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Salt-Stained Altar (`salt_altar`) | common | The first soldier you give up in each fight (sung away by the Hymn, or a Martyr fallen in its own attack) halves the sanity of the next rite you read in that fight, rounded down. | The first 2 given up in each fight, a rite halved for each. |
| The Inked Tide Chart (spec: The Black Estuary) (`black_estuary`) | common | The first horror drowned in your flood in each fight gives back a use of Raise you spent. With none spent, it waits for the next one spent. | The first 2 horrors drowned in each fight. |
| The Drowned Rosary (`drowned_rosary`) | uncommon | The second rising of a soldier of yours in each fight (the same soldier risen twice counts twice) gives back a use of Raise you spent. With none spent, it waits for the next one spent. | Every second rising, the first 2 times in each fight. |
| The Seawater Gospel (spec: Gospel of the Returned) (`gospel_returned`) | rare | The first time each soldier of yours rises in a fight, it takes a mutation it lacks, for that fight. If it then wins a clash and stands as you win, the mutation is its own: the first in each fight. | The first 2 mutations kept in each fight. |
| The Many-Named Anatomy Chart (spec: The Flesh of Many) (`flesh_of_many`) | legendary | When the Hymn sings two soldiers into one, the one sung away takes the other’s abilities too (those it can hold), for the fight: raised again, it holds both. What this gives is never sung on to another. | One Flesh joins as much as two (a second copy adds nothing: it is not offered once held). |
| The Breakwater Crown (spec: The Drowned Kingdom) (`drowned_kingdom`) | legendary | Each horror drowned in your flood floods every empty square beside where it went under (never water, a piece, a flood or an Eye). A horror floods only once. | Every empty square within 2 steps. |

Decisions:
- **A soldier given up** is defined narrowly, as the catalog asks: the Hymn's vessel and a Martyr fallen attacking (the
  Martyr's own act: whatever destroys it is destroyed too). A soldier lost defending, drowned, or losing an ordinary
  attack is not. The Altar banks a halving in your memo (`saltAltar.n`, yours alone) and the run spends one on the next
  rite read in that fight (`run.fight.altarUsed`): the price is the rite's after the Lucid discount, halved and rounded
  down, and the Gibbering Idol pays back what is left. The rite's cost shown and checked (`riteCost`) is the halved one.
- **A use of Raise given back** (the Tide Chart, the Rosary) follows batch H1's charges: one spent, never past the fight's
  count (`mods.raise`); with none spent it is owed (your memo) and comes back as the next Raise is used.
- **The risings** are read through the engine's `rises` hook, so every legitimate rising counts, whatever raised it. The
  hook runs inside the rising with no effects of its own, so the Rosary's use and the Gospel's mutation are given there
  (as the Borrowed Uniform's mark always was) and told after the move, action or turn's end that raised
  (`memo.orderNews`, yours alone). The Rosary counts every rising, the same soldier's again included; what it gives is
  bounded by its copies, never by the risings, so no raising pays for itself without end.
- **The Seawater Gospel’s mutation** goes on the piece for the fight only (never the roster's soldier), drawn on the
  rules' dice among the mutations it lacks and can hold. It is a mutation in the fight (the Black Glass Chalice sees it),
  but no relic that reads a mutation taken (the Spliced Portrait, the Unfinished Breviary) counts it until the run makes it
  the soldier's own through `gainMutation`: after a won fight, for a soldier that won a clash after rising and stands
  at the end, the first in rising order a copy. A piece with no roster soldier (one the fight made) takes none.
- **The Many-Named Anatomy Chart** does not repeat the Hymn: the Hymn already gives the one that stays both pieces' abilities. The
  Flesh gives the one sung away the abilities the other held that it lacks (by the abilities' own fits: a hook from
  js/content.js, `Engine.quirkFits`), through a new effect, `lend` (a piece's abilities for the fight, never its
  unit's). What it lends (`memo.fleshOfMany`, yours alone) is never sung on: a later Hymn takes back from the one that
  stays the lent copies the base Hymn carried in, and replaces the vessel's earlier lending rather than adding to it, so
  the same two sung again stay as they were and nothing grows from Hymn to Hymn. A second copy would only multiply
  what it lends, which the relic forbids, so it declares `max: 1`.
- **The Breakwater Crown** floods each empty square within a step a copy of where the horror went under (orthogonal
  steps; never water, a piece, a flood or an Eye; never the square itself), once a horror. Its floods are ordinary
  floods of yours, public, and spread only as floods spread (the Lucid tide) or by another horror drowned.

### Batch I5: the Alienist's Asylum's restraints, admissions and diagnoses

The fifth faction sub-batch, dealt only to the Asylum (`party: 'asylum'`). The **Restraint** (G) straps a shown horror
down until its army loses another piece; the run charges the **Seize** (H, under half sanity) and **Committal** (a
restrained horror turning) in sanity, and **admission** (after a master) takes a horror into the roster for good. The
Restraint's hold is now one function, `Engine.restrainOne` (js/rules.js), which the Restraint and the Night Nurse’s
Report both call; its record for Committal is unchanged. Five play in the fight (js/catalog-relics.js); the run
(js/run.js) charges the Night Nurse’s Report, takes the Thesis's credit off its prices (`thesisPrice`, `thesisTake`), gives back
admission's price (`admit`), writes the former horrors as each fight starts (`catalogStart`) and develops them after it
(`catalogAfterFight`).

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Unfinished Casebook (`unfinished_casebook`) | common | The first horror you restrain in each fight shows the two hidden horrors that move nearest it. | The first 2 horrors restrained in each fight, two shown for each. |
| The Admission Ledger (`admission_ledger`) | uncommon | A horror admitted for good gives back the sanity it cost, and 2 more. | The price back, and 4 sanity more. |
| The Leather Restraints (`leather_restraints`) | uncommon | One more Restraint in each fight. | 2 more Restraints in each fight. |
| The Day-Room Clock (spec: The Lucid Interval) (`lucid_interval`) | uncommon | Under half your sanity, one more Seize in each fight. | 2 more Seizes in each fight. |
| The Doctor's Thesis (`doctors_thesis`) | rare | Every two horrors you identify take 2 sanity off your next Seize, Committal or Night Nurse’s Report. | 4 sanity off for every two. |
| The Clawed Case File (spec: The Reversal of Diagnosis) (`reversal_diagnosis`) | rare | A former horror of yours restores 3 sanity at its first kill in each fight, and learns at every third kill. | 6 sanity at its first kill; 2 abilities at every third. |
| The Night Nurse’s Report (spec: The Collective Delusion) (`collective_delusion`) | legendary | Under half your sanity, the first time in each fight (key W), pay 6 sanity to restrain every shown horror with two of your soldiers beside it. | The first 2 times in each fight. |

Decisions:
- **The Casebook's two horrors** are the hidden horror movers nearest the one restrained (orthogonal steps), ties broken
  by the rules' own dice (`nearestHidden`, as the Slinger’s Pebble and the Miskatonic Handbell), never the run's random stream. They are
  shown inside the action itself, so they are known when the action is read: every identification rule (the Thesis,
  batch D's counts) sees them, and Clinical Insight (js/expansions.js) treats a restraint whose Casebook showed a horror
  as reconnaissance (`Engine.casebookRead`). A restraint that showed none is not. The count (`memo.casebook`) and the
  marker (`memo.casebookShown`) are yours alone; the horrors shown are public, as any shown horror is. The Report’s
  restraints count: its first restrained horror (in id order) is read as the Restraint's would be.
- **The Admission Ledger** does not charge the price at all (the purse must still hold it, as before: admission is
  refused at or under the price), so nothing counts it as spent or lost (the Hathorne Hill Well, the Three-Hand Confession,
  the Laughing Saint see nothing); the 2 sanity a copy are a recovery, halved under the Well like any other. The
  ability Admission keeps (the admissionAbility flag) is part of the price given back.
- **The Leather Restraints and the Day-Room Clock** add uses through the actions' own counts (`uses`): nothing without
  the Restraint or the Seize, and the horrors' turn is untouched. The Seize still needs half your sanity or less, so the
  Interval adds no action above it. The Seize's price is charged for each use, as before.
- **The Doctor's Thesis** counts horrors newly identified in the catalog's terms (batch D: shown by the fight, a rule or
  an act, or narrowed to one kind; each horror once a fight; never one known as the fight began) and writes 2 sanity of
  credit a copy for every second one (`memo.doctorsThesis`, yours alone). The run takes the credit off the next price it
  charges among the Seize, Committal and the Report, never under nothing, and spends from the credit only what it took
  (a `doctorsThesis` entry, kind `spent`); what is left waits for the next. The price an action pays is read before the
  action, so credit its own identifications write goes to the next one; Committal is charged after the move that turned
  the horror, so credit that move wrote counts. The sanity saved is never counted as spent. Treatment costs nothing (it
  pays back), so the Thesis has nothing to take there. The credit lasts the fight.
- **The Clawed Case File** reads soldiers admitted for good (`unit.admitted`); the run writes their units as the
  fight starts (`memo.reversal.former`, yours alone). Every kill one makes is counted (a strike, a kept attack and an
  earned action's kill alike: the engine's `killed` event); its first in each fight pays 3 sanity a copy. After the
  fight, won or lost, its kills are added to its own record (`u.dev.reversal`) and every third teaches it an ability a
  copy, as the Coward's Medal teaches.
- **The Night Nurse’s Report** is an action (W, a counted action: `uses` one a copy, declared in test/nocaps.test.js),
  usable under half your sanity on your turn when a target exists. Its targets are the shown horrors that move, not
  already held, with two or more of your soldiers that move orthogonally beside them: shown only, as the Restraint's
  are, so a hidden horror's place never tells whether it moves. Each is held by the Restraint's own rule for as long
  (until its army loses another piece). Without the committalRecords flag the Restraint keeps one Committal record, the
  last written, and so does the Report. It is one action: Compulsion (read on the Restraint and the Seize) gives
  nothing for it. The run charges 6 sanity (less the Thesis's credit), refused when the purse cannot pay it and keep
  some; it is sanity lost and spent (the Well counts it).

### Batch I6: the Machinist's Works' gears, restorations and steam

The sixth faction sub-batch, dealt only to the Works (`party: 'works'`). A machine **restored** is one the Overhaul (the
Works' signature, key G) stands up again, face down on the back row: the `acted` event names it. An **engine** is what
the steam rule reads (`Engine.isEngine`: the 7 and the 6 of the Works, or a soldier with a boiler); a machine that is no
engine holds no steam. The **train** is the one coupled at placement (`memo.train`, its lead first); its cars never move
by themselves. Four play in the fight (js/catalog-relics.js); the Gear is the Workshop's (js/run.js `fitPrice`, `fit`),
the Foundry Plan the won fight's (`worksAfterFight`), and the Patent's parts are paid by the run as the fight is won.

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Interchangeable Gear (`interchangeable_gear`) | common | At a rest site, each fitting you buy at the Workshop for its full parts makes the next fitting you buy there cost half its parts, rounded up. A fitting bought at half makes none cheaper. | Each fitting at full parts makes the next 2 there cost half. |
| The Salvager’s Patent (`salvagers_patent`) | uncommon | A machine the Overhaul restores comes back with a steam, if it is an engine. Its first kill after that in each fight gives 2 parts as you win. | 2 steam on its return, 4 parts for its first kill. |
| The Coupling Pin (`coupling_pin`) | uncommon | When your train’s lead engine wins an attack, each engine coupled behind it that is not at full steam takes one steam. Each takes at most one in each turn of yours. | Each engine behind takes up to 2 steam in each turn of yours, one a winning attack. |
| The Foundry Plan (spec: The Factory Below) (`factory_below`) | rare (floor 3) | After a won fight, you may build one machine from three patterns, each a machine with its fittings, for the parts it names. It joins as any recruit does. | 2 cards of patterns after each won fight. |
| The Patent Drawing of a Man (spec: The Patent of Immortality) (`patent_immortality`) | rare (floor 3) | A machine the Overhaul restores takes a Workshop fitting it lacks and can take, for that fight only: the first time each machine is restored in each fight. | The first 2 restorations of each machine in each fight. |
| The Model Engine Under Glass (spec: The Perpetual Engine) (`perpetual_engine`) | legendary | An engine of yours that wins an attack spends one steam, not all of it. A win at full steam still rolls on, and leaves the engine one short of full. | One engine-house keeps the steam as much as two (a second copy adds nothing: it is not offered once held). |

Decisions:
- **The Model Engine Under Glass** needs the steam an attacker held as it struck, which the engine spends before the clash: the
  `attackResolved` event now carries it (`steamHeld`, a shared change; nothing else reads it). The roll-on is read as
  the engine strikes, so a win at full steam still rolls on and leaves it one short of full: the roll-on comes back only
  as steam is built again (a turn it waits), never by the attack it gave, so no chain runs without end. A second copy
  could only keep more, past the cap, so it declares `max: 1`. A loss, a tie or a quiet move spend it all, as ever.
- **The Salvager's Patent** gives its steam only to an engine (a machine that is no engine holds none) and never past its
  cap. The first kill of each machine it restored banks its parts in your memo (`salvagersPatent`, yours alone); the run
  adds them only as the fight is won (beside the Salvage Arm), so a lost descent pays nothing.
- **The Coupling Pin** reads the lead's winning attack only (a car cannot attack). Each car takes one steam a winning
  attack, and at most a copy's worth in each turn of yours (`memo.couplingPin`, yours alone, by the turn's count), so a
  lead rolling on wins twice and still fills a car one a copy. A steam given is no attack and no move: nothing it gives
  gives again. A car at full steam takes none.
- **The Patent Drawing of a Man** draws on the rules' dice (`Engine.ruleRand`), and only while held, so with it not held
  no fight draws differently. The fitting is the Workshop's (armour, gears, plating; the steam fittings for an engine; a
  boiler for a machine that is no engine; a flagged fitting only while its flag is on), one the machine lacks and can
  hold (`Engine.quirkFits`). It is the piece's for the fight (batch I4's `lend`) and named on its card as lent
  (`memo.lent`): the roster's soldier never holds it, so nothing it gives outlasts the fight. A piece with no roster
  soldier (one the fight made) takes none.
- **The Foundry Plan** draws its three patterns on the run's stream, and only while held, among the machines the
  expedition's Overhaul knows (`C.STARTS.works.machines`; six patterns, 5 to 12 parts, in `Run.FACTORY`). A pattern's fittings are checked as
  any gained ability is (`gainWhy`). It is a recruit's card (the Regimental History’s Last Page shuts it, as every recruit) priced in parts:
  a unit offer may now name `parts`, refused while you hold fewer and paid as it is taken (`unitWhy`, `takeOffer`).
- **The Interchangeable Gear** is the rest site's Workshop only (the cards that refit after a reward are untouched): the
  discount waits on the rest site it was earned at and lapses when you leave. The price the Workshop shows and checks is
  `Run.fitPrice`; a fitting bought at half earns no discount, so the Gear never pays for itself.
- **Hidden information.** Every firing is seen by its owner only, and the memo's new keys are private
  (`Engine.PRIVATE_MEMO`). A restored machine comes back face down: the horrors' view hides its steam and its abilities,
  the lent fitting included, as for any hidden piece.

### Evolutions (part E1): the Mercy Ledger, the Gamekeeper’s Tripwire, the Draft Wheel and the Engineer's Kit

The first eight of the catalog's evolution branches, each behind its own flag (batch `E1`), on the Quarrymen’s Dynamite’s card
rather than a new system. `Content.EVOLUTIONS` lists each base and its branches in the order a card shows them, the
Quarrymen’s Dynamite’s two first; a branch's record carries `evolution` (its base) as the Red Fuse's does.

**The offer** (`Run.evolutionCard`, read by the classic master's spoils and by the reward economy's alike). At a master,
from Floor III, while no legendary pity is owed (the classic spoils; the economy's card is never held back by pity), a
card is due in one master's room in three by a hash of the descent's seed, the floor and the room (`'Dynamite evolution'`, as before). A base may evolve while it is held, no branch of it is held, and at least one of its branches
is open: its flag on, its expedition's (a faction branch: none yet) and its floor reached. With one such base the card
is its own; with several, one is chosen by a second hash of the seed, the floor and the room (`'evolution base'`).
Neither hash draws from the descent's random stream, so every other draw is as it was. The card shows the base's open
branches; taking one closes the base (`offerWhy`: "The original relic must be held with no evolution yet."), so the
two exclude each other. A branch is never dealt by a pool, the trader, the fence (which will not buy one either), the
Antiquary, an event or the Half-Drawn Mechanism (`relicOpen`, `machineCopies`). The pending card is saved with the
screen and survives a load (`sanitize` keeps an evolution card whose branches it knows). With every E1 flag off, the
only base that evolves is the Quarrymen’s Dynamite, on exactly the rooms it did.

| Branch | Base | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Book of Pardons (`book_of_pardons`) | Mercy Ledger | The first time each soldier of yours draws back from an attack in a fight, recover 1 more sanity. A soldier that has drawn back in two different fights learns a compatible ability, and again at every second fight after. | n more sanity for each soldier's first draw-back; n abilities at every second fight. |
| The Book of Cowards (`book_of_cowards`) | Mercy Ledger | The first time each soldier of yours draws back from an attack in a fight, it fights two ranks higher for the rest of the fight. | 2n ranks. |
| The Listening Wire (`listening_wire`) | The Gamekeeper’s Tripwire | When one of your traps destroys a horror that attacked it, the two hidden horrors that move nearest the square it attacked from are shown. | 2n horrors shown. |
| The Wireman's Purse (`wiremans_purse`) | The Gamekeeper’s Tripwire | When one of your traps destroys a horror that attacked it, take 8 silver. | 8n silver. |
| The Spare Slips (spec: The People’s Muster) (`peoples_muster`) | The Draft Wheel | Each time the Draft Wheel stands a soldier up, the next lowest of your fallen 1s and 2s stands up with it, face up on your back row, where there is room. | n more with each conscript. |
| The Picked Slips (spec: The Chosen Muster) (`chosen_muster`) | The Draft Wheel | Each soldier the Draft Wheel stands up holds one more ability it can take, for the rest of the fight, and keeps a free step to an empty square for your turn. | n abilities and n free steps for each conscript. |
| The Engineer’s Wheeled Gabion (spec: The Wandering Bastion) (`wandering_bastion`) | Engineer's Kit | In each fight the Kit has as many uses again, and these come first and are free: raising or clearing with one leaves your turn's move. | n free uses for each of the Kit's own. |
| The Engineer’s Iron Mantlet (spec: The Iron Bastion) (`iron_bastion`) | Engineer's Kit | A soldier of yours attacked while beside a barricade your Kit raised fights two ranks higher. | 2n ranks. |

**Under the classic and the revised base.** The repository holds only the classic four bases: the Mercy Ledger's 2
sanity on the first draw-back of each fight, the Gamekeeper’s Tripwire’s comparison where a trap destroys its attacker, the Draft Wheel’s
rising at every third fall, the Kit's barricade (J). No revision of any of them exists behind a flag
(`js/revisions.js`, `js/expansions.js`), so each branch is built on the classic base and adds to it; none repeats the
base's own effect. The catalog's revised Mercy Ledger (movement after a draw-back) is not built: when it is, both Books
still play as written, since they read the draw-back itself and never the Ledger's payout (the Book of Pardons' sanity
would then be the only sanity a draw-back pays, the Book of Cowards' rank would sit beside the revised Ledger's
movement). The Gamekeeper’s Tripwire, the Draft Wheel and the Kit have no revision in the catalog; their branches read their triggers as
they play now.

Decisions:
- **Copies.** A branch's own copies scale it (its stack line says how); the base's copies keep scaling the base (the
  Ledger's sanity, the Gamekeeper’s Tripwire’s radius, the Draft Wheel’s risings, the Kit's uses), so nothing is counted twice. This differs
  from the Red Fuse (uses by effective Quarrymen’s Dynamite copies), whose base adds nothing more with copies; the Engineer’s Wheeled Gabion
  is the one that reads the base's copies, as its rule is "as many uses again". The doublers double a branch as any
  relic (`relicEffects`); the Copying Press does not touch it (it is no ability).
- **The Books** count a draw-back from your own attack by a moving soldier that stands (`result 'withdrew'`, whatever
  gave it: a seer, Wary, the Lantern, Steel, the Deserter’s Discharge Paper), once a soldier in each fight (memo, yours alone).
  The Book of Pardons' sanity is paid by the catalog's purse (`catalogPay`); the fights are counted on the soldier's
  record (`u.dev.pardons`) as a fight ends, won or lost, and every second one teaches an ability a copy (tiers 1 to 3,
  as the Coward's Medal does) and begins again. The Book of Cowards' ranks are its own mark (`combatMark.cowardsBook`),
  public only where a fight has shown the soldier, as every mark. The Books play while held; they are dealt only while
  the Ledger is held.
- **The Gamekeeper’s Tripwire’s branches** fire on the Gamekeeper’s Tripwire’s own trigger (your trap destroys a horror that attacked it, on any turn,
  the Gamekeeper’s Tripwire held), never on a Warden's or a Bell Snare's alone. The Listening Wire shows the hidden horror movers nearest
  the square the horror attacked from (ties by the fight's own draw), never the Volume or a trap, and never one already
  shown, so no horror is shown twice for it. The Purse's silver is paid by the catalog's purse.
- **The Draft Wheel’s branches** are written into the Draft Wheel’s rising itself (`js/rules.js`), since a second rule could
  not see the soldier it stood up in the same event. The Spare Slips’ soldiers are the next lowest fallen 1s and 2s
  not yet raised in that event, each on the nearest free square of your back row (none where the row is full); they
  are no conscripts, so they raise no more, owe nothing and are not counted as falls. The Picked Slips’ abilities are
  drawn by the run as the fight starts (`lendAbilities`: for each 1 and 2 fielded, an ability of tiers 1 and 2 it can
  take, by the descent's random stream and only while the Picked Slips and the Draft Wheel are both held), kept in your
  memo (`memo.chosenMuster`, yours alone) and lent as it stands up, its first rising only (`fx.lend`: on the piece, never
  its unit, so nothing lasts past the fight; written in `memo.lent` for its card). The free step is kept in the bank
  (key J, a step to an empty square, no move of the turn's). The catalog drops the old first-engagement rank bonus.
- **The Engineer’s Wheeled Gabion** adds to the Kit's uses (`fortify`: the Kit's copies, times one more a branch copy) and
  marks the first of them free (`memo.bastion`, public as the Kit's barricades are): a free use is a maneuver
  (`keepsTurn`), so the turn's move is left; the Kit's own uses then pass the turn as before. Raising and clearing are
  the Kit's own (never cutting the board in two, beside a 3, in the middle rows); clearing a barricade never uncovers a
  find, so no use refunds anything.
- **The Engineer’s Iron Mantlet** is a defensive growth: a moving soldier of yours, attacked, with a square beside it (not
  diagonally) that your Kit raised and that still stands (`memo.fortify.raised`, public), fights 2 ranks higher a copy.
  Never on its own attack, never beside a lake of the board's own or another faction's wall. The horrors' search reads
  the same public squares, so it is never a hidden fact.

### Evolutions (part E2): the Funeral Bell, the Broken Spring, the Duelist's Purse and Twin Graves

The last eight of the catalog's evolution branches, each behind its own flag (batch `E2`), on part E1's card and
registry: `Content.EVOLUTIONS` lists the four new bases after part E1's, each with its two branches in the order a card
shows them. No second system: the card, its save, the exclusions and the pools are part E1's, unchanged.

**The offer** (`Run.evolutionCard`, unchanged). At a master, from Floor III, while no legendary pity is owed (the classic
spoils; the economy's card is never held back by pity), a card is due when `hashOf(rngState0, 'Dynamite evolution',
floor, room) % 3 === 0`. The bases that may evolve are those of `Content.EVOLUTIONS`, in its order, that are held, have
no branch held and have a branch open (its flag on, its expedition's if it names one, its floor reached); with one, the
card is its own; with several, the base is `bases[hashOf(rngState0, 'evolution base', floor, room) % bases.length]`.
Neither hash draws from the descent's random stream. The card shows the chosen base's open branches; taking one closes
the base. The Broken Spring's two branches carry `party: 'works'`, so the Spring evolves only for the Works: another
expedition holding a Spring never gets a card for it. Three branches are legendary (the Funeral Bell’s Rope, the Spring-Latched
Firebox, the Spade at Twin Graves): like every branch they come only by the card; once held, a legendary branch weighs another
legendary down in the pools (`LEGEND_TAKEN`), as any legendary held does, and the card is not a legendary offered for
Floor III's pity.

| Branch | Base | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- | --- |
| The Bell Tower’s Fee Box (spec: The Toll of Returning) (`toll_of_returning`) | Funeral Bell | rare | The first fallen piece of yours you raise for a price (Raise's sanity, the Overhaul's parts) in each fight costs half as much, the half given back rounded down. | the first n paid raisings in each fight. |
| The Funeral Bell’s Rope (spec: The March of the Dead) (`march_of_dead`) | Funeral Bell | legendary | When a fallen piece of yours returns, every soldier of yours beside it keeps a free step for your turn and fights one rank higher in its next attack, each soldier at most once a turn. The Bell's step goes to the soldiers this does not reach. | n times a turn for each soldier. |
| The Spring-Loaded Valve (spec: The Divided Current) (`divided_current`) | Broken Spring (the Works) | rare | Each time the Spring passes a steam, one more steam goes to an engine of yours within its reach that has room, the emptiest first. | n more steam each time. |
| The Spring-Latched Firebox (spec: The Central Furnace) (`central_furnace`) | Broken Spring (the Works) | legendary | As you arrange, choose an engine as your furnace (key R). As each turn of yours ends, the steam your engines within two squares of it build past full, and do not pass on, goes into it, up to its full. | n furnaces. |
| Crane’s Gold-Stitched Purse (spec: The Gilded Duel) (`gilded_duel`) | Duelist's Purse | rare | The Purse pays its bounty twice for each attack that defeats a higher printed rank. | the bounty n + 1 times. |
| Crane’s Blank Coin (spec: The Master’s Duel) (`masters_duel`) | Duelist's Purse | rare | A soldier of your army that has defeated a higher printed rank three times in its own attacks, the Purse paying, learns a compatible ability, and again at every third. | n abilities at every third. |
| The Bench by Twin Graves (spec: The Silent Graves) (`silent_graves`) | Twin Graves | rare | A tie in which your soldier and a horror both fall (equal ranks, or a tie the Wrenhaven Spirit Level (spec: The Great Leveller) made) also restores 4 sanity. | 4n sanity. |
| The Spade at Twin Graves (spec: The Open Graves) (`open_graves`) | Twin Graves | legendary | The first soldier of yours to fall in a tie in each fight in which a horror falls too (equal ranks, or a tie the Wrenhaven Spirit Level (spec: The Great Leveller) made) comes back once the move is done, shown, on your back row first, where there is room. | the first n in each fight. |

**Under the classic and the revised base.** The Funeral Bell, the Duelist's Purse and Twin Graves have no revision
behind a flag (`js/revisions.js`, `js/expansions.js`), so their branches are built on them as they play: the Bell's
step for a soldier beside a piece returned on your turn (a copy a turn), the Purse's 4 silver a copy for an attack that
defeats a higher printed rank and survives, and Twin Graves' 6 silver for a tie in which both fall (Twin Graves is itself
a catalog relic, flag `twinGraves`, so its branches need its flag as well as their own). The Broken Spring has one
revision, the flag `brokenSpring` (`xf_brokenSpring`, "a shared boiler"): the catalog's revised Spring, whose transfer
leaves the full-steam roll-on armed (once a roll), where the classic transfer is taken instead of the roll-on and ends
the turn. The Spring-Loaded Valve adds its steam to the transfer under either: under the revised Spring the roll-on stays,
under the classic it is spent as the base spends it (a branch never changes its base's price; switching the revision on
is the flag's own decision). The Spring-Latched Firebox reads no transfer (it works in the steam rule as a turn ends), so it
plays the same under both; it needs the Spring held.

Decisions:
- **Copies.** As in part E1, a branch's own copies scale it and the base's copies keep scaling the base: the Bell's steps
  a turn, the Spring's reach (1 + its copies, which the Spring-Loaded Valve reads for its own reach), the Purse's 4 silver a
  copy, Twin Graves' 6 silver. One branch reads better otherwise and is a product: Crane’s Gold-Stitched Purse pays the Purse's
  bounty (already scaled by the Purse's copies) once more a copy, since its rule is the bounty itself paid twice. The
  doublers double a branch as any relic; the Copying Press does not touch them.
- **The Bell Tower’s Fee Box** is the run's (`tollBack`, called by `Run.raise` and by `Run.useAction` for the Overhaul): the
  first raising a copy in each fight that has a price (counted on the fight, `run.fight.tolls`) costs its price as now
  set less half of it, rounded down; a price too small to halve (1) spends no use. Only what is paid is taken and counted
  as lost (`sanityLost`, the Well, the masters who feel a loss), so the half given back is never counted twice. Its entry
  (`tollReturning`, yours alone) says what came back. The Pawnbroker’s Ticket’s price is a soldier, not a resource: it is no
  paid raising. It plays only with the Bell held. Raise's button still shows the full price.
- **The Funeral Bell’s Rope** fires on the engine's `entered` (a fallen piece of yours raised by its id: Raise, an
  Overhaul, the Twice-Signed Certificate, Drowned, Hollow Return, the Draft Wheel’s risings, the Empty Uniform, the Spade at Twin Graves), on any
  turn, once for each piece returned (`each: 'piece'`). Each moving soldier of yours beside the returned piece (not
  diagonally, never a piled dog) that it has reached fewer than its copies' times this turn (`memo.marchOfDead`, keyed by
  the round and whose turn it is, yours alone) keeps a free step in the bank (key J on your turn, one square to an empty
  one, no move of the turn's; a grant source of its own, `marchOfDead`, banked) and a rank for its next attack
  (`combatMark.marchOfDead`, one a reach, spent by that attack, whatever its result). **Expanding the Bell, never
  duplicating it**: the Bell (`js/rules.js`) reads `Engine.marchCovers` before either rule's effects apply and offers
  its step only among the soldiers beside the piece that the Rope does not reach; where the Rope reaches all of
  them, the Bell arms nothing and spends nothing of its turn's count. So no soldier gets two steps from one return, and a
  second return in the same turn (the Rope’s copies spent) gives the Bell's own step as before. It plays only with the
  Bell held.
- **The Spring-Loaded Valve** is written into the Spring's action (`brokenSpring`, `js/rules.js`), since it changes what the
  transfer does. After the Spring's own steam, each copy sends one more to an engine of yours, never the rolling one,
  within the Spring's reach of it, with room under its full (`Engine.steamCap`), the emptiest first (the steam this
  transfer gave counted), then the nearest, then by id: no draw. Each is the transfer's own steam and passes nothing on,
  so nothing circles. Its entry (`dividedCurrent`) names the engines. It plays only through the Spring's action.
- **The Spring-Latched Firebox** chooses its engines as you arrange (key R, a deploy action as the Officers’ Pier Glass’: an engine
  of yours chosen, or let go, a copy each; `memo.centralFurnace`, yours alone). It is written into the steam rule
  (`js/rules.js`): as a turn of yours ends, each engine that stood still builds its steam as before and passes what
  Steam Transmission passes; what it built past its full and did not pass then goes into the nearest furnace within two
  squares of it with room (then by id), up to that furnace's full. Only steam built that turn moves, and only once, so
  nothing circles between engines and no steam is made from nothing. The furnace's own spare steam stays lost. Its
  entry (`centralFurnace`, yours alone) says how much was stoked. With no engine chosen it does nothing. Steam is public
  on the board, so the horrors may come to guess the furnace; the choice itself is never in their view.
- **Crane’s Gold-Stitched Purse** is the run's (`playerMove`'s rewards, beside the Purse): the Purse's bounty, as the Purse computes
  it, once more a copy (`gildedDuel`, its own entry). Nothing without the Purse; never for a defence, a trade or a horror
  you turned.
- **Crane’s Blank Coin** is the run's: each victory the Purse pays for (the same test: your attack defeats a higher printed
  rank and survives) is counted on the attacking soldier's record (`u.dev.duels`, across fights); at every third it
  learns a compatible ability a copy (`rollAbility`, tiers 1 to 3, preferring abilities kin to its own, as the Mess
  Wager Book does) and the count begins again. Only a soldier of your army counts: never a copy, a borrowed piece, a levy or
  the Tome. It counts the soldier's own victories, where the Mess Wager Book counts the army's: the two do not share a
  count. Additional-action attacks count as any attack. It draws from the descent's random stream only as it teaches.
- **The Bench by Twin Graves** fires on Twin Graves' own tie (`graveTie`: your moving soldier and a horror both fall,
  `result 'both'`, in a tie of equal ranks or one the Wrenhaven Spirit Level made, by the clash record; a tie someone survives
  is none) with Twin Graves held: 4 sanity a copy, paid by the catalog's purse (`catalogPay`), beside Twin Graves' silver.
- **The Spade at Twin Graves** marks your soldier that falls in such a tie as the clash resolves (`memo.graveMark`, yours alone).
  The actual casualties are resolved first: once the move is done (`afterMove`, the attacker's or the horrors'), the
  first a copy in each fight that still lies dead comes back, shown, on the first free square of your back row, then of
  your other rows (`Engine.entryFree`'s order: no draw), and the use is spent; with no room it does not come back and no
  use is spent. A soldier another rule has raised already (the Twice-Signed Certificate, Drowned, Hollow Return, all on its fall) is
  standing by then, so the Spade at Twin Graves passes it by and keeps its use. Its return is a fallen piece raised by its id, so
  the Bell (on your turn) and the Rope may follow it, within the engine's ordinary depth. A copy (the Officers’
  Pier Glass’s) never returns. As a fallback for a clash no move closes (none today), a mark left at a turn's end is
  settled then.
- **Hidden information and the random stream.** New private memos: `marchOfDead`, `centralFurnace`, `graveMark`. The
  March's steps are in the bank (yours alone); its rank is a mark, public only where a fight has shown the soldier, as
  every mark. The Spade at Twin Graves’ soldier comes back shown, as the Twice-Signed Certificate’s does. Nothing here draws from the fight's
  stream; the descent's stream is drawn only by Crane’s Blank Coin’s lesson. The offer draws by hashes only.

### Batch I7: the Wrenhaven Watch's traps, wire and salvage

The seventh faction sub-batch, dealt only to the Watch (`party: 'watch'`). A **trap** is a piece of type `mine` (the
Watch's Bell Snares and Drop Grates, a laid trap, a set one). The **trap bag** is the fight's salvage
(`memo.trapBag`, set by the run as the fight begins while the line advances); what it spends below the run's own the run
loses as the fight ends, and what it gains and keeps is not the run's. The **wire** is `memo.wire { a, b }`, the two
traps holding it (js/rules.js `drawWire`), cut by the engine as either falls. All five play in the fight
(js/catalog-relics.js); the run's only part is the salvage it pays after a win, which now leaves out a trap the fight
made (`p.temp`).

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Watch-House Map (spec: Invisible Labyrinth) (`invisible_labyrinth`) | common | Two more traps in each fight: a soldier of yours sets a Bell Snare on an empty dry square beside it, shown, for one salvage. It costs no move. | 4 more traps in each fight. |
| The Salvager’s Hook (`salvagers_hook`) | uncommon | Every second different horror destroyed by your traps or your wire puts one salvage in your trap bag at once, to spend in that fight. | 2 salvage for every second horror. |
| The Watch-House Roster (spec: The Watch That Never Ends) (`watch_never_ends`) | rare (floor 3) | When a trap holding the wire, or a segment of it, falls, the other trap of that stretch draws it again at once to the nearest trap of yours it could be drawn to and is not yet joined to, and both are shown. With none in reach, that stretch stays cut. | The wire is drawn again whenever it is cut (a second copy adds nothing: it is not offered once held). |
| The Wrenhaven Guillotine (`wrenhaven_guillotine`) | legendary | The first time in each fight, using your turn: the two traps holding a straight stretch of the wire (the wire or a segment) step one square aside together, and every horror on the squares that stretch ran across is cut down. The Volume is never cut: it is shown and stands. | The first 2 sweeps in each fight. |
| The Fever Ward Bell (spec: The Bell Without End) (`bell_without_end`) | legendary | When a trap of yours destroys a horror, a Bell Snare is set, shown, on the empty square nearest it within two squares, for that fight only. A snare it set rings no further bell. | 2 Bell Snares for each horror a trap destroys. |
| The Widow’s Web | legendary | **Consolidated into the Spare Spool** (`main`'s, a standard rule): see below. | |

Decisions:
- **The Watch-House Map** is a free action (key B, a picker on the board as the expedition signatures are: the soldier,
  then a lit square), counted two a copy (`uses`, declared in `test/nocaps.test.js`). The existing trap laying lays on
  the square a stepping soldier leaves; the Watch-House Map’s two are set without a move, on an empty dry square beside a
  mover of yours standing on dry ground, and need a salvage in the bag, as a laid trap does. A set trap is a laid trap:
  shown (a piece appearing from nowhere is no secret), a Bell Snare, a salvage from the bag the run loses as the fight
  ends, a salvage back after a win if the horrors clear it, and let through by the Barracks Door (which shuts out
  reserves and reinforcements, and never shut out a laid trap). They may be set at any turn of yours in the fight, not
  only the first. The name stays as the catalog has it, though the traps are shown.
- **The Salvager's Hook** counts a horror destroyed by a trap of yours (its killer) or by your wire (the cause `wire`,
  the Guillotine's sweep with it), each horror once by its id (`memo.salvagersHook`, yours alone): a horror on a
  square two segments cross is counted once, and a horror raised and destroyed again is not counted again. The
  salvage goes in the bag at once. Its gain is written with a new effect, `fx.bump(side, key, n)` (js/engine.js, a
  shared change): a count in a side's memo changes by n as it applies, never below 0, so two rules that add to the bag
  on one event both add. With `fx.memo`, the flagged Recover the Line (js/revisions.js) and the Hook would each write
  what they read, and one salvage would be lost when both fire on the same kill.
- **The Watch-House Roster** keeps the wire's links as last drawn (`memo.neverEnds`, yours alone, written as Draw
  the Wire resolves: the wire and each segment the Spare Spool added, `{ a, b, seg }`), since the engine deletes
  `memo.wire` and drops a segment from `memo.wireSegs` as one of its traps falls, before the fall is reported. For each
  stretch the fallen trap held, the trap left standing is wired to another of yours by Draw the Wire's own test
  (`Engine.wireBetween`: one row or column, no water between, at least one open square) that it is not already joined
  to: the nearest by squares, then the first in board order (row, then column). The wire comes back as the wire (never
  while another wire stands, as before the segments), a segment as a segment, so the count of stretches never grows and
  no draw of the wire or of the Spool is spent; a trap that held two stretches has both redrawn. A trap it wires that
  was hidden is shown, as Draw the Wire shows both. It reconnects as often as the wire is cut, so it declares `max: 1`.
  A record kept in a fight saved before the segments (`{ a, b }`) reads as the wire alone.
- **The Wrenhaven Guillotine** is an explicit action that uses the turn (key N; it takes a spare letter, N being the
  screen's: a trap holding the wire or a segment, then the lit square it steps to), counted one a copy. It sweeps one
  stretch (`Engine.wireLinks`: the wire, then the segments as drawn), chosen by one of its traps and the square that
  trap steps to; where two stretches in one line share that trap and that square, the one drawn first sweeps, and the
  other is chosen by its other trap. The stretch must lie in one row or column, as Draw the Wire draws it (one whose
  traps have since moved out of line sweeps nothing), and cross at least one horror; both its traps step one square at
  right angles to it onto empty dry squares, or neither does (they are carried, `fx.place`: no move, no wire caught by
  their stepping; another stretch they hold follows them, as every stretch follows its traps). Every horror on the
  squares between them is cut down first (`fx.slay`, the cause `wire`, no killer: the Watch’s Pole Lantern and the Hook
  read it as the wire's, the Perimeter at the stretch that cut it), then the traps step. The traps' ordinary moves
  still sweep nothing.
- **The Fever Ward Bell** rings for a kill credited to a trap of yours that the fight did not make (`!killer.temp`):
  a horror that struck it and fell. Its snares are set on the empty dry squares nearest the trap within two squares
  (by squares, then board order), shown, and are temporary (`temp`, no unit): gone with the fight, never the roster's,
  and no salvage when the horrors clear one (js/run.js). A snare it set is a trap as any other: it holds the wire, it
  strikes, the Gamekeeper’s Tripwire and the Hook read it; but it rings no bell, so each bell needs a trap the fight did not make and a
  horror, and none can run on. A snare is a fresh piece, so the Barracks Door shuts it out, as it shuts the
  Breeding Cage's Terrier.
- **The Widow's Web is consolidated into the Spare Spool, not built.** It would join a third trap to the wire for two
  segments that stand, kill and break alone. `main` has made the Spare Spool's wire segments a standard rule (7 Dec
  2026: `wireSegs`, `wireLinks`, `segmentsLeft` in js/rules.js and js/engine.js): Draw the Wire, pressed again, joins
  another pair of aligned traps, a trap of the wire's among them if you choose, each segment lethal and each cut alone
  as its trap falls, which is the Web's whole effect. A second relic doing it would be the duplicate the catalog
  forbids (the Final Design Standard), as the consolidations of section 5 are. Since that merge the Guillotine, the
  Watch-House Roster and the Watch’s Pole Lantern (batch F) read every segment, not `memo.wire` alone.
- **Hidden information.** The Hook's and the Watch's memos are private (`Engine.PRIVATE_MEMO`), as are the counters
  that name the set and rung traps. Every trap set, rung or rewired is shown, as laid and wired traps are; the
  Guillotine reads only what your view shows (squares and who stands on them), and never tells by silence what a
  hidden piece is: every horror it crosses is cut down and shown, but the Volume, which is shown and stands, so no
  hidden piece is left standing for you to read. With no copy held, or the flag off, no rule fires, no action is offered and no fight plays differently;
  nothing here draws on the run's stream or the rules' dice.

### The flesh relics (the occult overhaul, Milestone 3)

Six relics for armies built on mutations, written in `docs/OCCULT_OVERHAUL.md` section 5 and built with no flag:
the Flesh Catalogue (uncommon: each mutation 2 sanity less, never under 4), the Anatomist's Notes (rare: a free
mutation draft for every three taken, one a floor a copy), the Black Anatomy (rare: a rank higher in attack for every
two mutations a soldier holds), the Flesh Remembers (rare: the first recruit of a floor may take a mutation a fellow
holds), the Mindless Host (uncommon: the standard grief of a mutated soldier's fall 1 less) and the Perfect Specimen
(rare: a soldier with four mutations or more keeps a move each fight, without attacking). Each stacks by adding; all
but the Catalogue and the Notes need an army with a mutation (`needs: 'mutations'`). They sit beside the Cracked
Mirror, the Unfinished Breviary and the Spliced Portrait (batch G), which read every mutation through `gainMutation`;
none does what one of those does.

### Tests and what they do not prove

`test/catalog-relics.test.js` checks the clash record (and that no event, view or save holds it), the flags (dealt and
played only while on; `group:catalog` and `all`), expedition and `needs` eligibility, and each relic: firing and not
firing, its copies, the Spirit Level’s precedence (strikes, traps and revenges stand; Steady wins a levelled tie; the Old Post’s
Standard gives it away), the after-fight lessons and their counts through a save. The baseline before this work was the
whole suite green (1248 tests and the stack sweep). Automated tests say the rules do what they print; they do not say any
of it is fun or balanced: that needs play with the flags on.

`test/catalog-relics-e.test.js` checks each batch E relic: its rank in a clash, with copies, and what it leaves alone (a
1's strike, a 3 clearing a trap, a trap's own rank), the law stage's order (the Underlined Primer’s "both" pays no Twin Graves
and is not saved by the Pact), the marks and their spending, the run's part (the Dormitory Key’s count, the veterans'
marks, the Spiked Iron Crown’s toll, the purse) and what the horrors' view does and does not hold.

`test/catalog-relics-f.test.js` checks each batch F relic: what it keeps (the bank entry, its soldier, its kind and its
lapse), what drawing it does (a free step is no move of the turn's; a choice for two soldiers is spent by one; a kept
attack goes only to a known horror), once in each fight or a round or a turn by copies, the parties and needs that deal
it, the Night-Ward Speaking Tube’s price, and that with no batch F relic held nothing fires and nothing is kept.

`test/catalog-relics-g.test.js` checks each batch G relic through the run: who learns or takes what, once a floor or a
fight or a mark by copies, the cards that follow the reward and that passing them pays nothing, the Well's halving and
its count of spent sanity, and that with no batch G relic held a won fight ends as it did.

`test/catalog-relics-g2.test.js` checks each batch G2 relic: the Museum’s Bell Jar’s and the Regimental History’s Last Page’s counts (copies held, never
the multipliers, only with their flags), the Regimental History’s Last Page’s ban at every door and after the page is gone, what a relic taken
brings and what a relic's copy does not, the cards and their passing, the trader's sanity prices and what may not be
sold, the Tooth-Lidded Box’s night, and that with none of it held a reward, a recruit and a relic taken are as they were.

`test/catalog-relics-h.test.js` checks each batch H1 relic: a charge given back only where spent and owed otherwise, the
Lantern's first 7 and nothing for a 6, the Idol's refund and the Well, the Mess Tins’ places and price, what is lent and
that the roster never holds it, the Gavel’s motion as you arrange, the Door's shut entries and an open raise, the
Contract's unread moves and shut looks, and that with the flags off nothing is lent, charged or barred.
It checks each batch H2 relic too: the Uniform's one rank (not two), its back row and its owed square, the Twice-Signed Certificate’s
second death, the Ticket’s reserve, rank and roster, the Saint's offering and its 5 sanity, the Pier Glass’s copy and its
leaving, the champion's lent abilities, the Reliquary's doubled and stopped relic, and that the horrors' view holds none
of the choices.

`test/catalog-relics-i1.test.js` checks each batch I1 relic: the Epaulettes' earlier milestones, none twice (with
copies, and after the relic is gone) and nothing written without them; the Half-Signed Will’s other soldier (fewest abilities),
its copies and no lesson passed on again; the Standard's two cards among the soldiers that fought and stand, once a
floor, not for one kill or a lost fight; the Cage's third dog, its shown Terrier for the fight, its copies, what never
counts, the Door and the horrors' view; the Basket’s three dogs, its copies and the Regimental History’s Last Page; the Alpha's highest dog,
dogs only, once a floor; and that with the flags off nothing fires.

`test/catalog-relics-i2.test.js` checks each batch I2 relic: the Trunk’s three different squares (six with two copies)
and nothing for a square raised and dug again; the Pick's use back at the second square, its copies and never past what
the fight gave; the Pencilled Plan’s kept moves (the first two), its free move of a shelf (no move spent, the turn kept,
never cut in two, never a mouth) and the horrors' view; the Undercroft Catalogue’s four mouths, each leading to its own network only,
a network broken alone, and three mouths never cut without it; the Journal's sanity as a find is dug in a real fight;
the Monograph’s doubled finds, its 3 sanity a find kept and a find left rather than leaving no sanity; a find carried with
its shelf; and that with the flags off nothing digs, keeps or burrows differently.

`test/catalog-relics-i3.test.js` checks each batch I3 relic: the Calling Card's backstab and disguised wins, not a loss,
a front attack, a bought horror's or a second win (with copies, two), its free action's soldiers and faces, the face the
horrors see (shown at the start, no abilities) and what they never see; the Purse's half, once a copy, never for a bribe
with no price or a soldier of your own, and the run writing the price only while it is held; the Bill of Sale’s quarter
each way, a discounted purchase giving none, its copies and its flag; the Auction Catalogue’s lower choices, the relic won never
sold, nothing for a common and two cards for two copies; the Signet’s record (shown horrors holding an ability,
assassins of the roster, once a copy) and its lesson after a won fight, never a curse; the Turncoats’ Ledger’s card for
a bought horror standing, its price, its copies and the Regimental History’s Last Page; and that with the flags off nothing does anything.

`test/catalog-relics-i4.test.js` checks each batch I4 relic: the Altar's Hymn vessel and Martyr (and not a soldier lost
attacking or a Martyr attacked), its copies and a real rite read at half in an Order fight; the Tide Chart’s use back, owed
and paid with the next Raise, and nothing for a soldier of yours drowned; the Breakwater Crown’s flooded ring (never water, a
piece or its own square) and two steps with two copies; the Rosary's second rising, a soldier risen twice counted
twice, its copies and a use owed to the next Raise; the Gospel's mutation on the first rising only, none for a piece
with no soldier, the clash won, the roster untouched in the fight and the mutation kept only after a won fight (one a
copy); the Anatomy Chart’s lent abilities, a raised vessel holding both, a second Hymn of the same two that changes nothing,
and an ability the vessel cannot hold; and that the horrors' view holds none of the Order's memo.

`test/catalog-relics-i5.test.js` checks each batch I5 relic: the Casebook's two nearest hidden horrors that move (not a
trap, not the far one), the first restraint only (two with two copies), nothing without it, and Clinical Insight's step
for a restraint that showed horrors and none for one that did not; the Restraints' and the Day-Room Clock’s uses, nothing
without their action and the Seize still shut at half sanity; the Thesis's credit for every pair identified, each once,
its copies, and in a descent its credit off the Report, the Seize and a real Committal, spent and never under nothing;
the Ledger's price given back and 2 more (4 with two copies), never counted as spent, the price still needed and the
flag; the Case File’s first kill, its copies, a soldier that was never a horror, the run's record of the admitted as the
fight starts and its lesson at every third kill across fights; the Report’s targets (shown, moving, two beside, not
held), its sanity gate, its copies, its hold and its loss, the Casebook read through it, and its price, refusals and
sanity lost in a descent; the report lines with entries missing their fields; and that the horrors' view holds none of
the Asylum's memo.

`test/catalog-relics-i6.test.js` checks each batch I6 relic: the Model Engine Under Glass’ kept steam, its roll-on at full
steam once and not again, and nothing kept by a loss, a quiet move or a machine that is no engine; the Coupling Pin's
steam for each car with room, one a turn a copy (a lead rolling on, two copies, a later turn), never for a lead that
loses, a car (which cannot move) or no train; the Salvager's Patent's steam by copies, none for a machine that is no
engine, its first kill's parts only and the run paying them at a win; the Patent Drawing of a Man’s fitting (one it lacks
and can hold, by copies, flagged fittings only with their flag, the engine's and the plain machine's pools) and the
roster's soldier untouched through a real Overhaul and a win; the Gear's half price after a full-price fitting, its
copies and its lapse; the Foundry Plan’s card of three machine patterns after a won fight, refused without the parts, taken
with its fittings and paid, two cards for two copies, none for the Regimental History’s Last Page; every report line read with an entry
missing its data; and that the horrors' view holds none of the Works' memo.

`test/evolutions.test.js` checks the evolution card and each E1 branch: the records (base, flag, icon, stack line, a
mod default of 0, no count a fight in the text), never dealt by a pool, the trader, the fence or an event with the flags
on or off; with every flag off the Quarrymen’s Dynamite’s card on exactly the rooms it was before; each base's two branches on the
same rooms, one branch flagged off leaving the other, several bases chosen by a hash and never the run's stream; the
branches excluding each other, a base evolved offering no more, and the card through a save and a load; the card first
in the classic and the economy's master spoils. Each branch fires and does not: the Pardons' sanity once a soldier, its
payment and its lesson at the second fight; the Cowards' ranks once a soldier; the Wire's nearest hidden movers (never
the Volume) and the Purse's silver, both only with the Gamekeeper’s Tripwire held; the Spare Slips’ next lowest, its copies and a
full back row; the Picked Slips’ lent ability, its free step drawn and the plan drawn as a descent's fight begins;
the Engineer’s Wheeled Gabion’s free uses that keep the turn, then the Kit's own; the Engineer’s Iron Mantlet’s ranks when attacked beside
a raised barricade, never attacking or beside a cleared one or a lake of the board's own; the doublers; and that the
horrors' view holds none of the private memos. They check the rules as printed, not that any branch is fun or balanced.

`test/evolutions-e2.test.js` checks part E2 on the same card: the records (base, flag in batch E2, rarity, icon drawn,
stack line, numeric defaults, no count a fight in the text, the Spring's branches the Works'), every report line with
its data missing; never dealt by a pool, the trader, the fence or an event; each base's two branches, one flag off
leaving the other, every flag off none; the Broken Spring's offered only to the Works (never to four other expeditions);
with all eight flagged bases held, the base chosen on each of 120 rooms exactly as the two hashes say, the run's stream
untouched, the same cards for the same seed; a branch taken closing its base through a save and a load. Each branch
fires and does not, with its copies: the Rope’s steps and ranks for the three soldiers beside a raised piece, the
Bell arming nothing then and its own step back for a second return the same turn with one copy, the step drawn and the
rank spent (a tie turned to a win), nothing without the Bell or for a horror's return; the Fee Box’s half of Raise's 6
sanity (only 3 counted as lost) and of an Overhaul's 3 parts, a second raising at full price with one copy, half with
two, nothing without the Bell or with the flag off; the Spring-Loaded Valve’s steam to the emptiest engine in reach under the
classic Spring (the turn ends) and the revised (the roll-on kept), none past full or out of reach; the Spring-Latched
Firebox’s stoking from an engine two squares off and none from three, the chooser (engines only, a copy each, toggled),
two furnaces each fed from its own reach, its memo out of the horrors' view; Crane’s Gold-Stitched Purse’s bounty paid 1 + n times,
the Purse alone with its flag off, nothing without the Purse; Crane’s Blank Coin’s count on the soldier, a lesson a copy
at the third and the count begun again, no count for a piece of no soldier or with its flag off; the Bench by Twin Graves’
sanity for a tie and a levelled tie, beside Twin Graves' silver, none for a win or without Twin Graves, and its payment;
the Spade at Twin Graves’ return on the back row once the move is done, a second tie with one copy and with two, a levelled tie,
the horrors' attack, the only free square left by the fallen soldier, the Twice-Signed Certificate rising first with the use kept, and
the Rope following a return. They check the rules as printed, not that any branch is fun or balanced; part E1's test
now deals each base's card to the branch's own expedition.

`test/catalog-relics-i7.test.js` checks each batch I7 relic: the records, dealt to the Watch alone and only with the
flags, and every report line read with an entry missing its data; the Watch-House Map’s set trap (shown, a Bell Snare,
its own id, a salvage from the bag, the turn and the soldier's move kept), two a copy, never with an empty bag, without
the line or unheld, through the Barracks Door, never on water or a taken square, and the salvage it spends lost by
the run as a descent's fight ends; the Hook's salvage at the second horror, by copies, a horror counted once, a
soldier's kill never, a wire kill counted, and the Hook and the flagged Recover the Line both adding on one kill; the
Watch-House Roster rewiring to the nearest trap (a hidden one shown), board order on a tie, no draw spent, the new
wire catching a horror, and the wire left cut with none in line or none held; the Guillotine's targets, both traps
carried, the horror cut by the wire, the turn used, two copies, the Volume shown and standing, nothing without a horror
on the wire, room for both or a straight wire, and two horrors cut counted by the Hook; the Bell's snare (shown,
temporary, the nearest square, two with two copies), no bell from a snare's own kill, a soldier's kill, the Door or
none held, and no salvage paid for a snare the horrors clear; and that the horrors' view holds none of the private
memos. Since `main`'s Spare Spool was merged it also checks the segments: a trap holding the wire and a segment
falling, each redrawn as what it was (a segment still one segment, no draw spent), a segment's trap falling with the
wire left alone, a trap already joined passed over; the Guillotine sweeping a segment chosen by its trap while the wire
sweeps nothing; and the Watch’s Pole Lantern’s steps for the traps of the segment that cut the horror, not the wire's.
They check the rules as printed, not that any relic is fun or balanced.

`test/fixtures/victory-classic.json` was regenerated (`node test/fixtures/mk-victory.js`) after batch A to C, again
after batch F, after batch G, after batch H1, after batch H2, after batch I1, after batch I2, after batch I3, after batch I4, after batch I5, after batch I6, after batch E1, after batch E2 and after batch I7: its hashes are of the whole game's JSON, which holds the catalog's mod
defaults (0), ninety-one more of them than at batch D. Before regenerating, every one of its 50 seeded
fights and 10 built positions was replayed with those keys left out of the JSON and matched the old record exactly
(winner, reason, turns, plies and every state's hash), so no fight plays differently.

## 5. What is next

In order (the catalog's section 6):

1. **The reward economy** is built and a base rule of every descent (its flag, `rewardEconomy`, survives as a test's switch; [REWARD_ECONOMY.md](REWARD_ECONOMY.md)): ordinary
   wins without a relic card, elites a choice of three, masters by the master table, the Antiquary (five or six
   relics), the curio, the two rarity tables with their hard floor limits; `node tools/reward-sim.js` writes the
   seeded simulations of the catalog's section 11 ([REWARD_SIM.md](REWARD_SIM.md)). The owner made it, with every other flag, a base rule on 7 December 2026.
2. The faction relics still planned. The evolutions are all built (parts E1 and E2).
