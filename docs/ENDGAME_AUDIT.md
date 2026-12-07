# Endgame pursuit audit (the combat rules on)

How fights end now that every fight plays the combat rules (js/combat.js; js/run.js `combatOf`): how long the side that
will win takes to finish once it knows where the other's Volume is, how often fights stall, how the horrors' hunter
(js/ai.js, the `endgame` layer, docs/AI.md 3.8) and the playtest bot close in on a Volume, and what pressure and the
two-action turn change. Read and measured on 6 December 2026. Nothing in js/ai.js was changed for this audit (the AI
agent owns it). Section 9 holds the recommendations, most important first.

## 1. In short

1. **Fights end by the Volume.** Of 42 classic fights, 41 ended with a Volume taken and 1 with a side out of movers; of
   42 fights with the rules, 41 by the Volume and 1 with a side stuck. None reached the ply cap and none ended on two
   passes. The stalls are not loops (a position repeated at the player's turn start in 7 rounds of all the classic
   fights and 5 with the rules, never more than twice) but **standstills**: a side that knows where the other's Volume
   is sits two to six squares from it for tens of rounds.
2. **The combat rules shorten fights and pursuits.** Mean rounds a fight: 40.0 classic, 26.3 with the rules. Once the
   winner knew the loser's Volume to the end of the fight, the player's side finished in 9.7 rounds on average with the
   rules (14.1 classic), and the horrors in 24.1 (30.2 classic). The controlled chase (section 6) shows why: the second
   action moves a second pursuer, and pressure shows a hidden Volume after 12 quiet rounds.
3. **The horrors know, and still do not take.** With the rules the horrors knew the player's Volume at some point in 21
   fights and won 7 of them (classic: 18 and 10); the player knew theirs in 29 and won 23 (classic: 19 and 14). In five
   fights in each mode the horrors knew the player's Volume for 20 rounds or more and lost.
4. **Their hunter seldom runs.** It is on only from skill 4 (ordinary fights from Floor V, elites from Floor IV, masters
   from Floor III) and only once a side has five movers or fewer; knowing the player's Volume does not switch it on. It
   ran in 9% (rules) and 8% (classic) of the horrors' decisions, while they called their phase Hunting in 52% and 64%.
5. **A guarded Volume gives the hunter no road.** Its walk (`huntD`) treats the other side's pieces as walls, so a
   Volume whose open sides are guarded has no path at all and `huntStep` scores 0 for every move. The general pull
   toward a likely Volume is small (0.8 to 1.2 × its Volume probability × 1/(d + 0.5)) and counts squares in a straight
   line, which has local minima behind shelving.
6. **Under the two-action turn the horrors often stop after one action.** They took End turn in 22% of their turns, and
   in 37% of the turns in which they knew the player's Volume (`chooseEndTurn`: no move scores above standing still).
   One piece takes at most one of a turn's two actions (they are by two different pieces), so a skipped second action
   is a whole pursuer lost.
7. **Balance moved toward the player.** The horrors won 12 of 42 classic fights and 7 of 42 with the rules (the
   playtest bot, light setting, section 2). The samples are small, but the direction matches points 3 to 6.

## 2. Method

Scripts (kept outside the repository, in the session's scratchpad: `endgame/measure.js`, `analyze.js`, `analyze2.js`,
`table.js`, `chase.js`, `chase-analyze.js`) ran on a copy of `js/` and `tools/playbot/` taken at 18:41 (js/ai.js md5
`bce8ca6b…`), because js/ai.js, js/search.js and js/combat.js were being edited by other agents during the run. The
endgame code read below (`ENDGAME`, `situation`, the hunter and `huntStep` in `scoreMoves`, `positional`'s pull,
`chooseEndTurn`) is the same in the working tree at the time of writing. The victory conditions being added to
js/combat.js (the Breach, the Rout) were not in the copy: they are another way to end a fight and want measuring again.

**Whole fights** (`measure.js`): the playtest bot's single-fight set-up (`tools/playbot/sim.js` `playFloorFight`:
`Run.newRun({ seed })`, the floor's standard party, `Run.setupFight`, the bot's lineup and placement, `Run.beginFight`),
then the bot's own loop (`player.act`, `Run.useAction`, `Run.playerMove`, `Run.enemyMove`) with its ply cap of 400.
- *rules*: `run.combat` unset, so every fight plays every combat rule and the condition it is dealt (the Manuscript or
  the Shelves), as in a descent. *classic*: `run.combat = {}`.
- The player: `makePlayer('smart', { samples: 4, depth: 6 })`, the "light" bot (the default 8 worlds and 8 plies cost
  about 1.5 s a ply under the rules on the shared machine). A smaller check with the default bot is in section 3.
- The horrors: as the game plays them, at their own skill (Floor I 0 ... Floor VI 5; an elite one more, a master two
  more), full search.
- Seeds 101–106 for each floor's ordinary fight in both modes (Floors I to VI), 201–203 for Floor III's master, 301–303
  for a Floor V elite: 42 fights a mode.
- Read at the start of each player turn: material (players.js `pieceValue`), movers, each side's knowledge of the other's
  Volume (shown with its own face, or the only candidate left by the pencil marks on that side's own view, `Deduce`; a
  disguise is not knowledge), the walking distance (round water and shelving, through pieces) from that side's nearest
  mover to the other's Volume, the pressure stage, and the position (for repetition). For each horror decision, its
  `ev.ai` (phase, endgame, why, hunter) and its action.
- *The winner knew the Volume to the end*: from that round to the fight's end, every reading had the winner knowing the
  loser's Volume. *Flat chase rounds*: rounds after that in which the chase distance did not shrink.
- *Clearly ahead by material* (the eventual winner at 1.5 times the loser's material and 3 points ahead, to the end)
  was read too, but seldom holds from Floor IV on, where most fights are won by the Volume near parity; it is left out.

**The chase lab** (`chase.js`): the same set-up on Floor II's boards (no Eyes in the Wall, which can show a Volume at
the start), cut down at once to an endgame: the chasing side keeps its three highest movers, the defending side its
Volume, its two lowest movers and its traps; the Volume's disguise comes off and it is either shown or left hidden among
the defender's unmoved pieces. Played to the end or 60 rounds, every combat rule on (rules) or none (classic).

Caveats: six fights a floor and mode is little; the bot does not use End turn, the Probe or the swap, and its own hunt
is off (`cfg.hunt`); the machine was shared, so times are not comparable between runs.

## 3. How fights end

| Fight | Rules | n | Seeds | Skill | Player wins | Ends (Volume/movers/stuck/two passes/cap) | Rounds med (mean) | Winner knew the Volume to the end | Rounds from then to the end, med (mean, max) | Flat chase rounds, mean | Pressure stage ≥1 / ≥2 / 4 | Horrors' End turns a fight | Horrors' decisions under the endgame layer |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F1 fight | classic | 6 | 101–106 | 0 | 6 | 6/0/0/0/0 | 16 (15.2) | 2 | 0 (1.5, 3) | 0.5 | 0/0/0 | – | 0% |
| F1 fight | rules | 6 | 101–106 | 0 | 6 | 6/0/0/0/0 | 10 (11.3) | 4 | 1 (1.8, 4) | 0.3 | 1/0/0 | 3.0 | 0% |
| F2 fight | classic | 6 | 101–106 | 1 | 6 | 6/0/0/0/0 | 15 (24.7) | 3 | 0 (5.7, 17) | 4.3 | 0/0/0 | – | 0% |
| F2 fight | rules | 6 | 101–106 | 1 | 6 | 6/0/0/0/0 | 14 (19.2) | 2 | 1 (6.0, 11) | 2.5 | 3/0/0 | 5.2 | 0% |
| F3 fight | classic | 6 | 101–106 | 2 | 6 | 5/1/0/0/0 | 25 (35.8) | 4 | 11 (24.5, 57) | 19.8 | 0/0/0 | – | 0% |
| F3 fight | rules | 6 | 101–106 | 2 | 6 | 6/0/0/0/0 | 19 (22.8) | 6 | 3 (9.5, 27) | 6.5 | 5/3/1 | 3.0 | 0% |
| F3 master | classic | 3 | 201–203 | 4 | 2 | 3/0/0/0/0 | 52 (50.7) | 2 | 8 (10.5, 13) | 6.0 | 0/0/0 | – | 22% |
| F3 master | rules | 3 | 201–203 | 4 | 2 | 3/0/0/0/0 | 42 (33.7) | 2 | 4 (12.0, 20) | 6.5 | 2/2/1 | 6.3 | 23% |
| F4 fight | classic | 6 | 101–106 | 3 | 5 | 6/0/0/0/0 | 42 (49.5) | 3 | 9 (14.0, 26) | 9.3 | 0/0/0 | – | 0% |
| F4 fight | rules | 6 | 101–106 | 3 | 5 | 6/0/0/0/0 | 15 (20.5) | 4 | 4 (7.5, 16) | 5.5 | 4/2/0 | 1.5 | 0% |
| F5 fight | classic | 6 | 101–106 | 4 | 1 | 6/0/0/0/0 | 38 (57.8) | 4 | 47 (53.5, 84) | 44.5 | 0/0/0 | – | 19% |
| F5 fight | rules | 6 | 101–106 | 4 | 5 | 6/0/0/0/0 | 33 (38.5) | 5 | 12 (22.6, 55) | 16.2 | 4/4/1 | 8.8 | 16% |
| F5 elite | classic | 3 | 301–303 | 5 | 0 | 3/0/0/0/0 | 39 (46.3) | 2 | 12 (30.5, 49) | 26.5 | 0/0/0 | – | 0% |
| F5 elite | rules | 3 | 301–303 | 5 | 1 | 3/0/0/0/0 | 42 (41.0) | 3 | 22 (21.3, 25) | 16.3 | 3/2/1 | 13.7 | 19% |
| F6 fight | classic | 6 | 101–106 | 5 | 4 | 6/0/0/0/0 | 37 (48.3) | 4 | 1 (11.0, 37) | 7.0 | 0/0/0 | – | 14% |
| F6 fight | rules | 6 | 101–106 | 5 | 4 | 5/0/1/0/0 | 28 (34.5) | 4 | 8 (21.5, 48) | 18.0 | 5/3/1 | 9.3 | 5% |

A check with the default bot (8 worlds, 8 plies): Floor IV classic, seeds 101–110: 7 player wins, all 10 by the
Volume, 41 rounds median (mean 47.4); Floor IV rules, seeds 101–103: 3 player wins by the Volume, 14 median (17.0);
Floor VI rules, seed 101: a player win by the Volume on round 62, pressure at stage 2 from round 46. The light bot's
Floor IV figures (42 (49.5) classic, 15 (20.5) rules) agree.

What the table says:
- Floors I and II end fast either way: the bot often takes the horrors' Volume before its marks single it out (a strike
  at a hidden back-row piece; the shortest fights, two to four rounds, were runner raids), and the horrors, at skill 0
  and 1, never hunt.
- From Floor III on, pursuits get long once the Volume is known, longest where the horrors chase. Classic Floor V: the
  horrors knew the player's Volume in four of six fights and took 12, 47, 71 and 84 more rounds to take it (seeds 105,
  106, 102, 101). Seed 102: the player's Volume was shown from round 1; their nearest piece (a 3) then stood four squares
  off it for some fifty rounds with nine movers a side (the endgame layer off: more than five movers). With the rules the
  same seed ended on round 33, after pressure's stage 2.
- Classic Floor VI, seeds 101 and 102: the horrors knew the player's Volume from round 1 (an Eye showed it), closed to
  three squares and then two, stayed there (seed 101: three squares from round 8 to 35) and lost on rounds 41 and 37,
  with six or more movers a side (the endgame layer off). Floor IV seed 104: they knew it from round 27 and lost on round 94.
- With the rules most medians are shorter and the flat rounds fall. The exceptions are the stronger horrors: Floor VI
  (seed 105: they knew the player's Volume from round 18, took End turn 37 times, and took it on round 66) and the
  Floor V elites (they took End turn 11 to 18 times a fight).

## 4. The horrors' hunter (js/ai.js)

As read in the code:
- `situation(view)` sets `endgame` when the profile holds the `endgame` layer (skill 4 and up) and either side has
  `ENDGAME.movers` (5) movers or fewer. `ENDGAME.turn` (40) is declared and docs/AI.md 3.8 says "or from turn 40", but
  `situation` never reads it.
- With `endgame` on, `scoreMoves` takes the opponent piece with the highest Volume probability as the candidate, and as
  the hunter the cheapest mover of theirs that beats the candidate's likely kinds (a 3 when it may be a trap). The hunter
  earns `ENDGAME.path` (0.4) for each square it closes on a walk from the candidate round water, round passages the
  Shelves close within the round, **and round every piece of the other side** (their own pieces are taken to stand
  aside). A position made twice before costs 0.5; a trade must raise the lead.
- Without it, the only draw toward a Volume is `positional`'s pull: Volume probability × 0.8 (× 1.5 in the Hunting
  phase) × 1/(d + 0.5), d in straight-line squares, for every piece alike.
- The search's `endgame` gate (js/search.js: at most 10 movers in all, or fewer than 15 turns' worth of the clock)
  decides only whether to search, not what to score.

Measured:
- Decisions with the layer on: 9% with the rules, 8% classic; 16 to 23% in the Floor V fights, Floor III's master and
  (with the rules) the Floor V elites. The hunter moved 71 times (rules) and 51 times (classic) in 42 fights each. Their
  phase was Hunting in 52% (rules) and 64% (classic) of their decisions: they had narrowed the Volume down, but the
  hunter stayed off.
- In the chase lab (section 6), with the Volume shown and three chasers, skill 4 took the Volume in 14.6 rounds on
  average in the classic game (2.3 rounds a square of starting distance), skill 2 in 23.9 (3.7 a square); with the
  rules 10.2 and 10.6 (1.7 and 1.8 a square).

Why the chases stand still (the long fights above, read round by round): the nearest chaser stops two to six squares
from the Volume, beside or behind the pieces that guard it, and stays. The hunter's walk cannot pass a guard, so it
scores nothing; the pull is worth a few hundredths a step, less than what the guards' unknown kinds cost in danger; and
under the rules the second action is often skipped (End turn) because nothing else scores above zero.

## 5. The player's bot

`tools/playbot/players.js`: the smart bot plays a one-ply shortlist out to 8 plies (light: 6) over 8 (light: 4) worlds
drawn from its own marks. Its evaluation pulls every mover toward each world's Volume (0.6/(1 + d)); `huntApproach` and
the clock's hunt term are off by default (`cfg.hunt`). It never takes End turn, the Probe or the swap, so under the rules
it always makes both actions when it can.

Measured: with the rules it knew the horrors' Volume to the end in 23 of its 35 wins and finished 6 rounds (median)
after; classic 14 of 30 and 8. Its long chases stand two to six squares off for ten to forty rounds (classic Floor III
seeds 101 and 106, rules Floor III seed 105, Floor IV seed 104 and Floor V seed 105): the look-ahead does not reach a
capture behind a hidden guard, and the guard may be a trap or an officer.

## 6. The chase lab

Endgame from round 1: three chasers against a Volume, two low movers and the traps, on Floor II's boards. Rounds count
from the cut. "Chaser wins (by the Volume)": all the chaser's wins, and in brackets those by taking the Volume; the rest
left the defender no mover. The player chasing is the light bot against skill-4 horrors.

| Volume | Chaser | Rules | Seeds | n | Chaser wins (by the Volume) | Defender wins | 60-round cap | Rounds to the end, med (mean) | Volume wins: rounds, med (mean) | Rounds a square of starting distance (Volume wins) | Flat rounds, mean | Horrors' End turns a chase | Pressure stage ≥2 at the end |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| shown | horrors (skill 2, one ply) | classic | 501–520 | 20 | 18 (11) | 2 | 0 | 17 (22.9) | 24 (23.9) | 3.7 | 15.3 | 0 | 0 |
| shown | horrors (skill 2, one ply) | rules | 501–520 | 20 | 16 (7) | 4 | 0 | 9 (10.4) | 10 (10.6) | 1.8 | 4.8 | 1.1 | 2 |
| shown | horrors (skill 4, one ply) | classic | 501–520 | 20 | 19 (18) | 1 | 0 | 13 (14) | 14 (14.6) | 2.3 | 6.8 | 0 | 0 |
| shown | horrors (skill 4, one ply) | rules | 501–520 | 20 | 18 (10) | 2 | 0 | 9 (8.8) | 10 (10.2) | 1.7 | 2.7 | 0.5 | 0 |
| shown | horrors (skill 5, search) | classic | 701–708 | 8 | 7 (5) | 1 | 0 | 10 (11.4) | 12 (14) | 2.1 | 5.4 | 0 | 0 |
| shown | horrors (skill 5, search) | rules | 701–708 | 8 | 8 (3) | 0 | 0 | 8 (8.3) | 9 (9) | 1.6 | 1.9 | 0.5 | 0 |
| shown | player (light bot) | classic | 601–612 | 12 | 11 (8) | 1 | 0 | 9 (9.8) | 8 (9.3) | 1.6 | 4.5 | 0 | 0 |
| shown | player (light bot) | rules | 601–612 | 12 | 10 (6) | 2 | 0 | 9 (8.6) | 7 (8.3) | 1.3 | 3 | 2 | 0 |
| hidden | horrors (skill 2, one ply) | classic | 501–520 | 20 | 15 (7) | 1 | 4 | 19 (26.6) | 11 (22.9) | 3.6 | 18.9 | 0 | 0 |
| hidden | horrors (skill 2, one ply) | rules | 501–520 | 20 | 16 (9) | 4 | 0 | 16 (17.1) | 18 (20.7) | 3.3 | 8.1 | 7.6 | 10 |
| hidden | horrors (skill 4, one ply) | classic | 501–520 | 20 | 19 (9) | 1 | 0 | 15 (17.4) | 23 (20.3) | 3.4 | 10.3 | 0 | 0 |
| hidden | horrors (skill 4, one ply) | rules | 501–520 | 20 | 18 (7) | 2 | 0 | 9 (11.9) | 19 (17) | 2.6 | 5.7 | 2.1 | 2 |
| hidden | horrors (skill 5, search) | classic | 701–708 | 8 | 6 (3) | 2 | 0 | 11 (14.9) | 11 (17.7) | 3.1 | 8.5 | 0 | 0 |
| hidden | horrors (skill 5, search) | rules | 701–708 | 8 | 7 (3) | 1 | 0 | 6 (7.9) | 8 (9.7) | 1.7 | 2.5 | 0.1 | 0 |
| hidden | player (light bot) | classic | 601–612 | 12 | 10 (3) | 2 | 0 | 12 (17.3) | 10 (9.7) | 1.9 | 10.8 | 0 | 0 |
| hidden | player (light bot) | rules | 601–612 | 12 | 12 (2) | 0 | 0 | 9 (10.8) | 14 (18.5) | 3.2 | 4.8 | 1.7 | 1 |

Read:
- **Shown Volume, the horrors chasing**: the rules cut the time to the end from 14.0 to 8.8 rounds at skill 4 and from
  22.9 to 10.4 at skill 2, and the flat rounds from 6.8 to 2.7 and 15.3 to 4.8. Skill 2 (no endgame layer) gains the
  most: the second action is its second pursuer. With the rules about half the chaser's wins come by destroying the
  defender's last movers rather than by the Volume: two actions a turn also hunt the defender's pieces down.
- **Hidden Volume**: the rules cut the end from 17.4 to 11.9 rounds at skill 4 and from 26.6 to 17.1 at skill 2 (whose
  classic chases reached the 60-round cap four times in 20); pressure's group of four came in 10 of 20 skill-2 chases,
  which took End turn 7.6 times a chase.
- **The full search** (skill 5) is fastest: 8.3 rounds with the Volume shown, 7.9 hidden, with the rules.
- **No single piece makes more than one move a round** under the rules (two actions, two different pieces; a runner's
  move may cover several squares); the best measured was 1.3 rounds a square (the bot) and 1.6 (skill 5). The gain has
  to come from a second pursuer or a guard-breaker.

## 7. Pressure and the two-action turn

- Pressure (js/combat.js: a warning after 4 quiet rounds, a group of four holding each Volume at 6, of two at 9, both
  Volumes shown at 12; progress is a new low in the pieces standing, a piece shown for the first time, or a side's mover
  reaching a row nearer the other's back row than it ever did) reached a stage in 27 of the 42 rules fights, stage 2 in
  16 and stage 4 in 5. In the long chases it came during the standstill: a chaser walking along the back row toward a
  Volume reaches no new row, so it is a quiet round, which is what the counter is for.
- Stage 4 ends fights soon after: Floor III seed 105 (shown at round 29, taken at 32), Floor III's master seed 201 (22,
  42), a Floor V elite seed 301 (32, 37), Floor V seed 105 (62, 77), Floor VI seed 105 (35, 66: the horrors took End
  turn 37 times that fight).
- The two-action turn lets a side move two pursuers, or a pursuer and a guard-breaker. The horrors' End turn habit gives
  much of that back (section 1, point 6). The bot always takes both actions.
- Repetition is rare either way (section 1, point 1).

## 8. Runners

Runners (the 2s, who move any distance in a straight line) made about a fifth of each side's moves, and about a tenth in
the last third of a fight, in both modes. On Floors I and II they win fights outright: the shortest fights were runner
raids on a hidden back row. In an endgame with the Volume known, every mover beats it, so the horrors' hunter is their
cheapest mover, often a runner, whose long moves close many squares at once; against a guarded Volume a runner cannot
break the guard, one more reason the chase stands still. Neither side keeps a runner back as a late scout on purpose
(the horrors' `reserve` moth stops once they are Hunting).

## 9. Recommendations

### For js/ai.js (the AI agent), most important first

1. **Start the hunt on knowledge, not on head-count.** Turn the endgame's hunter (and its no-repetition term) on when a
   candidate's Volume probability reaches about 0.9 (shown, or one candidate left by their marks), when pressure's group
   of two names it (stage 3), or from `ENDGAME.turn`, besides the five-mover rule; and at every skill that holds `hunt`
   (1 and up), keeping the trade rule at skill 4. Evidence: classic Floor V seeds 101, 102, 106 (known at rounds 32, 1,
   30; taken 84, 71, 47 rounds later, the layer on in under a fifth of their decisions); classic Floor VI seeds 101, 102
   and Floor IV seed 104 (known from rounds 1, 1, 27, never taken); 7 wins in 21 fights with the rules in which they
   knew it.
2. **Give the hunter a road through guards.** In the walk (`huntD`), let the other side's pieces be passable at a cost
   (2 steps, say, and more for a piece the hunter's kind may lose to by their marks) instead of walls; choose the hunter
   by path cost plus that risk rather than cheapest first; and let the guard on its path be the attack it is drawn to.
   Use the same walk for the Volume pull in `positional`, which counts straight-line squares now.
3. **Use both actions in a hunt.** Under the two-action turn the second action re-picks a hunter among the pieces still
   free, which is right; make it an escort (a mover that beats the likely kinds of the first guard on the hunter's path,
   or a second hunter round the other side of the shelving) and score its approach too.
4. **Do not End turn during a hunt.** `chooseEndTurn` stops when no move scores above zero; while hunting, end the turn
   only when no move closes on the candidate or its first guard (37% of their turns with the player's Volume known
   ended after one action; Floor VI seed 105: 37 End turns in a 66-round fight).
5. **Escalate a standstill.** The pressure memo's quiet count is public (`s.memo.enemy.pressure.quiet`): while hunting,
   raise `ENDGAME.path` with it, so a chase that stalls presses harder instead of waiting for stage 4.
6. **Read the pressure groups as candidates.** Stages 2 and 3 give a zone (`fx.zone`) of four and two pieces; check that
   the weighted marks keep it (`weighBeliefs`) and let the hunter take the group's nearest member by path, not only the
   likeliest.
7. **Tidy**: read or remove `ENDGAME.turn` (docs/AI.md 3.8 promises "or from turn 40").
8. **Measure again** with the default bot and more seeds before tuning the numbers: the balance moved toward the player
   with the rules (the horrors won 12 of 42 classic, 7 of 42 with the rules).

### For the player's side of the interface (the UI agent), most important first

All of these only with the deduction setting on (marks or odds), off by default, read from the player's own view and
pencil marks, and drawn as board marks rather than words (CLAUDE.md: little on the screen, the game not upfront with
advice).

1. **A pursuit route.** With a soldier chosen, pointing at the horrors' Volume (shown, or the only candidate left by the
   marks) sets a route to a square beside it, as routes do now for an empty square: the shortest way round the shelving,
   kept and stepped with Follow route (R). Where horrors shut the way, the route ends at the first of them, so the player
   sees which guard stands in it.
2. **Mark the Volume candidates.** When three or fewer of the horrors' pieces may still be the Volume by the marks (or a
   pressure group names them), outline them with one skin asset (drawn in js/skin.js, shown in tools/skin-preview.html),
   a stronger frame when one is left.
3. **Show what the turn still allows.** Under the two-action turn the turn-using actions (Prod, Survey, Fortify, Pick and
   shovel, the Shaft, the Whistle, Burrow) are now open after the maneuver for a soldier that has not acted
   (js/rules.js, test/coord-actions.test.js): the contextual buttons should offer them then, and a soldier that has
   acted should read as spent. Their texts in js/content.js still say "Each prod costs your turn" and "It costs your
   turn"; with the two-action turn it is one of the turn's two actions.
4. **Pressure's next stage.** The pressure chip could give the rounds left to the next stage on hover and outline the
   group it gave.

### For the bots and the measurements (the triage agent)

1. The smart bot never takes End turn, the Probe or the swap, and its hunt is off: give it a hunt once the Volume is
   known (and a way past a guard), or its pursuits will keep standing at three squares.
2. Add the per-round readings used here (each side's knowledge of the other's Volume, the chase distance, the pressure
   stage) to tools/playbot/telemetry.js, so `analyze.js` can report pursuit time.
3. Count the horrors' End turns from `ev.action === 'endTurn'` (a pass under the two-action turn sets `ev.endTurn`; End
   turn does not).

## 10. Other findings

- The bot sometimes places its Volume where an Eye in the Wall sees it at the start: on boards d5b and d6b
  it stood at (5,4) or (5,5), beside the Eye at (4,4) or (4,5), in classic Floor V seed 102, Floor VI seeds
  101 and 102, and rules Floor V seed 102, Floor VI seeds 101 and 102 (checked by replaying their set-up); the horrors
  then know it from round 1. This inflates the horrors' knowledge on Floors V and VI in these runs; the bot's placement
  (tools/playbot/players.js) is worth a look (the game itself gives no setup warnings, by the owner's rule).
- A side's knowledge of a Volume can be lost again (a reading of "known" followed by two candidates): a trade or a false
  face rewrites the marks. The tables count knowledge only when it held to the end.

## 11. After the fixes

(Section 10 above already held the other findings, so the before/after record is this section.) Made and measured on
6 December 2026 by the AI agent, in js/ai.js (and one marked block in js/run.js for the intention clue). Everything
below is read only under the combat rules (a fight holding any of `Engine.COMBAT_RULES`): classic play is decision for
decision what it was (test/ai-combat.test.js's recorded fixtures and its comparison with the committed AI pass, and
test/ai-fast.test.js's reference scores). Tests: test/ai-endgame.test.js.

### What changed (section 9's list, in order)

1. **The hunt starts on knowledge.** From skill 1 (the `hunt` layer) the hunter and its no-repetition term run once a
   piece of yours is the Volume at 0.9 or more by their (weighted) marks, from pressure's group of two (stage 3), or
   from turn 40 (`ENDGAME.know`, `stage`, `turn`). The trade rule (+10 × Δlead) stays with the endgame layer (skill 4),
   which under the combat rules also starts from turn 40, so `ENDGAME.turn` is now read and docs/AI.md 3.8 says so.
2. **A road through guards.** The walk (`walkCost`, Dijkstra; `walkInt`, its whole-number twin with Dial's buckets)
   passes a piece of yours at 1 + 2 steps, plus 4 × the chance the walker's kind loses to it by their marks. The hunter
   is the mover whose walk costs least (plus 3 steps for each whole chance it may fail to beat the candidate); the
   plain walk ranks them and the risk-weighed walk is made for the best two kinds. The first piece of yours on its walk
   (`firstOnWalk`) is an attack it is drawn to (0.4 × 3 × the chance it ends on the square). The general Volume pull
   in `positional` walks the same road for a piece at 0.1 or more (it counted straight-line squares).
3. **Both actions in a hunt.** Under two actions a turn an escort is named: the free mover likeliest (at least even) to
   beat or trade that first guard, walking toward it at 0.75 of the hunter's step; with no guard on the walk, a second
   hunter on its own walk.
4. **No End turn while hunting** if a move of the hunter's or the escort's still closes on the candidate or the first
   guard (`chooseEndTurn`, and the playouts' `skipAction`).
5. **A standstill presses harder.** The step's weight × (1 + 0.1 × pressure's public quiet count), at most × 3.
6. **The pressure groups are candidates.** With a group in force (stage 2's four, stage 3's two: a zone in their marks;
   `weighBeliefs` keeps it, test 3), the candidate is the member nearest a free mover of theirs by the walk, unless
   another is likelier by more than 0.1.
7. **Tidy.** `ENDGAME.turn` is read (combat rules only); docs/AI.md 3.8 and its "As built" rows agree.

The objectives (the Breach and the Rout) and the intention clue are described in docs/AI.md 3.8 (`OBJ`).

### Method

The same scripts as section 2 (kept in the session's scratchpad, `eg2/`: `measure.js`, `summary.js` over `analyze.js`,
`chase.js`, `chase-analyze.js`, and for the cost `snaps.js`, `bench-one.js`, `cost-run.sh`, `cost-sum.js`), adapted
to the tree of the day: the fights are dealt their condition and now their objective (js/run.js `objectiveOf`), the
measurement records the objective and the horrors' End turns (`ev.action === 'endTurn'`, and those taken while they
knew your Volume). "Before" is a copy of js/ and tools/playbot/ taken at 20:01 (js/ai.js md5 `4ceeab4d…`, the commit
`6e46471` plus nothing of mine), "after" the same with the new js/ai.js, js/run.js and js/content.js; **both play the
same bot** (the triage agent changed tools/playbot/players.js in between, so the after copy was given the before
copy's bot). Rules only: classic play does not change. Light bot (4 worlds, 6 plies), seeds 101–106 per floor
(ordinary fights), 201–203 for Floor III's master, 301–303 for a Floor V elite: 42 fights each. The chase lab:
Floor II's boards, the core rules named (`Run.COMBAT_RULES`: no condition, and no objective, since the cut would break
a Rout at once), the horrors chasing (skill 2 and 4 one ply, skill 5 with the search), the Volume shown or hidden.

### Whole fights (rules, 42 fights each)

| | Before | After |
|---|---|---|
| Player wins | 32 | 26 |
| Ends: Volume / Breach / Rout | 36 / 5 / 1 | 35 / 6 / 1 |
| Rounds, median (mean) | 19 (23.8) | 19 (22.3) |
| Fights in which the horrors knew your Volume at a reading: won by them | 7 of 17 | 12 of 19 |
| The horrors' wins: rounds from knowing your Volume (to the end) to the end, median (mean), n | 26 (29.4), 7 | 5 (13.8), 12 |
| ... their flat chase rounds after that, mean | 23.1 | 9.3 |
| Your wins: rounds from knowing theirs to the end, median (mean), n | 5 (10.1), 18 | 5 (6.5), 11 |
| The horrors' End turns a fight (while knowing your Volume) | 3.7 (1.9) | 2.0 (0) |
| Breach fights (8): your wins (by the Breach) / theirs (by the Breach) | 8 (5) / 0 | 6 (4) / 2 (2) |
| Rout fights (7): your wins / theirs (by the Rout) | 5 / 2 (0) | 5 / 2 (1) |

By floor (player wins before → after, of the fights listed): F1 6 → 6 of 6, F2 6 → 5, F3 6 → 4, F3 master 2 → 2 of
3, F4 5 → 3, F5 4 → 2, F5 elite 1 → 1 of 3, F6 2 → 3. Floor VI's three fights the horrors knew your Volume in took
43 (44.7) rounds from knowing to the end before and 16 (19.7) after; Floor V's 36 (one fight) before and 4 (19) over
four after.

Read:
- **Knowledge now converts.** The horrors won 12 of the 19 fights in which they knew your Volume (7 of 17), and
  finished 5 rounds (median) after knowing it rather than 26; the standstills (flat rounds) fell from 23 to 9. They no
  longer end a turn while knowing it.
- **Balance moved toward the horrors** (32 → 26 player wins of 42 against the light bot): section 1 point 7's drift
  toward the player under the rules is about undone. The samples are small; the measurement agent should re-measure
  with the default bot and the bot of the day.
- **The Breach**: the bot's runner raids still take most Breach fights at Floors II and III (skills 1 and 2: a runner
  down an open column beats the light piece standing on the back row, and nothing of theirs stands beside it), but they
  last longer (Floor VI seed 103: round 6 → 19; Floor II seed 106: 13 → 19) and the horrors now win two by the Breach
  themselves (Floor IV seeds 102 and 106).

### The chase lab (rules, the horrors chasing)

| Volume | Skill | n | Chaser wins (by the Volume): before → after | Rounds to the end, mean | Rounds a square (Volume wins) | Flat rounds, mean | End turns a chase |
|---|---|---|---|---|---|---|---|
| shown | 2, one ply | 20 | 19 (9) → 18 (14) | 10.8 → 8.8 | 1.9 → 1.5 | 4.8 → 2.4 | 1.4 → 0.9 |
| shown | 4, one ply | 20 | 17 (9) → 18 (9) | 8.3 → 7.4 | 1.5 → 1.3 | 2.5 → 1.9 | 2.0 → 1.3 |
| shown | 5, search | 8 | 8 (3) → 8 (6) | 7.9 → 7.8 | 1.2 → 1.2 | 1.9 → 1.3 | 1.6 → 1.9 |
| hidden | 2, one ply | 20 | 15 (8) → 17 (10) | 17.7 → 15.8 | 2.5 → 2.6 | 9.4 → 7.9 | 9.0 → 7.5 |
| hidden | 4, one ply | 20 | 18 (10) → 17 (8) | 12.4 → 8.4 | 2.7 → 1.7 | 5.8 → 2.6 | 3.3 → 1.1 |
| hidden | 5, search | 8 | 8 (4) → 8 (4) | 7.9 → 8.5 | 1.5 → 1.3 | 2.3 → 2.5 | 1.9 → 1.4 |

(The chase script counts a pass's `ev.endTurn` and End turn's `ev.action` alike, before and after.) The one-ply
hunters gain most: skill 2 with the Volume shown takes it in 14 chases of 20 rather than 9, skill 4 with it hidden ends
in 8.4 rounds rather than 12.4. The search (skill 5) was already near its floor of about 1.2 rounds a square.

### What it costs

The decision cost on the horrors' own saved decisions (`snaps.js`: the naive bot against them, seeds 21–23, every
horror decision of each floor's ordinary fight, classic and with every rule; 60–145 decisions a floor), each decided
by the before and the after code in separate processes. On all 1128 of them (classic and rules) the final code,
with its faster walks (below), decides exactly as the code the fights above were measured with; in the classic rules
before and after decide alike (test/ai-combat.test.js).

Work done (deterministic: callgrind's instruction count under `node --jitless`, a sample of each floor's rules
decisions, less the same sample's loading and copying alone): Floor I +4.3%, II +10.7%, III +2.5%, IV +7.8%,
V +2.2%, VI +6.6%.

CPU time (ms a decision and a turn, the median of three alternating runs of each, every decision decided twice; the
machine was shared and loaded, and the classic rows, the same code before and after, show its noise: single pairs of
runs differed by up to a quarter):

| Floor | Classic: ms a decision (= a turn), before / after | Rules: ms a decision, before / after | Rules: ms a turn, before / after |
|---|---|---|---|
| I | 1.8 / 1.8 | 2.5 / 2.6 | 5.0 / 5.2 |
| II | 1.7 / 1.6 | 3.9 / 4.0 | 8.0 / 8.1 |
| III | 2.0 / 1.6 | 4.9 / 6.3 | 9.9 / 12.7 |
| IV | 6.9 / 6.5 | 6.6 / 8.0 | 13.5 / 16.4 |
| V | 27.7 / 27.3 | 22.5 / 24.8 | 45.1 / 49.7 |
| VI | 72.1 / 72.0 | 74.2 / 85.7 | 151.6 / 175.2 |

(The previous agent's classic figures were 3.3–3.8 ms on Floors I–III, 38 on IV–V and 108 on VI a turn, with every
rule 11–18, 49–56 and 209; these are lower because the time is the process's CPU time, not the wall clock.) The CPU
times scatter: on the final code a second set of three alternating runs on Floors II–IV gave per-turn ratios of 1.08,
0.97 and 1.08 (the table: 1.01, 1.28, 1.21), while in the classic rows, identical code, single pairs of runs ran from
0.76 to 1.13. The profiler puts the new code paths at about 2–3% of a decision on Floor VI (the walks, `walkInt`, are
most of it). The instruction counts are the steadiest reading, and they stay within the 15% asked on every floor.

What keeps it there: the walks are kept with the view (`WALKS`: a decision scores the same view two or three times),
each piece's walk is kept on its marks record for the call, the plain walks use Dial's buckets (`walkInt`, the same
costs as `walkCost`, test 2), the hunter's risk-weighed walks are made for its best two kinds only and kept with the
view, and the objectives' terms are asked only while an objective is held.

### Left open

- The Breach at the lowest skills: a weak piece of theirs on its own back row in an open column is now counted as an
  open square (test: "the Breach: ... guarded"), but the one-ply horrors cannot bring a guard two squares in one turn;
  the search (skill 3 and up) sees the end.
- The player's side (section 9's interface and bot lists) is untouched here.

## 12. The bot measurement's findings (7 December 2026)

The combat rules' bot comparison (tools/playbot/compare.js, 864 single fights with the quick bot, `fights-latest`)
turned up four things in the horrors' play. Fixed by the AI agent in js/ai.js, js/search.js, tools/playbot/players.js
and the plan's block in js/run.js. Under the classic rules only the last changes anything, and only in a position
with a pile (below). Each fix was replayed on the measurement's own seeds (compare.js `playJob`, the quick bot; a replay
of the old code gives the recorded fight move for move).

### A Watch master fight that ran out its bound

`watch`, seed 3, Floor VI master, full stage: 199 rounds, both Volumes shown, the only timeout. From round 24 the
horrors were hunting: the hunter was their hidden 6, shut in a pocket by water, their own Volume and their own trap,
behind two traps of yours; the escort named for the first trap was their sapper, on the other side of their Volume. The
walk (`walkCost`, `walkInt`) takes the walker's own pieces to stand aside in time, so the sapper's road to the trap ran
through its own Volume, and the long road round the water scored as a step away. Every move of theirs scored below
standing still, but a move of the hunt still "closed in", so End turn was barred, and a runner of theirs stepped to
and fro for 175 rounds. (Your bot, with a sapper and a runner against their shown Volume, did not take it either; that
is the bot's.)

Fix: `walkWalls`. The walker's own pieces that never stand aside, its Volume and its traps while they cannot step (no
walking traps, no step left), are walls in both walks. From the round-148 position the sapper now walks round the water
at once (its first step scores +0.40 where it scored -1.41) and reaches your traps on the far side in seven rounds; the
whole fight replayed ends in 52 rounds, the horrors' win. It changes nothing where no such piece stands on a walk, and nothing in classic play (the
walks are read only under the combat rules).

### Swap cycles

Seven fights in 432 had more than 10 swaps of theirs (23 at most) and ran 57 to 110 rounds. The cycle, from the worst
(`order`, seed 3, Floor VI elite: 23 swaps, 70 rounds): two martyrs of theirs, or a martyr and a sapper, traded squares
two turns apart, and back again. `chooseSwap` scores a swap as two half-steps, each by its piece, so a term that follows
a piece rather than a square paid for it: the hunter's step (+0.45) when the hunter stepped up and the other stepped back
to its square; the next turn the hunter was the other martyr, and the swap back paid the same. The no-swap-back rule
(js/combat.js) only bars the pair of the turn just before, and the scores are consistent with it (`A.targets` leaves the
pair out; the view carries `memo.swapped`; test: "never the pair just swapped").

Fix: a run of swaps must be worth more each time. The margin is 0.25 plus 0.25 for each swap of theirs in their last
six turns (`XP.swap.again`, `window`), counted from their own record (`g.aiPlan.swaps`: the turns they swapped on, by
the public count, kept by a save). Measured on the same seeds (quick bot):

| Fights | Swaps of theirs a fight (mean, max) | More than 10 | Rounds (mean, max) |
|---|---|---|---|
| the 16 with 6 or more swaps, before | 10.6, 23 | 7 | 45.2, 110 |
| the same 16, after (every fix of this section) | 3.8, 11 | 1 | 32.6, 62 |
| the same 16, every fix but this one | 8.3, 19 | 4 | 43.3, 117 |
| the 8 worst, this fix alone | 14.0 → 6.0, 23 → 11 | 7 → 1 | 59.0 → 45.4, 110 → 78 |
| 48 others drawn at random, before → after | 0.98 → 1.04, 5 → 8 | 0 → 0 | 17.5 → 17.3, 38 → 45 |

The one fight left above 10 (`grandarmy`, seed 2, Floor V elite: 11 swaps in 58 rounds) swaps different pairs, a 7 and
a 5, a 7 and a martyr, a few turns apart: no cycle.

### The intention's endings and the clue's rounds

An intention ended when a piece of it fell or changed sides, or when its pieces made no progress, and its clue was said
the round after. Its pieces are chosen by the horrors' hidden kinds, so the clue's timing told where they stood. Now a
fallen piece's place is refilled by the same rule, a press or probe keeps its target till its time, a bait ends `wait`
rounds after its fall, and the clue is said on a public schedule; docs/AI.md 3.8 ("The intention's clue") has the rules
and what remains. Tests: test/ai-endgame.test.js ("said on a public schedule", "over whole fights").

Since the final review (7 December 2026) the clue reads no intention at all: its type is the one their temperament
forms (a cunning host's bait a probe once the public count leaves no 6 or 7 of theirs), and a press's side is the third
of the piece of yours a press would take now (`AI.publicClue`, `AI.pressTarget`). The schedule is unchanged.

### Sampled worlds and piles

A sampled world (js/search.js `worldFromView`, and the bot's in tools/playbot/players.js) copied a view's pile count
without the dogs under it, so the world's own views offered pile moves the world refused, and the playouts ended there.
Refused moves before → after, Kennel fights: 48 → 0 in six classic fights (quick bot), 196 → 0 in four full-stage fights
under the combat rules, 2268 → 0 in four full-stage classic fights with the smart bot (186 of them the horrors' search,
2082 the bot's). Fix: `Search.dealPiles` (docs/AI.md, the search's worlds). Classic play changes only where a pile
stands: of four classic Kennel fights replayed with the old and the new code, three play identically and the fourth
first differs at a decision whose position (the same in both) holds a pile; test/ai-combat.test.js's recorded fixtures
and its comparison with the committed AI, and test/ai-fast.test.js's reference scores, are unchanged.

### A board cut in two (the final review, 7 December 2026)

A master's fight could not end at all: the Drowning Vault's two floods had split the board so that neither side
could reach the other, and it ran past its 850th round. A fight now ends once no mover of either side can reach the
other for 12 rounds running, scored as two passes are (`apart`, docs/COMBAT.md 14). It applies under the classic rules
too, and only on a board no mover can cross.
