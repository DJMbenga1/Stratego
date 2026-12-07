# Reward-generation simulations

Written by `node tools/reward-sim.js` (deterministic; the revised relic catalog's section 11). What the relic screens
deal over whole descents, with the revised reward economy on (the base rules, every flag) and off (the base rules
with `rewardEconomy` named off), on the same seeds. The rules are in [REWARD_ECONOMY.md](REWARD_ECONOMY.md).

**The run.** 40 descents for each of the 8 expeditions in each arm (320 a arm), Floors I to VI. Each floor's real map is walked by a seeded path and each room's relic screens are dealt by the run's own functions; every fight is won, no fight is played, and the Dig's finds (dug in a fight) and the events' own relic options are not dealt. The taking is a fixed policy and an upper bound: the first card of every relic choice, the relic card of an old-economy screen, and the cheapest relic at every trader or Antiquary.

## Headline

| | Economy on | Economy off |
| --- | --- | --- |
| Relic cards dealt | 13450 | 6839 |
| Floor-limit violations (a rarity the floor's table holds at 0) | **0** | 482 (the old odds; shown for comparison) |
| Relics taken a descent (policy upper bound) | 11.5 | 20.9 |
| Different relics among Floors I–II's cards | 115 of 4147 | 126 of 2072 |
| A card already dealt in the same descent | 12.7% | 4.5% |
| A card whose copy would change nothing, or closed to the expedition | 0 | 0 |

## Eligible pool by expedition and floor (economy on)

Relics open to a draw on a fresh descent (`relicPool`: the expedition, `needs`, flags and `floorMin`): common / uncommon / rare / legendary, and how many are the expedition's own. The rare catalog relics open from Floor III (their `floorMin`); the table's hard limits then decide which rarities a floor deals.

| Expedition | Floor I | Floor II | Floor III | Floor IV | Floor V | Floor VI |
| --- | --- | --- | --- | --- | --- | --- |
| The Grand Army Post | 37 / 38 / 6 / 21 (6 own) | 37 / 38 / 8 / 21 (6 own) | 38 / 38 / 93 / 21 (8 own) | 38 / 38 / 93 / 21 (8 own) | 38 / 38 / 93 / 21 (8 own) | 38 / 38 / 93 / 21 (8 own) |
| The Antiquarian Society’s Dig | 37 / 38 / 6 / 20 (5 own) | 37 / 38 / 8 / 20 (5 own) | 38 / 38 / 93 / 20 (7 own) | 38 / 38 / 93 / 20 (7 own) | 38 / 38 / 93 / 20 (7 own) | 38 / 38 / 93 / 20 (7 own) |
| The Burglars’ Crew | 33 / 36 / 7 / 20 (5 own) | 33 / 36 / 9 / 20 (5 own) | 34 / 36 / 95 / 20 (8 own) | 34 / 36 / 95 / 20 (8 own) | 34 / 36 / 95 / 20 (8 own) | 34 / 36 / 95 / 20 (8 own) |
| The Order of the Quiet Tide | 35 / 38 / 6 / 21 (5 own) | 35 / 38 / 8 / 21 (5 own) | 36 / 38 / 93 / 21 (7 own) | 36 / 38 / 93 / 21 (7 own) | 36 / 38 / 93 / 21 (7 own) | 36 / 38 / 93 / 21 (7 own) |
| The Ratcatcher’s Kennel | 36 / 39 / 6 / 20 (5 own) | 36 / 39 / 8 / 20 (5 own) | 37 / 39 / 93 / 20 (7 own) | 37 / 39 / 93 / 20 (7 own) | 37 / 39 / 93 / 20 (7 own) | 37 / 39 / 93 / 20 (7 own) |
| The Alienist’s Asylum | 33 / 37 / 6 / 20 (5 own) | 33 / 37 / 8 / 20 (5 own) | 34 / 37 / 92 / 20 (7 own) | 34 / 37 / 92 / 20 (7 own) | 34 / 37 / 92 / 20 (7 own) | 34 / 37 / 92 / 20 (7 own) |
| The Machinist’s Works | 34 / 37 / 6 / 21 (6 own) | 34 / 37 / 8 / 21 (6 own) | 35 / 37 / 93 / 21 (8 own) | 35 / 37 / 93 / 21 (8 own) | 35 / 37 / 93 / 21 (8 own) | 35 / 37 / 93 / 21 (8 own) |
| The Wrenhaven Watch | 37 / 39 / 6 / 21 (7 own) | 37 / 39 / 8 / 21 (7 own) | 38 / 39 / 94 / 21 (10 own) | 38 / 39 / 94 / 21 (10 own) | 38 / 39 / 94 / 21 (10 own) | 38 / 39 / 94 / 21 (10 own) |

## Rarity frequencies against the tables (economy on)

Each cell: the share of cards dealt, and in brackets the table's weight. The weights are per draw; a share differs where a rarity's pool is small (copies held fade it) or empty (it falls to an allowed rarity). A master on Floor III deals a legendary first while none has been offered (legendary pity, and the tables offer none before Floor III), so its legendary share there stands well above 5; once a legendary is taken every legendary chance is halved (`C.LEGEND_TAKEN`). The Burglars' fence, a rare the relic names, is left out of the Antiquary's rows.

### An elite's choice of three

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 288 | 82.6% (80) | 17.4% (20) | 0.0% (0) | 0.0% (0) |
| II | 369 | 67.5% (65) | 27.9% (30) | 4.6% (5) | 0.0% (0) |
| III | 417 | 44.1% (50) | 37.6% (37) | 17.5% (12) | 0.7% (1) |
| IV | 519 | 40.8% (40) | 40.5% (40) | 17.7% (18) | 1.0% (2) |
| V | 588 | 26.7% (30) | 42.7% (42) | 28.6% (24) | 2.0% (4) |
| VI | 573 | 21.8% (20) | 45.4% (42) | 28.8% (32) | 4.0% (6) |

### A master's choice of three

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 960 | 42.5% (45) | 57.5% (55) | 0.0% (0) | 0.0% (0) |
| II | 960 | 30.3% (30) | 58.1% (60) | 11.6% (10) | 0.0% (0) |
| III | 918 | 10.2% (15) | 34.5% (50) | 21.1% (30) | 34.1% (5) |
| IV | 937 | 11.8% (10) | 45.0% (45) | 36.6% (35) | 6.5% (10) |
| V | 938 | 7.4% (5) | 35.1% (35) | 49.9% (45) | 7.7% (15) |

### The Antiquary's shelf

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 655 | 81.8% (80) | 18.2% (20) | 0.0% (0) | 0.0% (0) |
| II | 805 | 66.6% (65) | 28.2% (30) | 5.2% (5) | 0.0% (0) |
| III | 710 | 49.4% (50) | 38.0% (37) | 11.8% (12) | 0.7% (1) |
| IV | 1032 | 40.1% (40) | 39.8% (40) | 18.4% (18) | 1.6% (2) |
| V | 1170 | 31.5% (30) | 41.4% (42) | 25.5% (24) | 1.7% (4) |
| VI | 1068 | 20.0% (20) | 44.9% (42) | 32.0% (32) | 3.0% (6) |

### The curio (unknown encounters)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| II | 64 | 21.9% (30) | 75.0% (60) | 3.1% (10) | 0.0% (0) |
| III | 56 | 12.5% (15) | 53.6% (50) | 32.1% (30) | 1.8% (5) |
| IV | 58 | 5.2% (10) | 48.3% (45) | 37.9% (35) | 8.6% (10) |
| V | 68 | 8.8% (5) | 30.9% (35) | 55.9% (45) | 4.4% (15) |
| VI | 70 | 0.0% (0) | 25.7% (25) | 61.4% (50) | 12.9% (25) |

### The Quartermaster (the find's odds, held to the floor's limits)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| II | 15 | 86.7% | 13.3% | 0.0% | 0.0% |
| III | 18 | 61.1% | 27.8% | 11.1% | 0.0% |
| IV | 20 | 55.0% | 40.0% | 5.0% | 0.0% |
| V | 15 | 26.7% | 66.7% | 6.7% | 0.0% |

## For comparison: the old screens (economy off)

### An ordinary victory's relic card

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 385 | 62.9% | 31.2% | 6.0% | 0.0% |
| II | 521 | 72.2% | 22.6% | 5.2% | 0.0% |
| III | 507 | 52.7% | 38.3% | 7.7% | 1.4% |
| IV | 623 | 56.2% | 33.5% | 9.3% | 1.0% |
| V | 648 | 42.7% | 39.5% | 16.5% | 1.2% |
| VI | 675 | 43.3% | 40.4% | 15.4% | 0.9% |

### An elite's relic card

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 96 | 0.0% | 83.3% | 16.7% | 0.0% |
| II | 155 | 0.0% | 67.1% | 21.3% | 11.6% |
| III | 148 | 0.0% | 71.6% | 21.6% | 6.8% |
| IV | 182 | 0.0% | 65.9% | 32.4% | 1.6% |
| V | 171 | 0.0% | 55.6% | 42.1% | 2.3% |
| VI | 187 | 0.0% | 56.1% | 42.2% | 1.6% |

### A master's relic card

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 320 | 0.0% | 0.0% | 100.0% | 0.0% |
| II | 320 | 0.0% | 0.0% | 72.2% | 27.8% |
| III | 305 | 0.0% | 0.0% | 29.2% | 70.8% |
| IV | 264 | 0.0% | 0.0% | 76.9% | 23.1% |
| V | 275 | 0.0% | 0.0% | 77.5% | 22.5% |

### The trader's shelf (as displayed)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 112 | 56.3% | 29.5% | 14.3% | 0.0% |
| II | 124 | 68.5% | 23.4% | 8.1% | 0.0% |
| III | 110 | 67.3% | 23.6% | 9.1% | 0.0% |
| IV | 138 | 63.8% | 23.2% | 13.0% | 0.0% |
| V | 129 | 64.3% | 21.7% | 14.0% | 0.0% |
| VI | 152 | 69.1% | 17.1% | 13.8% | 0.0% |

## Floor restrictions

Economy on: **0** cards of a rarity the floor's table holds at 0 (a rarity a rule names, the fence's rare and the Patron’s Engraved Card’s, is left out: it is dealt as named). Economy off, measured against the same tables: master card 409, elite card 34, fight card 23, trader 16.

## Diversity and repeats

- Early diversity (Floors I and II, every descent together): economy on 115 different relics among 4147 cards; off 126 among 2072.
- Within a descent, the share of its cards that are different relics: on 87.9%, off 95.6%.
- Repeated offers (a relic already dealt earlier in the same descent): on 12.7%, off 4.5%. A held relic may be dealt again by design (docs/STACKING.md); each copy held fades it by a fifth.
- Unusable relics dealt (a copy that would change nothing, `relicAddsNothing`, or a relic closed to the expedition by `party`, `needs` or its flag): on 0, off 0.

## The Antiquary's stock

- 979 shelves; 5.68 relics a shelf (five, six from Floor IV, and the Burglars' fence one more); 0 shelves with a relic twice.
- Different rarities on a shelf: 2.50 on average; 230 different relics among 5563 on every shelf together.
- The old trader, for comparison: 0.92 relics displayed a visit (its stock shows three or four things of every kind).

## Relics taken per floor (policy upper bound)

| | Floor I | Floor II | Floor III | Floor IV | Floor V | Floor VI | Descent |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Economy on | 1.71 | 1.99 | 1.97 | 2.18 | 2.35 | 1.30 | 11.50 |
| Economy off | 2.86 | 3.50 | 3.40 | 3.98 | 3.98 | 3.22 | 20.95 |

## Faction relics (economy on)

| Expedition | Own relics open (Floor I / III) | Offers that are its own | Own relics seen |
| --- | --- | --- | --- |
| The Grand Army Post | 6 / 8 | 4.7% (80) | 8 of 8 |
| The Antiquarian Society’s Dig | 5 / 7 | 4.5% (78) | 7 of 7 |
| The Burglars’ Crew | 5 / 8 | 4.2% (75) | 8 of 8 |
| The Order of the Quiet Tide | 5 / 7 | 3.5% (58) | 7 of 7 |
| The Ratcatcher’s Kennel | 5 / 7 | 4.4% (74) | 6 of 7 |
| The Alienist’s Asylum | 5 / 7 | 4.6% (74) | 7 of 7 |
| The Machinist’s Works | 6 / 8 | 4.1% (70) | 8 of 8 |
| The Wrenhaven Watch | 7 / 10 | 6.3% (100) | 10 of 10 |

## Pity

- Economy on: pity owed (at 8 cards below rare) and a rare dealt on 15 screens; the most cards below rare counted at a screen 8; on average 1.39.
- Economy off: pity owed (at 8 cards below rare) and a rare dealt on 3 screens; the most cards below rare counted at a screen 8; on average 0.96.
- Under the economy pity is counted only by draws that could deal a rare and fires only where the floor allows one, so Floor I's draws neither count nor fire it.

## Early action generation, strength and intelligence

Descents whose Floors I and II dealt at least one relic of the kind (action generation: the catalog's batch F or `tempo`; strength: batch E or `elite`; intelligence: batch D, `intel` or `probe`). Every relic dealt is open to the expedition (`party`, `needs`), so each is compatible.

| | Action generation | Strength | Intelligence | Action and strength or intelligence |
| --- | --- | --- | --- | --- |
| Economy on | 82.5% | 82.5% | 99.4% | 82.5% |
| Economy off | 45.9% | 79.1% | 95.6% | 45.9% |

## Evolutions

- The Quarrymen’s Dynamite held with no evolution: a master on Floors III to V dealt its evolution card on 301 of 900 screens (33.4%; one in three by design, by the descent's seed; under the economy it takes one of the master's three places and legendary pity never holds it back).
- In the simulated descents (the Quarrymen’s Dynamite taken by the policy): economy on 5 of 25 eligible masters, off 23 of 105. Evolutions are never on an ordinary screen or a shelf.

## What this does not show

It counts what is dealt, not what a player would take or how a descent would fare: whether the economy is fun or balanced needs play with the flag on. The taking policy is an upper bound, fights are not played (so nothing a fight earns is dealt), and the Dig's finds and the events' own relic options are left out.
