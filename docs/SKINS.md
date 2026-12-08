# Skins

Owner, 8 Dec 2026: "add more unique skins for factions as rewards for doing things. I want them all unlocked for me. Make them interesting, like a player should want to get these skins. Also make 1 or 2 alternative skins for horror as rewards as well, like winning 25 runs."

A skin repaints an expedition's figures, or the horrors', in another matter. It changes how the pieces look and nothing else: no rule, no number, no rank badge. Each skin is an accession of the Register (`docs/ACCESSIONS.md`), sealed until its deed is done once, in any descent, won or lost; `ALL_ACCESSIONS_OPEN` (js/ui.js) opens every one for the owner.

## 1. How it works

- **Painters** (`js/skins.js`, `FD.LOOKS`): each skin is a function over a figure's pixels, `paint({ w, h, px, outline }, frame, name)`, returning new pixels the same size. It reads the figure's own light (darkest ink to brightest highlight), its edges (lit from the top left, as the interface is) and fixed noise of each pixel's place, so the same figure always paints the same. A skin that moves (`moves: true`) has a second frame on every figure, even one drawn with one.
- **The renderer** (`js/sprites.js`): a sprite named `name~skin` (and `name~skin@2`) is the figure painted by that skin. Any figure of the art takes any skin; nothing is drawn by hand twice.
- **Choosing**: an expedition's skin on the wheel (Skin, key K: each open skin in turn, then Plain), kept in `meta.skinPick[party]`; the horrors' in Settings (The horrors' skin), kept in `settings.horrorSkin`. `spr()` in js/ui.js paints `pp_<party>_*` and `e_*` figures by what is chosen and open.
- **The Register** shows each skin worn by two figures, even sealed: the look is the reason to want it.

## 2. Honesty

A skin is chosen for a side, never a piece, and paints from the pixels alone. Every hidden horror is drawn from the one face-down tile (`e_hidden`), so under any skin two hidden horrors still look alike, and a revealed one shows only what it would show plain (`test/skins.test.js`).

## 3. The skins and their deeds

An expedition's deed is done with that expedition (`d['party:<id>']`, set by `Run.metaAfterEnd`); the horrors' over every descent (`meta.slain`, `meta.wins`).

| Skin | Worn by | The look | Deed | Kept as |
|---|---|---|---|---|
| The Bronze Memorial | Grand Army | Cast bronze, verdigris in the recesses, bright where touched | One soldier destroys 12 horrors in one descent | `killsOne` (most kills of one piece) |
| The Ghost Regiment | Grand Army | Pale blue, seen-through, shimmering (moves) | Slay a master in a fight in which five of yours fell | `fiveFellMaster` |
| The Terracotta Host | Dig | Fired clay, cracks, old paint in the deepest lines | Dig out 10 finds in one descent | `dug` (won fights' `f.dug`) |
| Sealed in Amber | Dig | A dark shape inside a drop of amber, a travelling glint (moves) | Slay a master without one of yours falling | `cleanMaster` |
| The Shadow Play | Burglars | Cut-paper silhouette with a gold rim of lamplight | Slay a master with five of yours never seen | `unseenMaster` |
| The Engraver's Plate | Burglars | Banknote engraving in green ink, hatched by tone | Hold 500 silver at once | `silverHeld` (`Run.silver`) |
| The Drowned | Order | Sea-green, barnacled, wet on top, dripping (moves) | Raise 10 of the fallen in one descent | `raised` (pieces with `raisedBy`) |
| The Chapel Window | Order | Stained glass: jewel panes leaded, the figure's light kept | Read 12 rites in one descent | `ritesRead` (`f.ritesUsed`) |
| The Plague Year | Kennel | Sallow, swollen sores, flies (moves) | Own 30 pieces at once | `armyMax` |
| The Taxidermist's Case | Kennel | Sepia, sewn up the middle with pale thread | Destroy 40 horrors in one descent | `killsDescent` (`run.stats.kills`) |
| The Inkblot Test | Asylum | Black ink folded on itself on a pale card, another fold each frame (moves) | Slay a master while Shaken | `shakenMaster` |
| The Porcelain Ward | Asylum | White glaze, delft blue, one crack across | Admit four horrors to your army in one descent | `admitted` |
| The Blueprint | Works | White line on ruled blue | Earn 30 parts in one descent | `partsEarned` |
| The Pour | Works | Black crust over glowing seams, sparks (moves) | Fit a Walking Engine | `walkingEngine` (the rank fitting to 7) |
| Gaslight | Watch | Lit by one lamp from the left, the rest in the dark | Let your traps destroy 5 horrors in one fight you win | `trapKills` |
| The Silver Print | Watch | Grey photograph, grain and a scratch flickering (moves) | Hold 12 salvage at once | `salvageHeld` |
| The Pale Congregation | the horrors | Bone and ash, every one alike | Slay all twelve masters, over any number of descents | `meta.slain` → `mastersEver` |
| The Ink Below | the horrors | Living ink with a red sheen on its edges, dripping (moves) | Come back up 25 times | `meta.wins` → `winsEver` |

## 4. Adding a skin

1. A painter in `js/skins.js` (`look(id, paint, moves)`), built from the toolkit there; check it over every figure of its side with a preview sheet (all eleven figures, both frames) and on the board.
2. An entry in `C.SKINS` (js/content.js): `short`, `name`, `party`, `text` (what it looks like, one line of Wrenhaven), `deed` (a goal, never advice) and `done(d)`. The accession `skin:<id>` follows from it.
3. Where the deed needs a count the descent does not keep, a `Run.deed` or `Run.deedMax` where it happens.
4. `test/skins.test.js` counts the skins; add the new one's case to its deed table.
