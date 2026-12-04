# Army and Encounter Foundation

Milestone 1 is ready for gameplay review on the existing 8×8 boards. The recruitment and reward economy stays on the existing rules.

## Opening rosters

Counts exclude the Lullaby. New recruits can use every baseline deployment place from Floor I.

| Expedition | Opening pieces | Deployment cap | Opening roles and progression |
| --- | ---: | ---: | --- |
| Grand Army | 6 | 13 | Colonel, Orderly Sergeant, Engineer, Courier, Sharpshooter and Torpedo. Formation and Veterans have infantry to work with. |
| Antiquarian Society | 7 | 13 | Two Antiquarians preserve excavation and tunneling. A Navvy, Pitman, Terrier, Rat and Open Shaft round out the roster. |
| Burglars | 5 | 11 | A Fence, Housebreaker, Linkboy and two Cat-burglars keep disguises, backstabbing and fast movement relevant. |
| Quiet Tide | 7 | 13 | Two Offerings support sacrifice, raising and binding. A Binder can clear traps. |
| Kennel | 9 | 20 | Five dogs support flanking and the Whistle. The existing 12- and 16-dog stacking thresholds and the 15-piece board limit become growth milestones. |
| Asylum | 6 | 12 | A mobile roster with a Somnambulist supports surrounding, restraint and conversion. |
| Machinist’s Works | 5 | 10 | Two heavy engines, a Fitter, Tin Runner and Clockwork Tick. Four-engine coupling still requires growth. |
| Wrenhaven Watch | 6 | 14 | A Bell Snare and a Drop Grate preserve Draw the Wire from the first fight. The four movers include a Sawyer and an Urchin. |

The Kennel retains Litters and Runts. Its former half-weight treatment for ranks 1 and 2 only applies when restoring a legacy encounter preview, because new enemy hosts use their own composition.

## Encounters and saves

- `js/content.js` defines a core for each named room and authored detachments by floor. Elites add a sapper and trap. Terror IV adds an officer where there is room and upgrades an escort when the deployment zone is full.
- `js/run.js` selects the room and composition from the descent seed, floor, node and encounter kind. The ordinary composition has no input from the army, bench, lineup, relics, ranks or abilities. Enemy placement still uses the separate existing AI setup path.
- The first two floors have smaller printed master rosters. Masters retain their doctrines, ordeals, wake triggers and signature pieces. Ordeal relief weakens fixed master escorts. The Sleeper and Mare still mirror the lineup, Turncoats still draw from the bench, and relapsed horrors still join the opposition.
- Save version 14 stores each new fixed host’s selected composition. A legacy host is frozen at the composition its saved lineup would have faced. Existing rosters and already arranged or active boards are preserved.
- `js/ui.js` and the README explain the new lineup behavior. The playbot reports actual expedition deployment capacity and accepts controlled additions after the room and board are dealt.

## Opening battle comparison

The existing smart playbot played eight Floor I ordinary fights per expedition on each revision, with seeds 1–8 and look-ahead disabled. This compares the old system to the new one, so the encounter draws also differ. Times are in turns.

| Expedition | Wins out of 8, before → after | Mean battle length, before → after | Mean first contact, before → after |
| --- | ---: | ---: | ---: |
| Grand Army | 5 → 5 | 39.4 → 28.1 | 3.2 → 1.8 |
| Antiquarian Society | 5 → 7 | 47.1 → 37.9 | 17.5 → 3.4 |
| Burglars | 4 → 8 | 46.8 → 27.0 | 8.5 → 1.2 |
| Quiet Tide | 8 → 7 | 33.4 → 16.4 | 15.5 → 2.9 |
| Kennel | 5 → 7 | 30.1 → 16.5 | 2.0 → 2.5 |
| Asylum | 6 → 7 | 44.8 → 40.4 | 11.8 → 4.9 |
| Machinist’s Works | 6 → 6 | 36.5 → 39.2 | 7.9 → 1.0 |
| Wrenhaven Watch | 6 → 6 | 37.6 → 35.6 | 6.2 → 6.5 |
| All expeditions | 45/64 → 53/64 | 39.5 → 30.1 | 9.1 → 3.0 |

Reported sanity loss rose from about 0.2 to 0.3 per opening fight. This floor alone gives little evidence about sanity attrition over a descent. The main manual balance checks are the Watch’s four-mover opening, the Asylum’s longer fights, and whether a fresh army has sufficient chances to grow before the first master.

## Controlled army growth comparison

A second playbot comparison held the room, board and placement seed fixed and let the smart bot field from an expanded roster with seven test recruits. It ran two seeds per expedition, once as an ordinary fight and once against the first master, at Terrors 0 and IV. The additions are a playtest control and do not change the recruitment economy.

| Encounter | Terror | Opening wins | Expanded wins |
| --- | ---: | ---: | ---: |
| Ordinary | 0 | 14/16 | 15/16 |
| First master | 0 | 8/16 | 14/16 |
| Ordinary | IV | 12/16 | 14/16 |
| First master | IV | 8/16 | 13/16 |

The expanded lineups averaged 12.6 fielded pieces against 6.4 in the opening group. They paid a mean casualty toll of 2.34 sanity against 3.14 and finished with about 1.6 more sanity on average. These short tests do not establish long-run attrition or human difficulty. The first-master gap is the main result to check in human play.

A one-seed Terror IV sweep of all six ordinary floors kept enemy counts identical across both Grand Army lineups. The expanded lineup turned losses into wins on Floors IV and V. Both lineups lost on III and VI, and the expanded lineup reached zero sanity on both those floors. These cases are worth checking in a continuous descent, where the player has accumulated relics and abilities as well as pieces.

Four smart-bot Grand Army descents at Terror 0 ended in defeat, two on Floor I and two on Floor II. The deeper two runs fielded nine and eleven pieces by their final fights, up from six at set-out. This confirms recruits reach the board under existing progression, while the sample leaves later-floor balance open.

## Verification

The focused regression checks cover all six ordinary and elite floors, deployment fit, seeded composition independent of player changes, save migration and reloads, master signature pieces, mirror masters, Turncoats, relapse behavior, and reinforcement and resurrection costs. Tests that previously expected more enemy strength, a kept assassin or fewer enemies after leaving a slot empty now assert that the same room keeps the same composition. Rule tests that need a developed army supply the required pieces explicitly.

The existing suite ran 830 cases. The first run passed 797, flagged 17 pre-overhaul assertions or fixtures, and skipped 16 browser cases. The 17 corrected cases passed together. All 16 browser cases passed separately against a local HTTP server with Playwright and system Chromium, using fallback fonts. The standalone HTML build also passed.
