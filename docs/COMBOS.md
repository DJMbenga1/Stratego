# The combo relics

**Since 10 Dec 2026 sixteen of them are tactics** (docs/ENGINE_REWORK.md, phase 2): the same rules under the same
flags, held in `run.tactics` and drawn by `Run.tacticDraw`, renamed in the tactics' grammar ("When ...: ..."): Relay
(the Relay Baton), Skirmish Line (the Skirmishers' Side Drum), Second Blade (the Duelling Second's Card), Reveille (the
Reveille Bugle), Fall In (the Regimental Fife), Sound the Alarm (the Snare-Setter's Flag), Follow Me In (the Sabre Knot),
Riposte (the Fencing Master's Glove), Avenge (the Widow's Pocket Pistol), Press the Attack (the Cutler's Whetstone),
Giant-Killer (the Giant's Tooth), Rearguard (the Rearguard's Flask), Cadence (the Bandmaster's Metronome), Rally to the
Colours (the Gilded Finial), Dominoes (the Domino Box) and Follow Through (the Double-Struck Medal). The Parade Mace and
the Butcher's Bill stay relics, the exceptions (section 9.1 of that page). A save that held one of the sixteen holds the
tactic. The page below is the pass as it was built, under the relics' names.

The owner, 9 December 2026: "a lot of the relics were not action economy relics ... we need way more of the game to be
stuff like: when one of your rank 2, 3, 4 move, move another. If one of your ranks 1 or 2 move, move another. If one of
your ranks 6-7 kill a horror, move and attack with a lower rank. If a rank 4 or 5 defends successfully, counter attack
immediately with a lower rank piece ... We want players to be able to combo, have huge turns where they move all of
their pieces ... Audit relics, adjust/add more action economy, make them come earlier, remove any relics that are
redundant, not fun, or boring."

This pass did four things: eighteen new relics whose whole rule is an extra action (section 2), a new moment for the
rules to act in, the start of a turn (section 3), every action relic brought to Floor I and weighed up in the draw
(section 4), and twelve dull relics retired (section 5).

## 1. The audit

Before the pass, of the relics the draw dealt, nearly every one that gave a move was a rare that waited for Floor III
(the Column Drill-Book, the Beaters' Rattle, the Orderly's Armband, the Curator's Red Catalogue, the Half-Signed Will,
A Leaf of Obadiah's Grammar, the Uncleaned Bayonet, General Ashby's Whistle, the Pathfinder's Tape, the Fourth's
Tankards, the Funeral Bell, the Hue-and-Cry Rattle, the Ropewalk Petition, the Mourning Band, the Night-Ward Speaking
Tube and the expeditions' own), while Floor I deals only
commons and uncommons (`C.ECONOMY_ODDS`). A descent met its first extra move on Floor III, if at all. The commons and
uncommons were mostly ranks fought higher, silver and sanity.

## 2. The eighteen

Each is a relic of its own (`C.RELICS`, `combo: true`, `action: true`), a flag of the group `combo` (a base rule, on in
every descent; `Engine.COMBO_RELICS`), a grant source in the registry (`js/grants.js`), and a rule in `js/combos.js`.
Every extra may be declined (Z). A march (a Step or an action for each piece of a pool, one after another) is one
grant at a time: each move under it arms the next for the pieces of the pool that have not moved, and Z ends it.

| Relic | Rarity | Trigger | What it gives | Copies |
| --- | --- | --- | --- | --- |
| The Relay Baton | common | your 2, 3 or 4 moves | another piece that has not moved this turn may move, no attack | once a turn each; a relay may set off the next copy |
| The Skirmishers' Side Drum | common | your 1 or 2 moves | another 1 or 2 that has not moved may move or attack | once a turn each |
| The Duelling Second's Card | common | an attack of yours loses or draws back | a piece beside that horror attacks it at once | once a turn each |
| The Reveille Bugle | common | your first turn of a fight | every mover may step one square, a march | the first n turns |
| The Regimental Fife | common | a piece moves without attacking | the pieces that stood beside the square it left step after it, a march | once a turn each |
| The Snare-Setter's Flag | common (needs a trap) | your trap destroys a horror | a piece within two squares of the trap attacks (first thing on your next turn, if on theirs) | once a round each |
| The Sabre Knot | uncommon | your 6 or 7 destroys a horror by attacking | a lower rank moves, then may attack (an Advance) | once a turn each |
| The Fencing Master's Glove | uncommon | a horror attacks your 4 or 5 and falls | a lower rank within two squares attacks first thing on your next turn | once a round each |
| The Widow's Pocket Pistol | uncommon | a horror's attack destroys a piece of yours | a piece beside that horror attacks it first thing on your next turn | once a round each |
| The Cutler's Whetstone | uncommon | your 5 destroys a horror by attacking | it attacks again, and again after each win | one run a turn each |
| The Giant's Tooth | uncommon | your piece destroys a higher printed rank (a striking 1 counts) | every other mover steps one square, a march | once a turn each |
| The Rearguard's Flask | uncommon | your turn begins with six movers or fewer | a move or attack by any piece | one more a copy |
| The Bandmaster's Metronome | rare | every second attack of a turn | a piece that has not moved may move or attack | one more a copy |
| The Gilded Finial | rare | your 7 destroys a horror by attacking | every piece within two squares moves or attacks, a march | once a turn each |
| The Domino Box | rare | your piece destroys a horror by attacking | the next rank down moves or attacks; its kill sets off the next | one row a turn each |
| The Double-Struck Medal | rare | the first extra move of a turn | another move or attack by a piece that has not moved | one more a copy |
| The Parade Mace | legendary | every move | another piece that has not moved may move, no attack (two copies: move or attack) | until every piece has moved |
| The Butcher's Bill | legendary | every horror destroyed by attacking, its own kills too | a piece that has not moved may move or attack | one more a copy for each kill |

They chain: the Relay Baton's move by a 3 sets off the Double-Struck Medal, whose kill sets off the Butcher's Bill,
whose second attack of the turn ticks the Metronome. Nothing caps the player's turn (`Engine.uncapped`); each grant
needs a piece that has not moved this turn (or names one), so every chain ends.

Honesty: a trigger that names a rank (the Baton, the Drum, the Knot, the Glove, the Box, the Medal) is the owner's
alone (`seen: 'owner'`, the extra `ownerOnly`, its tally in `Engine.PRIVATE_MEMO`): a hidden 3 that moves and gives a
move would tell the horrors it is a 2, 3 or 4. A clash shows both pieces, so the rules read after a clash are public.

## 3. The start of a turn

`turnBegun` (js/engine.js `EVENTS`) fires as the turn passes to a side, after the turn's bookkeeping is cleared. The
Glove, the Pistol and the Flag earn their attack on the horrors' turn and keep it in the memo (`cb_<id>_due`); it is
armed first thing on yours, before your two actions. One with no attack left to make (its horror gone, no piece near)
lapses unsaid. The Reveille and the Flask arm there too.

## 4. Earlier, and more often

**Retired in the engine rework's phase 4 (10 Dec 2026):** most of the relics below became tactics, four merged into
them, and `C.ACTION_WEIGHT` and the flag `actionDraw` are gone (docs/ENGINE_REWORK.md section 9.6). What follows is
how they were drawn until then.

Every relic whose rule gives a move or an action is marked `action: true`, and `relicDraw` weighs it
`C.ACTION_WEIGHT` (2) times as much as any other relic of its rarity (the flag `actionDraw`, a base rule; the classic
rules of a test's comparison draw as they did) (the rarity shares are ratios, so a floor's odds of
each rarity are what they were). The older action relics lost their Floor III wait and most a rarity:

- common: the Hue-and-Cry Rattle (`ruthless_pursuit`), the Pathfinder's Tape (`the_opening`), the Orderly's Armband
  (`officers_guard`);
- uncommon: the Funeral Bell, the Curator's Red Catalogue, General Ashby's Whistle, the Ropewalk Petition
  (`peoples_army`), the Mourning Band (`funeral_procession`), the Night-Ward Speaking Tube (`other_voice`), the
  General's Sealed Envelope (`generals_last_order`), the Surveyor's Compass, the Watch's Pole Lantern
  (`living_perimeter`), the Siege Wheel (`moving_fortress`), Colonel Whitlock's Commission, the Column Drill-Book
  (`spearhead`), the Beaters' Rattle (`killing_field`), the Half-Signed Will (`last_will`), the Uncleaned Bayonet
  (`blood_on_bayonet`), the Fourth's Tankards (`fourth_regiment`);
- rare, from Floor I: A Leaf of Obadiah's Grammar (`perfect_reading`).

The Perfect Specimen (four mutations on a piece) still waits for Floor III.

## 5. Retired

Twelve relics paid silver or sanity and changed nothing in a fight, and were retired. The owner brought six back the
same day, because the Burglars' and the Order's builds need silver and sanity ("some burglar or cult builds may need
sanity or silver"):

- **Back in the draw:** the Dissection Notebook and the Eye-Struck Penny (common), the Shipping Office Articles, the
  Subscribers' Book, the Gilt-Collared Sword-Cane and Inspector Hale's Reward (rare, Floor III). Hale's Reward now pays
  10 silver for each revealed horror destroyed by attacking, not 4.
- **Still retired:** Letters of Credit from the Harbor Bank, the Lamplighter's Spare Wick, the Counterseal of St. Wren's
  Parish, the Unopened Dispatch Case, the Second-Prize Rosette, and the Water Street Plates (a rank fought higher against
  a rank you destroyed, the narrowest of several). A save that holds one is paid its price (`C.RETIRED_RELICS`,
  `Run.sanitize`). Their rules stay in the engine, held by no relic.
