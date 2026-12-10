# Balance after the engine rework (phase 7)

Measured on 10 Dec 2026 with the playbot, after phases 1 to 6 of `docs/ENGINE_REWORK.md` (tactics, the new rewards, the
relic audit, Drill and the occult audit). The targets are the owner's calibration (`docs/TERRORS.md` section 14, item
1): at Terror 0 about 30–40% of descents won, Floors I to V hard but fair, Floor VI the wall; and the bands of
`docs/TERRORS.md` section 11 for each kind of fight on each floor (Floor I: ordinary fights 95% or more, elites 85–93%,
masters 80–90%; the floor ending 12–20% of descents, the owner's first guess 5–8%). Small samples: read the
direction, not the size.

## How it was measured

```bash
# whole descents: two smart descents for each expedition, matched seeds (Terror 0, every accession open, as the bots play)
node tools/playbot/batch.js --mode descent --kind smart --runs 2 --threads 2 --seed 101 --cfg '{"start":"grandarmy"}' --out grandarmy.json
# Floor I alone: four descents for each expedition that stop when Floor I is left (cfg.lastFloor, new in tools/playbot/sim.js)
node tools/playbot/batch.js --mode descent --kind smart --runs 4 --threads 2 --seed 301 --cfg '{"start":"grandarmy","lastFloor":1}' --out grandarmy.json
# single fights with an expedition's starting army
node tools/playbot/batch.js --mode fight --kind smart --node boss --floor 1 --runs 24 --threads 4 --seed 201 --cfg '{"start":"grandarmy","boss":"watchman"}' --out watch1.json
```

A Floor I descent takes about three minutes; a whole one about twenty. Every variant below was played on the same
seeds as the others. The bot's `library` start is the Grand Army under another name (`Run.newRun`), so it is left out
of every count: eight expeditions.

## Before (main after phase 6c)

16 whole descents (two for each expedition, seeds 101 and 102): **4 won (25%)**, 7.9 fights a descent.

| Floor | Reached | Ended there | Ordinary | Elite | Master | Median turns of a won fight | Median longest turn (actions) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| I | 16 | **8** | 18/18 | **2/7** | **8/11** | 10 | 3 |
| II | 8 | 2 | 16/17 | 4/5 | 6/6 | 7 | 4 |
| III | 6 | 0 | 6/6 | 1/1 | 6/6 | 7 | 9 |
| IV | 6 | 2 | 11/11 | 4/5 | 4/5 | 3 | 30 |
| V | 4 | 0 | 7/7 | 4/4 | 4/4 | 2 | 33 |
| VI | 4 | 0 | 8/8 | 2/2 | 4/4 | 2 | 29 |

Where the 12 lost descents ended: Floor I's elite 5, Floor I's master 3, Floor II 2 (an ordinary fight, an elite),
Floor IV 2 (an elite, a master). Every lost fight ended with the bot's book taken, most often by a horror's 2 (a
runner) or 3 (a sapper).

What it says:

- **The curve is upside down.** Floor I ended half the descents and Floor VI none: the owner asked for the reverse.
  Half of the descents that cleared Floor I went on to win.
- **The wall is older than the rework.** On the same seeds the Watchman beat the Grand Army's starting army 23 times in
  24 before phase 1 (commit `0c921e6`) and 19 times in 24 after phase 6. The phase-1 baseline (`docs/ENGINE_REWORK.md`
  section 6.2) already noted that the bot rarely left Floor I.
- **The late floors are the payoff.** From Floor IV a won fight takes a median of two or three turns and the bot's
  longest turn holds about thirty actions (six before tactics, `docs/combat-results/CHAINS.md`): the kit has grown into
  an engine, as the owner wants late in a descent. Floors I and II take seven to ten turns, so tactics do not come too
  strong too soon (`docs/ENGINE_REWORK.md` section 16, one-turn fights).
- **The horrors' grants are not the cause.** The Floor I elites without them (`--flags -horrorGrants`) played exactly
  as with them (12 of 24 single fights).
- **A shield in the bot's own setup did not help.** Guarding the bot's book with the horrors' setup rule
  (`volumeShield`) won 7 of 24 fights with the Watchman against 10 of 24 without, and was dropped.

## Floor I, one lever at a time

32 Floor I descents for each variant (four for each expedition, seeds 301 to 304). "Cleared" is the share that beat
the floor's master.

| Variant | Cleared | Ordinary | Elites | Masters |
| --- | --- | --- | --- | --- |
| Main after phase 6c | 12/32 | 32/33 | 10/21 | 12/20 |
| Lighter elite hosts, the Watchman one 2 fewer | 13/32 | 32/33 | 12/21 | 13/22 |
| … and Floor I's elites play at its fights' skill, its master one step above | 21/32 | 35/36 | **21/21** | 21/31 |
| The step down, the old elite hosts, both masters without their 4 | 20/32 | 31/32 | 14/21 | **20/24** |
| **The change (below)** | **24/32** | 35/36 | 21/21 | 24/31 |

- **The horrors' skill is the lever.** At skill 1 (Watchful) the horrors guard their book, hunt yours and search
  ahead when your pieces near their book; a Floor I elite played there was won half the time whatever its host. One
  step down, its host decides.
- **Hosts matter once the skill is right.** At the gentler skill the lighter elite hosts were won 21 times in 21, the
  old ones 14 in 21; masters without their 4 were won 20 times in 24.
- The Works cleared Floor I in none of its four seeds in the first three variants: its field of ten and seven pieces
  at the start make it the hardest opening.

## The change

| What | Before | After |
| --- | --- | --- |
| Floor I's horrors (`C.aiSkillOf`, `AI_KIND_FIRST`) | fights skill 0, elites 1, master 2 | fights 0, elites 0, master 1 (Floors II to VI unchanged) |
| The Curator's Desk (Floor I elite) | 6, 5, 3, 2, 1 | 5, 4, 3, 2, 1 |
| The Locked Case (Floor I elite) | 7, 4, 3, 2, a trap | 7, 3, 2, two traps |
| Floor I elite detachments (one drawn) | 3 and trap; 2, 3 and trap; 2, 3 and two traps | trap; 3 and trap; 2 and trap |
| The Tall Curator (Floor I master) | 6, 4, 3, 2, 1, two traps | 6, 3, 2, 1, two traps |
| The Watchman (Floor I master) | 7, 4, 3, two runners, a seer, 1, a trap | 7, 3, a runner, a seer, 1, a trap |

The floor card's line says it (`C.aiFloorSay`): on Floor I, "Elites play the same, the master a step sharper."

## After, Floor I

24 of 32 Floor I descents cleared (75%, from 38%): ordinary fights 35 of 36, elites 21 of 21 (the Locked Case 14, the
Curator's Desk 7), masters 24 of 31 (the Watchman 12 of 15, the Tall Curator 12 of 16). Floor I now ends about a
quarter of these descents: no longer the wall, though above section 11's 12–20% and the owner's first guess of 5–8%.

- **Masters** sit at 77–83% over the last two variants (44 of 55), at the foot of their band. They are the floor's gate.
- **Elites** are above their band (85–93%). An elite is a room the player chooses, and on Floor I it now pays: a
  descent that takes one comes out with a kit. If Floor I plays too easy, the old elite hosts come back first.
- **The Works** cleared Floor I in 3 of 12 seeds (eight more seeds, 401 to 408, beside the four above), the Burglars in
  6 of 12, the median expedition three in four. Its 6 and 7 move every other turn and it starts with no trap, so its
  book falls to a horror's 2. A Live Boiler (its trap) alone at the start cleared 4 of the same 12; a 4 and a trap
  together were kept (The Works' opening, below).

The full suite passed with the change (two tests that named Floor I's elites at skill 1 now read Floor II's fights,
which play there).

## After, whole descents

The same 16 descents with the change: **9 won (56%)**, 13.1 fights a descent.

| Floor | Reached | Ended there | Ordinary | Elite | Master | Median turns of a won fight | Median longest turn (actions) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| I | 16 | 2 | 21/21 | 7/7 | 14/16 | 11 | 3 |
| II | 14 | **4** | 21/23 | 4/6 | 10/10 | 9 | 5 |
| III | 10 | 1 | 13/14 | 2/2 | 9/9 | 3 | 22 |
| IV | 9 | 0 | 25/25 | 2/2 | 9/9 | 2 | 31 |
| V | 9 | 0 | 19/20 | 4/4 | 9/9 | 2 | 32 |
| VI | 9 | 0 | 19/19 | 4/4 | 9/9 | 2 | 33 |

By expedition: the Dig, the Burglars and the Kennel won both; the Grand Army, the Order and the Asylum one; the Watch
and the Works none (the Works lost both at Floor I's master). One lost fight on Floor V, a patrol, did not end its
descent.

- **Floor I is no longer the wall.** It ended two descents in sixteen (13%, in section 11's band), both the Works'.
- **Floor II is now where descents end** (4 of the 14 that reached it, 29%; its band is 15–24%). The step from skill 0
  to skill 1 is the one that matters (the Floor I variants above), and it now falls between Floors I and II.
- **From Floor III the descent is decided.** Floors IV to VI ended none of the nine descents that reached them (two of
  six before, both on Floor IV); their fights are won in two turns, with turns of about thirty actions. The owner's
  calibration wants Floor VI to end 30–40% of descents; today it ends none.
- **Descents won** rose from 25% to 56%: above the owner's 30–40%, at the top of `docs/VARIETY.md`'s 40–55%.

## The Battle Laboratory

`node tools/playbot/lab.js --seeds 8 --floor 3 --kind naive` (single Floor III fights by the simple bot, each build's
cards from the start, matched seeds; `docs/combat-results/LAB.md` holds the older run). Won with the base rules:

| Builds | Won |
| --- | --- |
| sacrifice (the Order) | 8/8 |
| swarm, comboMarch (the Kennel) | 6/8 each |
| actionEngine, elite (the Grand Army) | 5/8 each |
| champion (the Grand Army), mobileTraps (the Watch), hybrid (the Dig) | 4/8 each |
| combos, formations, newAbilities (the Grand Army) | 3/8 each |
| recon (the Asylum), trapRefits (the Watch) | 2/8 each |
| mutations, mutationForms, conversions (the Grand Army), assassination (the Burglars) | 1/8 each |
| economic, steamWorks (the Works) | **0/8 each** |

The builds that chain (comboMarch, combos) win in seven or eight turns against 11 to 32 for the rest, their turns
holding 14 to 27 actions. The Works' builds won none.

## The Works' opening (10 Dec 2026)

The Works cleared Floor I in 3 of 12 seeds in the Floor I runs and lost both its whole descents there; its lab builds
won none. Its 6 and 7 move every other turn and it started with five pieces and no trap, so its book fell to a horror's
2. Floor I alone, sixteen matched seeds (301 to 316), the smart bot, one variant of its starting army each
(`--cfg '{"start":"works","lastFloor":1,"units":[...]}'`, `cfg.units` new in `tools/playbot/sim.js`):

| Start | Cleared | Ordinary | Elites | Masters |
| --- | --- | --- | --- | --- |
| As it was: 7, 6, 3, 2, 1 | 4/16 | 14/19 | 3/3 | 4/11 |
| and a 2 that draws back (a seer) | 4/16 | 9/17 | 2/3 | 4/7 |
| and a trap | 6/16 | 14/17 | 3/4 | 6/12 |
| and a 5 | 7/16 | 13/18 | 3/4 | 7/10 |
| and a 4 | 7/16 | 14/17 | 3/4 | 7/12 |
| **and a 4 and a trap** | **10/16** | 16/18 | 5/5 | 10/14 |

A 4 (the Riveter) and a trap (a Live Boiler) joined the Works' start: seven pieces, as the Dig's, in a field of ten. It
is the heaviest start, as `docs/EXPEDITIONS.md` meant it to be, and its engines still rest every other turn. The
Foundry, its variant, keeps its own five.

## The late floors: the owner's choice (10 Dec 2026)

Two of the owner's wishes met here: late fights as the payoff of a built engine (`docs/ENGINE_REWORK.md` section 16),
and Floor VI as the wall (`docs/TERRORS.md` section 14). Claude offered four ways to give Floor VI its teeth back (its
masters playing your tactics, the horrors' turn growing by floor, the late hosts growing with your kit) or to leave it.
The owner: "no they should stay as they are, we shouldn't punish players for building a good build."

So Floors IV to VI stay the payoff and the Floor VI masters stay as they are. No rule reads the size of your kit to
answer it. The difficulty of a descent lives on Floors I to III, where the engine is being built, and in the Terrors;
`docs/TERRORS.md` section 14's Floor VI wall is retired.

## The Terrors after the rework (10 Dec 2026)

Two measurements. Floor I alone, 32 descents for each set of rules on seeds 301 to 304 (four for each expedition,
`--cfg '{"start":...,"lastFloor":1,"terrorSet":[n]}'` for one Terror alone, `"terror":5` for all five): the Tithe
(Terror 2) first acts at a stair and the Vault (Terror 5) on Floor VI, so Floor I plays the Press (1), They Remember
(3) and the Unquiet Host (4).

| Rules on Floor I | Cleared | Ordinary | Elites | Masters |
| --- | --- | --- | --- | --- |
| Terror 0 | 27/32 (84%) | 36/36 | 22/22 | 27/32 |
| the Press alone | 22/32 (69%) | 30/34 | 16/18 | 22/26 |
| They Remember alone | 20/32 (63%) | 33/34 | 18/21 | 20/28 |
| the Unquiet Host alone | 19/32 (59%) | 29/33 | 17/19 | 19/26 |
| Terror 5 (all five) | 21/32 (66%) | 31/34 | 19/20 | 21/28 |

And 16 whole descents at Terror 5 on the seeds of the whole descents above (101 and 102): **3 won (19%)**, against 9 at
Terror 0 (taken before the Works' new start, which lost both there).

| Floor | Reached | Ended there | Ordinary | Elite | Master | Median turns of a won fight | Median longest turn (actions) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| I | 16 | **9** | 17/19 | 5/7 | 7/12 | 11 | 3 |
| II | 7 | 3 | 9/12 | 2/2 | 4/4 | 11 | 4 |
| III | 4 | 0 | 5/5 | 4/4 | 4/4 | 4 | 26 |
| IV | 4 | 0 | 10/10 | 1/1 | 4/4 | 2 | 29 |
| V | 4 | 0 | 8/8 | 3/3 | 4/4 | 2 | 41 |
| VI | 4 | 1 | 9/9 | 1/1 | 6/7 | 2 | 23 |

The Burglars, the Kennel and the Order won one each. The Vault's second master (the Mare) ended the Asylum's fourth.

- **The Terrors bite where the engine is built.** At Terror 5 Floor I ends about four descents in ten (20 of the 48
  above), against about one in seven at Terror 0 (7 of 48), and Floor II three of the seven that reached it. Three of
  the four that reached Floor III won. This is where the owner put a descent's difficulty (The late floors, above).
- **Each Floor I Terror alone costs Floor I 15 to 25 points**, about as much as the three together: with 32 descents
  a set, a difference under about 20 points is noise. The single steps of the ladder (`docs/TERRORS.md` section 11:
  each cuts descents won by 10–35%) are not measured whole; from 56% at Terror 0 to 19% at Terror 5 is about a fifth
  less won at each of five steps.
- **Terror 5 wins about one descent in five**, above the owner's first guess of 5–10% (`docs/TERRORS.md` section 14),
  in a sample of sixteen. Nothing was changed: a Terror 5 descent that comes through Floor II has built its engine.
  If Terror 5's Floor I plays too sharp for the owner, the first lever is the Press in an ordinary fight (the
  strongest horror's Relentless), which every descent meets first.

## Tactics that rarely fire (10 Dec 2026)

`docs/ENGINE_REWORK.md` section 16 measures a tactic's reach by how often it fires: "one that rarely fires is too
narrow". Read from the bot's fight records above (`fired` and `held` in `tools/playbot/sim.js`; the whole descents at
Terror 0 and 5 and the Floor I runs, 736 fights): of the fights in which the player held a tactic, the share in which
it gave an action at least once.

| Fired in | Tactics |
| --- | --- |
| nine fights in ten or more | Relay, Fall In, Skirmish Line, Close Order (the Grand Army's), Run Them Down (the Kennel's), Reveille, Into the Gallery (the Dig's), Follow Through, Chain of Command, The People's Army, Breakthrough |
| one in three to nine in ten | Dominoes, The Common Man, Cadence, Cut and Run, Cross-Reference, Orderlies (the Asylum's), Follow Me In, Slip Away (the Burglars'), Rampage, Avenge, Giant-Killer |
| one in ten to one in three | Hem In, Press the Attack, Clockwork, Ripple in the Flesh, Second Blade, Rally to the Colours, The Tide Returns (the Order's), Rearguard, **Sound the Alarm (the Watch's), 10%** |
| under one in ten | Take Up the Sword 9%, Through the Breach 6%, Stand Fast 6%, **Open the Throttle (the Works'), 5%**, Riposte 4%, Shoulder to Shoulder 3%, Second Muster 3% |
| never | Chalk Mark (168 fights), **Two at a Stroke (62)**, Perfect Specimen (31), Travelling Snare (31), Unbroken Line (15), Last Order (7) |

Most of the narrow ones wait on something a player brings about and the bot does not: a horror baited into your
champion (Stand Fast, Riposte), a reserve called up (Second Muster), four mutations on one piece (Perfect Specimen),
Steel used (Unbroken Line), two 4s side by side (Shoulder to Shoulder). They stay, and so does the Travelling Snare (a
trap that holds, about one Watch fight in five). Four were narrower than their place asks, and were widened:

- **Open the Throttle**, the Works' starting tactic: an engine at full steam had to win an attack (one fight in
  twenty). Now **any engine of yours that destroys a horror by attacking goes again**, still once a fight. The Works
  was the expedition that won least.
- **Sound the Alarm**, the Watch's starting tactic: a trap of yours had to destroy a horror, which the horrors seldom
  allow (they cleared one of your traps in 17 fights of 736). Now **a trap of yours revealed** in the battle sounds it,
  each trap once a fight: an attack on it, your own Draw the Wire or vault, a horror's Probe. The Watch's doctrine
  still pays for a trap's kill (a kept attack, three a fight), so the two no longer ask for the same thing.
- **Chalk Mark** (common, the fortress's): a horror had to clear a trap of yours (never, in 168 fights). Now **any
  horror's attack on a trap of yours**, cleared or held, marks the square it attacked from; the first piece of yours
  to enter it gets a tactical action, as before.
- **Two at a Stroke** (rare, the assassin's): two horrors had to fall to one move or action (never, in 62 fights). Now
  **each horror after the first to fall on your turn** gives another piece a tactical action: the reaper of a long
  turn, a copy one action each.

With the Works' new start (before Open the Throttle was widened) its two Battle Laboratory builds won 3 of 8 each
(`--only economic,steamWorks`), from none.

Measured after the change, Floor I alone, 16 seeds (301 to 316): Sound the Alarm fired in every Watch fight (from one
in ten), Open the Throttle in 7 of 37 Works fights (from 2). The Works cleared Floor I in **6 of 16 with the widened
Throttle and 10 of 16 with the old one**, on the same seeds. The bot's play moves with any rule its search reads (the
first fight of seed 301 already differs, though the Throttle never fired in it), and with sixteen seeds the gap is
about one and a half standard errors. A go again is optional (End turn gives it up), so it can only help a player who
weighs it; the widened rule stays, and the owner is asked in the Relic Lab.

## What is left

- **Floor II's elites** (4 of 6) and fights (21 of 23) sit under their bands, in a small sample.
- **The Terrors' single steps** (Terrors 1 to 4 as whole descents) are not measured; Terror 5 and Floor I by Terror are
  (above).
