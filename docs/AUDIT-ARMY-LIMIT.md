# Command or a flat cap: audit

## The question

You asked whether to keep Command, the plan's point budget for fielding pieces (docs/ROGUELIKE.md 4.1 to 4.3), or to have a flat total of 13 to 14 pieces that players pick from and swap.

Your goals for army building:
- collecting pieces must not mean fielding an ever larger army;
- the player chooses who fights;
- swarms, small elites, trap fortresses and fast armies play differently, and all of them can win;
- it stays clear at deployment.

One thing first: **pass 1 does not depend on this choice.** Command itself is pass 3. The only part of pass 1 that touches it is "the turn limit is scored by the share of Command still standing". That needs a strength value for each piece, and both options below use one. Pass 1 can start now, calling it "the share of strength still standing", with the plan's prices as first values.

## The two options (best version of each)

**Command, cut down to one step.** Each piece has a printed price: half its rank rounded up, and the 1s and traps cost 2. That gives 7=4, 6=3, 5=3, 4=2, 3=2, runner and seer 1, assassin, martyr and trap 2. Starting parties cost 25 to 27. Each floor has a limit that rises only a little (28, 29, 30, 31, 32, 33 instead of the plan's 28 to 40), and the 15 squares stay. The horrors are built once per fight from the floor's limit, never from the lineup you pick. So swapping pieces on the bench cannot change the horrors, deployment stays one step as it is today, and most of the plan's heavy machinery goes away (the shrinking host, the two-step deploy, Commission subtracted from the horrors' sum). A 15-piece swarm, a 10-piece elite and a 5-trap fortress can each fit the same 28. The deploy bar reads "Command 26/28 · Squares 13/15", and every bench piece shows its price. About 150 to 200 lines to build.

**A flat cap, with the horrors answering what you field.** You bring up to 14 pieces and the Volume on every floor, and the cap never grows. (A variant: up to 15, at most 13 of them movers, so the last two places are traps.) The roster keeps growing, up to 20 with Dismiss, and you pick and swap from it. A flat cap alone does not work (see the numbers below), so it comes with one fix: the horrors scale on the strength of what you field, not on how many pieces you field. Strength is a weight per piece, for example 7=5, 6=4, 5=3, 4=2, 3=2, runner and seer 1, assassin and martyr 1.5, trap 1. A lineup of low ranks meets a small host, and a lineup of officers meets a large, strong one. The player counts only pieces. The deploy bar reads "Pieces 13/14 · Horrors: 11 (one 7, three officers, seven others)" and updates as you swap. At most two 7s (or one 7 and two 6s). Because the horrors now depend on your lineup, this needs the plan's two-step deploy: lock your lineup, the horrors are fixed and placed, then you place yours. A stronger lineup only ever adds or raises a horror, so you cannot keep swapping until you get a lucky draw. It drops the Command limit, track promotions raising the limit, Commission, the zero-Command Levy and the price on every chip.

## Side by side

| | Flat cap alone (today's horror scaling) | Command, one step | Flat cap + horrors answer strength |
|---|---|---|---|
| Swarms viable | No. A swarm gets no extra bodies and meets the same host as officers. | Yes on paper: 15 cheap pieces fit where 10 officers do. Not tested in fights. | Yes, but as "outnumber a small host", not "field more pieces than anyone". Measured: 13 cheap pieces meet about 8 horror movers. |
| Elites viable | Too strong: the best 13 ranks always win. | Yes on paper. Not tested. | Yes, they meet more and stronger horrors. Measured: 9-piece elite fell from 88% to 40% with the plan's weights, so the weights need tuning. |
| Traps viable | No. No trap was fielded in 210 of 210 lineups from Floor III. | Doubtful at price 2: a trap is worth less than its price by the bot's own values. | Only at a low trap weight. At weight 2 the fortress fell to 25%. Weight 1 proposed. |
| Clear at deployment | Clearest: one count. | Two numbers (Command and squares), a price on every piece, arithmetic at every deploy. | One count. The horrors' answer is shown, not calculated. |
| Work to build | Smallest (about 40 lines), but leaves the problem unsolved. | Medium (150 to 200 lines). No two-step deploy. | Larger: the two-step deploy and the host that shrinks in fixed steps. Both were already in the plan's pass 3. Drops the limit and its exceptions. |
| Main risks | Every reward and promotion is free strength; armies converge on officers. | Prices do all the balancing and the player has to learn them; any change of price changes what players count. The horrors never react to a lineup that is strong for its price. | A new strong piece also brings stronger horrors, so rewards can feel weightless. Deep floors may answer with 10 officers out of 12 horrors. Weights are hidden, so the preview has to carry the clarity. |
| Horrors' scaling | Head count: from Floor III every lineup of 11+ movers meets exactly 12 horror movers. | Fixed per floor from the limit. | Follows strength, so it is fair across shapes. Weights can be retuned without changing anything the player counts. |
| Turn limit | Today's rule (more movers left wins) rewards stalling with bodies. | Share of Command standing (approved). | Share of strength standing: the same rule with the same weights. |

## What the numbers showed

These come from scripts run against the real code (Run.newRun, setupFight, the game's own AI and the playtest bot). Raw files are in this folder.

- **The roster outgrows any cap fast.** Starting at 13 pieces (Command 25 to 27), with every fight won and the smart bot's choices, rosters average 17.9 pieces at Floor II, 20.7 at III, 23.6 at IV, 27.9 at V and 32.4 at VI (Command 67, with about 3 sevens). So under either option there is a real choice from Floor II on. These are upper bounds.
- **Today the horrors ignore what you field.** On Floor II, 13 officers and 13 cheap pieces meet exactly the same host. From Floor III every lineup with 11 or more movers meets 12 horror movers, so every piece you add after that is free strength. In AI-against-AI fights on Floor III: 13 officers won 88%, the Grand Army's starting 13 won 50%, 13 cheap pieces 35%.
- **A flat cap alone collapses into "field your 13 highest ranks".** The game's default fielding puts no trap on the board in 204 of 210 lineups on Floor II and 210 of 210 after that. Assassins disappear from Floor IV, and 2s and martyrs nearly disappear. Cheap lineups won 30% and 35% against 75% and 88% for officers.
- **The plan's Command limit (28 to 40) barely limits.** A fill by rank within it gives 14.6 to 14.9 pieces, within about 1 Command of simply taking the top 15 ranks. It too benches every trap. In the plan, the difference between army shapes comes from the horrors' scaling, not from the limit. (The nearly flat limit in the one-step version would bind much harder, but that version was not measured in fights.)
- **Scaling the horrors on strength makes shape matter.** On Floor II, 13 cheap pieces meet 7.7 horror movers, 13 officers meet 12.9. Cheap lineups rose from 30% to 55%. With the plan's prices it overshoots in places: the elite fell from 88% to 40% and the 5-trap fortress from 83% to 25%. Officers still won 75 to 78%, which is why steeper weights at the top are proposed.
- **Scoring the turn limit by share of strength matters as much as the scaling.** With today's rule, 13 officers on Floor III won all 35 of their timeouts. Rescored, their win rate falls from 88% to 48%. Under strength scaling, the fortress rises from 25% to 55%, and the gap between the best and worst shape shrinks from 58 to 32 points on Floor II.
- **How far to trust this.** Fights were 40 per lineup (plus or minus 15 points), and 13% to 93% of them reached turn 60, while the full smart bot's median fight is 31 turns, so the turn limit is over-weighted. A short smart-bot check (10 fights each) agreed in direction. Read these as directions, not tuning values. Command one-step was argued, not measured.

## Recommendation

**Take the flat cap: up to 14 pieces and the Volume, the same on every floor, with the horrors scaling on the strength you field, and the turn limit scored by the share of strength still standing.**

Why:
- It meets your first two goals outright: the field never grows, and choosing who goes starts with the first extra piece.
- It is the clearest at deployment. The player counts one thing, pieces, as in Stratego, and sees the horrors' answer instead of doing sums.
- It was the only option tested in fights, and it moved every measured shape toward the middle.
- Its weights are a tuning table the player never has to learn, so pass 3 can retune them freely. Under Command, every retune changes the prices printed on the pieces.

To be fair to Command: the one-step version is less work (no two-step deploy) and keeps a swarm as "more pieces on the board than anyone else". A flat cap with the one fix is not simpler to build than that. It is simpler to read, and it fits what you described. A flat cap with no fix is not good enough: the numbers rule it out.

## What you would need to decide

1. **Flat cap or Command.** Recommended: flat cap of 14 pieces plus the Volume. A variant is 13 movers plus 2 trap places, which makes fielding traps automatic for armies that own them.
2. **That the horrors answer your strength.** This means a new 6 also brings stronger horrors, so a descent grows stronger mainly through abilities, relics and the doctrine, not through raw ranks. Track promotions (the Grand Army's, the Works') would count too, unless you want promoted pieces to keep their old weight.
3. **Shown or hidden weights.** Recommended: hidden, with the horrors' answer shown live at lineup. The alternative is "the horrors add up your ranks (1s and traps count 3)", one sentence, but the tests suggest flat weights like that leave officers too strong.
4. **A limit at the top.** Two 7s (the plan) or one 7 and two 6s.
5. **What "swarm" means.** Under a cap, a swarm outnumbers a smaller host rather than fielding more pieces. If you want real extra bodies, a Standing Order (the Lowell Mill Bell) can let trap places hold 1s and 2s.
6. **Pass 1 goes ahead now**, with the turn limit scored by the share of strength standing, and the plan's sections 4.1 to 4.3 rewritten before pass 3.
