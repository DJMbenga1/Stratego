# Face Down

A hidden-rank tactics roguelike, inspired by Stratego. Every enemy piece starts face down: you find out what each one is by deduction, scouting, or attacking it. The pitch and market check are in [`docs/DESIGN.md`](docs/DESIGN.md).

This is the browser prototype for **milestone 1** of the build plan: one fight, no roguelike yet. It also includes the **milestone 2** deduction layer as a setting, so both questions can be tested:

1. *Is probing and striking fun on its own?* Set Deduction help to **Off**.
2. *Does deducing feel clever, or like homework?* Set it to **Pencil marks**, or **Pencil marks and odds**.

## Run it

Open `index.html` in a browser. There's no build step and no dependencies. Fonts load from Google Fonts and fall back to system fonts offline.

```sh
npm test         # rules, deduction and AI tests (Node 18+)
npm run sim      # AI vs AI: win rates, endings, fight length
npm run build    # bundle into one file: dist/face-down.html
```

## The fight

| | Skirmish (default) | Battle |
| --- | --- | --- |
| Board | 6×6, two lakes | 8×8, two lakes |
| Pieces a side | 8 | 12 |
| Turn limit | 40 | 60 |

The ranks use their own names, not Stratego's:

| Piece | Rank | Rule |
| --- | --- | --- |
| Warlord | 5 | Beats everything, but dies if an Assassin attacks it |
| Captain | 4 | |
| Sapper | 3 | The only piece that can clear a Mine |
| Runner | 2 | Moves any distance in a straight line and can attack at the end of the run |
| Assassin | 1 | Kills the Warlord when it attacks first |
| Mine | – | Never moves; destroys any attacker except a Sapper |
| Banner | – | Never moves; capture it to win |

Attacking reveals both pieces. Higher rank wins; equal ranks both die. You win by taking the Banner or by destroying every enemy piece that can move. At the turn limit, the side with more moving pieces wins.

Army composition is always public, and only placement is hidden, as the design doc's fairness rule asks.

## What's in the prototype

- **Deduction layer.** Every hidden enemy tile shows pencil marks: the ranks it could still be. They come from public facts only: the army list, which pieces have moved (so can't be a Mine or Banner), which have run more than one square (Runners), and every reveal. The solver is exact: it counts every arrangement consistent with what you've seen, which also gives the odds in "Pencil marks and odds" mode. A piece narrowed to one rank shows that rank in a dashed ring.
- **Attack preview.** With a piece selected, each attack target shows a "Win", "Lose" or "Trade" badge when the outcome is certain, or a win percentage in odds mode.
- **An AI that doesn't cheat.** The AI only ever receives a *view* of the game with your unrevealed ranks removed. It runs the same deduction solver on your army and scores moves by expected value. Turn on *Show what the enemy believes* to see its read on each of your pieces, the seed of milestone 3's bluffing.
- **Setup.** Your army starts in a random sensible layout: Banner on the back row with something in front of it, and every open lane covered. Tap two squares to swap. The deploy bar warns you if you open a lane or leave your Banner exposed.

In AI-vs-AI simulation, Skirmish fights last a median of 18 turns, and the two sides win about equally often. The AI beats a random mover about 9 times in 10.

## Code

| File | What it does |
| --- | --- |
| `js/engine.js` | Rules: board, moves, combat, win checks, per-side views. Plain JSON state |
| `js/deduce.js` | Candidate sets and odds for hidden pieces |
| `js/ai.js` | Setup and move choice from a view, never the true state |
| `js/ui.js` | Rendering and input |
| `css/style.css` | Layout, light and dark themes |
| `test/` | Unit tests (`node:test`) and the AI-vs-AI simulator |

The engine, deduction and AI files load as plain scripts in the browser and as CommonJS modules in Node.

## Next: milestone 3

The AI already keeps a belief model of your army. Milestone 3 adds one disguise: a piece that shows the enemy a false rank. The AI's beliefs would then be bent by a false reveal, and a post-fight screen would show what it thought ("it thought your 3 was a 5").
