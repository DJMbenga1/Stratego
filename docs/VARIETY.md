# Variety in the descent

This plan sets out how run 20 should come to play differently from run 1. It merges forty ideas from four design angles (route, fight, foes, build), written on 30 November 2026. Nothing in it is built yet. Each item names the files and functions it touches, and each pass in the last section fits in one session.

## Where we are

Smart bot (the sampling look-ahead player), Grand Army, depth 0:

| Measure | Now | Target after "Build first" |
|---|---|---|
| Descents won | 53% | 40–55% |
| Fights won | 96% (all kinds) | ordinary 97–99%, elites about 92% |
| Masters won | 95–100%; the Climber and the Moth-Mother about 80% | 85–92% each; none under 75% |
| Sanity at the start of floors IV–VI | full | 40–70% of max |
| Lead changes in a fight | 0.4 (all kinds) | 0.8 or more in master fights; 0.6 overall |
| Naive bot descents | 3% | 5% or less |

Why the numbers look like this:
- **The master is not the hardest fight on its floor.** Losses are spread over about 15 fights (0.96^15 ≈ 0.54).
  - Most twists only reveal your pieces (vigil, lamp, follow, grief), and a one-ply AI makes little use of a revealed piece.
  - Floor I's masters bring six or seven movers whatever you field, because `C.SCALE.boss[0]` is 0.
- **Nothing spends sanity, and it keeps coming back.**
  - Gains: every new floor gives +8 sanity and +4 to the maximum (`afterReward`), a master's fall gives +10 (`C.SANITY.bossWin`), and a rest gives 15. (Since the variety pass: a new floor gives only the +4 to the maximum, and a master's fall +5.)
  - Costs: only sights on deep floors, the Eye and the Order's raise spend it.
  - `C.SANITY.loss` and `eliteLoss` no longer do anything, because a lost fight ends the descent.
- **Every run has the same shapes.**
  - Every floor has three rows and then the master (`ROW_KINDS`).
  - Every room sets up by one recipe (`AI.chooseSetup`: the Volume on the back row, traps beside it 75% of the time).
  - A room's encounter is dealt only when you walk in (`setupFight`), so routes are picked by icon.

## Principles

Variety here means:
1. **A different good choice, not a bigger number.** Each addition must change what a good route, party, setup or move is. A modifier that only scales a number is not variety.
2. **Deal from fixed pools, and learn in play.** Sounds are the model: a small fixed pool, dealt fresh each descent, learned by watching and attacking, and worth more the more runs a player has played. Run 20 should be a new deal, read by a better player.
3. **Rules are stated; tendencies are learned.** Anything that changes who wins a fight, how a piece moves or when a fight ends is printed in one line before deployment. That line is generated from the same data that runs the rule, as `C.twistRules` is. Only tendencies (how a room sets up, what a kind tends to do) are left for the player to learn, and none of them is ever a certainty.
4. **Risk goes where it was chosen.** Losses should come at the master and in rooms the player chose (elites, awake rooms, wagers), not evenly from ordinary fights.
5. **Sanity is spent.** It buys safety, routes and knowledge, and it does not refill for nothing.
6. **Both sides alike.** A rule that could apply to either side runs through the same engine path (`s.mods[side]`, `movesFor`, `outcome`).

It must not mean:
- A new way to see a hidden piece. Attacking stays the only proof, the army list stays exact, and the pencil marks never lie.
- A rule the player cannot see before he deploys.
- A new screen before every fight. New choices go on screens that already exist (the map, deploy, the camp) or come at most once a floor.
- Power carried between runs. Unlocks add to the pools and do not make later runs easier.
- Lore in place of rules. Every card leads with its rule, in one sentence.

Every item ships with these:
- **A key for each new action.** In a fight W, A, S, D and N move the cursor. Free there: I, J, K, U and Z, and E once the dead gaze path is removed.
- **Pixel art.** Port it from Wrenhaven through `tools/port-wrenhaven.js` where a tile exists. The tile names given below are checked against Wrenhaven's `tiles_plate.js`.
- **One coach tip** in `TIPS`, and one line in How to play.
- **A test** in `test/`.
- **A playbot that uses it** before any number is tuned.

## Dropped
- **Veiled host** (the army list shows ranks, not kinds): it blurs the one exact public fact that the pencil marks and the Ranks ladder rest on. Its cheap part, the Hush, survives as a fight condition.
- **Other ways to win a fight** (Hold the landing, Hold out, Hunt): they change how a fight is won, which is the first rule of Stratego. Hunting one piece survives as the quarry wager.
- **Announced army shapes** ("its Volume stands in its front row", "its traps stand in its front row"): printing where the Volume or the traps stand is a placement reveal. They are kept as unannounced room habits (item 6).
- **The Bell square**: one step marks every hidden piece within two squares as a mover or not, which is close to a reveal tool.
- **Sounds through the door for kinds not yet heard**: by comparing rooms, a player could work out the sound deal without seeing a horror. The room tell names only sounds already learned (item 5).
- **The Muster screen before every fight**: it adds a screen before every fight for a choice the stair makes once a floor. Its two relics move to item 8.
- **The dare as its own system**: a fight offers at most one bet, so the dare is folded into wagers.
- **Bane as "counts one rank higher"**: it changes who beats whom between ranks. It is kept as "wins tied fights against that kind" (Scars).
- **Threat marks on map nodes**: a count of skulls is just a number, and the room's name and line already say what to expect.

## Build first

| # | Idea | Effort | Fixes |
|---|---|---|---|
| 1 | Masters fight by a rule of their own | S | masters too easy |
| 2 | Masters that wake | M | masters too easy; fights rarely turn |
| 3 | Nerve: sanity buys a safe attack, and stops refilling | M | sanity vestigial |
| 4 | Dark passages and the watch at the stair | S | sanity vestigial; every route the same |
| 5 | Rooms you can read from the map | S | routes picked by icon |
| 6 | Room habits | S | the same attack plan every run |
| 7 | Awake rooms | S | too few hard fights the player chooses |

### 1. Masters fight by a rule of their own (S)

**What the player sees.** The master's box gains a first line, its doctrine, written the way the expeditions' doctrines are. The horror column of the Ranks ladder marks the exception. The masters of floor I bring a host to match yours.

First guesses. Every rule below already exists in `MOD_DEFAULTS` and is passive; none changes how a piece moves except the Climber's:

| Master | `doctrine` (on `mods.enemy`) | Its line |
|---|---|---|
| Tall Curator | `formation` | Its pieces with another beside them win tied fights. |
| Watchman | `anyWithdraw: 2` | Twice a fight, an attack of its that goes wrong draws back instead. |
| Restorer | `captainTies` | Its Tall Curators win tied fights. |
| Lodger | `extraWithdraw: 1` | Its Listeners can draw back twice a fight, not once. |
| Vigil | `assassinKillsCaptain` | Its Whisperers destroy your 4s when they attack first. |
| Follower | `sapperWithdraw` | Its Hounds can draw back from one losing attack a fight. |
| Mourner | `tiesWin` | It wins every tied fight. |
| Unpicker | `warlordTies` | Its Cyclops wins tied fights. |
| Climber | `engineFive` | A 1 cannot destroy its Cyclops. Its Cyclops moves only every other turn. |
| Moth-Mother | `pack: ['runner']` | Its Lamp-Moths win tied fights with another Moth beside them. Moths already fly, so their movement does not change. |
| Sleeper | your doctrine's passive part (`formation`, `tunnel`, `engineFive` or `pack`; `formation` for any other party) | It fights by your expedition's rule. |
| Mare | `captainTies`, `warlordTies` | Its Tall Curators and its Cyclops win tied fights. |

**Why it matters.**
- A rule that changes who wins a fight bites however simply the AI plays. A reveal does not.
- Twelve rules ask for twelve different answers: keep your pieces apart near the Curator, keep 4s away from the Vigil's Whisperers, bring no 1 for the Climber's Cyclops.
- The box says which answer is needed before the player deploys.

**Implementation.**
- `js/content.js`:
  - Add `BOSSES[id].doctrine`.
  - Add a `DOCTRINE_TEXT` map from each mod to its horror-side wording. Any player piece it names comes from `C.name('player', type)`.
  - `twistRules(boss, twists, maxTurns)` prints the doctrine first.
  - Raise `SCALE.boss[0]` from 0 to about 1.0. Floor VI stays 0, because its masters copy the party.
- `js/run.js` `setupFight`:
  - For a master, use `mods: { player: fx.mods, enemy: Object.assign({}, b.doctrine) }`.
  - The Sleeper takes the passive part of `C.STARTS[run.startId].mods`. It never takes masks, sleight, Forward! or raise, because the AI cannot use them.
- `js/ai.js` `estimate`: it calls `Engine.outcome` without quirks, so formation and pack ties are missing from its sums. Pass in the same quirks `Engine.fightQuirks` builds, or the Curator and the Moth-Mother will play as if they lacked their rule.
- `js/ui.js` `renderArmies`: show the exception on the horror column. `renderFight` and `renderMap` already print `twistRules`.

**Effort.** S.

**How to test.**
- `test/engine.test.js`: one case for each doctrine with the mod on the enemy side. For `engineFive`, include the rest on even turns in `movesFor`.
- `test/run.test.js`: every master's box has a doctrine line, and floor I's master brings at least as many movers as the party fields.
- Bot: add `cfg.boss` to `playFloorFight` in `tools/playbot/sim.js`, then run 60 fights per master with `--mode fight --node boss`. The target is 85–92% for each.

**Risks.**
- No test covers the enemy side of these mods today.
- The Climber's rule removes the "a 1 kills the 5" answer that the game teaches early, so it must be the first line of its box.

### 2. Masters that wake (M)

**Built** (wake stage of the variety pass, 1 December 2026; HANDOFF.md has the details and the decisions taken). **Since the ordeals pass (2 December 2026, `docs/ORDEALS.md`)** the asleep half is gone: every master brings an ordeal instead, so the box reads its ordeal, its doctrine and one "Wakes ..." line; the wakes below stand as built. The Mourner, Unpicker, Sleeper and Mare got wakes of their own; `Run.hear` is gone with the sounds, so nothing clears a heard sound. **Measured** (bot stage, HANDOFF.md "Variety pass, bot stage"): the wakes fire in about half of master fights but move no master's win rate by more than 7 points against the same seeds asleep.

**What the player sees.** The master's box has two parts:
- **Asleep:** today's twist and doctrine.
- **Awake:** the trigger with a counter ("Wakes when 2 more of its movers fall"), and the new twist.

When it wakes, the fight stops on a banner, something happens at once, and its twist changes for the rest of the fight.

First guesses. The Climber and the Moth-Mother get no wake until the rest are tuned, because they are already the hardest:

| Master | Wakes when | At once | Awake |
|---|---|---|---|
| Tall Curator | the first trap of its wall falls | its hidden pieces swap | they swap every 4th turn |
| Watchman | turn 20 | the lamp goes round | the lamp every 3rd turn |
| Restorer | its Cyclops falls | one fallen horror returns | it mends every 3rd turn |
| Lodger | 4 of its movers have fallen | one fallen horror returns | it shuffles every 4th turn and mends every 6th |
| Vigil | half its Drowned have fallen | two of your pieces are revealed | the hymn every 3rd turn |
| Follower | 4 of its movers have fallen | your last mover is revealed | it follows every 2nd turn |
| Mourner, Unpicker, Sleeper, Mare | set during the pass | | |

**Why it matters.**
- A master stops being one fixed puzzle. The player decides when to set it off: get into position first, or force it early while his army is whole.
- A wake that brings pieces back gives the horrors a comeback in the fights that matter most, which is where lead changes are missing.

**Implementation.**
- `js/content.js`:
  - Add `BOSSES[id].wake = { when, burst, twists, doctrine }`.
    - `when` is one of `{kind:'wallBreached'}`, `{kind:'moversLost', n}`, `{kind:'turn', n}` or `{kind:'fallen', type}`.
    - `burst` is one of `'shuffle' | 'mend' | 'call' | 'call2' | 'lamp'`.
  - `twistRules(boss, twists, maxTurns, awake)` prints an "Asleep:" line and an "Awake (when …):" line from that data.
- `js/run.js` `setupFight`: pass `wake` to `Engine.createGame`. The depth-3 rule (`every - 1`) applies to the woken twists too.
- `js/engine.js`:
  - Add `s.wake` and `s.awake`.
  - Add `checkWake(s, ev)`, called from `checkEnd` after the twist loop, for moves by either side. When it fires it:
    - sets `s.awake = true` and `s.twists = wake.twists`;
    - runs `Object.assign(s.mods.enemy, wake.doctrine)`;
    - runs the burst through `shuffleHidden`, `mendOne`, `callOne` or `lampSweep`;
    - sets `ev.woke` and calls `checkMaskContradictions`.
  - A shuffle burst also sets `ev.shuffled`, so `Run.hear` clears what was heard, as it does now.
  - `wakeCount(s)` returns how many are left to go, for the counter.
- `js/ui.js`: the counter in the master's box, a banner on `ev.woke`, and `TIPS.wake`.

**Effort.** M.

**How to test.**
- `test/engine.test.js`:
  - each trigger fires exactly once, at the right count;
  - a mend never lands in a full zone (`mendOne` returns null);
  - a shuffle burst clears the pencil marks;
  - the asleep and awake lines match the twists that actually run.
- Bot: record `woke` and `turnWoke` in `tools/playbot/sim.js`. In `analyze.js`, print the share of master fights that woke, the win rate after waking, and lead changes in master fights (target 0.8 or more).

**Risks.**
- The box text grows. Keep it to two lines and the counter.
- A master gets a wake or (later) a keeper, never both.

### 3. Nerve: sanity buys a safe attack, and stops refilling (M)

**Built** (nerve stage of the variety pass, 1 December 2026; HANDOFF.md has the details and the decisions taken). Steel is a once-a-fight action and a rule of the registry (`steel` in `js/rules.js`), not a branch in `applyMove`; low sanity is its own rule (`shaken`), not the Leaf's `exposeOne`; the Bull's-eye Lantern's holder is not offered Steel. **Measured** (bot stage): the bot steels in about half its fights and seven Steels in ten save a losing attack; a fallen master now gives back 5 sanity (was 10), which brings Floor IV's start sanity to about two thirds of the limit (few descents reach it at the reduced settings).

**What the player sees.**
- **Steel.** Once a fight, press E (Steel yourself) and pay 3 to 5 sanity, more on deeper floors. If this turn's attack would lose, your piece draws back instead, and both pieces are still revealed.
- **No free refill.** Sanity no longer comes back with each new floor. It comes back at rest sites, at the inn, when a master falls, and from a few relics.
- **Low sanity.** Under a quarter of his maximum, one of his pieces starts every fight exposed. At zero the pencil marks go, as now, and so does Steel.

**Why it matters.**
- Every probe becomes a choice: pay to learn safely now, or keep the sanity for the master.
- Rest sites compete with training.
- The parties' different starting sanity (36 to 48) becomes a real trait.
- The Mourner and the Mare, who learn a piece each time sanity is lost, become masters to plan around.
- Laudanum, Smelling Salts and the Leaf become worth a pick.
- Steel is an attack: it shows nothing the attack would not, and it uses the turn.

**Implementation.**
- `js/run.js`:
  - `afterReward`: remove `sanity(run, 8)` and keep `run.maxSanity += 4`.
  - Add `steelCost(run)`, from `C.SANITY.steel = [3,3,4,4,5,5]`.
  - Add `steel(run)`. It needs `run.sanity > cost`, the player's turn in battle, and no steel yet this fight (`run.fight.steelUsed`). It pays at once and is spent on that turn's move whatever happens; a wasted Steel is the bet. Then it calls `grieve(run, res)`.
  - `setupFight`: `if (run.sanity < run.maxSanity / 4) fx.mods.exposeOne = true`. `startBattle` already handles `exposeOne`.
- `js/engine.js`:
  - Add `steel(s, side)`, which sets `s.steelArmed[side]`.
  - In `applyMove`'s losing branch, after `p.withdraws` and the `anyWithdraw` pool, add `else if (s.steelArmed && s.steelArmed[p.owner]) { result = 'withdrew'; ev.attack.bySteel = true; }`.
  - Clear the flag at the end of that side's move.
- `js/ui.js`:
  - `FIXED_KEYS.steel = 'E'`, removing the dead `gaze` entry.
  - A button in `renderActions`, and `TIPS.steel`.
  - Remove the stale "A lost fight costs 10" sentence from the sanity help.
  - Icon: port Wrenhaven's `item.salts`.
- `js/content.js`: delete `SANITY.loss` and `eliteLoss` once nothing reads them.
- `tools/playbot/players.js`: the smart bot steels an attack whose estimate is under 0.5 when its sanity is above a reserve.

**Effort.** M.

**How to test.**
- `test/engine.test.js`: Steel turns a losing attack into `withdrew`, leaves a winning one alone, is spent either way, and is refused when not armed or not his turn.
- `test/run.test.js`: a new floor no longer restores sanity, and under a quarter one piece starts exposed.
- Bot:
  - start sanity per floor (already in `analyze.js`), with floors IV–VI at 40–70% of max;
  - steels per fight;
  - fights started under a quarter;
  - the Mourner's and the Mare's win rates;
  - the Order's win rate over 14 descents.

**Risks.**
- The bot must use Steel before any number is trusted.
- The Order's raise spends the same sanity, so lower `raiseCost` if the Order falls behind.
- The Bull's-eye Lantern becomes Steel without the price, which is acceptable for a rare relic.

### 4. Dark passages and the watch at the stair (S)

**What the player sees.**
- **Dark passages.** Each floor has one or two, drawn dashed on the map with their price ("−5 sanity"). A passage skips a row, or reaches a room the links do not reach: the trader across the map, or the elite.
- **Keep watch at the stair.** A third card joins Rest and Train at a rest site. He gives up the night's rest and learns which master keeps the next floor.

**Why it matters.**
- Sanity gets a price on the map, set against fights. A short route means coming into fights lower, where sights cost more and zero switches the pencil marks off.
- The watch turns a rest into a planning choice: build the party for the Climber, or for the Moth-Mother.

**Implementation.**
- `js/run.js`:
  - `generateMap`: after linking, add 1–2 `node.dark = [{ to, cost }]` per floor. A passage runs from row 0 to row 2, or sideways to a node in the next row it is not linked to, and never to the master. The cost comes from `C.SANITY.dark = [3,3,5,5,7,7][act-1]`.
  - `availableNodes`: add the dark targets.
  - `enterNode`: charge the cost when the target was reached by a dark link (`linkCost(run, from, to)`). It may take sanity to 0, since the price is printed.
  - Add `campWatch(run)`: `run.known = run.known || {}; run.known[run.act + 1] = run.bosses[run.act + 1]`. It gives no sanity and is not offered on floor VI.
- `js/ui.js`:
  - `renderMap`: dark links as dashed lines with a cost badge. The floor card reads `run.known` to name the next floor's master.
  - `renderCamp`: the third card, numbered like `camp-rest`.
  - `TIPS.dark`.
- Bot (`smartChoices.node`, `camp`): value a passage as the fights it skips minus a sanity curve. Value the watch when the next master is unknown and sanity is above 70%.

**Effort.** S.

**How to test.**
- `test/run.test.js`:
  - dark links never end at the master and never repeat a normal link;
  - each charges its printed cost exactly once;
  - there are at most two per floor;
  - the watch fills `run.known` and gives no sanity.
- Bot: passages taken per descent (target 0.5–1.5), fights per descent, sanity at floor start, descents won.

**Risks.** Skipping fights cuts both risk and reward. Balance this together with item 3, and again when ways down (item 16) arrive.

### 5. Rooms you can read from the map (S)

**What the player sees.**
- Every fight and elite room in the open row carries its room's name.
- A side panel, **The rooms ahead**, lists each open room with its one line ("Something pale beats at the ceiling").
- Once he has learned the sound of a kind the room leans to, the panel adds what can be heard: "a wet drag (Hounds)".

He picks a route by the host it promises.

**Why it matters.**
- A room's lean (`enc.bias`) already shapes its host, but it is dealt only on entry. Shown early, the route depends on the party: avoid the Drying Hides if your plan rests on traps; seek out the moths' room with a Terrier-heavy Kennel.
- The lines reward players who have learned what each one hints at.
- The Asylum's case notes pay off on the map too.
- Nothing is shown about where pieces stand.

**Implementation.**
- `js/run.js`:
  - `newRun`: deal `run.bosses` and `run.sounds` before `generateMap`, so rolls made with the map can read them. This moves the dice; old seeds change.
  - `generateMap`: each fight and elite node gets `node.enc`, an index into the floor's `C.ENCOUNTERS` or `C.ELITES` drawn with `rand(run)`, with no repeats on a floor while the pool allows.
  - `setupFight`: use `node.enc` when it is present.
  - Add `roomTell(run, node)`, returning `{ name, text, heard: [{ kind, sound }] }`. `heard` holds only those of the room's two strongest bias kinds whose sound is already in `run.heard`. It is worked out at render time.
- `js/ui.js` `renderMap`:
  - names on the open row only;
  - the aside built from `Run.availableNodes(run)` through `roomTell`;
  - no new keys.
- `js/content.js`: two more `ENCOUNTERS` and one more `ELITES` per floor, so a descent rarely sees a line twice.
- Bot (`smartChoices.node`): a term for how well the room's bias suits the party.

**Effort.** S.

**How to test.**
- `test/run.test.js`:
  - every fight and elite node has `enc`;
  - the fight carries the node's room name;
  - `roomTell` never names a kind missing from `run.heard`.
- Bot: fight and elite win rates unchanged, and fewer than one repeat of a room per descent on average.

### 6. Room habits: each room sets up its own way (S)

**What the player sees.**
- Each room sets up its horrors in a way of its own, and nothing says so before the fight.
- The end card says in one line how they were set: "Their Volume was in the far corner, with two traps on its open side."
- Over runs he learns that the Locked Case hides its Volume in a corner and that the Card Catalogue builds a false wall.
- Each room has two habits. Which one it leans to is dealt each descent, as sounds are.
- On his own deploy screen, R cycles his setup through the same named habits.

**Why it matters.**
- Today every room sets up by one recipe, so the opening that worked on run 1 still works on run 20.
- Habits reward learning across runs without telling anything during a fight. The pencil marks stay true, and a player who knows the rooms beats the uniform odds.
- The habits are weighted, so a read can still be wrong.

**Implementation.**
- `js/ai.js` `chooseSetup(s, side, rng, opts)`: add `opts.style` beside `opts.wall`. Each style is a small branch that picks the Volume's square and its guard squares; the rest of the function stays as it is.

  | Style | Setup |
  |---|---|
  | `keep` | today's recipe |
  | `corner` | the Volume in a back-row corner, with traps beside it and in front of it |
  | `decoy` | two traps side by side on the back row, away from the Volume, which a 4 or 5 guards |
  | `forward` | the 4s and the 5 in the front row |
  | `flank` | the Volume and every trap in the outer three columns of one side |
  | `open` | no trap beside the Volume; traps on the front-row lane squares (`laneColumns`) |

- `js/content.js`: add `styles: [a, b]` to every `ENCOUNTERS` and `ELITES` entry, and `C.STYLE_TELLS` with one end-card line per style.
- `js/run.js`:
  - At map time, set `run.lean[roomName]` to one of the room's two styles.
  - `setupFight` draws the style: the lean 70% of the time, the other 20%, `keep` 10%. Store it in `run.fight.style` and the end-of-fight summary.
  - Masters keep their own setup.
  - `reshuffle(run, style)` handles the player's R.
- `js/ui.js`:
  - the line on `renderEndcard`;
  - the habit's name beside R on deploy;
  - one line in How to play: "The pencil odds count every arrangement alike. The rooms have habits."

**Effort.** S.

**How to test.**
- Unit test, for every style, all 18 floor layouts and army sizes 8 to 16:
  - `placeArmy` accepts the layout `chooseSetup` gives;
  - the Volume is never in the front row;
  - the style's own claim holds (for `corner`, the Volume stands in column 0 or 7).
- Bot: win rate and median turns per style (group `analyze.js` by `f.style`). No style should fall under 90% for the smart bot or run over 45 median turns.

**Risks.** No style may leave the Volume so bare that a single Lamp-Moth run takes it.

### 7. Awake rooms (S)

**What the player sees.**
- From floor II, one elite room a floor is drawn with a lit lamp: it is awake.
- Its fight carries a gentler form of the twist of the floor's other master, the one this descent does not meet (for example, the Lodger's shuffle every 7th turn).
- The rooms-ahead panel prints the twist exactly.
- It pays a rare-relic pick, and a quirk for the piece that destroyed the most.
- A plain room always stands beside it.

**Why it matters.**
- It is a hard fight the player opts into, with a known rule, and that is where losses should come from.
- Over a few runs he meets both masters' rules on every floor, which pays off on later descents.
- Run 20's awake rooms differ from run 1's because a different master was dealt out.

**Implementation.**
- `js/run.js`:
  - `generateMap` (floor II and below): one elite node gets `node.awake = C.BOSS_POOL[act].find(b => b !== run.bosses[act])`. Every node that links to it also links to a room that is not awake.
  - `setupFight`, when `node.awake` is set:
    - `twists` are the other master's twists without `timer`, each with `every + 2`;
    - `wall` becomes `chooseSetup(..., { wall: true })`, and `grief` becomes `f.grief`;
    - no doctrine and no copied host;
    - the name is "The Lodger's room" (and so on).
  - `rewardOptions(run, 'elite')` gives `relicOffers(run, 3, true)` when `f.awake`.
  - `endFight` gives the top killer a quirk (`giveQuirk`).
- `js/ui.js`:
  - `renderFight` shows the twist box for any fight with `g.twists`, not only `isBoss`.
  - A node class `awake`, with Wrenhaven's `light.lantern` as an overlay.
  - The twist lines in the rooms-ahead panel.

**Effort.** S.

**How to test.**
- `test/run.test.js`:
  - never on floor I;
  - never the only route;
  - its twists are the other master's, each two turns slower, with no timer;
  - its reward offers rare relics first.
- Bot: how often it is taken, its win rate (target 85–90%), and descents won.

## Next

### 8. Word went up the stair (S)

**What the player sees.**
- After a master falls, the two or three random pieces that join him become a choice. Three groups offer to come down, for example: two Terriers and a Chalk Sign; one Cultist who is Steady; a Burglar with Forgery-sense. He takes one.
- On the same screen he can send pieces up the stair for 15 silver each.
- Two relics reward the choice:
  - **The Few:** field 7 movers or fewer and your pieces win ties.
  - **Muster Roll:** +4 silver for each mover fielded beyond 9.

**Why it matters.**
- The horrors scale with the movers he fields (`C.SCALE`, `growArmy`), so "fewer but better" is a real build, and nothing lets him aim for it today.
- It is one party-shaping choice a floor.

**Implementation.**
- `js/run.js`:
  - `afterReward`, master branch: set `run.screen = 'stair'` and `run.pending = { groups: stairGroups(run) }` in place of the `unitOffers` loop.
  - `stairGroups` builds three groups from `unitOffers`; one is always a single piece with an `EARNABLE` quirk or a rank up.
  - `stairPick(run, i)` adds the chosen group.
  - `sendUp(run, uid)` never takes the party below 6 movers, and never sends up the party's last 3.
- `js/content.js`: the two relics (`run: { lean: 7 }` and `run: { wideSilver: 4 }`), read in `setupFight` and `endFight`.
- `js/ui.js`: `renderStair` with groups drawn by `offerCard`, and `stair` added to `NUMBERED`.

**Effort.** S.

**How to test.**
- Unit: a master's fall leads to the stair screen; `sendUp` keeps its floors; units picked carry their quirks.
- Bot: chooses by need (keep a 3, keep a 1, stay near 9 movers). Measure movers per floor and descents won.

### 9. Floor plans (M)

**What the player sees.** From floor II, each floor deals one of six plans, named on the floor card with one line. Floor I is always the Stacks, so the coach teaches on one shape.

| Plan | Shape |
|---|---|
| The Stacks | as today |
| The Long Gallery | 5 rows, narrow, more fights and a second rest |
| The Split Stair | two lanes that never cross: one rich in elites and a trader, the other in rests and events |
| The Crossing | every path runs through one elite or event in the middle |
| The Warren | 4 rows, many cross-links, recruits common |
| The Short Stair | 2 rows, little to take |

**Why it matters.**
- Route planning is the same on every floor today.
- With each fight worth about 4% of a descent, a plan that offers 2 fights or 6 is a real gamble against what can be picked up.
- The Split Stair puts the decision at the top of the floor.

**Implementation.**
- `js/content.js`: `FLOOR_PLANS` (rows with their counts and kind weights, plus `links: 'near' | 'lanes' | 'choke'`) and a `PLAN_POOL` for each floor.
- `js/run.js`:
  - `newRun`: deal `run.plans[act]` beside `run.bosses`.
  - `generateMap`: loop over `plan.rows` instead of `ROW_KINDS`.
  - The guarantees (an elite, an event, a trader, a rest) count per floor, with a rest on every lane.
  - The watch (item 4) also tells the next floor's plan.
- `js/ui.js`: the plan's name and line on the floor card. `renderMap` already scales to the number of rows.

**Effort.** M.

**How to test.**
- Unit, for every plan and seeds 1–50:
  - every node is reachable;
  - every lane has a rest before the master;
  - node ids are unique.
- Bot: fights per floor by plan, and descents won by plan.

### 10. Horror habits, dealt each descent (M)

**What the player sees.**
- Each descent, each kind of horror is dealt one habit from a pool of two or three, and nothing announces it. Examples:
  - Hounds always end a move beside water, shelving or the edge.
  - Listeners never attack a piece that has not moved.
  - Lamp-Moths always fly as far as they can.
  - The Cyclops always attacks a piece it stands beside.
- When he reveals a horror he has watched make three moves, its kind's habit goes into the field notes.
- From then on, the pencil marks strike that kind off any hidden piece that has broken the habit.

**Why it matters.**
- It is the purest "reward watching" mechanic, a second layer of hints beside sounds.
- Habits make decisions too: if Listeners never attack unmoved pieces this descent, an unmoved Veteran is safe from them.
- The Asylum's case notes learn habits as well, which helps the weakest expedition.

**Implementation.**
- `js/content.js`:
  - `HABITS` for each kind.
  - `HABIT_BREAKS[id](move, view, piece)`, using only what the player can see.
  - `dealHabits(rng)`, beside `dealSounds`.
- `js/run.js`:
  - `newRun`: `run.habits` and `run.knownHabits`.
  - `act` records which habits in the whole pool each horror move breaks (`f.broke[pieceId]`) and counts how often each piece was watched (`f.watched`).
  - Add `learnHabits(run)` beside `learnSounds`. It adds facts to `g.facts.player`.
- `js/ai.js` `chooseMove` / `scoreMoves`: drop moves that break the kind's dealt habit. If every move breaks it, allow them all and set `ev.habitBroken`, so that nothing is learned from that move.
- `js/ui.js`: a "What you have watched" block under "What you have heard", and `TIPS.habit`.

**Effort.** M.

**How to test.**
- Unit: over 200 seeded fights, the AI never breaks a dealt habit unless forced, and the facts never rule out a piece's true type.
- Bot: habits learned per descent, and the Asylum's win rate.

### 11. Tempers that turn (M)

**What the player sees.** The fight head says in one word how the horrors mean to fight:
- **Hunting:** they come at you.
- **Warding:** they hold their half until you cross the middle.
- **Lurking:** their unmoved pieces stay unmoved.
- **Feinting:** their weak pieces come on as if strong.

The temper can turn, and the log says so. Take their Cyclops and they fall back to Warding; let them see your Lullaby and they turn Hunting.

**Why it matters.**
- The same armies give different fights.
- A turn of temper is a swing the player caused, and swings are where lead changes come from.
- Feinting works against the movement read, so attacking stays the only proof.

**Implementation.**
- `js/ai.js`: `TEMPERS` scale `AGGRESSION`, `HIDE_COST`, the defence terms and the bonus for attacking unknowns in `scoreMoves`. Warding caps the advance until a player piece crosses the middle, or until turn 30.
- `js/engine.js`: keep `s.temper` and pass it through `viewFor`, so the playbot's rollouts model it with no extra plumbing.
- `js/run.js`:
  - `setupFight` picks a temper from room weights. Masters have fixed tempers: the Curator Warding, the Climber Hunting, the Follower Lurking.
  - `act` checks the triggers and sets `ev.temper`.
- `js/ui.js`: the word with a one-line title, and a log line when it turns.

**Effort.** M; the multipliers alone are S.

**How to test.**
- Engine: each trigger turns the temper once.
- Bot: first-contact turn and fight length per temper (`npm run sim` and descents), and lead changes (0.6 overall).

### 12. Elite signature horrors (M)

**What the player sees.**
- Each elite names one signature horror and its one rule, in the fight box and on the ladder before deployment. For example:
  - the Curator's Desk has its Head Curator, a 4 that wins ties;
  - the Choir Stalls have the Precentor, a Drowned whose fall also takes your pieces beside it;
  - the Locked Case has its Keeper, a Cyclops no 1 can destroy.
- Only attacking tells which piece it is.
- Destroying it adds a fourth relic to the reward and gives a quirk to the piece that did it.

**Why it matters.** Elites become set pieces with a target. Inside the fight there is a choice (hunt it or leave it), and the elites are learned across runs.

**Implementation.**
- `js/content.js`: `ELITES[i].sig = { type, name, quirks, text, sprite }`.
- `js/run.js`:
  - `setupFight`: after the horrors' setup, mark one piece of `sig.type` with `p.sig` and give it the quirks.
  - `endFight` sets `summary.sigSlain`, and `rewardOptions('elite')` then offers 4 relics.
- `js/engine.js`: the `iron` quirk in `outcome` (a 1 attacking it loses), and the `choir` area kill in `applyMove`.
- `viewFor` already strips opponents' quirks; show `sig` only once the piece is revealed.
- Art: port `fig.obadiah`, `fig.reader` and others.
- Signatures change who wins a fight, never how the piece moves, so the pencil marks stay sound.

**Effort.** M; about ten sprites.

**How to test.**
- Engine: each signature rule works on both sides, and `viewFor` never shows `sig` on a hidden piece.
- Bot: elite win rate (about 92%) and the share of signatures slain.

### 13. Callings: promotion choices and retraining (S)

**What the player sees.**
- Where the next rank has two roles, a promotion asks which. A 1 can rise to a runner or a seer.
- At a rest site a piece can retrain sideways for 4 sanity: runner to seer and back, Burglar to Congregant and back.
- Field promotions and refits offer the same choice.

**Why it matters.**
- Today the army's shape is set by the starting list and by luck.
- With choices he shapes it for the master below: more 1s against a host heavy with Cyclopes, more runners against the Moth-Mother.
- It is one more place to spend sanity.

**Implementation.**
- `js/content.js`:
  - `PROMOTE` values become arrays (`assassin: ['runner','seer']`, `martyr: ['runner','seer']`, `runner: ['sapper']`, and so on).
  - Add `RETRAIN`.
  - Animals and machines stay within their own kinds (`STARTS[party].animals`).
- `js/run.js`:
  - `promote(run, uid, to)`.
  - Add `campRetrain(run, uid)`, costing `C.SANITY.retrain`.
  - Field promotions take the first choice and record the other.
- `js/ui.js`: a Retrain card in `renderCamp`; promotion offers show both results with `Content.rulesLine`.
- No new art: every party already has a sprite for every rank.

**Effort.** S.

**How to test.**
- Unit: no animal retrains into a person, and costs are paid once.
- Bot: median fight length, since more runners make fights faster.

### 14. Omens: the sky you set out under (M)

**What the player sees.** After choosing an expedition, two signs are dealt for the night he sets out. He takes one, and it holds for the whole descent with one rules line:

| Omen | Effect |
|---|---|
| Mars | a second elite on every floor, and elites give a quirk |
| Jupiter | traders carry four curios, but fights pay 4 less silver |
| Algol | all six masters are named from the start, but rest sites restore 4 less |
| The Seven Sisters | twice the event rooms, and fewer recruits |
| The Northern Cross | a rest site lets him both rest and train, but he starts with 20 less silver |
| Fog | nothing changes, but he starts with one more common relic |

**Why it matters.**
- A choice at the start tilts the shape of the whole descent. With seven expeditions it gives dozens of different openings.
- Players learn which omen suits which doctrine.
- Omens stay off the fight's own rules.

**Implementation.**
- `js/content.js`: `OMENS`, each with `rows` (map weights) and `run` (effects).
- `js/run.js`:
  - `newRun`: `run.omenOffer`, and screen `omen`; then `chooseOmen`.
  - `relicEffects(ids, partyId, omenId)` takes the omen as one more source.
  - `generateMap` adds the omen's row weights; `openShop`, `restAmount` and `endFight` read its effects.
- `js/ui.js`: `renderOmen` (keys 1 and 2), and the omen's icon in the HUD.
- Art: Wrenhaven's `item.card129` as the frame, and seven small sky icons.

**Effort.** M.

**How to test.**
- Unit: each omen applies its effect and nothing else.
- Bot: descents won per omen. No omen should be picked over 70% of the time when offered.

### 15. Vows: depth as chosen pacts (M)

**What the player sees.**
- After the first win, Depth becomes a list of vows chosen before a descent, each worth 1 to 3 fathoms.
- The starts screen shows the chosen total and the best fathoms won with each expedition.
- The five depth rules become five vows, and new ones join them:
  - **Twin Masters:** each master fight carries the twists of both masters of its floor.
  - **The Tide Comes Early:** the tide turns at turn 25, on floors III to VI.
  - **Counted Faces:** one fewer disguise.
  - **Heavy Ledger:** one more trap in every fight.
  - **Open Eyes:** one more Eye on every board from floor II.

**Why it matters.**
- A fixed ladder is the same five steps in the same order every time; chosen vows let high-depth runs differ.
- Twin Masters alone makes new combined fights, and their box is generated from the twists they run.

**Implementation.**
- `js/content.js`: `VOWS`.
- `js/run.js`:
  - `newRun({ vows })`.
  - Replace each `run.depth >= n` with `has(run, id)`, in `newRun`, `setupFight`, `restAmount` and `applyRevealCosts`.
  - Twin Masters joins the other master's twists, combines `wall` and `grief`, and takes the smaller `maxTurns`.
- `js/engine.js`: one more Eye square per layout, for Open Eyes.
- `js/ui.js`: a vow picker in `renderStarts`, and `meta.best[startId]`.

**Effort.** M.

**How to test.**
- Unit: each vow changes exactly its own rule, and old depth n maps to the first n vows.
- Bot: each floor's Twin Masters pair, 20 fights each. Flag any pair under 60%.

### 16. Ways down (M)

**What the player sees.**
- On about half of floors I to V, one room in the last row is a way down, drawn from Wrenhaven's tiles: the hoist, the grating, a boarded shaft, a hole under the wall.
- One in four stands open. The others say what blocks them ("A winch with its handle gone") and open with the right thing:
  - a Terrier for the hole;
  - a 3 for the shaft's boards;
  - 30 silver for a handle;
  - floor V's tide for the grating.
- Taking one skips the master. First a card states what he gives up: the master's prize, the reinforcements from the stair, and the sanity a master's fall gives.

**Why it matters.**
- It branches the shape of the whole descent.
- Once masters are hard (items 1 and 2), skipping one is a real price set against a real risk.
- Each party weighs it differently: the Order loses a rite, and the Grand Army loses kills toward promotions.

**Implementation.**
- `js/content.js`: `WAYS`, each with `name`, `icon`, `blocked`, `need(run)` and `pay(run)`.
- `js/run.js`:
  - `newRun`: `run.ways[act]` on about half of floors 1–5, never 6.
  - `generateMap` turns one last-row node into kind `way`.
  - `enterNode` opens screen `way`.
  - Move the floor change out of `afterReward` into `descend(run, { byWay: true })`: no reinforcements, no master's rewards.
- `js/ui.js`: `renderWay` (the card listing the losses, keys 1 and X), and `NODE_INFO.way`.
- Art: `way.hoist`, `enc.grate` and the rest.
- The Vault is always faced, and the Machinist's unlock still needs a real win.

**Effort.** M.

**How to test.**
- Unit: a way skips the master, gives no reinforcements, is never on floor VI, and never opens without what it needs.
- Bot: ways taken per descent, floors reached, and descents won.

### 17. A sharper brain for masters (M; only if items 1 and 2 miss their targets)

**What the player sees.** Ordinary fights stay as they are. Elites from floor IV and every master think several moves ahead, so a piece that the lamp or the hymn reveals gets attacked.

**Why it matters.** It makes the masters' reveal twists matter, and it gives each kind of fight a different opponent.

**Implementation.**
- Port `searchMove`, `sampleWorld` and `evaluate` from `tools/playbot/players.js` into `js/ai.js` as `AI.searchMove(view, opts)` for the horror side. It samples only from `Engine.viewFor(g, 'enemy')` and the Deduce odds.
- `js/content.js`: a `BRAIN` table by kind of fight and floor.
- `Run.enemyMove` picks the brain.
- `js/ui.js` runs the search in chunks behind the "the horrors move" animation, with a 300 ms budget and a fall-back to one-ply.

**Effort.** M.

**How to test.**
- Unit: a seeded search is deterministic, and the horror side never reads the true state (a view with types stripped gives the same move).
- Bot: masters by floor, and time per move on a phone.

## Later

Each of these is kept, but it costs more for the variety it adds, or it waits on something above.

- **Four traders (M).**
  - *Sees:* the trader is one of four, each with its own icon on the map:
    - **the Pedlar:** curios only, one of them sold wrapped and unseen;
    - **the Fence:** buys relics back at half price, and hands for hire cost less;
    - **the Binder's stall:** training and quirks;
    - **the Apothecary:** sanity, Laudanum and cleansing.
  - *Why:* silver means something different on each floor.
  - *Build:* `C.TRADERS`; `node.trader` set in `generateMap`, no two alike on a floor; `openShop(run, node)`; `buy(run, 'sell', id)`, never a starting relic; `renderShop` in sections. Art: `enc.pedlar`.
  - *Test:* buying in one shop and selling in another can never make a profit (sell only at the Fence, for half). Bot: silver spent per floor.
- **Contact relics (M).**
  - *Sees:* relics regrouped into three families:
    - **Probe:** pays when your attacks find out what horrors are;
    - **Bluff:** pays when the horrors misread you;
    - **Nerve:** feeds or spends sanity.
  - *Why:* five sources do the same thing today (win ties), and families give a run a direction tied to its party.
  - *Build:* `family` on `RELICS`, retiring about as many relics as are added (20 to about 24). Use the unused hooks `fx.run.ambushSanity` and `fx.run.silverPerDeath`. New mod `runnerWithdraw`; Plumb Line in `applyMove`'s withdraw branch. False Ledger (the horrors' list of your party lies) must be cleared by `checkMaskContradictions` before Deduce meets an impossible count. Art: `item.ledger81`, `item.handglass`, `item.blackdrop`, `item.mouthorgan`.
  - *Test:* no relic attaches information to unmoved pieces only, and Deduce never sees an impossible army.
- **Wagers, with the marked quarry (M).**
  - *Sees:* about half of ordinary and elite fights offer one wager on the deploy screen (K to accept). Examples: "Take their Volume with a 1", "Win by turn 25", "No piece of yours is seen by an Eye".
  - *The quarry:* one of their starting squares is chalked, and the piece that stood there pays a relic if destroyed before he wins.
  - *Stakes:* winning a wager adds a rare pick; failing it costs 6 sanity.
  - *Build:* `C.WAGERS`, each with `when` and `test(g, f)` reading `g.history`; `run.fight.wager`; `acceptWager`. For the quarry, `f.quarry = { id, from }`, drawn from every piece but the Volume, with a ring that follows only what he saw and is cleared by a shuffle; `makeValuer` values its own quarry double.
  - *Test:* each wager is judged rightly from the history. Bot: an acceptance rule; the median fight must stay near 31 turns.
- **Fight conditions (M).**
  - *Sees:* from floor II, some ordinary fights and every elite carry one condition, shown as a chip with one line:

    | Condition | Effect |
    |---|---|
    | Low ceiling | runners go at most 3 squares |
    | The Hush | no sounds |
    | Grave-dirt | nothing is raised or mended |
    | Brittle traps | a trap that destroys an attacker is spent |
    | Lamplit | no disguises |
    | Restless | 1s move two squares |

  - Never more than one, besides a master's twist. A condition that cancels a party's doctrine is never dealt to that party.
  - *Build:* `C.CONDITIONS`; new `MOD_DEFAULTS` keys read in `movesFor`, `outcome`, `canMask`, `raiseOne` and `mendOne`; `Run.hear` returns early under the Hush.
  - *Test:* each condition works on both sides. Bot: win rate per condition.
- **The house hears you (M).**
  - *Sees:* the master's node shows three lamps, and each fight fought on the floor lights one.
    - Quiet (0 or 1 lit): the master's twist begins at turn 10.
    - Loud (3 lit): it begins at once, and the master brings one more horror.
  - *Build:* `run.notice[act]` counted in `endFight`; `t.from` honoured in `checkEnd`'s twist loop; `twistRules` adds "from turn N".
  - *Test:* an engine case for `from`. Bot: master win rate by notice.
  - Wait for floor plans (item 9), since row 0 is all fights today.
- **Threads (M).**
  - *Sees:* some event choices leave a thread that is picked up two floors down. The Binder he was civil to returns as a cheap recruit; the one he refused stands in the next elite.
  - *Build:* `next` on event options; `run.threads`; thread-only `EVENTS` entries that `openEvent` prefers; a knot icon (`item.knot83`).
  - *Test:* a thread scheduled on floor 2 opens on floor 3 or 4, and never on a floor already passed. It needs a lot of content.
- **Ground with a rule (M).**
  - *Sees:* each floor's layouts mark one or two squares of one kind, the same kind on every layout of that floor so that it grows familiar:
    - presses that come down every 5th turn;
    - water that rises at turn 20;
    - a gallery that falls in after a fight beside it;
    - sluice gates that swap;
    - loose boards that sound a heavy or a light tread;
    - a glue pot that stops a piece for a turn.
  - A square never shuts under a piece, and it pulses the turn before it changes.
  - *Build:* `ground` on `Engine.BOARDS`; `tickGround(s, ev)` in `checkEnd`; `featureAt`. Art: `furn.standingpress`, `furn.altar`.
  - *Test:* no square shuts under a piece, and `hasRealMove` survives every change.
- **Reserves and stragglers (M).**
  - *Sees:* "Turn 12: two more come down the stair (Hound, Lamp-Moth or Listener)." The arrivals enter face down on the horrors' back row. From turn 8, once a fight, U calls one of his benched pieces onto his own back row.
  - *Build:* `Engine.enterPiece`, sharing the square-finding of `raiseOne` and `mendOne`. It raises `s.armies[side][type]` at the moment of arrival, so Deduce's counts match.
  - *Test:* the armies always match the pieces, and arrivals count inside `C.SCALE`.
- **Openings: ambushed or unseen (M).**
  - *Sees:*
    - **Ambushed:** his pieces stand where they were dealt, he gets four swaps, and the horrors move first.
    - **Unseen:** hidden horrors sleep until a piece of his comes within 2 squares.
  - *Build:* `cfg.first` in `createGame` and `startBattle`, keeping `turnCount` so that turn 1 is still his first move; `p.asleep` in `movesFor`.
  - *Test:* the tide at turn 35 and every twist's count are unchanged, and a fight never ends "stuck" because every horror sleeps.
- **The master's keeper (S).**
  - *Sees:* for masters without a wake, one of the master's pieces is the master itself: "The Climber is one of its 3s. While it stands, the clock runs." Destroying it stops the twist and adds a rare relic; it does not win the fight.
  - *Build:* `BOSSES[id].keeper`; `p.keeper`, stripped in `viewFor`; twists run only while it lives; `makeValuer` guards it.
  - *Test:* the flag never shows on a hidden piece.
- **Masters that change the fight, a third per floor (L).**
  - *Sees:* six new masters with twists that change material and ground, not knowledge:
    - **Taken:** a piece of his that it destroys rises on its side for the rest of the fight, two at most.
    - **Rising water:** every 6th turn an empty middle square floods, never sealing the board.
    - **Echo:** his own kinds make sounds too, and the horrors learn them.
  - *Build:* `takeOne`; `floodOne`, whose search keeps the two zones joined; a mirrored `learnSounds` writing into `g.facts.enemy`; a `BOSS_POOL` of three per floor. Art: six master sprites.
  - *Test:* the armies match the pieces after a take, and a flood never cuts the zones apart.
- **The house reads your file (M).**
  - *Sees:* the horrors note what they saw of his setups, such as where his Lullaby stood when found and which ranks led his front row. Elites and masters from floor II plan from those notes, and the floor card says what the house has noted.
  - *Build:* record start squares in `placeArmy`; fill `run.file` in `endFight` only from pieces the horrors saw; `scoreMoves(view, { file })` reweights each piece by a small amount.
  - *Test:* the file never records a piece the horrors did not see.
- **Tenets (L; ask the owner first).**
  - *Sees:* after the masters of floors I, III and V, the party picks one of two tenets, each a variant of its existing doctrine or track. For the Grand Army: The Colours (a field promotion every 2nd kill) or The Bugle (Forward! twice a fight).
  - A tenet must never add a third rule to a party, or it breaks "one doctrine, one track".
  - *Build:* `STARTS[id].tenets`; `relicEffects` merges them; `renderTenet`.
  - Wait until the bot uses Forward!, Sleight and Raise.
- **Case files (L).**
  - *Sees:* a bestiary on the title screen that fills across descents with what his own attacks have identified and which masters he has beaten. Milestones add relics that are sidegrades, elite rooms and variant starting kits to the pools.
  - *Build:* `meta.files` and `meta.masters`; `Run.newRun({ unlocks })`, so a seed stays pure. Art: Wrenhaven's `item.codex_*` tiles.
  - *Test:* only identifications made by his own attacks count.
- **Scars (M).**
  - *Sees:* a piece destroyed twice in a descent by the same kind learns Bane of that kind: it wins tied fights against it, and does not count a rank higher. A piece destroyed twice by Counterfeits learns Forgery-sense. At 5 kills a piece picks one of two quirks instead of getting a random one.
  - *Build:* `u.woundsBy`, filled in `endFight` from `summary.wounded`; `bane:<type>` read where `outcome` settles ties; shown in `renderInspect` and on the ladder.
- **Daily and shared seeds (M).**
  - *Sees:* a Night's Descent on the title screen: one seed a day, with a dealt expedition and a dealt pair of omens. Any descent shows a short code that a friend can type on the starts screen to play the same floors.
  - *Build:* a random stream per floor and per node (`rngOf({ rngState: hash(run.seed + '/' + act + '/' + nodeId) })`), so that two players' choices do not part their floors. Daily runs use the base pools. Art: `item.fp129_almanac`.
  - The owner decides whether a daily may deal an expedition the player has not unlocked.

## Order of passes

Each pass fits in one session: build it, run `npm test` and the bot runs below, update `HANDOFF.md` and `README.md`, then push to the branch and to `main`. New run fields are optional and made on first use. Pass 5 raises the save version to 4, because the map changes shape.

```bash
# descents: 30 shows a shift of about 15 points; use 60 for a number to keep
node tools/playbot/batch.js --mode descent --kind smart --runs 30 --seed 1000 --cfg '{"samples":6,"depth":6,"width":8}' --out /tmp/s.json
node tools/playbot/analyze.js s=/tmp/s.json
# one master (pass 1 adds cfg.boss to playFloorFight)
node tools/playbot/batch.js --mode fight --floor 5 --node boss --kind smart --runs 60 --cfg '{"boss":"climber"}' --out /tmp/b.json
```

| Pass | Builds | Measure with the bot after |
|---|---|---|
| 1 | Telemetry first. In `analyze.js`, split lead changes by ordinary fight, elite and master, and per master; add sanity at the end of each floor; add `cfg.boss` to `playFloorFight`. Then item 1, master doctrines. | Each master at 85–92% (60 fights each); descents won; a baseline of lead changes by kind. |
| 2 | Item 2, masters that wake (the six in the table first). | Share of master fights that woke; win rate after waking; lead changes in master fights of 0.8 or more; masters still at 85–92%. If descents fall under 40%, ease `C.SCALE.fight` until ordinary fights are won 97–99%. |
| 3 | Item 3, Nerve; the bot learns Steel. | Start sanity on floors IV–VI at 40–70% of max; steels per fight; the Mourner's and the Mare's win rates; the Order's win rate (14 descents). |
| 4 | Item 4, dark passages and the watch; the bot values both. | Passages taken per descent (0.5–1.5); fights per descent; start sanity per floor; descents won. |
| 5 | Item 5, rooms you can read: rooms dealt with the map, the new room lines, save version 4. | Fight and elite win rates unchanged; fewer than one repeat of a room per descent. |
| 6 | Item 6, room habits. | Win rate and median turns per style; the naive bot still at 5% or less. |
| 7 | Item 7, awake rooms. | How often they are taken; their win rate at 85–90%; descents won at 40–55%. |
| 8 | Checkpoint: all seven expeditions, 14 descents each, at depth 0 and depth 2. Record the numbers in `HANDOFF.md`, and decide on item 17. | Each expedition's win rate; the targets table at the top. |
| 9 | Item 8, the stair. | Movers per floor; descents won. |
| 10 | Item 9, floor plans. | Fights per floor by plan; descents won by plan. |
| 11 | Item 13, callings. | Median fight length. |
| 12 | Item 10, horror habits. | Habits learned per descent; the Asylum's win rate. |
| 13 | Item 11, tempers. | Contact turn and fight length per temper; lead changes at 0.6 overall. |
| 14 | Item 12, elite signatures (the art in a session of its own if needed). | Elite win rate about 92%. |
| 15 | Item 14, omens. | Descents won per omen; how often each is picked. |
| 16 | Item 16, ways down. | Ways taken; floors reached; descents won. |
| 17 | Item 15, vows. | Each floor's Twin Masters pair. |
| 18 | Item 17, only if masters are still over 92% at the checkpoint. | Masters by floor; time per move on a phone. |

After pass 18, pick from Later by whatever the bot and the owner's own play show is still flat.
