# None of Us May Wake

*Long, long, the water at the stair, / And short the step we take, / And fall, and fall, and fall asleep, / That none of us may wake.* (the Congregation's hymn)

A tactics roguelike set under Wrenhaven, inspired by Stratego. It is 1892, and under the town library the house goes down six floors to where the Sleeper lies. You lead a party down the old service stair to read this year's Lullaby at the tide. Every horror starts face down: you learn what each one is by deduction, by study, or by attacking it, while bluffing about your own pieces.

The setting, the floors and the horrors are those of [Wrenhaven](https://github.com/DJMbenga1/Wrenhaven), the author's other game, and so is the horror, boss and floor art (ported from Wrenhaven's 32×32 "Plate" tileset). The original pitch and market check are in [`docs/DESIGN.md`](docs/DESIGN.md).

## Play

Open `index.html` in a browser. There's no build step and no dependencies. Fonts load from Google Fonts and fall back to system fonts offline. A descent saves in the browser, so you can close the tab and resume later.

```sh
npm test         # rules, deduction, AI, floors, twists and full-run tests (Node 18+)
npm run sim      # AI vs AI single fights: win rates, endings, length
npm run runsim   # whole descents played by the AI with sensible choices
npm run build    # bundle into one file: dist/none-of-us-may-wake.html
node tools/port-wrenhaven.js ../wrenhaven   # re-port the art from a Wrenhaven checkout
node tools/playbot/batch.js --mode descent --kind smart --runs 40 --out smart.json   # playtest bot (see tools/playbot)
node tools/playbot/analyze.js smart=smart.json                                      # summarise its runs
```

## The descent

Six floors, each harder and stranger than the last, each with its own board and its own horrors, and each kept by one of two masters, dealt when the descent sets out.

| Floor | Board | What's different | One master | Or the other |
| --- | --- | --- | --- | --- |
| I The Marrow Collection | 6×6, shelving | Curators and Lamp-Moths among the stacks | **The Tall Curator** walls its Volume in with Counterfeits | **The Watchman**: every fifth turn its lamp goes round and sees what of yours stands in it |
| II The Bindery | 6×6, presses | Hounds of the Angles at the hides | **The Restorer** rebinds one fallen horror every fifth turn and sets it back face down | **The Lodger** walls in its Volume and moves its things about every fifth turn |
| III The Drowned Chapel | 7×7, seawater | The Drowned; an Eye in the Wall at the font | **The Vigil** calls its singers: every fourth turn one of your hidden pieces is found out | **The Follower**: every third turn the horrors learn which of your pieces moved last |
| IV The Salt Catacombs | 7×7, narrow galleries | Listeners; two Eyes watch the narrow ways | **The Mourner** feels grief: every time you lose sanity she learns one of your pieces | **The Unpicker**: every fifth turn one of yours comes undone and one of its fallen is stitched up |
| V The Tide Engine | 8×8, iron; the tide turns at turn 25 | Cyclopes; seeing most horrors now costs sanity | **The Climber** is going up: take its Volume within 35 turns or lose | **The Moth-Mother**: every stare or Lantern you use finds out one of your pieces |
| VI The Sleeper's Vault | 8×8, flesh; the tide turns at turn 25 | Three Eyes in the walls | **The Sleeper** dreams your party back at you, plus two; the dream shifts every third turn and dreams one of your pieces true every fourth | **The Mare** dreams your party plus one, feels every loss of sanity, and shifts every fourth turn |

On the two deepest floors **the tide turns** at the 25th turn of an ordinary or elite fight: both books are found out, yours and theirs, so the long fights there end on the board. The masters keep their own time.

**Depth.** Come back up from the Vault and a deeper descent opens, with one more rule against you each time, five in all: more horrors in every fight, poorer rest, faster masters, less sanity and costlier defeats, and at the last every fallen piece lost for good.

Each floor is three rows of rooms (fights, elite fights, the trader, rest sites, recruits and events) above its master; every floor has at least one elite fight, one event, one trader and one rest site. Going down a floor raises your sanity limit, restores some sanity, and brings more townsfolk down the stair after you. The horrors keep pace: the bigger your party, the more of them come to each fight, and more so the deeper you go.

**Sanity** is the descent's life bar, and something to spend. Seeing horrors costs it, more the deeper you go (on the first floors only the Tall Curator; by the Tide Engine nearly everything). So do the Eye in the Wall and lost fights. You can also spend it on purpose: any piece can **stare** at a hidden horror beside it, once a turn and without using the turn, for 3 to 5 sanity; and the Bull's-eye Lantern costs 4 to 6 to unshutter. At zero your notes stop making sense, and losing a fight at zero ends the descent. Losing to a floor's master costs sanity and sends you back one step to try again.

**Sounds.** Every kind of horror moves with a sound of its own: a wet drag, a dry scratching, or nothing at all. Which kind makes which is dealt fresh each descent. Once you have seen a horror you heard move, you know its kind's sound for the rest of the descent, and the pencil marks rule out every kind whose sound you know to be different.

**The Eye in the Wall.** From the third floor down, eyes are set in some of the walls. A piece of yours standing beside one is seen for what it is, and the seeing costs a point of sanity. The Hand Mirror shuts them.

## The two sides

| Rank | Your party (Wrenhaven's callings) | The horrors (Wrenhaven's) | Rule |
| --- | --- | --- | --- |
| 5 | Veteran | Cyclops | Beats everything, but dies to the enemy's rank 1 if it strikes first |
| 4 | Cultist | Tall Curator | |
| 3 | Antiquarian | Hound of the Angles | The Antiquarian knows a forgery and survives the Counterfeit; the Hound goes round your Chalk Signs by the corners |
| 2 | Terrier | Lamp-Moth | Moves any distance in a line and can attack at the end |
| 2 | Medium | Listener | Once per fight, studies (or listens at) an adjacent hidden piece to learn what it is, without using the turn |
| 1 | Burglar | Whisperer | The Burglar puts out the Cyclops's eye; the Whisperer talks your Veteran into agreeing |
| 1 | Congregant | Drowned | Takes its killer down with it |
| – | Chalk Sign | Counterfeit | Never moves; destroys or holds whatever touches it, with the exceptions above |
| – | the Lullaby | the Volume | Never moves; lose it and you lose the fight |

Pieces killed by the Cyclops, a Curator, a Whisperer, a Counterfeit or the Drowned are lost for good; the rest are only wounded and recover.

## Systems

- **Deduction.** Each hidden horror shows pencil-mark letters for what it could still be: O Cyclops, C Curator, H Hound, M Lamp-Moth, L Listener, W Whisperer, D Drowned, X Counterfeit, V Volume. They come only from public facts: the army list, movement, flights, reveals and your quirks. The solver is exact and also gives odds. When a bluff makes the evidence contradictory, it relaxes the weakest facts instead of failing.
- **An AI you can fool.** The horrors receive only a view with your hidden ranks removed, and run the same deduction on your party. A **disguise** shows them a false rank until the piece fights, moves in a way that rank can't, or the real one is seen. You can't show them more of a rank than your party has. After each fight a panel shows what the horrors believed about each of your pieces.
- **Ambushes.** Win a fight the horrors expected to win, and you earn silver.
- **Relics.** 20 relics in Wrenhaven's world: the Bull's-eye Lantern, a Borrowed Face, the Hand Mirror, Laudanum, the Leaf of the Forty-first Volume, and more. The Witch Bottle makes staring cheaper, the Planchette makes the first stare of every fight free, and Lit Corners shows any horror that comes up beside your Chalk Signs.
- **Events.** Ten events drawn from the house: the card catalogue with your family's drawer, a face in the font, the bindery's order book, a Congregant on the stair, the empty niche made to your measure, the Order's Hearer, the mirror pool.
- **Quirks.** Pieces with 2 and 5 kills learn Steady, Forgery-sense or Light-footed. The empty niche can Mark one instead.
- **Unlocks.** The Order's Defectors unlock when you reach Floor III, and the Ratcatcher's Kennel when you come back up from the Vault.

In simulation, the horrors' own one-move AI playing your side reaches Floor II in about 5 descents of 10 and almost never comes back up. A look-ahead bot that reads the pencil marks, disguises its Lullaby, stares and lights the Lantern comes back up from the Vault in about 45% of descents, and each floor's master is harder for it than the last: about 60% of tries won on Floor I, 50 to 60% from Floor IV down.

## Code

| File | What it does |
| --- | --- |
| `js/engine.js` | Rules: boards for the six floors, moves, combat with relic and quirk rules, disguises, study, lantern, the Eye in the Wall, the masters' twists, per-side views |
| `js/deduce.js` | Candidate sets and odds for hidden pieces |
| `js/ai.js` | Setup and move choice from a view, never the true state |
| `js/content.js` | Names, relics, quirks, floors, encounters, masters, starting parties, events |
| `js/run.js` | The descent: map, rooms, party, sanity, rewards, trader, rest sites, events, and the fight controller |
| `js/sprites.js` | Pixel-art renderer and palette |
| `js/art-units.js`, `js/art-icons.js` | Your party, the face-down tile, relic, map and interface icons |
| `js/art-wrenhaven.js` | Generated by `tools/port-wrenhaven.js` from Wrenhaven's tileset: the horrors, the Eye, the masters, the terrier and every floor's tiles |
| `js/audio.js` | Synthesized sound effects |
| `js/ui.js`, `css/style.css` | Screens, HUD, input, animation |
| `tools/sprite-sheet.html` | Every sprite at 1×, 2× and 3× |
| `tools/playbot/` | Playtest bots: a look-ahead player that samples boards from the deduction odds, a naive player, a batch runner on all cores, and a summariser |
| `test/` | Unit tests, full-run autoplay tests, simulators |

The game logic files load as plain scripts in the browser and as CommonJS modules in Node, so the same code is tested and played.
