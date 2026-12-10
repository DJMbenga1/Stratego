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
seeds as the others.

## Before (main after phase 6c)

18 whole descents (two for each expedition): **4 won (22%)**, 7.4 fights a descent.

| Floor | Ordinary | Elite | Master | Median turns of a won fight |
| --- | --- | --- | --- | --- |
| I | 20/20 | **2/8** | **9/12** | 10 |
| II | 18/20 | 4/5 | 6/6 | 7 |
| III | 6/6 | 1/1 | 6/6 | 7 |
| IV | 11/11 | 4/5 | 4/5 | 3 |
| V | 7/7 | 4/4 | 4/4 | 2 |
| VI | 8/8 | 2/2 | 4/4 | 2 |

Where the 14 lost descents ended: Floor I's elite 6, Floor I's master 3, Floor II 3 (two ordinary fights, an elite),
Floor IV 2. Every lost fight ended with the bot's book taken, most often by a horror's 2 (a runner) or 3 (a sapper).

What it says:

- **The curve is upside down.** Floor I ended half the descents and Floor VI none: the owner asked for the reverse.
  A descent that cleared Floor I won three times in four.
- **The wall is older than the rework.** On the same seeds the Watchman beat the Grand Army's starting army 23 times in
  24 before phase 1 (commit `0c921e6`) and 19 times in 24 after phase 6. The phase-1 baseline (`docs/ENGINE_REWORK.md`
  section 6.2) already noted that the bot rarely left Floor I.
- **The late floors are the payoff.** From Floor IV a won fight takes a median of two or three turns: the kit has grown
  into an engine, as the owner wants late in a descent. Floors I and II take seven to ten, so tactics do not come too
  strong too soon (`docs/ENGINE_REWORK.md` section 16, one-turn fights).
- **The horrors' grants are not the cause.** The Floor I elites without them (`--flags -horrorGrants`) played exactly
  as with them (12 of 24 single fights).
- **A shield in the bot's own setup did not help.** Guarding the bot's book with the horrors' setup rule
  (`volumeShield`) won 7 of 24 fights with the Watchman against 10 of 24 without, and was dropped.

## Floor I, one lever at a time

36 Floor I descents for each variant (four for each expedition, seeds 301 to 304). "Cleared" is the share that beat
the floor's master.

| Variant | Cleared | Ordinary | Elites | Masters |
| --- | --- | --- | --- | --- |
| Main after phase 6c | 14/36 | 36/37 | 12/24 | 14/23 |
| Lighter elite hosts, the Watchman one 2 fewer | 14/36 | 36/37 | 13/24 | 14/24 |
| … and Floor I's elites play at its fights' skill, its master one step above | 24/36 | 40/41 | **24/24** | 24/35 |
| The step down, the old elite hosts, both masters without their 4 | 22/36 | 35/36 | 15/24 | **22/26** |
| **The change (below)** | **27/36** | 40/41 | 24/24 | 27/35 |

- **The horrors' skill is the lever.** At skill 1 (Watchful) the horrors guard their book, hunt yours and search
  ahead when your pieces near their book; a Floor I elite played there was won half the time whatever its host. One
  step down, its host decides.
- **Hosts matter once the skill is right.** At the gentler skill the lighter elite hosts were won 24 times in 24, the
  old ones 15 in 24; masters without their 4 were won 22 times in 26.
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

27 of 36 Floor I descents cleared (75%, from 39%): ordinary fights 40 of 41, elites 24 of 24 (the Locked Case 16, the
Curator's Desk 8), masters 27 of 35 (the Watchman 13 of 17, the Tall Curator 14 of 18). Floor I now ends about a
quarter of descents: no longer the wall, though still above section 11's 12–20% and the owner's first guess of 5–8%.

- **Masters** sit at 77–85% over the last two variants (49 of 61), at the foot of their band. They are the floor's gate.
- **Elites** are above their band (85–93%). An elite is a room the player chooses, and on Floor I it now pays: a
  descent that takes one comes out with a kit. If Floor I plays too easy, the old elite hosts come back first.
- **The Works** cleared Floor I in 3 of 12 seeds (eight more seeds, 401 to 408, beside the four above), the Burglars in
  6 of 12, the median expedition three in four. Its 6 and 7 move every other turn and it starts with no trap, so its
  book falls to a horror's 2. A Live Boiler (its trap) at the start cleared 4 of the same 12 and lost more first
  fights; it was not kept.

The full suite passed with the change (two tests that named Floor I's elites at skill 1 now read Floor II's fights,
which play there).

## What is left

- **Whole descents with the change** (next): the curve on Floors II to VI. Before it, Floor VI ended no descent and
  its fights were won in two turns; the owner's calibration makes Floor VI the wall (30–40% of descents end there).
- **The Works' opening**: more seeds, then a change of its own if it stays under 0.4 times the median expedition.
- **The Battle Laboratory** (`tools/playbot/lab.js`): every build within reach of the others.
- **The Terrors' ladder** (`docs/TERRORS.md` section 15) has not been measured since the rework.
