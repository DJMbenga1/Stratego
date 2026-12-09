# The engine rework: relics, tactics and the chain (gameplan)

The owner, 9 Dec 2026: "I want this game to feel like building an engine, and with the amount of kind of unfun relics,
it's almost impossible at this point." And: tactics are a kit, in the same row as relics. Relics are, generally,
expedition-wide effects that shape how you play; tactics are the things that build the chain (extra maneuvers and
tactical actions). Action rites, mutations and abilities still give extra actions: sanity, rites and mutations are the
world of exceptions.

Then, the same day:

- "If anything relics should be rarer but powerful, tactics should be relatively plentiful but require careful planning
  to make them work."
- "I don't think we should have sanity be a prerequisite for tactics, we should be encouraging tactics/relic combos to
  break the game (that's where the fun is), but we don't want tactics to be absolutely based on the chain, as players
  who want to do a single big rank 7 build or a bunch of smaller rank 2s should still be able to do that without being
  severely punished."
- "Tactics should just be extra actions that are readied when their precondition is met. I don't think longer chains
  should give anything except a dopamine hit. Relics may change tactics and rarely give an action (I like exceptions)."
- "I like the idea of tactics/relics being sold for sanity and silver at their respective shops. I love your tactics
  and relics for each build/expedition idea."
- "When a player starts a descent they should be offered a choice of a rare unit, a rare tactic, or rare relic (note I
  did not say legendary, those should stay extra special)."

So:

- **Relics** are few and strong, shape the whole descent, may change tactics, and give an action only as a rare
  exception (section 9).
- **Tactics** are many and small: each is one extra action that lights up when its precondition is met, and you take it
  when you choose (section 4). Using one never costs or needs sanity.
- **Every descent opens with a choice:** a rare piece, a rare tactic or a rare relic, never a legendary (section 7.1).
- **Two purses, two shops.** Tactics are sold for sanity in the Reading Room; relics for silver at the Antiquary
  (sections 8 and 9.4).
- **The chain** is for show: the plaque, its bell, its colours, the end card's record. Nothing reads it, and it earns
  nothing (section 6). Rewards don't depend on how you win, so a champion 7 or a swarm of 2s is never behind.
- **Combos may break the game.** Only a true loop, where nothing on the board has changed, is stopped (section 4.3).

Agreed earlier the same day:

1. **Go again** gives you another turn's two actions (a maneuver and a tactical action), by any pieces (those that
   acted included), and it stays the same turn: "once a turn" limits do not reset and turn-start rules do not fire
   again.
2. **Every go again spends something that runs out:** a horror destroyed, or once a fight. (An occult go again may also
   ask its own sanity price, as the occult does.)
3. **The chain plaque shows from 3,** since every turn is 2.
4. **The longest chain is kept** on the fight's end card, as a record and nothing more.
5. **The horrors never go again.** Their turn keeps its cap.

This page is the plan. Nothing here is built yet. Section 15 lists what the owner has decided and what is still open,
each open one with Claude's default.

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
relic draw weighs action relics double (`C.ACTION_WEIGHT`) to make them arrive at all.

## 2. Principles

1. **Parts share one grammar.** A small set of preconditions and a small set of actions, so one tactic's action can
   meet another's precondition (section 5). Today almost every relic has a trigger of its own, so nothing connects.
2. **Every part has a state you can see.** A tactic is lit when it is ready and dim when it isn't. The row shows what
   your kit can do right now.
3. **Relics are few and strong; tactics are many and small.** A relic changes how you play the whole descent, and you
   hold a handful. A tactic is one extra action you earn by setting it up, and you hold twenty. The power of a kit is
   in how its tactics are arranged, not in any one of them.
4. **Every build is fair.** Rewards don't depend on the chain or on any style of win. A champion 7, a swarm of 2s, a
   fortress of traps and a long-chain engine each have tactics and relics to build around (sections 4.5 and 9.3).
5. **Breaking the game is allowed.** Relic and tactic combos may run without end (section 4.3). Finding the combo that
   breaks a fight is the fun.
6. **The chain is the applause.** Long turns are their own reward: the plaque climbs, its bell rings, the board shines.
7. **Stratego stays at the centre.** A wrong guess against a hidden horror means the tactic waiting on that kill never
   lights, and a piece that falls is gone for the fight. Reading the board is what keeps any build going.

## 3. Three layers, one job each

| Layer | Its job | Gives extra actions? |
| --- | --- | --- |
| **Pieces** | your army: ranks and their Stratego roles | no |
| **Relics** | always-on rules for the whole expedition: how clashes go, what you learn, how traps work, and **how your tactics behave** | **rarely**: a few legendaries, as exceptions |
| **Tactics** | one extra action each, ready when its precondition is met | yes: that is all they do |
| **The occult** (abilities, mutations, rites, pacts, sanity) | the world of exceptions: power on one piece or for a price | yes, by their own limits |
| **Expeditions** | doctrine, signature, track, and a starting tactic | doctrines and signatures as today |

## 4. Tactics

### 4.1 What a tactic is

A tactic is a card you keep for the descent, like a relic. Every tactic you hold is in your kit; there is no deck, no
hand and no draw. It shows in the HUD's row after your relics, as a token that is **dim** until its precondition is
met and **lit** while it is ready. Using a tactic never costs sanity and never needs it.

Every tactic prints three things:

- **Ready when ...:** its precondition, from the grammar (section 5).
- **The action:** a maneuver, a tactical action, or (rarely) go again, and for whom: **it** (the piece that met the
  precondition) or **another** ("another piece", "a lower rank", "a piece beside it").
- **Stack:** how copies add (`stack`, as relics and abilities declare it; docs/STACKING.md). Each copy is its own token.

Example, the Relay Baton as a tactic: *Ready when your 2, 3 or 4 takes a maneuver. Another piece gets a maneuver.*

### 4.2 Ready, and used

- When a tactic's precondition is met, it **readies**: its token lights.
- On your turn you **use** it when you choose (click it, or its number key) and take its action. It goes dim.
- **A ready tactic stays ready until you use it,** through the horrors' turn and into your next, until the fight ends.
  A fortress tactic readied on their turn is there for yours. Holding a go again for the turn that needs it is a plan.
- **A ready tactic can't ready twice.** Meeting its precondition again while it is lit does nothing; use it first.
  That is the only limit on a tactic, and it is what makes timing matter. Two copies are two tokens.
- **A tactic is never readied by its own action.** Relay's maneuver never readies Relay. Another tactic's action can.
- Every tactic is dim as a fight begins, unless a relic says otherwise.

This replaces the pending list's prompts for these actions: nothing asks you to take a tactic or decline it. The token
waits, lit, for you.

### 4.3 Combos

Tactics combo by readying each other: one tactic's action meets another's precondition. Relics combo with them by
changing what readies them or what they give (section 9.3).

**Combos may run without end.** If Relay's maneuver readies Pincer and Pincer's attack readies Relay, and the board
keeps giving them what they need, the player can act for as long as the fight lasts: that is a broken build, and it
is allowed (the owner, 1 Dec 2026: "If players want to break the game, they should be allowed"). Every action changes
the board, so the loop guard (docs/ACTION_ECONOMY.md 15.3), which refuses a grant from a board its source already
granted from this turn, stops only a true loop where nothing has happened. The simulations keep `Engine.SIM_GUARD`
(40 moves a turn) so a bot's turn ends; a browser has none.

### 4.4 What a tactic asks of you

Tactics are plentiful, so each one has to be worth planning for. Every tactic follows five rules:

1. **One action.** A maneuver or a tactical action. Go again only behind a gamble (destroying a hidden horror) or once
   a fight.
2. **A precondition that asks for set-up:** a rank, a position (beside, in a line, behind, within two squares), an
   order ("after an attack of yours this turn"), or an event on the board. A tactic that readies by itself every turn
   is a bad tactic.
3. **An action that can meet another tactic's precondition,** through the grammar (section 5). Sequencing the turn is
   the puzzle.
4. **Timing matters.** A lit tactic can't ready again until it is used, so using it early or holding it for the big
   moment is the choice.
5. **Rarity widens, it doesn't inflate.** Commons are narrow ("your 2, 3 or 4"); uncommons open a new precondition;
   rares give the stronger action or the looser condition; go again is rare. A rare is not a common with bigger
   numbers.

Drafts, to show the kind of planning meant:

- *Pincer:* ready when a piece of yours takes a maneuver to a square beside a hidden horror another of yours already
  stands beside. That piece gets a tactical action.
- *Feint:* ready when an attack of yours draws back. A piece of yours beside that horror gets a tactical action.
- *Relay:* ready when your 2, 3 or 4 takes a maneuver. Another piece gets a maneuver.
- *Overrun:* ready when a piece of yours destroys a hidden horror by attacking. Go again. (Rare.)
- *Hold Fast:* ready when a piece of yours has not moved since your last turn. It gets a tactical action.

With Relay and Pincer, and your 5 already beside a hidden horror: your 3 takes a maneuver to the other side of that
horror, and both light. Use Pincer: the 3 attacks. Use Relay: your 2 steps beside another hidden horror your 4
already flanks, and Pincer lights again (a tactic's action can ready another tactic, just not itself). Step the 3 to a
square no one flanks, and only Relay lights.

### 4.5 Tactics for every build

The chain is one way to play, not the only one, and nothing rewards it. Tactics serve every style a player may build,
and the catalogue gives each a fair share.

| Build | What it wants from tactics | Drafts |
| --- | --- | --- |
| **The engine:** many pieces, many tactics, long turns | actions for **another** piece, tactics that ready each other | Relay, Pincer |
| **The champion:** one big 7 (or 6), grown with relics, abilities and mutations | actions for **it**: the same piece acting again after a kill | *Rampage:* ready when your 7 destroys a horror by attacking. It gets a tactical action. *Stand Fast:* ready when a horror attacks your highest rank and falls. It gets a tactical action. |
| **The swarm:** a crowd of 1s and 2s | maneuvers that spread across small ranks, and strength in numbers | *Skirmish Line:* ready when your 2 takes a maneuver. Another 2 gets a maneuver. *Mob:* ready when three of your pieces stand beside one horror. One of them gets a tactical action. |
| **The fortress:** traps and a line that holds | readied on the horrors' turn, used on yours | Sound the Alarm (section 11). *Riposte:* ready when a horror's attack on your 4 or 5 loses. A piece beside that horror gets a tactical action. |
| **The assassin:** striking 1s and upsets | a way out after the strike | *Cut and Run:* ready when your striking 1 destroys a horror. It gets a maneuver. |

### 4.6 What the horrors see

The horrors never hold tactics and never see your row. A precondition that names a rank is yours alone (`seen:
'owner'`, as the combo relics are today), so a hidden 3 that readies a tactic does not tell the horrors it is a 2, 3 or
4. Using a tactic is a move or an attack like any other, and they see that.

## 5. The grammar

Every tactic's precondition comes from this list, and its action is one of three. New tactics use these words and no
others; a relic that changes a tactic names a precondition or an action from here.

| Preconditions ("Ready when ...") | Glossary words |
| --- | --- |
| a piece of yours **takes a maneuver** (a rank or a square may be named) | maneuver |
| a piece of yours **attacks** | attack |
| a piece of yours **destroys a horror** by attacking; a **hidden** one; a **higher rank** (a striking 1 counts) | destroy, hidden, rank |
| an attack of yours **loses or draws back**; a piece of yours **falls** | fall, draw back |
| a horror **attacks** a piece of yours and **falls** | attack, fall |
| you **learn** a hidden horror | learn |
| a piece of yours **stands** somewhere (beside, behind, in a line) | beside |
| a trap of yours **destroys** a horror | trap |

| Actions | |
| --- | --- |
| **a maneuver** | a move that does not attack |
| **a tactical action** | a move, an attack, or an action |
| **go again** | another turn's two actions, same turn (rules 1 and 2 above) |

No precondition reads the chain. The 18 combo relics already fit this shape almost exactly: each is a precondition
and an action.

## 6. The chain

- **A link** is every maneuver and tactical action you take, from your turn's first. A plain turn is a chain of 2.
  Your signature (G), a tactic and an occult action are links too.
- **One action that moves many pieces is one link** (the Whistle, the Works' train, a rite that moves several). A
  march, where each piece steps in turn by your choice, counts each step.
- **It is for show.** The plaque appears at 3, steps up, turns amber at 4 and violet at 5 and more, and its bell
  climbs. The end card keeps the fight's longest chain. Nothing in the rules reads it: no reward, no tactic, no relic.
- **It counts actions, not rules.** Today the plaque counts rules that fired (a Supported attack +1 is a link). It will
  count the actions you take, from the fight's events. The bots record it to measure how long turns get.

## 7. Rewards

### 7.1 The set-out choice

As a descent begins, before the first room of Floor I, the player is offered three cards and takes **one**:

- **a rare piece:** a recruit of the expedition's at the recruit draw's rare rarity, which is a piece carrying a rare
  ability (`recruitDraft` already grades recruits common, uncommon, rare and legendary by their abilities);
- **a rare tactic;**
- **a rare relic.**

**Never a legendary.** Legendary relics, legendary tactics and the legendary recruits (the named specialists) stay
extra special: they come from masters, from legendary pity on Floor III, and from the rarest events, never from the
start.

- All three are drawn with the expedition's affinity, so the choice fits the army it joins, and only from cards the
  Register has opened (`ALL_ACCESSIONS_OPEN` deals them all).
- The choice comes on top of the expedition's starting army, its own relic and its starting tactic. It is the first
  decision of the build: which way this descent will grow.
- Its cards are drawn on a stream of their own (as the Reading Room's are), so the map's and the fights' dice are the
  same whichever card is taken.
- A single fight has no set-out choice; it isn't a descent.
- The bots take the card their build wants (the playbot records which), so the three can be compared.

### 7.2 The screens

Tactics come from every win; relics come from masters. What you take doesn't depend on how you won.

| Fight | The screen | You take |
| --- | --- | --- |
| **Ordinary** | three tactics and a piece | **two** |
| **Elite** | three tactics a rarity up, and a piece | **two tactics and the piece** |
| **Master** | three relics (the master's table), three tactics a rarity up, and a piece | **a relic, a tactic and the piece** |

- Passing everything pays half the silver, as today.
- This replaces the ordinary-win alternation of docs/ARMY_PACE.md. A screen holds one piece card, so a fight adds at
  most one piece, and it costs a tactic.
- Outside the screens, tactics are bought for sanity in the Reading Room (section 8), and relics for silver at the
  Antiquary, or found in events, the Dig's finds and the curio (section 9.4).

### 7.3 The numbers

A descent is about 15 fights: six masters, and about nine ordinary fights and elites (docs/ROGUELIKE.md). With about
3 elites:

| | Tactics | Relics | Pieces at most |
| --- | ---: | ---: | ---: |
| Starting kit | 1 | 1 (the expedition's own) | |
| The set-out choice | 0 or 1 | 0 or 1 | 0 or 1 |
| Ordinary wins (~6) | 6 to 12 | 0 | 6 |
| Elites (~3) | 6 | 0 | 3 |
| Masters (6) | 6 | 6 | 6 |
| The Reading Room (one a floor or more) | ~0 to 12 | | |
| The Antiquary, events, finds | | ~1 to 3 | |
| **A descent** | **~19 to 38** | **~8 to 11** | 15 to 16 |

Relics fall from at most about 11 today (docs/REWARD_SIM.md) to about 8, and each is much stronger. Tactics are the
steady flow, and a player who keeps their sanity high can buy many more. The counts (two on an ordinary win, two at an
elite) and the Reading Room's prices are the levers the playbot tunes.

### 7.4 The piece card

A recruit while your roster is smaller than your field, and **training** (an ability for a piece of yours) once your
roster fills it. Abilities still give extra actions, so training feeds every build, the champion's most of all.

## 8. Where tactics come from

- **The reward screens** (section 7), with the expedition's affinity as relics have it.
- **A starting tactic** for each expedition (section 11).
- **Drill** at rest sites: once a visit, the night stays yours, as the Binding and the Workshop do. Upgrade one tactic
  a step: its maneuver becomes a tactical action, or its precondition loosens (a 2 becomes a 2 or 3). Upgrading is how
  a kit becomes yours.
- **The Reading Room, for sanity.** Every Reading Room gets a shelf of two tactics, priced in sanity by rarity (first
  guesses: common 4, uncommon 6, rare 9; 1 more on Floors IV to VI, as rites and mutations are). The shelf follows the
  room's rules: bought stock leaves it empty, Ask for another rerolls it for 2, Lucid adds a third tactic, and Shaken
  or Broken closes it with the room's other shelves. One new kind of room leans to tactics, as the others lean to rites
  or mutations: **the Staff Library**, two shelves of tactics.
- **Not the trader.** Silver buys pieces and relics; sanity buys tactics. The two purses each have their shop, so the
  Order, which keeps its sanity high, buys tactics, and the Burglars, rich in silver, buy relics.
- The Register: tactics are accessions like any card. A few are sealed behind deeds (docs/ACCESSIONS.md section 3);
  `ALL_ACCESSIONS_OPEN` deals them all.

## 9. Relics after the rework

### 9.1 What moves out, and what stays as an exception

Most of the 53 action relics become tactics, rewritten in the grammar: each is already a precondition and an action.
Several are the same shape with different ranks (the Relay Baton and the Skirmishers' Side Drum; the Sabre Knot, the
Cutler's Whetstone and the Domino Box), and those merge into one tactic, or into a tactic and its Drill upgrade. A save
that holds one gets the matching tactic (`Run.sanitize`, as the retired relics are paid back).

**A few stay relics, as the exceptions** the owner likes: the ones that act on every move of the army, too broad to be
one tactic. The Parade Mace (every move, another piece that has not moved may move) and the Butcher's Bill (every
horror destroyed, a piece that has not moved may act) are the models. They are legendary, and there are only a handful.

Information stays with relics. A Recon or a reveal is something you learn, not a move. The Spirit Trumpet stays a
relic.

### 9.2 The audit

Every remaining relic gets one of four verdicts in the Relic Lab (tools/relic-lab, docs/RELIC_LAB.md): **keep**,
**rework**, **merge**, **retire**. Its tests:

1. **Is it strong enough to build a descent around?** You hold about eight relics, so each one should change your
   plan. A relic you'd forget you hold fails.
2. Does it change how you play a fight or build your army? A flat payment does not.
3. Does it connect to something: a rank, a build, a theme, a tactic?
4. Can it be said in one line of about 20 words?

A relic that fails test 1 has three ways out: it becomes a tactic (if it was a small conditional action), it merges
into a stronger relic with others of its kind, or it retires. **Relics have no commons.** The remaining relics are
uncommon, rare and legendary.

The catalogue serves every build in fair shares: the engine, the champion, the swarm, the fortress and the assassin
each have relics to build around.

Claude proposes a verdict for every relic and the owner overrules any of them. The six silver and sanity relics kept
for the Burglars' and the Order's builds (docs/COMBOS.md section 5) are tested like the rest: each either grows into a
relic a Burglar or Order descent is built around, or merges. Retired relics are paid back on load, as
`C.RETIRED_RELICS` already does.

A descent sees about 25 relics offered (three at each master, the Antiquary, events), so a catalogue of **about 80 to
100** keeps every descent different. Today there are 332.

### 9.3 Relics worth building around

Each should be strong enough that taking one changes your next ten picks, and the best of them make the combos that
break a fight. Drafts, by build:

- **Tactics:** *Your tactics that give a maneuver give a tactical action instead.* *Your tactics are ready as each
  fight begins.* *Go again gives three actions, not two.* *A tactic's precondition that names a rank also accepts the
  ranks either side of it (a 3 for a 2, 3 or 4).* *A tactic may be readied by its own action.*
- **The champion:** *Your highest rank may take both of your turn's actions.* *Your 7 cannot be destroyed by a 1
  striking first.*
- **The swarm:** *A horror with three of your pieces beside it fights one rank lower.* *Your 1s and 2s step two
  squares in a straight line.*
- **The fortress:** *Every horror that attacks a piece of yours is revealed before the clash.* *Your traps step one
  square each turn.*
- **The assassin:** *Your striking 1 strikes first against a 6 as well as the 7.*
- **The exceptions,** which give actions themselves: the Parade Mace, the Butcher's Bill.
- **Any build:** the Spirit Trumpet, the Twin Glass, the Witch Bottle.

"A tactic may be readied by its own action" is the kind of relic that breaks the game on purpose: with Relay, every
maneuver of a 2, 3 or 4 sets off another. That is allowed.

### 9.4 Where relics come from

- **Masters:** a choice of three, by the master's table, with its evolution card and legendary pity as today.
- **The Antiquary, for silver,** at the price of each rarity (uncommon about 85, rare 120, legendary 190 today; with no
  commons, every relic there is a real purchase). Prices are tuned once relics are stronger. The Burglars' discount
  applies. **Events;** **the curio.**
- **The Dig's finds,** as today. With relics rarer, the expedition that digs them up means more.
- **The Burglars' fence** still sells and steals them.
- **Not** ordinary wins or elites. Elites give rarer tactics instead.

## 10. The occult: the world of exceptions

Abilities, mutations, action rites and pacts keep giving extra actions, each by its own printed limits and prices (the
Second Arm, Predatory Limbs, the Hour Without End, the Drawn Blade). They are links like any other, and they are where
a champion is grown. Two of them gain go again: the Hour Without End becomes "Go again.", and the Second Arm becomes
"Once a fight, after it wins an attack, go again, for 2 sanity." New go-again mutations and rites can follow. Their
sanity prices are the occult's own; tactics never ask for sanity.

The occult overhaul's milestones stand as built.

## 11. Expeditions

The expeditions are not rebuilt. Each keeps its doctrine, signature (G, Steel E) and track. Its signature counts as a
link. Each expedition gets **one starting tactic** in its own theme, so every army has a part to build on from its
first fight. Drafts:

| Expedition | Starting tactic (draft) |
| --- | --- |
| Grand Army | **Close Order:** ready when a piece of yours takes a maneuver to a square beside another of yours. Another piece gets a maneuver. |
| Dig | **Into the Gallery:** ready when a piece of yours comes out of a tunnel. It gets a tactical action. |
| Burglars | **Slip Away:** ready when a piece of yours destroys a horror by attacking from behind. It gets a maneuver. |
| Order | **The Tide Returns:** ready when a piece of yours stands up again. It gets a maneuver. |
| Kennel | **Run Them Down:** ready when a dog of yours takes a maneuver. Another dog gets a maneuver. |
| Asylum | **Orderlies:** ready when a horror becomes held down. The piece that held it gets a tactical action. |
| Works | **Full Steam:** ready when an engine at full steam destroys a horror by attacking. Go again. Once a fight. |
| Watch | **Sound the Alarm:** ready when a trap of yours destroys a horror. A piece within two squares gets a tactical action. |

The draw leans each expedition toward tactics of its themes (affinity): the Kennel's kit tends to the swarm, the
Works' to the champion, the Watch's to the fortress. A player can still build against the grain.

## 12. Two turns, worked

**The engine.** The Grand Army on Floor III. Kit: Relay (ready when your 2, 3 or 4 takes a maneuver; another piece
gets a maneuver), the Huntsman's Horn (ready when a piece of yours destroys a hidden horror by attacking; go again),
the Sabre Knot (ready when your 6 or 7 destroys a horror by attacking; a lower rank gets a tactical action). Relic:
*your tactics that give a maneuver give a tactical action instead.* All three tactics are dim as the turn begins.

1. The turn's maneuver: a 3 steps up beside a hidden horror (**link 1**). Relay lights.
2. Use Relay; the relic makes it a tactical action. Your 6 attacks that horror and destroys it, a 4 (**link 2**). The
   Horn and the Knot light.
3. Use the Knot: your 5 attacks a revealed 3 and destroys it (**link 3**).
4. Use the Horn: go again, two more actions.
5. The go again's maneuver: a 2 runs to the far flank (**link 4**). Relay lights again: the 2's maneuver came from go
   again, not from Relay.
6. Use Relay: your 4 attacks a hidden horror you marked as a 3 and wins (**link 5**).
7. The turn's own tactical action and the go again's (**links 6 and 7**).

A chain of 7: the plaque turns violet, its bell climbs, and that is all it gives. A wrong read at step 2 and the Horn
and the Knot never light; the turn ends at link 3. Or the Horn could have stayed lit for next turn, for four actions
there.

**The champion.** The Works on Floor III, built around one 7. Kit: Rampage (ready when your 7 destroys a horror by
attacking; it gets a tactical action). Relic: *your highest rank may take both of your turn's actions.* The 7 has
Predatory Limbs (once a turn, after its attack destroys a horror, it gets a maneuver).

1. The turn's tactical action: the 7 attacks a revealed 5 and destroys it (**link 1**). Rampage lights; the Limbs give
   a maneuver.
2. Use Rampage: the 7 attacks a hidden horror, a 4, and destroys it (**link 2**). Rampage doesn't light again: that kill
   was its own action.
3. The Limbs' maneuver and the turn's maneuver, both the 7's under the relic (**links 3 and 4**), to stand beside the
   next horror.

A chain of 4 and two horrors destroyed by one piece. Both armies leave the fight with the same reward screen.

## 13. What changes in the code

| Where | What |
| --- | --- |
| `js/engine.js` | go again (another turn's two actions, same turn); a tactic's ready state in the fight (`memo.tactics`, its owner's alone); the chain counted from actions for the plaque |
| `js/grants.js` | origin `'tactic'`: a ready tactic is a kept action of its own (like the bank, J), taken when the player chooses; go again as a grant type |
| `js/tactics.js` (new) | each tactic's precondition and action |
| `js/combos.js` | the combo relics' rules, held by tactics (the Parade Mace and the Butcher's Bill stay relics) |
| `js/content.js` | `C.TACTICS` (name, rarity, precondition, action, stack, icon, lore, build), the starting tactics, glossary and How to play |
| `js/run.js` | `run.tactics`, the set-out choice (`newRun`), the reward screens, the Reading Room's tactics shelf and the Staff Library (`C.READING_ROOMS`), the Antiquary's prices, Drill, the save conversion |
| `js/ui.js`, `js/skin.js` | tactic tokens in the HUD row (dim and lit art), number keys, the reward screen, the plaque counting actions |
| `tools/relic-lab` | a Tactics tab and the relic audit's verdicts |
| `tools/playbot`, `tools/power-audit.js` | the bot uses ready tactics; chain length recorded per fight, floor, expedition and build |
| `test/` | `tactics.test.js`, `go-again.test.js`; stack, combos, two actions and reward economy tests updated |
| `docs/` | GLOSSARY (tactic, ready, use, go again, link, chain), COMBOS, ACTION_ECONOMY, REWARD_ECONOMY, ARMY_PACE, RELIC_CATALOG; CLAUDE.md's standing rules |

The grant registry already names where every extra action comes from (`origin`), and the bank (J) already keeps an
action for later, so a ready tactic is mostly the two put together.

## 14. Phases

Each phase ends with the game playable, tested and pushed to `main`, with no flag (the owner's rule).

| Phase | What | Done when |
| --- | --- | --- |
| **0. Decide** | the owner answers section 15 | this page updated with the answers |
| **1. Go again and the chain** | go again as a rule; the plaque counts actions; the playbot records chain length | a baseline of chain lengths per floor, expedition and build |
| **2. Tactics** | `C.TACTICS`, the kit, ready and use, the HUD row and number keys, save and load; the combo relics become tactics; the eight starting tactics | a descent plays with tactics; the bots use them |
| **3. Rewards and shops** | the set-out choice; the three screens; the ordinary-win alternation retired; tactics in the Reading Room for sanity, relics at the Antiquary for silver | the playbot's pace per floor matches section 7.3 |
| **4. The other action relics** | the rest become tactics (merged where they duplicate), the exceptions stay; tactics for every build (section 4.5) | `C.ACTION_WEIGHT` retired |
| **5. The relic audit** | verdicts in the Relic Lab; retire and merge; the new relics of section 9.3 | every relic passes section 9.2's tests |
| **6. Drill and the occult** | Drill at rest sites; the go-again rites and mutations | a descent can upgrade its kit |
| **7. Balance** | Terrors, the Battle Laboratory, the power audit, How to play | win rates by floor within the targets; every build within reach of the others |

Phases 1 to 3 are the core and come first. Between phases 2 and 4, some actions are tactics and some still relics.
The game stays whole throughout.

## 15. Decisions

**Decided by the owner (9 Dec 2026):**

- Tactics are a kit, shown in the relic row. Each is an extra action, ready when its precondition is met.
- Relics are rarer and powerful. They may change tactics, and rarely give an action themselves.
- Abilities, mutations and rites still give extra actions.
- Using a tactic never costs or needs sanity. Tactics are bought for sanity in the Reading Room; relics for silver at
  the Antiquary.
- A descent opens with a choice of a rare piece, a rare tactic or a rare relic. Never a legendary: legendaries stay
  extra special.
- Tactics and relics are drafted for each build and each expedition (sections 4.5, 9.3 and 11), with a starting
  tactic for each expedition.
- Relic and tactic combos may break the game; only a true loop is stopped.
- The chain gives nothing but the plaque, its sound and the end card's record. A champion 7 or a swarm of 2s is never
  behind for not chaining.

**Still open,** each with Claude's default:

1. **A ready tactic stays ready until used,** across turns, until the fight ends; it can't ready twice while lit; it
   is never readied by its own action. *Default: yes.*
2. **The screens** (section 7.2): ordinary wins three tactics and a piece, take two; elites three tactics a rarity up
   and a piece, take two tactics and the piece; masters a relic, a tactic and the piece. *Default: as written.*
3. **The Reading Room's tactics** (section 8): a shelf of two in every room, the Staff Library with two shelves, prices
   4, 6 and 9 by rarity. *Default: as written,* tuned by the playbot.
4. **The piece card:** a recruit, or training once your roster fills your field. *Default: yes.*
5. **The relic audit:** about 80 to 100 relics, no commons, each strong enough to build a descent around, in fair
   shares across the builds; the Parade Mace and the Butcher's Bill kept as the exceptions that give actions. Claude
   proposes every verdict and the owner overrules. *Default: yes.*
6. **Information stays with relics** (Recon, reveals, the Spirit Trumpet). *Default: yes.*
7. **The set-out choice's piece** is a recruit at the rare grade the recruit draw already uses (a piece with a rare
   ability), and its tactic may be any rare tactic, go again included. *Default: yes,* watched on Floor I (section 16).

## 16. Risks, and how they will be measured

- **One-turn fights.** A broken kit wins a fight in a turn. That's the payoff the owner wants, late in a descent; on
  Floors I and II it would mean the tactics come too strong too soon. Measure: the turn on which fights are won, by
  floor, from the playbot.
- **One build ahead of the rest.** The engine, the champion, the swarm, the fortress and the assassin should each win
  about as often. Measure: the Battle Laboratory (`tools/playbot/lab.js`) with one build of each kind, matched seeds;
  the catalogue's shares are the lever.
- **Tactics left lit.** A ready tactic waits for the player, so a player can forget it. The lit token is the reminder;
  the playbot measures how many readied tactics go unused by a fight's end.
- **Long turns.** A 20-link turn is 20 choices and 20 beats. Measure: the frame audit and the time a turn takes at
  Normal.
- **A big kit to read.** Twenty or more tactics, each with a precondition, is a lot to hold in mind. Planning is the
  point, but every precondition must be quick to read: the grammar's words, one line each, and the token lit or dim.
  Measure: how often each tactic readies in the playbot; one that rarely readies is too narrow.
- **Screen space.** Relics and tactics share one row, with no cap, and tactics will be most of it. Tokens only (text on
  hover and tap), copies on one token with a count, relics first and tactics after a divider, and the row wraps.
  Checked at 860 px tall and below.
- **Relics too strong.** A relic built to change a descent can also end one. The power audit
  (`tools/power-audit.js`) and the Battle Laboratory check each legendary against the floors it can come on.
- **A strong start.** A rare go-again tactic or a rare relic from the first fight could make Floor I too easy. Measure:
  Floor I win rates by which set-out card was taken; if one card runs away, its draw narrows (no go again at the start,
  say).
- **Saves.** Every action relic in a saved descent maps to a tactic; tested by loading old saves.
