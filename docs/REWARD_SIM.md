# Reward-generation simulations

Written by `node tools/reward-sim.js` (deterministic; the revised relic catalog's section 11). What the relic screens
deal over whole descents, with the revised reward economy on (every catalog flag and `rewardEconomy`) and off (every
catalog flag), on the same seeds. The rules are in [REWARD_ECONOMY.md](REWARD_ECONOMY.md).

**The run.** 40 descents for each of the 8 expeditions in each arm (320 a arm), Floors I to VI. Each floor's real map is walked by a seeded path and each room's relic screens are dealt by the run's own functions; every fight is won, no fight is played, and the Dig's finds (dug in a fight) and the events' own relic options are not dealt. The taking is a fixed policy and an upper bound: the first card of every relic choice, the relic card of an old-economy screen, and the cheapest relic at every trader or Antiquary.

## Headline

| | Economy on | Economy off |
| --- | --- | --- |
| Relic cards dealt | 13596 | 6885 |
| Floor-limit violations (a rarity the floor's table holds at 0) | **0** | 481 (the old odds; shown for comparison) |
| Relics taken a descent (policy upper bound) | 11.6 | 20.9 |
| Different relics among Floors I–II's cards | 93 of 4154 | 110 of 2073 |
| A card already dealt in the same descent | 12.8% | 4.7% |
| A card whose copy would change nothing, or closed to the expedition | 0 | 0 |

## Eligible pool by expedition and floor (economy on)

Relics open to a draw on a fresh descent (`relicPool`: the expedition, `needs`, flags and `floorMin`): common / uncommon / rare / legendary, and how many are the expedition's own. The rare catalog relics open from Floor III (their `floorMin`); the table's hard limits then decide which rarities a floor deals.

| Expedition | Floor I | Floor II | Floor III | Floor IV | Floor V | Floor VI |
| --- | --- | --- | --- | --- | --- | --- |
| The Grand Army Post | 37 / 37 / 6 / 20 (4 own) | 37 / 37 / 8 / 20 (4 own) | 38 / 37 / 92 / 20 (5 own) | 38 / 37 / 92 / 20 (5 own) | 38 / 37 / 92 / 20 (5 own) | 38 / 37 / 92 / 20 (5 own) |
| The Antiquarian Society’s Dig | 35 / 36 / 6 / 19 (0 own) | 35 / 36 / 8 / 19 (0 own) | 36 / 36 / 92 / 19 (1 own) | 36 / 36 / 92 / 19 (1 own) | 36 / 36 / 92 / 19 (1 own) | 36 / 36 / 92 / 19 (1 own) |
| The Burglars’ Crew | 32 / 34 / 7 / 19 (1 own) | 32 / 34 / 9 / 19 (1 own) | 33 / 34 / 93 / 19 (2 own) | 33 / 34 / 93 / 19 (2 own) | 33 / 34 / 93 / 19 (2 own) | 33 / 34 / 93 / 19 (2 own) |
| The Order of the Quiet Tide | 33 / 37 / 6 / 19 (0 own) | 33 / 37 / 8 / 19 (0 own) | 34 / 37 / 92 / 19 (1 own) | 34 / 37 / 92 / 19 (1 own) | 34 / 37 / 92 / 19 (1 own) | 34 / 37 / 92 / 19 (1 own) |
| The Ratcatcher’s Kennel | 36 / 38 / 6 / 20 (4 own) | 36 / 38 / 8 / 20 (4 own) | 37 / 38 / 91 / 20 (4 own) | 37 / 38 / 91 / 20 (4 own) | 37 / 38 / 91 / 20 (4 own) | 37 / 38 / 91 / 20 (4 own) |
| The Alienist’s Asylum | 32 / 34 / 6 / 19 (0 own) | 32 / 34 / 8 / 19 (0 own) | 33 / 34 / 90 / 19 (0 own) | 33 / 34 / 90 / 19 (0 own) | 33 / 34 / 90 / 19 (0 own) | 33 / 34 / 90 / 19 (0 own) |
| The Machinist’s Works | 33 / 35 / 6 / 20 (2 own) | 33 / 35 / 8 / 20 (2 own) | 34 / 35 / 91 / 20 (2 own) | 34 / 35 / 91 / 20 (2 own) | 34 / 35 / 91 / 20 (2 own) | 34 / 35 / 91 / 20 (2 own) |
| The Wrenhaven Watch | 36 / 37 / 6 / 19 (2 own) | 36 / 37 / 8 / 19 (2 own) | 37 / 37 / 93 / 19 (4 own) | 37 / 37 / 93 / 19 (4 own) | 37 / 37 / 93 / 19 (4 own) | 37 / 37 / 93 / 19 (4 own) |

## Rarity frequencies against the tables (economy on)

Each cell: the share of cards dealt, and in brackets the table's weight. The weights are per draw; a share differs where a rarity's pool is small (copies held fade it) or empty (it falls to an allowed rarity). A master on Floor III deals a legendary first while none has been offered (legendary pity, and the tables offer none before Floor III), so its legendary share there stands well above 5; once a legendary is taken every legendary chance is halved (`C.LEGEND_TAKEN`). The Burglars' fence, a rare the relic names, is left out of the Antiquary's rows.

### An elite's choice of three

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 288 | 82.6% (80) | 17.4% (20) | 0.0% (0) | 0.0% (0) |
| II | 369 | 67.8% (65) | 27.9% (30) | 4.3% (5) | 0.0% (0) |
| III | 420 | 44.5% (50) | 37.6% (37) | 17.1% (12) | 0.7% (1) |
| IV | 546 | 39.9% (40) | 39.9% (40) | 19.0% (18) | 1.1% (2) |
| V | 585 | 25.6% (30) | 42.4% (42) | 29.4% (24) | 2.6% (4) |
| VI | 555 | 20.7% (20) | 46.3% (42) | 29.7% (32) | 3.2% (6) |

### A master's choice of three

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 960 | 42.5% (45) | 57.5% (55) | 0.0% (0) | 0.0% (0) |
| II | 960 | 30.3% (30) | 58.1% (60) | 11.6% (10) | 0.0% (0) |
| III | 958 | 10.2% (15) | 34.9% (50) | 22.2% (30) | 32.7% (5) |
| IV | 959 | 12.2% (10) | 45.4% (45) | 37.2% (35) | 5.2% (10) |
| V | 959 | 6.8% (5) | 36.4% (35) | 48.8% (45) | 8.0% (15) |

### The Antiquary's shelf

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 655 | 81.8% (80) | 18.2% (20) | 0.0% (0) | 0.0% (0) |
| II | 810 | 66.9% (65) | 27.9% (30) | 5.2% (5) | 0.0% (0) |
| III | 710 | 49.4% (50) | 38.0% (37) | 11.8% (12) | 0.7% (1) |
| IV | 1032 | 40.2% (40) | 40.7% (40) | 17.6% (18) | 1.5% (2) |
| V | 1212 | 31.6% (30) | 41.3% (42) | 25.4% (24) | 1.7% (4) |
| VI | 1062 | 20.3% (20) | 43.6% (42) | 33.2% (32) | 2.8% (6) |

### The curio (unknown encounters)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| II | 66 | 21.2% (30) | 75.8% (60) | 3.0% (10) | 0.0% (0) |
| III | 56 | 14.3% (15) | 53.6% (50) | 30.4% (30) | 1.8% (5) |
| IV | 62 | 8.1% (10) | 45.2% (45) | 38.7% (35) | 8.1% (10) |
| V | 62 | 9.7% (5) | 33.9% (35) | 53.2% (45) | 3.2% (15) |
| VI | 76 | 0.0% (0) | 26.3% (25) | 60.5% (50) | 13.2% (25) |

### The Quartermaster (the find's odds, held to the floor's limits)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| II | 15 | 86.7% | 13.3% | 0.0% | 0.0% |
| III | 17 | 64.7% | 23.5% | 11.8% | 0.0% |
| IV | 18 | 50.0% | 38.9% | 11.1% | 0.0% |
| V | 17 | 29.4% | 52.9% | 17.6% | 0.0% |

## For comparison: the old screens (economy off)

### An ordinary victory's relic card

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 385 | 62.9% | 31.2% | 6.0% | 0.0% |
| II | 520 | 71.9% | 22.9% | 5.2% | 0.0% |
| III | 507 | 52.7% | 38.3% | 7.7% | 1.4% |
| IV | 625 | 56.2% | 32.8% | 9.9% | 1.1% |
| V | 643 | 41.5% | 41.7% | 15.9% | 0.9% |
| VI | 669 | 43.9% | 37.1% | 17.8% | 1.2% |

### An elite's relic card

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 96 | 0.0% | 83.3% | 16.7% | 0.0% |
| II | 157 | 0.0% | 66.9% | 21.7% | 11.5% |
| III | 148 | 0.0% | 71.6% | 21.6% | 6.8% |
| IV | 175 | 0.0% | 66.3% | 31.4% | 2.3% |
| V | 171 | 0.0% | 60.8% | 36.8% | 2.3% |
| VI | 182 | 0.0% | 53.3% | 42.9% | 3.8% |

### A master's relic card

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 320 | 0.0% | 0.0% | 100.0% | 0.0% |
| II | 320 | 0.0% | 0.0% | 72.5% | 27.5% |
| III | 318 | 0.0% | 0.0% | 30.8% | 69.2% |
| IV | 308 | 0.0% | 0.0% | 76.0% | 24.0% |
| V | 311 | 0.0% | 0.0% | 77.2% | 22.8% |

### The trader's shelf (as displayed)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 112 | 56.3% | 29.5% | 14.3% | 0.0% |
| II | 124 | 67.7% | 24.2% | 8.1% | 0.0% |
| III | 111 | 67.6% | 23.4% | 9.0% | 0.0% |
| IV | 134 | 64.2% | 24.6% | 11.2% | 0.0% |
| V | 128 | 64.1% | 23.4% | 12.5% | 0.0% |
| VI | 149 | 67.1% | 18.8% | 14.1% | 0.0% |

## Floor restrictions

Economy on: **0** cards of a rarity the floor's table holds at 0 (a rarity a rule names, the fence's rare and the Patron’s Engraved Card’s, is left out: it is dealt as named). Economy off, measured against the same tables: master card 408, elite card 34, fight card 23, trader 16.

## Diversity and repeats

- Early diversity (Floors I and II, every descent together): economy on 93 different relics among 4154 cards; off 110 among 2073.
- Within a descent, the share of its cards that are different relics: on 87.7%, off 95.4%.
- Repeated offers (a relic already dealt earlier in the same descent): on 12.8%, off 4.7%. A held relic may be dealt again by design (docs/STACKING.md); each copy held fades it by a fifth.
- Unusable relics dealt (a copy that would change nothing, `relicAddsNothing`, or a relic closed to the expedition by `party`, `needs` or its flag): on 0, off 0.

## The Antiquary's stock

- 986 shelves; 5.68 relics a shelf (five, six from Floor IV, and the Burglars' fence one more); 0 shelves with a relic twice.
- Different rarities on a shelf: 2.50 on average; 201 different relics among 5605 on every shelf together.
- The old trader, for comparison: 0.92 relics displayed a visit (its stock shows three or four things of every kind).

## Relics taken per floor (policy upper bound)

| | Floor I | Floor II | Floor III | Floor IV | Floor V | Floor VI | Descent |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Economy on | 1.71 | 1.99 | 1.97 | 2.20 | 2.36 | 1.32 | 11.55 |
| Economy off | 2.86 | 3.50 | 3.41 | 3.95 | 3.97 | 3.16 | 20.85 |

## Faction relics (economy on)

| Expedition | Own relics open (Floor I / III) | Offers that are its own | Own relics seen |
| --- | --- | --- | --- |
| The Grand Army Post | 4 / 5 | 3.8% (65) | 5 of 5 |
| The Antiquarian Society’s Dig | 0 / 1 | 0.4% (6) | 1 of 1 |
| The Burglars’ Crew | 1 / 2 | 0.6% (10) | 2 of 2 |
| The Order of the Quiet Tide | 0 / 1 | 0.2% (4) | 1 of 1 |
| The Ratcatcher’s Kennel | 4 / 4 | 3.0% (51) | 4 of 4 |
| The Alienist’s Asylum | 0 / 0 | 0.0% (0) | 0 of 0 |
| The Machinist’s Works | 2 / 2 | 0.9% (15) | 2 of 2 |
| The Wrenhaven Watch | 2 / 4 | 2.7% (45) | 4 of 4 |

## Pity

- Economy on: pity owed (at 8 cards below rare) and a rare dealt on 16 screens; the most cards below rare counted at a screen 8; on average 1.40.
- Economy off: pity owed (at 8 cards below rare) and a rare dealt on 0 screens; the most cards below rare counted at a screen 6; on average 0.89.
- Under the economy pity is counted only by draws that could deal a rare and fires only where the floor allows one, so Floor I's draws neither count nor fire it.

## Early action generation, strength and intelligence

Descents whose Floors I and II dealt at least one relic of the kind (action generation: the catalog's batch F or `tempo`; strength: batch E or `elite`; intelligence: batch D, `intel` or `probe`). Every relic dealt is open to the expedition (`party`, `needs`), so each is compatible.

| | Action generation | Strength | Intelligence | Action and strength or intelligence |
| --- | --- | --- | --- | --- |
| Economy on | 81.9% | 87.8% | 99.1% | 81.9% |
| Economy off | 44.7% | 80.0% | 95.3% | 44.7% |

## Evolutions

- The Quarrymen’s Dynamite held with no evolution: a master on Floors III to V dealt its evolution card on 301 of 900 screens (33.4%; one in three by design, by the descent's seed; under the economy it takes one of the master's three places and legendary pity never holds it back).
- In the simulated descents (the Quarrymen’s Dynamite taken by the policy): economy on 4 of 29 eligible masters, off 23 of 110. Evolutions are never on an ordinary screen or a shelf.

## What this does not show

It counts what is dealt, not what a player would take or how a descent would fare: whether the economy is fun or balanced needs play with the flag on. The taking policy is an upper bound, fights are not played (so nothing a fight earns is dealt), and the Dig's finds and the events' own relic options are left out.
