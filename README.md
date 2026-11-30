# Face Down

A Lovecraftian tactics roguelike in pixel art, inspired by Stratego. Every horror starts face down. You learn what each one is by deduction, scouting, or attacking it, while bluffing about your own pieces. The original pitch and market check are in [`docs/DESIGN.md`](docs/DESIGN.md).

This is a playable prototype covering milestones 1–6 of the build plan: fights, the deduction layer, an AI that reasons from its own beliefs and can be fooled by disguises, a three-act run with permadeath, a content pass, and the theme.

## Play

Open `index.html` in a browser. There's no build step and no dependencies. Fonts load from Google Fonts and fall back to system fonts offline. Your expedition saves in the browser, so you can close the tab and continue later.

```sh
npm test         # rules, deduction, AI and full-run tests (Node 18+)
npm run sim      # AI vs AI single fights: win rates, endings, length
npm run runsim   # whole runs played by the AI with sensible choices
npm run build    # bundle into one file: dist/face-down.html
```

## The game

**A fight.** Deploy your pieces in your back rows, optionally disguising one, then take turns moving. Moving onto a horror attacks it, and both pieces are revealed. Higher rank wins and equal ranks both die. Win by seizing the Idol or destroying every horror that can move.

**A run.** Three acts on growing boards (6×6, 7×7, 8×8). Each act is a branching map of fights, elites, traders, rest sites, recruits and strange events, ending in a boss. Your pieces carry over between fights. Pieces killed by a Shoggoth, Deep One, Cultist, Sigil or Bloat are lost for good; the rest are only wounded. **Sanity** is the run's life bar. Seeing great horrors and losing fights drain it. At zero your notes stop making sense, and losing a fight at zero ends the run.

| Rank | Your expedition | The horrors | Rule |
| --- | --- | --- | --- |
| 5 | Occultist | Shoggoth | Beats everything, but dies to the enemy's rank-1 killer if it strikes first |
| 4 | Veteran | Deep One | |
| 3 | Scholar | Ghoul | The only piece that survives attacking a Sigil or Ward |
| 2 | Hound | Nightgaunt | Moves any distance in a line and can attack at the end |
| 2 | Medium | Watcher | Once per fight, gazes at an adjacent hidden piece to reveal it |
| 1 | Saboteur | Cultist | Kills the enemy rank 5 when it attacks first |
| 1 | Zealot | Bloat | Takes its killer with it |
| – | Ward | Sigil | Never moves; destroys attackers except the enemy rank 3 |
| – | Tome | Idol | Never moves; lose it and you lose the fight |

## Systems

- **Deduction.** Each hidden horror shows pencil-mark letters for what it could still be: S Shoggoth, D Deep One, G Ghoul, N Nightgaunt, W Watcher, C Cultist, B Bloat, X Sigil, I Idol. The marks come only from public facts: the army list, movement, flights, reveals, and your quirks. The solver is exact, and also gives the odds in "Pencil marks and odds" mode. When a bluff makes the evidence contradictory, it relaxes the weakest facts instead of failing.
- **An AI you can fool.** The AI receives only a view with your hidden ranks removed. It runs the same deduction on your army. A **disguise** shows the horrors a false rank until the piece fights, moves in a way that rank can't, or the real one is seen. After each fight, a panel shows what the horrors believed about each of your pieces.
- **Ambushes.** Win a fight the horrors expected to win and you earn silver.
- **Relics.** 20 relics, most of which bend a rule: the lantern (reveals a 3×3 area), masks, ties going to you, Wards that can step once, Hounds that sniff out neighbours, Scholars who can gaze, and more.
- **Quirks.** Pieces with 2 and 5 kills learn Steady (wins ties), Ward-sense (smells Sigils) or Fleet-footed (moves two squares, so the horrors take it for a Hound). Some events Mark a piece instead, a curse.
- **Bosses.** The Keeper of the Shrine walls its Idol with Sigils. The Mirror-Thing copies your army. The Crawling Chaos reshuffles its hidden horrors every fourth turn. Losing to a boss costs sanity and sends you back one step.
- **Unlocks.** Two more starting expeditions unlock: one by reaching Act II, the other by winning a run.
- **Settings.** Deduction help (off, marks, or marks with odds), an overlay of the horrors' beliefs about your pieces, and sound. All sound effects are synthesized; there are no audio files.

In simulation, an AI player making simple, sensible choices reaches Act II about half the time and wins about one run in ten. A human using the deduction help and disguises deliberately should do better.

## Code

| File | What it does |
| --- | --- |
| `js/engine.js` | Rules: board, moves, combat with relic and quirk rules, disguises, gaze, lantern, boss twists, per-side views |
| `js/deduce.js` | Candidate sets and odds for hidden pieces |
| `js/ai.js` | Setup and move choice from a view, never the true state |
| `js/content.js` | Names, relics, quirks, encounters, bosses, starting expeditions, events |
| `js/run.js` | The run: map, nodes, army, sanity, rewards, shop, camp, events, and the fight controller |
| `js/sprites.js` | Pixel-art renderer, palette, procedural floor and water tiles |
| `js/art-units.js`, `js/art-icons.js` | The pixel art, as text grids |
| `js/audio.js` | Synthesized sound effects |
| `js/ui.js`, `css/style.css` | Screens, HUD, input, animation |
| `tools/sprite-sheet.html` | Every sprite at 1×, 2× and 3× |
| `test/` | Unit tests, full-run autoplay tests, simulators |

The game logic files load as plain scripts in the browser and as CommonJS modules in Node, so the same code is tested and played.
