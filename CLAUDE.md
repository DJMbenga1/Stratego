# None of Us May Wake

A Stratego-style roguelike in plain JavaScript: open `index.html`, no build step. `README.md` describes the game.

## Standing rules from the owner
- **Everything goes to GitHub.** Commit every change and push it to the session branch **and to `main`** (a fast-forward; never force-push `main`). GitHub Pages serves `main` as the playable game.
- **The Stratego game comes first** and must be the best-explained part: rules-first text, the coach, the army columns beside the board, How to play. Wrenhaven's lore stays secondary and short.
- **Learn mainly by attacking.** Attacking is the main and surest way to learn a hidden piece; movement is a hint. Revealing hidden pieces is allowed as a power-up (a relic, ability or track), each with its own printed limits; there is no per-fight cap (owner's decisions, 30 Nov and 1 Dec 2026). There are no sounds: the listening mechanic was removed.
- **Pieces never die between fights; a lost fight ends the descent.**
- **Pieces are called by their role**, never a personal name. Ranks run 7 to 1.
- **Every expedition plays differently** through one doctrine and one in-run track, while every rank keeps its Stratego role.
- **Boards are 8×8 on every floor**, set up two rows deep, with three layouts per floor.

## Commands
```bash
npm test                     # rules, deduction, AI, runs, expeditions (Node 18+)
npm run build                # one-file bundle: dist/none-of-us-may-wake.html
node tools/playbot/batch.js --mode descent --kind smart --runs 40 --out smart.json   # playtest bot
node tools/playbot/analyze.js smart=smart.json
node tools/port-wrenhaven.js ../wrenhaven   # re-port art (horrors, masters, floors, every party's pieces)
```

## Code
`js/engine.js` rules · `js/deduce.js` pencil marks · `js/ai.js` the horrors · `js/content.js` names, parties, relics, floors, masters · `js/run.js` the descent · `js/ui.js` screens · `js/art-*.js` sprites · `tools/playbot/` bots.
