# None of Us May Wake

A Stratego-style roguelike in plain JavaScript: open `index.html`, no build step. `README.md` describes the game.

## Standing rules from the owner
- **Everything goes to GitHub.** Commit every change and push it to the session branch **and to `main`** (a fast-forward; never force-push `main`). GitHub Pages serves `main` as the playable game.
- **The Stratego game comes first** and must be the best-explained part: rules-first text, the army columns beside the board, How to play and its Tips page. Wrenhaven's lore stays secondary and short.
- **Little on the screen** (owner, 1 Dec 2026): no coach or tips in play (they resized the screen and cluttered it); explanations live on their own pages (How to play: Rules and Tips; Fight rules). The board is as large as the window allows. Expeditions are chosen on a wheel, one at a time (terrors will use it too). The game is not upfront with advice: no "works with" lines, no setup warnings; players find out what works for them.
- **Learn mainly by attacking.** Attacking is the main and surest way to learn a hidden piece; movement is a hint. Revealing hidden pieces is allowed as a power-up (a relic, ability or track), each with its own printed limits; there is no per-fight cap (owner's decisions, 30 Nov and 1 Dec 2026). There are no sounds: the listening mechanic was removed.
- **Pieces never die between fights; a lost fight ends the descent.**
- **No caps** (owner's decision, 1 Dec 2026: "If players want to break the game, they should be allowed"): nothing limits how many pieces you own, how many abilities a piece holds, or what the horrors may field; a relic's use is limited only where it would break a fight, and then by a price per use rather than a count. Your turn has no cap of moves or extra actions; the horrors' turn keeps one (owner, 7 Dec 2026: "the AI needs a limit for amount of extra actions they can make per turn, but the player should not. Do not limit the players fun or ability to make a broken build"; `Engine.uncapped`). The field cap (now each expedition's own) and once-a-fight actions stay for now, and a relic may make an exception to them (owner, 1 Dec 2026: "I like exceptions"; the Lowell Mill Bell fields two more places for 1s and 2s). **Relics and abilities stack without limit** (owner, 2 Dec 2026; `docs/STACKING.md`): a relic may be held any number of times and an ability any number of times by one piece, each copy adding to the first, a held copy offered a fifth less often. Every new relic or ability declares how its copies stack (`stack: { kind: 'add' | 'mult' | 'custom', line(n), max, flags }`), its rules read counts through `Engine.copies` and `Engine.quirkN`, and `test/stack.test.js` checks it; counts saturate (`Engine.MANY`) only where nothing more could happen. Two rare relics double: the Twin Glass every other relic, the Copying Press every ability (never a curse). With one copy of everything and no doubler, every fight is what it was.
- **Pieces are called by their role**, never a personal name. Ranks run 7 to 1.
- **Every expedition plays differently** (owner, 2 Dec 2026): each plays around one or two themes through its doctrine, one signature action (once a fight, key G; the Grand Army's Steel E), its in-run track and its own field size (the Kennel's swarm fields 20, the Works 10), while every rank keeps its Stratego role. All should be fun and unique. `docs/EXPEDITIONS.md` holds the design; `docs/FACTION_CONTENT.md` is the guide and idea bank for more faction content. Don't stamp one mechanic on every faction, and not every faction needs something new.
- **Boards are 7×7 on every floor**, set up two rows deep, with three layouts per floor.
- **Terrors** (3 Dec 2026, `docs/TERRORS.md` section 14): each expedition opens the next by winning at the one before, up to 5. Crowded Halls, Lean Nights, Sealed Ordeals, The Host Swells, Two Ordeals. Floors grow from II (`C.FLOOR_ROWS`). The balance gates are unmeasured.

- **The action economy** (owner's addenda, 7 Dec 2026; `docs/ACTION_ECONOMY.md`): power may come as extra actions (Step, Move, Strike, Act, Command, Advance, Recon), granted by a registry of sources (`js/grants.js`) and kept in order on a pending list. Everything new is behind a feature flag (`run.flags`, side mod `xf_<id>`, Settings: Experimental rules), off until the owner approves it; without flags every fight plays as before. An approved flag becomes a **standard rule** (`standard: true`, `Engine.standardFlags`), on in every descent: the owner approved the Spare Spool's wire segments, Committal's word and the sanity rebalance as defaults (7 Dec 2026: "add them all as defaults"). The relic revisions and expedition prototypes are in `js/revisions.js`; pass 2 (the new and converted abilities, every expedition's items, the Works' fittings, the Watch's refits, tide-marks, mutation forms, action rites, the complement draw, the horrors' grants) is in `js/expansions.js` (docs/ACTION_ECONOMY.md section 12), and so are pass 3's flags (the Spare Spool's wire segments, Committal's word, the sanity rebalance; section 13, docs/SANITY.md section 22); `tools/playbot/lab.js` is the Battle Laboratory and `tools/power-audit.js` writes `docs/POWER_AUDIT.md`.

- **Every new rule is on by default** (owner, 7 Dec 2026: "I want all new features on for default"): Settings, Experimental rules, starts at Every new rule, relic and reward (`all`: every flag, the revised relic catalog `docs/RELIC_CATALOG.md`, the grant system and the revised reward economy `docs/REWARD_ECONOMY.md` among them); a setting saved at an earlier default moves to it once, and Off plays the classic rules and relics. The flags stay flags (the tests and the bots run without them unless they ask), so a new feature is still built behind its own flag, and `all` turns it on for players.

- **The occult overhaul** (owner's brief, 7 Dec 2026; `docs/OCCULT_OVERHAUL.md`): seven milestones (0 to 6), each stopped for the owner's approval, none merged to `main` without it. Milestone 1 is the sanity foundation: the sanity accounts (every change through `sanity()`/`sanityParts` with its class, asked and got; reports only) and the flag `sanityFoundation` (`C.SANITY_FOUNDATION`; docs/SANITY.md section 23). A new sanity change names its class.

- **Sanity is the purse you keep.** The Reading Room and the Order’s Tide-Book spend sanity. Losses and Haunts must be paid as you descend.

## Commands
```bash
npm test                     # rules, deduction, AI, runs, expeditions (Node 18+)
npm run build                # one-file bundle: dist/none-of-us-may-wake.html
node tools/playbot/batch.js --mode descent --kind smart --runs 40 --out smart.json   # playtest bot
node tools/playbot/analyze.js smart=smart.json
node tools/port-wrenhaven.js ../wrenhaven   # re-port art (horrors, masters, floors, every party's pieces)
node tools/playbot/lab.js --seeds 8 --floor 3   # Battle Laboratory: seventeen builds, flags off and on, matched seeds
node tools/power-audit.js                   # docs/POWER_AUDIT.md: every relic and ability by its power
node tools/playbot/sanity-sweep.js run --out sweep.jsonl   # sanity sweep: matched seeds, every flag on and off (docs/SANITY.md 23.3)
```

## Code
`js/engine.js` rules · `js/combat.js` the combat rules, conditions and objectives · `js/grants.js` flags and earned actions · `js/revisions.js` the flagged revisions · `js/catalog-relics.js` the revised relic catalog, each relic behind its own flag (`docs/RELIC_CATALOG.md`) · `js/deduce.js` pencil marks · `js/ai.js` the horrors · `js/content.js` names, parties, relics, floors, masters · `js/run.js` the descent · `js/ui.js` screens · `js/art-*.js` sprites · `js/skin.js` the interface's pixel art · `tools/playbot/` bots.
The combat rules every fight plays are written in `docs/COMBAT.md`.

## Look
The interface follows `docs/ART_DIRECTION.md` (the Lamplit Archive): oak and brass panels, catalogue-card paper, a stone board, brass/iron/violet button plates. Every frame, button, token and marker is pixel art drawn in `js/skin.js` and used through `--sk-*` CSS variables (nine-slice `border-image`, 2 CSS px a pixel, lit from the top left). No CSS gradients, glows, rounded corners, emoji or unicode icons. `tools/skin-preview.html` shows every asset.
