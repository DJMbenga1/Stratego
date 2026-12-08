# Faction content: a guide for building more

For future sessions. `docs/EXPEDITIONS.md` says what each expedition is now. This file says how to add content that belongs to one expedition (relics, pieces, abilities, unlocks, events, rest-site and trader options, variants), and holds a bank of ideas for each. Nothing here is built unless `EXPEDITIONS.md` or `HANDOFF.md` says so. Ask the owner before building a large idea; the owner chooses.

## 1. Principles (from the owner, 2 December 2026)

1. **Each expedition owns a part of the game, and its content deepens that part.** Grand Army: command, fight resolution, careers. Dig: the ground and treasure. Burglars: faces, money, position. Order: death and change. Kennel: numbers and the low ranks. Asylum: denial, control and sanity. Works: heavy engines and upgrades. Watch: the ground held with traps, and the Volume they guard.
2. **Don't stamp one mechanic on every faction.** "Fights one rank higher" existed twice (Underdogs, Backstab's two ranks), and the base game's supported attack made a third, so the Kennel traded Underdogs for Scent (docs/EXPEDITION_AUDIT.md); a third copy makes the factions blur. Before adding a mechanic, check the table in section 3 for its kind. A new kind is better than a new number.
3. **Not every faction needs something in every category.** The Burglars needed almost nothing; adding to them for symmetry was wrong. Leave a faction alone when its part of the game is already full.
4. **Content should change what the player wants to field or how the player sets up**, not only add power: the Works wants few 6s and 7s, the Kennel many 1s and 2s, the Order wants pieces to fall.
5. **Rules text is short and rules-only.** No "works well with", no playstyle blurbs, no lore beyond the one flavor line on the wheel (`STARTS[id].short`). A card or doctrine line should fit on one or two lines.
6. **The standing rules hold** (CLAUDE.md): learn mainly by attacking; reveals are power-ups with their own limits; no caps on what you own; once-a-fight actions keep their count, and any other limit is a price per use; pieces go by their role; boards 7×7, two rows deep.
7. **Honesty.** Nothing may make either side's pencil marks lie. A rule that hides information is fine; one that would let Deduce rule out a true type is a bug. Add the faction to the never-misleading fights in `test/expeditions.test.js` whenever its rules change.
8. **The horrors never hold expedition content.** Masters have doctrines of their own (`C.BOSSES`), and a master may answer an expedition (see 4.8), but no expedition rule is given to them.

## 2. The levers, and where they live

| Lever | How | Where |
| --- | --- | --- |
| **Doctrine rule** (always on in fights) | an engine mod in `STARTS[id].mods`; a rule in `js/rules.js` (`defineRule` with `mod`), or a check in `engine.js` (movement in `movesFor`, combat in `decide`/`fightOpts`) | `MOD_DEFAULTS` in `engine.js` lists every mod with a comment |
| **Signature or extra action** | `defineAction` (kinds: `free`, `turn`, `deploy`); its key; the generic picker in `ui.js` (`SIGS`, targets `{by, at}`, `{by, r, c}`, `{r, c}` or an id) | `js/rules.js` (end of file), `ui.js` (`sigClick`) |
| **Placement choice** | a `deploy` action (Orders of the day, Laying the walls, the Runner’s Field Notes, the Masonry Lens) | `ui.js` deploy buttons (`deployBtns`) |
| **Track** (grows in a run) | flags in `STARTS[id].run`, read through `effects(run).run` | `js/run.js` (`endFight`, `afterReward`, `newcomer`, `unitOffers`, `hostFor`) |
| **Faction-only ability** (hidden from the horrors until a fight shows it) | a `QUIRKS` entry with `only: '<id>'`, never in `EARNABLE`; given by the faction's own path (the Binding's tide-marks, the Workshop's Boiler); engine support by quirk id; declares how its copies stack (`stack`, docs/STACKING.md 13: the tide-marks add or rise by level, the Boiler is one rung) and reads counts through `Engine.quirkN` or `aN`/`dN` in `decide` | `js/content.js` `QUIRKS`; engine checks `hasQuirk`, the counts, or `aq`/`dq` in `decide` for a switch |
| **Faction relic** | a `RELICS` entry with `party: '<id>'` (only that expedition is offered it: `relicOpen` in `run.js`); its `mods`/`run`; text, icon, rarity, price, tags | `js/content.js` `RELICS`; the Hobnailed Boots and the False-Bottomed Valise are the examples; it declares `stack` and its rules read counts through `Engine.copies` (docs/STACKING.md 13), and `test/stack.test.js` checks it |
| **Faction piece** (a "unit") | every rank keeps its Stratego role, so a faction piece is a role with fixed abilities, offered only to that faction: a specialist slot at the trader, a reward lane card, a litter, a rest-site option. New art goes in `tools/port-wrenhaven.js` compositions (`pp_<party>_<type>`) | `run.js` `gifted`, `openShop`, `unitOffers`; art pipeline in HANDOFF.md |
| **Rest-site option** | a camp card and its modal (the Binding, the Workshop, Scrap, Litters) | `ui.js` `renderCamp`, `modal.kind`; `run.js` functions with a `...Why` |
| **Trader option** | `openShop` (the fence's stolen relic), the shop screen | `run.js` `openShop`, `buy`; `ui.js` `renderShop` |
| **Event** | `C.EVENTS` with a condition on `run.startId` | `js/content.js` `EVENTS` |
| **Unlock** | `STARTS[id].unlock` (`{ floor }`, `{ win }`); `meta` in `ui.js` (`partyOpen`); Terrors per expedition are planned in `docs/TERRORS.md` | `ui.js` `partyOpen`, `meta` |
| **Field size and starting army** | `STARTS[id].cap`, `units` (keep the starting weight 25 to 27: `test/army.test.js`) | `js/content.js` |

Every new rule or action needs: a `RULE_NAMES` entry, a `FIRED` line (one sentence, what happened), a `RULE_ICON`, a `clashBy` line if it decides a fight, the expedition's doctrine/signature/track text if it is always on, a test, and the never-misleading fights if it touches movement, faces or facts.

## 3. Kinds already used (check before adding)

| Kind | Used by |
| --- | --- |
| Wins ties | Formation (GA), the pack (Kennel), Hold the line (GA order), Barnacled (Order mark), Steady and Rallying (any) |
| Fights N ranks higher | Backstab +2 (Burglars); the Lead Curse Tablet's -1 on a horror (Dig artefact); Underdogs +1 (an engine rule no expedition holds since 8 Dec 2026) |
| Draw back instead of losing | Steel (GA), the seer, Wary, the Lantern and others |
| Extra or bonus moves | Forward! (GA), full steam's roll-on (Works), the Fallen Officer’s Sword |
| Moving pieces without a move | the Shaft (Dig), the Whistle (Kennel) |
| Freezing horrors | the Restraint (Asylum), Held down (Asylum), morale's falter: no attack for a turn (GA) |
| Private knowledge | the Jemmy (Burglars), Case files (Asylum), Scent: the traps in a file, as the fight begins (Kennel), the Smoked Mirror: the Volume's row (Dig artefact) |
| Hiding information | disguises and Sleight (Burglars), Unreadable (Asylum) |
| Changing the ground | tunnels, Pick and shovel, laying the walls (Dig), Engineer's Kit (relic) |
| Bringing pieces back | Raise and Offerings (Order), Overhaul (Works), Drowned (Order mark), the kennel's reserve (Kennel) |
| Pieces for one fight | the cache: hidden Bell Snares for salvage held (Watch); the Borrowed Regiment and the Dark Assembly (any) |
| Guarding the Volume | the strongroom: two shown traps beside it (Watch); the Volume's guard (Watch) |
| Showing pieces of both sides | the Miner's Lamp: a shown bearer lights pieces that end a move near it (Dig artefact) |
| Combining pieces | the Hymn and the Binding (Order) |
| Converting horrors | Committal (Asylum) |
| Destroying without a fight | the Mob (Kennel) |
| Charging up over time | steam (Works) |
| Pre-fight command choice | Orders of the day (GA) |
| Economy | the take and the fence (Burglars), parts and scrap (Works), finds and artefacts (Dig) |
| Growing the army | litters and the pack follows, the Whelping Box and the Rat-Pit (Kennel), Veterans (GA) |
| Teaching between pieces | Mentioned in dispatches (GA) |
| The occult for machines | Possession: a machine takes a mutation for parts and sanity (Works) |
| Sanity as a weapon | Seize (Asylum): under half sanity, once a fight, take one horror's move |
| Corpse-flood | the Order, at or above half sanity: flood on the empty square, one charge; it spreads while Lucid |
| Buying a piece for the fight | the Burglars: 40 silver, hidden, gone after the fight; twice at 100 |
| Stacking a square | the Kennel, at 12 dogs (three) and 16 (five): an attack kills only the top |
| Remembered ranks | the Grand Army: the second veteran kill of a kind starts that kind face up next fight |
| A burrow between two walls | the Dig: a 3 cuts a mouth in shelving or in the stone around the board, then a second; either side may step through |
| A coupled train | the Works, at four engines: the front's one step along the line pulls the cars |

Still unused, and open to whoever fits: **trading information with the horrors** (giving something away to learn something), **timing and the turn limit**, **the Volume itself** (moving it, guarding it, decoys), **the map** (route choices, rooms only one expedition can enter), **the horrors' setup** (forcing or reading it), **morale** (pieces that falter or rally).

## 4. Idea bank by expedition

Each idea is marked **S** (supplements the playstyle) or **C** (changes or branches it). Numbers are first guesses.

### 4.1 Grand Army: command, careers
- **Relic, S: Regimental Colours.** While your Color Bearer (martyr) stands, your Hold the line also covers pieces that have moved once.
- **Relic, S: Field Telegraph.** You may change your order of the day once a fight, as a free action; the new order shows at once.
- **Relic, C: The Old Guard.** Pieces with 5+ kills can't be chosen as targets of the horrors' reveals (the Vigil, the Follower, the Eye); the rest are revealed more often.
- **Unit, S: the Sergeant** (a 4 with Rallying fixed), offered only at the GA trader once a piece has 5 kills.
- **New orders** (each a new kind, not "+rank"): **Dig in** (your traps may be placed one row further forward), **Skirmish** (your runners may stop and draw back after any move once a fight), **Volley** (once, two adjacent pieces attack the same horror; the second fights only if the first lost).
- **Unlock, C: the Colour Party variant** (after a win with the GA): starts with two 5s, no 7, and orders change each fight on their own (dealt, not chosen).
- **Career, S:** a piece with 8 kills may be **mentioned in dispatches** at a rest site: it gains a title, and its kills teach the piece beside it (a Veteran mentoring a recruit).

### 4.2 Dig: the ground, treasure
- **Relic, S: Surveyor's Chain.** You see which walls hide finds, but they hold one fewer.
- **Relic, C: Blasting Powder.** Pick and shovel may clear a whole line of two squares; the 3 is lost if it digs next to a horror (cave-in).
- **Relic, S: Shoring Timbers.** Laying the walls may also add one new wall (from nothing) in the middle rows.
- **Unit, S: the Surveyor** (a 3 that may dig out shelving without being revealed, once a fight).
- **Find table, C:** finds dug in a fight deal from a table of Dig-only relics ("artefacts": old, odd rules, each with a price: a mirror that shows the Volume's row but costs 6 sanity, a lamp that lights two squares around one piece for a fight).
- **Map, C:** a "dig site" room only the Dig sees on the map: a fight on a board that is almost all shelving, with four finds.
- **Unlock, C: the Excavation variant**: no Shaft, but the Dig chooses the board's layout from all three for every fight.

### 4.3 Burglars: faces, money, position (go lightly)
- **Relic, S: Skeleton Keys.** The Jemmy may be used twice a fight; the second costs 15 silver.
- **Relic, S: A Fence in Every Town.** The stolen relic is always legendary when one is left, at twice its price.
- **Relic, C: The Long Con.** Your disguises are free and never broken by moving, but a piece that fights in disguise and loses costs 10 silver.
- **Unit, S: the Second-storey Man** (a 1 with Light-footed fixed, which backstabs at three ranks higher, only at the Burglars' trader).
- **Economy, C:** **bribes** at the trader: pay silver to know one master's ordeal or wake in advance.
- Leave the fight rules alone unless the owner asks; the Burglars are full.

### 4.4 Order: death and change
- **More tide-marks** (each with a price; the Binding draws from them): **Choral** (your pieces beside it win ties; it can't move unless one of yours fell last turn), **Salt-eaten** (a 1 can't destroy it; it can't be raised), **Twice-born** (it starts each fight on your back row, never set up).
- **Relic, S: The Undertow.** Raise costs 4 sanity instead of 6, but a raised piece starts face up.
- **Relic, C: Communion Cup.** The Hymn may be used twice a fight, but the fused piece is lost for good if it falls.
- **Rite, S:** spend 3 rites at a rest site to remove a tide-mark you regret.
- **Unit, C: the Drowned Congregation** (rest site, once a descent): three Offerings (martyrs) join, all marked Drowned.
- **Unlock, C: the Hollow Choir variant:** no Raise; every piece that falls rises once, face up, at the end of its next turn.

### 4.5 Kennel: numbers
- **Relic, S: Ratting Contest.** Each horror the Mob drags down pays 5 silver.
- **Relic, C: Kennel Master's Horn.** The Whistle may move every 1 and 2, dog or not.
- **Relic, S: Bloodline Book.** Litters may whelp a Mad Dog (martyr) instead of a Terrier.
- **Unit, S: the Lurcher** (a 2 that steps two and runs like a runner only toward a horror), from litters only.
- **Breeding, C:** at a rest site, choose the litter's ability from two (a bred line), at the cost of the night.
- **Unlock, C: the Rat Pit variant:** fields 24 (with a deeper kennel) but no piece above 4.
- Keep away from "+rank": the base game's supported attack has it, and the Kennel gave up Underdogs for Scent (built 8 Dec 2026), with the Whelping Box and the Rat-Pit, its events that pay in litters.
- **Relic, S: Bloodhound's Collar.** Scent reaches one file further each side of a front-row dog.

### 4.6 Asylum: denial, control, sanity
- **Sanity as a weapon (an unused kind):** **Contagion**: when your sanity is under half, horrors beside your pieces lose their draw-backs (the seer's, Wary, a master's shared ones).
- **Relic, S: Strait Waistcoats.** The Restraint holds for four turns, and Committal needs four.
- **Relic, C: The Ward Round.** Each fight, the first horror that attacks one of your pieces and loses is committed at once (no Restraint needed); Restraint is gone.
- **Unit, S: the Orderly** (a 4 that counts as two pieces for Held down).
- **Committed horrors, C:** a horror committed in a fight may be **kept** at a rest site for 10 sanity: it joins the roster as a piece of your army of the same rank (the Asylum's own way to grow).
- **Unlock, C: the Bedlam variant:** no Unreadable; instead the horrors see your pieces' types wrong (each is shown as a random type until it fights). Check honesty: this hides, it must never lie to your own marks.

### 4.7 Works: engines and upgrades
- Built 8 Dec 2026: **Possession** (a fitting: 3 parts and 6 sanity, a machine takes a mutation, chosen by the dark) and **steam for every action** (`steamActs`).
- **More fittings** (Works only): **Governor** (an engine that waits builds 2 steam a turn), **Ram** (at full steam it also clears traps it attacks), **Plate glass** (it can't be revealed except by a fight).
- **Relic, S: Pressure Gauge.** Your engines start each fight with 1 steam.
- **Relic, C: Coupling Rods.** Two of your engines side by side move together, as one move.
- **Unit, S: the Traction Engine** (a 5 with Boiler fitted, at the Works' trader only).
- **Economy, S:** at the trader, sell parts for silver, or buy them (an exchange rate per floor).
- **Unlock, C: the Foundry variant:** fields 7, all engines; steam builds twice as fast.

### 4.9 Wrenhaven Watch

Portable traps, vaulting attacks, Draw the Wire, and Trapworks refits are live. **The Watch Locker** and **The Last Gate** give the Watch its own encounters and two more ways to manage salvage. The strongroom (the Volume between two shown traps) and the cache (hidden Bell Snares for the salvage held) were built 8 Dec 2026. See [Watch rules](WATCH.md).

- **Relic, S: the Sexton's Keys.** The strongroom needs one shown trap, not two, while the Lullaby has not moved.
- **Event, C: the Flooded Strongroom.** Spend salvage for a Drop Grate that starts shown beside your Lullaby.
- **Unit, S: the Lamplighter** (a 3 that may stand on a trap of yours, from the Last Gate only).

### 4.8 Across expeditions
- **Masters that answer an expedition:** a master with a twist aimed at one faction's strength (one that breaks walls the Dig laid, one that frees strapped horrors, one that drowns the Kennel's reserve). Offered only to that expedition, from Terror 2 up (docs/TERRORS.md).
- **Expedition events:** each expedition gets two or three events in `C.EVENTS` that only it sees, with choices that pay in its own currency (parts, rites, finds, silver, litters).
- **Achievements as unlocks:** win with the Kennel fielding 18+, win with the Works fielding 7 or fewer, commit a master's piece with the Asylum. Each opens a variant, a relic for the pool, or a cosmetic.

## 5. How to build one (checklist)
1. Write the rule in one or two short lines first, as the player will read it.
2. Pick the lever (section 2) and check the kinds (section 3).
3. Engine or rules first, with unit tests in `test/expeditions.test.js` (use `hand()` for boards set by hand).
4. Run side (`run.js`) with a `...Why` for every choice that can be refused.
5. Text: `RULE_NAMES`, `FIRED`, `RULE_ICON`, `clashBy`, the expedition's doctrine, signature or track line, How to play if it is a new screen.
6. UI: the generic picker for actions, a camp card or trader section for run options; check with Playwright screenshots (HANDOFF.md).
7. Add the rule to the never-misleading fights (`playExpedition`), run `npm test`, update `EXPEDITIONS.md`, `README.md` and `HANDOFF.md`, push to the branch and `main`.
