# The engine rework: relics, tactics and the chain (gameplan)

## What the owner asked for

The owner, 9 Dec 2026, in one conversation:

- "I want this game to feel like building an engine, and with the amount of kind of unfun relics, it's almost
  impossible at this point." Tactics are a kit, in the same row as relics. Relics are, generally, expedition-wide
  effects that shape how you play; tactics are the things that build the chain (extra maneuvers and tactical
  actions). Action rites, mutations and abilities still give extra actions: sanity, rites and mutations are the world
  of exceptions.
- "If anything relics should be rarer but powerful, tactics should be relatively plentiful but require careful planning
  to make them work."
- "I don't think we should have sanity be a prerequisite for tactics, we should be encouraging tactics/relic combos to
  break the game (that's where the fun is), but we don't want tactics to be absolutely based on the chain, as players
  who want to do a single big rank 7 build or a bunch of smaller rank 2s should still be able to do that without being
  severely punished."
- "I don't think longer chains should give anything except a dopamine hit. Relics may change tactics and rarely give an
  action (I like exceptions)."
- "I love your tactics and relics for each build/expedition idea."
- "When a player starts a descent they should be offered a choice of a rare unit, a rare tactic, or rare relic (note I
  did not say legendary, those should stay extra special)."
- "Small amount of tactics should be available for sanity or silver purchase don't make them mutually exclusive.
  Sanity should still primarily be used for rites and mutations as already in the game while silver for relics."
- "A tactic is like: If one of your 3s move: move another. If one of your 6s kill: another lower rank gets a tactical
  action. If a 4 does a tactical action: a 2 gets a tactical action. So there's no really being 'lit' or not they're
  just like cards that have prerequisites to be able to use. I think that every fight should give a choice of either a
  unit, relic, or tactic, and masters/elites give you all 3."
- "Since tactics are going to be so simple: the choice after a fight is 1 relic, 1 unit, or 2 tactics."
- "We need to make it clear that relics, when you consolidate them, will have to be pretty powerful."
- "You should just send me relics or tactics you're unsure of power wise. Chances are, based on how I've seen you work,
  they'll be too weak for me."

## The plan in brief

- **Tactics** are cards with a prerequisite and an extra action: *when your 6 destroys a horror, a lower rank gets a
  tactical action.* Each time the prerequisite is met, you get the action. They are plentiful, they reward planning,
  and using one never costs sanity (section 4).
- **Relics** are fewer in the catalogue, and once consolidated **each one is pretty powerful**: worth more than a
  piece or two tactics, which is what it costs on every ordinary screen. They are expedition-wide rules that shape how
  you play, they may change tactics, and a rare few give an action themselves, as exceptions (sections 9.1 and 9.3).
- **The occult** (abilities, mutations, rites) keeps giving extra actions by its own limits (section 10): a tactic
  acts **when**, a rite **now** at a price, a mutation **on this piece**; rites can keep an action and tactics cannot.
- **Every build is fair.** A champion 7, a swarm of 2s, a trap fortress and a long-chain engine each have tactics and
  relics to build around, and rewards don't depend on how you win (sections 4.5 and 9.4).
- **Combos may break the game.** Only a true loop, where nothing on the board has changed, is stopped (section 4.3).
- **The chain is the applause:** the plaque, its bell and colours, the end card's record. Nothing reads it and it
  earns nothing (section 6).
- **After every fight: a relic, a piece, or two tactics; take one. Elites and masters give all of it,** a rarity up.
  A descent opens with a choice of a rare piece, a rare tactic or a rare relic, never a legendary (section 7).
- **The shops each sell a tactic or two,** the Reading Room for sanity and the Antiquary for silver. Sanity is still
  mainly for rites and mutations, silver mainly for relics and pieces (section 8).

Go again, agreed earlier the same day:

1. **Go again** gives you another turn's two actions (a maneuver and a tactical action), by any pieces (those that
   acted included), and it stays the same turn: "once a turn" limits do not reset and turn-start rules do not fire
   again.
2. **Every go again spends something that runs out:** a horror destroyed, or once a fight. (An occult go again may also
   ask its own sanity price, as the occult does.)
3. **The horrors never go again.** Their turn keeps its cap.

This page is the plan. **Phase 1 is built** (9 Dec 2026, section 14): go again, the chain that counts actions, and the
bots' baseline (section 6.1). **Phase 2 is built** (10 Dec 2026): tactics as cards, the sixteen combo relics as
tactics, their own look, and each expedition's starting tactic (sections 4.7 and 11). The rest is not built yet. Section 15 lists what is decided and what is still open, each
open point with Claude's default.

---

## 1. What is wrong today

A rough sort of the 332 relics by what their text does:

| What it does | Relics |
| --- | ---: |
| Gives an extra action (`action: true`; 13 common, 30 uncommon, 8 rare, 2 legendary) | 53 |
| Information: reveals, learning, the pencil marks | ~90 |
| Changes a clash: ranks, ties, draw backs | ~45 |
| Pays silver or sanity, or changes a price, and nothing on the board | ~50 |
| Narrow rules (18 of them evolutions of other relics) | ~60 |
| The army: fielding, reserves, raising | ~20 |
| Traps | ~15 |

The median relic text is 27 words; 30 run past 40. Most relics are a condition of their own ("a horror attacks your
4 or 5 and falls", "every third relic fenced") with an effect of their own. Few of them feed one another. A descent
holds about a dozen relics, drawn from 332, so the chance that two of them work together is small. That is why
building an engine feels almost impossible: the parts don't fit.

Extra actions come from six places with six sets of limits: 53 relics (no once-a-turn limits since 9 Dec), 8
abilities and 7 mutations (their own limits), about 15 rites (a sanity price), 9 doctrines and 3 signatures. The
relic draw weighs action relics double (`C.ACTION_WEIGHT`, retired in phase 4) to make them arrive at all.

## 2. Principles

1. **Parts share one grammar.** A small set of prerequisites and a small set of actions, so one tactic's action can
   meet another's prerequisite (section 5). Today almost every relic has a trigger of its own, so nothing connects.
2. **Relics are powerful; tactics are many and small.** A relic changes how you play the whole descent. A tactic is
   one extra action you earn by setting up its prerequisite. The power of a kit is in how its tactics are arranged,
   not in any one of them.
3. **Every build is fair.** Rewards don't depend on the chain or on any style of win.
4. **Breaking the game is allowed.** Finding the combo that breaks a fight is the fun.
5. **The chain is the applause.** Long turns are their own reward.
6. **Stratego stays at the centre.** A wrong guess against a hidden horror means the tactic waiting on that kill never
   fires, and a piece that falls is gone for the fight. Reading the board is what keeps any build going.

## 3. The layers, one job each

| Layer | Its job | Gives extra actions? |
| --- | --- | --- |
| **Pieces** | your army: ranks and their Stratego roles | no |
| **Relics** | always-on rules for the whole expedition: how clashes go, what you learn, how traps work, and **how your tactics behave** | **rarely**: a few legendaries, as exceptions |
| **Tactics** | a prerequisite and an extra action | yes: that is all they do |
| **The occult** (abilities, mutations, rites, pacts, sanity) | the world of exceptions: power on one piece or for a price | yes, by their own limits |
| **Expeditions** | doctrine, signature, track, and a starting tactic | doctrines and signatures as today |

## 4. Tactics

### 4.1 What a tactic is

A tactic is a card you keep for the descent, like a relic, shown in the HUD's row after your relics. It prints a
**prerequisite** and an **extra action**. The owner's three examples, in the glossary's words:

- *When your 3 takes a maneuver: another piece gets a maneuver.*
- *When your 6 destroys a horror: a lower rank gets a tactical action.*
- *When your 4 takes a tactical action: a 2 gets a tactical action.*

Every tactic prints:

- **When ...:** its prerequisite, from the grammar (section 5).
- **The action:** a maneuver, a tactical action, or (rarely) go again, and for whom: **it** (the piece that met the
  prerequisite) or **another** ("another piece", "a lower rank", "a 2").
- **Stack:** how copies add (`stack`, as relics and abilities declare it; docs/STACKING.md).

Using a tactic never costs sanity and never needs it.

### 4.2 How a tactic gives its action

- **Each time its prerequisite is met, its action is given at once,** as an extra action is today (the pending list):
  you take it, or decline it (Z). There is no state to track and nothing to switch on: a tactic is a card with a
  prerequisite.
- **No limit a turn.** Every time the prerequisite is met, the tactic gives again, as relics have since 9 Dec 2026.
- **A tactic's own action never sets it off again.** The piece that takes the 3-tactic's maneuver doesn't fire the
  3-tactic, even if it is a 3. Another tactic's action can (that is today's rule for the combo relics,
  `grantBlocked`).
- **A prerequisite met on the horrors' turn** pays its action first thing on yours, as the Fencing Master's Glove and
  the Widow's Pocket Pistol do today (`cb_<id>_due`, docs/COMBOS.md section 3). If there's nothing left to do it with,
  it lapses.
- **Copies** each give their own action.
- When a tactic fires, its icon in the row flashes and its name rises over the piece, as a relic's does today
  (Significance).

### 4.3 Combos

Tactics combo when one tactic's action meets another's prerequisite. Relics combo with them by changing a
prerequisite or an action (section 9.4).

**Combos may run without end.** If the 3-tactic's maneuver moves a 4 that sets off a tactic whose action moves a 3,
the turn can go on for as long as the board allows. That is a broken build, and it is allowed (the owner, 1 Dec 2026:
"If players want to break the game, they should be allowed"). Every action changes the board, so the loop guard
(docs/ACTION_ECONOMY.md 15.3), which refuses a grant from a board its source already granted from this turn, stops
only a true loop where nothing has happened. The simulations keep `Engine.SIM_GUARD` (40 moves a turn) so a bot's
turn ends; a browser has none.

### 4.4 What a tactic asks of you

Tactics are plentiful, so each has to be worth planning for. Every tactic follows four rules:

1. **One action.** A maneuver or a tactical action. Go again only behind a gamble (destroying a hidden horror) or once
   a fight.
2. **A prerequisite that asks for set-up:** a rank, a position (beside, in a line, behind, within two squares), an
   order ("after an attack of yours this turn"), or an event on the board. A tactic that fires on its own every turn
   is a bad tactic.
3. **An action that can meet another tactic's prerequisite,** through the grammar (section 5). Sequencing the turn is
   the puzzle.
4. **Rarity widens, it doesn't inflate.** Commons are narrow ("your 3"); uncommons name a wider rank or a new
   prerequisite; rares give the stronger action or the looser prerequisite; go again is rare. A rare is not a common
   with bigger numbers.

With the owner's three tactics in your kit:

1. Your 3 takes the turn's maneuver (**link 1**). Its tactic fires: your 6 gets a maneuver and steps beside a revealed
   4 (**link 2**).
2. The turn's tactical action: the 6 attacks the 4 and destroys it (**link 3**). Its tactic fires: your 4, a lower
   rank, gets a tactical action and attacks a hidden horror (**link 4**).
3. That was your 4 taking a tactical action, so its tactic fires: your 2 gets a tactical action and runs to scout the
   far flank (**link 5**).

Attack with the 6 first and it has no 4 within reach; move the 3 last and its maneuver comes too late to help. The
same three cards give a chain of 5 or a chain of 2 depending on the order you play them.

### 4.5 Tactics for every build

The chain is one way to play, not the only one, and nothing rewards it. Tactics serve every style a player may build,
and the catalogue gives each a fair share.

| Build | What it wants from tactics | Drafts |
| --- | --- | --- |
| **The engine:** many pieces, many tactics, long turns | actions for **another** piece, tactics that set each other off | the owner's three; *Pincer:* when a piece of yours takes a maneuver to a square beside a hidden horror another of yours already stands beside, it gets a tactical action |
| **The champion:** one big 7 (or 6), grown with relics, abilities and mutations | actions for **it**: the same piece acting again after a kill | *Rampage:* when your 7 destroys a horror by attacking, it gets a tactical action. *Stand Fast:* when a horror attacks your highest rank and falls, it gets a tactical action. |
| **The swarm:** a crowd of 1s and 2s | maneuvers that spread across small ranks, and strength in numbers | *Skirmish Line:* when your 2 takes a maneuver, another 2 gets a maneuver. *Mob:* when three of your pieces stand beside one horror, one of them gets a tactical action. |
| **The fortress:** traps and a line that holds | prerequisites met on the horrors' turn, paid on yours | Sound the Alarm (section 11). *Riposte:* when a horror's attack on your 4 or 5 loses, a piece beside that horror gets a tactical action. |
| **The assassin:** striking 1s and upsets | a way out after the strike | *Cut and Run:* when your striking 1 destroys a horror, it gets a maneuver. |
| **The occultist:** mutated pieces and rites (section 10) | actions passed between mutated pieces | *Kindred Flesh:* when a piece of yours with a mutation destroys a horror, another with a mutation gets a maneuver. |

**Built (phase 4, 10 Dec 2026; `js/combos.js`, `test/build-tactics.test.js`).** Five new tactics, each a combo flag:

- **Hem In** (engine, uncommon; the draft's Pincer, renamed beside the Netmender's Pincers): when a piece of yours takes
  a maneuver to a square beside a hidden horror that another of yours stands beside, it gets a tactical action.
- **Rampage** (champion, rare): when your highest rank destroys a horror by attacking, it gets a tactical action, and
  goes on while it wins. The highest rank rather than the 7, so a champion 6 or 5 is one too; owner-only.
- **Stand Fast** (champion, common): when a horror attacks your highest rank and falls, it gets a tactical action first
  thing next turn.
- **Cut and Run** (assassin, uncommon): when your 1 attacks, if it wins it gets a maneuver; either way another piece
  gets a tactical action. The draft's trigger (the 1's win) never fired in 18 bot fights, so it reads any attack by a
  1: the 1 learns what it hit, and another piece acts on it.
- **Kindred Flesh** (occultist, uncommon, for an army with a mutation): when a piece of yours with a mutation destroys a
  horror by attacking, another with a mutation gets a tactical action (the draft's maneuver, made stronger).

Measured in bot fights (the basic bot, Floors I to III, 18 fights each, 10 Dec 2026): Rampage fired 0.44 times a fight,
Stand Fast 0.22, Hem In 0.17 (the bots never plan a flank), Kindred Flesh 1.06 (with four pieces mutated) and Cut and
Run 0.78 (as first drafted, on a 1's win, it never fired). The owner is asked about Hem In and Stand Fast in the Relic Lab (`Lab.ASKED`).

Mob is the Beaters' Rattle (section 9.6); Skirmish Line, Sound the Alarm and Riposte were tactics already. With the
converted relics, the 54 tactics serve every build: the engine 13, the champion 13, the swarm 10, the fortress 10, the
assassin 6 and the occultist 2 (the occult keeps its own actions, section 10).

### 4.6 What the horrors see

The horrors never hold tactics. A prerequisite that names a rank is yours alone (`seen: 'owner'`, as the combo relics
are today), so a hidden 3 that sets off a tactic does not tell the horrors it is a 3. The action itself is a move or
an attack like any other, and they see that.

### 4.7 Built (phase 2, 10 Dec 2026)

- **The cards.** `C.TACTICS` (`js/content.js`): name, icon, rarity (`C.TACTIC_RARITIES`: common, uncommon, rare; no
  legendary yet), text in the grammar ("When ...: ..."), lore, tags, `build` (section 4.5), `stack` and `mods`. A
  tactic's rule is a flag of the group `combo` (`Engine.COMBO_TACTICS`, its grant's `origin: 'tactic'`), so a tactic is
  a side mod as a relic is: `Run.effects` adds `run.tactics`, a copy each, and no doubler doubles one.
- **The sixteen.** The combo relics but the Parade Mace and the Butcher's Bill became tactics, their rules unchanged:
  Relay, Skirmish Line, Second Blade, Reveille, Fall In, Sound the Alarm, Follow Me In, Riposte, Avenge, Press the
  Attack, Giant-Killer, Rearguard, Cadence, Rally to the Colours, Dominoes, Follow Through (docs/COMBOS.md names each
  one's relic). A save that held one holds the tactic, a copy each, and a card that offered it offers the tactic
  (`Run.sanitize`).
- **Where they come from.** `Run.tacticDraw` deals on dice of its own (a hash of the seed, the room and a count), so a
  descent's other draws are the same whichever tactics come: by the floor's odds (`C.TACTIC_ODDS`), with affinity, a
  copy held fading it, and an elite's draw a row down and a master's two (a rarity up). Until phase 3 one tactic card
  came beside a relic win's relics and an elite's and a master's; phase 3's screens are in section 7.2.
- **Their own look** (the owner, 10 Dec 2026: "We need to ensure tactics and relics are visually distinct from one
  another"; docs/ART_DIRECTION.md, Order card): a relic is a dark enamel plate in a square niche; a tactic is a cream
  order card printed in black ink, its top right corner clipped, on the offer screens, the Army tab and a tip's tile,
  and in the HUD's row it stands after a cream rule on a cream socket. Its kind word is "Tactic".
- **Read everywhere a relic is:** the tip and the inspector (copies and the stack line), Rules in force, a rule's icon
  and its name over the piece, the row's glint when it acts, How to play (Your army, Tactics) and the Glossary.
- **The bots** value a tactic card by its tags, rarity and the ranks its prerequisite reads (`tacticWorth`); the
  Battle Laboratory's combo builds hold their tactics (`tactics:` in `lab.js`).
- **The starting tactics** (section 11): each expedition sets out with its own (`C.STARTS[id].tactics`, in
  `run.tactics` from `Run.newRun`; a save made before them is given it once, `run.startKit`), and only it is dealt more
  copies (`C.TACTICS[id].party`). The expedition's details on the wheel name it. Close Order, Into the Gallery, Slip
  Away, The Tide Returns, Run Them Down, Orderlies and Open the Throttle are new rules in `js/combos.js`; the Watch's is
  Sound the Alarm. Measured in bot fights (the basic bot, Floors I to III, 18 fights an expedition, 10 Dec 2026): Close
  Order fired 13.8 times a fight, Run Them Down 8.6, Into the Gallery 1.6, Slip Away, Orderlies, Open the Throttle and
  Sound the Alarm 0.2 to 0.3, and The Tide Returns never (the bots never raise the fallen). So Slip Away and The Tide
  Returns give a tactical action rather than the drafts' maneuver, and the owner is asked about Orderlies, Open the
  Throttle and Slip Away in the Relic Lab (`tools/relic-lab/rounds.js`, `Lab.ASKED`).
- Tested in `test/tactics.test.js` (the records, effects, the save, the draw, the screens, a fight, and the look in the
  browser) and `test/starting-tactics.test.js` (each expedition's kit, and each new rule on a built board).

## 5. The grammar

Every tactic's prerequisite comes from this list, and its action is one of three. New tactics use these words and no
others; a relic that changes a tactic names a prerequisite or an action from here.

| Prerequisites ("When ...") | Glossary words |
| --- | --- |
| a piece of yours **takes a maneuver** (a rank or a square may be named) | maneuver |
| a piece of yours **takes a tactical action**; **attacks** | tactical action, attack |
| a piece of yours **destroys a horror** by attacking; a **hidden** one; a **higher rank** (a striking 1 counts) | destroy, hidden, rank |
| an attack of yours **loses or draws back**; a piece of yours **falls** | fall, draw back |
| a horror **attacks** a piece of yours and **falls** | attack, fall |
| you **learn** a hidden horror | learn |
| a piece of yours **stands** somewhere (beside, behind, in a line) | beside |
| a trap of yours **destroys** a horror | trap |
| a piece of yours **with a mutation**, in place of a rank, in any prerequisite above (section 10.3) | mutation |

| Actions | |
| --- | --- |
| **a maneuver** | a move that does not attack |
| **a tactical action** | a move, an attack, or an action |
| **go again** | another turn's two actions, same turn (rules 1 and 2 above) |

No prerequisite reads the chain. The 18 combo relics already fit this shape almost exactly: each is a prerequisite and
an action.

## 6. The chain

- **A link** is every maneuver and tactical action you take, from your turn's first. A plain turn is a chain of 2.
  Your signature (G), a tactic's action and an occult action are links too.
- **One action that moves many pieces is one link** (the Whistle, the Works' train, a rite that moves several). A
  march, where each piece steps in turn by your choice, counts each step.
- **It is for show.** The plaque appears at 3, steps up, turns amber at 4 and violet at 5 and more, and its bell
  climbs. The end card keeps the fight's longest chain. Nothing in the rules reads it: no reward, no tactic, no relic.
- **It counts actions, not rules.** The plaque used to count rules that fired (a Supported attack +1 was a link). It
  counts the actions you take, from the fight's events (built in phase 1).

### 6.1 Built (phase 1)

**Go again** (`js/combat.js`, `Engine.goAgain`, `test/go-again.test.js`). Your turn's allowance of actions is its pair
(a maneuver and a tactical action, by two pieces) and one more pair for each go again (`memo.again`, public). Each pair
is a turn of its own for who may act (any piece, those of the pair before included) and for which half is still to
take; the limits of the turn (once a turn, a piece that "has not moved this turn") read the whole turn. Go again comes
the moment it is given, while the pair before is still open: the pair is finished first. **A pair that cannot be
finished** (no other piece can move) skips its other half, and the go again still comes. The event that begins a go
again's pair names it (`ev.againTaken`), so a price is paid when it is used, never when it is given. Under the classic
rules, with no pairs, go again is one tactical action. The horrors never go again (`Engine.uncapped`). The turn plate
shows it as a slot of its own (the double chevron, "Go again", "x2" for two), and its plate when it is given.

**The chain** (`Engine.chainNow`, `Engine.chainBest`, `ev.chain`; `memo.links`, `memo.chainBest`). A link is every
move of yours, and every action of yours that is the turn's own, a kept action's, a Recon or a trade, or that moves
a piece of yours. Declining, ending the turn and setup never link. The horrors' turns are not counted. The plaque
shows from 3 on the event that makes it 3, and the end card's "Longest chain" from 3.

**The two conversions, brought forward from phase 6:** the Hour Without End is "Go again." and the Second Arm "Once
a fight, after it wins an attack, go again, for 2 sanity." Both were go again in all but name; they test the rule.

**The baseline** (the playbot: `tools/playbot/sim.js` records each of your turns' chain and the fight's longest,
`analyze.js` prints them by floor, kind of fight, expedition and build). It is below, in section 6.2.

### 6.2 The baseline (9 Dec 2026)

The tables are in `docs/combat-results/CHAINS.md` (`node tools/playbot/chains.js`): every expedition bare, the Battle
Laboratory's 19 builds and its 16 occult builds, 6 fights each on Floors I, III and V, and 63 descents. The bot
takes every extra action the moment it is open, so it chains as long as a build lets it.

- **A turn is 2, nearly always.** The bare expeditions average 1.9 to 2.0 actions a turn, 0 to 5% of their turns reach
  3, and none goes past 3. The floors barely move it: 2.2, 2.2 and 2.3 on Floors I, III and V over every build.
- **Most builds stay there.** Relic, ability and occult builds alike average 1.9 to 2.2, with 0 to 14% of turns at 3
  or more and a longest of 3 to 5 (the most: the Procession 14%, the newer abilities 13%, sacrifice 12%, the swarm 11%).
- **The combo relics are where chains live.** *combos* (the Grand Army with the Relay Baton, the Skirmish Drum, the
  Sabre Knot, the Domino Box and the Butcher's Bill) averages 4.8 a turn, 73% of turns at 3 or more, 38% at 5 or more,
  a fight's longest 12.6, up to 33. *comboMarch* (the Kennel with the Reveille Bugle, the Regimental Fife, the Giant's
  Tooth and the Parade Mace) runs to the simulations' guard (40 moves, `Engine.SIM_GUARD`) on its first turn in every
  fight, the Bugle's march setting the Fife off down a swarm of 20, and wins most fights in 2 to 6 turns.
- **In a descent, chains grow as the relics gather.** Over 63 descents, 8 of each expedition but 7 of the Kennel's (its
  seed 104 was left out: a deep run, its swarm of 20 searched at about a second a decision, past an hour on the old
  rules and the new): 2.0 a turn on Floor I (7% of turns at 3 or more), 2.4 on Floor II (30%), 3.4 on Floor III (66%),
  and 2.8 to 5.0 below it, a fight's longest 6 to 8 on average and up to 22 (few fights reach that deep: the bot rarely
  leaves Floor I). The Dig chains longest (2.9 a turn, 41% at 3 or more, up to 15) and the Asylum next (2.5, 28%, up
  to 14); the Grand Army, the Kennel, the Works and the Watch least (2.0, 5 to 9%).

What it means for phase 2: today a turn is 2 unless the build holds the combo relics, and then it is 5 to 40. Tactics
are meant to fill that gap for every build; phase 2 is measured by each build's share of turns at 3 or more against
this table. comboMarch is the case to watch: in the browser there is no guard, and a turn of 40 is 40 clicks.

## 7. Rewards

### 7.1 The set-out choice

As a descent begins, before the first room of Floor I, the player takes **one** of three cards:

- **a rare piece:** a recruit of the expedition's at the recruit draw's rare grade, a piece carrying a rare ability
  (`recruitDraft` already grades recruits common, uncommon, rare and legendary by their abilities);
- **a rare tactic;**
- **a rare relic.**

**Never a legendary.** Legendary relics, legendary tactics and the legendary recruits (the named specialists) stay
extra special: they come from masters, legendary pity on Floor III and the rarest events, never from the start.

- All three are drawn with the expedition's affinity, and only from cards the Register has opened
  (`ALL_ACCESSIONS_OPEN` deals them all).
- The choice comes on top of the expedition's starting army, its own relic and its starting tactic. It is the first
  decision of the build.
- Its cards are drawn on a stream of their own (as the Reading Room's are), so the map's and the fights' dice are the
  same whichever card is taken.
- A single fight has no set-out choice; it isn't a descent.

**Built (phase 3, 10 Dec 2026).** `Run.setOut(run)`, called as the game starts a descent (`js/ui.js` startRun) and by the
playbot's descents, deals the screen "Setting out" (`pending.setOut`): a recruit that moves carrying a rare ability
(`rarity: 'rare'`, never a named specialist), a rare tactic (`Run.tacticDraw`) and a rare relic (`Run.relicDraw` with
`rarity: 'rare'`), each with affinity, falling to a lower rarity only where no rare is open. Take one; the screen has no
Pass. Every draw and the taking run on dice of their own (the run's stream is put aside and put back), so the map, the
masters and every later draw are the same whichever card is taken; a descent is dealt it once (`run.setOut`), never
after a fight, a single fight or the classic rules. Tested in `test/set-out.test.js`.

### 7.2 After a fight

| Fight | The screen | You take |
| --- | --- | --- |
| **Ordinary** | a relic, a piece, or two tactics | **one of the three**: the relic, the piece, or both tactics |
| **Elite** | a relic, a piece and two tactics, each a rarity up | **all of it** |
| **Master** | a relic (the master's table, with its evolution card and legendary pity), a piece and two tactics, each a rarity up | **all of it** |

- Tactics are simple, so they come two to a card: the tactic option is worth as much as a relic or a piece.
- Passing an ordinary screen pays half the silver, as today.
- This replaces the ordinary-win alternation of docs/ARMY_PACE.md.

**Built (phase 3, 10 Dec 2026).** An ordinary win's screen is `Run.ordinaryOptions` (`pending.ordinary`): a relic by the
ordinary table with affinity, the piece card (`Run.pieceCard`, section 7.4) and two tactics on one cream card
(`Run.tacticPair`, `kind: 'tactics'`: the first with affinity, the second another), take one or half the silver. An
elite and a master give their two tactics at once, a row up (an elite's one, a master's two), shown under their first
screen as "Yours as well" (`pending.gifted`), then the army's development and the relic choice as before. The
alternation (`Run.relicWin`, `run.stats.ordinaryWins`) is gone. Tested in `test/reward-economy.test.js`.
### 7.3 The numbers

A descent is about 15 fights: six masters, and about nine ordinary fights and elites (docs/ROGUELIKE.md). With about
3 elites:

| | Tactics | Relics | Pieces |
| --- | ---: | ---: | ---: |
| Starting kit | 1 | 1 (the expedition's own) | the expedition's army |
| The set-out choice | 0 or 1 | 0 or 1 | 0 or 1 |
| Ordinary wins (~6), one option each | 0 to 12 | 0 to 6 | 0 to 6 |
| Elites (~3) | 6 | 3 | 3 |
| Masters (6) | 12 | 6 | 6 |
| The shops (section 8) | a few | a few | as today |
| **A descent** | **~19 to 35** | **~10 to 20** | **~9 to 16 added** |

**A point for the owner.** With a relic at every elite and master and one on offer after every fight, a descent can
take more relics than today's most (about 11, docs/REWARD_SIM.md). Relics would be rarer in the catalogue (80 to 100,
no commons, section 9.2) and each a real choice against a piece or two tactics, but not fewer in number. With every
relic pretty powerful (section 9.3), the playbot watches how many a descent actually takes. If they should
also be fewer, the lever is the elite: its relic card could be a second tactic instead.

**Measured (phase 3, 10 Dec 2026; docs/combat-results/PACE.md, `tools/playbot/pace.js`).** Sixteen smart descents,
two for each expedition. The won descents end with 28 to 38 tactics, the top of the range. Relics and pieces are within
it but for two expeditions' themes: the Dig's finds add 9 to 12 relics, and the Kennel's litters grow its roster to 37
to 54. The bot never takes the ordinary screen's relic (it prices a relic and a tactic on one scale, so two tactics
outweigh one), so its relics come from the elites, the masters and the shops; the relic audit (phase 5) makes each
relic worth more than two tactics, and the pace is measured again then.

### 7.4 The piece card

A recruit while your roster is smaller than your field, and **training** (an ability for a piece of yours) once your
roster fills it. Abilities still give extra actions, so training feeds every build, the champion's most of all.

## 8. Where tactics come from

- **The screens** (section 7), with the expedition's affinity as relics have it.
- **A starting tactic** for each expedition (section 11), and the set-out choice.
- **A few in the shops, for either purse:**
  - **the Reading Room** keeps one tactic on its shelf, priced in sanity (first guesses: common 4, uncommon 6, rare 9;
    1 more on Floors IV to VI, as rites and mutations are). It follows the room's rules: a bought card leaves its slot
    empty, Ask for another rerolls it for 2, and Shaken or Broken closes it with the room's other shelves. Rites and
    mutations stay the room's main stock.
  - **the Antiquary** keeps one tactic beside its relics, priced in silver (first guesses: common 35, uncommon 55,
    rare 80). The Burglars' discount applies. Relics and pieces stay its main stock.
- **Built (phase 3, 10 Dec 2026)** at the first guesses (`C.TACTIC_PRICE`): the Antiquary's shelf holds one tactic
  (`pending.tactics`, bought with `Run.buy(run, 'tactic', 0)`, priced by `Run.priceOf`); a steady or Lucid Reading Room
  stocks a tactic shelf after its others (`types` 'tactic', drawn on the room's own dice so a reopened room shows the
  same card; `Run.buyReading`, a voluntary price). Both are cream order cards. Tested in `test/shop-tactics.test.js`.
- **Drill** at rest sites: once a visit, the night stays yours, as the Binding and the Workshop do. Upgrade one
  tactic a step: its maneuver becomes a tactical action, or its prerequisite widens (a 3 becomes a 3 or 4).
  **Built (phase 6a, 10 Dec 2026)** for every expedition, free: **Sharpen** (the tactic's maneuvers are tactical
  actions, as the Field Service Pocket Book makes every tactic's; not where the maneuver is half of a two-part action
  or a trap's step), **Widen** (each rank it names reaches one further each side, a step each visit, as the Brevet
  Ribbon does for every tactic; `C.DRILL_RANKS` lists the thirteen tactics that name ranks, each asking
  `Engine.rankNamed` with its own key), and, for a tactic that can take neither step, **another copy**.
  `C.drillSteps`, `C.drillLine` (the card's note), `Run.drillWhy`, `Run.drill`; `run.drill` keeps the steps and
  `C.relicEffects` lays them on the fight's mods (`mods.drilled`, read by `Engine.drillOf`). The playbot sharpens
  before it widens. Tested in `test/drill.test.js`.
- The Register: tactics are accessions like any card. A few are sealed behind deeds (docs/ACCESSIONS.md section 3);
  `ALL_ACCESSIONS_OPEN` deals them all.

## 9. Relics after the rework

### 9.1 What moves out, and what stays as an exception

Most of the 53 action relics become tactics, rewritten in the grammar: each is already a prerequisite and an action.
Several are the same shape with different ranks (the Relay Baton and the Skirmishers' Side Drum; the Sabre Knot, the
Cutler's Whetstone and the Domino Box), and those merge into one tactic, or into a tactic and its Drill upgrade. A
save that holds one gets the matching tactic (`Run.sanitize`, as the retired relics are paid back).

**A few stay relics, as the exceptions:** the ones that act on every move of the army, too broad to be one tactic. The
Parade Mace (every move, another piece that has not moved may move) and the Butcher's Bill (every horror destroyed, a
piece that has not moved may act) are the models. They are legendary, and there are only a handful.

Information stays with relics. A Recon or a reveal is something you learn, not a move. The Spirit Trumpet stays a
relic.

Built in phase 4 (section 9.6): twenty-six became tactics, four merged into them, and seven stay relics.

### 9.2 The audit

Every remaining relic gets one of four verdicts in the Relic Lab (tools/relic-lab, docs/RELIC_LAB.md): **keep**,
**rework**, **merge**, **retire**. Its tests:

1. **Is it worth more than a piece or two tactics?** That is its price on every ordinary screen (section 9.3). A
   relic you'd forget you hold fails.
2. Does it change how you play a fight or build your army? A flat payment does not.
3. Does it connect to something: a rank, a build, a theme, a tactic?
4. Can it be said in one line of about 20 words?

A relic that fails test 1 has three ways out: it becomes a tactic (if it was a small conditional action), it merges
with others of its kind into one relic that clears the bar, or it retires. **Relics have no commons.** The remaining relics are
uncommon, rare and legendary, about 80 to 100 of them (today 332). The catalogue serves every build in fair shares.

**Claude decides each verdict and sends the owner only the relics and tactics whose power it is unsure of** (section
9.3, "Calibrated stronger"). The owner can still overrule any card. The six silver and sanity relics kept
for the Burglars' and the Order's builds (docs/COMBOS.md section 5) are tested like the rest: each either grows into a
relic a Burglar or Order descent is built around, or merges. Retired relics are paid back on load, as
`C.RETIRED_RELICS` already does.

### 9.3 How powerful a relic must be

On every ordinary screen a relic is taken instead of a piece or two tactics. That is its price, and every relic must
beat it. Consolidating the catalogue means fewer relics, and **each one pretty powerful**: a rule you build a descent
around, not a bonus you notice now and then.

- **The bar: worth more than a piece or two tactics,** on the floors it can be offered on. A relic that loses that
  comparison is too weak, whatever its rarity.
- **The ladder of rarity:**
  - *Uncommon:* changes a rule for one rank, one kind of piece or one kind of action, for the whole descent. "Your 1s
    and 2s move as runners do." "A horror with two of your pieces beside it fights two ranks lower."
  - *Rare:* changes a rule for the whole army or the whole kit. "Your tactics that give a maneuver give a tactical
    action instead." "Every horror that attacks a piece of yours is revealed before the clash." "Your highest rank may
    take both of your turn's actions."
  - *Legendary:* breaks a basic rule of Stratego or of the turn, and may break the game. "A tactic's own action may set
    it off again." "Go again gives three actions." The Parade Mace. The Twin Glass.
- **What fails,** with today's relics as examples: a small flat payment (the Library's Quarterly Draft: +12 silver
  after every fight you win, under half the measure below); a payment behind a narrow condition (the Unmarked Casualty Return: 12 more silver for a win with none
  of yours fallen); a count too rare to plan around (the Key to Tallow Court: every third relic fenced earns a rare
  relic draft); a small number on one kind of clash.
- **Flat numbers are strong** (owner, 9 Dec 2026: "If we do relics with flat numbers it should be strong: like +5
  silver for every horror you destroy."). That is the measure. A descent destroys about 5 or 6 horrors a fight (the
  Battle Laboratory), so +5 silver a horror pays 25 to 30 silver a fight, more than a won fight's own 14 to 22, and
  about 400 over a descent. A flat number on a broad trigger (every horror, every attack you win) pays at least that
  much a fight; on a narrower trigger it pays more each time (an upset: about 15 silver); and none has a cap a fight
  (the no-caps rule). Sanity at the same weight, a first guess: about 1 sanity for every horror you destroy (a
  mutation costs 10 to 12 sanity, a relic about 85 silver). Today's that fall short and grow or merge in the audit:
  the Burial Club Card (4 silver a fall), the Duelist's Purse (4 an upset), the Sealed Muster Roll (3 a piece never
  seen), the All-Seeing Coin (6 every third horror learned, at most 18 a fight), the Quarterly Draft.
- **A merge is a sum, not an average.** When several weak relics merge, the new relic is stronger than all of them
  together. The twenty-odd relics that pay silver become one or two that a Burglar descent is built around; the fifteen
  trap relics become three or four that each make a fortress. The Relic Lab shows each new relic beside the ones it
  replaced.
- **Measured.** The playbot records every ordinary screen and which option was taken. A relic taken less often than
  the two tactics beside it is reworked or merged. The power audit (`tools/power-audit.js`) measures each relic's lift;
  none sits below the lift of two tactics on its floor.
- **Calibrated stronger.** The owner finds Claude's cards tend to come out too weak. So when Claude is unsure between
  two strengths, it picks the stronger, and when it is unsure a card clears the bar at all, it sends the card to the
  owner instead of deciding. That goes for tactics as much as relics. The unsure cards go to the owner as a short list
  (and as a round in the Relic Lab, `tools/relic-lab/rounds.js`) at the end of each phase that makes cards; the rest
  are decided and built.
- **Strong is allowed.** Relic and tactic combos may break the game (the owner's word). A relic is too strong only when
  it wins Floors I and II on its own (section 16), not when a built descent breaks a fight with it.

### 9.4 Relics worth building around

Each should be strong enough that taking one changes your next ten picks, and the best of them make the combos that
break a fight. Drafts, by build:

- **Tactics:** *Your tactics that give a maneuver give a tactical action instead.* *Go again gives three actions, not
  two.* *A tactic's prerequisite that names a rank also accepts the ranks either side of it (a 3 for a 2, 3 or 4).*
  *A tactic's own action may set it off again.*
- **The champion:** *Your highest rank may take both of your turn's actions.* *Your 7 cannot be destroyed by a 1
  striking first.*
- **The swarm:** *A horror with two of your pieces beside it fights two ranks lower.* *Your 1s and 2s move as runners
  do.*
- **The fortress:** *Every horror that attacks a piece of yours is revealed before the clash.* *Your traps step one
  square each turn.*
- **The assassin:** *Your striking 1 strikes first against a 6 as well as the 7.*
- **Silver and sanity** (the Burglars', the Order's): *Each horror you destroy pays 5 silver.* (The owner's own
  measure, section 9.3.)
- **The exceptions,** which give actions themselves: the Parade Mace, the Butcher's Bill.
- **Any build:** the Spirit Trumpet, the Twin Glass, the Witch Bottle.

"A tactic's own action may set it off again" is a relic that breaks the game on purpose: with the 3-tactic and two 3s,
every maneuver of a 3 moves another. That is allowed.

### 9.5 Where relics come from

- **The screens:** offered after every fight, given at every elite and master (section 7.2), and in the set-out choice.
- **The Antiquary, for silver,** at the price of each rarity (uncommon about 85, rare 120, legendary 190 today); with
  no commons, every relic there is a real purchase. The Burglars' discount applies.
- **Events, the curio, the Dig's finds** (with relics stronger, the expedition that digs them up means more), and the
  **Burglars' fence**, as today.

### 9.6 Built (phase 4, 10 Dec 2026)

**Twenty-six action relics became tactics** (`C.TACTICS`, `js/content.js`), each rewritten in the grammar ("When ...:
..."), with its rule, its icon, its lore, its tags and its rarity as before (the Perfect Specimen still waits for Floor
III, `floorMin`, and asks for mutations). Its rule is unchanged: a side mod, a base rule or a flag of the revised
catalog, so a tactic held is that mod, a copy each, as a relic's was; every action it grants comes from a tactic
(`origin: 'tactic'` in the grant registry). An expedition's own relic stays its own (`party`).

| Relic | Tactic | Rarity | Build (section 4.5) |
| --- | --- | --- | --- |
| The Sergeant's Roll-Call Board (`second_muster`) | Second Muster | uncommon | swarm |
| The Watchman's Chalk (`watchmans_chalk`) | Chalk Mark | common | fortress |
| The Column Drill-Book (`spearhead`) | Column | uncommon | engine |
| The Beaters' Rattle (`killing_field`) | Mob | uncommon | swarm |
| The Orderly's Armband (`officers_guard`) | Bodyguard | common | champion |
| The Curator's Red Catalogue (`red_catalogue`) | Cross-Reference | uncommon | engine |
| The Half-Signed Will (`last_will`) | Close the Ranks | uncommon | swarm |
| A Leaf of Obadiah's Grammar (`perfect_reading`) | Read Them All | rare | engine |
| The Uncleaned Bayonet (`blood_on_bayonet`) | Blood Up | uncommon | champion |
| General Ashby's Whistle (`generals_whistle`) | Whistle Up | uncommon | engine |
| The Pathfinder's Tape (`the_opening`) | Through the Breach | common | assassin |
| The Ropewalk Petition (`peoples_army`) | The People's Army | uncommon | swarm |
| Colonel Whitlock's Commission (`officers_commission`) | Officers' Call | uncommon | champion, The Grand Army Post only |
| The Fourth's Tankards (`fourth_regiment`) | Shoulder to Shoulder | uncommon | engine |
| The Fallen Officer's Sword (`vengeance`) | Take Up the Sword | uncommon | champion |
| The Storming Ladder (`breakthrough`) | Breakthrough | uncommon | champion |
| The Signaller's Flags (`chain_of_command`) | Chain of Command | uncommon | engine |
| The Travelling Snare (`travelling_snare`) | Travelling Snare | uncommon | fortress |
| The Drill Sergeant's Pace Stick (`unbroken_line`) | Unbroken Line | common | fortress, The Grand Army Post only |
| The Locksmith's Hand (`locksmiths_hand`) | Clockwork | uncommon | fortress |
| The Unranked Ration Card (`common_man`) | The Common Man | uncommon | swarm |
| The General's Sealed Envelope (`generals_last_order`) | Last Order | uncommon | champion, The Grand Army Post only |
| The Watch's Pole Lantern (`living_perimeter`) | Live Wire | uncommon | fortress, The Wrenhaven Watch only |
| The Siege Wheel (`moving_fortress`) | Moving Fortress | uncommon | fortress, The Wrenhaven Watch only |
| The Perfect Specimen (`perfect_specimen`) | Perfect Specimen | rare | occultist, from Floor III |
| The Reaper's Ledger (`reapers_ledger`) | Two at a Stroke | rare | assassin |

**Four merged** into the tactic of the same shape (`C.MERGED_RELICS`): the Empty Cartridge Box and the Mourning Band
into Close the Ranks (a piece falls: the nearest keeps a tactical action), the Hue-and-Cry Rattle into Second Blade,
the Surveyor's Compass into Into the Gallery. A save that held one holds the tactic, and an event or a card that named
it gives the tactic (`Run.giveRelic`, `Run.sanitize`).

**Seven stay relics, the exceptions** (`action: true`): the Parade Mace and the Butcher's Bill (the legendary models,
section 9.1), the Hobnailed Boots (a march called by its button, the Grand Army's), the Black Powder (an evolution of
the Silver Dagger), the Funeral Bell (the stem of an evolution), the Night-Ward Speaking Tube (a sanity price, so the
occult's, section 10) and the Medal for Gallantry (it restores sanity).

**`C.ACTION_WEIGHT` is retired** (and the flag `actionDraw` with it): with the action relics tactics, the relic draw
weighs every relic of a rarity alike, and actions come from the tactic draw and the screens of section 7.

Elsewhere: Officers' Call now names its Forward! a tactical action; Cross-Reference's spent entry is the action
"Cross-Reference"; the Unclaimed Dispatch (a rare event) gives Cross-Reference as a tactic; the bots count a tactic's
tags beside a relic's (`relicWorth`, `styleOf`) and a tactic's minimum ranks (`RELIC_MIN`); the Battle Laboratory's
builds hold these as `tactics:`; the README counts 286 relics and (with section 4.5's five) 54 tactics. Tested in `test/combos.test.js` ("the
action relics are tactics now") and `test/tactics.test.js` (each converted card in the grammar, its grants from a
tactic).

### 9.7 The audit (phase 5a, 10 Dec 2026)

Every relic has its verdict in **docs/RELIC_AUDIT.md**, written by `node tools/relic-audit.js` from
`tools/relic-lab/audit.js`, which the Relic Lab also reads (each card shows "Audit: ...", and the Review filter lists
the relics by verdict). Of 286: 91 kept, 41 reworked, 61 merged into another, 84 retired, and 9 that are never on the
screens (the provisions, the Dig's artefacts, the start relic); and the seven new relics of section 9.4. That leaves 139
on the screens: 97 any expedition may draw, 35 the expeditions' own (three to eight each), 9 evolutions (the Book of
Cowards is no longer one: its base merged into it). A descent's draw holds about 100, the 80 to 100 of decision 5 counted from the player's side. None is common: 35 uncommon, 69 rare, 35
legendary.

What goes: the flat trickles of silver and sanity (they merge into Inspector Hale's Reward, at the owner's +5 a horror,
and the Dissection Notebook, at a sanity a horror); the lessons behind a narrow win (into the Oilcloth Will, a lesson for
every fall); the once-a-fight versions of a rule another relic has whole (the Foolscap Pact under the Cannon-Bronze
Star, four reserve relics into the Post's Reserve Roll with no limit a fight); counts too rare to plan around; and the
commons, each made an uncommon or merged. Every expedition keeps three to eight of its own. Two cards go to the owner
(section "Asked" of that page): the Dissection Notebook and the Steel Gorget.

Built in two parts: **5b** retires and merges (no new rule: a merge either sums the merged relics' rules, or gives the
holder the relic it went into) and changes the numbers and rarities; **5c** builds the new rules and the new relics.

**5b, built 10 Dec 2026.** The 145 relics retired or merged left `C.RELICS`: a retired one is in `C.RETIRED_RELICS`
(a save that held it is paid its price in silver, as before), a merged one in `C.RELIC_MERGES` (a save that held it,
an offer that named it, an event that gave it, all give the relic it went into: `Run.sanitize`, `giveRelic`). The 31
sums took the merged relics' rules as they were, the numbers changed (the Lantern's three free draw-backs, the Draft
Wheel every second fall, the Informer's Letters twice a fight, the Casting Die one forward trap for every two, no cap on
the Buried Hoard and the Black Estuary), and the rarities moved. The nineteen relic accessions among them left the
Register with them (docs/ACCESSIONS.md). Each card reads as the audit page prints it (`tools/relic-lab/before.js` keeps
the relics as the audit found them, so the page stays as decided). The retired rules are still in the engine, held by
nothing; the ten rules the audit rewrites (the Reward, the Notebook, the Pincers, the Soft Shoes, the Empty Uniform, the
Reserve Roll, the Oilcloth Will, Captured Orders, the Ordered Mind, the Crooked Purse) keep their old rule until 5c.

**5c, built 10 Dec 2026.** The rules the audit rewrote: Inspector Hale's Reward pays 5 silver for every horror you
destroy, however it falls, 10 for one revealed before it fell, and nothing a fight caps (it fires once a piece:
`each: 'piece'`, and every fall carries `wasRevealed`); the Dissection Notebook restores a sanity a horror destroyed and
one a horror identified; the Netmender's Pincers make a horror with two or more of your pieces beside it fight two
ranks lower (a rank rule in `growth`, the AI and the odds reading it alike; `Engine.pinnedBy`); Soft Shoes make your 1s
runners; the Empty Uniform brings back the first fallen soldiers by any cause; the Post's Reserve Roll sends a reserve
for every fall, no limit a fight; the Oilcloth Will gives every fall of a won fight's lessons to a standing heir;
Captured Orders compares the horrors near every mover that falls in an attack, yours as well as theirs; the Ordered Mind
is a rank (your 4s and up fight one higher while Lucid). The owner's rule of no caps lifted three counts: the Crooked
Purse pays on every bribe, the Navvy's Pick counts every dig, the Drowned Rosary gives a use back every second rising.

The seven new relics of section 9.4 are each read where they act (a comment above `ironShutters` in js/rules.js names
the places; `test/new-relics.test.js`): **the Field Service Pocket Book** turns a tactic's maneuver into a tactical
action, the kept ones too (js/grants.js `asTwo`, `Engine.bookTurns`; js/revisions.js `bankOf` reads a kept maneuver of
a tactic's as a kept tactical action); **the Third Bell** adds a pair to every go again a copy, its own source so no
price is paid twice (js/combat.js `goAgain`); **the Brevet Ribbon** widens every tactic that names a rank by a rank
each side a copy, through `Engine.rankNamed` (fourteen tactics ask it); **the Echoing Order-Book** lets a tactic's own
action set it off again (js/grants.js `grantBlocked`; the loop breaker still holds); **the Champion's Spurs** let the
pieces of your highest rank take both actions of a pair, a rank more a copy (js/combat.js `coordLimit`); **the Steel
Gorget** stops a 1's strike on your 7, a rank lower a copy (js/engine.js `decide`, beside the Circle of Ash); **the
Iron Shutters** reveal an attacking horror before the clash and make it fight a rank lower, a rank more a copy. None
gives an action of its own. The playbot reads the new Pincers (`tools/playbot/players.js`).

## 10. The occult: the world of exceptions

### 10.1 Three verbs

Each layer has its own verb, and that is how the occult stays apart from tactics:

| Layer | Its verb | Its price |
| --- | --- | --- |
| **Tactics** | **when** this happens, an action | none: free, as often as the prerequisite is met |
| **Relics** | **always**: a rule changed for the whole descent | its place on a reward screen, or silver |
| **The occult** | **now**, when you choose (a rite), or **on this piece** for good (a mutation, an ability) | sanity, and its own limits (once a fight, once a turn) |

A tactic waits for the board to line up. The occult does not wait: it is how a build acts when the board will not
line up, and how one piece is made to break a rule. Abilities, mutations, action rites and pacts keep giving extra
actions by their own printed limits and prices, as built.

### 10.2 Rites: the chosen moment

- **A rite is read when you decide,** free of the turn, for sanity, as one of the fight's readings (as built). Nothing
  sets it off; that is its worth beside a tactic.
- **A rite can keep an action; a tactic cannot.** A tactic's action is taken at once or declined (section 4.2). A
  rite's kept action waits on J for the moment you choose. That makes the kept-action rites a combo's glue: keep a
  maneuver, then spend it on a 3 when your 3's tactic is waiting to be met.
- **Any action meets a tactic's prerequisite,** whatever gave it: a rite's, a mutation's, an ability's. Only a tactic's
  own action never sets that tactic off again (rule 3 of section 4.4).
- **Some rites are a tactic for a turn.** The Procession and the Unfinished Gesture already are. New rites change your
  tactics for a turn, as a relic changes them for good. First draft, *The Echoed Order* (developed): "Name a tactic:
  for the rest of this turn, each action it gives is given twice."
- **The Hour Without End** is "Go again." (built in phase 1; it kept a maneuver and a tactical action for any pieces:
  go again in all but name).
- **The duplicate rites** become two different rites. The Hastened Step and the Borrowed Step print the same rule, and
  so do the Drawn Blade and the Stolen Second. The Hastened Step and the Drawn Blade keep that rule; the others grow:
  - *The Borrowed Step:* "Name a rank: each piece of that rank on the board keeps a maneuver for later in the fight."
    (A swarm's rite: ten 2s, ten maneuvers, each one able to set off a 2's tactic.)
  - *The Stolen Second* (developed): "Name a piece on the board: it keeps two tactical actions for later in the fight."

### 10.3 Mutations: one piece made an exception

- **A mutation breaks a basic rule for one piece,** for good: it swims (Gills), moves on the diagonal (Many-jointed),
  attacks from two squares away (the Long Arm), passes through a friend (Phase Flesh). A piece may hold any number of
  different mutations, each once (as built).
- **That opens new ways to meet a tactic.** A Long Arm 6 destroys a horror from two squares away and sets off "when
  your 6 destroys a horror" without standing in reach; a Many-jointed 3 takes a maneuver where no 3 could. Tactics
  give the actions; mutations give the angles.
- **The action mutations keep their actions and limits:** Predatory Limbs, Borrowed Limbs, Empty Flesh, the Deathless,
  the Unblinking. The Second Arm is "Once a fight, after it wins an attack, go again, for 2 sanity." (built in phase 1)
- **The champion is grown here.** Tactics that read a rank, plus mutations on the piece of that rank: the champion
  build is tactics and the occult together, and neither needs the chain.
- **A new prerequisite: a piece of yours with a mutation,** in place of a rank (section 5). It reads the board, never
  sanity. It makes a sixth build, **the occultist** (several mutated pieces, rites read each fight), with tactics of
  its own (section 4.5). The Joined Flesh already reads it.
- **One mutation bridges to tactics.** First draft, *The Many Names:* "For your tactics, it is every rank." (One piece
  sets off every rank's tactic.)

### 10.4 What the occult never does to tactics

- **No tactic reads sanity, a state of mind, or the reading of a rite.** The owner: sanity is no prerequisite for
  tactics. "When you read a rite" was weighed and left out: it would make sanity a tactic's price in all but name.
  Relics may still read a state of mind, as the Lucid and Shaken relics do.
- **Using a tactic never costs sanity.** Buying one at the Reading Room does (section 8).
- **Every go again from the occult spends something finite** (rule 3): once a fight, or a sanity price.

### 10.5 The occult's power bar

Tactics are free and plentiful, so a rite or a mutation must be worth its sanity beside them. A rite's action is worth
more than a tactic's because it is chosen, can be kept, and goes to any piece; a mutation must change what its piece
can do, not add a little. Phase 6 audits rites and mutations by one test, as phase 5 audits relics: **is it worth its
sanity beside a free tactic?** Those that fail grow stronger (leaning stronger, as with relics) or merge. Pacts are
unchanged; a pact's payout may also be a tactic, among the gifts that wait on the map (`run.boons`).

The occult overhaul's milestones stand as built.

### 10.6 Built (phase 6b, 10 Dec 2026)

- **The duplicate rites grown.** *The Borrowed Step* (ordinary, 3 to buy, 4 to read): "Name a piece on the board: it
  and each other piece of yours of its rank on the board keep a maneuver for later in the fight." (Named by a piece,
  as every rite target is; the rank is the piece's.) *The Stolen Second* (developed): "it keeps two tactical actions",
  one bank entry of two (`n: 2`), drawn one at a time on J. The Hastened Step and the Drawn Blade keep the old rules.
- **The Echoed Order** (developed, 5 / 5; js/rites.js): "Name a tactic you hold: for the rest of this turn, each action
  it gives is given twice (an action it keeps for later is not). Read again on it: once more." A rite's first target
  that is a tactic (`{ id, tactic }`, its mod key; `riteTargetTitle` prints "Tactic: Relay"). Its reading writes
  `memo.echoed` (private: `Engine.PRIVATE_MEMO`) for this turn; `armExtra` (js/engine.js) asks the grant hook
  `echoes` how many twins a fresh grant of that tactic gets and queues them after it, each its own action
  (`echo: true`, never echoed again). Only armed actions echo: the kept ones have forty-odd writers, and a doubled
  bank would be the Copying Press, not a turn's rite.
- **The Many Names** (a mutation, 12 sanity, flesh, one copy): "For your tactics that name a rank, it is every rank: it
  sets each of them off, and each may give it its action." Every tactic that names a rank asks `Engine.rankNamed` or
  `Engine.ranksNamed` with the piece (never a bare rank), and a mover holding the Many Names is named whatever the
  range; the thirteen rank-naming tactics of Drill's widening (`C.DRILL_RANKS`) are the ones it touches. Statics never.
- **The occultist's tactics** (js/combos.js; section 4.5 gave it only Kindred Flesh): *Ripple in the Flesh* (common):
  "When a piece of yours with a mutation moves: another with a mutation gets a maneuver." (never sets itself off, as
  the Relay); *The Flesh Answers* (uncommon): "When a piece of yours with a mutation falls: each other piece of yours
  with a mutation gets a tactical action first thing next turn." (any fall, either turn). Both `needs: 'mutations'`,
  owner-only. With Kindred Flesh the occultist has three, one for each thing a changed piece does: moves, destroys,
  falls.
- Tests: `test/occult-bridges.test.js`.

### 10.7 Built (phase 6c, 10 Dec 2026): the occult audit

Every rite and mutation was judged by section 10.5's test; `docs/OCCULT_AUDIT.md` has the verdict on each. A reading
is scarce (one a fight, two for the Order), so it must break a rule or give what a common tactic gives in a fight.
Eight rites and three mutations failed and were grown; none merged, and no price changed:

- The Hastened Step, the Drawn Blade and the Opened Eye keep **two** of their action each (a counted bank entry, `n: 2`;
  `EXPANSIONS.actionRites`); the Stolen Second keeps **three** tactical actions and the Borrowed Eye **three** Recons,
  so the developed rite stays a step above its ordinary one.
- The Unfinished Gesture **goes on while it wins** (its first win marks the turn, `memo.gesture[id]`; a loss or a
  turn gone by ends it); the Procession's risen keep a **tactical action**; the Nameless Pursuit, beside its advance,
  gives its piece **a tactical action for each horror it destroys by attacking, for the rest of the fight**
  (`memo.pursuit`, read by `riteResolved`).
- The Unseen Mouth feeds **each time**; Borrowed Limbs steps **once a turn**; Empty Flesh keeps a **tactical action
  each time** the horrors or the house reveal it.
- Kept as they were: the six first rites (they grow by their Inscribed and Forbidden forms) and Pale Hunger (its 1
  sanity is the sanity review's, docs/SANITY.md).
- Tests: `test/occult-audit.test.js`, and the grown rules in `test/occult-rites.test.js` and `test/occult-builds.test.js`.

## 11. Expeditions

The expeditions are not rebuilt. Each keeps its doctrine, signature (G, Steel E) and track. Its signature counts as a
link. Each gets **one starting tactic** in its own theme, so every army has a part to build on from its first fight.
Built (phase 2, section 4.7):

| Expedition | Starting tactic |
| --- | --- |
| Grand Army | **Close Order:** when a piece of yours takes a maneuver to a square beside another of yours, another piece gets a maneuver. |
| Dig | **Into the Gallery:** when a piece of yours comes out of a tunnel, it gets a tactical action. |
| Burglars | **Slip Away:** when a piece of yours destroys a horror by attacking from behind, it gets a tactical action. |
| Order | **The Tide Returns:** when a piece of yours stands up again, it gets a tactical action. |
| Kennel | **Run Them Down:** when a dog of yours takes a maneuver, another dog gets a maneuver. |
| Asylum | **Orderlies:** when a piece of yours holds a horror down, it gets a tactical action. |
| Works | **Open the Throttle:** when an engine of yours destroys a horror by attacking, go again. Once a fight. (Not "Full Steam": that is the Works' doctrine. Until 10 Dec 2026 only an engine at full steam: docs/combat-results/BALANCE.md, Tactics that rarely fire.) |
| Watch | **Sound the Alarm:** when a trap of yours is revealed, a piece within two squares gets a tactical action. (Until 10 Dec 2026 when one destroyed a horror.) |

The draw leans each expedition toward tactics of its themes (affinity): the Kennel's kit tends to the swarm, the
Works' to the champion, the Watch's to the fortress. A player can still build against the grain.

## 12. Two turns, worked

**The engine** is the owner's three tactics in section 4.4: a chain of 5 when they are played in the right order.

**The champion.** The Works on Floor III, built around one 7. Kit: Rampage (when your 7 destroys a horror by
attacking, it gets a tactical action). Relic: *your highest rank may take both of your turn's actions.* The 7 has
Predatory Limbs (once a turn, after its attack destroys a horror, it gets a maneuver).

1. The turn's tactical action: the 7 attacks a revealed 5 and destroys it (**link 1**). Rampage: the 7 gets a tactical
   action. Predatory Limbs: the 7 gets a maneuver.
2. Rampage's action: the 7 attacks a hidden horror, a 4, and destroys it (**link 2**). Rampage doesn't fire again:
   that kill was its own action.
3. The Limbs' maneuver and the turn's maneuver, both the 7's under the relic (**links 3 and 4**), to stand beside the
   next horror.

A chain of 4 and two horrors destroyed by one piece. Both armies leave their fights with the same reward screen.

## 13. What changes in the code

| Where | What |
| --- | --- |
| `js/engine.js` | go again (another turn's two actions, same turn); the chain counted from actions for the plaque |
| `js/grants.js` | origin `'tactic'`; go again as a grant type |
| `js/tactics.js` (new) | each tactic's prerequisite and action, as grant sources |
| `js/rites.js`, `js/occult.js` | the Hour Without End and the Second Arm go again; the duplicate rites grown; the Echoed Order and the Many Names; tactics that read a piece with a mutation |
| `js/combos.js` | the combo relics' rules, held by tactics (the Parade Mace and the Butcher's Bill stay relics) |
| `js/content.js` | `C.TACTICS` (name, rarity, prerequisite, action, stack, icon, lore, build), the starting tactics, glossary and How to play |
| `js/run.js` | `run.tactics`, the set-out choice (`newRun`), the reward screens, the shops' tactic slots, Drill, the save conversion |
| `js/ui.js`, `js/skin.js` | tactic icons in the HUD row, their flash and name when they fire, the reward screens, the plaque counting actions |
| `tools/relic-lab` | a Tactics tab and the relic audit's verdicts |
| `tools/playbot`, `tools/power-audit.js` | the bot takes tactics' actions as it takes extra actions today; chain length recorded per fight, floor, expedition and build |
| `test/` | `tactics.test.js`, `go-again.test.js`; stack, combos, two actions and reward economy tests updated |
| `docs/` | GLOSSARY (tactic, go again, link, chain), COMBOS, ACTION_ECONOMY, REWARD_ECONOMY, ARMY_PACE, RELIC_CATALOG; CLAUDE.md's standing rules |

The grant registry already names where every extra action comes from (`origin`), and the combo relics already work
as prerequisites and actions, so the 18 of them move to a new holder rather than being rewritten from nothing.

## 14. Phases

Each phase ends with the game playable, tested and pushed to `main`, with no flag (the owner's rule).

| Phase | What | Done when |
| --- | --- | --- |
| **0. Decide** | the owner answers section 15 | this page updated with the answers |
| **1. Go again and the chain** (built) | go again as a rule; the plaque counts actions; the playbot records chain length; the Hour Without End and the Second Arm go again | a baseline of chain lengths per floor, expedition and build (section 6.2) |
| **2. Tactics** (built) | `C.TACTICS`, the kit in the HUD row, save and load; the combo relics become tactics; the eight starting tactics | a descent plays with tactics; the bots use them |
| **3. Rewards and shops** (built) | the set-out choice; the screens; the shops' tactic slots; the ordinary-win alternation retired | the playbot's pace per floor matches section 7.3 |
| **4. The other action relics** (built: section 9.6, and section 4.5's tactics) | the rest become tactics (merged where they duplicate), the exceptions stay; tactics for every build (section 4.5) | `C.ACTION_WEIGHT` retired |
| **5. The relic audit** (5a decided, 5b and 5c built: section 9.7, docs/RELIC_AUDIT.md) | verdicts in the Relic Lab; retire and merge; the new relics of section 9.4 | every relic passes section 9.2's tests and clears section 9.3's bar |
| **6. Drill and the occult** (built: 6a Drill; 6b the bridges, section 10.6; 6c the occult audit, section 10.7) | Drill at rest sites; section 10: the duplicate rites grown, the bridging cards, the occult audit | a descent can upgrade its kit; every rite and mutation passes section 10.5 |
| **7. Balance** (begun: 7a measured, 7b Floor I eased, 7c whole descents and the Battle Laboratory; the late floors stay the payoff, the owner's choice; 7d the Works' opening; 7e the Terrors measured; docs/combat-results/BALANCE.md) | Terrors, the Battle Laboratory, the power audit, How to play | win rates by floor within the targets; every build within reach of the others |

Phases 1 to 3 are the core and come first. Between phases 2 and 4, some actions are tactics and some still relics.
The game stays whole throughout.

## 15. Decisions

**Decided by the owner (9 Dec 2026):**

- Tactics are cards in the relic row, each a prerequisite and an extra action; there is no lit or ready state.
- Claude decides relic and tactic verdicts itself, leans stronger when unsure, and sends the owner only the cards
  whose power it is unsure of.
- Relics, once consolidated, are pretty powerful: each worth more than a piece or two tactics (section 9.3). They may
  change tactics, and rarely give an action themselves.
- Abilities, mutations and rites still give extra actions.
- Using a tactic never costs or needs sanity.
- Relic and tactic combos may break the game; only a true loop is stopped.
- The chain gives nothing but the plaque, its sound and the end card's record.
- Tactics and relics are drafted for each build and each expedition (sections 4.5, 9.4 and 11), with a starting
  tactic for each expedition.
- A descent opens with a choice of a rare piece, a rare tactic or a rare relic, never a legendary.
- After every fight: a relic, a piece, or two tactics, take one; elites and masters give all of it, a rarity up.
- A few tactics are sold in the shops, for sanity at the Reading Room and for silver at the Antiquary; sanity stays
  mainly for rites and mutations, silver for relics.

**Still open,** each with Claude's default:

1. **How a tactic fires** (section 4.2): each time its prerequisite is met, its action at once, taken or declined; no
   limit a turn; never set off by its own action; met on the horrors' turn, paid first thing on yours. *Default: yes.*
2. **How many relics** (section 7.3): as written, a descent can take more relics than today. *Default: as the owner
   wrote it,* with the elite's relic card the lever if relics should also be fewer.
3. **The shops' tactics:** one on the Reading Room's shelf, one at the Antiquary, at the first-guess prices in
   section 8. *Default: yes,* tuned by the playbot.
4. **The piece card:** a recruit, or training once your roster fills your field. *Default: yes.*
5. **The relic audit:** about 80 to 100 relics, no commons, in fair shares across the builds; the Parade Mace and the
   Butcher's Bill kept as the exceptions that give actions. *Default: yes.*
6. **Information stays with relics** (Recon, reveals, the Spirit Trumpet). *Default: yes.*
7. **The set-out choice's tactic** may be any rare tactic, go again included. *Default: yes,* watched on Floor I.
8. **The occult** (section 10): rites keep actions and tactics do not; any action meets a tactic's prerequisite;
   a piece with a mutation is a prerequisite and the occultist a build; no tactic reads sanity, a state of mind or a
   rite's reading; the duplicate rites grown, the Echoed Order and the Many Names as first drafts. *Default: yes.*

## 16. Risks, and how they will be measured

- **One-turn fights.** A broken kit wins a fight in a turn. That's the payoff the owner wants, late in a descent (kept
  so, 10 Dec 2026: "we shouldn't punish players for building a good build"; docs/combat-results/BALANCE.md); on
  Floors I and II it would mean the tactics come too strong too soon. Measure: the turn on which fights are won, by
  floor, from the playbot.
- **One build ahead of the rest.** The engine, the champion, the swarm, the fortress, the assassin and the occultist
  should each win about as often. Measure: the Battle Laboratory (`tools/playbot/lab.js`) with one build of each kind, matched seeds;
  the catalogue's shares are the lever.
- **A strong start.** A rare go-again tactic or a rare relic from the first fight could make Floor I too easy.
  Measure: Floor I win rates by which set-out card was taken; if one runs away, its draw narrows.
- **Long turns.** A 20-link turn is 20 choices and 20 beats. Measure: the frame audit and the time a turn takes at
  Normal.
- **A big kit to read.** Many tactics, each with a prerequisite, is a lot to hold in mind. Planning is the point, but
  every prerequisite must be quick to read: the grammar's words, one line each. Measure: how often each tactic fires
  in the playbot; one that rarely fires is too narrow.
- **Screen space.** Relics and tactics share one row, with no cap. Icons only (text on hover and tap), copies on one
  icon with a count, relics first and tactics after a divider, and the row wraps. Checked at 860 px tall and below.
- **Relics too strong.** A relic built to change a descent can also end one. The power audit
  (`tools/power-audit.js`) and the Battle Laboratory check each legendary against the floors it can come on.
- **Saves.** Every action relic in a saved descent maps to a tactic; tested by loading old saves.
