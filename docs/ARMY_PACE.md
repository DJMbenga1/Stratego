# The army's pace: fewer pieces, more relics on Floors I and II (proposal)

The owner, 9 Dec 2026: "players are getting soldiers way too fast and not enough relics, so in the Floor I and II fights
a lot of soldiers just stand around and you're inundated with more and more soldiers."

This page measures that, names the causes in the code, and proposes ideas. **Built the same day** (see "Built" at the
end): ordinary wins alternate a piece and a choice of three relics, and elites draw by a richer table. Until that
section, "today" means the game before it, which `node tools/army-pace.js --design before` reproduces.

**Replaced, 10 Dec 2026** (docs/ENGINE_REWORK.md 7.2): an ordinary win now offers a relic, a piece or two tactics, take
one, and elites and masters give all of it. The alternation is retired; `node tools/army-pace.js` plays the new screens
(`--design engine`, the default) and `--design alternate` keeps the alternation as a model.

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

## Recommended (before the owner's decisions below)

1. **A1** (one piece, one training card, one relic on every ordinary win): the most direct fix, it keeps the
   choice with the player, and a swarm is still possible.
2. **B1** (a relic at set-out): Floor I is where relics are fewest; every fight there is fought with one today.
3. **C2** (mustering out pays by rank): the pieces you already have become relics if you want.

B2 (the curio from Floor I) is two numbers and can go with them.

Then play Floors I and II and measure again (the walk, and the smart bot once its reward choice weighs a relic against a
piece). If the field still feels crowded, try **D2** or **D1** next. A2 and A3 are the stronger versions of A1, if A1
is not enough.

## Decided (the owner, 9 Dec 2026)

1. **Relics come from ordinary fights, elites and masters.** Rule 1 of the revised reward economy ("an ordinary
   victory develops the army", no relic card) is reversed.
2. **The field size does not change** (D1 and D2 are out): each expedition keeps its own number on every floor.
3. **Dismissing a piece stays as it is** (C2 is out): it should not be a reward.
4. **Open:** whether a piece should be guaranteed after every fight ("it feels like it's too many at times").

## Should a piece come after every fight?

The whole descent, Floors I to VI (`node tools/army-pace.js --floors 6 --design <design>`). The player takes every
piece offered, so each row is what the design supplies. Every design but today's puts a relic card on an ordinary
win's screen beside the training card, and at most one piece card on any screen; where an ordinary screen holds no
piece, its third card is a second relic.

| Design | Roster at the masters of Floors II, III, VI | You field at the Floor II master (horrors 8.5) | The field fills | Bench at the Floor VI master | Relics, end of Floor VI |
| --- | --- | ---: | --- | ---: | ---: |
| **before** (today): two pieces on every win | 12.0, 15.7, 29.1 | 11.6 | Floor III | 16.8 | 12.6 |
| **every** (A1): a piece on every win | 12.0, 15.7, 28.9 | 11.6 | Floor III | 16.6 | 12.7 |
| **every**, a player who takes the piece only while outnumbered | 10.1, 12.1, 18.3 | 10.1 | Floor IV | 6.0 | 23.5 |
| **half**: a piece on every other ordinary win, every elite and master | 10.6, 13.4, 23.2 | 10.5 | Floor III | 10.9 | 18.5 |
| **early**: a piece on every win on Floor I, then from elites, masters and recruit rooms | 10.1, 12.0, 18.1 | 10.1 | Floor IV | 5.8 | 23.7 |
| **alternate** (the owner's): ordinary wins alternate a piece and a relic; elites and masters give both | 10.6, 13.5, 23.6 | 10.6 | Floor III to IV | 11.3 | 18.7 |
| **alternate**, each floor starting with a piece | 11.0, 14.1, 24.7 | 10.9 | Floor III | 12.4 | 17.1 |
| **big** (A2): pieces from elites, masters and recruit rooms | 8.8, 10.7, 16.7 | 8.8 | Floor V | 4.4 | 24.9 |
| **masters**: pieces from masters and recruit rooms | 7.7, 8.9, 12.9 | 7.7 | never quite | 0.9 | 24.9 |

The field is the board's 13 places (fewer for the Burglars, the Asylum and the Works). The horrors' masters field 7.4,
8.5, then 13 from Floor III; their ordinary hosts grow by about one a floor (6, 8, 9, 10, 11, 12).

What it shows:

- **A piece after every fight overshoots the board.** Today you gain about 23 pieces in a descent; the board needs about
  6 more than you set out with. The field is full from Floor III, and every piece after that sits on the bench: 17 of
  29 by the Floor VI master.
- **A choice alone halves the growth, but only for a player who chooses.** Under A1 a player who stops taking pieces
  once they outnumber the horrors ends with 18; one who always takes the piece still ends with 29, and every screen
  still shows a piece.
- **Floor I is where a piece matters most.** The armies set out with 5 to 9 pieces, and the opening army won 8 of 16
  fights against the first master where an army with seven recruits won 14 (docs/ARMY_FOUNDATION.md). The *big* and
  *masters* designs meet the Floor I master with 7.0 and 6.4 pieces (and 3.2 relics against today's 1.9).
- **Relics rise steeply.** A relic on every ordinary win deals about 12 more relics in a descent: 24 against 12.6 today
  (the classic rules' upper bound was 20.9). That is more power than the horrors have been tuned against; it needs the
  bot's measure, and a choice of relic or training on every win will take fewer.

**Recommended (first): early.** A piece on every win on Floor I, while the army forms; from Floor II, pieces come from elites,
masters and recruit rooms, and an ordinary win offers a relic, a second relic or training. It ends Floor II with 10 pieces
instead of 12, fills the field on Floor IV instead of III, and leaves about 6 on the bench by Floor VI: enough to choose
a lineup, not a crowd. The pieces that still come are the better ones (an elite's and a master's drafts are already
richer), recruit rooms become a reason to take a path, and each expedition's own growth (the Kennel's litters, the
Asylum's admissions, the Grand Army's promotions, the Works' refits, the swarm relics) does more of its growing. If it
still feels like too many, **big** is the leaner step; if Floor II feels thin, **half**.

## The owner's alternation (9 Dec 2026)

The owner: "alternating piece versus relic reward on every [ordinary] fight (so fight 1 gives piece, fight 2 gives relic,
fight 3 gives piece, etc.) and then elites and masters give both, which makes them tempting." Modelled as `--design
alternate`: an ordinary win's screen holds pieces or relics, never both, with its training card beside them; the count
runs through the descent and only ordinary wins advance it; elites and masters keep their piece screen and then their
relic choice.

- **Floors I and II ease.** At the Floor II master you field 10.6 against 8.5 horrors (11.6 today) and hold 5.3 relics
  (3.9 today). Floor I hardly changes (8.0 pieces at its master, 8.3 today): a path meets about one ordinary fight there
  before the elite, and the first win is a piece.
- **Relics rise to a level the game has known.** 18.7 relics by the end of Floor VI, against 12.6 today and the classic
  rules' 20.9; a relic on every ordinary win would deal 24.
- **The elites and masters are where the pieces are.** They give 9.2 of the 16.9 pieces a descent gains (ordinary wins
  6.3, recruit rooms 1.7), each with a relic, so an elite pays twice what an ordinary win does.
- **The bench still grows late.** The field is full from Floor III or IV, and about 11 pieces sit on the bench by the
  Floor VI master (17 today, 6 under *early*).
- **The count through the descent is better than a count that restarts each floor**: restarting gives a piece on every
  floor's first win, so more pieces (24.7) and fewer relics (17.1).

It meets the brief with the fewest moving parts: a rhythm the player can count, no rule that changes by floor, and the
relics where the horrors' tuning can follow. Left to decide: how many relics a relic win offers (two, with the elite's
three kept above it, or three), and whether a fight's room shows which it will give.

## How this was measured

`node tools/army-pace.js` (the first tables with `--design before`; `--design every --policy piece|mixed|relic` for
A1's rows, `--path random` for a path that takes any room, `--floors 6 --design alternate|before|every|half|early|big|masters`
for the whole descent, `--reset` to start each floor's alternation with a piece). With no `--design` it plays the game
as it is, the alternation dealt by `Run.relicWin` and `Run.relicWinOptions`. It walks the real maps with `Run.newRun`, `Run.generateMap`, `Run.enterNode`,
`Run.battleRewardOptions`, `Run.economySpoils`, `Run.takeOffer` and `Run.relicDraw`: seeds 1 to 30 of each
expedition, Terror 0, every accession open. The horrors are the host each room deals (`Run.hostFor`), less the Volume;
your field and theirs count traps. A1 is modelled by drawing the relic card with `Run.relicDraw(run, 'elite', {
affinity: true })` on each ordinary win. Run it again after a change to see the new pace. The bot's numbers are the
smart bot (`tools/playbot/sim.js`, look-ahead on), 24 descents of seeds 1 to 32 (the last three, still playing, were
stopped), each stopped at Floor III, the expedition by seed.

What it does not show: whether any of this is fun. The walk wins every fight; the bot loses often on Floor I, so its
deeper numbers rest on a few descents.

## Built (9 Dec 2026)

The owner settled the alternation's details: a relic win offers **three relics, take one**; it shows **relics only**;
**elites and masters lean to higher rarities**; and the map does not say which kind the next ordinary win gives.

- **The alternation** (js/run.js): `endFight` counts each ordinary win in `run.stats.ordinaryWins`; `Run.relicWin` reads
  an even count as a relic win, whose screen is `relicWinOptions`: three different relics by the ordinary table, the
  first with affinity and the second complementing (the Patron’s Engraved Card adds its rares, as on any victory's
  screen), taken by one card or passed for half the silver (`pending.relicWin`, `victorySpoils`). An odd count is the
  army's development, as before. Elites and masters never count: they give their development and then their relics.
  It is part of the revised reward economy (`rewardEconomy`), so the classic rules' rewards are what they were.
- **The elite's table** (`C.ECONOMY_ODDS.elite`, js/content.js): between the ordinary and the master's, opening only
  the rarities the ordinary table opens on each floor (Floor I 60 / 40 / 0 / 0 against the ordinary 80 / 20; Floor III
  32 / 45 / 20 / 3 against 50 / 37 / 12 / 1). The master's table, already the richest, is unchanged.
- **What it does** (`node tools/army-pace.js --floors 6`, the game's own functions): at the Floor II master you field
  10.6 against 8.5 horrors with 5.3 relics; by the end of Floor VI the roster is 23.4 (29.1 before) and you hold 18.6
  relics (12.6 before).
- **Where it is written**: How to play (Your army, Relics), the README's rewards, docs/REWARD_ECONOMY.md (rules 1 and 2,
  the tables), docs/REWARD_SIM.md (`node tools/reward-sim.js`), test/reward-economy.test.js.

## The smart bot, before and after (9 Dec 2026)

The smart playbot (look-ahead on, Terror 0, every accession dealt) played 28 descents to Floor III's master in each arm,
the same seeds and expeditions (the eight in turn): **before** (every ordinary win a piece win) and **the alternation**.
Paired on seeds that reached the same fight in both arms:

| The first fight of its kind | Pairs | Roster | Fielded | Relics | Horrors | Won |
|---|---:|---|---|---|---|---|
| Floor I's master | 19 | 8.5 → 8.2 | 8.6 → 8.3 | 1.7 → 1.9 | 7.3 → 7.3 | 13 → 13 |
| Floor II, first ordinary | 12 | 10.9 → 10.5 | 10.8 → 10.6 | 3.0 → 3.3 | 7.5 → 7.4 | 10 → 10 |
| Floor II's master | 6 | 15.3 → 14.0 | 13.8 → 13.7 | 3.8 → 5.2 | 8.5 → 8.3 | 6 → 6 |
| Floor III, first ordinary | 6 | 17.2 → 15.8 | 15.0 → 14.8 | 4.8 → 6.2 | 9.2 → 8.8 | 6 → 6 |
| Floor III's master | 6 | 19.7 → 17.7 | 14.8 → 13.8 | 6.2 → 8.7 | 13.0 → 12.8 | 6 → 5 |

- **The roster grows slower and the relics faster**, as the map walk said, but by less: the bot's paths hold about two
  ordinary fights a floor, so a floor has one relic win, and elites, masters and recruit rooms still bring pieces.
- **The board still fills.** The bot fields every piece it may, and by Floor II's master both arms field about 14:
  the alternation changes the bench, not the board. Movers that never moved in a fight (and lived) were 17% of the
  fielded movers before and 19% after (55 matched fights past the second): no change beyond the noise.
- **Wins did not move**: Floor III reached 8 → 9 of 28, its master beaten 6 → 6. Most descents end on Floor I in both
  arms (the first relic win comes at the second ordinary win), so these are few pairs; read them as a direction.
- If pieces standing about on the board is still the trouble, the alternation alone does not reach it. The field size
  stays, so the next levers are the pieces elites and masters bring (idea A4 for the masters), the recruit rooms, and
  the price of a piece (idea A3).

One descent (the Asylum, seed 5) stopped on the horrors' illegal move: a hidden piece with Attendant’s Grip held a
horror down alone, which the horrors' view could not see. Fixed: a grip that alone holds a piece down is felt, shown in
that side's view on its holder (still hidden), and tested in test/expansions.test.js.

Measured with a scratch harness over `tools/playbot/sim.js` (`playDescent(seed, 'smart', { terror: 0, unlocks: 'all',
start })`, the before arm keeping `run.stats.ordinaryWins` at 0 at each fight's start).
