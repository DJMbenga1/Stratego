# The revised reward economy

The relic catalog's section 8 ("Rarity and acquisition requirements"), built behind one flag, **`rewardEconomy`**
(group `reward`, js/catalog-relics.js). It is a base rule of the game (the owner, 7 Dec 2026: every flag is a standard
rule, played in every descent; there are no experimental rules). The flag survives only as a switch: a test names it
off (`'-rewardEconomy'`, or `'classic'` for every flag) to compare with the classic rewards.

With the flag off every draw is the one it was: the same cards, the same stock and the same run stream after them
(test/reward-economy.test.js replays `test/fixtures/rewards-classic.json`, 360 seeded cases of every expedition on
Floors I to V, taken before this change and again when `main` made the Spare Spool a standard rule, 7 Dec 2026: 18
of the Watch's cases deal it, and with the standard rules off every case matched the first record; `node
test/fixtures/mk-rewards.js` takes a new baseline, only on purpose).

## The rules (flag on)

1. **An ordinary win offers a relic, a piece or two tactics** (the owner, 9 Dec 2026; docs/ENGINE_REWORK.md 7.2,
   built 10 Dec 2026; it replaced the alternation of a piece and a relic, docs/ARMY_PACE.md). Its one screen
   (`Run.ordinaryOptions`, `pending.ordinary`) holds a relic by the **ordinary** table (with affinity; rare pity counts
   it), the piece card (`Run.pieceCard`: a recruit while your roster is smaller than your field, training once it
   fills it: the early field promotion, the Works' refits or the drill's card) and two tactics on one card
   (`Run.tacticPair`, `kind: 'tactics'`); take one, or pass for half the silver a declined reward pays
   (`victorySpoils`). Relics that deal cards keep them: the Patron’s Engraved Card’s rares (a card a copy, from Floor
   III), the Sexton’s Burial Book, the Dig's finds, the Quartermaster, every faction's own acquisition.
2. **An elite gives all of it.** Two tactics at once, a rarity up (`Run.tacticPair`, shown under its first screen as
   `pending.gifted`). After its reward screen (the army's development: recruits and a training or refit card) comes a
   second screen of three
   different relics drawn by the **elite's** table (`economySpoils`, kept as `pending.spoils` and shown by `chooseReward`
   as its own screen): take one, or take half the silver a declined reward pays. The first is drawn with affinity, the
   second complements what you hold where the complement draw is on. The elite's table sits between the ordinary and the
   master's (the owner, 9 Dec 2026: elites and masters "weighted toward higher rarity"); it opens no rarity the ordinary
   table closes on a floor.
3. **A master adds an exceptional choice.** The same second screen, three cards by the **master's** table, the first
   relic drawn with affinity. On Floor III, while no legendary has been offered, the first relic is a legendary (legendary
   pity, `C.LEGEND_PITY_FLOOR`). An evolution card, when due (from Floor III, one master in three by the descent's
   seed, a base held with no evolution: the Quarrymen’s Dynamite, and with their flags the bases of parts E1 and E2, RELIC_CATALOG.md),
   takes the first of the three places; under the economy legendary pity never holds it back. The Floor VI master still ends the descent with no screen.
4. **The trader is the Antiquary.** Its relic shelf holds **five relics on Floors I to III and six from Floor IV**
   (`C.ECONOMY.antiquary`), all different, every one on display, by the ordinary table (the first with affinity, the
   second complementing). Prices are each relic's own; the Burglars' fence adds its stolen rare as before. The recruits,
   provisions and services are stocked as the trader's are. The screen is titled the Antiquary.
5. **Unknown encounters sometimes leave a curio.** From Floor II, one room in six (a hash of the descent's seed, the
   floor, the room and the rooms seen: never the run's stream, so seeing it changes no other draw) leaves a choice of
   **two relics by the master's table**, never a Standing Order. The card waits until the room is left (the catalog's
   card queue), is titled *Something Left Behind*, and passing it takes nothing.
6. **Hard floor limits.** A rarity a table holds at 0 on a floor is never dealt there: not by its odds, not by rare
   pity, not by an empty rarity's fallback, whatever affinity, the complement draw or copies held (`STACK_FADE`) would
   weigh (js/run.js `relicDraw`). The limits hold for every draw under the flag, the old sources included (the Dig's
   finds, the Quartermaster and the Burial Book keep their own odds, clipped to the ordinary table's limits). An empty rarity
   falls down first, then up, only to rarities the floor allows; with none left the draw deals nothing (a lack of
   commons never makes a rare). Only a rarity a rule names stands as named: the fence's rare, the Patron’s Engraved Card’s
   rare, an event's named relic. Relic `floorMin`, `party` and `needs` apply as ever.

Rare pity (`C.PITY_RARE`, eight reward cards below rare) is counted under the economy only by draws that could deal a
rare and fires only where the floor allows one, so Floor I neither counts nor fires it. At most one legendary stands on
a screen or shelf. Pity counts a relic win's, the elite's and the master's cards, never the Antiquary's or a curio's.

## The tables (`C.ECONOMY_ODDS`, weights by floor)

| Floor | Ordinary: a relic win's choice, the Antiquary | Elite's choice | Master's choice, curio |
| --- | --- | --- | --- |
| I | 0 / 100 / 0 / 0 | 0 / 100 / 0 / 0 | 0 / 100 / 0 / 0 |
| II | 0 / 95 / 5 / 0 | 0 / 80 / 20 / 0 | 0 / 75 / 25 / 0 |
| III | 0 / 87 / 12 / 1 | 0 / 72 / 25 / 3 | 0 / 60 / 33 / 7 |
| IV | 0 / 80 / 18 / 2 | 0 / 64 / 30 / 6 | 0 / 50 / 38 / 12 |
| V | 0 / 72 / 24 / 4 | 0 / 52 / 39 / 9 | 0 / 38 / 45 / 17 |
| VI | 0 / 62 / 32 / 6 | 0 / 40 / 45 / 15 | 0 / 25 / 50 / 25 (no master screen on Floor VI; the curio uses it) |

Common / uncommon / rare / legendary. Relics have no commons since the relic audit (docs/RELIC_AUDIT.md, 10 Dec 2026):
each table's common weight went to the uncommons, and the elite's and the master's took a little more rare from Floor
II so that they still lean higher than a relic win's (the legendary weights are as they were before). These are per-draw weights, not the chance of a rarity on a whole screen; each is
weighed by its rarity's share (copies held fade a relic by a fifth, `C.STACK_FADE`, and a legendary by half again while
another is held, `C.LEGEND_TAKEN`).

## Saves and the screens

`pending.spoils` (the relic choice) is kept and cleaned by `sanitize` as a draft's spoils always were, and so is an
ordinary win's screen (`pending.ordinary`, its two tactics' card kept while both are in the game); a curio waits in
`run.catalogQueue`; the Antiquary's shelf is the shop's `pending.relics` with `pending.antiquary`. The screens are the
existing card screens: the reward screen, then "Elite spoils" or the master's ("It is dead"), take one card or silver; an
ordinary win's "Victory reward", take one card or silver;
the Antiquary's shelf in the shop's relic row, and its one tactic beside it (docs/ENGINE_REWORK.md section 8); the curio as a queued card ("Take it, or pass."). Nothing new is shown in
play.

## Simulations

`node tools/reward-sim.js` writes [REWARD_SIM.md](REWARD_SIM.md): eligible pools by expedition and floor, rarity
frequencies against these tables, repeats, unusable cards, the Antiquary's stock, relics acquired per floor, faction
relics, floor-limit violations (0 with the economy on), pity, early action generation, strength and intelligence, and
evolutions, with the economy on and off on the same seeds.

## What the tests do not prove

test/reward-economy.test.js shows the rules do what this page prints and that nothing changes with the flag off. Neither
it nor the simulation says the economy is fun or balanced: that needs play with the flag on.
