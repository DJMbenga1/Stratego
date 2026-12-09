# Reward-generation simulations

Written by `node tools/reward-sim.js` (deterministic; the revised relic catalog's section 11). What the relic screens
deal over whole descents, with the revised reward economy on (the base rules, every flag) and off (the base rules
with `rewardEconomy` named off), on the same seeds. The rules are in [REWARD_ECONOMY.md](REWARD_ECONOMY.md).

**The run.** 40 descents for each of the 8 expeditions in each arm (320 a arm), Floors I to VI. Each floor's real map is walked by a seeded path and each room's relic screens are dealt by the run's own functions; every fight is won, no fight is played, and the Dig's finds (dug in a fight) and the events' own relic options are not dealt. The taking is a fixed policy and an upper bound: the first card of every relic choice, the relic card of an old-economy screen, and the cheapest relic at every trader or Antiquary.

## Headline

| | Economy on | Economy off |
| --- | --- | --- |
| Relic cards dealt | 18170 | 6860 |
| Floor-limit violations (a rarity the floor's table holds at 0) | **0** | 484 (the old odds; shown for comparison) |
| Relics taken a descent (policy upper bound) | 16.5 | 20.9 |
| Different relics among Floors I–II's cards | 153 of 5279 | 170 of 2074 |
| A card already dealt in the same descent | 13.3% | 3.8% |
| A card whose copy would change nothing, or closed to the expedition | 0 | 0 |

## Eligible pool by expedition and floor (economy on)

Relics open to a draw on a fresh descent (`relicPool`: the expedition, `needs`, flags and `floorMin`): common / uncommon / rare / legendary, and how many are the expedition's own. The rare catalog relics open from Floor III (their `floorMin`); the table's hard limits then decide which rarities a floor deals.

| Expedition | Floor I | Floor II | Floor III | Floor IV | Floor V | Floor VI |
| --- | --- | --- | --- | --- | --- | --- |
| The Grand Army Post | 43 / 60 / 11 / 23 (7 own) | 43 / 60 / 15 / 23 (7 own) | 44 / 60 / 81 / 23 (8 own) | 44 / 60 / 81 / 23 (8 own) | 44 / 60 / 81 / 23 (8 own) | 44 / 60 / 81 / 23 (8 own) |
| The Antiquarian Society’s Dig | 43 / 60 / 11 / 22 (6 own) | 43 / 60 / 15 / 22 (6 own) | 44 / 60 / 81 / 22 (7 own) | 44 / 60 / 81 / 22 (7 own) | 44 / 60 / 81 / 22 (7 own) | 44 / 60 / 81 / 22 (7 own) |
| The Burglars’ Crew | 38 / 57 / 12 / 22 (5 own) | 38 / 57 / 16 / 22 (5 own) | 39 / 57 / 84 / 22 (8 own) | 39 / 57 / 84 / 22 (8 own) | 39 / 57 / 84 / 22 (8 own) | 39 / 57 / 84 / 22 (8 own) |
| The Order of the Quiet Tide | 40 / 59 / 11 / 23 (5 own) | 40 / 59 / 15 / 23 (5 own) | 41 / 59 / 82 / 23 (7 own) | 41 / 59 / 82 / 23 (7 own) | 41 / 59 / 82 / 23 (7 own) | 41 / 59 / 82 / 23 (7 own) |
| The Ratcatcher’s Kennel | 42 / 60 / 11 / 22 (5 own) | 42 / 60 / 15 / 22 (5 own) | 43 / 60 / 82 / 22 (7 own) | 43 / 60 / 82 / 22 (7 own) | 43 / 60 / 82 / 22 (7 own) | 43 / 60 / 82 / 22 (7 own) |
| The Alienist’s Asylum | 38 / 58 / 11 / 22 (5 own) | 38 / 58 / 15 / 22 (5 own) | 39 / 58 / 81 / 22 (7 own) | 39 / 58 / 81 / 22 (7 own) | 39 / 58 / 81 / 22 (7 own) | 39 / 58 / 81 / 22 (7 own) |
| The Machinist’s Works | 39 / 58 / 11 / 23 (6 own) | 39 / 58 / 15 / 23 (6 own) | 40 / 58 / 82 / 23 (8 own) | 40 / 58 / 82 / 23 (8 own) | 40 / 58 / 82 / 23 (8 own) | 40 / 58 / 82 / 23 (8 own) |
| The Wrenhaven Watch | 43 / 62 / 11 / 23 (9 own) | 43 / 62 / 15 / 23 (9 own) | 44 / 62 / 81 / 23 (10 own) | 44 / 62 / 81 / 23 (10 own) | 44 / 62 / 81 / 23 (10 own) | 44 / 62 / 81 / 23 (10 own) |

## Rarity frequencies against the tables (economy on)

Each cell: the share of cards dealt, and in brackets the table's weight. The weights are per draw; a share differs where a rarity's pool is small (copies held fade it) or empty (it falls to an allowed rarity). A master on Floor III deals a legendary first while none has been offered (legendary pity, and the tables offer none before Floor III), so its legendary share there stands well above 5; once a legendary is taken every legendary chance is halved (`C.LEGEND_TAKEN`). The Burglars' fence, a rare the relic names, is left out of the Antiquary's rows.

### A relic win's choice of three (every second ordinary win)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 180 | 76.1% (80) | 23.9% (20) | 0.0% (0) | 0.0% (0) |
| II | 951 | 66.1% (65) | 28.9% (30) | 4.9% (5) | 0.0% (0) |
| III | 726 | 46.8% (50) | 32.5% (37) | 19.8% (12) | 0.8% (1) |
| IV | 972 | 39.1% (40) | 38.2% (40) | 21.5% (18) | 1.2% (2) |
| V | 1005 | 33.1% (30) | 40.6% (42) | 23.6% (24) | 2.7% (4) |
| VI | 1017 | 17.6% (20) | 43.2% (42) | 35.8% (32) | 3.4% (6) |

### An elite's choice of three

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 288 | 63.5% (60) | 36.5% (40) | 0.0% (0) | 0.0% (0) |
| II | 393 | 45.0% (45) | 44.0% (45) | 10.9% (10) | 0.0% (0) |
| III | 429 | 35.0% (32) | 41.7% (45) | 21.0% (20) | 2.3% (3) |
| IV | 501 | 24.8% (25) | 42.3% (43) | 26.1% (26) | 6.8% (6) |
| V | 480 | 18.5% (17) | 42.3% (39) | 35.8% (35) | 3.3% (9) |
| VI | 573 | 9.6% (10) | 39.3% (34) | 42.4% (41) | 8.7% (15) |

### A master's choice of three

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 960 | 41.8% (45) | 58.2% (55) | 0.0% (0) | 0.0% (0) |
| II | 960 | 24.6% (30) | 59.5% (60) | 15.9% (10) | 0.0% (0) |
| III | 926 | 9.1% (15) | 37.1% (50) | 21.6% (30) | 32.2% (5) |
| IV | 922 | 11.0% (10) | 44.9% (45) | 38.5% (35) | 5.6% (10) |
| V | 930 | 6.6% (5) | 36.8% (35) | 48.3% (45) | 8.4% (15) |

### The Antiquary's shelf

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 655 | 82.0% (80) | 18.0% (20) | 0.0% (0) | 0.0% (0) |
| II | 780 | 65.9% (65) | 29.5% (30) | 4.6% (5) | 0.0% (0) |
| III | 755 | 49.7% (50) | 38.5% (37) | 10.7% (12) | 1.1% (1) |
| IV | 1116 | 39.6% (40) | 40.5% (40) | 18.9% (18) | 1.0% (2) |
| V | 1008 | 26.7% (30) | 43.8% (42) | 27.6% (24) | 1.9% (4) |
| VI | 1014 | 21.5% (20) | 44.8% (42) | 30.2% (32) | 3.6% (6) |

### The curio (unknown encounters)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| II | 64 | 37.5% (30) | 48.4% (60) | 14.1% (10) | 0.0% (0) |
| III | 60 | 10.0% (15) | 56.7% (50) | 30.0% (30) | 3.3% (5) |
| IV | 80 | 7.5% (10) | 43.8% (45) | 38.8% (35) | 10.0% (10) |
| V | 80 | 2.5% (5) | 40.0% (35) | 50.0% (45) | 7.5% (15) |
| VI | 110 | 0.0% (0) | 29.1% (25) | 55.5% (50) | 15.5% (25) |

### The Quartermaster (the find's odds, held to the floor's limits)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| II | 17 | 64.7% | 29.4% | 5.9% | 0.0% |
| III | 16 | 50.0% | 43.8% | 6.3% | 0.0% |
| IV | 22 | 72.7% | 22.7% | 4.5% | 0.0% |
| V | 23 | 47.8% | 43.5% | 8.7% | 0.0% |

## For comparison: the old screens (economy off)

### An ordinary victory's relic card

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 385 | 62.9% | 31.2% | 6.0% | 0.0% |
| II | 519 | 71.7% | 23.1% | 5.2% | 0.0% |
| III | 504 | 52.0% | 39.1% | 7.5% | 1.4% |
| IV | 629 | 57.1% | 32.6% | 9.4% | 1.0% |
| V | 644 | 43.6% | 38.5% | 16.9% | 0.9% |
| VI | 675 | 44.1% | 39.0% | 15.7% | 1.2% |

### An elite's relic card

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 96 | 0.0% | 84.4% | 15.6% | 0.0% |
| II | 158 | 0.0% | 67.1% | 21.5% | 11.4% |
| III | 145 | 0.0% | 70.3% | 22.1% | 7.6% |
| IV | 185 | 0.0% | 65.9% | 31.4% | 2.7% |
| V | 167 | 0.0% | 56.9% | 40.7% | 2.4% |
| VI | 175 | 0.0% | 53.1% | 43.4% | 3.4% |

### A master's relic card

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 320 | 0.0% | 0.0% | 100.0% | 0.0% |
| II | 320 | 0.0% | 0.0% | 71.3% | 28.8% |
| III | 310 | 0.0% | 0.0% | 31.0% | 69.0% |
| IV | 273 | 0.0% | 0.0% | 77.7% | 22.3% |
| V | 288 | 0.0% | 0.0% | 75.7% | 24.3% |

### The trader's shelf (as displayed)

| Floor | Cards | Common | Uncommon | Rare | Legendary |
| --- | --- | --- | --- | --- | --- |
| I | 112 | 56.3% | 29.5% | 14.3% | 0.0% |
| II | 125 | 68.0% | 24.0% | 8.0% | 0.0% |
| III | 109 | 67.0% | 22.9% | 10.1% | 0.0% |
| IV | 138 | 64.5% | 21.7% | 13.8% | 0.0% |
| V | 144 | 65.3% | 22.2% | 12.5% | 0.0% |
| VI | 149 | 66.4% | 16.8% | 16.8% | 0.0% |

## Floor restrictions

Economy on: **0** cards of a rarity the floor's table holds at 0 (a rarity a rule names, the fence's rare and the Patron’s Engraved Card’s, is left out: it is dealt as named). Economy off, measured against the same tables: master card 412, elite card 33, fight card 23, trader 16.

## Diversity and repeats

- Early diversity (Floors I and II, every descent together): economy on 153 different relics among 5279 cards; off 170 among 2074.
- Within a descent, the share of its cards that are different relics: on 86.9%, off 96.3%.
- Repeated offers (a relic already dealt earlier in the same descent): on 13.3%, off 3.8%. A held relic may be dealt again by design (docs/STACKING.md); each copy held fades it by a fifth.
- Unusable relics dealt (a copy that would change nothing, `relicAddsNothing`, or a relic closed to the expedition by `party`, `needs` or its flag): on 0, off 0.

## The Antiquary's stock

- 961 shelves; 5.66 relics a shelf (five, six from Floor IV, and the Burglars' fence one more); 0 shelves with a relic twice.
- Different rarities on a shelf: 2.51 on average; 252 different relics among 5437 on every shelf together.
- The old trader, for comparison: 0.91 relics displayed a visit (its stock shows three or four things of every kind).

## Relics taken per floor (policy upper bound)

| | Floor I | Floor II | Floor III | Floor IV | Floor V | Floor VI | Descent |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Economy on | 1.90 | 2.99 | 2.77 | 3.25 | 3.21 | 2.38 | 16.50 |
| Economy off | 2.86 | 3.51 | 3.38 | 4.00 | 4.00 | 3.17 | 20.93 |

## Faction relics (economy on)

| Expedition | Own relics open (Floor I / III) | Offers that are its own | Own relics seen |
| --- | --- | --- | --- |
| The Grand Army Post | 7 / 8 | 5.7% (130) | 8 of 8 |
| The Antiquarian Society’s Dig | 6 / 7 | 3.5% (76) | 7 of 7 |
| The Burglars’ Crew | 5 / 8 | 2.9% (65) | 8 of 8 |
| The Order of the Quiet Tide | 5 / 7 | 2.7% (62) | 7 of 7 |
| The Ratcatcher’s Kennel | 5 / 7 | 2.9% (62) | 7 of 7 |
| The Alienist’s Asylum | 5 / 7 | 2.3% (54) | 7 of 7 |
| The Machinist’s Works | 6 / 8 | 3.3% (75) | 8 of 8 |
| The Wrenhaven Watch | 9 / 10 | 4.7% (112) | 10 of 10 |

## Pity

- Economy on: pity owed (at 8 cards below rare) and a rare dealt on 34 screens; the most cards below rare counted at a screen 8; on average 1.62.
- Economy off: pity owed (at 8 cards below rare) and a rare dealt on 0 screens; the most cards below rare counted at a screen 7; on average 0.92.
- Under the economy pity is counted only by draws that could deal a rare and fires only where the floor allows one, so Floor I's draws neither count nor fire it.

## Early action generation, strength and intelligence

Descents whose Floors I and II dealt at least one relic of the kind (action generation: the catalog's batch F or `tempo`; strength: batch E or `elite`; intelligence: batch D, `intel` or `probe`). Every relic dealt is open to the expedition (`party`, `needs`), so each is compatible.

| | Action generation | Strength | Intelligence | Action and strength or intelligence |
| --- | --- | --- | --- | --- |
| Economy on | 100.0% | 91.3% | 99.4% | 100.0% |
| Economy off | 96.6% | 83.8% | 82.2% | 95.6% |

## Evolutions

- The Quarrymen’s Dynamite held with no evolution: a master on Floors III to V dealt its evolution card on 301 of 900 screens (33.4%; one in three by design, by the descent's seed; under the economy it takes one of the master's three places and legendary pity never holds it back).
- In the simulated descents (the Quarrymen’s Dynamite taken by the policy): economy on 12 of 32 eligible masters, off 15 of 55. Evolutions are never on an ordinary screen or a shelf.

## What this does not show

It counts what is dealt, not what a player would take or how a descent would fare: whether the economy is fun or balanced needs play with the flag on. The taking policy is an upper bound, fights are not played (so nothing a fight earns is dealt), and the Dig's finds and the events' own relic options are left out.
