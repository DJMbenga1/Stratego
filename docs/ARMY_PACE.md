# The army's pace: fewer pieces, more relics on Floors I and II (proposal)

The owner, 9 Dec 2026: "players are getting soldiers way too fast and not enough relics, so in the Floor I and II fights
a lot of soldiers just stand around and you're inundated with more and more soldiers."

This page measures that, names the causes in the code, and proposes ideas. Nothing here is built yet.

## What the numbers say

**The walk.** 240 descents (30 seeds for each of the 8 expeditions) on the real maps of Floors I and II, with the run's
own functions (`battleRewardOptions`, `economySpoils`, `recruitRoomOffers`, the Antiquary's shelf, the curio). Every
fight is won. The path prefers fights, elites and recruit rooms where the map allows. The player takes a piece from
every screen that offers one (the smart bot does so in 119 of 124 drafts, docs/RECRUITMENT_ECONOMY.md), the first relic
of every relic choice, and the cheapest relic at the Antiquary when the purse allows. Events' own pieces, the trader's
pieces and each expedition's own growth (the Kennel's litters) are not counted, so the roster is if anything larger in
play. The script is described at the end.

| Fight | Your roster | You field | Horrors | Relics you hold |
| --- | ---: | ---: | ---: | ---: |
| Floor I, ordinary | 6.7 | 6.7 | 6.0 | 1.2 |
| Floor I, elite | 7.4 | 7.4 | 7.8 | 1.1 |
| Floor I, master | 8.3 | 8.3 | 7.4 | 1.9 |
| Floor II, ordinary | 10.1 | 10.1 | 8.0 | 3.1 |
| Floor II, elite | 10.5 | 10.4 | 9.8 | 2.9 |
| Floor II, master | 12.0 | 11.6 | 8.5 | 3.9 |

By the end of Floor II the roster is 13.0 pieces (the Kennel 15.7, the Works and the Burglars 11.7) and you hold 4.9
relics, one of them the expedition's own from the start. A path that takes any room (`--path random`) ends Floor II with
12.2 pieces and 4.7 relics.

- **Gained over Floors I and II:** 6.7 pieces (3.3 from ordinary wins, 1.1 from elites, 2 from masters, 0.3 from
  recruit rooms) against 3.8 relics (1.1 from elites, 2 from masters, 0.6 bought at the Antiquary, 0.08 curios).
- **What the screens show:** 6.7 screens offer pieces, 13.7 piece cards in all; 3.1 screens offer relics, 9.2 relic
  cards in all (and the Antiquary's shelf, for silver).
- **Floor I is fought with what you set out with.** The first relic you earn comes after the Floor I elite (if your
  path takes it) or after the Floor I master; before that only the Antiquary sells one, and the purse rarely allows it.
- **The smart bot agrees.** 24 descents with the full smart bot (Terror 0, every accession open, stopped at Floor III;
  the horrors now beat it often on Floor I, so 11 reached Floor II): on Floor II it fielded 11.2 pieces against 7.6
  horrors in ordinary fights and 13.4 against 8.3 at the master. Even the bot, which searches every move, left one mover
  in six unmoved in its Floor II fights (2.4 of 10.8 in an ordinary fight).

## Why it happens

1. **Every win offers two pieces, and a piece is free.** An ordinary win's screen is a recruit, a training card and a
   second recruit (`battleRewardOptions` fills its empty places with recruits). An elite's and a master's screens are
   the same before their relic choice. Passing pays nothing: `takeSilver` returns 0 on a victory's screen. So the
   piece is always the best take.
2. **Ordinary wins never deal a relic.** The revised reward economy (docs/REWARD_ECONOMY.md, rule 1: "an ordinary
   victory develops the army") moved every relic to the elite's and the master's choice, the Antiquary and the curio.
   The relics a descent can take fell from 20.9 to 11.5 (an upper bound, docs/REWARD_SIM.md). The curio starts on Floor II and comes
   from one event in six; the Antiquary's commons cost about 55 silver against 40 to 50 at set-out and 14 to 22 a win.
3. **Nothing pushes back on fielding everyone.** The lineup adds each recruit when a place is open (`defaultFielded`),
   and the horrors' host is fixed by the room (docs/ARMY_FOUNDATION.md), so a bigger field is never answered.
4. **The board is small.** You set up two rows deep: 13 places and the Volume behind a front of 7. Fights on Floors I
   and II last 10 to 20 turns of two actions, so a field of 11 or more gives each piece a move or two.

## Ideas

Each idea names what it changes, what it should do, and the cost. Several fit together.

### A. Fewer pieces

- **A1. One piece on an ordinary win, and one relic.** The screen becomes a recruit, a training card and a relic drawn
  by the ordinary table (Floor I: 80 common, 20 uncommon). Taking a piece now costs a relic. The swarm player still
  builds a swarm; everyone else gets a real choice on every win. Measured in the walk (the same 240 descents):

  | The player | Roster, end of Floor II | Relics, end of Floor II | Relics held at the Floor I master | Field against horrors, Floor II master |
  | --- | ---: | ---: | ---: | ---: |
  | Today (takes every piece) | 13.0 | 4.9 | 1.9 | 11.6 against 8.5 |
  | A1, always takes the piece | 13.0 | 4.9 | 1.9 | 11.6 against 8.5 |
  | A1, takes the piece only while its roster is no larger than the last host | 11.1 | 6.8 | 2.5 | 10.1 against 8.5 |
  | A1, always takes the relic | 9.8 | 8.1 | 3.2 | 8.8 against 8.5 |

  Every player above still takes the pieces of elites, masters and recruit rooms, where no relic competes on the same
  screen. Under A1 the screens show 10.4 piece cards and 12.6 relic cards over the two floors, against 13.7 and 9.2.

  Cost: small (`battleRewardOptions`; the card drawn as the elite's are, by the ordinary table and its floor limits).
  It reverses rule 1 of the revised reward economy, and the tests that assert rule 1 (test/reward-economy.test.js,
  test/rewardfix.test.js) change with it. The classic rewards' fixture is untouched.
- **A2. Swap the lanes.** Ordinary wins deal the relic choice (three relics, ordinary table); elites and masters bring
  the pieces as well as their relics. Piece screens fall from 6.7 to about 3.4 over two floors. Cost: small, but a
  bigger change of feel than A1: a piece becomes an event of the floor, not of every fight.
- **A3. A piece costs silver to sign.** A victory's recruit costs half the trader's price (a runner 12 silver, a 4
  25, a 7 60). Pieces and relics then draw on the same purse. Cost: small; it adds a sum to every screen, and early silver is
  thin.
- **A4. Masters bring no pieces.** A master's screen becomes its training card and its relic choice. Two fewer pieces
  over Floors I and II, and the master's screen is about power. Cost: very small.

### B. More relics, sooner

- **B1. A relic at set-out.** As the descent begins, choose one of three commons (after the wheel, before the first
  room). Floor I is no longer fought with one relic, and a build has a seed from the first fight. Cost: small (a card
  screen that exists).
- **B2. The curio from Floor I, in one event in three.** Today it is from Floor II and one event in six. A path meets
  about 1.2 events over the two floors, so this is about 0.4 curios a descent instead of 0.1: cheap, but small alone.
  Cost: two numbers (`C.ECONOMY.curioFrom`, `curioEvery`).
- **B3. Cheaper relics at the Antiquary on Floors I and II.** Commons at 40 instead of about 55, or 20 more silver at
  set-out, so the first shop can sell one. Cost: numbers.

### C. A spare piece becomes something

- **C1. Passing pays.** Declining a victory's pieces pays silver (`C.TAKE_SILVER`: 10 on Floors I and II), which the
  Antiquary turns into relics. Cost: one line (`takeSilver`). Weak alone while the piece is free; good beside A1 or A3.
- **C2. Mustering out pays by rank.** A dismissed piece pays half its trader's price (a runner 12, a 7 60) instead of
  5 silver (`C.DISMISS_SILVER`). A crowded roster becomes Antiquary money; the player chooses when. Cost: small.
- **C3. Two pieces into one.** At a rest site, two pieces of the same rank drill into one of the next rank on the line
  of rank (`C.PROMOTE`); the abilities of both are kept by the one, by their stacking rules. Many becomes strong
  instead of crowded. Cost: medium (a rest-site action and its card).

### D. A big army does not crowd the fight

- **D1. Reserves for everyone.** The board takes the first places of your lineup on Floors I and II (say 9); the rest
  wait off the board and come out from your back row as yours fall, as the Kennel's waiting dogs do now
  (`deploymentUnits`, the kennel). A big roster becomes staying power, not clutter. The Kennel keeps its larger kennel.
  Cost: medium to large; it changes setup and the fight's reading of each side's count.
- **D2. The field grows with the floors.** Floors I and II field fewer than the expedition's own number, scaled to it
  (for example two thirds on Floor I and five sixths on Floor II: the Grand Army 9 and 11, the Kennel 13 and 17, the
  Works 7 and 8), and the full number from Floor III. The bench is a choice from the first floor, and relics that add
  places (the Lowell Mill Bell, the Two Extra Mess Tins, the Long Table) matter early. Cost: small in code, but it
  changes a standing rule (each expedition's field size).
- **D3. New pieces wait on the bench.** A recruit goes to the bench, not into the lineup; you put it in. Cost: very
  small. Alone it changes little (a bigger field is still free), but it makes fielding a decision you see.

## Recommended

1. **A1** (one piece, one training card, one relic on every ordinary win): the most direct fix, it keeps the
   choice with the player, and a swarm is still possible.
2. **B1** (a relic at set-out): Floor I is where relics are fewest; every fight there is fought with one today.
3. **C2** (mustering out pays by rank): the pieces you already have become relics if you want.

B2 (the curio from Floor I) is two numbers and can go with them.

Then play Floors I and II and measure again (the walk, and the smart bot once its reward choice weighs a relic against a
piece). If the field still feels crowded, try **D2** or **D1** next. A2 and A3 are the stronger versions of A1, if A1
is not enough.

## What you would decide

1. A1, or the stronger A2 (pieces only from elites, masters and recruit rooms).
2. Whether to reverse rule 1 of the revised reward economy (ordinary wins deal no relic).
3. Whether the field on Floors I and II may change (D1 or D2), or stays each expedition's own number on every floor.
4. What silver a mustered-out piece pays (C2), and whether passing a piece pays (C1).

## How this was measured

`node tools/army-pace.js` (the tables above; `--a1 --policy piece|mixed|relic` for A1's rows, `--path random` for a
path that takes any room). It walks the real maps with `Run.newRun`, `Run.generateMap`, `Run.enterNode`,
`Run.battleRewardOptions`, `Run.economySpoils`, `Run.takeOffer` and `Run.relicDraw`: seeds 1 to 30 of each
expedition, Terror 0, every accession open. The horrors are the host each room deals (`Run.hostFor`), less the Volume;
your field and theirs count traps. A1 is modelled by drawing the relic card with `Run.relicDraw(run, 'elite', {
affinity: true })` on each ordinary win. Run it again after a change to see the new pace. The bot's numbers are the
smart bot (`tools/playbot/sim.js`, look-ahead on), 24 descents of seeds 1 to 32 (the last three, still playing, were
stopped), each stopped at Floor III, the expedition by seed.

What it does not show: whether any of this is fun. The walk wins every fight; the bot loses often on Floor I, so its
deeper numbers rest on a few descents.
