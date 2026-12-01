# Handoff

Read this first in a new session, then `CLAUDE.md` (the owner's standing rules) and `README.md` (the game as a player sees it). State as of 30 November 2026.

## Where things are
- **Repo:** https://github.com/DJMbenga1/Stratego (public). Work on a session branch and **push every commit to `main` as well** (fast-forward; never force-push `main`). The owner wants everything on GitHub.
- **Play:** https://djmbenga1.github.io/Stratego/. `.github/workflows/pages.yml` runs `npm test` on every push to `main` and, only if it passes, republishes the site. Pages is set to deploy from GitHub Actions.
- **Plan for the next work:** `docs/VARIETY.md`, variety in the descent. Four designers (route, fight, foes, build) proposed about forty ideas; a synthesis ranked them into *Build first* (masters with doctrines, masters that wake, Nerve/sanity spending, dark passages and the watch, readable rooms, room habits, awake rooms), *Next* and *Later*, with the ideas it dropped (and why), targets for the bot, and an order of passes, one per session. Start with pass 1 (telemetry, then master doctrines).
- **Code review:** `docs/REVIEW.md` (75 confirmed findings; status below under "Review findings").
- **Original pitch:** `docs/DESIGN.md` (historical; the game has moved far from it).

## What the game is now
A Stratego-style roguelike set under Wrenhaven (the owner's other game, whose horrors, lore and 32×32 "Plate" art it borrows; Wrenhaven's own `CLAUDE.md` does not govern this repo).

- **Fights** are Stratego on an 8×8 board, set up two rows deep, three layouts per floor (`Engine.BOARDS` f1a–f6c, dealt by `Run.boardOf(act, run)`). Ranks 5 to 1, a trap and a book per side. Exceptions: a 1 that attacks the 5 kills it; a 3 clears traps; the martyr takes its killer; the seer draws back from one losing attack a fight (`p.withdraws`).
- **Learning is mainly by attacking.** Hints: movement (a mover can't be a trap/book, a runner runs far). Reveal power-ups are allowed (no per-fight cap): the Asylum's Case files today, more planned in `docs/ROGUELIKE.md`. The listening mechanic (sounds) was removed on 1 Dec 2026.
- **No permanent deaths.** Everyone recovers after a fight. **A lost fight ends the descent** (the Witch Bottle relic turns one loss into a retreat).
- **Seven expeditions** (`Content.STARTS`), each with its own names for every rank (`Content.setParty`), art (`pp_<party>_<type>` sprites), a **doctrine** (a fight rule) and a **track** (how it grows in a run):
  | Party | Unlock | Doctrine (engine mods) | Track (run flags) |
  | --- | --- | --- | --- |
  | grandarmy | start | formation (friend beside wins ties), Forward! (two pieces move once a fight) | fieldPromote (every 3rd kill, +1 rank to 4) |
  | dig | start | tunnel (step under one lake square) | finds (1 in 3 wins gives a relic) |
  | burglars | Floor II | masks +1, masksHold, sleight (two unmoved pieces trade identities) | silverMult 1.5, discount 0.2 |
  | order | Floor III | raise (spend 6 sanity: a fallen piece returns, once a fight) | rites (+1 raise per master killed) |
  | kennel | Floor IV | pack (dogs move 2, win ties beside another dog) | litters (camp: two dogs whelp a terrier) |
  | asylum | Floor V | unreadable (horrors see none of your movement) | caseFiles (each master destroyed: one more horror revealed at fight start, up to 3) |
  | works | a win | engineFive (5 immune to the 1, moves on odd turns only) | parts → refit rewards (rank, armour, gears) |
- **The descent:** six floors, a map of three rows of rooms (at least one elite, event, trader and rest site per floor), then one of **two masters per floor** dealt per descent (12 in `Content.BOSSES`, twists in `Engine.checkEnd`: mend, vigil, shuffle, lamp, follow, timer; flags wall, grief, copy). Horrors scale with the party (`Content.SCALE`, `OVER`). The tide reveals both books at turn 35 of ordinary fights on floors V–VI. Eyes in the Wall reveal your pieces beside them. Depth 1–5 opens after a win.
- **Clarity (the owner's top priority):** rules-only piece text (`Content.rules`, `rulesLine`), both armies beside the board in every fight (`renderRoster`: yours left, theirs right, by rank; horrors grey until found, the fallen crossed out, ✦ on the kinds a master's doctrine changes), How to play built around a rank table, a coach that explains each rule once (`TIPS`, `tip()`, settings toggle), rules-first floor cards (`Content.FLOOR_RULES`) and master boxes (`Content.twistRules`, generated from the actual twists).
- **Controls:** full mouse and keyboard (every button shows its key; party action is Q; coach Got it is O).
- **Layout and pieces (owner, 30 Nov 2026):** the map and the board are the biggest thing on screen (`body.fit`: the board is the largest square the window leaves; in a fight the board sits between your army column (left) and the horrors' (right), as tall as the board; on phones the armies become strips above and below the board). **(1 Dec 2026)** The owner had the fight screen's right-hand column removed (Inspect, the Ranks box, Field notes): above the board there is only one bar (the fight's name and turn, the latest event with the hint under it, the action buttons, and a master's twists and doctrine as its last row), then the coach and the deployment trays when they apply. Everything Inspect used to say is on the details cards, including what an attack by the selected piece would do (`attackTip`); on a touch screen a tap on a piece shows its card. Pieces are never shown by a personal name, only role and rank (`C.label`); `u.name` still exists in saves but no screen or message uses it. The party is its own **Army tab** (key P, Esc back). Pointing at or focusing a piece, a piece in an army column, a party piece or an offer shows a details card (`tipHtml` in `ui.js`); a hidden horror's card shows only what you have learned of it (facts and pencil marks), and a grey (not found) chip in their column stands for its kind only, never a square (`hiddenKindTip`). The UI iterates `Engine.TYPES`/`INFO` for ranks, never a fixed list.

## The owner's decisions, in order (why things are the way they are)
1. Lovecraftian pixel art; then Wrenhaven's lore, six floors and its horrors.
2. Full mouse and keyboard control. Name: "None of Us May Wake".
3. After the playtest report: right the difficulty curve, price the Lantern, sanity spending, two masters a floor, sounds, depth, the tide.
4. **Then a fundamental change:** play like Stratego; learn only by attacking; no permanent deaths; a lost fight ends the run; piece info is rules only; parties must be thematically consistent and **play fundamentally differently**, with unlocks inside and outside a run; the Machinist expedition; the game must explain how to play, lore second; boards consistent (8×8 chosen over 10×10 for fight length and phones).
5. Everything goes to GitHub; a playable public link.
6. (30 Nov 2026) A drawn fight stays a loss. Seven ranks (plain officers at 5 and 4). No personal names: pieces go by role. Army building is the roguelike core: new pieces with random abilities, many build styles. Sprites: one figure, one prop, unique across the whole game. **Revealing hidden pieces is allowed as a power-up**, limited and earned; attacking stays the main way to learn.
7. (1 Dec 2026) The listening mechanic (sounds) is removed; the Asylum's track is Case files. Reveal power-ups have no per-fight cap. The turn limit scores the share of strength still standing (built in roguelike pass 1, stage 2; there is no Command: a flat cap of 13 pieces is pass 3); abilities become public once a piece is revealed. The fight screen is the board with an army column on each side. The deeper roguelike layer is planned in `docs/ROGUELIKE.md` (start at its pass 1).

## Code map
| File | What |
| --- | --- |
| `js/engine.js` | Rules: boards, moves (tunnel, pack reach, engine rest), combat (`outcome`; `fightOpts`, the one builder of its inputs, with `fightQuirks` for formation, Rallying and pack ties, used by `applyMove`, the odds on screen, the AI and `Deduce.attackOdds`), withdrawals, masks (`maskRoom`; never the book's face), Forward!, sleight, `raiseOne`, twists, the tide, Eyes, `reveal(s, p, cause)` (sets `p.seen`), views (`viewFor`, a whitelist: `VIEW_PUBLIC`, `VIEW_OWN`, `VIEW_TOP`; unreadable), shuffled piece ids (`placeArmy`) |
| `js/rules.js` | The rule registry's contents (roguelike pass 1, stage 2): withdrawals (the seer, Wary, the sappers, the shared pool), Shade, Marked, the Leaf (`exposeOne`), the Asylum's Case files (a `fightStart` rule, no budget), and the actions Forward!, Sleight and Raise (`Engine.ACTIONS`, `useAction`). The machinery is in `engine.js`: `defineRule`, `fire` (events deploy, fightStart, moved, attackResolved, killed, revealed, afterMove, turnEnd, fightEnd; depth 0/1, "chained too deep" reported), `fx`, `learn`/`forget`/`trade` (the only writers of `s.facts`, `s.factWhy`, `s.zones`), `s.uses`, `s.extra` with the arm guard, `explain` (`ev.attack.by`), `ev.fired`, `s.ruleRng`, the turn limit by strength share (`Engine.STRENGTH`) |
| `js/deduce.js` | Pencil marks: exact candidate sets and odds from public facts and zones (`opts.zones`); relaxes movement, then faces from the start, and keeps rule facts and zones |
| `js/ai.js` | The horrors: setup and one-ply move scoring (knows withdrawals) |
| `js/content.js` | Names, parties and `setParty`, rules text, relics, quirks, floors and `FLOOR_RULES`, masters and `twistRules`, depths, encounters, events |
| `js/run.js` | The descent: map, fights (`setupFight`, scaling), Case files, raise, end of fight, rewards and refits, shop prices, camp and litters, events |
| `js/ui.js`, `css/style.css` | Every screen, the coach, the army columns, party picker, keyboard |
| `js/art-*.js`, `js/sprites.js` | Sprites. `js/art-wrenhaven.js` is generated by `tools/port-wrenhaven.js ../wrenhaven` (needs a Wrenhaven checkout beside this repo; compositions for every party are in that script) |
| `tools/playbot/` | Playtest bots: `batch.js` (parallel runs), `analyze.js` (summary), `players.js` (smart look-ahead and naive players), `sim.js` (descents, fights, telemetry) |
| `test/` | `npm test` (103 tests: `engine`, `run`, and `rules.test.js` for views, ids and odds agreement, docs/ROGUELIKE.md pass 1), autoplay helpers, old simulators |

## How to work
```bash
npm test                        # must pass before any push (CI runs it too)
npm run build                   # dist/none-of-us-may-wake.html, a one-file bundle (dist/ is git-ignored)
node tools/playbot/batch.js --mode descent --kind smart --runs 30 --seed 1000 --cfg '{"samples":6,"depth":6,"width":8}' --out /tmp/s.json
node tools/playbot/analyze.js s=/tmp/s.json
# one expedition, or a depth:  --cfg '{"start":"kennel","runDepth":2}'   ("depth" in --cfg is the bot's search depth)
node tools/port-wrenhaven.js ../wrenhaven   # re-port art after editing compositions
```
Browser QA: Playwright and Chromium are preinstalled in cloud sessions; load `file:///…/index.html`, or the live site. Look at screenshots of anything visual.

## Latest numbers (smart bot = sampling look-ahead player; naive = the horrors' one-ply AI playing your side)
- Grand Army, 8×8, depth 0: smart wins **53%** of descents, **96%** of fights, median 31 turns; naive wins 3%.
- Per expedition (14 descents each, ±13 points): grandarmy, dig, kennel, works 64%; burglars 50%; order 43%; asylum 36%. The bot **never uses Forward!, Sleight, Raise or litters**, so burglars, order and grandarmy are understated.
- Masters fall 80–100% of the time (the Climber and the Moth-Mother hardest). **Sanity no longer matters**: nothing spends it and the bot starts every floor at full sanity. Fights rarely turn around (0.4 lead changes a fight).

## Roguelike pass 1 (1 Dec 2026): groundwork, no new content
Built from `docs/ROGUELIKE.md` (pass 1), 108 tests:
- **Views and odds:** piece ids are a seeded permutation (no id or list order names the Volume); `viewFor` is a whitelist; a horror's abilities go public once a fight reveals it; `Engine.fightOpts` and one `fightQuirks` feed every fight calculation (the AI now counts Rallying); dead gaze/lantern/senseAround code removed; the bot samples worlds from its view.
- **The rule registry:** `js/rules.js` with `Engine.defineRule` / `fire` on nine engine events, `fx` effects applied after all rules test a hook, depth 0/1 (no loops), `s.uses`, `s.extra` (Forward! on it), `reveal(s, p, cause)` as the one reveal path, `learn`/`forget`/`trade` as the only writers of facts and zones (pencil marks support "one of these is a ..."), `Engine.explain` naming the deciding rule, `Engine.ACTIONS` (Forward!, Sleight, Raise). Ported: withdrawals (each under its own id), Shade, Marked, the Leaf, the Asylum's Case files.
- **The turn limit** scores each side's share of its fielded movers' strength still standing (`Engine.STRENGTH`, hidden); equal shares draw (a loss in a run).
- **The report line** above the board says each rule that fired (a reveal first), "+n more" opens the move's list beside the board; clash lines name ties and abilities; one button per party action; save version 4 with `Run.sanitize`.
- **Telemetry** for pass 2: rule firings and holdings, offers, reveals and identifications by cause, timeouts (`analyze.js` prints them, with DEAD flags).
- Bot check, Floor III fights (fixed party, reduced bot, 30 each): 97% won before, 77% after. The drop is the new turn limit: that harness reaches turn 60 in 70% of fights, and the old rule handed those to the bigger side. Next: pass 2 (nine modifiers), then pass 3 (the 13-piece cap and strength scaling, decided by the owner after `docs/AUDIT-ARMY-LIMIT.md`).

## Known issues and loose ends
- **Bug review of the rework:** see "Review findings" below.
- Sanity is vestigial; masters are too easy; the asylum may be weak. See `docs/VARIETY.md` for the proposed fixes.
- The bot should learn the party actions (Forward!, Sleight, Raise, whelping, refits) before balancing parties against each other.
- `Content.setParty` is module-global state: anything that builds a run or reads player names must set the party first (`Run.newRun` and the UI's continue/quick do).
- Saves: version 4 (`Run.VERSION`, roguelike pass 1, stage 3). Older saves are not resumed. Every load goes through `Run.sanitize`, which drops relic and ability ids this build does not know (relics, the army, a fight's pieces, offers on a screen, the last summary). The report line is saved on `run.fight.report` and each rule's firings on `run.fight.fired`, so a reload shows the line as it stood.
- Roguelike pass 1, stage 4 (1 Dec 2026): telemetry for pass 2. `sim.js` records per fight `fired` ('rule|side' -> n, both sides), `held` (the rules and actions each side holds at the start), `reveals` ('owner|cause' -> n, from `ev.revealCause`: fight, start, eye, twist, tide, rule:<id>, act:<id>), `identified` (a horror counts when it is revealed or Deduce leaves one candidate; credited to the cause of that last narrowing), `party`, `timeout` and `shares` (the strength shares when the turn limit ended it); per descent `party` and `offers` (screen, floor, cards with kind, id, rank, abilities, rarity, price; the picks). `analyze.js` prints party, rule firings (fired in / held in; DEAD below 1 in 3, not for the seer's always-held draw-back or the actions, which the bots never use), what was found out and how, identities by cause, timeouts by party (STALL above 10%) and kind, and pick rates by screen (OBVIOUS above 70%, IGNORED below 10%, offered 5+ times). `Run.beginFight` returns `allReveals` and `revealCause` for it.
- Pass 1 review fixes (1 Dec 2026): `placeArmy` lists pieces in id order (a view's order no longer puts the book first); Sleight never offers a trade that leaves its holder no legal move, and `useAction` ends a fight on stuck if an action ever does; a draw-back fires under the rule that gave it (`p.withdrawFrom`: `withdraw`, `sapperWithdraw`, `wary`), so telemetry and the coach tips see Wary and the sappers' rule; the Mourner's and the Mare's grief reveals join the event's reveals and causes; telemetry counts a horror identified again after a shuffle, a mend, Shade or a trade made it unknown.
- Roguelike pass 1, stage 3 (1 Dec 2026): how a firing is shown. `ui.handleEvent` builds the move's report as lines `{ text, kind, cls, icon, rule }` (the clash or move, broken disguises, ambush, the twists, and every `ev.fired` entry through `Content.firedText`), ordered by `Content.orderReport` (a reveal, then a fact, then the rest). The bar shows the first line with the rule's icon (`Content.ruleIcon`: the relic of yours that carries the rule, else the rule's own) and "+n more" (key L); pointing at the line, tapping it or L opens the move's whole list in the details-card slot beside the board. `tip('rule_' + id)` explains each rule the first time it fires (`Content.RULE_TIPS`). The clash names what decided it beyond rank (`Content.clashBy` on `ev.attack.by`: tie rules by their source, the party doctrine, a relic or a master's doctrine; exceptions and abilities by the side that held them). The action row draws one button per held action from `Engine.ACTIONS`, each with its key (Q; a second action sharing it gets V). Details cards show each fact's reason (`Content.factLine` on `s.factWhy`) and each zone a piece is in (`Content.zoneLine`), and pointing at a piece outlines the zone's other members. The end card lists "Rules that fired" (`Run` tallies every firing the player saw; `Run.useAction` for Forward! and Sleight).
- Roguelike pass 1, stage 2 (1 Dec 2026) built the rule registry (`js/rules.js`). The lazy counters (`withdrawLeft`, `forwardLeft`, `sleightLeft`, `forwardFirst`/`forwardArmed`, `enemyMoves`, `run.fight.raisesLeft`) are gone: `s.uses` is filled as a fight starts (a test that gives a side a counted mod mid-fight calls `Engine.fillUses`), Forward! lives on `s.extra`, the twists count `s.moves.enemy`, the Order's raises are `mods.raise`. Trades keep disguises on their squares (the plan said "clears their masks", which would show the other side which two pieces traded).
- Roguelike pass 1, stage 1 (1 Dec 2026) removed the dead code: the gaze/study path, `senseAround`, `useLantern` and the `extraGaze`, `sapperGaze` and `lantern` mods, the stare/lantern UI flags, `AI.posQuirks`. Views are a whitelist; an opponent piece's abilities show once a fight reveals it (owner's decision); `p.seen` is `'start'`, `'fight'` or `'rule'`; piece ids no longer name the book; the bot samples its worlds from the player's view.

## Review findings
A five-area review (engine, run, interface, rules text, AI and bot), with a skeptic per area, confirmed 75 findings (many duplicates across areas). The full list is `docs/REVIEW.md`. Commit 7e6d173 fixed all the crashes and rule bugs and most of the text, with a regression test for each (50 tests):
- Forward! lock-up and its end checks; the Walking Engine losing by resting; the Drowned against the Engine; shuffles moving withdrawals; Sleight moving disguises; pack ties when defending; pack steps read as runs; odds ignoring formation and pack ties; boss-army trimming crash; the Witch Bottle re-offered and its retreat target; depth 3, 4, 5 rules; rules text ignoring relics and quick fights; sanity, Training price, Asylum inspect, coach and How to play texts; AI scoring of withdrawals; withdrawals leaking in the view; bot draws and empty rewards; the party after a reload.

Still open (small):
- Event texts (`Content.EVENTS`) still name pieces by the old party ("a Terrier", "an Antiquarian") instead of the current party's names or ranks.
- The trap coach tip says only a 3 clears traps; the Forgery-sense quirk lets any piece do it.
- Works parts are not counted for a fight the Witch Bottle turns into a retreat.
- The walled masters (Curator, Lodger) place two traps at random among the squares around their Volume, so it is rarely fully walled; the text now says "traps around it". `AI.chooseSetup` with `wall` could place them orthogonally instead.
- **Decided (30 Nov 2026): a drawn fight stays a loss**, masters included. The owner chose to keep it; do not change it without asking.
