# The engine rework: relics, tactics and the chain (gameplan)

The owner, 9 Dec 2026: "I want this game to feel like building an engine, and with the amount of kind of unfun relics,
it's almost impossible at this point." And: tactics are a kit, in the same row as relics. Relics are, generally,
expedition-wide effects that shape how you play; tactics are the things that build the chain (extra maneuvers and
tactical actions). After every fight the player is offered a piece, a tactic and a relic and picks two (or one?);
elites and masters give all three, at a higher rarity. Tactics might be bought, or tied into sanity (to be worked out).
Action rites, mutations and abilities still give extra actions: sanity, rites and mutations are the world of
exceptions.

And, the owner, the same day: "If anything relics should be rarer but powerful, tactics should be relatively plentiful
but require careful planning to make them work." So relics are few and each one changes the game (section 9), tactics
are many and each one is small and asks for set-up (section 4.5), and the reward screens follow (section 7).

Agreed earlier the same day (the chain, from the conversation that led here):

1. **Go again** gives your turn's two actions back, by any pieces (those that acted included), and it stays the same
   turn: "once a turn" limits do not reset and turn-start rules do not fire again.
2. **Every go again spends something that runs out:** a horror destroyed, once a fight, or a sanity price.
3. **The chain plaque shows from 3,** since every turn is 2.
4. **The longest chain pays** when the fight is won (section 7 proposes how).
5. **The horrors never go again.** Their turn keeps its cap.

This page is the plan. Nothing here is built yet. Section 15 lists the decisions that are the owner's, each with
Claude's default.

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

## 2. What makes an engine

The rework is built on six principles. Every later section follows from them.

1. **Parts share one grammar.** A small set of triggers and a small set of outputs, so one part's output is another
   part's trigger (section 5). Today almost every relic has a trigger of its own, so nothing connects.
2. **The engine's output is measured.** That is the chain: every action you take is a link, and the plaque counts it.
3. **The output grows the engine.** A long chain earns more from the reward (section 7), so a good engine feeds itself.
4. **Every part has a state you can see.** A tactic is ready or spent. The row shows what your engine can still do
   this turn, and readying a spent tactic is the resource you build around (section 4).
5. **Relics are few and strong; tactics are many and small.** A relic changes how you play the whole descent, and you
   hold a handful. A tactic does one small thing when you set it up, and you hold twenty. The power of a kit is in how
   its tactics are arranged, not in any one of them. Narrow relics and flat payments are cut (section 9).
6. **The engine can stall.** A wrong guess against a hidden horror ends the run of go agains. Reading the board is
   what keeps the engine going, so Stratego stays at the centre.

## 3. Three layers, one job each

| Layer | Its job | Gives extra actions? |
| --- | --- | --- |
| **Pieces** | your army: ranks and their Stratego roles | no |
| **Relics** | always-on rules for the whole expedition: how clashes go, what you learn, how traps work, and **how your tactics behave** | **never** |
| **Tactics** | the engine's parts: maneuvers, tactical actions, go again | yes, all of them |
| **The occult** (abilities, mutations, rites, pacts, sanity) | the world of exceptions: power on one piece or for a price | yes, by their own limits |
| **Expeditions** | doctrine, signature, track, and a starting tactic | doctrines and signatures as today |

A relic may change a tactic (ready it, make it stronger, change what it triggers on) but never gives a maneuver or a
tactical action itself. That keeps the line clean and makes relics the engine's tuning parts (section 9.3).

## 4. Tactics

### 4.1 What a tactic is

A tactic is a card you keep for the descent, like a relic. Every tactic you hold is in your kit; there is no deck, no
hand and no draw. It shows in the HUD's row after your relics, as a token that is **lit when ready** and **dim when
spent**.

Every tactic prints four things:

- **Trigger:** "When ..." from the grammar (section 5), or **Play**: you press it (a number key) at any point in your turn.
- **Output:** a maneuver, a tactical action, or go again, and for whom ("another piece", "a lower rank", "a piece beside it").
- **How it readies:** **each turn** (the default; it readies as your turn begins) or **once a fight**.
- **Stack:** how copies add (`stack`, as relics and abilities declare it; docs/STACKING.md).

Example, the Relay Baton as a tactic: *When your 2, 3 or 4 takes a maneuver: another piece gets a maneuver. Readies
each turn.*

### 4.2 Ready and spent

- A ready tactic whose trigger happens fires. Its action joins the pending list, as extra actions do today, and the
  tactic is **spent**.
- **Declining keeps it ready.** Every extra may be declined (Z); a declined tactic stays lit for a better moment.
  Choosing when to spend is the skill.
- Several tactics on one trigger all fire, each spent, each declinable.
- Tactics ready as your turn begins. Go again is the same turn, so it does not ready them.
- **Copies are separate tokens**, each with its own state: two Relay Batons fire twice a turn.
- A rare few tactics print **each time** instead of readying ("each time a piece of yours moves, another that has not
  acted this turn may move"). They are bounded by the pieces that have not acted, and are legendary.

This is the one new limit, and it is a limit on a part, never on the turn. Readying is unlimited (pushes, relics),
which is where broken builds come from. The owner's "no caps" holds: nothing caps the turn, and the way to fire a
tactic again is something to build.

### 4.3 Pushing: sanity readies a tactic

On your turn you may **push**: spend sanity to ready a spent tactic. The price rises with each push in a turn: 1, then
2, then 3, and so on, and resets next turn. No push takes your last point (the rule for every priced action). Broken
minds cannot push, as with every priced action.

- Lucid: your first push each fight costs nothing.
- Shaken: pushes cost 1 less (never below 1). Desperation feeds the chain.
- The sanity accounts record it under its own class, `push` (docs/SANITY.md section 23).
- The Order's flood does not count pushes as still held; they are not rites.

This is how sanity runs through the engine: it is the fuel for one more turn of the crank. The Asylum lives low and
pushes cheap. The Order stays high and pushes free once a fight.

### 4.4 Only these ready a tactic

1. The start of your turn.
2. A push.
3. A relic that says so, on a trigger that runs out (a horror destroyed, "the first time each turn your chain reaches
   5").

**A tactic never readies another tactic.** That one rule makes loops impossible by construction. The loop guard
(docs/ACTION_ECONOMY.md 15.3) stays as the backstop.

### 4.5 What a tactic asks of you

Tactics are plentiful, so each one has to be worth planning for. Every tactic follows five rules:

1. **A small output.** One maneuver or one tactical action. Go again only behind a gamble (destroying a hidden horror)
   or a price.
2. **A condition that asks for set-up:** a rank, a position (beside, in a line, behind, within two squares), an order
   ("after an attack this turn"), or the chain's count. A tactic that fires on its own every turn is a bad tactic.
3. **An output that can meet another tactic's condition,** through the grammar (section 5). Sequencing the turn is the
   puzzle.
4. **Once a turn** (ready and spent, section 4.2). A tactic spent on a small moment is not ready for the big one,
   so the order you act in decides what fires.
5. **Rarity widens, it doesn't inflate.** Commons are narrow ("your 2, 3 or 4"); uncommons open a new trigger; rares
   connect two triggers or bend a condition; legendaries print "each time". A rare is not a common with bigger
   numbers.

Drafts, to show the kind of planning meant:

- *Pincer:* when a piece of yours takes a maneuver to a square beside a hidden horror another of yours already stands
  beside, it gets a tactical action.
- *Feint:* when an attack of yours draws back, a piece of yours beside that horror gets a tactical action.
- *Second Wave:* when your chain reaches 4, a piece that has not acted this turn gets a tactical action.
- *Relay:* when your 2, 3 or 4 takes a maneuver, another piece gets a maneuver.
- *Overrun:* when a piece of yours destroys a hidden horror by attacking, go again. (Rare.)
- *Hold Fast:* Play, if a piece of yours has not moved since your last turn: it gets a tactical action.

With Relay, Pincer and Second Wave in your kit, and your 5 already beside a hidden horror:

1. Your 3 takes a maneuver to the other side of that horror (link 1). Relay fires: another piece gets a maneuver.
   Pincer fires: the 3 gets a tactical action.
2. The 3 attacks the horror (link 2), and the other piece takes its maneuver (link 3).
3. Your turn's tactical action (link 4). Second Wave fires: a piece that has not acted gets a tactical action (link 5).

Step the 3 to a square no one flanks, and only Relay fires. Step a 2 first, and Relay is spent before the 3 moves.

### 4.6 What the horrors see

Tactics follow today's honesty rule for combo relics: a trigger that names a rank is yours alone (`seen: 'owner'`), so
a hidden 3 that sets off a tactic does not tell the horrors it is a 2, 3 or 4. The horrors never hold tactics.

## 5. The grammar

Every tactic's trigger comes from this list, and every output is one of three. New tactics use these words and no
others; a relic that changes a tactic names a trigger or an output from here.

| Triggers ("When ...") | Glossary words |
| --- | --- |
| **Play** | pressed from the row |
| a piece of yours **takes a maneuver** (a rank may be named) | maneuver |
| a piece of yours **attacks** | attack |
| a piece of yours **destroys a horror** by attacking; a **hidden** one; a **higher rank** (a striking 1 counts) | destroy, hidden, rank |
| an attack of yours **loses or draws back**; a piece of yours **falls** | fall, draw back |
| you **learn** a hidden horror | learn |
| your **chain reaches** n | chain, link |
| your **turn begins** | turn |
| a trap of yours **destroys** a horror | trap |

| Outputs | |
| --- | --- |
| **a maneuver** | a move that does not attack |
| **a tactical action** | a move, an attack, or an action |
| **go again** | your turn's two actions back, same turn (rules 1 and 2 above) |

The shape is what matters: maneuvers set off maneuver tactics, attacks set off kill tactics, kills set off go again,
and go again gives two more actions to set off the rest. The 18 combo relics already fit it almost exactly.

## 6. The chain

- **A link** is every maneuver and tactical action you take, from your turn's first. A plain turn is a chain of 2.
  Your signature (G) and an occult action are links too.
- **One action that moves many pieces is one link** (the Whistle, the Works' train, a rite that moves several). A
  march, where each piece steps in turn by your choice, counts each step.
- **A lost attack does not end your turn.** It just gives no go again, and the run usually ends there.
- **The chain lives in the fight's state** (`g.chain[side]`, `g.longestChain[side]`), not in the screen. Today the
  longest chain is the screen's alone (`ui.grat.best` in js/ui.js, saved in the browser) and counts rules that fired
  (a Supported attack +1 is a link today). It moves into the engine and counts actions, so the run, the bots, the
  tests and saves read one number.
- The plaque appears at 3 and keeps its amber at 4 and violet at 5 and more. The end card's "Longest chain" reads the
  engine's number.

## 7. Rewards

### 7.1 The screens

Tactics come from every win; relics come from masters.

| Fight | The screen | You take |
| --- | --- | --- |
| **Ordinary** | three tactics and a piece | **one**; a longest chain of **5 or more** in the fight, **two**; **8 or more**, **three** |
| **Elite** | three tactics a rarity up, and a piece | a tactic **and** the piece; a chain of 8 or more, a second tactic |
| **Master** | three relics (the master's table), three tactics a rarity up, and a piece | a relic, a tactic **and** the piece |

- Passing everything pays half the silver, as today.
- Whether you take one card or two is decided by your engine. A good engine grows faster, which is what building one
  should feel like. The thresholds (5 and 8) are first guesses; the playbot tunes them.
- This replaces the earlier proposal (silver at 5, a relic at 8, a rarity step at 12) and the ordinary-win alternation
  of docs/ARMY_PACE.md.
- Outside the screens, relics also come from the Antiquary (dear), events, the Dig's finds and the curio, as now
  (section 9.4).

### 7.2 The numbers

A descent is about 15 fights: six masters, and about nine ordinary fights and elites (docs/ROGUELIKE.md). With about
3 elites:

| | Tactics | Relics | Pieces offered |
| --- | ---: | ---: | ---: |
| Starting kit | 1 | 1 (the expedition's own) | |
| Ordinary wins (~6) | ~5 to 15 | 0 | 6 |
| Elites (~3) | 3 to 6 | 0 | 3 |
| Masters (6) | 6 | 6 | 6 |
| The Antiquary, events, finds | | ~1 to 3 | |
| **A descent** | **~15 to 28** | **~8 to 10** | 15 |

Relics fall from at most about 11 today (docs/REWARD_SIM.md) to about 8, and each is much stronger. Tactics are the
steady flow: one or more from every fight.

### 7.3 The piece card

A recruit while your roster is smaller than your field, and **training** (an ability for a piece of yours) once your
roster fills it. Abilities still give extra actions, so training feeds the engine too.

## 8. Where tactics come from

- **The reward screen** (section 7), with the expedition's affinity as relics have it.
- **A starting tactic** for each expedition (section 11).
- **The Reading Room** sells **forbidden tactics** for sanity: occult tactics, stronger, each use priced in sanity
  ("Play: go again. 4 sanity."). This is how tactics live in sanity's world without sanity becoming a general store.
- **Drill** at rest sites: once a visit, the night stays yours, as the Binding and the Workshop do. Upgrade one tactic
  a step: a maneuver becomes a tactical action, or a once-a-fight tactic readies each turn. Upgrading is how a kit
  becomes yours.
- **Not the trader**, at first. Silver buys pieces and relics; tactics are earned. Otherwise the Burglars' take would
  buy every engine. This can be revisited once tactics are measured.
- The Register: tactics are accessions like any card. A few are sealed behind deeds (docs/ACCESSIONS.md section 3);
  `ALL_ACCESSIONS_OPEN` deals them all.

## 9. Relics after the rework

### 9.1 What moves out

The 53 action relics become tactics, rewritten in the grammar. Several are the same shape with different ranks (the
Relay Baton and the Skirmishers' Side Drum; the Sabre Knot, the Cutler's Whetstone and the Domino Box), and those
merge into one tactic, or into a tactic and its upgrade. A save that holds one gets the matching tactic
(`Run.sanitize`, as the retired relics are paid back).

Information stays with relics. A Recon or a reveal is something you learn, not a move. The Spirit Trumpet stays a
relic.

### 9.2 The audit

Every remaining relic gets one of four verdicts in the Relic Lab (tools/relic-lab, docs/RELIC_LAB.md): **keep**,
**rework**, **merge**, **retire**. Its tests:

1. **Is it strong enough to build a descent around?** You hold about eight relics, so each one should change your
   plan. A relic you'd forget you hold fails.
2. Does it change how you play a fight or build your army? A flat payment does not.
3. Does it connect to something: a rank, a theme, a tactic, the chain?
4. Can it be said in one line of about 20 words?

A relic that fails test 1 has three ways out: it becomes a tactic (if it was a small conditional action), it merges
into a stronger relic with others of its kind, or it retires. **Relics have no commons.** The remaining relics are
uncommon, rare and legendary.

Claude proposes a verdict for every relic and the owner overrules any of them. The six silver and sanity relics kept
for the Burglars' and the Order's builds (docs/COMBOS.md section 5) are tested like the rest: each either grows into a
relic a Burglar or Order descent is built around, or merges. Retired relics are paid back on load, as
`C.RETIRED_RELICS` already does.

A descent sees about 25 relics offered (three at each master, the Antiquary, events), so a catalogue of **about 80 to
100** keeps every descent different. Today there are 332.

### 9.3 Relics worth building around

Two kinds. **Engine relics** change how tactics and the chain work. **Board relics** change Stratego's own rules for
your army. Both should be strong enough that taking one changes your next ten picks. Drafts:

Engine relics:
- *Your tactics that give a maneuver give a tactical action instead.*
- *Go again gives you three actions, not two.*
- *Your pushes cost 1 each, however many you make in a turn.*
- *Your tactics ready as your turn begins, and again when your chain reaches 5.*
- *A tactic's condition that names a rank also accepts the ranks either side of it (a 3 for a 2, 3 or 4).*
- *From link 5 of your chain, your attacks fight one rank higher; from link 10, two.*
- *When your chain reaches 8, every hidden horror beside your pieces is revealed.*
- *Your longest chain counts double for the reward.*

Board relics (the kind the catalogue already has at its best):
- *Every horror that attacks a piece of yours is revealed before the clash.*
- *Your pieces win tied attacks.*
- *Your striking 1 strikes first against a 6 as well as the 7.*
- The Spirit Trumpet, the Twin Glass, the Witch Bottle.

### 9.4 Where relics come from

- **Masters:** a choice of three, by the master's table, with its evolution card and legendary pity as today.
- **The Antiquary,** at its prices; **events;** **the curio.**
- **The Dig's finds,** as today. With relics rarer, the expedition that digs them up means more.
- **The Burglars' fence** still sells and steals them.
- **Not** ordinary wins or elites. Elites give rarer tactics instead.

## 10. The occult: the world of exceptions

Abilities, mutations, action rites and pacts keep giving extra actions, each by its own printed limits (the Second
Arm, Predatory Limbs, the Hour Without End, the Drawn Blade). They are links like any other. The rework touches them
only where they meet the engine:

- **Go again in the occult:** the Hour Without End becomes "Go again." The Second Arm becomes "Once a fight, after it
  wins an attack, go again, for 2 sanity." New go-again mutations and rites can follow (the Unending Night, Quickened
  Blood) as the chain designs proposed.
- **Pushes** (section 4.3) and **forbidden tactics** (section 8) are sanity's two new jobs.
- **Mind states** change pushes (Lucid: one free; Shaken: cheaper; Broken: none).

The occult overhaul's milestones stand as built.

## 11. Expeditions

The expeditions are not rebuilt. The chain is the shared engine every army feeds, as sanity is, and how much you build
around it is the player's choice. Each expedition keeps its doctrine, signature (G, Steel E) and track. Its signature
counts as a link. Each expedition gets **one starting tactic** in its own theme, so every army has an engine seed from
its first fight. Drafts:

| Expedition | Starting tactic (draft) |
| --- | --- |
| Grand Army | **Close Order:** when a piece of yours takes a maneuver to a square beside another of yours, another piece gets a maneuver. |
| Dig | **Into the Gallery:** when a piece of yours comes out of a tunnel, it gets a tactical action. |
| Burglars | **Slip Away:** when a piece of yours destroys a horror by attacking from behind, it gets a maneuver. |
| Order | **The Tide Returns:** when a piece of yours stands up again, it gets a maneuver. |
| Kennel | **Run Them Down:** when a dog of yours takes a maneuver, another dog gets a maneuver. |
| Asylum | **Orderlies:** when a horror becomes held down, the piece that held it gets a tactical action. |
| Works | **Full Steam:** when an engine at full steam destroys a horror by attacking, go again. Once a fight. |
| Watch | **Sound the Alarm:** when a trap of yours destroys a horror, a piece within two squares gets a tactical action. |

The draw leans each expedition toward tactics of its themes (affinity), so the Kennel's kit tends wide and the Grand
Army's tends down the ranks.

## 12. A turn, worked

The Grand Army on Floor III. Kit: Close Order, the Relay Baton (when your 2, 3 or 4 takes a maneuver: another piece
gets a maneuver), the Huntsman's Horn (when a piece of yours destroys a hidden horror by attacking: go again), the
Sabre Knot (when your 6 or 7 destroys a horror by attacking: a lower rank gets a tactical action). Relic: *from link 5
of your chain, your attacks fight one rank higher.* Sanity 30.

1. Maneuver: a 3 steps up (**link 1**). The Relay Baton fires: a 4 gets a maneuver (**link 2**). The Baton is spent.
2. Tactical action: the 6 attacks a hidden horror and destroys it, a 4 (**link 3**). The Horn fires: **go again**.
   The Sabre Knot fires: a 5 gets a tactical action and destroys a revealed 3 (**link 4**).
3. The Baton is spent, so first **push** for 1 sanity to ready it. The go again's maneuver: a 2 runs (**link 5**),
   and the Baton fires again: a 3 gets a maneuver (**link 6**).
4. The go again's tactical action: from link 5 your attacks fight one higher, so the 4 attacks a hidden horror you
   marked as a 4 and wins at 5 (**link 7**). The Horn is spent; the chain ends.

A chain of 7: after the fight, take two cards. A wrong read at step 2 would have ended the turn at link 3.

## 13. What changes in the code

| Where | What |
| --- | --- |
| `js/engine.js` | the chain (`g.chain`, `g.longestChain`), go again (the turn's two actions back without passing), tactics' ready state in the fight, `turnBegun` readying |
| `js/grants.js` | origin `'tactic'`; go again as a grant type |
| `js/tactics.js` (new) | each tactic's rule, ready and spent, the push |
| `js/combos.js` | the 18 combo relics' rules, held by tactics |
| `js/content.js` | `C.TACTICS` (name, rarity, trigger, output, readies, stack, icon, lore), the starting tactics, glossary and How to play |
| `js/run.js` | `run.tactics`, the reward screen, chain picks, the Reading Room's forbidden tactics, Drill, the save conversion |
| `js/ui.js`, `js/skin.js` | tactic tokens in the HUD row (ready and spent art), number keys, the reward screen, the plaque reading the engine |
| `tools/relic-lab` | a Tactics tab and the relic audit's verdicts |
| `tools/playbot`, `tools/power-audit.js` | the bot spends and pushes tactics; chain length recorded per fight, floor and expedition |
| `test/` | `tactics.test.js`, `chain.test.js`; stack, combos, two actions and reward economy tests updated |
| `docs/` | GLOSSARY (tactic, ready, spent, push, go again, link, chain), COMBOS, ACTION_ECONOMY, REWARD_ECONOMY, ARMY_PACE, RELIC_CATALOG; CLAUDE.md's standing rules |

The grant registry already names where every extra action comes from (`origin`), so the 53 relics' rules move to a
new holder rather than being rewritten from nothing.

## 14. Phases

Each phase ends with the game playable, tested and pushed to `main`, with no flag (the owner's rule).

| Phase | What | Done when |
| --- | --- | --- |
| **0. Decide** | the owner answers section 15 | this page updated with the answers |
| **1. The chain** | the chain and longest chain in the engine; go again as a rule; the plaque and end card read it; the playbot records it | a baseline: chain lengths per floor and expedition, before any tactic exists |
| **2. Tactics** | `C.TACTICS`, the kit, ready and spent, Play, push, the HUD row, save and load; the 18 combo relics become tactics; the eight starting tactics | a descent plays with tactics; the bots use them |
| **3. Rewards** | the piece, tactic and relic screen; chain picks; elites and masters all three; the ordinary-win alternation retired | the playbot's pace per floor matches section 7.2 |
| **4. The other action relics** | the remaining 35 become tactics (merged where they duplicate) | no relic gives an action; `C.ACTION_WEIGHT` retired |
| **5. The relic audit** | verdicts in the Relic Lab; retire and merge; the engine relics | every relic passes section 9.2's tests |
| **6. The occult** | forbidden tactics, mind states on pushes, Drill, the go-again rites and mutations | sanity's sweep shows pushes in use |
| **7. Balance** | Terrors, the Battle Laboratory, the power audit, How to play | win rates by floor within the targets |

Phases 1 to 3 are the core and come first. Between phases 2 and 4, some actions are tactics and some still relics.
The game stays whole throughout.

## 15. Decisions for the owner

Each has Claude's default. The first four shape everything else.

1. **Ready and spent.** Tactics are spent when they fire and ready as your turn begins, with "each time" tactics as
   the rare exception. *Default: yes.* Without it, tactics are piles of triggers, not an engine.
2. **Pushing with sanity,** at a price rising 1, 2, 3 a turn. *Default: yes,* with Lucid's free push and Shaken's
   cheaper ones.
3. **Rewards** (section 7.1): ordinary wins offer three tactics and a piece, take one (a chain of 5: two; 8: three);
   elites a tactic a rarity up and the piece; masters a relic, a tactic and the piece. Relics only from masters, the
   Antiquary, events and finds. *Default: as written.*
4. **Relics may change tactics** (ready them, strengthen them) but never give an action. *Default: yes.*
5. **The piece card:** a recruit, or training once your roster fills your field. *Default: yes.*
6. **Where tactics come from:** rewards, a starting tactic, forbidden tactics in the Reading Room, Drill at rest
   sites; not the trader. *Default: as listed.*
7. **The relic audit:** about 80 to 100 relics, no commons, each strong enough to build a descent around (section
   9.2). Claude proposes every verdict and the owner overrules. *Default: yes.*
8. **Information stays with relics** (Recon, reveals, the Spirit Trumpet). *Default: yes.*
9. **Signatures stay** (G) and count as a link; each expedition gets one starting tactic. *Default: yes.*

## 16. Risks, and how they will be measured

- **One-turn fights.** A big enough kit wins a fight in a turn. That's the late-run payoff, but on Floors I and II it
  would be a fault. Measure: the turn on which fights are won, by floor, from the playbot.
- **The snowball.** Chain picks let a strong engine grow faster. Measure: cards taken per floor, and the gap between
  the best and worst expedition. The thresholds (5 and 8) are the lever.
- **Long turns.** A 20-link turn is 20 choices and 20 beats. Declined tactics stay ready, so the player is never
  forced to play a link. Measure: the frame audit and the time a turn takes at Normal.
- **The Kennel and big fields.** More pieces make longer chains. Measure: longest chain by expedition; if needed, the
  thresholds rise with field size.
- **A big kit to read.** Twenty or more tactics, each with a condition, is a lot to hold in mind. Planning is the point,
  but the conditions must be quick to read: every tactic in the grammar's words, one line each, and its token lit or
  dim. Measure: how many of a kit's tactics fire per fight in the playbot; a tactic that rarely fires is too narrow.
- **Screen space.** Relics and tactics share one row, with no cap, and tactics will be most of it. Tokens only (text on
  hover and tap), copies on one token with a count, relics first and tactics after a divider, and the row wraps.
  Checked at 860 px tall and below.
- **Relics too strong.** A relic built to change a descent can also end one. The power audit
  (`tools/power-audit.js`) and the Battle Laboratory check each legendary against the floors it can come on.
- **Saves.** Every action relic in a saved descent maps to a tactic; tested by loading old saves.
