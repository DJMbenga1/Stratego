# Code review of the Stratego rework (30 November 2026)

Five reviewers (engine, run, interface, rules text, AI and bot) read commits 7c180c8..d1da7c9; a skeptic per area tried to refute each finding. Below are the confirmed ones, many found by more than one reviewer. Status of each is in HANDOFF.md.

## engine (10 confirmed of 10)

1. **[crash] js/engine.js:496** Forward! can soft-lock a fight. movesFor/legalMoves/hasRealMove still list moves for the piece that made the first Forward! move (s.forwardFirst), but applyMove throws for that piece (line 428). The 'stuck' check after the first move (line 496) counts that piece's moves, so when the first piece is the only one that can still move, the fight never ends and no legal move exists. In the UI the piece can still be selected and its squares light up; clicking one throws an uncaught 'Forward! moves two different pieces' out of onCell -> playerMove -> Run.playerMove.
   - Scenario: Grand Army (forward:1). Captain at (7,0) with its own banner at (7,1) and a mine at (6,1), so its only move is to (6,0). Sapper at (5,0). Arm Forward! and move the sapper to (6,0). Now the captain has no moves, legalMoves(player) = [sapper -> (5,0)], and applyMove for it throws. phase stays 'battle' and turn stays 'player' forever. Proven with node (fwd1.js): 'legal moves [p2>5,0]' then 'throws Forward! moves two different pieces', phase battle.

2. **[bug] js/engine.js:492** The first Forward! move uses its own end checks instead of checkEnd. When that move wipes out the last movers on both sides, it gives the Forward side the win. checkEnd gives a draw for the same position, and a draw is a lost fight in the run.
   - Scenario: Grand Army with Forward! and a Chalk relic (wardsMove), so a mine counts as a second piece with moves and canForward is true. Its last mover, a captain, attacks the enemy's last mover, also a captain: both fall. Without Forward! the result is winner 'draw', reason 'movers'. With Forward! armed it is winner 'player', reason 'movers'. Proven with node (fwd2.js): 'plain both -> over draw movers' vs 'with Forward! both -> over player movers'.

3. **[bug] js/engine.js:311** Works (engineFive): a resting Walking Engine counts as having no legal moves, so 'stuck' loses the fight. When the Engine is the player's last piece that can move, the player loses as soon as an even turn starts. The doctrine says it only rests every other turn; nothing lets the player pass.
   - Scenario: Works party whose only remaining mover is the warlord (Walking Engine), with its mines and banner, against an enemy runner. Turn 1: the Engine steps. The enemy moves, so turnCount = 2 and the Engine rests. checkEnd's hasRealMove(player) is false, so the result is finish(enemy, 'stuck'). Proven with node (engine5.js): 'turnCount 2 phase over winner enemy reason stuck'. In a run that ends the descent.

4. **[text] js/content.js:56** The Walking Engine's rules text says 'no 1 can destroy it' (also the doctrine at content.js 453 and the README), but the engine still lets a rank-1 martyr (the Drowned) destroy it. engineFive only blocks the assassin (engine.js 373). The martyr rule (engine.js 380-381) turns both 'Drowned attacks the 5' and 'the 5 attacks the Drowned' into 'both'.
   - Scenario: Works party. An enemy Drowned (martyr, rank 1) attacks the Walking Engine: result 'both', engine destroyed. The Engine attacks a Drowned: result 'both', engine destroyed. Proven with node (engine5.js).

5. **[bug] js/engine.js:668** shuffleHidden (Lodger, Sleeper, Mare) shuffles piece types but leaves p.withdraws on the piece id. The seer's withdrawal stays on whatever piece now holds the old seer's id: a captain or warlord can then withdraw, and the real seer cannot. This breaks the rule that only the seer withdraws, and the master text that says the pieces swap.
   - Scenario: Lodger fight (shuffle every 5; army has a seer). After a shuffle the former seer's id gets type captain but keeps withdraws=1. That 'captain' attacks the player's warlord and draws back instead of dying. Proven with node (shuf2.js, seed 7): 'captain attacks warlord -> withdrew would defender e0 alive true'. Another seed (shuf.js) put the withdrawal on the banner and left the real seer with withdraws=0.

6. **[bug] js/engine.js:526** Sleight swaps the 'mask' field along with type, so a disguise jumps to the other square in the enemy's view. The trade is meant to be unseen ('trade places unseen'; the UI log says 'The horrors saw nothing'), but the horrors now see the false face at the new square and a hidden piece where it stood, so they can follow the masked piece through the trade.
   - Scenario: Burglars: a seer at a8 disguised as a captain, and a real captain at b8, both unmoved. Before the sleight, viewFor('enemy') shows a8 = captain (seen) and b8 = ?. After sleight(p0, p1) it shows a8 = ? and b8 = captain (seen). Proven with node (sleight.js).

7. **[text] js/engine.js:393** The Kennel's pack tie-win also applies when a dog is defending. The rules text (content.js 59: 'when it attacks beside another of your dogs'), the doctrine (content.js 438) and the README all limit it to attacking. fightQuirks is called for the defender as well (resolve, line 386), and its pack check never asks which side is attacking.
   - Scenario: Kennel: a Ferret (seer, a dog) at (4,3) with a Terrier (runner, a dog) beside it at (4,4). An enemy rank-2 seer with no withdrawal left attacks the Ferret. Expected: a tie, both fall. Actual: result 'defender' and the enemy dies. Proven with node (pack.js).

8. **[bug] js/engine.js:452** A pack dog's two-square step counts as a runner's long move. It sets movedFar, so the horrors' deduction takes the Kennel's 5 (or seer or martyr) for a runner with certainty. It also breaks a disguise as another dog, even though that false rank can move two squares in the Kennel, which contradicts the rule that a disguise breaks only on a move 'its false rank can't' make.
   - Scenario: (a) Kennel Bull Terrier (martyr) disguised as the Mastiff (warlord, which moves two in the Kennel) steps two squares: ev.notes has maskBroken, why 'move'. (b) The undisguised Mastiff steps two squares: AI.beliefs(viewFor('enemy')) gives it cands ['runner'] at probability 1, so the AI attacks it expecting a 2. Proven with node (packmask.js, packded.js).

9. **[bug] js/ui.js:113** The fight UI's odds, Win/Lose/Trade badges and 'If your X attacks' words use oddsOpts, which passes only p.quirks. They skip fightQuirks, so Formation and pack tie-wins are left out, and the UI says 'Trade/both fall' for attacks the engine will win.
   - Scenario: Grand Army sergeant (captain) with a friend beside it, attacking a revealed enemy captain. Engine.outcome with oddsOpts gives 'both' (tie 100%), but Engine.resolve gives 'attacker'. Proven with node (odds.js).

10. **[text] js/ui.js:857** The Inspect panel tells an Asylum player that the horrors learned from movement ('so they take it for a runner' or 'so they know it isn't a trap or the banner'). The Unreadable doctrine means viewFor hides moved, movedFar and lastFrom from the enemy (engine.js 689), so these statements are false for that party.
   - Scenario: Asylum party: a hidden piece moves one square. Its Inspect panel says 'It has moved, so they know it isn't a Locked Door or the Lullaby', but viewFor('enemy') shows moved=false and the horrors' pencil marks still include the mine and the banner for it.

## run (17 confirmed of 17)

11. **[crash] js/run.js:225** The boss trim loop can run out of types it may trim. When every trimmable type is used up, find() returns undefined and the loop runs enemyArmy[undefined]--, which stores NaN under the key 'undefined'. The NaN size ends the loop, then moversOf()/line 246 reads INFO['undefined'].mover and throws. This happens at every depth (at depth 0 it throws at line 246). enterNode has already set run.pos to the boss and marked it visited, so the saved run is soft-locked: it stays on the map with no reachable node.
   - Scenario: Floor VI master (Sleeper or Mare) when 14 or more of the 15 fielded pieces are 4s or 5s. Mines are fielded last, so they go to the bench. Example: army warlord 2, captain 12, sapper 1, mine 2 against the Mare. enterNode throws 'Cannot read properties of undefined (reading 'mover')', and afterwards screen='map', pos='N-boss', availableNodes=[]. My forced-win stress run hit this with no setup: grandarmy, depth 5, seed 15, act 6.

12. **[bug] js/run.js:525** Breaking the Witch Bottle removes it from run.relics but also sets run.bottleBroken. relicPool() only filters by run.relics, so the bottle is offered again by shops, elite and boss rewards, Dig finds and events. A second bottle can never trigger, because secondChance is gated on !run.bottleBroken. The player can pay 60 silver for a relic that does nothing.
   - Scenario: Carry the Witch Bottle and lose a fight: it breaks and you retreat. Later buy or receive another Witch Bottle (it is back in the pool), then lose again. The descent ends with over.reason 'defeat' and summary.secondChance is undefined.

13. **[bug] js/run.js:535** A drawn fight (g.winner 'draw': both sides out of movers, or the turn limit with equal scores) is treated as a lost fight. It ends the descent with reason 'defeat', or uses up the Witch Bottle, and counts in stats.losses. The rules everywhere say only a lost fight ends the descent. The fight screen titles the result 'Stalemate', then the over screen says 'You lost a fight, and with it the descent.'
   - Scenario: Reach turn 60 of an ordinary fight with equal surviving-mover scores, or trade the last movers on both sides. endFight gives screen 'over', over.reason 'defeat', stats.losses 1.

14. **[bug] js/run.js:541** The Witch Bottle retreat puts the player on the first node in the map that links to the lost fight, not the node he came from. That node may never have been visited and may sit on another branch, so the retreat opens rooms his own path could not reach.
   - Scenario: Seed 1, floor I: walk 1-0-1 -> 1-1-1 (a fight), lose it while carrying the bottle. run.pos becomes 1-0-0, which was never visited, and the map now offers 1-1-0, which was not reachable from 1-0-1 (its links are 1-1-1 and 1-1-2).

15. **[text] js/run.js:231** The depth-3 rule text was changed to 'the Climber gives you 5 turns fewer' (content.js:363), but setupFight still subtracts 3.
   - Scenario: At depth 3 the Climber's fight has maxTurns 37 (40 at depth 0), while the Depth list on the expedition screen says 5 turns fewer.

16. **[text] js/run.js:347** Depth 4 says 'every horror you see costs 1 more' (content.js:364), but applyRevealCosts adds the +1 only when the base cost is above 0 (`!base ? 0`). On floors I and II only the Tall Curator costs anything, so seeing any other horror still costs 0 at depth 4. On floors III and IV most rank 1 and 2 horrors are also unaffected.
   - Scenario: Depth 4, floor I: attack a Lamp-Moth, Listener, Whisperer or Hound. The sanity cost is 0, the same as at depth 0. Only the Curator goes from 1 to 2.

17. **[text] js/run.js:242** Depth 5 says 'Every master brings two more horrors' (content.js:365), and depth 1 says one more mover in every fight. Both are added through growArmy, which stops at the 16-square capacity, so most masters already fill the board. Even with only the 12-piece starting party, the +2 holds only for the floor I masters and the Restorer. Most masters from floor II on gain 1, and the Climber, Moth-Mother and Sleeper gain none. With a grown party it is worse.
   - Scenario: Starting party, depth 4 vs depth 5 boss sizes (pieces/movers, mean of 20 seeds): curator 10/7 -> 12/9 (ok); lodger 15/12 -> 16/13; vigil, mourner and others 15 -> 16; climber 16/13 -> 16/13; mothmother 16 -> 16; sleeper 16 -> 16.

18. **[text] js/run.js:510** The Grand Army track says 'Every third horror a piece destroys raises it one rank, up to 4', but field promotion needs canPromote(u), which only seers and sappers pass (C.PROMOTE). Couriers (runner), Sharpshooters (assassin) and Color Bearers (martyr) are never raised however many they destroy. Also, a piece that crosses two thresholds in one fight is raised only once, and the missed rank never comes back.
   - Scenario: Grand Army: a fight where the assassin, runner and martyr each destroy 3 and a seer destroys 6. summary.promoted lists only the seer, and it goes to sapper (3), not captain (4), although it crossed 3 and 6.

19. **[text] js/content.js:48** Content.rules() builds a piece's rules from the module-global party (STARTS[party].mods), not from the mods of the game being shown. The UI's quick() calls setParty('grandarmy') but quickFight makes a game with no party mods. In a Quick skirmish the piece panel (ui.js:863) and the How to play rank table (ui.js:1052) therefore say 'Wins tied fights when another of your pieces stands beside it', and the engine does not apply it. The same text appears in How to play on the title screen before any descent has begun, as if it were a general rule.
   - Scenario: Title -> Quick skirmish -> inspect any of your pieces. The rules list includes the Formation line, but g.mods.player.formation is false and tied fights still kill both.

20. **[text] js/ui.js:573** The floor intro (and the map's 'master of the floor' box at line 586, which prints boss.text) describes the master from its base definition: C.twistRules(master, master.twists, master.maxTurns). At depth 3 or more the fight runs with twists a turn sooner and a shorter Climber timer, so the floor screen states the wrong timings. The in-fight panel at line 630 uses g.twists and is correct.
   - Scenario: Depth 3, floor II with the Restorer: the intro says 'Every 5th turn, one destroyed horror comes back', but the fight mends every 4th. Floor V with the Climber: the intro says 'Take its Volume by turn 40' (and the box says 'within 40 turns'), but the fight ends at 37.

21. **[text] js/ui.js:1047** The Sanity modal still describes the removed rules: 'A lost fight costs 10, or 12 against an elite or the master' and 'losing a fight at zero ends the descent'. endFight no longer takes sanity for a loss, and any lost fight ends the descent whatever the sanity. The per-floor costs it lists (line 1045) use C.revealCost alone and leave out depth 4's +1 and the Smelling Salts' -1 that applyRevealCosts applies.
   - Scenario: Open the sanity box during any descent: it promises a sanity cost for losing and implies a loss above zero sanity is survivable. At depth 4 on floor I it lists 'Tall Curator 1', but seeing one costs 2.

22. **[text] js/ui.js:1086** The trader's Training picker says 'Costs ${Run.SERVICES.promote.price} silver', the undiscounted 40. buy() charges priceOf(), which is 32 for the Burglars, so the dialog states the wrong price. The service card at line 977 correctly shows the discounted price.
   - Scenario: A Burglars' Crew descent at a trader: choose Training. The dialog says 'Costs 40 silver', the card said 32, and 32 is taken.

23. **[text] js/content.js:145** Relic, quirk, event and master texts still use the old party's piece names, while setParty renames every piece for each expedition. Examples: Service Revolver 'Your Veteran wins tied fights' (145), the Quarrymen’s Dynamite 'Your Burglars also kill...' (131), the Pedlar’s Barrow 'Each Chalk Sign...' (133), the Kennel Door event 'One of your Terriers will not leave it alone' (536), 'A Cultist joins you' (552), 'A Congregant joins you' (517), the Order Book's 'One of your Antiquarians' (507/509), Light-footed 'The horrors take it for a Terrier', and the Curator's 'Bring an Antiquarian'.
   - Scenario: Grand Army descent: the Service Revolver says your Veteran wins ties, but the army's 5 is the Colonel. The Kennel Door event talks of a Terrier and its collar while the runner is a Courier. Paying the Binder says 'A Cultist joins you' and adds a Sergeant.

24. **[minor] js/run.js:521** Works parts are counted as every dead enemy piece, so the Volume taken to win (alive=false on capture) counts as a part, though the track says 'Every horror you destroy leaves parts'. Parts are also only counted on won fights: horrors destroyed in a fight the Witch Bottle turns into a retreat give none.
   - Scenario: Works: win a fight by taking the Volume without destroying any horror. summary.parts is 1 and run.parts is 1.

25. **[minor] js/content.js:424** The Burglars' doctrine says 'One more disguise than anyone', but the doctrine's masks:1 is added on top of the two starting mask relics (pallid_mask and many_faces). The Burglars field 3 disguises against every other party's 1 at the start, two more, not one.
   - Scenario: Set out with each expedition: g.mods.player.masks is 3 for burglars and 1 for the other six.

26. **[minor] js/run.js:105** promote() renames a unit only when it stops being a runner, and runners can never be promoted (no PROMOTE.runner), so that branch never runs. Promotions that cross between animals or machines and people keep the old name. Kennel: a Ratcatcher becomes 'Harriet Ashby the Mastiff' (and now counts as a dog for Litters); a Ferret becomes 'Smut the Trapper'. Works: 'Jonah the Automaton' becomes 'Jonah the Fitter'.
   - Scenario: Kennel camp: train the Ratcatcher and the Ferret. The roster shows a dog with a person's name and a man named Smut.

27. **[minor] js/ui.js:985** The Kennel's Litters button (data-act 'camp-whelp') is in neither FIXED_KEYS nor NUMBERED, so assignKeys gives it no key. Rest gets 1 and Train gets 2, but whelping can only be reached by mouse or Tab focus, against 'Every button shows its key'.
   - Scenario: Kennel descent at a rest site with two or more dogs: the Litters card's 'Let them' button has no key and no number key triggers it.

## ui (13 confirmed of 13)

28. **[crash] js/ui.js:205** After the first move of Forward!, the UI still lets you select the piece that just moved and shows its move rings. Clicking one throws an uncaught Error('Forward! moves two different pieces') from engine.js:428. If that piece is the only one that can still move, the turn can never be finished, so the fight is soft-locked.
   - Scenario: Grand Army fight, your turn: press Q (Forward!), move a Courier from a2 to a3, then click the Courier again. 12 rings appear. Click any of them and you get pageerror 'Forward! moves two different pieces'. Soft-lock case: Engineer on a1, Lullaby on b1, Courier on c2. Arm Forward! and run the Courier to a2. Now only the Courier has moves (legalMoves reports 13), every one of them throws, and hasRealMove counts them, so 'stuck' is never declared. onCell, nextPiece (line 1238) and renderBoard (line 642) never leave out g.forwardFirst.

29. **[bug] js/ui.js:55** The coach's 'attack' tip says: 'Click a hidden horror while your piece is selected to see what would happen against each thing it could be.' In onCell (lines 205-209), clicking an attackable horror while a piece is selected makes the attack at once. Clicking your own piece moves the inspect panel to it. So with a mouse or touch, the 'If your X attacks' outcome list can never be seen; only the keyboard cursor reaches it.
   - Scenario: Select your Engineer next to a hidden horror. The tip appears. Do what it says and click the horror: the report reads 'Your Engineer (3) attacked a4: it was a Lamp-Moth (2). It's destroyed.' You get an attack, not the outcome list.

30. **[bug] js/ui.js:113** oddsOpts passes only p.quirks to Engine.outcome and Deduce.attackOdds, never Engine.fightQuirks. The tie wins from the Grand Army's formation and the Kennel's pack are therefore ignored by: the 'If your X attacks' list (line 894), the Win/Lose/Trade badges (line 729), the odds bars and percentages (line 903), and the '(You had N% to win)' note (line 227). Each says 'both fall' or 'Trade' (or 'draws back', using up a withdrawal) where the engine gives a win. The odds-mode text also says 'lose' where a seer or the Lantern would draw back.
   - Scenario: Grand Army: your Engineer (3) stands with another of your pieces beside it and attacks a horror that could be a Hound (3). The list shows 'Hound: both fall' and the badge shows 'Trade', but Engine.resolve gives 'attacker' and the real attack wins.

31. **[text] js/ui.js:1047** The sanity texts describe the old rules. The modal says 'A lost fight costs 10, or 12 against an elite or the master', and line 1048 says 'losing a fight at zero ends the descent'. The HUD tooltip (line 479) says lost fights drain sanity and 'Lose a fight at zero and the descent is over.' Run.endFight now takes no sanity for a loss, and any lost fight ends the descent at any sanity (reason 'defeat').
   - Scenario: Open the sanity panel on a run with 30 sanity and lose a fight. No 10 sanity is lost, and the descent ends even though sanity is far from zero.

32. **[text] js/ui.js:857** The inspect panel for your own piece says 'It has moved, so they know it isn't a [trap] or the [Lullaby]' or 'so they take it for a [runner]'. That is false for the Alienist's Asylum: with mods.unreadable, viewFor hides moved and movedFar from the horrors.
   - Scenario: Asylum fight: move any piece one square, then inspect it. The panel says the horrors know it isn't a Locked Door or the Lullaby, but Engine.viewFor(g,'enemy') shows moved=false for that piece.

33. **[text] js/ui.js:1086** The trader's 'Who trains?' dialog prints the undiscounted Run.SERVICES.promote.price, but Run.buy charges Run.priceOf(run, price). The Burglars' 20% discount is applied to the charge but not shown in the dialog.
   - Scenario: Burglars at a trader: the Training card button shows 32 silver. Open it and the dialog says 'Costs 40 silver'. Choosing a piece takes 32.

34. **[text] js/ui.js:573** The floor intro's master line is built from the master's base twists and maxTurns. At depth 3 and deeper, setupFight makes every twist come a turn sooner and gives the Climber 3 fewer turns, so the intro gives the wrong number. The fight screen uses g.twists and is correct.
   - Scenario: Depth 3 run with the Watchman on floor I. The floor intro says 'Every 5th turn, a lamp reveals...', but the fight runs {kind:'lamp',every:4}. For the Climber at depth 3 it says 'by turn 40', but the game's maxTurns is 37.

35. **[text] js/ui.js:125** C.rules reads the doctrine of whichever party is currently set, not the game's mods. quick() calls C.setParty('grandarmy'), but Run.quickFight creates the game without party mods. In a Quick skirmish, every piece's inspect rules (line 863) therefore say 'Wins tied fights when another of your pieces stands beside it.', which that game does not do. How to play (line 1052) from the title prints the last party's doctrine as a general rule, for example after a Works run: 'A machine: no 1 can destroy it', next to 'A 1 that attacks the enemy 5 destroys it'.
   - Scenario: Title, then Quick skirmish: inspect your Engineer and the rules list says it wins ties beside a friend. Attack a 3 with a friend beside it: both fall.

36. **[text] js/content.js:363** Depth rule 3, shown on the expedition screen's depth box (ui.js line 539), was changed in this range to say 'the Climber gives you 5 turns fewer'. run.js line 231 still subtracts 3 (maxTurns -= 3).
   - Scenario: Pick Depth 3 and meet the Climber on floor V. The depth rule promises 35 turns; the fight has maxTurns 37.

37. **[bug] js/engine.js:526** Sleight swaps 'mask' together with the identity. A disguise shown to the horrors therefore jumps to the other square in their view, while their per-id facts stay where they were. The UI's message 'The horrors saw nothing.' (ui.js line 199) is false, and the disguised piece's new square is handed to the AI.
   - Scenario: Burglars: disguise your Burglar on g7 as the Prizefighter, start the fight, then use Sleight on it and an Urchin on d7. Before, viewFor(enemy) shows a warlord at g7 (6,7). After, it shows the warlord at d7 (6,3).

38. **[minor] js/ui.js:1185** Two new buttons get no keyboard key. Camp 'Let them' (camp-whelp) and Settings 'Show every tip again' (coach-reset) are in neither FIXED_KEYS nor NUMBERED, though How to play says 'Every button shows its key'.
   - Scenario: Kennel at a rest site: Rest is 1 and Choose who is 2, but 'Let them' has no key. The Settings modal: coach-reset has no key.

39. **[minor] js/ui.js:863** The inspect rules list for your pieces comes from C.rules(side,type), which knows the party doctrine but not relic mods. Holding a relic, it states rules the engine does not apply.
   - Scenario: With the Cannon-Bronze Star (tiesWin), your 3's rules say 'Ties with a 3: both fall.' while the engine gives you the tie. With the Pedlar’s Barrow, your trap shows 'Never moves.' just above the fact 'It can step one square, once, this fight.' With St. Wren’s Candle Stubs, the trap's rules still say a Hound clears it.

40. **[minor] js/ui.js:1337** The hot-reload resume path start(data) restores data.run without calling C.setParty(run.startId), unlike 'continue' (line 1103). After a reload, a non-Grand-Army descent shows Grand Army names, sprites (partySpr uses C.partyOf()) and doctrine rules text, while the engine still applies the real party's mods.
   - Scenario: Mid-descent with the Kennel, the artifact host reloads through window.claude.hot. Pieces now read Colonel and Sergeant, are drawn as pp_grandarmy_*, and the rules say they win ties beside a friend, but the game runs pack rules.

## text (22 confirmed of 23)

41. **[bug] js/content.js:56** The Works doctrine says 'no 1 can destroy' the Walking Engine. The engine only guards against the assassin. A Drowned (rank 1, martyr) still destroys it, and does so whether it attacks or is attacked.
   - Scenario: Play the Works (engineFive). An enemy Drowned attacks your Walking Engine, or your Engine attacks a Drowned. The result is 'both' and the Engine falls, although rules('player','warlord') and the doctrine text (content.js:453, README) say no 1 can destroy it.

42. **[bug] js/content.js:408** The Grand Army track says 'Every third horror a piece destroys raises it one rank, up to 4'. Field promotion uses C.PROMOTE, which has only seer, sapper and captain. Runners (Couriers), assassins (Sharpshooters) and martyrs (Color Bearers) never promote, however many they destroy.
   - Scenario: Grand Army: win a fight in which every Courier, the Sharpshooter, the Color Bearer and the Picket have 3 kills. Only the Picket (seer) is promoted.

43. **[text] js/content.js:363** Depth 3 says 'the Climber gives you 5 turns fewer'. The code takes 3 turns off (the old text said 3).
   - Scenario: Start a depth-3 descent and reach the Climber. The fight's maxTurns is 37, not 35.

44. **[text] js/content.js:364** Depth 4 says 'every horror you see costs 1 more'. Horrors whose base cost is 0 still cost 0, which on floors I-II is everything but the Curator.
   - Scenario: At depth 4 on floor I, reveal a Cyclops, Hound, Moth, Listener, Whisperer or Drowned. No sanity is lost, against the text's +1.

45. **[bug] js/content.js:365** Depth 5 says 'Every master brings two more horrors'. The +2 goes through growArmy, which stops at board capacity (16). Most masters are at or near 16 already, so floors II-VI gain 0 or 1, not 2.
   - Scenario: Compare depth 4 with depth 5 on the same seed and the starting Grand Army. Masters on floors II-IV and the Mare gain +1. The Moth-Mother and Sleeper gain +0. With a slightly bigger party, every master from floor II on gains +0. Only the floor I masters get +2.

46. **[text] js/ui.js:1047** The Sanity modal makes claims the run no longer does. 'A lost fight costs 10, or 12 against an elite or the master' is not implemented: SANITY.loss and eliteLoss are read nowhere but this text. 'Losing a fight at zero ends the descent' implies a loss above zero does not, but every lost fight ends it. The per-floor cost list uses bare revealCost and ignores the depth-4 +1, Smelling Salts and the Leaf.
   - Scenario: Lose a fight while holding the Witch Bottle. No sanity is taken, despite the modal's 10/12. With the Leaf of the Forty-first Volume the modal still lists 'Tall Curator 1' although seeing it costs 0.

47. **[text] js/ui.js:58** The coach tip, How to play (ui.js:1071) and README:31 say each kind of horror has 'a sound of its own' and that once learned 'you know its kind by the sound'. There are only 3 sounds for 7 kinds, so 2 or 3 kinds always share one. A sound only rules out kinds known to make another sound.
   - Scenario: In any descent, learn that Drowned make 'a wet drag'. A later hidden horror that drags could still be a Curator or a Whisperer.

48. **[bug] js/ui.js:894** The attack preview ('If your X attacks'), the odds badge and the 'You had N% to win' note all use oddsOpts, which passes p.quirks and not Engine.fightQuirks. The Grand Army formation and the Kennel pack tie-wins are missed, so the UI shows 'both fall' for a fight the engine resolves as a win.
   - Scenario: Grand Army: your Engineer (3), with a friend beside it, selects a hidden horror that could be a Hound (3). The preview says 'both fall', but the attack wins.

49. **[text] js/content.js:59** The pack rule says a dog wins ties 'when it attacks beside another of your dogs' (and so do the doctrine text at line 438 and README:59). The engine also gives the tie to a defending dog beside another dog.
   - Scenario: Kennel: a Terrier stands beside another Terrier, and an enemy Lamp-Moth (2) attacks it. The Moth dies and your Terrier survives (result 'defender'), although the text limits the tie-win to attacking.

50. **[text] js/content.js:230** The twist text 'Its Volume starts walled in by traps (Counterfeits). Bring a 3 to clear them.' is almost never true, and README:69 repeats it. The wall setup places 2 mines at random among up to 5 guard squares, diagonals included, so the Volume nearly always has an open side.
   - Scenario: Fight the Tall Curator (or the Lodger). In about 98% of setups the Volume can be reached on an open square without clearing any trap. In about 10% no trap touches it at all.

51. **[text] js/content.js:58** rules() always adds the current party's doctrine lines. Quick fights call setParty('grandarmy') but run with default mods (no formation), and the title-screen How to play uses whatever party was last set (Grand Army on a fresh load). Both state 'Wins tied fights when another of your pieces stands beside it' for every rank, as if it were a general rule.
   - Scenario: Start a Quick skirmish and inspect your Engineer. It says it wins ties with a friend beside it, but g.mods.player.formation is false, so a 3 vs 3 tie destroys both. The same line shows in every row of How to play opened from the title.

52. **[text] js/ui.js:857** The inspect facts for your own piece say 'It moved more than one square, so they take it for a Terrier' or 'It has moved, so they know it isn't a trap or the Lullaby'. Under the Asylum's Unreadable doctrine the horrors' view hides moved, movedFar and lastFrom, so they know neither.
   - Scenario: Play the Asylum, move a piece, and inspect it. The panel claims the horrors know it is not a Locked Door. viewFor shows them moved=false.

53. **[text] js/ui.js:573** At depth 3 and deeper, the floor intro's master rule and the map's master box (ui.js:586, boss.text) show the base twist numbers. The fight actually uses every-1 turns and the Climber's reduced limit.
   - Scenario: Depth 3, floor V with the Climber: the intro says 'Take its Volume by turn 40' and the master box says 'within 40 turns', but the fight's limit is 37. Floor II Restorer: 'Every 5th turn' is shown, and it actually fires every 4th.

54. **[text] js/content.js:40** rules(side,type) reads only party mods, never relic mods. With relics held, the per-piece rules in the inspect panel and How to play contradict the engine: The Cannon-Bronze Star or Service Revolver (still says 'Ties ... both fall'), St. Wren’s Candle Stubs (the enemy Hound 'Clears a Chalk Sign safely'), the Pedlar’s Barrow (your trap 'Never moves'), the Quarrymen’s Dynamite (the Curator beaten only by a 5), and Planchette or Annotated Catalogue (the withdraw counts).
   - Scenario: Hold St. Wren’s Candle Stubs and inspect an enemy Hound: 'Clears a Chalk Sign safely', but the engine destroys it. Hold the Pedlar’s Barrow: your trap reads 'Never moves', yet movesFor gives it 4 steps.

55. **[bug] js/run.js:76** Once the Witch Bottle breaks it is removed from run.relics, so relicPool offers it again in shops and rewards. A second bottle does nothing, because run.bottleBroken stays true.
   - Scenario: Lose a fight with the Witch Bottle (you retreat). Buy or take a new Witch Bottle and lose again. The descent ends with reason 'defeat'.

56. **[minor] README.md:80** README says '20 relics'. Content.RELICS has 18 (hounds_nose and field_glasses were removed). The README code table (line 86) still lists 'study, lantern' among the engine's rules.
   - Scenario: Count Object.keys(C.RELICS): 18.

57. **[minor] js/ui.js:274** twistText names the wrong master. The Unpicker's mend is logged as 'The Restorer’s key turns', and the Mare's grief (grief:true) as 'The Mourner feels it'.
   - Scenario: Floor IV with the Unpicker: every 5th turn the log credits the Restorer. Floor VI with the Mare: after any sanity loss the log credits the Mourner.

58. **[minor] js/ui.js:153** The fight-start log calls the exposeOne relic 'The Torn Page'. Its name is 'Leaf of the Forty-first Volume'.
   - Scenario: Hold torn_page and start a fight. The log reads 'The Torn Page betrays your …'.

59. **[minor] js/ui.js:394** Clearing a Counterfeit with a Forgery-sense quirk on a non-3 piece is logged as 'Your <3's name> knows a forgery'. The coach tip (ui.js:59) also says 'only your 3 … can clear one', which Forgery-sense contradicts (engine.js:371).
   - Scenario: A Courier that earned Forgery-sense attacks a Counterfeit and wins. The log credits your Engineer.

60. **[minor] js/content.js:69** rulesLine (used on recruit, reward and promotion cards and in the roster) shows rules()[2]. When the party has a doctrine line, that line replaces the piece's own role. A Grand Army 3 reads 'Rank 3. Wins tied fights when…' and never says it clears traps. Seers and martyrs lose their withdraw and take-down lines in the same way.
   - Scenario: Grand Army or Dig: a recruit card for an Engineer or Antiquarian says nothing about clearing traps. Kennel: a Ferret card shows the dog tie line instead of 'draws back'.

61. **[minor] js/content.js:145** Relic, quirk and event texts use the old base names ('Your Veteran wins tied fights', 'Your Burglars also kill Tall Curators', 'Each Chalk Sign', 'as an Antiquarian does', 'take it for a Terrier', 'One of your Antiquarians/Terriers'). They are not adjusted to the current party, so they name pieces that party does not have.
   - Scenario: As the Grand Army (Colonel, Sharpshooter, Torpedo), the Service Revolver says 'Your Veteran wins tied fights' and the Quarrymen’s Dynamite says 'Your Burglars…'.

62. **[minor] js/ui.js:1055** 'Win a fight' in How to play, and the README, list only the Volume and destroying every mover. The engine also ends a fight at maxTurns (60) on surviving movers, and treats a mutual wipe-out or a time-limit tie as a draw. endFight then counts the draw as a lost fight and ends the descent, which no rules text says.
   - Scenario: Your last mover trades with their last mover. The text says destroying every horror that can move wins, but the result is 'draw' and the descent ends with reason 'defeat'.

## ai (13 confirmed of 13)

63. **[bug] js/engine.js:449** A Kennel pack dog that moves two squares is marked movedFar, so the horrors' deduction is certain it is a runner (Terrier), even though view.mods.player.pack tells them which ranks the pack moves two. Once a second non-runner dog does it, the runner count no longer fits, deduce() falls back and drops every movedFar fact, so the real runners can't be told apart either.
   - Scenario: Kennel (pack: warlord, runner, seer, martyr). The Mastiff (5) steps from (7,0) to (5,0). AI.beliefs(viewFor(g,'enemy')).pieces.p0 = {cands:['runner'], probs:{runner:1}}, relaxed:false. Then the Ferret (seer) also moves two: p0 and p2 each get cands [warlord,captain,runner,seer,martyr], relaxed:true, and the real Terrier that then runs far is no longer known to be a runner either. In play: a hidden Curator next to a Mastiff that just moved two squares attacks it in 33 of 50 seeds and dies. A Mastiff that stepped one square is attacked in 4 of 50.

64. **[bug] js/ai.js:280** When the attacker can still withdraw (safe), a losing or tied attack is added to `survive` and then scored by `survive * (here - there + positional(m) - positional(p))`. That scores the withdrawal as if the piece had moved onto the target square with the defender gone. In fact it stays where it was, revealed, next to a defender that is still alive. So the AI counts the defender's threat as escaped and throws Listeners at pieces it already knows are stronger, which gains nothing.
   - Scenario: Enemy Listener (withdraws 1, hidden) at (3,3) beside a revealed player Cultist (rank 4) at (4,3). scoreMoves gives the attack 0.95, about the same as retreating (0.92 to 1.05). With withdraws 0 it scores -2.75. chooseMove attacks the known Cultist 15 times in 100 (0 times without the withdrawal). The Listener withdraws, now revealed, beside the Cultist, and the Cultist takes it next move ('attacker').

65. **[bug] js/engine.js:669** shuffleHidden (the Lodger's twist) deals the types out again among hidden pieces but leaves p.withdraws on the piece object. The Listener's once-a-fight withdrawal therefore lands on whatever horror is now in that slot, and the new Listener has none. The AI also reads its own p.withdraws, so it scores attacks by that horror as safe.
   - Scenario: An enemy army with seers and the twist {kind:'shuffle', every:1}. After the first shuffle, the withdrawals sit on the wrong kind in 182 of 200 games (e.g. 'e4:seer withdraws=0, e6:captain withdraws=1'). A directed case: after the shuffle, piece e0 (a seer before, now a Tall Curator) attacks the player's 5. Its result is 'withdrew' (would: 'defender'). A rank-4 horror draws back, which the rules give only to the seer.

66. **[bug] js/run.js:456** grieve() (the Mourner and the Mare) reveals a player piece through Engine.callOne after applyMove has already run checkMaskContradictions, and does not run it again. When the revealed piece is the real holder of a rank a disguise is showing, the horrors see more of that rank than the army holds until the next applyMove ends. The enemy AI picks its move in that window: deduce() is inconsistent at every relaxation and returns uniform odds for every hidden piece.
   - Scenario: Grand Army, floor IV master forced to 'mourner', the Lullaby disguised as the Colonel (warlord). Seed 1, turn 1: the player's attack costs sanity, the Mourner reveals p3 (the real Colonel), and viewFor(g,'enemy') now shows 2 Colonels (p0 disguised, p3 real) against an army of 1. AI.beliefs(...).consistent === false, and a hidden piece reads {captain:.125, sapper:.125, ..., mine:.125, banner:.125}. Run.enemyMove then chooses its move from that belief.

67. **[bug] js/engine.js:526** sleight() swaps `mask` along with `type`, so a disguise moves to the other square, and the horrors see it move. The enemy's view of both pieces changes, which shows them exactly which two pieces traded. The UI tells the player 'The horrors saw nothing.' (ui.js:199).
   - Scenario: Burglars, a runner on c2 disguised as the Prizefighter (warlord). Before the sleight the enemy view reads 'p1@6,1:? p2@6,2:warlord'. After sleight(p2,p1) it reads 'p1@6,1:warlord p2@6,2:?': the face jumped one square. Trading a disguised Cracksman with the real Prizefighter likewise moves the 'warlord' face from one piece to the other.

68. **[bug] js/engine.js:590** The Walking Engine's rest (movesFor returns nothing for an engineFive 5 on even turns) counts as having no legal move. When the engine is the Works' only piece that can move, checkEnd finishes the fight 'stuck' for the horrors at the first even turn, and a lost fight ends the descent. The doctrine says the engine only moves every other turn, not that resting loses.
   - Scenario: Works: the player has only the Walking Engine (5), a trap and the Lullaby. Turn 1: the engine moves. The horrors move, turnCount becomes 2, and checkEnd -> hasRealMove(player) is false -> finish(enemy,'stuck'). The fight is lost although the engine would move again on turn 3.

69. **[bug] js/engine.js:428** Forward! can lock up a fight. canForward only checks, when it is armed, that two pieces have moves. If the first move takes the only square the other piece could move to, the second move must come from a different piece and none can move. The applyMove after the first move (`if (!hasRealMove(s, ev.side))`) counts the piece that already moved, so the fight neither ends nor goes on, and the UI has no way to cancel Forward!.
   - Scenario: Grand Army: Sergeant at (6,1), Engineer boxed at (7,0) with the Lullaby at (7,1). Its only move is up to (6,0). Arm Forward! and move the Sergeant to (6,0). legalMoves lists only the Sergeant's moves, applyMove rejects every one ('Forward! moves two different pieces'), turn stays 'player' and phase 'battle'. The fight is stuck, and so is the saved descent.

70. **[text] js/engine.js:393** fightQuirks gives the pack's tie win to the defender as well (resolve passes fightQuirks(s, q, p) as defQuirks). The rules text (content.js rules(): 'Wins tied fights when it attacks beside another of your dogs'), the doctrine text and the README all say the pack wins ties only when it attacks.
   - Scenario: Kennel: a Ferret (rank 2 dog) at (4,3) stands beside a Bull Terrier dog at (4,4). An enemy Lamp-Moth (rank 2) attacks the Ferret. The result is 'defender' (only the moth falls), not 'both'. The test titled 'formation and the pack win ties' never checks a pack tie at all.

71. **[text] js/ui.js:858** The inspect panel for one of your hidden pieces tells you what the horrors learned from its movement ('It has moved, so they know it isn't a Locked Door or the Lullaby', or, after a run, 'so they take it for a Runaway'). The Asylum's unreadable doctrine hides moved, movedFar and lastFrom from the enemy view (engine.js:689), so both lines are false for that expedition. The 'What the horrors think it is' bars just below show mine and banner still possible, so the panel contradicts itself.
   - Scenario: Asylum: move a hidden Attendant one square and inspect it. The panel says the horrors know it is not a Locked Door or the Lullaby, but AI.beliefs(viewFor(g,'enemy')) still gives it mine and banner odds, because the view reports moved:false.

72. **[crash] tools/playbot/players.js:296** The naive bot's reward choice returns Math.floor(rng()*0) = 0 when the reward has no options, and sim.js:129 then reads run.pending.options[0].kind and throws. Empty rewards happen in the game: rewardOptions for an elite or a master is just relicOffers plus refits, which is [] once every relic is owned. The Dig's finds make that reachable. The player then sees 'Something precious lies where it fell. Take one.' with no cards (ui.js:960).
   - Scenario: node tools/playbot/batch.js --mode descent --kind naive --runs 10 --seed 1 --cfg '{"start":"dig"}' gives 1 error in 10 (seed 5): 'TypeError: Cannot read properties of undefined (reading 'kind') at playDescent (sim.js:129)'. Instrumented: the boss reward on floor V had options [] with 18 of 18 relics owned. test/autoplay.js picks Math.floor(rng()*o.length) the same way and would crash in Run.takeOffer.

73. **[minor] tools/playbot/players.js:39** The smart bot's evaluate() still scores a drawn fight at -15 against -60 for a loss. Under the new rules Run.endFight treats a draw (winner 'draw') as not won, so a draw ends the descent exactly like a defeat. The look-ahead will prefer a draw (a time-limit draw, or trading the last movers) to a riskier line that could win. The lossWeight comment 'the dead stay dead' is also stale.
   - Scenario: In a sampled world near maxTurns, a line that ends 'turns'/'draw' scores -15 and one that risks a loss scores lower. In the real run either result gives run.over.reason 'defeat'. AI-vs-AI sims draw 1.5 to 2% of fights (test/sim.js: 3/200 and 4/200).

74. **[minor] js/engine.js:694** viewFor removes mask, unit, gazes, moveOnce and kills from opponent pieces but leaves `withdraws` (and killedBy). A hidden seer has withdraws 1 and every other hidden piece 0, so the view that is supposed to carry only public information names every hidden seer. Nothing reads it today (the AI reads withdraws only on its own pieces), but it breaks the 'the AI only ever receives a view' contract.
   - Scenario: An army with two seers: Engine.viewFor(s,'player') lists hidden enemy pieces e2 and e9 with type:null and withdraws:1. Both are the true seers.

75. **[minor] test/run.test.js:293** Some tests claim coverage they don't have. (1) `assert.equal(Run.raise(order), null); // once a fight` passes only because no piece is fallen by then; raisesLeft is never what stops it. (2) The test titled '... the Works refits; the Dig finds' never tests the Dig's finds (its last block tests the Asylum's case notes). (3) engine.test.js:436 'formation and the pack win ties' never checks a pack tie (and would have caught the pack winning ties on defence). (4) run.test.js:66 `<= Run.capacity(A.n) || boss.army.length` is always true (a function's arity).
   - Scenario: Set order.fight.raisesLeft = 5 after the first raise: Run.raise(order) still returns null, so the 'once a fight' assertion would pass even if raising were unlimited. Removing the finds code in Run.endFight would leave npm test green.

