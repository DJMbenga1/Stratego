# The combat rules against the classic rules: playtest-bot measurements

6 December 2026, branch `claude/youthful-maxwell-6wijen`. The data is in `results.json` beside this file. `tools/playbot/compare-report.js` regenerates every table from the raw records.

**Measured before the final review's fixes** (7 December 2026): support by public facts alone, the Manuscript read by
any piece and its follow-up declinable, the intention clue read from no hidden kind, and the `apart` end for a board cut
in two. The support, Manuscript and intention numbers below describe those rules as they stood then (docs/COMBAT.md has
them as they are).

**Bot numbers say nothing about enjoyment.** They count what two programs did: how long fights ran, who won, what was shown, and what sanity was spent. Only people playing can judge whether a fight under the combat rules is more fun, tenser or clearer. Nothing below is evidence either way.

## 1. What was measured

**The two arms.** Each job was played twice, from the same seed, expedition, floor, kind of fight and army:
- **Combat** is the game's default (`Run.combatOf`):
  - two actions a turn (End turn F), Exploitation (Decline Z), the Probe (O), supported attacks and the tactical swap (C);
  - anti-stall pressure, and for the horrors, forward ranks and intentions;
  - in ordinary and elite fights only, a condition (the Manuscript or the Shelves, about 2 fights in 3) and an objective (the Breach or the Rout, 1 fight in 3).
- **Classic** is `Run.newRun({ ..., combat: {} })`.

**The code.** Most runs used a snapshot: commit 6e46471 plus the uncommitted js/ files of 20:35 UTC.
- That snapshot already dealt the objectives.
- It came before 0323d7b (the swap may not undo last turn's swap) and before the horrors' reworked Breach guard.
- The single fights were played again on the later code (e3f2f13; its only uncommitted js change was text in content.js), and they agree (section 3).

**The players.**
- *Smart bot*: `makePlayer('smart')` with its search.
- *Quick bot*: the smart bot's lineups, disguises and choices, but one-ply fights (`search: false`). Its fights cost about 1/50 of the smart bot's.
- Both bots now use End turn and Decline (skipCall). They also use the Probe and the swap, chosen by the horrors' own choosers on the player's view (combatCall).
- *The horrors* play the game's `js/ai.js` and `js/search.js` at full search, from `Engine.viewFor(g, 'enemy')`.

**The samples.** All at Terror 0.

| sample | bot | design | matched pairs |
|---|---|---|---|
| Single fights | quick | 8 expeditions x Floors I–VI x ordinary/elite/master x seeds 1–3; army stage by floor (opening I–II, partial III–IV, full V–VI; the builds of battlefield.js) | 432 |
| Same, later code | quick | as above | 432 |
| Army stages | quick | Floors II and V x opening/partial/full x 3 kinds x seeds 1–2 | 288 |
| Smart fights | smart | elite fights, Floors II and IV, seeds 1–2 | 32 |
| Descents | smart | every expedition, seeds 1–3 | 24 (3 per expedition per arm) |
| Descents | quick | every expedition, seeds 1–30 | 240 |

**The statistics.** Each delta is the combat arm less the classic arm.
- The interval is a 95% percentile bootstrap over pairs (2,000 resamples, fixed seed).
- Groups under 10 pairs are flagged SMALL, and under 30 "few".
- After the first fight, the two descents of a seed part ways. So a descent's fights are compared unpaired, resampled by whole descent.

**The machine.** Four cores, shared with other agents (load 8 to 22). Wall-clock times are inflated 2–4x. CPU times come from `process.cpuUsage`, one job per process.

## 2. Findings in short

1. **Fights take about half the rounds but as many decisions.**
   - Rounds: 32.8 → 18.1 (−14.7; −17.2 to −12.2). Decisions: 65.2 → 71.8 (+6.6; 0.3 to 13.3).
   - A second action is used on 86% of the bot's turns and 88% of the horrors'.
   - The same holds in descents (33.1 → 17.9) and smart fights (37.3 → 19.4).
2. **Fewer clashes and fewer losses.**
   - Attacks: player 4.21 → 3.65 (−0.56; −0.82 to −0.31), horrors 2.73 → 2.47 (−0.27; −0.49 to −0.05).
   - Casualties: player 3.94 → 3.44 (−0.50; −0.75 to −0.27), horrors 3.78 → 3.23 (−0.54; −0.77 to −0.29).
   - Horrors shown: 5.68 → 5.17 (−0.51; −0.78 to −0.24).
   - The share of the bot's moves that attack falls from 19% to 15%. Quiet moves are unchanged.
3. **More is learned without fighting.**
   - Horrors named by deduction: 1.33 → 1.54 (+0.21; 0.06 to 0.35). With a full army: +0.58 (0.26 to 0.93).
   - New identifications per fight: 0.22 from the Probe, 0.13 from the Manuscript, 0.05 from the pressure.
4. **First contact comes sooner in rounds but later in decisions.**
   - Round of first contact: 3.29 → 2.74 (−0.54; −0.84 to −0.26). In decisions, about 6.5 → 10.9.
   - With the smart bot: 5.5 → 3.4 rounds.
5. **The quick bot wins less: 44% → 37% (−7 points; −12 to −1).** The later code gives −6 (−11 to −1).
   - Most of the drop is in fights with an objective: −23 points with the Breach (48 pairs), −15 with the Rout (40), −3 with none (344).
   - The horrors won 21 fights by the Breach to the bot's 6. Their AI plays for it; the quick bot's one-ply scorer does not know it exists.
   - The smart bot's playouts run the engine's own win checks. In descents it won 13 of 14 Breach fights and 5 of 6 Routs.
   - Its fights inside descents are won about equally under both rules: 89% vs 86% (−2; −9 to 3).
   - By expedition (quick bot), wins fall clearly for the Order (−20; −33 to −9) and the Watch (−20; −35 to −6). The Dig falls −13 (−28 to 2). The rest move by 4 points or less, none clear.
6. **Descents: no clear change.**
   - Smart bot, 24 pairs: floor reached 3.38 → 2.75 (−0.62; −1.5 to 0.25). Descents won: 1 → 2 of 24.
   - Quick bot, 240 pairs: floor 1.82 → 1.80 (−0.02; −0.20 to 0.17).
   - The Order reaches less far with the quick bot: 3.20 → 2.33 (−0.87; −1.37 to −0.37).
   - The Works reaches less far with the smart bot: 4.0 → 2.0 (SMALL; −5 to −0.33).
7. **Sanity: less is spent in a fight.**
   - Per fight: 22.4 → 19.5 (−2.85; −3.97 to −1.72). The toll falls −1.32 and stares fall −2.09, but sightings rise +0.27.
   - Descents end with more sanity: smart 8.7 → 15.5 (+6.8; −0.3 to 13.8), quick 23.2 → 27.0 (+3.8; 1.4 to 6.3).
8. **The horrors spend about a third more CPU per fight.**
   - Per fight: 1.23 → 1.67 s CPU (+0.44 s; 0.26 to 0.65).
   - Per decision: CPU median 5.1 → 10.3 ms, 95th percentile 128 → 150 ms.
9. **No illegal moves. Timeouts are rare:** 2 classic and 1 combat in 432 fights.
   - The combat timeout was a Watch master fight on Floor VI: 199 rounds, with both Volumes shown.

## 3. Single fights (quick bot, 432 pairs)

| measure | classic | combat | delta (95%) |
|---|---|---|---|
| bot wins | 0.44 | 0.37 | −0.07 (−0.12 to −0.01) |
| rounds | 32.8 | 18.1 | −14.7 (−17.2 to −12.2) |
| decisions | 65.2 | 71.8 | +6.6 (0.3 to 13.3) |
| attacks, player / horrors | 4.21 / 2.73 | 3.65 / 2.47 | −0.56 / −0.27 |
| quiet moves, player / horrors | 28.2 / 29.6 | 29.2 / 30.2 | +0.95 / +0.57 (both cross 0) |
| player pieces shown | 7.77 | 7.62 | −0.16 (−0.47 to 0.16) |
| horrors shown | 5.68 | 5.17 | −0.51 (−0.78 to −0.24) |
| horrors named by deduction | 1.33 | 1.54 | +0.21 (0.06 to 0.35) |
| round of first contact | 3.29 | 2.74 | −0.54 (−0.84 to −0.26) |
| rounds after the last attack | 0.65 | 0.69 | +0.04 (−0.63 to 0.92) |
| casualties, player / horrors | 3.94 / 3.78 | 3.44 / 3.23 | −0.50 / −0.54 |
| sanity spent in the fight | 22.4 | 19.5 | −2.85 (−3.97 to −1.72) |
| timeouts | 2 | 1 | 0 |
| illegal moves | 0 | 0 | 0 |

**By expedition** (wins; rounds; sanity spent):

| expedition | wins | rounds | sanity spent |
|---|---|---|---|
| Asylum | 0.28/0.28 | −9.4 | −5.5 (−10.0 to −1.0) |
| Burglars | 0.22/0.22 | −11.8 | −3.9 |
| Dig | 0.61/0.48 (−0.13; −0.28 to 0.02) | −18.1 | −1.9 |
| Grand Army | 0.50/0.50 | −15.7 | −2.3 |
| Kennel | 0.43/0.46 | −13.0 | −1.7 |
| Order | 0.69/0.48 (−0.20; −0.33 to −0.09) | −15.8 | −1.4 |
| Watch | 0.37/0.17 (−0.20; −0.35 to −0.06) | −16.4 | −0.8 |
| Works | 0.39/0.35 | −17.3 | −5.2 (−7.8 to −2.7) |

On the later code, the Watch is −0.24 (−0.39 to −0.09) and the Order −0.19 (−0.31 to −0.07).

**By floor** (wins): I 0.63/0.61; II 0.67/0.57; III 0.53/0.39 (−0.14; −0.28 to 0); IV 0.35/0.26; V 0.21/0.21; VI 0.24/0.17.

**By kind** (wins): master 0.29/0.28; elite 0.45/0.35 (−0.10; −0.19 to −0.01); ordinary 0.56/0.47 (−0.09; −0.19 to 0.01).

**By army stage** (Floors II and V, 96 pairs each):

| stage | wins | named by deduction | sanity spent |
|---|---|---|---|
| opening | 0.40/0.32 (−0.07; −0.18 to 0.02) | +0.06 | −3.4 (−5.7 to −1.2) |
| partial | 0.44/0.44 | +0.51 (0.22 to 0.79) | −1.8 |
| full | 0.51/0.47 | +0.58 (0.26 to 0.93) | −0.7 |

**By condition and objective** (win delta): Manuscript −0.13, Shelves −0.09, neither −0.03; Breach −0.23, Rout −0.15, none −0.03.

**Smart fights** (32 pairs) point the same way:
- wins 0.56 → 0.47 (−0.09; −0.31 to 0.13);
- rounds −17.8;
- first contact −2.0 rounds;
- sanity spent −4.4 (−9.0 to 0.3).

## 4. How often the new rules fired

Combat arm, quick-bot single fights, per fight:

| rule | player | horrors |
|---|---|---|
| turns with a second action | 86% | 88% |
| moves a turn (1 / 2 / 3) | 3.2 / 14.3 / 0.29 | 2.7 / 14.0 / 0.63 |
| End turn | 1.80 | 1.40 |
| Decline | 0.02 | 0.02 |
| Probe | 0.48 | 0.28 |
| tactical swap | 0.63 | 1.27 |
| supported attacks (won) | 0.19 (0.09) | 0.21 (0.13) |
| support changed the result | 0.07 | 0.09 |
| Exploitation follow-ups offered (taken) | 0.24 (0.22) | 0.57 (0.55) |
| Manuscript reads | 0.04 | 0.15 |

- **Pressure:** the warning was reached in 35% of fights. Volume groups were given in 17%, narrowed in 5%, and both Volumes were shown in 2% (0.04 Volumes a fight). Disguises stripped: 0.07 a fight.
- **Shelves:** 3.6 shifts in each Shelves fight.
- **Forward ranks:** 1.0 horror pieces forward per fight; 78% of fights had at least one.
- **Smart bot, in descents:** End turn 0.34 a fight, Probe 0.40, swap 0.40, supported attacks 0.28.

## 5. Descents

**Smart bot, 24 pairs.**
- Floor reached: 3.38 → 2.75 (−0.62; −1.5 to 0.25). Descents won: 1 → 2.
- Fights per descent: 8.8 → 7.0. Sanity spent in fights: 77 → 55 (−22; −50 to 7). Final sanity: 8.7 → 15.5.
- By expedition, floor classic/combat (all SMALL): Asylum 2.7/3.0, Burglars 4.0/3.3, Dig 4.0/3.3, Grand Army 2.3/1.3, Kennel 3.7/3.7, Order 3.0/3.0, Watch 3.3/2.3, Works 4.0/2.0 (−5 to −0.33).
- Their fights, unpaired: wins 0.89/0.86; rounds 33.1/17.9; first contact 6.5/4.1 rounds; casualties 3.34/3.11 (player) and 4.95/4.43 (horrors).
- First fight of each descent (same encounter, 23 pairs): wins 1.00/0.87 (−0.13; −0.26 to 0); player casualties 1.83/1.04.

**Quick bot, 240 pairs.**
- Floor: 1.82/1.80. Order 3.20/2.33 (−0.87; −1.37 to −0.37). Kennel 2.10/2.63 (+0.53; −0.10 to 1.17). Works 1.60/1.30 (−0.30; −0.63 to 0.03).
- Their fights: wins 0.75/0.75.

**Sanity at the start of each floor** (sanity / limit; descents that reached the floor):

| floor | smart classic | smart combat | quick classic | quick combat |
|---|---|---|---|---|
| II | 37.4/46.6 (21) | 40.0/46.9 (15) | 37.9/47.0 (101) | 39.5/47.0 (102) |
| III | 34.9/52.0 (17) | 39.6/52.8 (13) | 36.2/53.1 (63) | 41.3/53.3 (56) |
| IV | 16.6/55.8 (12) | 28.6/59.3 (8) | 13.3/59.4 (26) | 26.2/59.0 (25) |
| V | 11.0/63.6 (5) | 15.0/61.5 (4) | 4.7/65.3 (6) | 16.0/65.1 (7) |

## 6. The horrors' decision time

CPU time, one job per process:

| sample | arm | median | 95th percentile | max | mean |
|---|---|---|---|---|---|
| quick fights | classic | 5.1 ms | 128 ms | 447 ms | 38 ms |
| quick fights | combat | 10.3 ms | 150 ms | 356 ms | 47 ms |
| smart descents | classic | 3.8 ms | 151 ms | 1022 ms | 33 ms |
| smart descents | combat | 7.6 ms | 135 ms | 667 ms | 29 ms |

- Per fight: 1.23 s → 1.67 s CPU. They make more decisions (two a turn), and each typical decision costs more.
- Wall clock under load: median 20 → 35 ms, 95th percentile 464 → 556 ms. The worst single decision was 3.2 s in a combat descent, under load.

## 7. Sanity

Sanity spent in a fight falls by 2.85 (13%), for three reasons:
- **The toll (−1.32).** Fewer of the player's pieces fall (−0.50 a fight), and each fall is paid.
- **Stares (−2.09, the largest part).** A stare costs 1 for each of the player's turns that ends beside an open Eye. Fights have half the turns, so turn-paid drains shrink. Anything paid per turn (stares, Haunts in a fight, tide counts) is cheaper under two actions a turn.
- **Sightings (+0.27; 0.06 to 0.47).**
  - Fewer horrors are shown (−0.51), but each costs more: 0.46 → 0.56 sanity per horror shown. By condition, the rise is +0.66 in Manuscript fights, +0.20 with no condition, and +0.08 with the Shelves.
  - So the Manuscript is the main source: a horror that reads it is shown, and on the deep floors officers cost 2–3 sanity to see. The horrors read it four times as often as the bot (0.15 vs 0.04 a fight).
  - The player's own attacks find the same mix of kinds in both arms: 0.70 base sighting price per hidden target.
- **Probes cost nothing.** They give 0.22 identifications a fight by comparison, not by showing, so they add no sighting cost.
- **The pressure shows Volumes, which cost no sanity to see** (a Volume's sighting price is 0 on every floor). Its groups narrow the marks without showing anything. It cost no sanity in any fight.
- **Over a descent the saving accumulates.** Both bots reach Floor IV with about twice the sanity under the combat rules (16.6 vs 28.6 smart; 13.3 vs 26.2 quick). So the Reading Room, Steel and the Asylum's mind thresholds see more sanity to work with.

"Sightings" here means sanity lost in a move that showed a horror, less the toll and stares paid in that move. That is mostly sighting prices, but it would also catch an Eye's sight or a wake paid in the same move.

## 8. Each expedition's identity

Figures are from quick-bot single fights (54 pairs each) unless marked.

**Kennel (Underdogs, the pack).**
- Underdogs (+1 for a 1 or 2 attacking with another piece of yours beside the target) and support (+1 for any mover with another mover of yours beside the target) add together in `decide()` (boost = under + stab + sup). A flanked Kennel 1 or 2 now fights two ranks higher.
- But every army, the horrors included, now has a +1 like the one that set the Kennel apart. The edge stays for the Kennel; the uniqueness is diluted.
- Measured: attacks with a mover beside the target 0.20 → 0.33; clashes credited to Underdogs 0.07 → 0.15; pack ties won 0.61 → 0.54.
- Wins 0.43/0.46. Quick descents: +0.53 floors (not clear).
- The bot never blows the Whistle.

**Grand Army (Formation, Forward!, Steel).**
- Formation's tie wins: 0.50 → 0.46. Support turns many such ties into outright wins for any army. The horrors also fight in formation by default.
- Forward! stacks on two actions into a three-move turn; the smart bot used it once a fight in both arms. Steel: 0.75 → 0.50 per smart fight.
- Wins 0.50/0.50. Smart descents: floor 2.3 → 1.3 (SMALL).

**Burglars (disguises, Sleight, backstab).**
- Backstab-decided clashes: 0.17 → 0.09.
- The pressure's second stage strips every disguise. Only 6% of the Burglars' combat fights reached it (0.04 faces stripped a fight), so masks mostly survived.
- The tactical swap is public where Sleight is secret. The bot never uses Sleight, so their overlap is not measured.
- Wins 0.22/0.22.

**Asylum (Unreadable, seize).**
- Unreadable hides what movement tells, but the Probe reads rank by contact. The horrors probe the Asylum 0.46 times a fight, the most of any expedition (0.28 overall). The Asylum's own probes leak nothing: the chooser charges no leak to an unreadable prober.
- Seize stays outside the two actions (the engine's `seizeHold`).
- Wins 0.28/0.28. It has the largest sanity saving (−5.5) and the largest drop in its own casualties (−0.96).
- The bot never seizes or uses the Restraint.

**Works (engines, steam, trains).**
- Engines move on alternate rounds and build steam by turns waited. With half the rounds, steam roll-ons fell 0.11 → 0.07 a fight (0.31 → 0.13 in smart descents), and other pieces now act twice per engine turn.
- Horrors shown −1.2 and casualties about −1 on both sides. Wins 0.39/0.35.
- Smart descents: floor 4.0 → 2.0 (SMALL). Quick descents: 1.60 → 1.30.
- Two actions dilute the engines' rhythm.

**Dig (tunnels vs the Shelves).**
- Tunnel moves: 4.52 → 3.04 a fight.
- The Dig tunnels under shelving, and a Shelves cell whose terrain is changed by anything else stops shifting (`js/combat.js`). So the condition binds the Dig least: it tunnelled 3.5 times a fight in Shelves fights.
- Wins 0.61 → 0.48 (not clear).

**Order (raisings vs pressure).**
- The largest loss: wins 0.69 → 0.48. Wins by destroying every mover fell from 23 to 13 of 54. Horrors destroyed: 6.09 → 4.93. Tidepool firings (per turn): 9.4 → 6.6. Quick descents: floor −0.87.
- The Order wins slowly, by attrition. The combat rules halve the rounds and add two fast ways to lose.
- A raising never counts as progress for the pressure, so Order fights reached the pressure's second stage in 26% of fights, against 17% overall.

**Watch (traps).**
- Wins 0.37 → 0.17; later code 0.13.
- The horrors walked into traps more often (1.09 → 1.26), but traps held less often (0.37 → 0.31). The horrors' 3s cleared traps more: sapper-decided clashes 0.72 → 0.94. Two actions let a 3 step up and clear in one turn, with an escort beside it.
- The Watch bot ended its turn after one action 7.4 times a fight, the most of any expedition. "Stuck" losses fell from 11 to 7, and 52% of its fights reached the pressure warning.

## 9. What these numbers cannot tell, and problems found

1. **The bots are not even with the horrors.**
   - The bot scores moves with `tools/playbot/ref-ai.js`, a frozen copy, which has no terms for the objectives, the conditions, support or pressure. The horrors' AI has them. So the win drop mixes the rules with the bot's ignorance of them; see the Breach numbers in section 2.
   - The smart bot looks ahead 8 decisions, which covers about 2 rounds under the combat rules against 4 under classic.
2. **The bots never use most signatures:** the Whistle, Hymn, Restraint, Jemmy, Shaft, Overhaul, Draw the Wire, Sleight and seize. They use only Forward! and Steel (smart bot) and a few relic actions. Section 8 measures doctrines and passive rules, not signature play.
3. **Horror swap stalls.** On the main snapshot, 4 combat fights had more than 10 horror swaps (one had 54). On the later code with the swap-back rule there are still 7 such fights (max 23); they end by capture, not timeout, after 57 to 110 rounds.
4. **Sampled worlds and piled dogs (a bug).**
   - Both the bot's worlds (`tools/playbot/players.js` worldFromView) and the horrors' (`js/search.js` worldFromView) copy a view's pile count (`p.pile`) but not the dogs under it (`p.under`). The world's own view then offers a dog that has a pile under it a pile move, and the world refuses it with "Illegal move".
   - The horrors' search catches this and ends the playout, so its look-ahead is cut short in Kennel fights with piles, under both rules.
   - The smart bot crashed two descents on it until this pass made its playouts stop the same way.
   - Counted in descents: 983 refusals in 97 classic fights and 268 in 63 combat fights. Every refusal was in a Kennel fight.
5. **The descent samples are small** (3 per expedition per arm: SMALL). Wall times were taken under heavy load.

## 10. How to reproduce

```bash
node tools/playbot/compare.js --plan descents --starts all --seeds 1-3 --procs 5 --out descents.jsonl
node tools/playbot/compare.js --plan descents --starts all --seeds 1-30 --bot quick --out descents-quick.jsonl
node tools/playbot/compare.js --plan fights --starts all --seeds 1-3 --floors 1-6 --kinds fight,elite,boss --stages auto --bot quick --out fights.jsonl
node tools/playbot/compare.js --plan fights --starts all --seeds 1-2 --floors 2,5 --stages opening,partial,full --bot quick --skip fights.jsonl --out stages.jsonl
node tools/playbot/compare.js --plan fights --starts all --seeds 1-2 --floors 2,4 --kinds elite --bot smart --out smart.jsonl
node tools/playbot/compare-report.js --descents descents.jsonl --descents-quick descents-quick.jsonl --fights fights.jsonl --stages fights.jsonl,stages.jsonl --smart smart.jsonl --json docs/combat-results/results.json --md tables.md
node tools/playbot/batch.js --mode fight --floor 3 --kind smart --runs 20 --classic --out classic.json
```
