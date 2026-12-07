# The 7×7 descent

Each of the six floors draws one of three authored boards for its fights, elites and masters. There are 14 clear deployment squares per side and three neutral rows. The Volume takes one deployment square. The quick-fight presets retain their original geometry. The old descent IDs stay available for saved encounters. A saved arrangement can be edited or played on its original board. The next encounter uses the new layout pool. Setup and objective memories apply only to matching board dimensions.

## Terrain and composition

| Floor | First layout | Second layout | Third layout | Ordinary host, before Terror |
| --- | --- | --- | --- | ---: |
| I · The Marrow Collection | Parallel shelves with three lanes | Central stack with two broad wings | Offset shelves for changing files | 5–7 |
| II · The Bindery | Staggered presses with room to cross behind them | Open workshop with cover on one flank | Offset machine bank and a broad approach opposite it | 7–9 |
| III · The Drowned Chapel | Broken aisle with a watched approach | Crossroads with the Eye looking across the center | Large pool with a wide dry flank | 8–10 |
| IV · The Salt Catacombs | Three straight galleries | Asymmetric niches that reward different approaches from each side | Salt island with two wide wings | 9–11 |
| V · The Tide Engine | Offset drive shafts | Wheels with a bending route between them | Broad engine hall with watched edge approaches | 10–12 |
| VI · The Sleeper’s Vault | Crooked spine dividing the center | Three separate watching niches | Dense mouth with lateral exits | 11–13 |

Every layout has connected passable ground. Removing any two neutral squares still leaves a crossing. This gives the Watch useful positions for traps and the Dig useful tunneling targets while preserving alternatives for the opponent. Floors III through VI carry one, two, two and three Eyes. The ordinary clock remains 60 turns and the late tide remains at turn 35. The Climber still gives the player 40 turns. Master wake timing, periodic effects, rites and time bargains retain their rules.

Ordinary hosts draw from a room-specific core and a floor-specific detachment. Elites have separate escort lists. Late hosts keep their sappers, scouts, assassins and traps in different proportions, and Terror IV still adds or upgrades a piece. Ordinary compositions depend on encounter and Terror, independently of a player's fielding and acquired power.

The Curator and Lodger keep their defensive traps, the Watchman keeps its Withdraw doctrine and lamp, and the Restorer keeps its captain and warlord line. The Vigil retains four martyrs and two assassins, while the Follower keeps its sapper and two runners. The Mourner keeps two seers, two sappers and its grief reaction. The Unpicker has a heavier officer and assassin line. The Climber keeps its two rank-seven engines, a rank-five escort and its clock. Turncoats still take the strongest bench units and can displace escorts. The Moth-Mother keeps five Lamp-Moths. The Sleeper and Mare still copy the committed lineup and add their own forces, subject to ordeal relief and Terror. When the copy exceeds the zone, excess copies enter after losses. The initial host retains representatives of its available combat roles and at least two traps. Relapse still adds horrors and can use the same entrance queue.

## Fielding and build interactions

The field caps are Grand Army 13, Dig 13, Burglars 11, Quiet Tide 13, Kennel 20, Asylum 12, Works 10 and Watch 13. Recruits fill eligible openings and otherwise remain available on the unlimited bench. Arrange shows the units starting on the board, the committed reinforcements and the bench, with the existing alternate-lineup controls. The top HUD keeps relic sprites beside silver. Mobile board tokens keep their ability and mutation badges.

The Kennel starts up to 13 soldiers and commits up to seven more at its base cap. Its twelve- and sixteen-dog thresholds and stacking rules stay in place. Long Table places are unrestricted and the Lowell Mill Bell’s two places still require eligible low ranks. If either pushes a lineup beyond the deployment zone, committed soldiers enter after losses. Many-jointed soldiers take legal front-row places first, and Transference patients get priority in initial deployment. If an old lineup has eight Many-jointed soldiers, seven deploy and the other remains owned. The Regulars’ Manual still uses the ten-soldier threshold, counting reinforcements toward the lineup size.

| Expedition | Compact-board interaction to watch |
| --- | --- |
| Grand Army | Formation, Forward!, Steel and veteran chains apply sooner. The open wings let opponents maneuver around concentrated officers. Compare a ten-soldier the Regulars’ Manual against a full formation. |
| Dig | One-square terrain breaks and crossings shorten routes, especially on the galleries and drive shafts. Try Pick and Shovel, Burrow and the Shaft against both central and flank defenses. |
| Burglars | Short approach lanes help probes, and alternating walls give disguises and backstabs space to work. Verify with players that Sleight and a concealed flanking threat can still change their opponent's decisions. |
| Quiet Tide | Sacrifice, binding, Hymn and raising compete for nearby space. Flood pools may be especially efficient between galleries. Compare a single pool with a chain supported by resurrection and rites. |
| Kennel | The reserve queue and packs can sustain attacks. The wide deployment and open flanks give enemies room to deny a surround. Check the full pack against narrow galleries and the mirror masters. |
| Asylum | Two-sided holds and Committal become easier to arrange, while wider routes let opponents avoid them. Test Transference and Unreadable at low sanity, including relapse. |
| Works | Slow engines start nearer the action. A train can couple horizontally in either deployment row and feed into an open lane one car at a time. The front still pulls only on quiet steps, and an 8×8 saved train retains its straight-line behavior. Test coupled movement, Steam and Overhaul against occupied chokes. |
| Watch | Forward traps, Bell Snares, Drop Grates, vaults and wires can claim a larger share of a route. The boards leave at least three initial crossings. Test whether stacked trap effects and terrain edits can sustain a lock in practice. |

Relic and ability rules, stacking and range formulas are unchanged. That includes the Signaller’s Flags, the Storming Ladder, the Hobnailed Boots, Engineer's Kit, the Engineers’ Union Token, the Key-Shaped Casting Die, Surveyor’s Pegs, the Gull Row Wards, deception, death triggers and resurrection. The Union and Foundry continue to count units that actually start on the board. The Twin Glass and Copying Press stack as before. AI placement, lane detection, pathfinding, search and beliefs use the actual geometry and player-visible evidence. Old positions from a different geometry are filtered from AI memories. AI skill and look-ahead were retained. On the compact board, an unmoved hidden piece two squares from an officer no longer automatically exempts a Runner from the opening probe penalty. The AI requires a larger advantage over its best quiet move to make that speculative attack. Adjacent threats and opportunities to capture the Volume are still evaluated.

## Measured comparisons

The smart playbot compared the previous release, `1c6bb47`, against the new board and composition package. It ran 144 battles per revision, 18 for each expedition. Both sides used their usual scoring with look-ahead disabled. Each expedition played one ordinary fight, elite and master on each floor. Seeds, expedition, room kind, starting roster changes and Terror were matched. Opening armies played Floors I–II, partial builds III–IV and full builds V–VI. Terror levels were 0, 2, 2, 4, 4 and 5 respectively. The sample covered 11 of each revision's 18 terrain layouts and 18 named encounters. A separate deployment regression covers every master, floor, room kind and Terror level for every expedition.

| Metric | 8×8 | 7×7 |
| --- | ---: | ---: |
| Mean turns | 43.57 | 30.76 |
| Median turns | 44.5 | 28 |
| Mean turn of first attack, among battles with contact | 3.94 | 2.26 |
| Attacks per battle, both sides | 6.23 | 7.10 |
| Attacks per turn | 0.143 | 0.231 |
| Objective captures | 77 | 113 |
| Captures by turn three, either side | 1 | 0 |
| Elimination / immobilization | 10 / 2 | 14 / 2 |
| Ordinary time-limit finishes | 47 | 13 |
| Climber escapes | 8 | 2 |
| Victories | 66 | 73 |
| Mean sanity lost per encounter | 5.16 | 5.72 |
| Sanity lost per turn | 0.118 | 0.186 |
| Battles ending at zero sanity | 54 | 53 |
| Eye sightings | 175 | 212 |
| Mean wounded soldiers | 3.38 | 3.60 |
| Permanent casualties | 0 | 0 |
| Illegal bot actions | 0 | 0 |

Opening, partial and full builds went from 44.0, 46.3 and 40.5 mean turns to 24.8, 34.0 and 33.5. Full builds won 18 of 48 fights on 7×7 versus 12 of 48 on 8×8 and made 9.15 attacks per fight versus 8.35. These groups face different floors and opponents. Their difference cannot isolate the payoff from a new recruit or relic. Elites accounted for much of the overall win-rate change, rising from 16 to 25 wins in 48, while ordinary victories went from 32 to 29 and master victories from 18 to 19.

### Same-opponent progression check

A separate test held Floor III, Terror II and ordinary opposition fixed. Both seeds were played for each expedition with opening, partial and full versions of its build, for 48 fights per revision.

| Roster | 8×8 wins / 16 | 7×7 wins / 16 | Mean turns on 8×8 | Mean turns on 7×7 |
| --- | ---: | ---: | ---: | ---: |
| Opening | 5 | 9 | 35.88 | 22.75 |
| Partial | 9 | 11 | 39.38 | 30.06 |
| Full | 15 | 11 | 45.13 | 31.38 |

In this smaller sample, the 7×7 bot took about nine turns longer with a full roster than at opening and gained two wins. Full builds finished faster than their 8×8 counterparts but won fewer fights. This is a remaining balance risk, especially for builds that need deliberate setup. Power progression still needs broader testing with intentional lineup and signature use. The harness's `power` mode reproduces this opponent-controlled comparison.

### Timing and attrition

The tide appeared in 18 of 32 eligible battles versus 22 of 32. Masters woke 25 times versus 17. These frequencies support retaining the existing clocks for this release. Recorded Wary firings went from 13 to 14 and the Storming Ladder from 6 to 17, while the Draft Wheel went from 50 to 42 and Fortify actions from 40 to 33 in this policy. Reinforcement rule firings rose from 38 to 39. Offerings and the Draft Wheel both fired in six 7×7 battles, versus two. On the exploratory descents, the Signaller’s Flags and the Storming Ladder both fired in six 7×7 battles, versus zero. Co-occurrence counts do not measure how often one activation directly caused the next. The bot used two rites on 8×8 and none on 7×7. It does not routinely plan signature actions, train maneuvers, forward middle-row traps or multi-turn rite combinations. Those counts describe policy behavior and opportunities, with human use still to be measured.

An additional exploratory sample paired 24 descents per revision across all eight expeditions, seeds 1–3, at Terror 0–2. It favored quicker heuristic play. The bots fought 100 battles on 8×8 and 117 on 7×7. The 7×7 bot reached Floor V once. The 8×8 bot reached Floor IV at best. Neither group cleared the descent. Mean ending sanity was 23.4 on 8×8 and 21.7 on 7×7, with six versus three Shaken battle starts and four versus eleven battles ending at zero. The groups reached different floors and encountered different rewards, so that difference warrants monitoring rather than a sanity-wide adjustment. In a separate integration smoke run, all four boosted Grand Army starts at forced AI skill 1 completed six floors. They won in 19–23 fights with no illegal moves. These runs began with a full field and stacked relics. That smoke run measures whether progression can finish, with ordinary balance measured by the paired runs.

The harness can be run against either checkout with `node tools/playbot/battlefield.js /path/to/checkout`. Add an expedition ID to restrict the sample, or pass an empty expedition and `descent` to replay the 24-run exploratory sample.

## Human playtest priorities

Measure wall-clock time, the number of turns spent probing or repositioning, how often players reconsider a deduction, and whether they want another fight after a reward. Try the same stage and room with a starting roster, a developed roster and a specialist lineup. Give particular attention to the late-floor sanity curve, repeated Eye exposure, Watch locks, Tide flood chains, Asylum holds, four-engine trains, full Kennel mirrors and mobile objective rushes. The bot results support shorter fights with denser combat. Enjoyment, recovery from mistakes and the payoff of deliberate build combinations still need human sessions.
