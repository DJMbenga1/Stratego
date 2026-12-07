# Each combat rule on its own: playtest-bot measurements

7 December 2026, branch `claude/youthful-maxwell-6wijen`, measured on commit fe23e5e. The data is in `per-rule.json` beside this file; `tools/playbot/compare-report.js --per-rule` regenerates every table from the raw records. REPORT.md, beside this file, compares the classic rules with the whole set; this pass takes the set apart, one rule at a time, on the same jobs.

**Measured before the final review's fixes** (7 December 2026, after fe23e5e): support by public facts alone, the
Manuscript read by any piece and its follow-up declinable, the intention clue read from no hidden kind, and the `apart`
end for a board cut in two. The support, Manuscript and intention numbers below describe those rules as they stood
then (docs/COMBAT.md has them as they are).

**Bot numbers say nothing about enjoyment.** They count what two programs did: how long fights ran, who won, what was shown, what sanity was spent and how often each rule fired. Only people playing can say whether a rule makes a fight more fun, tenser or clearer.

## 1. What was measured

**The code.** Every game was played from a copy of commit fe23e5e (`git archive fe23e5e`), so the other work on the game during the runs changed nothing. The tool files edited for this pass (below) were copied into that copy before the runs.

**The arms.** Each job (a seed, an expedition, a floor, a kind of fight and an army stage) was played once under each arm, from the same seed:

| arm | the rules (`run.combat`) |
|---|---|
| classic | `{}`: no combat rule |
| coord, exploit, probe, support, swap, forwardDeploy, pressure, intent | that rule alone, e.g. `{ coord: 1 }` |
| manuscript, shelves | that battlefield condition alone, in every fight of the arm |
| breach, rout | that objective alone, in every fight of the arm (the Rout is "The Breaking" on screen) |
| coord+exploit | the two action economies together |
| combat | the game's own (`Run.combatOf`): the eight rules, and the condition and objective the fight is dealt (about 2 fights in 3 and 1 in 3) |
| default-coord, default-exploit, default-pressure, default-forwardDeploy | the game's own less that rule, the dealt condition and objective kept |
| placebo | no rule; the horrors play as they do under any combat rule (below) |

- A condition or objective named alone is really placed. In its arm, every fight placed the Manuscript, laid the Shelves, or said the Breach's or the Rout's line at the start (384 of 384 each; `t.cmb.manuscriptPlaced`, `shelves.placed`, the `breachLine` and `routLine` firings). In the game, a fight is dealt at most one of each, and a master's fight none. Here a condition or objective is in every fight of its arm, so its effect per fight is larger than in the game.
- Forward deployment and intentions are the horrors' own (`js/engine.js` sets them on the horror side only). Every other rule is held by both sides.
- **The placebo.** `js/ai.js` (`combatHeld`) switches the horrors to their combat-rules play whenever any combat rule is held, whichever it is: the endgame from turn 40, the hunter from skill 1 once they know where the Volume is (or from pressure's stage 3, or turn 40), its walk round water and through pieces, the escort, and the objectives' terms where an objective is held (docs/AI.md, "Endgame"). Classic play never reads these. So "a rule alone" is two changes: the rule, and the horrors' combat-rules play. The placebo arm has only the second: the tool lists a mod no rule reads (`placebo`) among `Engine.COMBAT_RULES` in its own process and holds it. **(rule less placebo) is the rule's own effect.** A classic job played after a placebo job in the same process replays exactly.
- The game's own set less one rule shows that rule's effect among all the others (its marginal effect). Set against the rule's effect alone, it shows the interaction.

**The players.**
- *Quick bot*: `makePlayer('smart', { search: false })`, the smart bot's lineups, masks and choices with one-ply fights, as in REPORT.md. It ends its turn and declines by its one-ply bar (`skipCall`). It probes and swaps by the horrors' own choosers on its view (`combatCall`). It scores moves with `tools/playbot/ref-ai.js`, a frozen copy that knows nothing of the Breach, the Rout, the Manuscript, the Shelves, support or pressure.
- *Smart bot*: `makePlayer('smart')`, with its search (10 candidates, 8 sampled worlds, 8 plies).
- *The horrors*: the game's `js/ai.js` and `js/search.js` at full search, from `Engine.viewFor(g, 'enemy')`.

**The samples** (Terror 0, no masters; army stage by floor: opening on I–II, partial on III–IV, full on V–VI, the builds of `tools/playbot/compare.js`):

| sample | bot | design | jobs (each under every arm) |
|---|---|---|---|
| per rule | quick | 8 expeditions x Floors I–VI x ordinary/elite x seeds 1–4 | 384 x 20 arms (7,680 fights) |
| smart | smart | 8 expeditions x elite x Floors II and IV x seeds 1–2; arms classic, placebo, coord, exploit, coord+exploit | 32 x 5 arms (160 fights) |

The brief's design (8 expeditions x 6 floors x 2 kinds x 2 seeds) is 192 jobs an arm; seeds 3 and 4 were added because the time box allowed. Masters were left out, as the objectives never come to a master's fight.

**The statistics.** Each delta is an arm less the classic arm (or less the placebo, where said), paired by job, with a 95% percentile bootstrap over jobs (2,000 resamples, fixed seed). Groups under 10 pairs are flagged SMALL, under 30 "few". With 20 arms and some 20 measures, about one interval in twenty excludes zero by chance alone.

**The machine.** Four cores shared with other agents (load 4 to 12); three processes. The horrors' decision times are CPU time (`process.cpuUsage`, one job a process), less sensitive to load than wall time but not immune to it.

**What the tools gained** (all backward compatible; `test/combat-compare.test.js` passes):
- `tools/playbot/compare.js --arms`: any rule or rules joined by `+`, `combat` (the game's own), `default-<rule>` and `placebo`, besides classic.
- `tools/playbot/sim.js`: the condition and objective held (`t.cmb.condition`, `objective`, also when named alone); the intentions' clues by type (`t.cmb.clues`); the expedition's signature action (`t.sig`: held, the decisions and turns on which it could be used, its uses); the doctrine's firings (`t.doctrine`).
- `tools/playbot/compare-report.js --per-rule`, `--per-rule-smart`, `--contrasts`: everything below, and `per-rule.json`.

## 2. Findings in short

Deltas are paired, with 95% intervals; "less placebo" is the rule's own effect (section 1).

1. **The horrors play differently under any combat rule, and that alone costs the quick bot wins.**
   - `js/ai.js` turns on its combat-rules play (the pursuit) when any rule is held, whichever it is.
   - That play alone (the placebo) costs the quick bot 7 points of wins: 0.53 → 0.46 (−0.07; −0.11 to −0.02). Fights run 2.7 rounds shorter (−4.9 to −0.6), and 0.13 fewer horrors are named by deduction (−0.24 to −0.02).
   - Every rule alone carries this play, so every rule alone seems to cost wins (−0.03 to −0.09 against classic). Less the placebo, only the Breach costs wins: −0.12 (−0.18 to −0.07). The others lie between −0.02 and +0.04, and every interval crosses zero.
   - The game's own set costs the quick bot −0.08 (−0.14 to −0.02) against classic, but only −0.02 (−0.07 to 0.04) against the placebo. **Most of the quick bot's loss under the combat rules is the horrors' pursuit, not the rules.**
   - The smart bot shows no such loss: placebo +0.03 (−0.09 to 0.16). With 32 pairs only a loss above about 15 points would show.
2. **Coordinated turns are what shortens fights.**
   - Coordinated turns less the placebo: rounds −12.0 (−14.2 to −9.7), decisions +12.0 (5.8 to 19.4), first contact 1.0 round sooner (−1.3 to −0.6).
   - The whole set less the placebo: −13.4 rounds. Coordinated turns among all the other rules: −11.6 (−13.6 to −9.6).
   - No other rule alone moves rounds by more than 3, except the Breach (−8.8), whose fights mostly end by it.
3. **The sanity saving is Coordinated turns' (fewer turns, fewer stares).**
   - Coordinated turns less the placebo: −2.25 a fight (−3.26 to −1.21). Stares fall 2.76; sightings and other costs rise 0.6.
   - The whole set: −2.71 (−3.76 to −1.65) less the placebo, −3.13 less classic.
   - The toll's part of the saving (−0.90) comes from the other rules: forward ranks −0.67 alone, the Probe −0.43, pressure −0.43.
4. **Exploitation barely registers.**
   - Follow-ups offered a fight: 0.29 to the bot (0.26 taken), 0.68 to the horrors. Declines: 0.03.
   - Less the placebo, nothing moves. Wins 0.00 (−0.03 to 0.03), rounds +0.2 (−1.1 to 1.7). Horrors named by deduction −0.06 (−0.13 to 0).
   - Left out of the game's own set, it changes nothing (wins 0.00, rounds +0.01).
5. **Coordinated turns against Exploitation, and both together** (section 5).
   - Coordinated less Exploitation: rounds −12.2 (−14.7 to −9.7), decisions +10.5 (4.1 to 17.6), sanity −1.9 (−3.0 to −0.9), wins +0.04 (−0.02 to 0.10).
   - Together, they add up. The one interaction: +0.14 horrors named by deduction (0.05 to 0.23).
   - Smart bot (32 pairs): rounds −10.8 (−17.6 to −3.8), decisions +19.7 (2.1 to 40.3), wins +0.06 (−0.16 to 0.25).
6. **The Probe is the one rule that adds deduction on its own.**
   - +0.12 horrors named (0.03 to 0.21); bot casualties −0.23 (−0.37 to −0.10).
   - The bot probes 0.45 times a fight, the horrors 0.30.
   - The whole set names +0.20 more (0.05 to 0.36) than the placebo.
7. **Support changes no measured outcome, but it is the costliest rule for the horrors to think about.**
   - Wins 0.00; rounds +1.7 (−0.03 to 3.5); stares +0.95 (0.37 to 1.56).
   - Supported attacks: 0.19 a fight each side. The +1 changed a result 0.04 times (bot) and 0.08 times (horrors).
   - Horrors' CPU per decision +5.5 ms (1.9 to 8.6); 95th percentile 111 → 146 ms.
8. **The tactical swap: little either way.**
   - Wins +0.03 (−0.01 to 0.07); sanity −0.55 (−1.01 to −0.11).
   - Swaps a fight: 0.42 (bot), 0.96 (horrors).
   - Horror swap runs remain: more than 10 horror swaps in 3 of 384 fights with the swap alone (most 18), 3 with the game's own set (most 23), 5 without forward ranks (most 24).
9. **Forward ranks:** 0.96 horror pieces forward a fight (77% of fights). Bot casualties −0.26 (−0.46 to −0.06), toll −0.67 (−1.13 to −0.20). Wins and length do not change.
10. **Pressure works alone; among the other rules it seldom gets far, and it costs the quick bot a few wins.**
    - Alone, the share of fights that reach each stage: 66% the warning, 45% stage 2, 24% stage 3, 12% the Volumes shown. Rounds −2.6 (−4.4 to −0.9).
    - In the game's own set: 35% / 15% / 5% / 2%. Taking it out changes length by −0.5 rounds (−1.2 to 0.1). Interaction with the rest: +2.1 rounds (0.4 to 3.9).
    - Its marginal effect on wins in the set: −0.04 (−0.07 to −0.01).
11. **Intentions:** 4.8 clues a fight alone, 4.3 in the set. The bot does not read them. Sanity −0.93 (−1.87 to −0.03), bot attacks −0.23 (−0.47 to −0.01); nothing else clear.
12. **The Manuscript** (in every fight of its arm).
    - Reads a fight: 0.68 by the horrors, 0.20 by the bot.
    - Bot attacks −0.40; horrors' attacks +0.20.
    - Horrors named by deduction −0.28 (−0.40 to −0.16); horrors' casualties −0.24.
    - Wins −0.02 (−0.07 to 0.03).
13. **The Shelves** (in every fight of its arm): 6.5 shifts a fight. Nothing measured moves, except first contact −0.31 rounds (−0.62 to −0.02).
14. **The Breach** (in every fight of its arm) is the one rule that clearly costs the quick bot.
    - Wins −0.12 (−0.18 to −0.07) less the placebo, −0.19 less classic.
    - 244 of 384 fights ended by the Breach: the horrors won 0.52 fights in 1 by it, the bot 0.11. The quick bot's scorer does not know the Breach exists (section 11).
    - Fights −8.8 rounds. Casualties −1.3 (bot) and −1.1 (horrors). Sanity −4.2.
15. **The Breaking (the Rout)** (in every fight of its arm).
    - 94 of 384 fights ended by it, about evenly (bot 0.13, horrors 0.11 a fight).
    - Wins −0.01; rounds −2.4 (−4.4 to −0.5).
    - Casualties −0.25 (bot), −0.47 (horrors); horrors named by deduction −0.20.
16. **The rules add up.**
    - On wins, every interaction tested lies within ±0.02: Coordinated with Exploitation, and the game's own set less Coordinated turns, Exploitation, pressure or forward ranks.
    - On length, within ±0.4 rounds, except pressure's +2.1.
    - The clear interactions are small: +0.14 named by deduction (Coordinated with Exploitation). Horrors shown: +0.39 (Coordinated turns among the rest), +0.31 (forward ranks), +0.26 (pressure).
17. **By expedition (48 pairs each).**
    - The Dig (−0.21; −0.33 to −0.08), the Watch (−0.17; −0.31 to −0.04) and the Works (−0.12; −0.27 to 0) lose wins to the horrors' pursuit, not to the rules. Less the placebo, the whole set moves them by −0.10 to +0.06, every interval crossing zero.
    - The Order is the exception. Neither the pursuit (+0.02) nor any rule alone but the Breach (−0.17) moves it. The whole set costs it −0.19 (−0.33 to −0.06) less the placebo. Leaving out Coordinated turns or pressure halves that, to −0.10 each (both intervals reach zero). In the set the Breach is in only 15% of fights, so the rest is the rules together.
18. **Each expedition's own: the rules do not crowd out the signatures; the doctrines fire as often per round.**
    - The quick bot never uses a signature action. The smart bot used Steel 0.75 times a fight and Forward! 0.75 to 1.0 times, under classic and Coordinated turns alike (4 pairs: SMALL).
    - So availability was measured instead: the share of turns on which the signature could be used.
      - Under the game's own rules it falls for no expedition. The largest change is −0.06 (the Asylum's Restraint; −0.17 to 0.04).
      - The Burglars' Jemmy is open on more turns: +0.12 (0.07 to 0.18).
      - The share of decisions falls for the turn-using signatures: the Shaft 0.76 → 0.62, the Whistle 0.93 → 0.76. That is only because a turn now has two decisions.
    - Doctrine firings per 10 rounds hold or rise: the Dig's tunnel moves +0.54 (0.25 to 0.83), the Watch's lines +0.58 (0.30 to 0.87).
    - Per fight they fall where the doctrine fires once a turn, since fights are half as long. The Order's tide pools: 10.0 → 7.0 a fight. The Dig's tunnel moves: 4.6 → 3.3.
19. **The horrors' CPU** (seeds 3–4, every arm interleaved).
    - The pursuit costs nothing per decision: −1.25 ms (−2.69 to 0.17).
    - Support +5.5 ms and the Breach +3.9 ms per decision. Coordinated turns −3.5 ms: they add cheap second decisions.
    - The game's own set: +2.0 ms a decision (−1.1 to 4.5), +236 ms of CPU a fight (54 to 416).
    - Without Coordinated turns, the rest costs +9.4 ms a decision (5.9 to 12.9), the most of any arm.

## 3. Each rule alone (quick bot, 384 jobs)

Each rule's effect against classic, and against the placebo (the rule's own effect). "Decisions" are plies: every move or action of either side.

| arm | bot wins | less classic | less placebo | rounds | less classic | less placebo | decisions, less placebo | first contact (round), less placebo |
|---|---|---|---|---|---|---|---|---|
| classic | 0.53 | | | 33.85 | | | | |
| placebo | 0.46 | −0.07 (−0.11..−0.02) | | 31.1 | −2.74 (−4.94..−0.6) | | | |
| coord | 0.5 | −0.03 (−0.09..0.03) | 0.04 (−0.02..0.09) | 19.15 | −14.69 (−17.41..−12.01) | −11.95 (−14.24..−9.66) | 11.97 (5.78..19.35) | −0.96 (−1.3..−0.62) |
| exploit | 0.46 | −0.07 (−0.11..−0.02) | 0 (−0.03..0.03) | 31.35 | −2.5 (−4.78..−0.28) | 0.24 (−1.09..1.7) | 1.46 (−1.22..4.39) | 0 (0..0) |
| probe | 0.47 | −0.05 (−0.11..−0.01) | 0.01 (−0.02..0.05) | 29.4 | −4.45 (−6.84..−2.12) | −1.7 (−3.15..−0.25) | −2.66 (−5.56..0.27) | 0.24 (0.1..0.45) |
| support | 0.46 | −0.07 (−0.11..−0.02) | 0 (−0.04..0.04) | 32.82 | −1.03 (−3.62..1.52) | 1.72 (−0.03..3.51) | 3.46 (−0.11..7.07) | 0.09 (−0.17..0.35) |
| swap | 0.48 | −0.04 (−0.09..0.01) | 0.03 (−0.01..0.07) | 29.9 | −3.95 (−6.38..−1.57) | −1.2 (−2.71..0.24) | −2.46 (−5.45..0.46) | −0.17 (−0.33..−0.03) |
| forwardDeploy | 0.48 | −0.05 (−0.1..0.01) | 0.02 (−0.03..0.07) | 30.62 | −3.23 (−6.25..−0.39) | −0.48 (−2.89..1.86) | −0.99 (−5.83..3.71) | 0.13 (−0.22..0.47) |
| pressure | 0.44 | −0.09 (−0.14..−0.04) | −0.02 (−0.07..0.02) | 28.52 | −5.33 (−7.79..−3.12) | −2.59 (−4.41..−0.92) | −5.16 (−8.8..−1.82) | −0.09 (−0.28..0.09) |
| intent | 0.44 | −0.08 (−0.14..−0.03) | −0.02 (−0.07..0.03) | 29.4 | −4.45 (−7.28..−1.64) | −1.7 (−3.99..0.56) | −3.37 (−7.94..1.18) | −0.25 (−0.54..0.03) |
| manuscript | 0.44 | −0.08 (−0.14..−0.03) | −0.02 (−0.07..0.03) | 30.48 | −3.37 (−6.26..−0.67) | −0.62 (−2.72..1.46) | −0.35 (−4.58..3.84) | −0.22 (−0.55..0.09) |
| shelves | 0.49 | −0.04 (−0.09..0.01) | 0.03 (−0.03..0.09) | 30.71 | −3.14 (−5.81..−0.47) | −0.39 (−2.71..1.95) | −0.8 (−5.45..3.86) | −0.31 (−0.62..−0.02) |
| breach | 0.33 | −0.19 (−0.25..−0.14) | −0.12 (−0.18..−0.07) | 22.26 | −11.59 (−14.37..−8.93) | −8.84 (−10.82..−6.9) | −18.25 (−22.22..−14.35) | −0.27 (−0.47..−0.09) |
| rout | 0.45 | −0.08 (−0.13..−0.03) | −0.01 (−0.06..0.03) | 28.67 | −5.18 (−7.84..−2.58) | −2.43 (−4.39..−0.49) | −4.86 (−8.79..−0.95) | −0.04 (−0.25..0.15) |
| coord+exploit | 0.5 | −0.03 (−0.09..0.03) | 0.04 (−0.02..0.1) | 19.66 | −14.19 (−17.06..−11.09) | −11.44 (−14.03..−8.65) | 14.27 (6.57..23.27) | −0.96 (−1.3..−0.62) |
| game’s own | 0.44 | −0.08 (−0.14..−0.02) | −0.02 (−0.07..0.04) | 17.73 | −16.11 (−18.79..−13.74) | −13.37 (−15.45..−11.37) | 8.38 (3.14..13.32) | −0.85 (−1.23..−0.49) |

Contact and information. The first row is the placebo less classic; the others are each arm less the placebo.

| arm | attacks, bot | attacks, horrors | casualties, bot | casualties, horrors | horrors shown | named by deduction |
|---|---|---|---|---|---|---|
| classic (mean) | 4.45 | 2.58 | 3.79 | 3.94 | 5.75 | 1.47 |
| placebo less classic | −0.15 (−0.36..0.06) | −0.09 (−0.26..0.06) | −0.02 (−0.2..0.15) | −0.11 (−0.28..0.06) | −0.21 (−0.41..−0.02) | −0.13 (−0.24..−0.02) |
| coord less placebo | −0.18 (−0.47..0.12) | −0.01 (−0.21..0.21) | −0.2 (−0.42..0.02) | −0.31 (−0.51..−0.09) | −0.24 (−0.48..0) | 0.03 (−0.09..0.16) |
| exploit less placebo | −0.07 (−0.24..0.1) | 0.08 (−0.04..0.2) | −0.04 (−0.17..0.08) | −0.08 (−0.2..0.05) | −0.1 (−0.24..0.05) | −0.06 (−0.13..0) |
| probe less placebo | −0.24 (−0.45..−0.01) | −0.03 (−0.15..0.09) | −0.23 (−0.37..−0.1) | −0.08 (−0.23..0.05) | −0.14 (−0.31..0.01) | 0.12 (0.03..0.21) |
| support less placebo | −0.11 (−0.35..0.12) | 0.02 (−0.15..0.17) | −0.11 (−0.29..0.08) | −0.12 (−0.32..0.07) | −0.11 (−0.34..0.1) | −0.04 (−0.14..0.06) |
| swap less placebo | −0.06 (−0.24..0.1) | −0.08 (−0.21..0.05) | −0.13 (−0.27..0) | −0.08 (−0.24..0.09) | −0.16 (−0.34..0) | 0.02 (−0.07..0.11) |
| forwardDeploy less placebo | −0.18 (−0.42..0.05) | −0.07 (−0.27..0.15) | −0.26 (−0.46..−0.06) | −0.17 (−0.37..0.02) | −0.18 (−0.41..0.03) | −0.05 (−0.16..0.06) |
| pressure less placebo | −0.32 (−0.51..−0.13) | −0.08 (−0.21..0.05) | −0.18 (−0.32..−0.05) | −0.27 (−0.47..−0.08) | −0.2 (−0.4..0.01) | 0.01 (−0.1..0.11) |
| intent less placebo | −0.23 (−0.47..−0.01) | 0.02 (−0.2..0.25) | −0.13 (−0.33..0.08) | −0.14 (−0.35..0.08) | −0.14 (−0.38..0.09) | −0.12 (−0.26..0.02) |
| manuscript less placebo | −0.4 (−0.62..−0.17) | 0.2 (0.01..0.41) | 0.01 (−0.21..0.22) | −0.24 (−0.46..−0.02) | −0.07 (−0.3..0.16) | −0.28 (−0.4..−0.16) |
| shelves less placebo | −0.04 (−0.3..0.21) | 0.1 (−0.1..0.31) | −0.01 (−0.22..0.18) | 0.02 (−0.2..0.23) | 0.01 (−0.23..0.24) | 0.02 (−0.1..0.15) |
| breach less placebo | −1.23 (−1.46..−1) | −1.09 (−1.28..−0.92) | −1.32 (−1.53..−1.12) | −1.08 (−1.31..−0.87) | −1.46 (−1.72..−1.22) | −0.48 (−0.6..−0.36) |
| rout less placebo | −0.43 (−0.63..−0.24) | −0.18 (−0.31..−0.04) | −0.25 (−0.41..−0.1) | −0.47 (−0.65..−0.3) | −0.46 (−0.65..−0.27) | −0.2 (−0.3..−0.1) |
| coord+exploit less placebo | −0.25 (−0.52..0.03) | −0.06 (−0.28..0.14) | −0.29 (−0.51..−0.08) | −0.32 (−0.54..−0.09) | −0.28 (−0.53..−0.02) | 0.11 (−0.02..0.25) |
| game’s own less placebo | −0.61 (−0.87..−0.36) | −0.09 (−0.32..0.13) | −0.47 (−0.72..−0.24) | −0.48 (−0.72..−0.24) | −0.27 (−0.54..−0.01) | 0.2 (0.05..0.36) |

Sanity spent a fight, by cause, and the horrors' CPU per decision (mean of each fight's mean; on seeds 1–2 the placebo was played later than the other arms, under another load, so section 10 has the CPU measured with every arm interleaved). "Sightings" is sanity lost in a move that showed a horror, less the toll and stares paid in that move; "other" is everything else, actions included.

| arm | sanity spent | toll | stares | sightings | other | horrors’ CPU ms a decision (mean) |
|---|---|---|---|---|---|---|
| classic (mean) | 22.64 | 5.77 | 12.47 | 2.76 | 1.64 | 31.88 |
| placebo less classic | −0.42 (−1.13..0.23) | −0.17 (−0.54..0.21) | −0.15 (−0.73..0.41) | −0.03 (−0.19..0.13) | −0.07 (−0.13..0.01) | −0.86 (−1.85..0.13) |
| coord less placebo | −2.25 (−3.26..−1.21) | −0.08 (−0.61..0.43) | −2.76 (−3.59..−1.91) | 0.24 (0.03..0.46) | 0.35 (0.23..0.47) | −1.13 (−2.38..0.17) |
| exploit less placebo | −0.31 (−0.89..0.23) | −0.06 (−0.31..0.17) | −0.26 (−0.7..0.2) | −0.01 (−0.1..0.08) | 0.02 (−0.05..0.07) | 0.07 (−1.22..1.31) |
| probe less placebo | −0.44 (−1.08..0.14) | −0.43 (−0.76..−0.11) | −0.01 (−0.47..0.45) | −0.05 (−0.17..0.08) | 0.05 (0..0.1) | 0.11 (−1.42..1.43) |
| support less placebo | 0.62 (−0.11..1.39) | −0.32 (−0.68..0.06) | 0.95 (0.37..1.56) | −0.09 (−0.25..0.07) | 0.09 (−0.01..0.17) | 4.18 (2.38..5.85) |
| swap less placebo | −0.55 (−1.01..−0.11) | −0.18 (−0.51..0.15) | −0.43 (−0.84..−0.04) | 0.09 (−0.03..0.21) | −0.03 (−0.1..0.03) | −1.21 (−3.28..0.39) |
| forwardDeploy less placebo | −0.45 (−1.45..0.54) | −0.67 (−1.13..−0.2) | 0.29 (−0.5..1.09) | −0.1 (−0.27..0.08) | 0.02 (−0.07..0.11) | −0.08 (−1.73..1.45) |
| pressure less placebo | −0.67 (−1.23..−0.12) | −0.43 (−0.71..−0.15) | −0.23 (−0.62..0.18) | 0.01 (−0.09..0.09) | −0.01 (−0.06..0.04) | 0.08 (−1.25..1.26) |
| intent less placebo | −0.93 (−1.87..−0.03) | −0.34 (−0.77..0.09) | −0.72 (−1.48..0.04) | 0.1 (−0.07..0.27) | 0.03 (−0.06..0.13) | 0.67 (−0.55..1.82) |
| manuscript less placebo | 0.13 (−0.76..1.02) | −0.07 (−0.5..0.38) | 0.03 (−0.71..0.79) | 0.13 (−0.05..0.32) | 0.03 (−0.06..0.11) | 0.26 (−1..1.42) |
| shelves less placebo | 0.32 (−0.56..1.18) | 0.01 (−0.44..0.46) | 0.25 (−0.45..0.97) | 0.04 (−0.13..0.2) | 0.02 (−0.07..0.11) | 0.5 (−1.01..1.82) |
| breach less placebo | −4.15 (−5.16..−3.27) | −1.73 (−2.2..−1.31) | −2.11 (−2.8..−1.43) | −0.16 (−0.32..0.01) | −0.15 (−0.23..−0.06) | 2.62 (1.17..4.18) |
| rout less placebo | −0.76 (−1.43..−0.13) | −0.12 (−0.45..0.18) | −0.54 (−1.12..0.05) | −0.05 (−0.19..0.1) | −0.05 (−0.1..0.01) | 0.53 (−0.69..1.61) |
| coord+exploit less placebo | −2.52 (−3.55..−1.5) | −0.18 (−0.68..0.29) | −2.89 (−3.66..−2.09) | 0.2 (−0.02..0.41) | 0.34 (0.22..0.47) | −4.04 (−5.34..−2.75) |
| game’s own less placebo | −2.71 (−3.76..−1.65) | −0.9 (−1.47..−0.36) | −2.46 (−3.3..−1.68) | 0.28 (0.05..0.52) | 0.36 (0.25..0.49) | 4.03 (2.37..5.53) |
| game’s own less classic | −3.13 (−4.21..−2.07) | −1.07 (−1.65..−0.55) | −2.61 (−3.46..−1.76) | 0.25 (0.04..0.46) | 0.3 (0.18..0.42) | 3.17 (1.42..4.78) |

- Timeouts (the tool's bound of 400 decisions, 800 under Coordinated turns) are rare: 0 to 3 in 384 fights in every arm. No arm had an illegal move.
- Exploitation's first contact is the placebo's in every job. Its follow-up can only come after an attack on a horror already shown, so the two arms play alike until then.

## 4. How often each rule fired

Per fight, under the rule alone and within the game's own set.

| measure (a fight; bot / horrors) | the rule alone | in the game’s own set |
|---|---|---|
| second actions (coord) | 15.57 / 16.32 | 15.44 / 15.25 |
| turns with a second action, share | 0.81 / 0.87 | 0.87 / 0.88 |
| End turn (coord) | 2.42 / 1.68 | 1.57 / 1.27 |
| Exploitation's follow-ups offered (exploit) | 0.29 / 0.68 | 0.25 / 0.54 |
| follow-ups taken | 0.26 / 0.68 | 0.23 / 0.51 |
| Declines | 0.03 / 0.01 | 0.02 / 0.02 |
| Probes (probe) | 0.45 / 0.3 | 0.43 / 0.27 |
| swaps (swap) | 0.42 / 0.96 | 0.5 / 1.09 |
| supported attacks (support) | 0.19 / 0.19 | 0.16 / 0.22 |
| support changed the result | 0.04 / 0.08 | 0.04 / 0.11 |
| pressure: share of fights reaching stage 1 / 2 / 3 / 4 | 0.66 / 0.45 / 0.24 / 0.12 | 0.35 / 0.15 / 0.05 / 0.02 |
| Volumes shown by the pressure | 0.22 | 0.04 |
| forward ranks placed (share of fights with any) | 0.96 (0.77) | 0.96 (0.77) |
| intention clues (intent) | 4.76 | 4.25 |
| Manuscript placed, share of fights | 1 | 0.29 |
| Manuscript reads | 0.2 / 0.68 | 0.06 / 0.19 |
| Shelves laid, share of fights | 1 | 0.46 |
| Shelves shifts | 6.51 | 1.67 |
| fights with the Breach | 1 | 0.15 |
| Breach wins, bot / horrors | 0.11 / 0.52 | 0.02 / 0.06 |
| fights with the Breaking (Rout) | 1 | 0.13 |
| Breaking wins, bot / horrors | 0.13 / 0.11 | 0.01 / 0.01 |

- In the game's own set a fight is dealt at most one condition (here 29% the Manuscript, 46% the Shelves) and at most one objective (15% the Breach, 13% the Breaking). The game deals a condition to about 2 fights in 3 and an objective to about 1 in 3 (from the encounter's hash; this sample's share of conditions is 75%).
- In the Breach's own arm, 244 of 384 fights ended by the Breach. In the Breaking's, 94 ended by it.

## 5. Coordinated turns against Exploitation

The owner asked to compare coordinated combat with exploitation combat. The two arms against each other, and together, paired on the same jobs (quick bot, 384 pairs):

| contrast | wins | rounds | decisions | casualties, bot | casualties, horrors | named by deduction | sanity spent |
|---|---|---|---|---|---|---|---|
| Coordinated less Exploitation | 0.46 → 0.50: +0.04 (−0.02..0.10) | 31.4 → 19.2: −12.2 (−14.7..−9.7) | 63.4 → 73.9: +10.5 (4.1..17.6) | −0.16 (−0.37..0.06) | −0.23 (−0.43..−0.02) | +0.10 (−0.03..0.23) | 21.9 → 20.0: −1.9 (−3.0..−0.9) |
| both less Coordinated | 0.50 → 0.50: 0 (−0.03..0.03) | +0.5 (−1.2..2.5) | +2.3 (−4.1..9.4) | −0.09 (−0.21..0.03) | −0.01 (−0.12..0.11) | +0.08 (0.01..0.15) | −0.27 (−0.66..0.12) |
| both less Exploitation | +0.04 (−0.02..0.10) | −11.7 (−14.4..−8.8) | +12.8 (5.4..21.8) | −0.25 (−0.48..−0.02) | −0.24 (−0.44..−0.04) | +0.17 (0.05..0.31) | −2.2 (−3.3..−1.2) |
| the game's own less both | 0.50 → 0.44: −0.05 (−0.11..0.01) | −1.9 (−4.3..0.04) | −5.9 (−14.8..1.5) | −0.18 (−0.39..0.03) | −0.16 (−0.37..0.07) | +0.09 (−0.07..0.25) | −0.19 (−1.16..0.69) |

- Coordinated turns change how a fight runs: half the rounds, more decisions, the stares that come with turns.
- Exploitation, alone or added to Coordinated turns, changes almost nothing the bots measure. It is offered about once in three fights to the bot and twice in three to the horrors.
- The six other rules and the dealt condition and objective, added to both, cost the quick bot 5 points (−0.11 to 0.01). Most of that is the Breach (section 3).
- Smart bot, 32 pairs: Coordinated less Exploitation, wins +0.06 (−0.16 to 0.25), rounds −10.8 (−17.6 to −3.8), decisions +19.7 (2.1 to 40.3). Both less Coordinated: wins −0.03 (−0.22 to 0.16), rounds +0.4.

## 6. Interactions: two together, and the game's own set less one rule

Each effect alone is measured from the placebo (every rule alone carries the horrors' pursuit; summing two effects measured from classic would count it twice).
- **Together:** (A+B less placebo). **Sum of each alone:** (A less placebo) + (B less placebo).
- **Marginal:** (the game's own set less the set without the rule), the rule's effect among all the others. **Alone:** (the rule less placebo).
- **Interaction:** together less the sum, or marginal less alone.

| arm | measure | together (A+B) or marginal (the game’s own less it) | sum of each alone, or alone | interaction |
|---|---|---|---|---|
| coord+exploit | bot wins | 0.04 (−0.02..0.1) | 0.04 (−0.04..0.11) | 0 (−0.04..0.04) |
| coord+exploit | rounds | −11.44 (−14.03..−8.65) | −11.7 (−14.67..−8.78) | 0.26 (−1.97..2.76) |
| coord+exploit | decisions | 14.27 (6.57..23.27) | 13.43 (5.82..21.78) | 0.84 (−6.29..8.6) |
| coord+exploit | casualties, bot | −0.29 (−0.51..−0.08) | −0.25 (−0.54..0.03) | −0.04 (−0.23..0.13) |
| coord+exploit | horrors shown | −0.28 (−0.53..−0.02) | −0.34 (−0.66..−0.01) | 0.05 (−0.11..0.22) |
| coord+exploit | named by deduction | 0.11 (−0.02..0.25) | −0.03 (−0.19..0.13) | 0.14 (0.05..0.23) |
| coord+exploit | sanity spent | −2.52 (−3.55..−1.5) | −2.55 (−3.87..−1.29) | 0.03 (−0.65..0.72) |
| default-coord | bot wins | 0.02 (−0.03..0.08) | 0.04 (−0.02..0.09) | −0.02 (−0.09..0.06) |
| default-coord | rounds | −11.59 (−13.55..−9.64) | −11.95 (−14.24..−9.66) | 0.36 (−2.72..3.35) |
| default-coord | decisions | 9.99 (5.24..14.9) | 11.97 (5.78..19.35) | −1.98 (−10.68..6.49) |
| default-coord | casualties, bot | −0.04 (−0.23..0.16) | −0.2 (−0.42..0.02) | 0.16 (−0.14..0.46) |
| default-coord | horrors shown | 0.15 (−0.09..0.39) | −0.24 (−0.48..0) | 0.39 (0.07..0.73) |
| default-coord | named by deduction | −0.1 (−0.27..0.07) | 0.03 (−0.09..0.16) | −0.14 (−0.37..0.08) |
| default-coord | sanity spent | −2.03 (−3.01..−1.04) | −2.25 (−3.26..−1.21) | 0.21 (−1.12..1.6) |
| default-exploit | bot wins | 0 (−0.03..0.03) | 0 (−0.03..0.03) | 0 (−0.04..0.05) |
| default-exploit | rounds | 0.01 (−0.71..0.77) | 0.24 (−1.09..1.7) | −0.23 (−1.75..1.27) |
| default-exploit | decisions | 0.79 (−2.1..3.82) | 1.46 (−1.22..4.39) | −0.67 (−4.51..3.3) |
| default-exploit | casualties, bot | −0.06 (−0.17..0.06) | −0.04 (−0.17..0.08) | −0.02 (−0.18..0.16) |
| default-exploit | horrors shown | −0.02 (−0.14..0.1) | −0.1 (−0.24..0.05) | 0.08 (−0.09..0.26) |
| default-exploit | named by deduction | −0.02 (−0.11..0.05) | −0.06 (−0.13..0) | 0.04 (−0.07..0.15) |
| default-exploit | sanity spent | −0.18 (−0.65..0.28) | −0.31 (−0.89..0.23) | 0.13 (−0.51..0.78) |
| default-pressure | bot wins | −0.04 (−0.07..−0.01) | −0.02 (−0.07..0.02) | −0.02 (−0.07..0.04) |
| default-pressure | rounds | −0.53 (−1.22..0.12) | −2.59 (−4.41..−0.92) | 2.05 (0.35..3.89) |
| default-pressure | decisions | −2.11 (−4.8..0.47) | −5.16 (−8.8..−1.82) | 3.05 (−1.02..7.08) |
| default-pressure | casualties, bot | 0.08 (−0.02..0.18) | −0.18 (−0.32..−0.05) | 0.27 (0.1..0.45) |
| default-pressure | horrors shown | 0.06 (−0.06..0.19) | −0.2 (−0.4..0.01) | 0.26 (0.03..0.49) |
| default-pressure | named by deduction | −0.05 (−0.14..0.04) | 0.01 (−0.1..0.11) | −0.06 (−0.2..0.09) |
| default-pressure | sanity spent | −0.29 (−0.64..0.02) | −0.67 (−1.23..−0.12) | 0.38 (−0.26..1.01) |
| default-forwardDeploy | bot wins | 0.02 (−0.03..0.07) | 0.02 (−0.03..0.07) | 0 (−0.07..0.07) |
| default-forwardDeploy | rounds | −0.28 (−1.69..1.04) | −0.48 (−2.89..1.86) | 0.21 (−2.58..3.11) |
| default-forwardDeploy | decisions | −1.12 (−6.8..4.13) | −0.99 (−5.83..3.71) | −0.13 (−7.51..7.15) |
| default-forwardDeploy | casualties, bot | −0.04 (−0.21..0.13) | −0.26 (−0.46..−0.06) | 0.22 (−0.03..0.47) |
| default-forwardDeploy | horrors shown | 0.13 (−0.09..0.35) | −0.18 (−0.41..0.03) | 0.31 (0.01..0.62) |
| default-forwardDeploy | named by deduction | −0.02 (−0.15..0.12) | −0.05 (−0.16..0.06) | 0.04 (−0.13..0.22) |
| default-forwardDeploy | sanity spent | 0.27 (−0.55..1.11) | −0.45 (−1.45..0.54) | 0.72 (−0.57..2.05) |

- Removing any one of Coordinated turns, Exploitation, pressure or forward ranks from the game's own set changes the quick bot's wins by at most 4 points. Only pressure's change is clear: with it, −0.04 (−0.07 to −0.01).
- Pressure is the one rule whose effect on length depends on the others. Alone it ends stalls (−2.6 rounds). Among the rest, fights rarely stall long enough to need it (−0.5).

## 7. By expedition, floor and kind

Bot wins, 48 pairs per expedition:

| expedition | classic wins | placebo less classic | coord less placebo | exploit less placebo | game’s own less placebo | game’s own less classic |
|---|---|---|---|---|---|---|
| asylum | 0.35 | −0.04 (−0.19..0.1) | −0.02 (−0.17..0.13) | 0.02 (−0.08..0.13) | 0.04 (−0.1..0.19) | 0 (−0.17..0.15) |
| burglars | 0.27 | 0 (−0.12..0.13) | −0.02 (−0.17..0.13) | 0.02 (−0.04..0.08) | −0.06 (−0.21..0.1) | −0.06 (−0.21..0.08) |
| dig | 0.75 | −0.21 (−0.33..−0.08) | 0.06 (−0.1..0.23) | −0.02 (−0.06..0) | −0.06 (−0.25..0.13) | −0.27 (−0.42..−0.12) |
| grandarmy | 0.58 | 0 (−0.17..0.17) | 0.02 (−0.17..0.19) | −0.02 (−0.15..0.1) | 0.1 (−0.04..0.25) | 0.1 (−0.08..0.29) |
| kennel | 0.52 | −0.02 (−0.17..0.1) | 0.08 (−0.08..0.27) | 0.02 (−0.08..0.13) | 0.08 (−0.1..0.27) | 0.06 (−0.1..0.23) |
| order | 0.77 | 0.02 (0..0.06) | −0.02 (−0.12..0.08) | −0.02 (−0.1..0.04) | −0.19 (−0.33..−0.06) | −0.17 (−0.29..−0.04) |
| watch | 0.46 | −0.17 (−0.31..−0.04) | 0.15 (−0.02..0.31) | −0.02 (−0.08..0.04) | −0.1 (−0.27..0.06) | −0.27 (−0.42..−0.1) |
| works | 0.5 | −0.12 (−0.27..0) | 0.06 (−0.15..0.27) | 0.02 (−0.06..0.13) | 0.06 (−0.1..0.23) | −0.06 (−0.25..0.13) |

The game's own set less one rule, and the two objectives alone, each less the placebo (bot wins):

| expedition | combat | default-coord | default-exploit | default-pressure | default-forwardDeploy | breach alone | rout alone |
|---|---|---|---|---|---|---|---|
| asylum | 0.04 (−0.1..0.19) | −0.1 (−0.23..0) | −0.02 (−0.17..0.13) | 0.08 (−0.06..0.23) | −0.08 (−0.25..0.08) | −0.15 (−0.27..−0.02) | −0.1 (−0.23..0) |
| burglars | −0.06 (−0.21..0.1) | −0.1 (−0.23..0.02) | −0.04 (−0.21..0.13) | −0.06 (−0.21..0.1) | 0 (−0.17..0.17) | −0.15 (−0.27..−0.02) | −0.06 (−0.15..0.02) |
| dig | −0.06 (−0.25..0.13) | 0 (−0.19..0.19) | −0.02 (−0.19..0.17) | 0 (−0.17..0.17) | −0.04 (−0.23..0.15) | −0.21 (−0.35..−0.06) | −0.02 (−0.17..0.13) |
| grandarmy | 0.1 (−0.04..0.25) | −0.06 (−0.21..0.08) | 0.08 (−0.06..0.25) | 0.13 (−0.02..0.27) | −0.02 (−0.17..0.13) | −0.15 (−0.29..0.02) | −0.04 (−0.15..0.06) |
| kennel | 0.08 (−0.1..0.27) | 0.13 (−0.02..0.27) | 0.13 (−0.06..0.31) | 0.15 (−0.04..0.35) | 0.08 (−0.06..0.23) | −0.02 (−0.19..0.15) | 0.15 (0..0.31) |
| order | −0.19 (−0.33..−0.06) | −0.1 (−0.23..0) | −0.17 (−0.31..−0.04) | −0.1 (−0.23..0.02) | −0.12 (−0.27..0.02) | −0.17 (−0.33..−0.02) | 0.02 (−0.08..0.13) |
| watch | −0.1 (−0.27..0.06) | 0 (−0.17..0.17) | −0.08 (−0.25..0.08) | −0.06 (−0.21..0.1) | 0 (−0.17..0.17) | −0.04 (−0.21..0.1) | 0 (−0.08..0.08) |
| works | 0.06 (−0.1..0.23) | −0.04 (−0.21..0.13) | −0.02 (−0.21..0.17) | 0.04 (−0.15..0.23) | −0.08 (−0.25..0.08) | −0.12 (−0.27..0.04) | −0.04 (−0.17..0.08) |

By floor (64 pairs each) and kind (192 each), bot wins:

| floor | classic | placebo less classic | coord less placebo | breach less placebo | game’s own less placebo |
|---|---|---|---|---|---|
| Floor 1 | 0.75 | −0.16 (−0.25..−0.06) | 0.09 (−0.05..0.22) | −0.23 (−0.36..−0.11) | 0.06 (−0.09..0.22) |
| Floor 2 | 0.77 | −0.05 (−0.14..0.05) | −0.08 (−0.22..0.06) | −0.33 (−0.45..−0.19) | −0.2 (−0.36..−0.03) |
| Floor 3 | 0.66 | −0.12 (−0.27..0.02) | −0.05 (−0.19..0.11) | −0.08 (−0.19..0.03) | −0.02 (−0.16..0.13) |
| Floor 4 | 0.36 | −0.02 (−0.12..0.09) | −0.02 (−0.14..0.13) | −0.08 (−0.22..0.06) | 0.02 (−0.14..0.17) |
| Floor 5 | 0.36 | −0.06 (−0.17..0.05) | 0.14 (0.02..0.27) | 0.05 (−0.08..0.17) | 0.02 (−0.11..0.14) |
| Floor 6 | 0.27 | 0 (−0.12..0.14) | 0.14 (−0.02..0.3) | −0.08 (−0.22..0.06) | 0.03 (−0.08..0.16) |

| kind | classic | placebo less classic | game’s own less placebo | game’s own less classic |
|---|---|---|---|---|
| elite | 0.46 | −0.07 (−0.14..0) | −0.02 (−0.1..0.06) | −0.09 (−0.17..−0.01) |
| fight | 0.59 | −0.07 (−0.14..0) | −0.01 (−0.1..0.07) | −0.08 (−0.17..0.01) |

- The pursuit's cost falls mostly on Floor I: −0.16 (−0.25 to −0.06). Floor III's −0.12 crosses zero.
- The Breach costs most on Floors I and II (−0.23, −0.33), where the armies are at their opening size.
- Coordinated turns help the quick bot on Floors V and VI (+0.14 each, V clear) and on no floor clearly cost it.

## 8. Each expedition's own: signature and doctrine

Classic / the game's own set / Coordinated turns alone, 48 jobs each.
- **Signature usable:** the share of the bot's turns (or decisions) on which `Engine.canAction` allowed the expedition's signature action (key G; the Grand Army's Steel, E).
- **Doctrine firings:** the bot's firings of the expedition's own rules (its mods that are not actions; `t.fired`), the clashes they decided (a formation's or the pack's tie, Underdogs, a backstab), and the Dig's tunnel moves. The masks the Burglars wear before the fight are left out: they are alike in every arm.

| expedition (signature) | wins classic / game’s own / coord | rounds | signature usable: share of turns | share of decisions | doctrine firings a fight | per 10 rounds | what fired (classic / game’s own) |
|---|---|---|---|---|---|---|---|
| asylum (restraint) | 0.35 / 0.35 / 0.29 | 28.06 / 17.63 / 17.25 | 0.55 / 0.48 / 0.53 | 0.55 / 0.46 / 0.5 | 0.15 / 0.17 / 0.08 | 0.06 / 0.1 / 0.06 | treatment 0.15 / treatment 0.17 |
| burglars (jemmy) | 0.27 / 0.21 / 0.25 | 23.94 / 12.31 / 11.83 | 0.1 / 0.22 / 0.22 | 0.1 / 0.15 / 0.15 | 0.15 / 0.1 / 0.08 | 0.09 / 0.08 / 0.05 | backstab 0.15 / backstab 0.1 |
| dig (shaft) | 0.75 / 0.48 / 0.6 | 37.73 / 18.9 / 23.85 | 0.76 / 0.76 / 0.74 | 0.76 / 0.62 / 0.58 | 4.56 / 3.31 / 4.77 | 1.1 / 1.64 / 1.71 | tunnelMoves 4.56 / tunnelMoves 3.31 |
| grandarmy (steel) | 0.58 / 0.69 / 0.6 | 37.6 / 18.5 / 18.27 | 1 / 1 / 1 | 1 / 1 / 1 | 0.6 / 0.56 / 0.52 | 0.48 / 0.68 / 0.45 | formation 0.54, memory 0.06 / formation 0.5, memory 0.06 |
| kennel (whistle) | 0.52 / 0.58 / 0.58 | 32.38 / 16.44 / 16.5 | 0.94 / 0.97 / 0.98 | 0.93 / 0.76 / 0.78 | 0.9 / 0.85 / 0.85 | 0.56 / 0.68 / 0.66 | pack 0.71, mob 0.1, underdogs 0.08 / pack 0.58, underdogs 0.17, mob 0.1 |
| order (hymn) | 0.77 / 0.6 / 0.77 | 40.13 / 22.79 / 26.5 | 0.95 / 0.96 / 0.93 | 0.95 / 0.93 / 0.92 | 11.17 / 8.21 / 9.17 | 5.49 / 5.78 / 5.93 | tidepool 10.02, offerings 1.15 / tidepool 6.98, offerings 1.23 |
| watch (drawWire) | 0.46 / 0.19 / 0.44 | 37.6 / 18 / 21.13 | 0.79 / 0.81 / 0.85 | 0.79 / 0.79 / 0.83 | 2 / 1.98 / 1.96 | 0.88 / 1.46 / 1.21 | layLine 2 / layLine 1.98 |
| works (overhaul) | 0.5 / 0.44 / 0.44 | 33.33 / 17.31 / 17.9 | 0.79 / 0.77 / 0.81 | 0.79 / 0.74 / 0.78 | 0.13 / 0.04 / 0.04 | 0.03 / 0.02 / 0.02 | steam 0.13 / steam 0.04 |

Paired against classic (95% interval):

| expedition | arm | doctrine a fight | doctrine per 10 rounds | signature usable, share of turns |
|---|---|---|---|---|
| asylum | game’s own | 0.02 (−0.12..0.17) | 0.04 (−0.03..0.13) | −0.06 (−0.17..0.04) |
| asylum | coord | −0.06 (−0.17..0.04) | 0 (−0.06..0.06) | −0.02 (−0.12..0.08) |
| burglars | game’s own | −0.04 (−0.17..0.06) | 0 (−0.1..0.1) | 0.12 (0.07..0.18) |
| burglars | coord | −0.06 (−0.19..0.06) | −0.04 (−0.11..0.03) | 0.13 (0.08..0.18) |
| dig | game’s own | −1.25 (−2.65..0.08) | 0.54 (0.25..0.83) | 0 (−0.08..0.07) |
| dig | coord | 0.21 (−1.46..2.19) | 0.61 (0.36..0.86) | −0.02 (−0.08..0.04) |
| grandarmy | game’s own | −0.04 (−0.31..0.25) | 0.21 (−0.1..0.56) | 0 (0..0) |
| grandarmy | coord | −0.08 (−0.25..0.08) | −0.03 (−0.3..0.2) | 0 (0..0) |
| kennel | game’s own | −0.04 (−0.35..0.25) | 0.13 (−0.13..0.38) | 0.03 (−0.01..0.07) |
| kennel | coord | −0.04 (−0.27..0.17) | 0.1 (−0.17..0.3) | 0.04 (−0.01..0.1) |
| order | game’s own | −2.96 (−4.17..−1.83) | 0.29 (−0.37..0.92) | 0 (−0.01..0.03) |
| order | coord | −2 (−3.25..−0.67) | 0.43 (−0.34..1.21) | −0.02 (−0.05..0.01) |
| watch | game’s own | −0.02 (−0.06..0) | 0.58 (0.3..0.87) | 0.02 (−0.07..0.11) |
| watch | coord | −0.04 (−0.1..0) | 0.33 (0.13..0.53) | 0.05 (0..0.11) |
| works | game’s own | −0.08 (−0.19..0) | −0.01 (−0.04..0.02) | −0.02 (−0.08..0.05) |
| works | coord | −0.08 (−0.19..0.02) | −0.01 (−0.05..0.05) | 0.02 (−0.03..0.06) |

- **Signatures.** The quick bot never uses one: it does not weigh them. The smart bot used only the Grand Army's Steel (0.75 a fight under classic and Coordinated turns alike) and Forward! (1.0 and 0.75). Availability is measured above; no expedition loses turns on which its signature could be used.
- **What a doctrine does per fight falls with the fight's length, not per round.**
  - The Order's doctrine (tide pools fire once a turn): 11.2 → 8.2 firings a fight (tide pools 10.0 → 7.0), 5.5 → 5.8 per 10 rounds.
  - The Dig tunnels 4.6 → 3.3 times a fight, but more often per round.
  - The Kennel's pack firings fall (0.71 → 0.58 a fight) while Underdogs doubles (0.08 → 0.17), as REPORT.md found with support beside it.
- **Passive doctrines are not counted:** the Asylum's Unreadable, the engines' rhythm, the Watch's traps holding. The doctrine column says little for the Asylum, the Burglars and the Works.
- **The expeditions that lose most under the game's own rules** (Dig, Watch, Order, section 7) keep their doctrine's rate per round. Their loss is the horrors' pursuit (Dig, Watch) or the rules together (Order), not a doctrine that stops firing.

## 9. The smart bot

Elite fights, Floors II and IV, seeds 1–2, every expedition: 32 pairs (4 per expedition, SMALL).

| arm | bot wins | rounds | decisions | first contact | casualties, bot | casualties, horrors | named by deduction | sanity spent |
|---|---|---|---|---|---|---|---|---|
| classic (mean) | 0.56 | 37.25 | 74.38 | 5.47 | 4.31 | 4.25 | 1.47 | 18.53 |
| placebo less classic | 0.03 (−0.09..0.16) | 0.56 (−8.59..9.06) | 1.06 (−17.34..18.06) | 0.03 (−0.72..1.03) | −0.22 (−1..0.63) | −0.34 (−1.12..0.47) | 0.09 (−0.25..0.53) | 0.25 (−2.75..3.28) |
| coord less placebo | 0.06 (−0.12..0.25) | −15.12 (−23.06..−6.81) | 11.66 (−8.31..35.13) | −2.16 (−3.59..−0.81) | −0.34 (−1.44..0.84) | 0.53 (−0.28..1.34) | 0.34 (−0.12..0.81) | −4.34 (−8.87..0.44) |
| exploit less placebo | 0 (−0.16..0.19) | −4.28 (−9.22..0.5) | −8 (−17.84..1.53) | −0.37 (−0.94..0.06) | −0.53 (−1.34..0.19) | −0.03 (−0.5..0.44) | 0.06 (−0.44..0.56) | −2.03 (−3.56..−0.59) |
| coord+exploit less placebo | 0.03 (−0.19..0.25) | −14.72 (−21.59..−7.75) | 12.53 (−2.97..27.69) | −1.97 (−3.41..−0.66) | −0.22 (−1.16..0.72) | 0.53 (−0.34..1.41) | 0.44 (−0.31..1.19) | −4.41 (−8.5..−0.06) |
| coord less classic | 0.09 (−0.09..0.28) | −14.56 (−25.62..−4.31) | 12.72 (−12.59..38.94) | −2.12 (−3.47..−0.94) | −0.56 (−1.69..0.59) | 0.19 (−0.56..0.94) | 0.44 (−0.16..1.06) | −4.09 (−8.69..0.53) |
| exploit less classic | 0.03 (−0.16..0.22) | −3.72 (−11.91..3.63) | −6.94 (−23.37..7.81) | −0.34 (−1.37..0.72) | −0.75 (−1.37..−0.16) | −0.37 (−1.12..0.38) | 0.16 (−0.34..0.75) | −1.78 (−4.44..0.69) |
| coord+exploit less classic | 0.06 (−0.16..0.28) | −14.16 (−23.72..−5.69) | 13.59 (−4.62..30.59) | −1.94 (−3.31..−0.72) | −0.44 (−1.34..0.44) | 0.19 (−0.59..0.97) | 0.53 (−0.19..1.28) | −4.16 (−8.75..0.09) |

- Second actions: 19.3 (bot) and 20.1 (horrors) a fight. End turn: 1.2 a fight.
- Follow-ups taken: 0.19 (bot) and 0.41 (horrors). Declines: 0.03.
- The smart bot shows none of the quick bot's loss to the pursuit (placebo +0.03; −0.09 to 0.16). With 32 pairs, only a difference above about 15 points of wins could show, so this does not say the pursuit is harmless to a stronger player.

## 10. The horrors' decision time

CPU per decision, seeds 3–4 (192 jobs; every arm played interleaved in one batch, so under the same load):

| arm | horror decisions | 95th percentile, ms | mean, ms | paired: less classic | less placebo |
|---|---|---|---|---|---|
| classic | 6529 | 111.3 | 34.33 |  |  |
| placebo | 5889 | 115.4 | 34.88 | −1.25 (−2.69..0.17) |  |
| coord | 7054 | 108.4 | 34.19 | −3.52 (−5.65..−1.54) | −2.27 (−3.87..−0.81) |
| exploit | 6260 | 115.5 | 38.9 | 0.31 (−2.49..3.04) | 1.56 (−0.85..3.85) |
| probe | 5490 | 120.4 | 36.36 | 0.12 (−3.3..2.79) | 1.36 (−1.57..3.68) |
| support | 6170 | 145.8 | 44.61 | 5.5 (1.85..8.63) | 6.74 (3.51..9.59) |
| swap | 5663 | 117.8 | 33.94 | −1.67 (−5.97..1.45) | −0.42 (−4.67..2.37) |
| forwardDeploy | 5788 | 122.1 | 38.17 | 0.76 (−2.34..3.5) | 2 (−0.78..4.53) |
| pressure | 5457 | 123.1 | 38.56 | 0.17 (−2.7..2.41) | 1.42 (−1.17..3.43) |
| intent | 5505 | 118.1 | 36.93 | 1.23 (−1.26..3.45) | 2.48 (0.38..4.29) |
| manuscript | 6015 | 113.9 | 34.74 | −0.09 (−2.68..2.09) | 1.16 (−0.98..2.97) |
| shelves | 5822 | 117.7 | 36.03 | 0.78 (−2.05..3.14) | 2.02 (−0.59..4.07) |
| breach | 4056 | 128.3 | 39.96 | 3.91 (1.05..6.81) | 5.16 (2.59..7.86) |
| rout | 5443 | 121 | 36.01 | 1.49 (−0.82..3.68) | 2.73 (0.84..4.44) |
| coord+exploit | 7898 | 103.4 | 34.91 | −4.1 (−6.49..−1.95) | −2.86 (−4.97..−0.96) |
| game’s own | 6635 | 135.4 | 40.62 | 2.02 (−1.05..4.47) | 3.27 (0.48..5.46) |
| default-coord | 5903 | 151.2 | 47.59 | 9.37 (5.87..12.9) | 10.62 (7.27..13.8) |
| default-exploit | 6334 | 133.8 | 39.37 | 1.38 (−1.99..4.23) | 2.63 (−0.38..5.17) |
| default-pressure | 6849 | 131.5 | 38.33 | 1.6 (−1.52..4.28) | 2.85 (−0.01..5.08) |
| default-forwardDeploy | 6637 | 135 | 39.1 | 1.09 (−2.59..4.04) | 2.34 (−0.96..5.06) |

- The median is not shown: the distribution has two humps, so the median jumps between them. Under classic, 57% of decisions take under 10 ms and 36% take 50 to 200 ms; few fall between.
- **Support** is the costliest single rule: +5.5 ms a decision, 95th percentile 146 ms.
- **Coordinated turns** lower the mean per decision: the second action is often cheaper to find. They also add decisions.
- Without Coordinated turns, the rest of the set has the dearest decisions: +9.4 ms, 95th percentile 151 ms.
- The game's own set costs +236 ms of CPU a fight (54 to 416) on these seeds.

## 11. What these numbers cannot tell

1. **Bot numbers say nothing about enjoyment**, nor about how clear or tense a rule feels.
2. **The quick bot does not know half the rules.**
   - Its one-ply scorer (`tools/playbot/ref-ai.js`, a frozen copy) knows nothing of the Breach, the Rout, the Manuscript, the Shelves, support or pressure. The horrors' AI plays for all of them.
   - **Its wins under those rules are a lower bound.** The Breach's −0.12 is mostly that.
   - Its End turn and Decline come from a one-ply bar, and its Probe and swap from the horrors' choosers, not from judgement of its own.
3. **The placebo is a tool-side switch.**
   - It lists a mod no rule reads among `Engine.COMBAT_RULES`, which `js/ai.js` reads in `combatHeld`. At fe23e5e nothing else in `js/` reads that list.
   - It isolates the horrors' combat-rules play as the code stands. A later change to what `combatHeld` gates changes what the placebo means.
4. **A condition or objective alone is in every fight of its arm.**
   - The game deals one to some ordinary and elite fights only, and never to a master's.
   - So these are the most such a rule does to a fight, not what it does to a descent.
   - Masters were not played. Terror 0 only; army stages by floor.
5. **The bots never use the signatures** but Steel and Forward! (smart bot only). Signature availability is not use. The doctrine counter sees only what the engine reports as firing.
6. **The samples are modest.**
   - 384 pairs overall, 48 per expedition, 64 per floor; smart bot 32 (4 per expedition: SMALL).
   - With about 20 arms and 20 measures, roughly one interval in twenty excludes zero by chance. Single surprising cells should not be read alone.
7. **The machine was shared** (load 4 to 12). CPU times are less affected than wall times, but the placebo's seeds 1–2 ran at another time; section 10 uses seeds 3–4 only.
8. **The tool's new counters do not change a fight.** A job replays identically with them: all 576 replays of classic, the game's own set and Coordinated turns on seeds 1–2, made to add the signature's open turns, matched their first records.

## 12. How to reproduce

```bash
git archive fe23e5e | tar -x -C /tmp/tree     # then copy tools/playbot/compare.js, compare-report.js and sim.js from this branch into /tmp/tree
cd /tmp/tree
node tools/playbot/compare.js --plan fights --starts all --seeds 1-4 --floors 1-6 --kinds fight,elite --stages auto --bot quick --procs 3 \
  --arms classic,combat,coord,exploit,probe,support,swap,forwardDeploy,pressure,intent,manuscript,shelves,breach,rout,coord+exploit,placebo,default-coord,default-exploit,default-pressure,default-forwardDeploy \
  --out per-rule.jsonl
node tools/playbot/compare.js --plan fights --starts all --seeds 1-2 --floors 2,4 --kinds elite --bot smart --procs 3 \
  --arms classic,placebo,coord,exploit,coord+exploit --out smart.jsonl
node tools/playbot/compare-report.js --per-rule per-rule.jsonl --per-rule-smart smart.jsonl \
  --contrasts coord:exploit,coord+exploit:coord,coord+exploit:exploit,combat:coord+exploit,combat:placebo \
  --meta meta.json --json per-rule.json --md tables.md
```

- The CPU table (section 10) is `compare-report.js --per-rule` on seeds 3–4 alone. `per-rule.json` is the report above with that run's CPU figures added as `perRuleCpu`.
- The raw records of this pass were kept outside the repository: about 24 MB of JSON lines.
