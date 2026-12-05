# Army progression catalog and victory rewards

## Victory rewards

A standard, elite, or non-final master victory pays silver and presents one choice among three cards. The usual lanes are a recruit, a relic, and an upgrade. When a lane has no legal option, another recruit can fill it. There is no second standard spoils screen. Existing saves with an open draft or spoils screen resolve the offers already shown.

The first two wins draw the recruit from tactical utility roles. Elites and masters retain their enhanced recruit and relic tiers. A new master reward advances the descent exactly once after it resolves. Dig finds and drafts specifically earned through a contract still resolve as their own faction or build rewards. The final master ends the descent.

## Catalog coverage

| Brief | Content |
| --- | --- |
| 24.1 Composition | People’s Army, Officer’s Commission, Engineers’ Union, Black Company, Iron Foundry, Fourth Regiment |
| 24.2 Sacrifice | Last Will, Martyr’s Testament, Funeral Bell |
| 24.3 Intelligence | Hunting Ledger, Familiar Face, Red Catalogue, Anatomical Studies, Investigator’s Reward, Perfect Reading |
| 24.4 Momentum | Blood on the Bayonet, Rolling Advance, The Opening, Ruthless Pursuit, General’s Whistle, Never Relent |
| 24.5 Formations | Spearhead, Shield Wall, Killing Field, Officer’s Guard |
| 24.6 Evolutions | Red Fuse and Black Powder, both available through a rare master reward when Dynamite is held |
| 24.7 Specialists | Executioner, Undertaker, False Colonel, Field Marshal, Hollow Man, Locksmith, Living Mine, Standard Bearer |
| 24.8 Combat rank | Blooded, Last Stand, Patient Hunter, Battle Rhythm, Brotherhood |
| 24.9 Contracts | Officer’s Wager, Perfect Expedition, Executioner’s Contract, Salvager’s Pact, Nameless Army, Grand Hunt |
| 24.10 Economy | Letters of Credit, Mercenary’s Charter, Benefactor, Gilded Blade, Quartermaster, Black Market |
| 24.11 Faction upgrades | Condenser, Transmission, Flywheel and Boiler Attachment as Works fittings, alongside the existing expedition tracks |

The Field Hospital guarantees a compatible survival ability on its featured recruit. Officers’ Quarters feature officer roles. Reserve Battalion, Second Line, Emergency Commission and Final Muster use the existing reinforcement machinery. Choose a first reserve on the Arrange bench. If the first reserve fails an entry rule, the next eligible mover enters. Waiting Kennel and Human Wave pieces keep their existing reinforcement paths. Reserve choices and undisclosed unit abilities stay private.

Fourth Regiment and Officer’s Guard require support revealed in combat. Familiar Face uses the printed rank of a revealed defender. Perfect Reading counts confirmed movers against the public army total. Disguises and hidden traps cannot satisfy that count. False Colonel can wear a rank 7 face when the deployed army supports the disguise under existing rules. These interpretations give the engine, deduction and the opponent’s view a common source of information.

Ruthless Pursuit banks a step for a mover adjacent to the enemy’s retreat square. Funeral Bell offers an extra step when a revival happens during the holder’s turn. Optional extra movements use standard legality checks and the existing extra-move limits. Dynamite remains in the inventory after it evolves. Both branches scale with Dynamite, and the branch choice occupies the one relic slot on that screen.

Black Market is a Burglars relic because it uses their fence. It tracks sold relics. The Benefactor tracks actual trader payments. Shop-earned drafts are presented after the next eligible victory. The Quartermaster discount applies to the next purchased recruit. Earned drafts and their offers persist through saves.

## Battlefield integration

The catalog uses the 7×7 descent boards, their actual board room and the consolidated Arrange screen. Composition effects count deployed soldiers. Legacy 8×8 saves retain the board they were already playing. The previous milestone reports describe their own versions of the board and reward economy.

## Seeded balance checks

The smart playbot ran two full descents per expedition on both the previous 7×7 revision and the integrated revision. Each expedition used seed 1 at Terror 0 and seed 2 at Terror IV. Picks change the available lineups and later routes, so this compares complete policies.

| Revision | Terror | Battle wins | Mean turns | Mean ending sanity | Mean final roster | Mean final relics |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Previous 7×7 | 0 | 37/45 | 26.4 | 34.9 | 15.1 | 6.1 |
| Mixed rewards | 0 | 28/36 | 25.3 | 28.4 | 13.0 | 3.5 |
| Previous 7×7 | IV | 24/32 | 30.8 | 22.0 | 10.0 | 4.4 |
| Mixed rewards | IV | 20/28 | 25.7 | 31.1 | 8.9 | 1.5 |

The mixed-reward bot chose 40 recruits, four relics, and four upgrades from 48 victory choices. Neither revision cleared a descent in this sample. The bot’s preference for recruits and reduced relic acquisition put more weight on the separate recruitment rooms and trader.

A second comparison used the same ordinary enemy roster, board, and placement seed on Floors III, V, and VI. Each build fought two seeds per floor at Terror IV with the Grand Army. The trap build moved one distant-from-the-Volume trap to a legal central square. The sample compares full builds with different recruit and ability packages.

| Build | Wins | Mean turns | Mean ending sanity |
| --- | ---: | ---: | ---: |
| Opening roster | 0/6 | 31.7 | 10.0 |
| Expanded mixed-rank lineup | 2/6 | 39.3 | 3.0 |
| Small developed officer lineup | 3/6 | 41.8 | 2.0 |
| Trap-heavy lineup | 2/6 | 40.5 | 7.5 |

Sixteen further late-floor battles exercised stacked catalog loadouts across all eight expeditions. The bot attempted zero illegal actions in these battles or in the two comparisons above. These samples leave long-run pacing and human reward preferences open. The new one-pick economy deserves more play at lower Terrors before changing relic rates or automatic silver.

## Regression checks

The full test command recorded 838 passes and 18 browser skips. Five failures found during that run passed on the final targeted rerun after updates to the stacking bounds, firing text, and reward telemetry. Catalog cases also cover private reserve data and combat marks, save and reload, conditional rank bonuses, shared extra-move limits and the Works fittings. All 18 browser cases skipped by the default run passed separately in Chromium, including 7×7 Arrange on desktop and phone and reward selection across a reload. The standalone HTML build succeeded.

## Follow-up after aftermath and replayability changes

The 7×7 descent harness ran seeds 1–3 at Terrors 0–II across all eight expeditions. In 24 descents, the smart bot won 94 of 118 battles and attempted zero illegal actions. No run cleared the descent. The bot chose 81 recruits, nine relics and four upgrades from the 94 mixed reward screens. This is one bot policy with fixed fielding, so the skew measures that policy’s choices.

The Mercenary’s Charter now draws three distinct specialist identities. Contract choices remain stored across reloads, and the Clerk’s Carbon and the Charter can both settle after a single master card before the next floor opens. A mobile Chromium regression also verifies that both Dynamite branches share one visibly rare relic card and that taking a branch advances the master reward once.
