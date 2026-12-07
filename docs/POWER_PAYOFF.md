# Power payoff

## Composition relics

Two rare relics with their own inventory icons enter the pool from Floor III. The Engineers’ Union Token grants one Fortify use per effective copy for every sapper that starts on the board. The Key-Shaped Casting Die grants one forward trap placement per effective copy for every three traps that start on the board. It combines with Surveyor’s Pegs up to the number of traps deployed. Forward traps start revealed.

The Twin Glass multiplies each relic's contribution. The Copying Press continues to multiply abilities on the soldiers who use those opportunities, such as Wary on a sapper or Warden on a trap. Engineer’s Kit shares the Fortify pool. Both relics use the existing action and placement rules, including checks for navigable terrain, legal moves and valid middle squares. Neither charges sanity or changes casualty and resurrection rules.

The bonuses are determined when the lineup is arranged. Reserves and pieces waiting in the Kennel do not count until a later encounter in which they start deployed. Enemy composition retains the existing seeded presets and explicit adaptive encounters. A general reserve-entry relic was considered and deferred because casualty-triggered entry already distinguishes the Kennel, while alternate lineups give the other expeditions useful reserves.

## Progression feedback

The army and end-of-run screens show owned and fielded pieces, deployment capacity, specialists, abilities and relic copies. New runs record their actual starting army size. Older saves retain their roster and display its present size. Fight rules shows how many Fortify uses and forward placements this lineup supplies.

## Verification

Focused tests exercise the Twin Glass and Copying Press together, alternative lineups, existing Engineer’s Kit and Surveyor’s Pegs, the revealed-trap rule, Kennel overflow and unchanged preset opposition. Browser checks verified the fight rules, army screen and end-of-run readout at desktop and phone widths. Abandoning a run from the Army tab now opens the end-of-run screen immediately.

The main test run recorded 817 passes and four failures. All four passed on a targeted rerun after correcting the relic metadata, giving the relics distinct icons, and updating the README total. The Chromium smoke suite passed separately.

### Fixed-seed battles

The smart playbot fought Grand Army encounters on Floors III, V and VI at Terror IV. Seeds 1 through 6 per floor were used for each of two themes, sappers and traps. The bot used its default fielding policy with search disabled. Each seed compared the opening roster, a developed roster with seven more recruits and ability and relic stacks, and that same developed roster with its composition relic. The sapper roster added three sappers, a seer, a captain, a colonel and a runner. The trap roster added three traps, a sapper, a seer, a captain and a colonel. Both used Twin Glass, Copying Press and Wary and Scavenger on sappers. The themes also held Engineer’s Kit and the Gamekeeper’s Tripwire respectively. The runs matched enemy roster, terrain and encounter seed. Enemy deployment could respond to the public formation. The Key-Shaped Casting Die lineup used the first legal forward squares in board order before handing control to the bot.

| Lineup | Wins | Mean turns | Mean ending sanity |
| --- | ---: | ---: | ---: |
| Opening roster | 8/36 | 28.1 | 15.7 |
| Developed roster | 16/36 | 52.9 | 3.5 |
| Developed roster with its composition relic | 12/36 | 50.2 | 2.8 |

Development improved wins on all three floors. Floor VI went from 0/12 to 4/12. Developed armies also reached the turn limit in 20/36 battles, compared with 2/36 for opening armies. Across all 108 battles the bot attempted zero illegal actions.

The sapper lineup went from 8/18 to 9/18 wins with the Engineers’ Union Token. The trap lineup went from 8/18 to 3/18 with the Key-Shaped Casting Die and triggered forward deployment in all 18 battles. That result measures the tested placement policy. Selective placement and leaving traps concealed are available to players. Longer fights and sanity attrition remain balance risks even where the upgraded roster wins more often.

Earlier milestone reports cover opening viability across the eight expeditions, the recruitment economy, and specialization in seeded descents. The controlled sample here measures combat payoff at one Terror setting. How often players assemble these builds and how satisfying they feel remain open questions. The next playtest should track how often players use the extra Fortify charges, where they place forward traps, and whether either relic tempts them to switch to a saved specialist lineup.

- [Army foundation](ARMY_FOUNDATION.md)
- [Recruitment economy](RECRUITMENT_ECONOMY.md)
- [Army specialization](ARMY_SPECIALIZATION.md)
