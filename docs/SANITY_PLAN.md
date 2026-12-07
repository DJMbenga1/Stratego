# The sanity pass: plan, status and handover

This file is the handover for the sanity pass. It says what is being built, how, where it stands, and how anyone (another session, another model such as ChatGPT, or a person) can pick it up. It is kept up to date as the work goes on: the **Status** table and the **Log** at the end are changed after every stage.

- **Repository:** `DJMbenga1/Stratego` on GitHub. A plain-JavaScript game: open `index.html`, no build step.
- **The design:** `docs/SANITY.md` (the full design, reviewed; this file is the working plan for building it).
- **Where work happens:** the branch `claude/brave-babbage-2mlcuo`. Finished, tested work goes to `main` (GitHub Pages serves `main` as the playable game). Unfinished work never goes to `main`.

---

## 1. What the owner asked for (2 December 2026, his words)

> "After adding ordeals, I want you to add a pass that makes sanity important. Sanity and silver should be competing interests in the game. Silver acts as it does now, it buys relics, units, other things. Sanity should allow players to get rites, mutations, and other things that silver can't get (you have creative liberty here, be creative). While silver is what accumulates, sanity must be maintained. Sanity is lost when a player loses units, certain events, or the eye/other horrors that drain it (will make the eye closing relic more useful). The asylum/order expeditions should use this new sanity mechanic more creatively. Remember, sanity should be a competing incentive to players just sacrificing all their units."

His two open questions take the design's defaults: **the Hungry Shelf exists** (the one way to turn sanity into silver; the inn will not take you while you hold it), and **the Mourner and the Mare learn one of your pieces from every toll**.

---

## 2. The design in one page (from `docs/SANITY.md` section 2)

- **Two purses.** Silver comes from fights and is spent at the trader and on rewards, exactly as now. Sanity starts at 36 to 48 by expedition, has a limit that rises each floor, and is spent at the Reading Room and on in-fight prices (Steel, Raise, sights, rites).
- **Falls cost sanity (the toll).** Every piece of yours that falls costs 1 for a 1 or 2, 2 for a 3, 4 or 5, 3 for a 6 or 7 (traps and the Volume nothing). Once a quarter of your field has fallen in a fight, each further fall costs 1 more; past half, 2 more (the rout). Animals and machines cost half; the Asylum's patients nothing and its staff double; the Order's dead only if they stay down at the fight's end. Nothing waives the rout.
- **Careful wins pay.** A win with none of yours fallen gives back 6; a quarter or fewer, 3 (the roll call). A floor with no rout raises the limit by 6, not 4.
- **The house drains.** An open Eye stares: 1 sanity for each of your turns that ends with a piece of yours beside it (one per Eye). A shown Cyclops stares the same way. Each living Listener makes every fall cost 1 more. A master's wake costs 2 to 4; a master destroyed before it wakes gives back 10. A rout or a bad event leaves you Haunted: 1 sanity a room until you rest. The Hand Mirror and a turned Eye shut the stare (the "eye closing relic made more useful").
- **States.** Lucid (three quarters of the limit or more, and at least 24): an extra shelf in the Reading Room, the first rite in a fight 1 cheaper, the Asylum's Composure. Shaken (under a quarter): one piece starts face up, as now, and the Reading Room shows only bargains that pay you. Broken (zero): two pieces start face up, the priced actions go, and every further loss shows one more of your hidden pieces to both sides.
- **What only sanity buys: the Reading Room**, a new room kind, one on every floor (two on some): six rites (bought, then read once in a fight on key V), four mutations (a piece changed for the descent, each with a flaw), the Changed (a strange piece on the Lucid shelf), three lore pages (paid from your limit), four bargains with the floor's master, and three pacts with upkeep at every stair.
- **Where the purses cross.** The inn turns silver into 12 sanity at a price that rises each night (30, 45, 70, 100, 150). The Hungry Shelf pact turns sanity into silver; while held, the inn refuses you, so no loop. Laudanum pays only on a roll call. Nothing else crosses.
- **The Asylum:** patients fall free, staff cost double; Composure while Lucid (a horror whose attack on your piece would lose falls instead of drawing back); Admission of a horror its Committal turned, with Relapse under half sanity; Transference at a rest site; two events.
- **The Order:** the tide's due (falls are paid at the fight's end, only for pieces still down); the Tide-Book (its rites are kept and read again, paid each time, up to two a fight); Evensong (+1 for each raised piece standing after a win); Immersion at a rest site; two events.

All numbers live in one table: `docs/SANITY.md` section 3.5, built as `C.SANITY` (and its neighbours) in `js/content.js`.

---

## 3. How it is built: the stages

The design's eight stages (`docs/SANITY.md` section 18) are run as four build stages, then two reviews and a fix round:

| Build stage | Design stages | What | New tests |
|---|---|---|---|
| **A. drains** | 1 and 2 | The toll and its readings per expedition, the rout, the roll call, the ceiling rule, the inn's rising bill, Laudanum on the roll call; Lucid, Shaken, Broken (`lucidMin`) and the `fear` rule; the stare (shut by the Hand Mirror and a turned Eye), the shown Cyclops, the Listener's surcharge, wake costs and the sleeping kill; the grief masters learning from the toll; the end card and details card lines, Fight rules' "Your mind", rout ticks, the sanity bar's notches, Eye lids; saves version 8 with a guarded migrate step | `test/sanity.test.js` |
| **B. room** | 3 and 4 | The Reading Room (room kind, map guarantee, screen, the shelf as stock, Ask for another), `C.RITES` and the `rite` action on key V (six rites, one a fight, the Order two), the four mutations with flaws and the toll surcharge, cutting one out at a rest site, the Changed on the Lucid shelf; icons and overlays | `test/reading.test.js` |
| **C. bargains** | 5 | Three lore pages; four bargains with the master (Trade the ordeal, Buy its sleep, Sell it a face, Sell it an hour, with the review's guards); three pacts (the Hungry Shelf, the Long Table, Borrowed Hours) with upkeep at every stair; the inn shut to the Hungry Shelf | additions |
| **D. asylumorder** | 6, 7 and 8 | The Asylum and the Order as above; Haunts and the three rewritten events; the bot's simple policy for every new choice; How to play's Sanity section and Tips; README, HANDOFF, CLAUDE.md's one line; `docs/SANITY.md` marked built | additions; a bot smoke batch |
| **Review and fix** | | Two skeptical reviewers (rules and hidden information; regressions, UI and saves), then a fixer who reproduces every finding, fixes it with a regression test, and commits | |

Each build stage ends with `npm test` green, a commit on the branch, and a browser check. After the fix round: merge `origin/main`, run `npm test`, push the branch, then `git push origin HEAD:main`.

---

## 4. Rules every stage keeps (the owner's standing rules, in `CLAUDE.md`)

- **The horrors never cheat.** They read only their own view (`Engine.viewFor`) and honest pencil marks. They never read sanity. Any drain or rite that reveals a piece shows it to both sides. Hidden horrors never drain (a drain from a hidden piece would tell where it stands).
- **Learn mainly by attacking.** The light end of the toll (1) must stay at or below the cheapest priced reveal (2).
- **No caps; stacking.** Nothing new limits counts. Every new relic, rite, mutation, pact or ability declares how copies stack (`stack: { kind, line(n), max, flags }`, see `docs/STACKING.md`), reads counts through `Engine.copies` / `Engine.quirkN`, and `test/stack.test.js` enforces it.
- **Little on the screen.** No coach, no tips in play, no "works with" lines. Sanity changes show where the sanity bar and the fight log already are; explanations go in How to play (Rules and Tips) and Fight rules (key T).
- **The look.** Pixel art only, drawn in `js/skin.js` or the icon sheets (`js/art-icons.js`), lit from the top left, 2 CSS px a pixel; no CSS gradients, glows, rounded corners, emoji or unicode icons (`docs/ART_DIRECTION.md`).
- **Pieces are called by their role**, never a personal name. Ranks 7 to 1. Pieces never die between fights; a lost fight ends the descent.
- **Keyboard and mouse for everything**; every button shows its key.
- **Rule registry, not special cases:** `Engine.defineRule` / `fx` / `ev.fired` with a `Content.FIRED` sentence; actions in `Engine.ACTIONS`; both sides through one engine path.
- **Saves:** bump `Run.VERSION` with a guarded migrate step; an old save must load.
- **No balance batches.** The owner playtests balance himself. Keep the playtest bot working (nothing thrown, legal moves only).
- **Commits** end with the two attribution lines the repository uses. Never force-push `main`.

---

## 5. Status

| Stage | Status | Commit | Notes |
|---|---|---|---|
| Design | Done | `docs/SANITY.md` (f23b80c) | Reviewed; both questions take defaults |
| A. drains | **Done** | `d01f4b7` (finishes the WIP `1f2742b`) | Toll, rout, roll call, ceiling, inn bill, Lucid/Steady/Shaken/Broken, the stare, wakes. Save version 8. |
| B. room | **Done** | `fe62afd` | Reading Room, six rites, four mutations, the Changed, ash-paper art and animated lectern. Save version 9. |
| C. bargains | **Done** | `1df7a1b` | Lore, master bargains, stair upkeep and the inn lockout. Save version 10. |
| D. asylumorder | **Done** | `78032f4` | Asylum and Order tracks, Haunts, events and art. Save version 11. |
| Review and fix | **Done** | `611ed90` | Hidden-information, fall accounting and deployment fixes, with animated prints for all six rites. |
| Witness Page | **Done** | Witness Page follow-up | Optional rite pledge for every expedition, with a single roster seal. Save version 12. |
| On `main` | [GitHub release status](https://github.com/DJMbenga1/Stratego/commits/main/) | Merge with `origin/main` | Fast-forward after the merged suite passes. Pages publishes after its CI run. |

---

## 6. How to resume (for any model or person)

1. **Get the code.** `git clone https://github.com/DJMbenga1/Stratego && cd Stratego && git checkout claude/brave-babbage-2mlcuo`. Node 18 or later. `npm test` runs every test (the list is explicit in `package.json`; a new test file must be added there).
2. **Read, in this order:** `CLAUDE.md` (the owner's rules), this file, `docs/SANITY.md` (the design; section 21 "Review" corrects earlier sections and wins where they differ), `HANDOFF.md` (the latest state of everything), then `README.md`.
3. **Find where things stand:** the Status table above, then `git log --oneline -15`. A commit whose message begins "WIP, does not run" is unfinished: continue it (fix what does not run first), do not ship it.
4. **Know the code:** `js/engine.js` rules and views · `js/rules.js` the rule registry · `js/deduce.js` pencil marks · `js/ai.js` and `js/search.js` the horrors · `js/content.js` all data and numbers (`C.SANITY`) · `js/run.js` the descent, rooms, rewards, saves (`Run.VERSION`, `migrate`, `sanitize`) · `js/ui.js` the screens · `js/skin.js` and `js/art-icons.js` the art · `tools/playbot/` the bot. Line numbers in `docs/SANITY.md` refer to an older commit: search for the names instead.
5. **Build the next stage** in section 3, exactly as `docs/SANITY.md` describes it. Keep it small enough to finish: commit after each stage with `npm test` green.
6. **Check it:**
   - `npm test` (all green),
   - `node --check js/*.js` (nothing fails to parse),
   - the browser: open `index.html`, start a descent, play a fight; or headless with Playwright (save a run built in Node with `require('./js/run.js').newRun({seed, start})` to `localStorage['facedown.run']`, reload, click `[data-act="continue"]`), at 1400x1000 and 390x844, with no console errors,
   - the bot: `node tools/playbot/batch.js --mode descent --kind smart --runs 2 --threads 2 --cfg '{"samples":1,"depth":2,"width":3}'` (nothing thrown),
   - `npm run build` (the one-file bundle builds).
7. **Ship it** only when all of that passes: commit on the branch, `git fetch origin main && git merge origin/main` (resolve, rerun tests), push the branch, then `git push origin HEAD:main` (a fast-forward; never force).
8. **Update this file:** the Status table and the Log.

### Notes for a model without this project's tools
- Do one stage per session if context is short; the stages are independent once A is done.
- Never trust a line number from the design; search by name (`grep -n "function sanity" js/run.js`).
- Prefer reading a whole function before changing it; many rules are wrappers registered in `js/rules.js`.
- When unsure about a rule, `docs/SANITY.md` section 21 (Review) and section 19 (decisions) settle it; the owner's words in section 1 above settle anything else.
- If a test fails that you did not touch, check whether `main` moved (another session works on the interface there) before changing it.

---

## 7. Log

- **2 Dec 2026.** Design written and reviewed (`docs/SANITY.md`). Build launched; the weekly usage limit cut it off in stage A, leaving the partial commit `1f2742b` (not on `main`). `HANDOFF.md` on `main` records it. Resumed the same day: stage A continues from `1f2742b`, then B, C, D, the reviews and the fix.
- **2 Dec 2026.** Stage A done as `d01f4b7` (it found the WIP's parse error: `renderHud` had lost its return). Stage B started. Nothing of the sanity pass is on `main` yet; it ships after the review round.

- **2 Dec 2026.** Stage B passed the full test suite, all JavaScript syntax checks, the build, the two-descent smoke, and Chromium at 1400×1000 and 390×844. The room shares the spoils cards’ movement and damp wear. It has a six-frame lectern, distinct card icons, and animations for rerolls, purchases, and readings. Pencil marks remain optional and off by default.

- **2 Dec 2026.** Stage C passed the full suite, syntax checks, the build, two smart smoke descents and zero-console-error Chromium checks at desktop and phone sizes. Lore, bargains and pacts have individual art. The Long Table, Hungry Shelf and Borrowed Hours each have a six-frame portrait, and a renounced pact drops and dims its portrait.

- **2 Dec 2026.** Stage D passed all 48 test files, all JavaScript syntax checks, the one-file build, desktop and phone Chromium checks, and short bot smoke runs for the Grand Army, Asylum and Order. Added Composure, Admission and Relapse, Transference, Immersion, the Tide-Book, Evensong, Haunts and the expedition events. The Locked Ward and the tide have animated engravings. The Unburnt Margin adds a reading per copy at the rite's ordinary price.

- **2 Dec 2026.** The rules and hidden-information review fixed Lidless disclosures and restricted the Cleared Aisle's replanning to the horror view. The regressions and interface review fixed the rout count for immediate risings, protected the last sanity point from chosen rites and the Masonry Lens sights, and kept compulsory positions and admitted identities when restoring a lineup. Added six animated rite engravings and anchored toll, stare and wake effects to their sources. All 48 test files, JavaScript syntax checks, desktop and phone Chromium checks, the one-file build and the two-descent bot smoke passed.

- **2 Dec 2026.** Merged the finished pass with `origin/main` at `ee4238a`. The merge kept the completed plan and brought the top of the handoff up to date. The merge commit is the release candidate for the final test run and fast-forward.

- **2 Dec 2026.** Added the Witness Page to the first rite shelf for every expedition. Buying outright remains an option. A pledge settles after the next fight and uses one wax seal on the witness's army chip and the result's existing sanity line. Passed all 48 test files, JavaScript syntax checks, desktop and phone Chromium walkthroughs, two smoke descents with zero illegal moves, and the one-file build.
