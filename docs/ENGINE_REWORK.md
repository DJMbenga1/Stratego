# The engine rework: relics, tactics and the chain (gameplan)

The owner, 9 Dec 2026: "I want this game to feel like building an engine, and with the amount of kind of unfun relics,
it's almost impossible at this point." And: tactics are a kit, in the same row as relics. Relics are, generally,
expedition-wide effects that shape how you play; tactics are the things that build the chain (extra maneuvers and
tactical actions). After every fight the player is offered a piece, a tactic and a relic and picks two (or one?);
elites and masters give all three, at a higher rarity. Tactics might be bought, or tied into sanity (to be worked out).
Action rites, mutations and abilities still give extra actions: sanity, rites and mutations are the world of
exceptions.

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
5. **Few strong parts beat many weak ones.** Each pick should change how you play. Narrow relics and flat payments are
   cut (section 9).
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

### 4.5 What the horrors see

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

### 7.1 The screen

After every won fight, three cards: **a piece, a tactic, a relic.**

- **An ordinary win:** take **one**. A longest chain of **5 or more** in that fight lets you take **two**, and **8 or
  more** all three.
- **An elite or a master:** all three, by the richer tables (`C.ECONOMY_ODDS.elite`, the master's). A longest chain of
  8 or more raises the tactic's rarity one step (if it can rise).
- Passing everything pays half the silver, as today.

This replaces the earlier proposal (silver at 5, a relic at 8, a rarity step at 12) and the ordinary-win alternation of
docs/ARMY_PACE.md. Whether you take one or two is decided by your engine. A good engine grows faster, which is what
building an engine should feel like. The playbot will tune the thresholds (5 and 8 are first guesses).

### 7.2 The numbers

A descent is about 15 fights: six masters, and about nine ordinary fights and elites (docs/ROGUELIKE.md). If about 3
are elites, the screens deal:

| | Cards taken in a descent |
| --- | ---: |
| Masters and elites (all three each) | ~27 |
| Ordinary wins, one each | ~6 |
| Ordinary wins with a chain of 5 or 8 | up to ~12 more |

So a descent ends with roughly 10 to 14 tactics, 8 to 12 relics, and the pieces you chose. Today it can take at most
about 11 relics (docs/REWARD_SIM.md) and gains pieces faster than it can field them (docs/ARMY_PACE.md).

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

1. Does it change how you play a fight or build your army? A flat payment does not.
2. Does it connect to something: a rank, a theme, a tactic, the chain?
3. Can it be said in one line of about 20 words?

Claude proposes a verdict for every relic and the owner overrules any of them. The six silver and sanity relics kept
for the Burglars' and the Order's builds (docs/COMBOS.md section 5) stay unless the owner says otherwise. Retired
relics are paid back on load, as `C.RETIRED_RELICS` already does.

There's no target count; the tests decide. A likely result is 150 to 180 relics, each of which changes something.

### 9.3 Engine relics (new)

About twenty relics that change how tactics and the chain work. They are the engine's tuning parts. Drafts:

- *The first tactic you spend each fight readies again.*
- *Your tactics that give a maneuver give a tactical action instead.*
- *The first time each turn your chain reaches 5, ready a spent tactic.*
- *From link 5 of your chain, your attacks fight one rank higher.*
- *Your first push each turn is free.*
- *Tactics that trigger on a kill also trigger when your attack draws back.*
- *When your chain reaches 6, recover 2 sanity.*
- *When your chain reaches 8, a hidden horror beside the piece that acted last is revealed.*
- *Your longest chain counts 2 more for the reward.*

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
3. **Rewards: take one, more for a long chain** (5: two, 8: three). Or a flat two of three. *Default: chain picks.*
4. **Relics may change tactics** (ready them, strengthen them) but never give an action. *Default: yes.*
5. **The piece card:** a recruit, or training once your roster fills your field. *Default: yes.*
6. **Where tactics come from:** rewards, a starting tactic, forbidden tactics in the Reading Room, Drill at rest
   sites; not the trader. *Default: as listed.*
7. **The relic audit:** Claude proposes every verdict and the owner overrules. *Default: yes,* with the six kept
   silver and sanity relics kept.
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
- **Screen space.** Relics and tactics share one row, with no cap. Tokens only (text on hover and tap), copies on one
  token with a count, and the row wraps. Checked at 860 px tall and below.
- **Saves.** Every action relic in a saved descent maps to a tactic; tested by loading old saves.
