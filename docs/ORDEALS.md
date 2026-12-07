# Ordeals: the masters' modifiers

> The owner's master modifiers ("Ordeals"), designed 2 December 2026; approved with both defaults (section 7). Line numbers refer to commit ba11ff1.
>
> **Status (2 December 2026): built.** Stage 1 of section 4.9 (the data and decks, the dealing on its own stream, saves version 7, every screen that shows an ordeal, the rank hook, the gate hook with its give-way and `ruled` facts, the honesty harness, and the owner's four), stages 2 and 3 (the rank and combat ordeals, then the movement and sight ordeals), and stage 4 (the Drowning Vault on `floodRows`, Turncoats, every deck complete, every asleep twist retired, the masters' texts rewritten, README's masters table with its Ordeals column) are built; of stage 5, the Terrors hook (`Run.ordealsAtTerror`: sealed at Terror 3, a second at Terror 5, the never-stack pairs kept by the deal; off until the Terrors pass gives a run `run.terror`), the bot kept working under every ordeal (a smoke fight under each), How to play's Ordeals section and the docs. Not built: the gauntlet, the bands and the tuning of `ease` (the owner playtests balance himself; `ease` keeps the first guesses). HANDOFF.md "Ordeals pass, ground stage", "rank stage" and "board stage" say how, and what was decided there.

A design for the owner's request of 1 December 2026: masters should have modifiers like Balatro's boss blinds. It was written against the game as it stood on 1 December 2026 (`js/content.js` `BOSSES`, `BOSS_POOL`, `twistRules`, the wakes; `js/rules.js`; `js/engine.js`; `js/run.js` `masterPlan`; `docs/VARIETY.md`; `docs/ROGUELIKE.md`; `HANDOFF.md`). It curates 57 candidates from four brainstorms into 26, and stages the build. A skeptic's review on the same day cut three, reworked four and fixed the rest (section 6).

In the game a master's modifier is called its **Ordeal**. The code calls it `ordeal` (`C.ORDEALS`, `run.ordeals`, `s.ordeal`).

---

## 1. Goals

### 1.1 What the owner asked for
> "But bosses should have modifiers like balatro. Some ideas: one boss randomly freezes a selected rank every turn. For example, turn 1 it freezes all your rank 6s. Then turn 2 it freezes your rank 4s. Etc etc. another boss could flip all your ranks, so all your rank 7s become rank 1s, all your rank 2s become rank 6s, etc. this would cause players stacking rank 7s to become in trouble. These are the kind of boss modifiers that make the game fun but hard. Think of more on top of these."

What that asks for, read closely:
1. **A rule that bends the fight for the master's whole fight**, as a Balatro boss blind bends every hand of its round. Not a periodic reveal, which is most of what the masters' twists do today.
2. **It punishes a build.** "Players stacking rank 7s become in trouble." Every ordeal here names the build it punishes and the build that answers it. A player who reads the ordeal and rebuilds wins; one who brings the same army every time meets the wall.
3. **Fun but hard.** Each ordeal makes a new puzzle out of the same pieces. None is a flat number, and none is a sure loss for any army that prepares.
4. **More on top of these.** The owner's two are in (The Frost and The Looking-Glass), each with a Floor VI showdown form (The Pinning and The Turning Glass), and 22 more.

### 1.2 What Balatro does, and what we take from it
| Balatro | Here |
|---|---|
| Each ante ends with a boss blind whose one rule is shown before you reach it | Each floor ends with a master whose ordeal is printed on the floor card from the floor's first room |
| You prepare by buying jokers, tarot and planets before the blind | You prepare across the floor (recruits, Drill, the trader, Dismiss at a rest) and above all at the **lineup step**, after seeing the master, where you choose which 13 pieces take the field |
| Most bosses punish a build (debuff a suit, face cards, the most played hand) | Most ordeals punish a shape of army (a stacked rank, top-heavy officers, a trap wall, one carry piece, a hoarded bench, stacked abilities) |
| A boss is drawn at random from a pool, so you do not meet every boss every run | A master is one of two per floor (as now) and its ordeal is one of its deck of two or three, dealt with the descent |
| Showdown bosses at ante 8 are harsher | The Floor VI masters draw from six showdown ordeals |
| Ascension stakes make bosses harsher | Terrors 1 to 5 (designed separately) take a hook: harsher forms, a second ordeal, sealed ordeals, ordeals in elite rooms (section 2.6) |

### 1.3 The standing rules every ordeal keeps
- **The horrors never cheat.** An ordeal reads only public state, or the owner's own pieces on the owner's own side. Whatever an ordeal lets the horrors learn, it turns face up for the player too, or writes as a fact the player can see the horrors hold. The bag a random draw comes from lives in the fight's seeded rule dice (`s.ruleRng`), never in a view.
- **Pencil marks never lie.** A mark may loosen; it never excludes the truth. Every new fact names its ordeal as its reason, on the piece's card.
- **No marker tells.** A marker that would say what a hidden piece is (rime on a frozen piece, drips on a trap, a crown, weight pips) is drawn only in its owner's view; a marker on a horror is drawn only once the horror is shown.
- **Learn mainly by attacking.** No ordeal makes attacking the worse way to learn. Four candidates that did were dropped (section 3.29).
- **Abilities become public once a fight reveals the piece**, as now.
- **No caps.** Ordeals punish stacking; they never forbid it. A player who stacks seven 7s may still win.
- **Pieces are called by their role**, and the ranks run 7 to 1.
- **Every rank keeps its Stratego job** unless an ordeal's printed line says otherwise (only The Brand takes jobs away, and says so).
- **One printed line**, generated from the same data that runs the rule (VARIETY principle 3).

### 1.4 What happens to the doctrines, the twists and the wakes
| Layer today | Decision | Why |
|---|---|---|
| **Doctrine** (the master's horrors fight by a rule of their own: `formation`, `captainTies`, `tiesWin`...) | **Keep, unchanged.** | It is the horrors' own way of fighting, short, passive and well taught (✦ in their column). An ordeal bends your side or the fight; a doctrine is how its host fights. The two do different jobs, and each deck below was chosen so that its ordeals sit well beside the master's doctrine. |
| **Asleep twists** (mend, vigil, shuffle, lamp, follow every nth turn before the master wakes) | **Replace with the ordeal.** The ordeal takes the asleep twist's place in the box and in the fight. | The box would otherwise carry four rules. The asleep twists are mostly reveals, which a one-ply AI barely uses (VARIETY, "Where we are"), and they measured as weak. A Balatro boss has one rule that is on from the first hand; the ordeal is that rule. |
| **The Climber's timer** (`{kind:'timer'}`, 40 turns) | **Keep.** It is a condition of the fight, not a twist. Its deck avoids a second clock. | It is the Climber. |
| **Wakes** (trigger, burst at once, awake twists) | **Keep, unchanged.** The box line drops its "Asleep:" half (nothing runs asleep but the ordeal) and reads "Wakes when...: at once...; then...". | Built, tested, and what gives a master fight its turn. The bot found the wakes fire in about half of master fights and move no master by more than 7 points, so the ordeal, not the wake, is where the difficulty goes. |
| **The Moth-Mother's lamp** (her only twist; she has no wake) | **Retire.** One of her ordeals, Candles for the Dead, keeps her lamp in another form. | She keeps one rule plus her doctrine, as every master now does. |

So a master's box reads, in order: **its ordeal** (the headline, with its plaque), **its doctrine**, **its wake**. Three short lines, the first the one that matters most.

Transitional rule while the stages are built: a master whose deck has no built ordeal keeps its old asleep twist, so every stage ships a whole game.

---

## 2. Structure

### 2.1 The pool and the decks
- `C.ORDEALS` holds 26 ordeals.
- Each master gets `BOSSES[id].deck`: two or three ordeal ids that suit it and its doctrine.
- An ordeal may sit in more than one deck. The owner's flip is in two decks (the Follower and the Unpicker), so a descent is likely to meet one of the owner's two ideas: on Floor III each master holds one of them, so every descent that reaches Floor III has an even chance of meeting the Frost or the Looking-Glass there.
- A floor's pool is the union of its two masters' decks. It is used only by the Terrors hooks (section 2.6).

| Floor | Master (doctrine) | Deck |
|---|---|---|
| I | The Tall Curator (formation; walled) | Out of Place, Weary Feet |
| I | The Watchman (two draw-backs) | Old Habits, The Brand |
| II | The Restorer (its 6s win ties) | The First Stitch, Skin for Skin |
| II | The Lodger (its Listeners draw back twice; walled) | The Glutton, Moving Day |
| III | The Vigil (its 1s kill your 6s attacking) | **The Frost**, Wet Powder |
| III | The Follower (its 3s draw back once) | **The Looking-Glass**, No Retreat |
| IV | The Mourner (wins every tie; grief) | Close Quarters, The Pretender |
| IV | The Unpicker (its 7 wins ties) | **The Looking-Glass**, The Heavy Coat, The Undertow |
| V | The Climber (Walking Engine; 40 turns) | The Ebb, Turncoats |
| V | The Moth-Mother (Moth pack) | The Lesser Hand, Candles for the Dead |
| VI | The Sleeper (your doctrine; copies your party) | **The Turning Glass**, Family Likeness, Seen Is Spent |
| VI | The Mare (its 6s and 7s win ties; grief; copies) | **The Pinning**, The Rider, The Drowning Vault |

### 2.2 Dealing
- `newRun` deals `run.bosses` as now, then `run.ordeals = { act: { id, rank? } }`: one id from each dealt master's deck, uniform, never one already dealt to an earlier floor of the same descent (The Looking-Glass sits in two decks; a descent that meets both the Follower and the Unpicker meets it at most once, and the Unpicker then deals from its other two).
- The dice are a stream of their own: `makeRng(hash(run.rngState0, 'ordeals'))`. Dealing does not move the map's or the fights' dice, so a seed's map and rooms stay what they were.
- The Brand's rank is dealt at the same time (`rank`: 7 to 1, or `'mine'`), so it can be printed from the floor's first room.
- Exclusions (`C.ORDEAL_EXCLUDE`) are checked when a second ordeal is drawn (2.6). Base dealing draws one, so none applies.

### 2.3 Shown before you reach it
The point of Balatro's boss blind is that you see it coming. An ordeal is printed:
- **On the floor card** as the floor begins: "Its master: The Vigil. Ordeal: The Frost. Each turn one rank of yours is frozen..." (`ui.js` ~917, from `Run.masterRules`).
- **In the master's box on the map**, from the floor's first room (`ui.js` ~932): plaque, ordeal, doctrine, wake.
- **At the lineup step** of the master's fight, at the top, with what it does to each piece shown on the piece (chalk "fights as" numbers, the Brand's stamp, Turncoats' "would turn" list, the Heavy Coat's weights, Turncoats' list), and the host list updating as the lineup changes.
- **In the fight bar** as its last row, with its live state ("Frozen: your 6s. Next: your 4s.").
- **In Rules in force** (T), under the horrors' rules, first.
- **In the coach**, once per ordeal, the first time a fight with it begins; and **in How to play**, a section "Masters and their ordeals" listing all 26 by floor.
- **Under a gate ordeal** (The Frost, The Pinning, Weary Feet, No Retreat, The Undertow, The Rider), Rules in force adds one line: "If this leaves you no move, it gives way for that move, and the horrors learn which of your pieces could not move." (D-lapse.)

A run-level ordeal (Turncoats, Old Habits, The Brand) also prints what it would do now, from the floor's first room: "Would turn: your Colonel (7), your Captain (6), your Hussar (5)".

### 2.4 Showdown (Floor VI)
- The Floor VI masters draw only from the six showdown ordeals, all weight 3: The Turning Glass, Family Likeness, Seen Is Spent (the Sleeper); The Pinning, The Rider, The Drowning Vault (the Mare).
- Two of them are the owner's two taken further: the freeze takes two ranks a turn (The Pinning), and the flip turns over and back every five turns (The Turning Glass).
- Floor VI's masters already copy your lineup, so the showdowns are about position, tempo and what is known, not about the host's size.

### 2.5 Difficulty weight and the host
Every ordeal has a `weight` of 1 (light), 2 (medium) or 3 (heavy). Dealing ignores weight: the decks were made with their floors in mind (Floor I holds 1s and 2s, Floors II to V mostly 2s, with a light Wet Powder on III and the Looking-Glass's 3 on III and IV, and Floor VI only 3s). The weight is the band the bot tunes to (4.8).
- Today's masters are already hard for the bot (HANDOFF.md, variety bot stage: 3% to 83% at the reduced settings against a standard party; most losses at the turn limit). An ordeal on top of that would push some masters to near-certain loss.
- So each ordeal carries `ease`: strength points taken off the master's host budget H (`Run.budget`) in that fight. It starts at `weight` (1, 2 or 3 points) and is tuned by the bot (section 4.6) until the ordeal sits in its band. Floor VI copies your lineup and has no budget: there `ease` removes the copy's "plus one" or "plus two" pieces first, then nothing.
- `ease` is never shown. The host the lineup meets is shown, as now.

### 2.6 The Terrors hook (to be agreed with the Terrors design)
Terrors 1 to 5 are being designed separately. The ordeal system offers four hooks and does not choose the levels:
1. **Harsh forms.** Every ordeal has `harsh` parameters (each entry in section 3 names its harsh form). `ordealsFor(run, act)` returns them when the Terror says so.
2. **A second ordeal.** The master brings a second ordeal from its own deck; if its deck holds none that may stand with the first, it draws from its floor's pool. Both lines print.
3. **The sealed letter.** The second ordeal is one of two printed candidates, only one real, opened on the master's 6th turn or the first time either would act. Only ordeals with a firing moment may be sealed (The First Stitch, The Glutton, Skin for Skin, Candles for the Dead, Family Likeness, Moving Day). Until it opens, the pencil marks run under the looser of the two.
4. **Ordeals in elite rooms.** An elite carries a weight 1 or 2 ordeal from its floor's pool, in its light form.

A suggestion for the Terrors designer, not a decision: T1 ordeals in elites from Floor II; T2 harsh forms on Floors I to III; T3 harsh forms everywhere; T4 a second ordeal on Floors IV to VI; T5 the second ordeal sealed, and Floor VI's master brings its whole deck of three.

**Exclusions** (`C.ORDEAL_EXCLUDE`, for the second draw): never two from the group `rankBend` (The Looking-Glass, The Turning Glass, The Brand, The Pretender, The Heavy Coat, Skin for Skin, The Ebb, The Glutton, Out of Place); never two from the group `gate` (The Frost, The Pinning, Weary Feet, No Retreat, The Undertow, The Rider), so that two gates never meet in one lapse; never The Brand on your 3s or your traps with a walled master (the Tall Curator, the Lodger), which would leave its Volume behind a wall nothing of yours can clear; never Family Likeness with Seen Is Spent (one shown officer would bring its whole rank to the toll). A master that brings its whole deck (a hook the Terrors may take) brings these pairs, and its gates, together: they are measured as a set. Depth 3's "twists come a turn sooner" brings every ordeal with an `every` a turn sooner too.

---

## 3. The ordeals

### 3.1 Conventions every ordeal keeps unless its entry says otherwise
Each entry's **Edges** line answers every item below; "as D" means it keeps the default.
- **D-rank (the fighting rank).** Several ordeals change the rank a piece fights at. `Engine.rankOf(s, p)` gives it: the printed rank, passed through each held ordeal's `rank(s, p, r)`. Combat compares fighting ranks. Ranks never fall below 1 and have no upper limit. **Jobs stay with the kind:** the 3 clears traps, a runner flies, a seer draws back, the martyr drags its killer down, a Grudge piece takes its killer. **The strike** (a 1 of the assassin kind, or a Giant-killer, attacking first) destroys a piece fighting at 7 or more; today that is exactly the 7, so nothing changes until a rank is bent. Kind-named rules stay with the kind: doctrine ties (`captainTies`, `warlordTies`), the Works' Walking Engine (`engineFive`), the Vigil's Whisperers against your "6s" (`assassinKillsCaptain`, by kind). Ironclad compares fighting ranks. A bend is computed only from public facts, so every view gives the same number for a piece it can name; the one exception is The Heavy Coat (3.17), which reads abilities, and a view knows those only once a fight has shown the piece.
- **D-traps.** Traps and the Volume have no rank. No ordeal freezes, brands, ranks or moves them unless its entry says so.
- **D-1v7.** As D-rank's strike.
- **D-ties.** A tie is equal fighting ranks; tie-winners work as today.
- **D-disguises.** A face is read at its kind's fighting rank under the public facts. A move the face's kind cannot make breaks the mask, gated moves included (a face of a frozen rank that moves breaks); the Burglars' `masksHold` keeps it, as it keeps a face through a long move today, and the fact the move taught is then movement evidence (section 4.3), relaxed before faces.
- **D-trades.** A trade or feint (Sleight, the Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise, the Thimblerigger’s Cups) and a master's shuffle move the identity: kind, unit, abilities, withdrawals. Marks on the token stay with the token and stay public (moved, fought, ebb, struck, rested), as `moved` does today. A mark an entry calls **binding** (fed, skinned) bars the piece from every trade, feint and shuffle.
- **D-Forward!.** Each move of a turn with extra moves (Forward!, the Hobnailed Boots, the Fallen Officer’s Sword) is checked under the ordeal on its own.
- **D-Steel.** Steel draws back a losing attack (never a trade) and is spent on the turn's first attack whatever the result.
- **D-Eyes.** The Eyes look after every move, as now. An Eye's reveal is not a fight.
- **D-tide.** There is no tide in a master's fight (`Run`: `tide: f.kind === 'boss' ? 0 : ...`). Nothing changes.
- **D-limit.** The turn limit is 60 (the Climber 40). Turns lost to a gate count. The share at the limit is by kind (`Engine.STRENGTH`), never by fighting rank.
- **D-wakes.** Wake triggers, bursts and awake twists are unchanged. A fall an ordeal causes counts as a fall.
- **D-lapse.** A movement gate never leaves a side with no move. If the gates leave none, they give way for that move, the log says so to both sides, and a fight never ends "stuck" because of an ordeal. **Giving way is itself a fact**, because it is decided on the true pieces: it tells the other side that no piece the gates held back could have made an allowed move. So it is written down: for every hidden piece of the gated side, Deduce keeps only the kinds that would have had no allowed move from that square under the gates (a trap, the Lullaby, a mover the gate held, or one boxed in), as `ruled` evidence with the ordeal as its reason, shown on the piece's card for the player ("The frost gave way: the horrors know this piece could not move"). A gate may be decided only on public facts plus the gated side's own pieces; the other side learns what the decision shows, never more. The Frost and The Pinning never freeze your last rank with a living mover (a public count), so they give way only when the free pieces are boxed in.
- **D-unreadable.** Against the Asylum (`unreadable`) the horrors take no movement evidence, the ordeals' included.
- **D-seen.** An ordeal's state is public unless its entry says otherwise: `s.ordeal` and its memo are in `VIEW_TOP`. A random draw's bag lives in `s.ruleRng` and is in no view.
- **D-moved.** Only a piece that moves itself is marked `moved`. A piece an ordeal moves (Moving Day, the Drowning Vault's float) is not, so `moved` keeps meaning "a mover, or a walking trap's bluff".
- **D-art.** Every ordeal has a 16×16 plaque in `js/skin.js` (`--sk-ord-<id>`): violet enamel in a brass rim, because it is the horrors' doing, lit from the top left, 2 CSS pixels to a pixel, no glow. Markers on tokens are 6 to 10 art pixels in a token's corner, drawn from the palette's ramps. A "chalk numeral" is the fighting rank in bone-white pixel digits (Jersey 10's 3×5 digit shapes redrawn as art) below the token's brass rank plaque; it appears only where the fighting rank differs from the printed one.

### 3.2 The list
| # | Ordeal | Printed line | Master(s) | Weight |
|---|---|---|---|---|
| 1 | Out of Place | Your pieces fight one rank lower on its two back rows, never below 1. | Tall Curator | 2 |
| 2 | Weary Feet | A piece of yours that moved on your last turn cannot move on this one, unless nothing else of yours can. | Tall Curator | 1 |
| 3 | Old Habits | A piece of yours set where a piece of the same rank (or a trap, or your Lullaby) stood at the start of your last fight starts this fight face up. | Watchman | 1 |
| 4 | The Brand | Your [6s] are misfiled: they fight as 1s, and lose their abilities and their rank's work. | Watchman | 2 |
| 5 | The First Stitch | Each of its 5s, 6s and 7s is stitched once: the first fight that would destroy it leaves it standing, shown. What happens to your piece is unchanged. | Restorer | 2 |
| 6 | Skin for Skin | A mover of yours that destroys one of its movers takes that mover's rank for the rest of the fight. | Restorer | 2 |
| 7 | The Glutton | Each of its movers that destroys a piece of yours fights one rank higher for the rest of the fight. | Lodger | 2 |
| 8 | Moving Day | Every 4th turn, before your move, the horrors swap two pieces of yours that stand side by side. | Lodger | 2 |
| 9 | **The Frost** | Each turn one rank of yours is frozen and cannot move (never your last); the next rank to freeze is shown a turn ahead. | Vigil | 2 |
| 10 | Wet Powder | Your traps stop only horrors of rank 4 or lower; a 5, 6 or 7 that attacks one clears it, as a 3 does. | Vigil | 1 |
| 11 | **The Looking-Glass** | Your ranks fight upside down: 7 as 1, 6 as 2, 5 as 3, 3 as 5, 2 as 6, 1 as 7. Each keeps its work. | Follower, Unpicker | 3 |
| 12 | No Retreat | Your pieces may not move toward your own back row: forward and sideways only. | Follower | 2 |
| 13 | Close Quarters | When two pieces one rank apart fight (a 5 and a 4), both fall. A 1's strike and Ironclad still hold. | Mourner | 2 |
| 14 | The Pretender | Your highest rank on the board fights as 1; when the last of it falls, the next rank down takes the crown. | Mourner | 2 |
| 15 | The Heavy Coat | Each piece of yours fights one rank lower for every ability it holds (curses aside), never below 1. | Unpicker | 2 |
| 16 | The Undertow | While a piece of yours that has moved stands beside a horror, your move must be an attack, by any piece of yours. | Unpicker | 2 |
| 17 | The Ebb | Every 8th turn, each mover of yours that has not yet fought sinks one rank, never below 1. | Climber | 2 |
| 18 | Turncoats | Your three strongest benched pieces fight for the horrors, without their abilities. | Climber | 2 |
| 19 | The Lesser Hand | A piece that attacks one four or more ranks above it wins: a 3 takes a 7, a 2 a 6, a 1 a 5. Ironclad still holds. | Moth-Mother | 2 |
| 20 | Candles for the Dead | Where a horror falls she sets a candle that burns all fight: a piece of yours on or beside it is revealed. | Moth-Mother | 2 |
| 21 | **The Turning Glass** | On turns 6 to 10, 16 to 20, 26 to 30 and so on, your ranks fight upside down (7 as 1, 1 as 7); between, as printed. | Sleeper | 3 |
| 22 | Family Likeness | When a piece of yours is shown, every piece of yours of the same rank is shown with it. | Sleeper | 3 |
| 23 | Seen Is Spent | Every 6th turn, your highest-ranked face-up piece of rank 5 or more falls (among equals, the one farthest forward). | Sleeper | 3 |
| 24 | **The Pinning** | Each turn two ranks of yours are pinned and cannot move (never your last); the next two are shown a turn ahead. | Mare | 3 |
| 25 | The Rider | Every 3rd turn the horrors choose which of your moved pieces must move; you choose where. | Mare | 3 |
| 26 | The Drowning Vault | At turns 20 and 40 the sea takes both back rows: what stands there drowns, and each Volume floats a row forward, shown. | Mare | 3 |

Lines name the player's pieces by the party's own words where a rank is named ("Your Captains (6) are misfiled"), as `doctrineLines` does with `plural('player', t)`.

---

### 3.3 Out of Place (Tall Curator; weight 2)
**Line.** Your pieces fight one rank lower on its two back rows, never below 1.

**Rules.** Rank hook on your movers: `r - 1` when the fight's square is in the horrors' deploy rows (rows 0 and 1). The fight's square is the defender's square, where the attack lands, so your piece attacking into its rows fights lower, and one of its pieces that comes out and attacks yours on open ground meets you at full rank. Squares are public, and `fightOpts` already carries `defAt`, so the engine, the odds on screen, the AI and Deduce all read the same number.

**Edges.** Traps: its Counterfeits have no rank; your 3 still clears them (the work stays with the kind). Volume: a capture is not a fight of ranks. 1v7: the strike is the 1's work and holds (a 1 at 1 still strikes the Cyclops in its rows). Ties: at the lowered rank, so in its rows your 6 meets its 5 as an equal, and the Curator's formation (its pieces win ties beside a friend) wins it. Disguises, trades: as D. Forward!: each fight is read at its own square. Steel: as D. Eyes, tide: as D. Limit: by kind. Wakes: as D. Ironclad compares fighting ranks.

**Seen.** For both sides, the horrors' two back rows carry a faint slate hatching along their outer edge; the odds on a details card say "fights as 5 here". The plaque is a shelf-mark card with its number struck through.

**Honest.** The rule and the squares are public.

**AI.** Through `outcome`: it keeps its pieces home and lets you come to it.

**Counterplay.** Draw its pieces out and fight them on open ground; send each 3 to the wall with a guard one rank stronger than you otherwise would; a 1's strike is unchanged. It punishes the spear: one strong piece driven deep at the Volume.

**Harsh form.** Two ranks lower.

### 3.4 Weary Feet (Tall Curator; weight 1)
**Line.** A piece of yours that moved on your last turn cannot move on this one, unless nothing else of yours can.

**Rules.** A movement gate on your pieces: a piece whose id is in `s.rested.player` may not move. `s.rested.player` is set at the end of each of your turns from `s.movedThisTurn.player`: every piece that moved, attacked or drew back. Lapse as D.

**Edges.** Traps: a Chalk or Creeping trap that stepped rests too. Volume: never moves. 1v7: a 1 that has just moved cannot strike next turn. Ties: none. Disguises: no effect (rest is by token, public). Trades: rest marks stay on the token; a trade between a rested and an unrested piece moves identities, not marks. Forward!: both pieces of a Forward! rest next turn; the piece that moved twice under the Hobnailed Boots rests. Steel: as D. Eyes, tide: as D. Limit: as D. Wakes: as D. A raised piece enters unrested; the Walking Engine's own rest stacks with it.

**Seen.** A rested piece of yours wears a small iron hourglass in its lower right corner; both sides see it (it is public).

**Honest.** The horrors learn nothing they did not see move. No new facts, except a give-way's (D-lapse): if only your rested pieces could move, the horrors learn which of your hidden pieces could not step.

**AI.** Their threat model runs `movesFor` on their view, where the gate reads public ids, so they know your rested piece cannot run: a revealed piece of yours that has just attacked is a free target, and the one-ply AI takes it.

**Counterplay.** Pairs: strike with one piece while another covers. Leave a fresh runner or Fleet piece to answer raids. Attack from squares the reply cannot reach.

**Harsh form.** A piece rests after moving in either of your last two turns.

### 3.5 Old Habits (Watchman; weight 1)
**Line.** A piece of yours set where a piece of the same rank (or a trap, or your Lullaby) stood at the start of your last fight starts this fight face up.

**Rules.** `run.lastSetup` is recorded as each fight leaves deployment: `[{ r, c, rank | kind }]` for your pieces. In the master's fight a `fightStart` rule reveals, with cause `'start'`, every piece of yours standing on a recorded square that held the same printed rank (movers) or the same kind (traps, the Lullaby). Both 2s count as rank 2; both 1s as rank 1. A square is compared only if it is in your deploy rows in both layouts.

**Edges.** Traps: compared by kind. Volume: your Lullaby is compared too: that is the bite (the same back corner). 1v7: none. Ties: none. Disguises: the deploy screen will not put a disguise on a piece standing on a matching square (the button says why); Two-faced's free face is not put on it. Trades: none at the start. Forward!, Steel: none. Eyes: they look after the start reveals, as now. Tide: as D. Limit: none. Wakes: the Watchman's wake (turn 20) as now. Shaken and depth 5's two known pieces are drawn after Old Habits, from what is still hidden.

**Seen.** In deployment, each remembered square carries a faint bone-coloured ghost of the rank numeral (or a trap or book glyph) that stood there. You saw your own last setup, so this tells you nothing new. The auto-place button avoids matching squares.

**Honest.** The horrors are never given your old layout. They learn only the pieces shown, which you see face up before the first move.

**AI.** Nothing new: the shown pieces are ordinary start reveals.

**Counterplay.** Vary the setup; a different rank on a remembered square costs nothing.

**Harsh form.** The same rank on the same square in any of your last three fights.

### 3.6 The Brand (Watchman; weight 2)
**Line.** Your [rank] are misfiled: they fight as 1s, and lose their abilities and their rank's work. (For traps: "Your traps are misfiled: a piece that attacks one clears it.")

**Rules.** The branded rank is dealt with the descent (one of 7, 6, 5, 4, 3, 2, 1 or traps) and printed from Floor I's first room. In the fight, `s.mods.player.brand = rank`:
- a branded mover fights at 1 (rank hook);
- it loses its work: a branded 3 does not clear traps, a branded runner steps one square, a branded seer has no draw-back, a branded 1 neither strikes nor drags its killer down;
- its abilities are dropped from `fightQuirks`, `movesFor` and `withdrawSources` for the fight;
- a branded trap gives `'attacker'` to any attacker.

**Edges.** Traps: as above if traps are branded. Volume: never branded. 1v7: a branded 7 fights as 1, so a Whisperer does not strike it; a Whisperer attacking it ties, and both fall. A branded 1 has no strike. Ties: at 1. Disguises: a face of the branded rank is read as a 1 that cannot do its work; a branded runner cannot run, whatever face it wears. Trades: the brand follows the kind. Forward!, Steel, the Lantern: as D (they are your doctrine and relics, not abilities). Eyes, tide: as D. Limit: the share is by kind, so a branded 7 still weighs 5. Wakes: as D. Host: branded pieces are priced as 1s (`pricesAs`), so fielding them as fodder does not grow the host.

**Seen.** A violet "misfiled" stamp across the token's rank plaque (a crossed catalogue card, 8×6 art pixels) and the chalk numeral 1. The army column's row for that rank is stamped too.

**Honest.** Public from the floor's first room. `stepReach` reads the brand from the mods, so on any view a branded runner's reach is one square, and a long move rules a branded runner out.

**AI.** The horrors' estimates go through `outcome` with the rank hook, so they attack candidates of the branded rank freely.

**Counterplay.** Plan the floor: retrain or promote out of the rank, recruit a replacement (Forgery-sense on a 4 if the 3s are branded), and bench the branded pieces. If traps are branded, field none and guard the Lullaby with movers.

**Harsh form.** Two ranks branded.

### 3.7 The First Stitch (Restorer; weight 2)
**Line.** Each of its 5s, 6s and 7s is stitched once: the first fight that would destroy it leaves it standing, shown. What happens to your piece is unchanged.

**Rules.** A combat stage `stitch`, last in `decide` (after `salt`). `fightOpts` sets `attStitch` or `defStitch` when the holder's piece in the fight is a mover of printed rank 5 to 7 whose token is not `struck`. If the result would destroy that piece, it is spared and its token is marked `struck`:
- it defends and would fall (`attacker`): the result is `held`: nothing falls and your attacker stays on its square, as after a draw-back;
- it defends and both would fall (`both`: a tie, a martyr's or a Grudge piece's revenge): the result is `defender`: your piece falls, it stands;
- it attacks and would fall (`defender`, a trap of yours included): `held`: it stays on its square;
- it attacks and both would fall: `attacker`: your piece falls and it takes the square.
Because the stitch is a stage of `decide`, the engine, the odds on screen, the AI and Deduce agree. Each piece is stitched at most once in the fight: a mended horror comes back `struck`.

**Edges.** Traps: its traps are never stitched; a trap of yours that would destroy an unstruck officer stitches it. Volume: never. 1v7: your 1's strike on an unstruck Cyclops is stitched: the Cyclops stands, shown, and your 1 stands revealed beside it; the kill needs a second blow. Ties: as above. Disguises: horrors hold none. Trades: `struck` stays on the token. Forward!: the second move may finish it. Steel and draw-backs: they save a losing attacker as now; a stitch is not a loss for your piece, so Steel is spent on it and saves nothing. Eyes, tide: as D. Limit: as D. Wakes: the Restorer wakes when its Cyclops falls, which now takes two winning fights.

**Seen.** A struck horror wears a cut violet thread (a 3-pixel broken cross-stitch) at its token's edge. Only a struck horror carries the mark, and a struck horror has been shown by its fight, so no marker ever sits on a hidden horror (an "unstruck" mark there would tell its rank).

**Honest.** Only a fight strikes a piece, and a fight shows both, so which horrors are struck is public.

**AI.** Through `outcome`: its unstruck officers stand bolder.

**Counterplay.** Plan two blows for each officer: Forward!, a pair of attackers, or a piece that wins, holds, and stands its ground beside the shown, struck officer. Do not spend ties, martyrs or traps on an unstruck officer: your piece falls and theirs stands. Bring a second 1 for the Cyclops, or a 1 and a guard. It punishes the one-hammer army that kills each officer with a single blow.

**Harsh form.** Every mover of its host is stitched.

### 3.8 Skin for Skin (Restorer; weight 2)
**Line.** A mover of yours that destroys one of its movers takes that mover's rank for the rest of the fight.

**Rules.** On `killed`, when a piece of yours survives a fight that destroyed a horror mover, `memo.player.skin[id] = that horror's fighting rank`. Rank hook: the skin replaces the printed rank. A later kill replaces it again. **Binding** (D-trades): a skinned piece is never a partner in a trade, feint or Shade-like hiding of its rank (Shade still hides its kind; its skin stays public on the token, because the horrors saw the kill).

**Edges.** Traps: clearing a trap gives no skin (no rank). Volume: capture ends the fight. 1v7: your 1 that strikes the Cyclops becomes a 7 and keeps its strike (the work stays with the kind); the horrors' Whisperers can now strike it. Ties and trades: no skin (the killer falls). Disguises: the killer is revealed by the fight. Trades: binding. Forward!, Steel: as D. Eyes, tide: as D. Limit: by kind. Wakes: as D. A Steady or formation tie won leaves the rank as it was.

**Seen.** The chalk numeral, and a small stitched hide patch (bone ramp) on the token.

**Honest.** Kills reveal both pieces, so the new rank is public and kept by token.

**AI.** The horrors may offer small bait to your large pieces, since a 7 that eats a Moth becomes a 2: a `scoreMoves` term worth the drop in your killer's rank.

**Counterplay.** Kill each horror with the piece just above it. Let traps, ties and martyrs take the small ones. Kill big horrors with a 1 striking first, which then becomes a 7.

**Harsh form.** The killer also loses its abilities for the rest of the fight.

### 3.9 The Glutton (Lodger; weight 2)
**Line.** Each of its movers that destroys a piece of yours fights one rank higher for the rest of the fight.

**Rules.** `memo.enemy.fed[id] += 1` whenever a horror mover survives a fight that destroyed a piece of yours, attacking or defending, a strike included. Rank hook on horror movers: `r + fed`. No limit. **Binding**: a fed horror is never shuffled or traded; it is revealed anyway, since it fought. A horror that falls loses its meals; a mended one comes back unfed.

**Edges.** Traps: a trap that destroys your piece feeds nothing. Volume: none. 1v7: a Whisperer that strikes your 7 becomes a 2 and keeps its strike; a horror fed up to 7 can be struck by your 1. Ties: feed nothing (the eater falls); martyr drags feed nothing. Disguises: as D. Trades: binding. Forward!, Steel: as D (a draw-back destroys nothing). Eyes, tide: as D. Limit: by kind. Wakes: the Lodger wakes after 4 falls of its movers, as now. Ironclad compares fighting ranks.

**Seen.** Violet notches on the horror's token, one per meal, and the chalk numeral; the army column shows "+n".

**Honest.** Meals happen in fights, which reveal both pieces, so the count is public.

**AI.** It weighs a won fight by the meal (`scoreMoves`), and keeps fed horrors alive.

**Counterplay.** Probe with pieces that cannot simply be eaten: martyrs and Grudge pieces take the eater down, ties feed nothing, and every draw-back (Wary, the Lantern, Steel, a seer's own) destroys nothing. Kill a fed horror early, or let it grow to 7 and strike it with a 1.

**Harsh form.** Two ranks a meal.

### 3.10 Moving Day (Lodger; weight 2)
**Line.** Every 4th turn, before your move, the horrors swap two pieces of yours that stand side by side.

**Rules.** A turn rule at the start of your turn on every 4th turn (3rd at depth 3). `AI.pickSwap(view)` names two living pieces of yours that stand orthogonally side by side: any kind, hidden or shown, traps and the Lullaby included. The engine swaps their squares. It is not a move: neither token gains `moved`, `rested` or `fought`, and every token keeps its id and marks. Both views and the log show which two tokens changed places. If no two pieces of yours stand side by side, nothing happens.

**Edges.** Traps, Volume: may be swapped; neither is marked `moved` (it did not move itself), so no mark lies. 1v7, ties: none. Disguises: a face goes with its token. Trades: positions only; what each side knows stays with each token. Forward!, Steel: none. Eyes: they look after the swap, as after a move. Tide: as D. Limit: as D. Wakes: the Lodger wakes after 4 falls of its movers, as now.

**Seen.** The two tokens slide in two stepped frames, and a small violet hand-cart mark sits on each until your move ends. The bar counts: "Moving day in 2 turns."

**Honest.** The horrors choose from their view (positions, `moved` marks, their pencil marks) and learn nothing from the swap itself.

**AI.** `pickSwap` scores each pair by its own marks: it pulls the piece its marks think likeliest to be your Lullaby (unmoved, deep) one square toward its side, or pushes a shown strong piece of yours back behind your lines. One ply.

**Counterplay.** Guard in depth rather than a single ring, so one swap opens nothing; keep strong pieces away from your unmoved back pieces; field movers enough that the Lullaby's neighbours are guards, not gaps. And read it: the pair they pick shows what their marks think.

**Harsh form.** Every 3rd turn, and the two may stand up to two squares apart.

### 3.11 The Frost (Vigil; weight 2): the owner's freeze
**Line.** Each turn one rank of yours is frozen and cannot move (never your last); the next rank to freeze is shown a turn ahead.

**Rules.**
- At the start of each of your turns, `now` takes `next`, and `next` is drawn. At the fight's start both are drawn.
- **The bag.** Draws come without replacement from a bag of the ranks 7 to 1 that still have a living mover of yours (public: your army list less your falls), refilled when empty, by `s.ruleRng`. A rank whose last mover falls leaves the bag; if `next` has no living mover when its turn comes, it is drawn again. So every freeze bites, and in seven turns every rank is frozen once. **Never your last rank:** while only one rank of yours has a living mover, nothing is frozen, and the bar says so. This is a public count, so the freeze never gives way because of what your army is, only when your free pieces are boxed in (D-lapse, with its fact). "Randomly" in the owner's words is kept; the bag makes it fair and lets a player count.
- **Frozen** means your movers whose printed rank is `now` may not move or attack this turn. Both 2s (runners, seers) and both 1s (assassins, martyrs) share their rank.
- A frozen piece **defends normally** and keeps its abilities and draw-backs.
- Kept in `memo.player.frost = { now, next }` (public). The bag's order is not kept in any view.

**Edges.** Traps: never frozen (a Chalk or Creeping trap may step). Volume: none. 1v7: on a turn your 1s are frozen your strike is off, and the horrors know it a turn ahead. Ties: as D. Disguises: a face of the frozen rank that moves breaks (D-disguises; `masksHold` keeps it). Trades: a trade is not a move; Sleight, the Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise and the Thimblerigger’s Cups are all allowed for frozen pieces. Forward!: both moves under the same freeze. Steel, Raise: free actions, allowed; a raised piece of the frozen rank is frozen. Eyes, tide: as D. Limit: frozen turns count. Wakes: as D (the Vigil wakes when half its Drowned fall; awake, the hymn every 3rd turn). Lapse as D: if every legal move is frozen, the freeze gives way for that move, and the horrors learn which of your hidden pieces could not move (D-lapse). The Walking Engine's rest stacks.

**Seen.** The fight bar: plaque, "Frozen: your Captains (6). Next: your Majors (4)." Your frozen pieces wear rime: pale crystals along the token's top edge (slate `#4b4559` and bone `#f4eed8`, lit from the top left), drawn **only in your view**, because only you know which of your hidden pieces are 6s. The army column's frozen rank row carries the same rime; the next rank's row a single crystal.

**Honest.** The horrors know `now` and `next`. When a hidden piece of yours moves, they learn it is not of the frozen rank: `learn(s, 'enemy', [id], kinds of that rank, 'frost')`, written as movement evidence (section 4.3), so it is relaxed with `moved` if a bluff contradicts it, never as a rule fact. The card says "Moved while your 6s were frozen: not a 6." The player sees the same fact on his piece's card under "What the horrors know". None against the Asylum. **These facts add up**: a hidden piece that moves on six turns under six different frosts is named by elimination. That is honest (it is what the legal moves show), but it makes moving one piece every turn a way to be read; the card shows each fact as it lands, so the player can see it coming.

**AI.** Their threat model (`threatOn`) counts a hidden piece of yours as able to move only if one of its candidates is unfrozen. They pounce on a revealed piece that cannot run, and walk past your hidden pieces of the frozen rank. They also read `next`.

**Counterplay.** Field a spread of ranks so a frozen rank always leaves another piece to do its job (a second trap-clearer with Forgery-sense; a Fleet 5 as a second scout). Read "Next: your 6s" and move the 6 now, or leave it somewhere it may stand a turn. Count the bag. A frozen 7 left in a lane still blocks it. Share the walking among several hidden pieces, so that no one of them collects a fact for every rank.

**Harsh form.** Two ranks a turn (as The Pinning).

### 3.12 Wet Powder (Vigil; weight 1)
**Line.** Your traps stop only horrors of rank 4 or lower; a 5, 6 or 7 that attacks one clears it, as a 3 does.

**Rules.** A combat stage: if the defender is a trap of yours and the attacker's fighting rank is 5 or more, the result is `'attacker'`. Barbed then applies (both fall).

**Edges.** Traps: as above; St. Wren’s Candle Stubs still stops 3s; Chalk and Creeping traps move as before; the Wreckers’ False Light’s dressed traps are cleared the same way. Volume: not a trap. 1v7: none. Ties: none. Disguises: a dressed trap of yours is cleared by a 5 or more. Trades: The Coal-Hole Cover fires only when the trap destroys. Forward!, Steel: not yours (the horrors attack). Eyes, tide: as D. Limit: traps have no strength. Wakes: as D. The horrors' own Counterfeits are unaffected.

**Seen.** Dark slate drips over your trap tokens, in your view (you know which are traps); the plaque is a powder horn with a drip.

**Honest.** Printed. A horror that clears a trap is revealed by the fight; "it cleared a trap: a 3, or a 5 or more" is a true mark.

**AI.** Its estimates go through `outcome`, so it sends officers, not Hounds, at your suspected traps.

**Counterplay.** Fewer traps and more movers. Barbed traps take the officer down. Place traps where the small horrors come (the Vigil has many 1s). Guard each trap with a piece that strikes back; meet the Cyclops with a 1 or with Steel.

**Harsh form.** Rank 3 or lower: a 4 clears too.

### 3.13 The Looking-Glass (Follower, Unpicker; weight 3): the owner's flip
**Line.** Your ranks fight upside down: 7 as 1, 6 as 2, 5 as 3, 3 as 5, 2 as 6, 1 as 7. Each keeps its work.

**Rules.** Rank hook on your movers: `8 - r`. Your 4s are unchanged. Jobs stay with the kind (D-rank):
- your 3s fight as 5 and still clear traps;
- your runners fight as 6 and still fly; your seers fight as 6 and still draw back;
- your assassins fight as 7 and keep their strike (attacking a horror that fights at 7 or more, they win outright);
- your martyrs fight as 7 and still drag their killer down;
- your 7s fight as 1 and have no strike (the strike is the assassin's work).

**Edges.** Traps: unchanged. Volume: none. 1v7: your 7 (as 1) is not struck by a Whisperer: 1 against 1 ties, and both fall. A horror Whisperer that attacks your assassin (fighting as 7) strikes it. Your assassin attacking the Cyclops strikes and wins; against the Unpicker's Cyclops (which wins ties) the strike still comes first. Ties: at fighting ranks; your martyr (fighting as 7) that attacks the Unpicker's Cyclops loses the tie (its 7 wins ties) and drags it down; your assassins strike first and win. Disguises: a face shows a kind, and the horrors read its flipped rank. Trades: the bend follows the kind. Forward!, Steel: as D. Eyes, tide: as D. Limit: by kind. Wakes: as D. Abilities stay: Giant-killer on your 7 still strikes; Steady wins ties at the flipped rank; Ironclad compares fighting ranks. Host: the lineup is priced at fighting rank (`pricesAs`), so a lineup of 1s and 2s meets a host sized for 7s and 6s, and a lineup of 7s meets a small one.

**Seen.** At the lineup step and in the fight, every piece of yours shows its chalk "fights as" numeral; the army columns order your ranks by fighting rank, printed rank small beside it. The Ranks ladder in How to play is drawn flipped while the ordeal is in force. The plaque is a looking-glass with its frame drawn upside down.

**Honest.** Printed before the lineup step, and fighting ranks are the same in every view.

**AI.** Through `outcome`: the horrors now fear your 1s and 2s, hunt your 7s with anything of 2 or more, and their Whisperers hunt your 1s.

**Counterplay.** Field your 1s and 2s; they fight as 7s and 6s and keep their work. Bench the 7s, or bring one as a cheap blocker. Your 3s fight as 5 and still clear traps.

**Harsh form.** The flipped 1s lose their strike and the martyrs their revenge.

### 3.14 No Retreat (Follower; weight 2)
**Line.** Your pieces may not move toward your own back row: forward and sideways only.

**Rules.** A movement gate: a move of yours may not end on a row nearer your back row than the row it started on (for you, `r_to <= r_from`, with your back row at `rows - 1`). Lapse as D.

**Edges.** Traps: a Chalk or Creeping trap's step obeys it. Volume: none. 1v7: none. Ties: none. Disguises: no facts. Trades: not moves. Forward!: each move checked. Steel, draw-backs: a draw-back is not a move; the piece stays. Eyes, tide: as D. Limit: as D. Wakes: the Follower follows your last mover, as now. Runners fly forward or sideways; tunnels obey the same direction; raised pieces enter your back rows as usual.

**Seen.** Selecting a piece shows only the squares it may take. The plaque is a single boot print pointing up the board.

**Honest.** It binds only you and reads only squares. The horrors learn nothing new.

**AI.** Their threat model reads gated moves, so their raiders know your pieces cannot turn back: a runner raid on your back rows scores higher.

**Counterplay.** A home guard on the back row (it can still slide sideways); a 2 there flies along it. Traps round the Lullaby, in a corner. Advance in a line, not a spear, with a reserve in the second row.

**Harsh form.** Forward only, except along your back row.

### 3.15 Close Quarters (Mourner; weight 2)
**Line.** When two pieces one rank apart fight (a 5 and a 4), both fall. A 1's strike and Ironclad still hold.

**Rules.** A combat stage after the strike and Ironclad, before ties: if neither piece is a trap or the Volume, there was no strike, and the fighting ranks differ by exactly 1, the result is `'both'`. Both sides alike.

**Edges.** Traps, Volume: unaffected. 1v7: a strike is a strike. Ties: ranks one apart are not a tie, so tie-winners (the Mourner's `tiesWin`, Steady, formation) do not change it. Ironclad: an Ironclad defender attacked by a piece one rank lower keeps its base result (it falls only to a higher rank); one attacked by a piece one rank higher trades. Draw-backs: a trade is not saved by Steel, the Lantern, the Planchette or the Catalogue (they save losses only); a counted draw-back (a seer's own, Wary, the Watchman's pool) saves it, as it saves any trade today. Disguises, trades, Forward!: as D. Eyes, tide: as D. Limit: as D. Wakes: the Mourner wakes after 3 falls of your movers, so trades bring her wake sooner. That is the tension.

**Seen.** The odds on a details card say "Both fall (close quarters)". The plaque is two linked iron rings.

**Honest.** Printed, symmetric, through one outcome function.

**AI.** Through `outcome`. It will trade its 6 for your 7 when that suits it.

**Counterplay.** Build gaps into the army so hunters outrank their prey by two (7s with 4s, 5s with 2s). Learn a horror's exact rank before you hit it. Use the trades: your 6 can take the Cyclops with it.

**Harsh form.** Two ranks apart or less.

### 3.16 The Pretender (Mourner; weight 2)
**Line.** Your highest rank on the board fights as 1; when the last of it falls, the next rank down takes the crown.

**Rules.** Rank hook on your movers: 1, when the piece's printed rank equals the highest printed rank among your living movers. Recomputed at every fight, so a raise or a field promotion re-crowns at once. Crowned pieces keep their work (a crowned 3 still clears traps).

**Edges.** Traps, Volume: never crowned. 1v7: a crowned 7 fights as 1, so it is not struck; against the Mourner, who wins every tie, it loses to any of her 1s. Ties: at 1. Disguises: a face of the crowned rank is read as a 1 fighter. Trades, Forward!, Steel: as D. Eyes, tide: as D. Limit: by kind. Wakes: as D. Host: crowned pieces are priced as 1s; with one piece of your top rank, the host shrinks a little.

**Seen.** A small brass crown on the token of each crowned piece in your view, and on any crowned piece the horrors have revealed in theirs; the army column crowns the rank row. When the crown passes, the log says so to both sides.

**Honest.** The crowned rank comes from your army list and your falls, both public. The horrors know which rank wears it, not which piece.

**AI.** Through `outcome`; it hunts the crown with anything.

**Counterplay.** Field exactly one piece of your top rank as the crown, then hide and guard it like a king. Or leave the 7s and 6s on the bench so a cheap 5 wears the crown.

**Harsh form.** Your two highest ranks fight as 1.

### 3.17 The Heavy Coat (Unpicker; weight 2)
**Line.** Each piece of yours fights one rank lower for every ability it holds (curses aside), never below 1.

**Rules.** Rank hook on your movers: `max(1, r - n)`, where n counts the earnable abilities it holds (the ability table; curses such as Marked do not count). Traps' abilities (Creeping, Barbed) cost nothing.

**Edges.** Traps: free. Volume: none. 1v7: a 7 with one ability fights as 6 and is not struck; Giant-killer still strikes. Ties: Steady and Rallying win ties at the lowered rank. Disguises: the horrors read a face's printed rank; they cannot see abilities. Trades: abilities go with the kind, and the weight with them. Forward!, Steel: as D. Eyes: an Eye reveal does not make abilities public, so the horrors still read a seen piece at its printed rank. Tide: as D. Limit: by kind. Wakes: as D. Host: priced at the lowered rank, with abilities priced as now.

**Seen.** In your view only, one iron weight pip per ability beside your piece's rank plaque, and the chalk numeral; on a piece of yours the horrors have shown, both sides see them.

**Honest.** Abilities on a hidden piece are hidden, as now; the engine fights the true rank, and the horrors read a hidden piece as plain. Honest by not knowing: the horrors may misjudge a fight, as they already do against hidden abilities (Steady, Ironclad), but they never learn more than they see. Once a fight reveals the piece, its abilities and its lowered rank are public. Shade hides them again. The honesty harness (4.7, check 3) compares outcomes only where the view knows the abilities too.

**AI.** Its estimates use what its view holds: plain until revealed, exact after.

**Counterplay.** Field plain pieces; keep abilities where rank does not matter (1s, 2s, traps). Retrain or Dismiss before the master; the ordeal is printed from the floor's first room.

**Harsh form.** Two ranks for every ability.

### 3.18 The Undertow (Unpicker; weight 2)
**Line.** While a piece of yours that has moved stands beside a horror, your move must be an attack, by any piece of yours.

**Rules.** A side gate in `legalMoves`: if any piece of yours with `moved` stands beside a horror, your moves are cut to attacks (by any piece, moved or not). The compulsion reads only public facts (`moved` and squares), never whether that piece can attack, because a walking trap (the Pedlar’s Barrow, Creeping) is marked `moved` and never attacks: if only real attackers compelled, a moved piece that stood beside a horror without compelling would show itself to be a trap. Unmoved pieces never compel, so standing still beside a horror tells nothing. If no piece of yours has an attack, the compulsion gives way (D-lapse): the horrors then learn that every hidden piece of yours beside one of theirs cannot attack, which is written on its card.

**Edges.** Traps: an attack on a suspected trap answers it. Volume: an attack on the Volume is a capture. 1v7: as D. Ties: the Unpicker's 7 wins ties, so a forced attack on it at 7 loses. Disguises: `moved` is public. Trades: free actions (Steel, trades, Raise, Forward!) stay open before the move; Prodding Rod's prod is not an attack and is not offered while you are compelled. Forward!: each move checks again. Steel: press it before a forced attack. Eyes, tide: as D. Limit: as D. Wakes: as D. Lapse: only when you have no attack at all (above).

**Seen.** When compelled, the bar says "The undertow: you must attack" and only attack squares light. The plaque is a whorl of water.

**Honest.** Reads only `moved` and positions, both public. The horrors can tell exactly when you are compelled, and nothing more, except what a give-way shows (above).

**AI.** It baits: a revealed piece steps beside your moved 2 so that you must find the least bad attack. A `scoreMoves` term values leaving you only bad attacks, computed on its view.

**Counterplay.** Bring withdrawers (seers, Wary, the Planchette, the Lantern) and 3s. Keep moved pieces one square off contact and build the front from unmoved pieces. Keep one cheap attack open as a lightning rod.

**Harsh form.** Any piece of yours beside a horror compels, moved or not.

### 3.19 The Ebb (Climber; weight 2)
**Line.** Every 8th turn, each mover of yours that has not yet fought sinks one rank, never below 1.

**Rules.** At the end of every 8th full turn (7th at depth 3), each mover of yours whose token has not `fought` gains one `ebb`. A token has fought once it attacked, was attacked, drew back, or met a trap. Rank hook: `r - ebb`. `fought` and `ebb` are public token marks.

**Edges.** Traps, Volume: never ebb. 1v7: an ebbed 7 is not struck; an ebbed 1 keeps its strike. Ties: at the lowered rank. Disguises: a face is read at its kind's rank less the public ebb. Trades: token marks stay with the token; Sleight between two unfought pieces changes nothing. Forward!: as D. Steel: a draw-back counts as fighting. Eyes: an Eye reveal is not a fight. Tide: as D. Limit: the Climber's 40-turn clock means four ebbs at most. Wakes: the Climber has none. The Climber's own 7 (the Walking Engine) is the horrors', and does not ebb.

**Seen.** The bar counts: "Ebb in 3 turns." An ebbed token has a slate-blue tide line at its foot, one pixel row per ebb, and the chalk numeral.

**Honest.** Who has fought and the count of ebbs are public.

**AI.** Through `outcome`, reading the public ebb.

**Counterplay.** Fight early: one fight keeps a piece safe all fight. Bring probes that fight early and officers you mean to use. Or let a reserve sink and use it as a bluff.

**Harsh form.** Every 6th turn.

### 3.20 Turncoats (Climber; weight 2)
**Line.** Your three strongest benched pieces fight for the horrors, without their abilities.

**Rules.** Run-level. At the lineup lock, the bench is ranked by `unitStrength` without abilities, then by rank, then newest first, and up to three are added to the host as pieces of their kind, on top of the host built from what you field. Where the host's rows are full (the Floor V masters field 16), each turncoat takes the place of the host's weakest mover. Their abilities are stripped, so a hidden horror never breaks a printed rule. They return to your roster after the fight, as every piece does.

**Edges.** Traps: a benched trap can turn (it weighs `TRAP_STRENGTH`). Volume: never. 1v7: a turned 7 is a 7 of the horrors; under the Climber's doctrine (`engineFive`) it is immune to your 1s and rests on even turns, and the box says so. Ties: as D. Disguises: as D. Trades: the horrors hold none. Forward!, Steel: as D. Eyes, tide: as D. Limit: they count in the horrors' strength. Wakes: none (the Climber). Their falls count as horror falls; no kill credit or track progress comes from destroying your own pieces.

**Seen.** From the floor's first room the master's box says "Would turn now: your Colonel (7), your Captain (6), your Hussar (5)", and at the lineup step this list updates as pieces move between the lineup and the bench. A revealed turncoat is drawn in your party's art with the violet horror rim.

**Honest.** The horrors' army list is exact and names them ("turned: one 7, one 6, one 5"). They fight as their kind fights for anyone.

**AI.** They are ordinary pieces of their kind to it; `AI.chooseSetup` places them.

**Counterplay.** Before the master, Dismiss benched heavies at a rest or the trader. At the lineup, field your strongest yourself (the host grows with what you field: a real squeeze). Keep a bench of 1s and 2s. You know what you benched: bring a 1 for a turned 7.

**Harsh form.** Your five strongest benched pieces, with their abilities.

### 3.21 The Lesser Hand (Moth-Mother; weight 2)
**Line.** A piece that attacks one four or more ranks above it wins: a 3 takes a 7, a 2 a 6, a 1 a 5. Ironclad still holds.

**Rules.** A combat stage beside the strike: if the attacker's fighting rank is at least 4 below the defender's and neither is a trap or the Volume, the result is `'attacker'`. Both sides alike.

**Edges.** Traps, Volume: unaffected. 1v7: unchanged (the strike already wins). Ties: none. Ironclad and the Walking Engine refuse it, as they refuse the strike. Martyrs attacking up win outright. Disguises: the horrors read a face's rank. Trades, Forward!: as D. Steel: spent by the attack, which wins. Eyes, tide: as D. Limit: as D. Wakes: none.

**Seen.** The odds on a details card say "Wins (the lesser hand)". The plaque is a small hand under a large one.

**Honest.** Printed and symmetric.

**AI.** Through `outcome`: her five Moths fly at your revealed 6s and 7s.

**Counterplay.** Keep big pieces out of the Moths' lines, behind lakes and screens; attack first with them, since attacking down still wins. Use the rule yourself: your 2s and 3s kill her officers. Ironclad resists it.

**Harsh form.** Three or more ranks above.

### 3.22 Candles for the Dead (Moth-Mother; weight 2)
**Line.** Where a horror falls she sets a candle that burns all fight: a piece of yours on or beside it is revealed.

**Rules.** Each horror fall adds a candle square to `s.ground.candles` (a losing horror attacker at the square it attacked from; a defender at its square). A candle is not a wall and can be stood on. `eyesLook` also checks each candle's square and its four neighbours, at the moment the Eyes look, and reveals your hidden pieces there (cause `'eye'`). Candles last the fight. The Hand Mirror, which shuts the Eyes, shuts the candles too. A candle reveal costs no sanity (it is not an Eye).

**Edges.** Traps: your traps beside a candle are revealed. Volume: your Lullaby too, if beside one. 1v7: none. Ties: both fall, and a candle is set where the horror stood. Disguises: a revealed piece drops its mask (`checkMaskContradictions`). Trades: The Thimblerigger’s Cups readies on every candle reveal. Forward!, Steel: as D. Eyes: as above. Tide: as D. Limit: as D. Wakes: none.

**Seen.** A candle stub on the square (bone wax, an amber flame of 2×3 pixels in two frames, stepped, no glow).

**Honest.** A reveal is face up for both sides, as an Eye's is.

**AI.** It values a candle's reveals by its own entropy measure, so it may throw a Moth at your hidden cluster to light one.

**Counterplay.** Make kills with pieces already shown; keep hidden pieces two squares from the candles; kill at the edges; probe with draw-backs. The Hand Mirror shuts them.

**Harsh form.** Within two squares.

### 3.23 The Turning Glass (Sleeper; weight 3; showdown): the owner's flip, turning
**Line.** On turns 6 to 10, 16 to 20, 26 to 30 and so on, your ranks fight upside down (7 as 1, 1 as 7); between, as printed.

**Rules.** The Looking-Glass's rank hook, in force while `floor((turnCount - 1) / n)` is odd, n = 5 (turns 6 to 10, 16 to 20, and so on), 4 at depth 3 (turns 5 to 8, 13 to 16, ...). The printed line names the turns from `n`. The phase turns before your move on its first turn.

**Edges.** As The Looking-Glass, and: the strike's targets change when the phase turns (your 1s fight as 7 in the turned phase and can be struck). The Sleeper copies your lineup unturned, so its 7s are 7s while yours fight as 1s. Host: the Sleeper copies, so no pricing. Wakes: the Sleeper wakes on turn 15, the last turn before the glass turns again; its awake shifts and dreams go on as now.

**Seen.** The bar: "The glass turns in 2 turns." While turned, the chalk numerals show on every piece of yours and the army column reorders.

**Honest.** The phase and its countdown are public; fighting ranks are the same in every view.

**AI.** Through `outcome`, phase by phase.

**Counterplay.** Build balanced around your 4s, which never change. Time attacks to the phase, and keep your 7s and your 1s out of reach in their weak phase.

**Harsh form.** Every 3rd turn.

### 3.24 Family Likeness (Sleeper; weight 3; showdown)
**Line.** When a piece of yours is shown, every piece of yours of the same rank is shown with it.

**Rules.** A rule on `revealed` for a piece of yours of rank 1 to 7, whatever the cause (a fight, an Eye, a twist, a burst, Shaken, depth 5): every other hidden piece of yours of that printed rank is revealed with cause `'rule'` (`'start'` at the fight's start). Both 2s share a rank; both 1s share a rank. It does not chain beyond the one rank.

**Edges.** Traps, Volume: no rank, never cascade. 1v7: none. Ties: a piece that falls still sets it off. Disguises: masks and Two-faced faces on the kin come off. Trades: re-hiding one (the Informer’s Letters, Shade, the Thimblerigger’s Cups) does not re-hide the others. Forward!, Steel: as D. Eyes: an Eye reveal cascades. Tide: as D. Limit: as D. Wakes: the Sleeper's wake reveals two pieces and dreams one true every 3rd turn, each of them a volley. A piece raised later comes back face down until a piece of its rank is next shown. The kin's abilities stay hidden (no fight revealed them).

**Seen.** The cascade plays as one stepped flash across the kin (3 frames), and the log names it.

**Honest.** Public and true: everything shown is face up on both sides.

**AI.** Its reveals are worth more to it, and its look at a fight weighs what the fight would show.

**Counterplay.** Field singletons and spread strength across ranks. Keep a stacked rank out of fights, Eyes and dreams until it must act. Diversity beats stacking.

**Harsh form.** The cascade also shows the ranks one above and one below.

### 3.25 Seen Is Spent (Sleeper; weight 3; showdown)
**Line.** Every 6th turn, your highest-ranked face-up piece of rank 5 or more falls (among equals, the one farthest forward).

**Rules.** A turn rule at the end of the horrors' move on every 6th turn (5th at depth 3). Of your living movers that are face up (`revealed`, a public flag) with printed rank 5 to 7, the one of highest printed rank falls with no killer (`fall(s, p, null, { cause: 'rule' })`); among equals, the one nearest the horrors' back row, then the one nearest your left edge. If none stands face up, nothing happens. The fall counts in `s.falls`; nothing that needs a killer fires (the martyr, Grudge, the Fallen Officer’s Sword, the Last Telegram, Captured Orders, kill credit).

**Edges.** Traps, Volume: never. 1v7, ties: none. Disguises: a mask is not face up, so a hidden piece wearing a 7's face is safe. Trades: re-hiding a piece (the Informer’s Letters, the Thimblerigger’s Cups, Shade) takes it out of reach. Forward!, Steel: as D. Eyes: every reveal (an Eye, the Sleeper's call and dreams, a fight) feeds it. Tide: none. Limit: a fall lowers your share. Wakes: the Sleeper wakes on turn 15 as now. Rank is printed rank, so The Turning Glass (a Terrors pairing) does not change which piece falls.

**Seen.** The bar names the piece that would fall now: "Spent in 3 turns: your Captain (6)." The plaque is a closed eye.

**Honest.** It reads only face-up pieces and squares, both public.

**AI.** A `scoreMoves` term values showing your officers (an attack your shown officer must answer is worth more), and it keeps away from a shown officer of yours that is about to fall.

**Counterplay.** Keep officers hidden until the blow that matters, and strike just after a toll; let 3s, 2s and 1s carry the fight, since it never takes them; field few officers, so that its copy of your lineup has few too. This replaces the first draft's "a face-up piece cannot attack a face-down one", which could leave a side with no hidden attacker and a hidden Volume it could never touch.

**Harsh form.** Every 4th turn, rank 4 or more.

### 3.26 The Pinning (Mare; weight 3; showdown): the owner's freeze, doubled
**Line.** Each turn two ranks of yours are pinned and cannot move (never your last); the next two are shown a turn ahead.

**Rules.** The Frost with two ranks drawn each turn from the same bag. It never pins every rank you have: with two ranks left, one is pinned; with one, none.

**Edges.** As The Frost. The Mare copies your lineup, so stacked ranks face stacked copies that move freely.

**Seen.** As The Frost, with "Pinned:" and the plaque of a dark shape on a sleeper's chest (violet, abstract, no face).

**Honest, AI, counterplay.** As The Frost. With two of seven ranks pinned each turn, a spread army keeps five ranks live; a stacked one stands still for whole turns.

**Harsh form.** Three ranks.

### 3.27 The Rider (Mare; weight 3; showdown)
**Line.** Every 3rd turn the horrors choose which of your moved pieces must move; you choose where.

**Rules.** At the start of your turn on every 3rd turn (2nd at depth 3), `AI.pickPuppet(view)` chooses one of your pieces marked `moved` that has an empty square or a horror beside it (public facts only; it cannot tell a walking trap from a mover, and is not asked to). One-ply: the piece whose best move is worst for you. It is stored in `memo.enemy.rider` (public, ringed). The first move of your turn must be that piece's; if its only moves are attacks, it attacks. If it cannot move (only a walking trap whose step is spent, or one with nothing but a horror beside it, can be picked and then fail), the turn is free and the ridden piece is shown: the horrors would read why anyway, so the fact is turned face up for both.

**Edges.** Traps: a walking trap may be picked (above). Volume: never (it has never moved). 1v7: as D. Ties: as D. Disguises: as D. Trades: the ringed piece may not be traded before it moves. Forward!: the first move is the ridden one; the second is free. Steel: may be pressed first. Eyes, tide: as D. Limit: as D. Wakes: the Mare wakes when its first Tall Curator falls, as now. The Walking Engine's rest makes a resting 7 unpickable. Gates stack: under a frozen rank (if a Terror pairs them), a frozen piece is not pickable.

**Seen.** A violet bridle ring round the chosen token (an 8-pixel ring, 1-pixel line), and "Ridden: this piece must move" in the bar; only its squares light.

**Honest.** It chooses from its own view: your moved pieces and their public moves. It learns nothing but what the forced move shows.

**AI.** `pickPuppet` is new: for each candidate piece, the best reply the player could make by the AI's own valuer, minimised. It never sees a hidden type.

**Counterplay.** Keep few pieces moved, give each an empty square to step to, keep a second guard so moving one does not open the Lullaby, and save Steel for rider turns.

**Harsh form.** Every 2nd turn.

### 3.28 The Drowning Vault (Mare; weight 3; showdown)
**Line.** At turns 20 and 40 the sea takes both back rows: what stands there drowns, and each Volume floats a row forward, shown.

**Rules.** Uses a small ground machinery (`s.ground`, public, in `VIEW_TOP`; `tickGround` in `checkEnd` after the twists). At the end of the horrors' move on turn 20, rows 0 and 7 become water; on turn 40, rows 1 and 6. Squares are marked from turns 17 and 37 (three turns' warning). Pieces standing there fall with no killer (`fall(s, p, null, { cause: 'ground' })`): they count in `s.falls`, but nothing that needs a killer fires (the martyr, Grudge, the Fallen Officer’s Sword, the Last Telegram, Captured Orders, kill credit). Each Volume on a flooding row floats to the nearest free square of the next row toward the middle (straight ahead first, then nearest, then toward the centre), or, if that row has no free square, the nearest free square on a dry row toward the middle; it is revealed, and is not marked `moved` (D-moved).

**Edges.** Traps: drown. Volume: never drowns; floats and is shown. 1v7: none. Ties: none. Disguises: a drowned piece is shown as it falls. Trades: The False-Bottomed Valise needs a hidden Volume, so it lapses after the float. Forward!: two moves to get two pieces off. Steel: none. Eyes: Floor VI's Eyes stand in rows 2 to 4 (the third layout has one at row 2, column 0) and never flood. Tide: none in master fights. Limit: by 60 the board is rows 2 to 5. Wakes: drowning counts as a fall, so it can wake the Mare (its first Tall Curator). Raise and mend use each side's nearest dry row. Tunnels pass under water as under any lake.

**Seen.** Marked squares show stepped slate-blue ripples from the warning turn; flooded rows are water tiles. The bar counts: "The sea comes in 3 turns."

**Honest.** Everything is public and symmetric; a drowned piece is shown as every fall is.

**AI.** A `scoreMoves` term values a piece ending on a marked square at minus its value; its Volume's float is not its choice.

**Counterplay.** Set traps and guards in your front deploy row, not round the Lullaby, and plan for the float. Get off the back row in the warning turns and race: their Volume floats toward you as yours floats toward them.

**Harsh form.** Turns 15 and 30.

### 3.29 Candidates not taken, and why
**Dropped, against a standing rule:**
- **No Witnesses** (a fight shows only the loser) and **Closed Coffins** (the fallen are buried face down): both make attacking a weaker way to learn, against "learn mainly by attacking".
- **The Asking Price** (sanity for every attack on a hidden horror): taxes the game's main way to learn.
- **The Stowaway** (one horror more than the list shows): the army list must stay exact; the pencil marks rest on it.
- **The Candle** (a light that burns out and loses the fight): a second clock and a new way to lose, which is the Climber's alone.

**Cut in review (section 6):**
- **The Locked Case** (its Volume cannot be taken before turn 16): almost never binds. The Curator's Volume sits behind its wall, and master fights mostly run long (the bot's losses come at the turn limit), so a lock to turn 16 changes little; and an early attack on it was a cheap way to learn where the Volume stands, a gift. Replaced by Out of Place.
- **The Outgrowing** (its 7s fight one above your highest piece): ranks stop at 7, so it only ever meant "its Cyclops beats your 7s", which is the Unpicker's doctrine (`warlordTies`) in other words.
- **False Giants** (its traps wear its Cyclops's face): a gift, not an ordeal. Every face is the Cyclops or a trap, so every hidden horror without a face is known not to be a trap, and the Lodger's wall of faces rings its Volume. Replaced by Moving Day.
- **Seen Is Spent, first form** (a face-up piece cannot attack a face-down one): could make a fight unwinnable. Every attack shows the attacker, so a side runs out of hidden attackers, and then cannot touch a hidden piece at all, the Volume included. The name is kept for a new rule (3.25).

**Folded into the structure:** **The Sealed Letter** becomes the Terrors' sealed-ordeal hook (2.6). **The Turning Glass** and **The Pinning** are the owner's two taken to Floor VI.

**Too close to one taken:** The Register, The Hymn Board, The Lead Weight and The Sodden Floor (rank or weight gates, covered by The Frost and The Pinning); The Census (covered by Family Likeness and Old Habits); The Threshold (covered by No Retreat); The Breath (covered by The Rider and The Frost's rhythm).

**Held in reserve for the Terrors pool or a later pass** (each is sound; each would need machinery or measurement this plan does not yet buy): The Stairwell Pendulum, The Roll-Call, Spent Blades, The Changeling, The Walking Volume, The Paste Sets, The Salt Gives Way, The Flood, The Sliding Stacks, The Drift, The Narrowing, The Closing Dark, The Ferryman and The Last Toll, Sleepwalking, Lights Out (the largest build, L), The Sleeper's Hunger, The Flooded Aisle (slides; to be measured with the bot first, since it gives both sides reach).

---

## 4. Implementation

### 4.1 Data (`js/content.js`)
```js
C.ORDEALS = {
  frost: {
    name: 'The Frost', icon: 'o_frost', weight: 2, ease: 2, groups: ['gate'],
    side: 'player',                        // whose mods carry it: 'player', 'enemy' or 'both'
    params: { ranks: 1 }, harsh: { ranks: 2 },
    line: (run, ctx) => 'Each turn one rank of yours is frozen and cannot move; the next rank to freeze is shown a turn ahead.',
    state: g => ...,                       // the bar's live text: "Frozen: your Captains (6). Next: your Majors (4)."
    tip: '...', howto: '...',
  },
  // ... 26 entries
};
C.ORDEAL_EXCLUDE = [['familyLikeness', 'seenIsSpent'], ['brand:sapper', 'wall'], ['brand:mine', 'wall']];   // 'wall': any walled master
C.ORDEAL_GROUPS = { rankBend: [...], gate: ['frost', 'pinning', 'wearyFeet', 'noRetreat', 'undertow', 'rider'] };   // never two of a group on a second draw
BOSSES.vigil.deck = ['frost', 'wetPowder'];   // and so on (table 2.1)
```
- `twistRules` prints the ordeal first (from `C.ORDEALS[id].line`), then `doctrineLines`, then the wake. `wakeLines` prints one line when `w.asleep` is empty: "Wakes when...: at once...; then...".
- `BOSSES[id].twists` loses its asleep twists for masters whose deck is built (the Climber keeps `{ kind: 'timer' }`). `BOSSES[id].text` drops its twist sentences (the Restorer's "every fifth turn", the Lodger's, the Vigil's, the Follower's, the Unpicker's, the Watchman's, the Moth-Mother's, the Sleeper's and the Mare's).
- `RULE_NAMES`, `RULE_ICON`, `FIRED_KIND` and `FIRED` gain an entry for every ordeal rule, so `ev.fired` reads in the log, the end card and the tally.
- `RULE_TIPS.ordeal` (what an ordeal is) and one `TIPS.ordeal_<id>` each.

### 4.2 Dealing and the run (`js/run.js`)
- `newRun`: after `run.bosses`, `run.ordeals = dealOrdeals(run)` from its own stream (2.2).
- `masterPlan(run, act)` returns `{ ..., ordeal: { id, params, rank? } }`, with `params` replaced by `harsh` where the Terror hook says so and `every` a turn sooner at depth 3.
- `masterRules` prints it; `ordealsFor(run, act)` is the one function the Terrors hook changes.
- `setupFight` passes `ordeal` into the game config (`cfg.ordeal`), and `Engine.createGame` sets `s.ordeal = { id, params, side }` and the flag `mods[side]['ord_' + id] = params || true`, so the registry's `holders` finds it.
- **Host pricing:** `unitStrength(u, ord)` prices at fighting rank for ordeals marked `pricesAs` (The Looking-Glass, The Brand, The Pretender, The Heavy Coat); `budget` subtracts the ordeal's `ease`.
- **Run-level ordeals:** `run.lastSetup` (Old Habits) is written in `beginFight`; Turncoats run in `lockLineup` after the host is built, and their list is a function `Run.turncoatsNow(run)` for the map and the lineup screen.
- **Saves:** `VERSION` 6. `migrate` deals `run.ordeals` for a run that has none, from the same stream, so a resumed descent gets the ordeals it would have had. A fight already in progress keeps no ordeal (its game has none). `sanitize` drops an `ordeals` entry whose id is unknown. Every new field on the game (`s.ordeal`, `s.rested`, `s.ruled`, `s.ground`, token marks `fought`, `ebb`, `struck`; memo entries, the frost and the toll's counters) is optional and filled by `ensureRuleState`.

### 4.3 The engine (`js/engine.js`): three new hooks
1. **The rank hook.** `defineRule({ id, mod, rank(s, p, r) -> r })`, listed in `RANK_RULES`. `Engine.rankOf(s, p, hyp)` folds them in rule order over the printed rank. `fightOpts` adds `attRank` and `defRank`; `combat` and `decide` compare them and test the strike as `defRank >= TOP_RANK` (with the kind tests that exist kept for `engineFive`). Every caller already goes through `fightOpts` (`applyMove`, the odds on screen, `AI.estimate`, `Deduce.attackOdds`), so all agree. `outcome(att, def, o)` keeps its signature; with no `attRank` it falls back to the printed rank, so old callers and tests pass.
2. **The gate hook.** `defineRule({ id, mod, gate(s, p, move) -> bool })` for one piece's moves, and `sideGate(s, side, moves) -> moves` for side-level gates (The Undertow, The Rider). `movesFor` filters by `gate`; `legalMoves` then applies `sideGate`; if the result is empty while the ungated list is not, the gates give way for that move, the event notes `lapsed`, and `learnRuled` writes the give-way fact for every hidden piece of the gated side (D-lapse: the kinds that would have had no allowed move from that square). `hasRealMove` uses the same path. Because `movesFor` is also called on views (the AI's threat model, the playbot's sampled worlds), the gate takes a hypothesised kind, so `threatOn` can ask it per candidate. A gate may read only public state, plus the types of its own side's pieces (a view of the other side holds candidates, not types: `threatOn` asks "could any candidate move?").
3. **The ground.** `s.ground = { marks, rows, candles }` and `tickGround(s, ev)` in `checkEnd` after the twists, for The Drowning Vault and Candles for the Dead; `setWall(s, r, c)` edits `lakeGrid`. Only these two ordeals use it now; the reserve's terrain ordeals would add to it.
4. **Turn rules that act on your pieces.** Moving Day (`AI.pickSwap`, then a swap that is not a move) and Seen Is Spent (a fall with no killer) fire on the turn event as the masters' twists do (`callOne`, `mendOne`), and The Rider's pick (`AI.pickPuppet`) is made there too. Each chooser reads only `viewFor(s, 'enemy')`.

Combat stages used: `exception` (The Lesser Hand), `iron` (Wet Powder, so that Barbed still applies after it), a new `close` stage between `iron` and `tie` (Close Quarters), and a new `stitch` stage after `salt` (The First Stitch, last so that it also spares a piece from a martyr's revenge). The stitch adds one result, `held` (nothing falls, nobody moves), which `applyMove` treats as a draw-back that spends nothing. Every stage reads only `o` (built by `fightOpts`), so the odds on screen, the AI and Deduce see each one.

### 4.4 Deduce (`js/deduce.js`)
- **Movement evidence from a rule** (`opts.ruled`, kept in `s.ruled[observer][id]` and written only by `learnRuled`): kinds a gated move ruled out (The Frost, The Pinning). It is relaxed together with `moved`, before faces and rule facts, so a Burglars' face that held keeps its meaning. `DROPPED` gains `'ruled'` beside `'moved'`.
- `stepReach` and `farTypes` read The Brand from the mods, so a branded runner's reach is one square on every view.
- The give-way facts (D-lapse) are `ruled` evidence too, computed per candidate kind with the gate hook on the view.
- Fighting ranks change only odds, never candidate sets, so `solve` needs nothing else.

### 4.5 The AI (`js/ai.js`)
- `estimate` and `scoreMoves` need nothing for the rank ordeals: `outcome` carries them.
- `threatOn` asks the gate per candidate kind for your hidden pieces.
- New terms, each from its own view: keeping home under Out of Place, baiting (The Undertow, Skin for Skin), a candle's information value (Candles for the Dead), showing your officers before the toll (Seen Is Spent), marked squares (The Drowning Vault).
- New choosers: `pickPuppet(view)` for The Rider, `pickSwap(view)` for Moving Day.

### 4.6 The UI (`js/ui.js`, `js/skin.js`, `css/style.css`)
- Map and floor card: the ordeal's plaque and line first (2.3).
- Lineup step: the ordeal at the top; per-piece chalk numerals, the Brand's stamp, the Heavy Coat's weights, Turncoats' live list; the host list updating.
- Deployment: Old Habits' ghost numerals; the auto-place avoiding them.
- Fight bar: the ordeal row with `state(g)`.
- Board markers (D-art and each entry): rime, hatching (Out of Place), hourglass, stamp, cut thread, notches, hide patch, hand-cart, crown, weight pips, tide line, bridle ring, candle, ripples. Drawn in `skin.js` as `--sk-mk-<name>` and placed by class on the token. Every marker obeys the view: a marker that tells which of your hidden pieces is which (rime, drips, crown on a hidden piece) is drawn only on your side's view.
- Rules in force, the coach, How to play, the end card (fired counts per ordeal).
- `tools/skin-preview.html` shows every new plaque and marker.
- Keyboard: no new key is needed (The Rider preselects the ridden piece).

### 4.7 Tests
`test/ordeals.test.js` (unit, one block per ordeal), covering for each: its printed line matches its params; the rule does what the line says; every edge named in its entry (traps, the Volume, the strike, ties, disguises, the pass 5 trades, Forward!, Steel, Eyes, the turn limit, wakes); its harsh form. Examples:
- The Frost: the bag freezes each living rank once a cycle; a rank with no mover leaves it; a frozen piece defends; trades are allowed; Forward!'s two moves are both under it; the lapse; a hidden mover yields a `'frost'` fact for the horrors and none under Unreadable; a face of the frozen rank that moves breaks (and holds under `masksHold`, with the fact relaxed first).
- The Looking-Glass: every pair of kinds, attacking and defending, against a table written by hand; the strike on a flipped assassin; the Unpicker's tie; host pricing.
- Close Quarters with Ironclad both ways; Steel against a trade.
- The First Stitch: each of the four mappings, against a martyr (the martyr falls, the officer stands), a trap of yours, and a mended officer (comes back struck); the odds on screen agree.
- Out of Place: a fight read at the defender's square, attacking in and out of its rows; the strike in its rows.
- The Undertow with a walking trap beside a horror (it compels; no fact is written unless the compulsion gives way).
- D-lapse: a boxed-in Frost and a Weary Feet give-way each write the fact on the right pieces, and the fact never excludes the truth.
- Moving Day: a swapped trap or Lullaby is not `moved`; marks stay with tokens on both views.
- Turncoats: the army list equals the pieces; none carries an ability; they return after the fight; a full host swaps out its weakest.
- The Drowning Vault: a Volume never drowns; raise lands on dry rows; symmetric; nothing that needs a killer fires.

`test/ordeals-honest.test.js` (property harness, the pattern of the pass 5 "never-misleading fights"): for each ordeal, 20 AI-against-AI fights over all three layouts of its floor, with the Grand Army (Forward!), the Burglars (masks, Sleight), the Asylum (Unreadable) and a party holding the Informer’s Letters and the Thimblerigger’s Cups. After every move, for both observers:
1. every hidden piece's true kind is among its pencil-mark candidates (never misleading);
2. `viewFor` holds nothing outside its whitelist, and no secret leaks (the bag);
3. for every fight both kinds and both sets of abilities of which a view knows, `Engine.outcome` on the view equals the engine's result (the rank hook agrees; a hidden ability, as today, may surprise);
4. the owner's `legalMoves` on his view equals the engine's (the gate agrees);
5. no fight ends `'stuck'` because of an ordeal;
6. every piece an ordeal made one side learn is face up for the other, or the fact is on its card for the player;
7. a save and reload mid-fight gives the same next state;
8. every give-way (D-lapse) writes its fact, and no gate is ever decided on the other side's hidden types;
9. no board marker that depends on a hidden piece's kind is drawn in the other side's view (checked on the view the renderer is given).

`test/run.test.js` additions: dealing is deterministic by seed and does not move the map; each master draws only from its deck; the floor card and the map box print the ordeal from the floor's first room; version 5 saves migrate.

Browser: a Playwright screenshot of each ordeal's map box, lineup step and fight bar, at 1400×1000 and 390×844, looked at before a stage is called done.

### 4.8 The playtest bot
- `tools/playbot/sim.js`: `cfg.ordeal` (force one), `cfg.noOrdeal` (the control), telemetry per fight: the ordeal, its firings, give-ways, turns frozen or pinned, swaps, tolls, stitches, meals, skins, ebbs, candles, drownings.
- `players.js`: the smart bot's search plays the engine, so it obeys every ordeal on its sampled worlds. Its `fieldLineup` rollouts must run with the master's ordeal (that is where it learns to bench 7s against the Looking-Glass). Its deployment avoids Old Habits' squares. Its sampler (`sampleWorld`) respects `ruled` facts, the give-way facts included.
- **The gauntlet** (new, `tools/playbot/gauntlet.js`): a corpus of real lineups captured at the lineup step of each floor's master in bot descents (a few hundred), replayed against each master with each ordeal of its deck and with none, on paired seeds. It reports, per master and ordeal: win rate, the change against no ordeal, timeouts, lead changes, and the damage per army style (`lineups.js`).
- **`lineups.js`**: each army style of `docs/ROGUELIKE.md` 4.6 against each ordeal, AI against AI (cheap), as the build check.

**Target bands** (smart bot, full settings where time allows, else reduced and said so):
| Measure | Band |
|---|---|
| Change in a master's win rate with an ordeal, against none, same armies and seeds | weight 1: 3 to 10 points lower; weight 2: 8 to 18; weight 3: 15 to 30 |
| Build check | at least one army style loses 15 points more than the median style ("it punishes a build"), and at least one loses no more than 5 ("it has an answer") |
| Floors I to V, any master with any ordeal, on gauntlet armies | never under 25% |
| Floor VI with any showdown ordeal | 20 to 45% (the wall) |
| Descents at Terror 0 | the pass moves them by no more than 5 points down after `ease` is tuned; the difficulty moves to the masters (VARIETY principle 4) |
An ordeal outside its band by more than 5 points has `ease`, then its params, changed, one at a time, and is measured again.

### 4.9 Build stages
Each stage ships a whole game: tests pass, the bot runs, and a master whose deck is not built keeps its old asleep twist.

| Stage | What | Effort |
|---|---|---|
| **1. The machinery and the owner's two** | `C.ORDEALS`, decks, dealing, save version 6; the box, the map, the floor card, the lineup top, the fight bar, Rules in force, the coach and How to play; the plaque art. The rank hook (with `fightOpts`, `decide`, odds, the AI) and the gate hook (with lapse and `ruled` facts). **The Frost, The Looking-Glass, The Pinning, The Turning Glass.** The honesty harness. Bot telemetry. | L |
| **2. The fight's arithmetic** | The rank and combat ordeals: Out of Place, Wet Powder, Close Quarters, The Lesser Hand, The Brand, The Pretender, The Heavy Coat, The Glutton, Skin for Skin, The Ebb, The First Stitch (the `stitch` stage and `held`). Host pricing (`pricesAs`). Their markers. | M |
| **3. Moves and sight** | Weary Feet, No Retreat, The Undertow, The Rider (`pickPuppet`), Moving Day (`pickSwap`), Seen Is Spent, Old Habits, Family Likeness, Candles for the Dead. | M |
| **4. The board and the bench** | The ground (`tickGround`), The Drowning Vault, Turncoats. Every deck complete; every asleep twist retired; masters' texts rewritten. README's masters table gains an Ordeals column. | M |
| **5. The bot and the bands** | The gauntlet, the bands, `ease` tuned; the Terrors hook wired to whatever levels the Terrors design chose; HANDOFF.md, README.md, docs/ROGUELIKE.md and docs/VARIETY.md updated; a review pass. | M |

---

## 5. Decisions taken without the owner
1. **The name "Ordeal"** for a master's modifier, in the game and the code.
2. **Doctrines stay; asleep twists go; wakes stay.** The ordeal takes the asleep twist's place. The Climber keeps its timer; the Moth-Mother's lamp is retired (Candles for the Dead carries it in another form). Reason: one headline rule, as Balatro has, and three short lines in the box, not four.
3. **Each master has a deck of two or three, and one is dealt with the descent.** Not a single fixed signature (less variety) and not a free draw from the floor (combinations that break, such as The Brand on your 3s against a walled Volume).
4. **The Frost draws from a bag** of the ranks you still have, so every rank freezes once in seven turns and every freeze bites; it shows the next rank a turn ahead. The owner said "randomly": the bag is still random.
5. **The freeze and the flip are on your pieces only**, as the owner's words say ("your rank 6s", "your ranks").
6. **In the flip, every rank keeps its Stratego work**: the 3 still clears traps, runners fly, the assassin keeps its strike and fights as 7, and your 7 fighting as 1 has no strike. The alternative (a flipped 7 becomes a true assassin) would make the flip a gift to 7-stackers, the opposite of the owner's aim.
7. **The strike hits a piece that fights at 7 or more.** Today that is only the 7, so nothing changes until a rank is bent.
8. **The turn limit's share stays by kind**, never by fighting rank. The host the lineup meets is priced by fighting rank for the four ordeals fixed at the lineup (The Looking-Glass, The Brand, The Pretender, The Heavy Coat).
9. **A hidden `ease`** takes strength off a master's host for each ordeal, tuned by the bot, because the masters were already hard before ordeals.
10. **The Frost's facts are movement evidence** (relaxed with `moved`), not rule facts, so the Burglars' faces keep the meaning they have today.
11. **The Asylum gives no movement evidence under any ordeal**, as Unreadable promises.
12. **A gate never wins or loses a fight by itself**: it gives way when it would leave a side with no move (and what that shows is written down: 20).
13. **Marks bound to a kill or a meal (Skin, the Glutton) bar a piece from trades and shuffles**; marks on the token (moved, fought, ebb, struck, rested) stay with the token through trades, as `moved` does.
14. **The Brand is dealt and shown from the floor's first room**, so a whole floor can be spent preparing for it.
15. **Candles cost no sanity** (they are not Eyes); the Hand Mirror shuts them.
16. **Turncoats on a full host replace its weakest movers**, since the Floor V masters already field 16.
17. **Four candidates were dropped against standing rules** (No Witnesses, Closed Coffins, The Asking Price, The Stowaway) and one as a second clock (The Candle); in review, The Locked Case, The Outgrowing and False Giants were cut and Seen Is Spent's first form replaced (3.29). Eighteen more are held in reserve for the Terrors pool.
18. **The Terrors hooks are offered, not chosen**: harsh forms, a second ordeal, a sealed second, ordeals in elite rooms, with a suggested mapping left to the Terrors design.
19. **Ordeal dealing uses its own dice stream**, so adding ordeals does not change any seed's map or rooms. Saves move to version 6 and old descents are given their ordeals on load.
20. **A gate that gives way says so, and what it shows is written down** (D-lapse). The alternative, a turn passed, tells the horrors the same thing; ending the fight "stuck" was ruled out.
21. **The First Stitch spares the horror only.** In the first draft it spared both sides, which made every first attack a free, safe look at a horror: a gift to the player. Now only its 5s, 6s and 7s are stitched, and your piece's fate is unchanged.
22. **Seen Is Spent ranks by printed rank** and breaks ties by position, so no one chooses and nothing is random.
23. **No ordeal is dealt twice in one descent.**

---

## 6. Review (2 December 2026)
A skeptic's pass over every ordeal for honesty, soft-locks, duplicates, exact lines, how cleanly it builds, and whether it is fun. What changed:

**Cut or reworked (the count goes from 27 to 26).**
- **The Locked Case** cut: it almost never binds, and an early attack on the Volume was a cheap way to find it. **Out of Place** takes its place in the Curator's deck (your pieces fight one rank lower on its two back rows; it punishes the deep spear and sits well beside the Curator's formation).
- **The Outgrowing** cut: with ranks topping at 7 it was the Unpicker's doctrine (its 7 beats yours) in other words.
- **False Giants** cut: the faces marked where the traps were, and the walled Lodger's ring of faces pointed at its Volume. **Moving Day** takes its place (every 4th turn the horrors swap two of your pieces that stand side by side, chosen from their own view).
- **Seen Is Spent** reworked: the first form (a face-up piece cannot attack a face-down one) could leave a side with no hidden attacker before a hidden Volume, which is a fight nobody can win. The new form: every 6th turn your highest face-up piece of rank 5 or more falls.
- **The First Stitch** reworked: the first form spared both sides, so every first attack was a free, safe look at a horror (a gift). Now only its 5s, 6s and 7s are stitched, once each, mended or not, and the stitch is a stage of `decide`, so the odds on screen and the AI see it.

**Honesty.**
- **Giving way leaks, so it is written down** (D-lapse). A gate that gives way is decided on the true pieces and tells the other side that nothing the gate spared could move; that is now a `ruled` fact on each hidden piece, shown on its card. The Frost and The Pinning never freeze your last rank with a living mover (a public count), so they give way only when the free pieces are boxed in.
- **The Undertow** compels on public facts (a moved piece beside a horror), not on whether that piece can attack: the first form would have outed a walking trap that stood beside a horror without compelling.
- **The Rider** chooses among pieces marked `moved` by public facts only; if the ridden piece cannot move (a walking trap), it is shown, since the horrors would read why.
- **No marker tells** (1.3): markers that depend on a hidden piece's kind are drawn only in their owner's view, and The First Stitch's thread is drawn only on shown horrors. Harness checks 8 and 9 test both.
- **Pieces an ordeal moves are not marked `moved`** (D-moved: Moving Day, the Vault's float), so `moved` never lies.
- **The Frost's facts add up**: a piece moved under six different frosts is named by elimination. That is honest, and the entry now says so and tells the player how to avoid it (question 1 below).
- **The Heavy Coat** is the one rank bend a view cannot compute for a hidden piece; it is honest by not knowing, and the harness's check 3 now allows for hidden abilities as it must already.

**Soft-locks and unwinnable fights.** Seen Is Spent's first form (above). The Brand on your 3s or your traps may never be paired with a walled master (a Terrors pairing). Two gates are never drawn together as a second ordeal. The Drowning Vault's float now has a place to go when the next row is full.

**Duplicates.** The Outgrowing (above). No ordeal is dealt twice in one descent (The Looking-Glass sits in two decks, Floors III and IV).

**Lines made exact.** Old Habits (same rank, or a trap, or your Lullaby), Skin for Skin and The Glutton (movers, not traps), Close Quarters (a garbled clause; the strike and Ironclad hold), The Heavy Coat (curses aside), The Undertow (the public trigger), The Ebb (movers), The Lesser Hand (Ironclad holds), Candles for the Dead (a candle burns all fight and catches whoever stands by it later), The Turning Glass ("every 5th turn" did not match turns 6 to 10; the line now names the turns), The Frost and The Pinning (never your last rank). Section 2.5's weight-by-floor rule contradicted the decks (Wet Powder is a 1 on Floor III) and now says dealing ignores weight. Floor VI's third layout has an Eye on row 2, which the Vault entry had wrong.

**Questions only the owner can answer.**
1. **The Frost and what moving shows.** Under the Frost, a hidden piece that moves while your 6s are frozen is known not to be a 6, and those facts add up. That is honest (the rule is public, and the player sees each fact on his piece's card), but it makes movement a way to name a piece, where the standing rule has movement as a hint. Keep it, or have the horrors set those facts aside (they would then play below what the rules let them know, which is allowed but weaker)?
2. **The flip and the 2s.** Under the Looking-Glass your runners (2s) fight as 6s and still fly any distance, and your 1s fight as 7s and keep the strike. That is the point (a 1-and-2 army shrugs the flip off, a 7-stack is in trouble), and the host is priced at fighting rank, but a flying 6 is new to the game. Keep "every rank keeps its work" (decision 6), or let a flipped runner walk?


## 7. The owner's answers (2 December 2026)

Shown the list of 26 and the two questions in section 6, the owner answered "Both are fine": under the Frost and the Pinning the horrors use the facts "it moved while that rank was frozen, so it is not of that rank", which may add up to name a piece; under the Looking-Glass a flipped runner keeps its flight. The decisions in section 5 drew no objection.
