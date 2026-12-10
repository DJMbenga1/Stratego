# Stacking: relics and abilities without limit, and the two doublers

> Since the relic audit (10 Dec 2026, docs/RELIC_AUDIT.md) many relics this page names are retired or merged into another (the Planchette and the Annotated Catalogue into the Bull’s-eye Lantern, the Hand Mirror into the Masonry Lens, St. Wren’s Candle Stubs and the Coal-Hole Cover retired...); the audit page lists each one's fate. The stacking rules stand as written.

> Copied into the repository on 2 December 2026 (the design's working files are kept in `docs/design-support/`: `ai-fast6.js`, `hsearch.js`, `bsearch.js`, `audit-ai2.js`, `audit-harness.js`, `STACKING-ARCH.md`, `modreads.txt`; line numbers refer to the commit named here, not to today's code).

The final design for the owner's decision of 2 December 2026. This copy (`stack/STACKING.md`) is the reviewed one: the skeptic's review (section 16) changed it in place, and the original at `design/STACKING.md` is left as it was. It is built on the architecture in `stack/ARCH.md` and the item team's per-item specifications, read against the frozen copy at commit 1e211bd (mid pass 6). Line numbers are that copy's. Where this document and ARCH.md differ, this document stands; section 9 lists every place where it changed an item's specification and why.

---

## 1. The decision, and what it asks

> "I think we should let relics and abilities be taken an unlimited number of times with additive/multiplicative effects. The same relic or the same ability on the same unit should decrease their chance of showing up but not by a lot. Then we should add two rare relics: one that double all your relics and one that doubles all your pieces abilities"

Four goals, in his words:
1. **"Taken an unlimited number of times."** Any relic, provision or Standing Order may be held any number of times. Any piece may learn any ability any number of times. Nothing refuses a copy because one is held.
2. **"Additive/multiplicative effects."** Every copy does something more, by a rule printed on its card (section 2).
3. **"Decrease their chance of showing up but not by a lot."** Each copy held lowers that item's offer weight by a fifth (`STACK_FADE = 0.8`). For an ability, only copies on the same piece count (section 4).
4. **"Two rare relics."** The Twin Glass doubles every other relic. The Copying Press doubles every ability on your pieces (section 5).

It sits inside the standing rules (CLAUDE.md):
- **No caps.** Players may break a fight. They may not break the game: no loop, no soft-lock, no leak of a hidden fact.
- **The horrors never cheat.** Every count is a public relic count or a fact already public. A hidden piece's ability copies stay off the other side's view until a fight reveals it, as one copy does today.
- **Learn mainly by attacking.** Stacked reveal relics keep their price per use. Copies buy more uses or free uses, never a cheaper use.
- **Kept limits.** Once a fight and the 13-piece field cap stay. A copy of a once-a-fight relic or ability adds one more use: that is the owner's own exception ("taken an unlimited number of times"). The three-moves-a-turn limit is the one kept limit that some items reach past. That waits on his word (section 15, question 7).

**The invariant.** With one copy of everything and no doubler, every fight and every screen is exactly what it is today, with no exception. Offers change on purpose, since held items are now offered. Only the draw tests' fixed-seed expectations move.

---

## 2. One style for every item

Every item's n-copy rule is one of six shapes. The shape follows from what the item does, not from taste:

| Shape | When | How copies work | Examples |
|---|---|---|---|
| **Count** (additive) | the item gives uses, charges, steps, picks, silver or sanity | n copies give n times the one-copy amount | The Informer’s Letters n uses, Wary n draw-backs, Creeping n steps, Stipend +12n |
| **Free uses within a price** (additive) | the item has a price per use | n copies make the first n uses free. The price of each later use never changes | Bull's-eye Lantern |
| **Reach** (additive, max = the board) | the item works within a distance | the distance grows by one square a copy, up to the 8x8 board's limit | The Last Telegram radius n, Soft Shoes span 1+n, the Thimblerigger’s Cups reach 1+n |
| **Ladder** (a stronger form, declared max) | the item is an on/off rule | each copy turns on the next rung. The card names the last rung, and past it another copy is not offered | St. Wren’s Candle Stubs, Catalogue, Planchette, Hand Mirror, Shade, Marked, the Gatling Crank |
| **Level** (a contest, additive) | the item beats or resists another rule | the copies are a level, set against the other side's level | ties, clearing traps against barbs, strikes against Ironclad, revenge against resistance |
| **Factor** (multiplicative) | the item scales others | each copy multiplies | the Twin Glass, the Copying Press, the offer fade 0.8^k, the Witch Bottle's price x1.5 |

Five rules hold across the shapes:
- **Copies of one source add. Different sources do not.** The higher claim wins (section 7.1). That keeps every one-copy result as today.
- **A price per use is never lowered by copies.** A copy buys free uses (the Lantern) or more uses (the Missing Courier’s Dispatch, the Masonry Lens), each at its printed price. Smelling Salts is not an exception: its whole effect is a discount on ordinary sightings, and it never touches a priced reveal.
- **Every n-copy rule reads the effective count.** For a relic, that is copies held times the Twin Glass factor. For an ability, it is copies on the piece times the Copying Press factor, except for curses. Offers and host strength read held copies only.
- **Counts saturate where nothing more could happen** (section 3.4). That bounds storage. It never limits play.
- **A copy that would change nothing is not offered** (weight 0). This generalises today's rule that Light-footed is never offered to a Fleet piece.
- **A count changes what one firing does, never how often a rule fires** (the review adds this). The engine fires each rule at most once an event for each side (once for each piece for an ability: the scope's key set, engine.js:345), and only at event depth 0 and 1 (`defineRule` refuses depth 2; a firing cut at depth 2 is reported). So the Draft Wheel x5 raises up to five pieces in its one firing, and the Missing Courier’s Dispatch x3 readies three sights in its one firing; neither fires again because of its own effects (`fx.enter` emits no `killed`; a reveal emits `revealed` one level deeper, and a firing two levels deep is cut). No count can make a chain of firings longer, so no count can loop.

---

## 3. Data, counts and the engine

### 3.1 Lists with repeats
- `run.relics` stays a list, and repeats are allowed: `['pallid_mask', 'lantern', 'lantern', 'twin_glass']`. `C.relicEffects` (content.js:400-410) already walks it and sums numbers. Verified in Node: `['funds','funds']` gives `silverPerWin: 24`. The roughly 30 `indexOf(id) >= 0` reads that mean "held" stay correct.
- `u.quirks` stays a list, and repeats are allowed: `['steady','steady','wary']`. `hasQuirk` still means "holds at least one". `Engine.trade` swaps the array whole and `viewFor` copies it.
- The save shape does not change. `sanitize` keeps repeats.

New helpers:
```js
// content.js (exported; Run wraps the first four)
relicCounts(ids)       // { id: n }, in the order first taken
relicCount(ids, id)    // copies held
relicMult(ids)         // F = min(MANY, 2^(Twin Glasses held))
effCount(ids, id)      // n x F, or n for the Twin Glass itself
// engine.js
copies(m, k)           // true reads 1; a number reads itself (min MANY); else 0
quirkCount(p, q)       // copies on the piece
quirkN(s, p, q)        // quirkCount x abilityMult(s.mods[p.owner]), except a curse; saturated
```

**`giveRelic`** (run.js:203-207) always pushes a copy. For Standing Orders, a copy of the order you hold adds a copy, and a different order removes every copy of the old one. **Removal** always splices out one copy, never a filter. The one removal site today, the Witch Bottle at run.js:1171, filters out every copy. That is a bug once copies exist.

### 3.2 `relicEffects` counts and doubles
- Each relic's `mods` and `run` values are added `n_eff` times, where `n_eff = held x F` (or `held` for the Glass).
- A boolean `true` is added as a count, so a flag becomes 1, 2, 3 and so on.
- Arrays and objects are set, as today.
- The party doctrine is added once and never doubled.
- The function writes `mods.relicMult = F` and `mods.abilityMult = min(MANY, 2^copyingPress)`, both public.
- Every number is clamped to `MANY`.

The relic records' mods become numbers (`lanternBack: 1`), so that each record says what it means. One key stays a flag at any count: `maskDebt` (The Plaster Mask). It is declared in `stack.flags`.

`MOD_DEFAULTS` (engine.js:83-128): every relic key that defaults to `false` defaults to `0`. Pass 2 left nine keys out of the table: `transmission, tripwire, capturedOrders, prod, softShoes, pincer, forcedMarch, conscription, vengeance`. They are added at 0, with `relicMult: 1, abilityMult: 1`, and the planned keys `fortify, saltCircle, walkingWards, pinningFire, breakthrough, chain, armyWithdraw`.

These stay flags, because each is a doctrine or a switch and never a relic count: `maskDebt, captainTies, warlordTies, tomeWarded, sapperWithdraw, formation, tunnel, masksHold, unreadable, engineFive, shaken, eyesTurned, pack`.

### 3.3 Reads
`stack/modreads.txt` lists all 195 reads of the 29 relic keys.
- **Truthiness gates** (`if (m.x)`, `held: m => !!m.x`) stay as they are.
- **Five flag-shaped use counts** change to `uses: m => Engine.copies(m, k)`: counterintel, coveredPit, elasticDefense and survey (rules.js:576, 627, 664, 739). The fifth, Steel (rules.js:1049), stays `m.steel ? 1 : 0`, because Steel is Nerve's and not a relic.
- **Reads that become a count** are each changed as their row in section 8 says.
- **Masters' doctrines** authored `true` (the Mourner's `tiesWin`, the Vigil's `assassinKillsCaptain`) read as 1 through `copies`.
- **`doctrineGives`'** JSON compare (run.js:216) goes. A doctrine now counts as one held copy in the offer fade.

### 3.4 Saturation (a storage bound, not a cap)
- **`Engine.MANY = 2^20`** bounds every multiplier and effective count. Powers of two below it stay exact.
- **`Engine.fightBound(s, side) = s.maxTurns x maxMoves(s, side)`** bounds anything spent within one fight: `fillUses`, the per-source entries in `withdrawSources`, `moveOnce`, barbs and memo charges. A side cannot spend more than it has moves. `maxMoves` is itself bounded (7.8: never more than 3 plus the side's living pieces), so `fightBound` stays near 60 x 19 and never reaches 60 x 2^20.
- **`Engine.chainBound(s, side) = rows x cols + the other side's living pieces`** bounds a counted chain of extra moves in one turn (7.8): 64 squares to stand on and every piece to attack. Past it a chain could only walk back over squares it has stood on.
- **Arithmetic.** Every factor is computed as `2 ** Math.min(20, k)` and every product is clamped before it is multiplied again, so nothing reaches `Infinity`. (`Infinity x 0` is `NaN`, which would read as false in every gate and silently switch a relic off.)
- **`withdrawFrom`** keeps its one-entry-per-draw-back shape (the rescue shifts it), so it is the array `fightBound` protects. At most about 1140 entries a piece; a run-length form (`[[id, n]]`) is allowed if the speed test asks for it.
- **Reach** is clamped to the board's diameter, `rows + cols - 2` (14), before it is written into event data. So the report says "within 14 squares", never "within 1048576".

Two reasons make this necessary:
- `withdrawSources` pushes one array entry per draw-back.
- `JSON.stringify(Infinity)` is `null`, so a stored Infinity would reload as 0.

CLAUDE.md gets one sentence: "Counts saturate where nothing more could happen."

### 3.5 Saves: version 6
- `VERSION = 6`, and `MIN_VERSION` stays 4. `migrate` becomes a chain, each step guarded by the version it reads: `if (v < 5) migrate5(run); if (v < 6) migrate6(run);`. Today's `migrate` (run.js:116) runs unguarded for every version below `VERSION`; renamed `migrate5`, it must run for version 4 only, or a v5 save would have its lineup re-read from a mid-fight board.
- `migrate6` sets `bottlesBought = (bottleBroken ? 1 : 0) + copies of 'witch_bottle' in run.relics` (a v5 save may hold a bottle not yet broken, and the price of the next one must count it) and `bottleWear = 0`, then deletes `bottleBroken`. Both fields are optional, made on first use.
- It converts the memo shapes that change, in place:
  - `turnedEye.closed: [[r, c], ...]` (arrays, rules.js:864) becomes `seen: {'r,c': 1}` (keyed `r + ',' + c`): one sight, which at one copy is the Eye's whole count, so an Eye closed in the old save stays closed;
  - `coveredPit: {id, on}` becomes `{ids: [id], on}`;
  - each `lastDispatch.list[i]` gains `left: 1`.
- Each reader also accepts the old shape (`m.ids || [m.id]`), so a world the bot sampled from an old save cannot throw.
- Old boolean mods in a fight saved mid-battle read as 1.

### 3.6 Combat stays fast
`decide` (engine.js:985-1025) runs millions of times in the AI's search, so it must not count arrays. `fightOpts` (engine.js:1074-1085) computes everything it needs once per attack:
- `attN` and `defN`: the `quirkN` of each ability `decide` reads;
- `attTie` and `defTie`: the tie scores of section 7.1;
- `attClear`: the clearing level of section 7.2;
- `defBarbs`: the barbs left on a defending trap.

`steadyOf` already builds the positional sources in that same pass. When a test calls `outcome()` with bare quirk arrays, it falls back to counting the arrays, so the old tests run unchanged.

### 3.7 Movement, Deduce, AI, views
- `defineRule` accepts `moves.span` as a function `m => n` (engine.js:252). `stepReach` and `farTypes` evaluate it with the side's mods.
- Deduce gets `opts.moveMay: ['mine']` for a side whose public mods let traps move: The Pedlar’s Barrow, the Gull Row Wards, or Creeping copies seen. With it, a moved piece may still be a trap (deduce.js:63, 86-87). This is ROGUELIKE.md 5 entry 11's open "Fix".
- **The Pedlar’s Barrow x2 and up also moves traps far** (a line of up to n squares), which sets `movedFar`. `moveMay` alone would still rule a trap out by the far test (`farOk`, deduce.js:63). So `Engine.farTypes(mods)` also returns `{ mine: n }` for a side with Chalk at n of 2 or more, the same public span the Soft Shoes 1s get. The review adds this; without it the sweep's never-misleading check would pass (Deduce's movement guesses are not facts) while the horrors' notes said, wrongly, that a walked trap is a runner. At one copy (one square at a time) nothing changes.
- **Extra disguises from Two-faced and Decoy copies are private, and that is safe.** Deduce never bounds false faces by the mask count: it doubts start faces by relaxation tier (deduce.js:66). So a larger free count cannot make the horrors' notes false. `freeMasks(s, side)` is computed from the side's living pieces when `canMask` and `masksOwed` ask; it is never written into `s.mods`, which both views copy whole (`copyMods`, engine.js:1502).
- **What the horrors could infer, and do not read.** Under the Plaster Mask, the pieces shown in payment are public, and so are the faces seen at the start and the `masks` count. From them anyone can work out the sum of the free faces (Two-faced pieces, the Wreckers’ False Light traps and now the extra free disguises), never which piece gives them. That is true at one copy today. Neither Deduce nor the AI uses it, and it is a sum of public facts, not hidden state.
- The AI reads the other side's counts through `Engine.*` helpers that take the mods (`stepReach`, `openEyes`, `doubleMovers`, `ACTIONS.*.targets`), so it needs no new code. There are two exceptions:
  - `dispatchRisk` (ai.js:266) weighs `min(1, 0.25 x n)`;
  - `twoSteps` (ai.js:222-229) reads `doubleMovers(...).times`.
- `viewFor` copies the mods, so the counts, `relicMult` and `abilityMult` reach both views.
- `p.barbs` joins the opponent's view under the same condition as `quirks` (a fight has revealed the trap).
- **Free actions with many uses (the review adds this).** A free action does not pass the turn, so its uses can be spent in one turn. Most of them run out of targets on their own: The Informer’s Letters and the Thimblerigger’s Cups need a revealed piece and hide it, the Missing Courier’s Dispatch needs a fallen runner's word, the Coal-Hole Cover a trap that has just killed. The False-Bottomed Valise does not: the Volume and an unmoved partner can trade back and forth, n times in one turn, changing nothing. That is harmless for a person (each use is a press), but a player program that loops "use an action while one is worth it" could spend 2^20 of them, and the bot's fight loop (`tools/playbot/sim.js:62`) counts each action against its 400 plies. So the AI and the bot use each trade source at most once a turn. That is a policy of the programs, not a rule: a person may trade as often as the uses allow.

---

## 4. Offers: "decrease their chance of showing up but not by a lot"

### 4.1 The fade
`C.STACK_FADE = 0.8`. Each copy held multiplies the item's offer weight by 0.8, and with the rarity share of 4.2 its own chance of being offered falls the same way, whatever else is in its rarity:

| Copies held | 1 | 2 | 3 | 5 | 10 |
|---|---|---|---|---|---|
| Its chance left | 80% | 64% | 51% | 33% | 11% |

The fade compounds: one copy is a small cut, five copies a large one. A descent takes some 6 to 8 relics (ROGUELIKE.md 9, pass 4's target), so a relic held three times is already rare; 0.8 is one constant the owner can move if he finds it too steep.

The weight is never 0 because of a count. It is 0 only when another copy would change nothing (4.4).

**Why 0.8 and not 0.75.** About 30 relics sit in the reward pools, about 13 of them commons, so a held common is already one card in thirteen. At 0.75, three copies fall to 42% of the base weight, which reads as "a lot".

One constant serves relics, provisions and abilities. The fade counts **held** copies, never doubled ones.

### 4.2 Relics
- **`relicPool`** (run.js:220-223) drops the not-held filter. It still keeps out the start rarity, keeps provisions out of reward pools, and keeps `relicOpen` (floorMin, party, nerve).
- **Weight within the chosen rarity:** `w(id) = base(id) x 0.8^held(id) x (addsNothing ? 0 : 1)`, with `base(id) = affinity` on an affinity card and 1 otherwise, drawn by `pickWeighted` (today a card without affinity draws uniformly, run.js:1316; 1 for every item is the same draw). `held` counts the party doctrine as one copy.
- **The fade also reaches the rarity (the review's fix).** Weighting inside a rarity alone does nothing to a rarity that holds one item: the legendary pool is the Thimblerigger’s Cups alone until pass 7, and the rare rotation often leaves one fresh rare. So the rarity roll is weighted too: `odds[r] x share(r)`, where `share(r) = Σ w / Σ base` over that rarity's open pool (before the rare rotation filters it). Then each item's chance is about `odds x base / Σ base x 0.8^held`: every copy held cuts that item's own chance by a fifth, in a pool of one or of fourteen, and the mass it gives up goes to the other rarities. With nothing held every share is 1, and the odds are exactly today's.
- **A rarity asked for** (an event's common, the trader's slots, pity's forced rare) draws inside that rarity by `w` only. **The master's third card** asks for a legendary (run.js:1384): it keeps the legendary with chance `share('legendary')`, else falls to rare, so a held Thimblerigger’s Cups is offered there 80% as often a copy, not every time.
- **`LEGEND_TAKEN`** (x0.5 once a legendary is held) now applies to legendaries other than the ones you hold: `w(id) x= 0.5` when you hold a different legendary. A legendary you hold is governed by the fade alone. Without this, a second Thimblerigger’s Cups would come at 0.5 x 0.8 = 40% of its first chance, which is the "a lot" the owner ruled out.
- **Unchanged:** the rarity odds with nothing held, rare pity and `LEGEND_PITY_FLOOR`.
- **Rares** keep their rotation (`raresOffered`). It is a cadence over offers, not a limit on holding.
- **Legendaries** rotate the same way instead of being dealt once a descent (question 8). The reset clears a second list (`legendsRound`), so the Floor III pity still means "none offered yet this descent". At most one legendary a screen, and the halving once one is held, both stay.
- **The trader** keeps its `not` list, so one relic never takes two cards on one screen. Finds draw as `relicDraw` does.
- **Events** drop their "not held" gates and give another copy: The Spare Plaster Mask (content.js:989), the Leaf (1033) and the Hand Mirror (1046). The Annotated Catalogue event (996-999) gives another copy, and its old "turn a 3 into a 6" branch becomes its second choice.
- **The provisions shelf** (run.js:1544-1556) drops the held filter. It draws its two provisions by weight, without replacement, so it never shows one provision twice. The Witch Bottle follows section 8.2.

### 4.3 Abilities
- **`gainWhy`** (run.js:244-250) drops "It has X already". It keeps the fit test, and adds "adds nothing", with its own words: "Light-footed can carry it no further."
- **`rollAbility`** (run.js:252-261) weighs each ability `TIER_WEIGHT[tier] x 0.8^(copies on this piece)`. **Another piece's copies never lower the weight.** `not` still skips, so a Teach card always shows two different abilities, and either may be one the piece already holds.
- **Every way a piece gains an ability follows these rules:** Teach, Study, the tutor, kills, the Terrier event, refits (armour and gears are offered to a piece that already has Steady or Light-footed, short of saturation), and `keepAbilities` on promotion (each copy is turned separately, and turned copies fade too).
- **Cleanse** (run.js:1598) removes one Mark, at its price per Mark.
- **The "Lie down a while" event** (content.js:1011) no longer skips a Marked piece. It weighs each piece `0.8^(marks)`.
- **Host strength** (`unitStrength`, run.js:519-524) already counts each tier-3 copy. It counts held copies only, never the Copying Press. The host answers what you field, not what your relics make of it.

### 4.4 "Adds nothing": the one exclusion
Each record declares `stack.max`, the effective count past which a copy changes nothing. An item at or past its max gets weight 0. The test reads the effective count (after the Glass or the Press), because that is what the rules read. A card already on screen can still be taken, harmlessly. The maxima are listed in section 8.

---

## 5. The two rare relics

### 5.1 The Twin Glass: every other relic counts twice
```js
twin_glass: { name: 'The Twin Glass', icon: 'r_twinglass', rarity: 'rare', price: 140, tags: [],
  text: 'A hand glass that gives back whatever is held before it, twice. Every other relic you carry counts as two.',
  mods: { twinGlass: 1 }, stack: { kind: 'mult', line: n => `Every other relic you carry counts as ${2 ** n}.` },
  works: 'Many relics, and many of one: a Lantern held twice counts four times.', against: 'An expedition that carries little.',
  howto: 'The Twin Glass: every relic you carry but the Glass counts twice: twice the free draw-backs, twice the reach, twice the uses. Two Glasses count four times. It doubles the Copying Press as well.',
  links: { with: ['copying_press'], against: [] } },
```
- **Factor.** `F = 2^G`, where G is the number of Glasses held: one gives x2, two give x4, three give x8. Each doubling doubles again.
- **It never counts itself or another Glass.** If it did, two Glasses would double each other again with no fixed value. With this rule, k Glasses give exactly 2^k.
- **It doubles everything else in `run.relics`:** the start relic (The Plaster Mask x2 gives two free disguises), provisions (the Quarterly Draft x2 gives +24 a win), Standing Orders and the Copying Press (question 1).
- **It does not double the party doctrine**, because a doctrine is not a relic (question 4).
- **It doubles a relic's cost where the cost is part of the relic's rule.** The one such relic today is the Leaf: under one Glass it shows two of your pieces as it reveals one horror. A price per use is not part of the count and is never doubled: the Lantern's 2 sanity a paid draw-back, the Missing Courier’s Dispatch’s and the Masonry Lens’ 2 sanity a sight. The Glass's `howto` says so in one sentence: "It doubles what a relic asks of you as well as what it gives: the Leaf shows two of your pieces." 
- **The Witch Bottle** is doubled as charges (section 8.2). If the owner keeps the bottle at once a descent, the bottle is the one relic the Glass leaves alone, and the Glass's card says so.
- **Rarity** is rare, with no floorMin, in the rare rotation. Price 140, since it does nothing alone.
- **The horrors.** It is a run relic, and the horrors have no run. `bossDoctrine` does not go through `relicEffects`, so a doctrine `twinGlass: 1` would do nothing. None is planned.

### 5.2 The Copying Press: every ability on your pieces counts twice
```js
copying_press: { name: 'The Copying Press', icon: 'r_press', rarity: 'rare', price: 140, tags: ['elite'],
  text: 'An iron letter press, its screw wound down on a book of wet tissue. Every lesson your pieces have learned is taken off in a second copy: each ability on your pieces counts as two.',
  mods: { copyingPress: 1 }, stack: { kind: 'mult', line: n => `Each ability on your pieces counts as ${2 ** n}.` },
  works: 'Pieces with abilities: a Steady 7 is Steady twice, a Wary seer draws back twice.', against: 'Marked pieces: the house’s mark is not copied. An army with few abilities.',
  howto: 'The Copying Press: every ability on your pieces counts twice, as if each had learned it twice. Two Presses count four times. The Marked curse is not copied. The horrors know you carry it, but not what a hidden piece has learned.',
  links: { with: ['twin_glass', 'q:wary', 'q:steady'], against: ['q:marked'] } },
```
- **Factor.** `abilityMult = 2^(effective Press count)`: one Press gives x2, two give x4. With one Glass and one Press the factor is x4. With G Glasses and P Presses it is `2^(P x 2^G)`, saturated at MANY.
- **The Marked curse is never doubled** (question 3). content.js tells the engine which abilities are curses at load: `Engine.setUndoubled(['marked'])`, built from `QUIRKS[q].curse`.
- **It changes neither what is offered nor what the host answers.** Both read held copies.
- **Honesty.** `abilityMult` is a public mod. On the horrors' view a hidden piece shows no abilities, so they know "whatever it holds counts twice", and nothing more.
- **Every ability has an x2 form** (section 8.3), so the Press always does something.

### 5.3 Names, icons, report lines, tips
The tiles are ported from Wrenhaven by `tools/port-wrenhaven.js` (the names are checked against Wrenhaven's `tiles_plate.js`, read-only):

| Icon | First choice | Alternatives |
|---|---|---|
| `r_twinglass` | `item.twinglass`, `{zoom: 3}` | `feat.twin`, `item.handglass`, `odd.stereoscope` |
| `r_press` | `odd.copypress271` (check the 32px read with `tools/sprite-preview.js`) | `odd.press`, `furn.standingpress`, `odd.linenpress` |

Other names, if the owner wants them: "The Stereoscope" or "A Pier Glass", and "The Letter Book in Duplicate" or "The Drill-Book, Copied Fair". None of them is a person's name.

Neither doubler fires during a fight, so each tells the report once, as the fight starts. Each has a `fightStart` rule with `seen: 'all'`, and entries in `RULE_NAMES`, `RULE_ICON` and `FIRED_KIND` ('rule'):
- "The Twin Glass: every relic you carry counts as 2 this fight." The horrors' version: "The horrors' glass: every relic of theirs counts as 2."
- "The Copying Press: every ability on your pieces counts as 2." The horrors' version: "The horrors' press: every ability on their pieces counts as 2."

A doubled rule's own FIRED line adds nothing of its own, because its numbers are already the effective ones.

Coach tips, each shown once:
- `stack`: "You hold this already. Another copy adds to it: the card says what two would do. The same relic comes a little less often the more you hold."
- `abilityStack`: "It knows this already. Learned twice, it works harder: the card says how."
- `twinGlass`: "The Twin Glass counts every other relic twice. A second Glass counts them four times."
- `copyingPress`: "The Copying Press counts every ability on your pieces twice. The Marked curse is not copied."

---

## 6. What each layer reads

| Layer | Reads | From |
|---|---|---|
| Offers, prices, the shelf | held counts | `run.relics`, `u.quirks` (`relicCount`, `quirkCount`) |
| Effects between fights (silver, sanity, the bottle) | effective counts | `effects(run).run`, from `relicEffects` (doubled) |
| Engine, rules, Deduce, AI, views | effective counts | `s.mods[side]` through `Engine.copies`; abilities through `Engine.quirkN` |
| Host strength | held tier-3 copies | `u.quirks` |
| Screen | both: the plaque shows the effective count, the tooltip both | `run.relics`, `mods.relicMult`, `mods.abilityMult` |
| Bot | held counts for the fade, effective counts for worth | both |

---

## 7. How the families fit together

These shared rules fix the places where the item specifications disagreed with each other.

### 7.1 Ties: one score, the strongest claim
```
T(side, piece) = max( copies(m,'tiesWin'),                       the Cannon-Bronze Star, a master's tiesWin
                      captain  && copies(m,'captainTies'),  warlord && copies(m,'warlordTies'),
                      quirkN(piece,'steady'),
                      max over Rallying neighbours f of quirkN(f,'rally'),
                      formation ? 1 : 0,  pack-and-beside ? 1 : 0,  the Netmender’s Pincers anvil ? 1 : 0 )
The higher T wins the tie. Equal T (0 against 0 too) trades. The winner is named by the source that gave the max.
```
- At one copy every claim is 0 or 1, so results are exactly today's.
- Medal x2, Steady x2 or Rallying x2 beats any single source, which is what each item's specification wants.
- Two different single sources do not add. The item team's Steady and Rallying specifications summed them, and that would change one-copy results: a Steady piece in the Grand Army's formation would beat the Mourner (question 5).

The tie stage runs after the Ironclad stage (7.3), so a margin tie is settled by the same score. Martyr and Grudge revenge are not ties: they run after it.

### 7.2 Clearing a trap: one level against St. Wren’s Candle Stubs and barbs
- **Clearing level:** `L = (attacker is a 3 ? 1 : 0) + N(sense)`.
- **St. Wren’s Candle Stubs at 1 or more** removes the 3's natural 1.
- **St. Wren’s Candle Stubs at 2 or more** sets L to 0: nothing clears.
- `L >= 1` clears the trap.
- **Barbs:** `b = N(barbed)` on the trap at fight start. Only Forgery-sense copies past the first blunt a barb: `X = max(0, N(sense) - 1)`. The barbs that bite are `e = b - X`:
  - `e <= 0`: cleared, and the clearer lives;
  - `e = 1`: both fall (today's Barbed);
  - `e >= 2`: the clearer falls, the trap stands, and b drops by one.
- **Why X and not `L - 1` (the review's fix).** A 3 can hold Forgery-sense: a 2 or a 1 with it promoted to a 3 keeps it (`keepAbilities`, every mover ability runs on every mover). Today such a 3 falls with a Barbed trap like any clearer (engine.js:1023). With `L - 1` its natural 1 plus sense would give 1 and blunt the barb at one copy, breaking the invariant. With X it falls, as today, and only a second copy of sense (taught twice, or the Copying Press) blunts a barb, as the Forgery-sense x2 card says.
- **A barb that holds is a trap destroying its attacker.** It fires the Gamekeeper’s Tripwire and Warden, readies the Coal-Hole Cover, and is re-hidden by St. Wren’s Candle Stubs x3, as any trap kill is. A barb is spent when it holds, even if the clearer draws back.

### 7.3 Strikes, Ironclad and revenge: levels
- **Ironclad level** `I = N(iron)`.
  - **Margin.** A piece must outrank an Ironclad piece by I to destroy it. Outranking it by 1 to I-1 is a tie, settled by 7.1. This holds whether it attacks or defends.
  - **Special strikes.** A 1's strike (the base exception and the Quarrymen’s Dynamite at any count) has level 1. A Giant-killer's strike has level `S = N(slayer)`. Ironclad holds against a strike if `I >= level`. A Giant-killer's win over an equal rank is a strike too (without it the two would tie); held off, the two tie (review fixes, 2 Dec 2026).
- **Revenge.** Revenge level `G = N(grudge) + (martyr ? 1 : 0)`. The killer's resistance is `R = N(iron) + (a 7 under engineFive ? 1 : 0)`. The killer falls too if `G > R`.
- **One copy is exactly today:** I=1 holds against a 1's strike, a Giant-killer x1 and Grudge x1, and it is plain rank order otherwise.

### 7.4 Draw-backs: one order
For a losing attack, the rescue rules are asked in this order:
1. The free relic draw-backs: Planchette and Catalogue, for a loss, and for a trade at x2 or more; Steel.
2. The piece's own counted draw-backs: a seer's, a 3's `sapperWithdraw`, Wary's N.
3. The side's shared pools: the Watchman's `anyWithdraw`; the Regulars’ Manual’s `armyWithdraw` (planned).
4. The Bull's-eye Lantern: its n free uses first, then 2 sanity each.

`rules.js:40` asks `drawsBack(s, p, ctx.result)` with the real result, so a Catalogue x2 keeps a 3's own draw-back for good. Every draw-back still reveals both pieces, so a probe always pays in information.

### 7.5 Re-hiding: one forgetting
These all call `fx.hide`, the same forgetting as Shade (ROGUELIKE.md 3.6):
- Shade x1 and x2;
- Shade's draw-back re-hides;
- St. Wren’s Candle Stubs x3;
- the Catalogue x3 and Planchette x3;
- the trades (the Informer’s Letters, the Coal-Hole Cover, the Thimblerigger’s Cups, the False-Bottomed Valise, the sleight).

A piece with Marked x3 is refused by every one of them.

### 7.6 Reach: one shape, larger source wins
- **The comparison relics** (the Last Telegram, the Gamekeeper’s Tripwire, Captured Orders) and the pass 8 abilities Signaller and Warden all use `hiddenWithin(s, owner, r, c, radius, not)`. It lists the pieces hidden from the holder within Manhattan distance `radius`. At radius 1 it is today's `hiddenBeside`. A relic and an ability that fire on the same event fire once, with the larger radius.
- **Line reach** (the Prodding Rod, the Netmender’s Pincers anvil, the Pedlar’s Barrow, Soft Shoes, Light-footed) walks a straight line and stops at the board edge, a lake or shelving square, or a piece.

### 7.7 The Eyes: one count per Eye
- The Masonry Lens and the Hand Mirror's turned Eyes share `memo.turnedEye.seen {'r,c': k}`. Each Eye sees up to `S = copies(turnedEye) + max(0, copies(mirror) - 1)` hidden pieces a fight, 2 sanity a sight. `openEyes` and the rule read the same S.
- On either side, Eyes never see the pieces of a side holding a Mirror, whoever turned them.
- The Eyes stand off every back row. The one exception is a Volume that False-Bottomed Valise moved forward (8.1).

### 7.8 Extra moves
- `MAX_MOVES_A_TURN = 3` becomes `maxMoves(s, side) = 3 + min(max(0, copies(m,'chain') - 1), living pieces of the side)`. At one Signaller’s Flags or none, that is 3, as today. The bound is not a limit in play: each link needs an unmoved piece (`lock: { not: movedThisTurn }`), so a turn can never hold more links than the side has pieces. Without it, the Signaller’s Flags under two Glasses would make `maxMoves` 2^20 and `fightBound` 60 x 2^20.
- `armRefusal` reads it.
- **An extra that counts itself down** (`extra.counted`, the Fallen Officer’s Sword’s chain) skips the ceiling, pending the owner's word (question 7). Each counted chain is never refilled within a turn, and its length is stored as `min(n, chainBound)` (3.4): an avenger x2^20 under the Glass is an avenger that may move up to 64 + their pieces times, which is every square and every attack the board holds.
- **Standing down (the review's fix).** Today an armed extra move is compulsory: the turn does not pass until it is made or no legal move is left (engine.js:1218-1221). At one copy that is one forced move. A chain of n would be n forced moves: an avenger made to walk back and forth up to 64 times, or forced into a trap because its only legal move is an attack. So a new free action, **Stand down** (`id: 'standDown'`, key `X` on the fight screen, where nothing else holds it (the stair's `X` is another screen), public), ends the armed extra move and passes the turn. It is offered only for an armed extra granted by a stacked count (the Fallen Officer’s Sword chain from its second extra on, the Signaller’s Flags at x2 or more, Fleet's extra runs, the Storming Ladder at x2 or more), so one copy plays as today. The AI and the bot stand down when no move under the lock scores above standing still (the bot: above the search's value of passing).
- **Fleet's extra run is not counted.** It stays inside `maxMoves`, and it may be stood down (it is a "may").
- `doubleMovers` returns `times`, and the AI's threat count (`twoSteps`, ai.js:222-229) reads it as the avenger's extra steps. All of it is public (the Fallen Officer’s Sword memo, the relic count).

### 7.9 Barricades: one guard
Engineer's Kit and Mason (both planned) share one target filter, `barricadeOk`. A barricade may be raised only if:
- it is not on an Eye square or a deployment row;
- after it, the open squares stay one connected region (which also keeps both deployment zones connected);
- both sides still have a legal move.

The filter is tested on a copy of the board, at every use, so no number of uses can box a side in or wall off a Volume.

### 7.10 The kept limits: once a fight and the 13 (the review adds this list)
The owner kept "once a fight" and the 13-piece field cap on 1 December; on 2 December he asked for relics and abilities to be taken "an unlimited number of times with additive effects". The build reads the later decision as the exception for the items it names, and for nothing else. The exceptions, all of them:

| Once a fight today | n copies | Why it is an exception |
|---|---|---|
| The Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise, the Pilot’s Sounding Lead (relics) | n a fight | A relic taken n times (2 December). |
| Wary, Creeping (abilities) | N a fight | An ability taken N times. |
| Fleet's extra run (new at x2) | N-1 a fight | As Wary. |
| Shade's draw-back re-hide (new at x3) | N-2 a fight | As Wary. |
| Forward! with the Hobnailed Boots | party 1 + n | Already an exception (the Hobnailed Boots adds one, 1 December). |

**Not exceptions, and still once a fight at any count:** Sleight (the Burglars' doctrine), Raise (the Order's track, once each rite), Steel (Nerve), and the masters' doctrines. None of them is a relic or an ability, the doctrine is never doubled (question 4), and the Twin Glass does not reach them. The planned items keep their own counts per copy (8.4).

**The 13-piece field cap is untouched.** No count changes how many pieces you field. The Lowell Mill Bell’s two places beyond the 13 stay two at any count (copies widen which ranks they admit); the Draft Wheel and Recruiter stand up pieces that fell in this fight, so the side never has more pieces on the board than it fielded.

### 7.11 The doublers' arithmetic, in one table
G is the Twin Glasses held, P the Copying Presses held. A Glass counts every relic but a Glass; a Press counts every ability but a curse; the Glass counts the Press, so the Press's factor is squared for each Glass.

| G | P | A relic held once counts | An ability learned once counts |
|---|---|---|---|
| 0 | 0 | 1 | 1 |
| 1 | 0 | 2 | 1 |
| 2 | 0 | 4 | 1 |
| 0 | 1 | 1 | 2 |
| 0 | 2 | 1 | 4 |
| 1 | 1 | 2 | 4 (the Press counts as 2) |
| 1 | 2 | 2 | 16 (the Presses count as 4) |
| 2 | 1 | 4 | 16 (the Press counts as 4) |
| 2 | 2 | 4 | 256 |
| 3 | 3 | 8 | 2^24, stored as 2^20 (`MANY`) |

Every value is finite and fixed: no doubler counts itself or another of its kind, so nothing in the table depends on the order in which they are applied. A doubler adds no new rule of its own: it only raises counts that each item already declares.

---

## 8. Every item

Columns:
- **Kind / max:** `add`, `custom` or `mult`, and the effective count at which another copy adds nothing.
- **n copies:** the rule. n is the effective relic count; N is an ability's `quirkN`.
- **Printed at x2:** the card's line, from `stack.line(n)`.
- **Guard:** what keeps the game, though not the fight, from breaking.

### 8.1 Relics

| Item | Kind / max | n copies | Printed at x2 | Guard |
|---|---|---|---|---|
| The Plaster Mask (`pallid_mask`, start) | custom, flag `maskDebt` | Free disguises F = n + The Spare Plaster Mask + doctrine + Two-faced/Decoy extras. Each disguise past F is paid by one other piece shown. Never in a draw; a second copy comes only from the Glass. | "The Plaster Mask x2: 2 free disguises a fight; each one more shows one of your other pieces." | `maskRoom` per rank stays (a truth rule). The `maskDebt` loop breaks when no payer is left. |
| The Spare Plaster Mask (`many_faces`) | add | +n free disguises. | "The Spare Plaster Mask x2: 2 more free disguises a fight." | As above. The event gate is dropped. |
| Bull's-eye Lantern (`lantern`) | custom | Every losing attack draws back. The first n each fight are free; each after that costs 2 sanity. A trade still trades. `paid: used >= copies`. | "Bull's-eye Lantern x2: every losing attack draws back; the first 2 each fight are free, each after costs 2 sanity." | Last in the draw-back order (7.4). Steel is not offered while it is held. The horrors have no sanity, so it is already free for them. |
| The Cannon-Bronze Star (`iron_resolve`) | custom | A tie claim of n in the score of 7.1. | "The Cannon-Bronze Star x2: ties go to you, even against a horror that wins ties (Steady, a formation, a master's doctrine, one Medal)." | Ties always resolve. |
| The Quarrymen’s Dynamite (`silver_dagger`) | custom, max 5 | An attacking 1 destroys the 7 (as now) and movers of rank `>= 7 - n`, down to 2. Its strike is level 1 against Ironclad. | "The Quarrymen’s Dynamite x2: your 1 that strikes first destroys the 7, a 6 or a 5." | Never when the 1 defends. The Walking Engine and traps are unchanged. |
| The Pedlar’s Barrow (`dynamite`) | custom, max 7 | Traps step up to n squares in a line through empty squares, as often as they like, and never attack. | "The Pedlar’s Barrow x2: your traps may step up to 2 squares in a line, as often as you like. They never attack." | Deduce `moveMay`. `moverCount` ignores traps, so walking traps cannot stall. |
| St. Wren’s Candle Stubs (`elder_sign`) | custom, max 3 | Ladder: 1: your traps hold 3s. 2: also Forgery-sense (nothing clears). 3: a trap that destroys an attacker goes face down again. | "St. Wren’s Candle Stubs x2: your traps hold 3s and Forgery-sense pieces: nothing clears them." | The mover end-check and the turn limit end a fight against a sealed Volume. |
| Annotated Catalogue (`grimoire`) | custom, max 3 | Ladder: 1: 3s draw back from a loss. 2: also from a trade. 3: the 3 that draws back goes face down. | "Annotated Catalogue x2: your 3s draw back from every attack that would lose or trade." | A draw-back ends the turn. |
| Planchette (`telescope`) | custom, max 3 | The same ladder for seers. | "Planchette x2: your seers draw back from every attack that would lose or trade." | As the Catalogue. |
| Hand Mirror (`psalm`) | custom | 1: Eyes cannot see your pieces. 2 or more: you may also turn them (switch E, off by default against the grief masters); S sights an Eye (7.7), 2 sanity each. | "Hand Mirror x2: Eyes cannot see your pieces, and you may turn them: each Eye shows one hidden horror beside it a fight, for 2 sanity a sight." | Per-Eye counts. Never a back row. |
| Leaf of the Forty-first Volume (`torn_page`) | custom | Seeing horrors costs no sanity. n of your pieces start exposed: the first exactly as today (any hidden, undisguised, unmarked piece, your Volume included, rules.js:171), the other n-1 never your Volume. n-1 hidden horrors start revealed (never their back row; at least two of theirs always stay hidden). | "Leaf x2: seeing horrors costs no sanity; 2 of your pieces and 1 horror start each fight exposed." | Both loops stop when no candidate is left. Skipping the back row and keeping two hidden stops the Volume being found by elimination. |
| The Last Telegram (`transmission`) | custom, max 14 | When your 2 falls to a ranked horror, compare every hidden horror within radius n of the killer (one firing, counts only). | "The Last Telegram x2: when your 2 falls to a horror, you learn which hidden horrors within 2 squares of its killer outrank the killer." | `lineAbove` never names a kind. Information only. |
| The Gamekeeper’s Tripwire (`tripwire`) | custom, max 14 | When your trap kills, compare every hidden horror within radius n of the attacker's square against rank 4. | "The Gamekeeper’s Tripwire x2: when your trap destroys an attacker, you learn which hidden horrors within 2 squares of the square it attacked from are rank 4 or higher." | The line stays at 4 (ROGUELIKE.md 10 q.10). |
| Captured Orders (`captured_orders`) | custom, max 14 | When your attack destroys a horror, compare every hidden horror within radius n of the square it fell on. | "Captured Orders x2: when your attack destroys a horror, you learn which hidden horrors within 2 squares of it outrank it." | As the Last Telegram. |
| Prodding Rod (`prodding_rod`) | custom, max 7 | Prod the first piece met in a line within n squares, if it is a hidden horror. Any piece ends the line. The price per prod is unchanged. | "Prodding Rod x2: instead of moving, your 3 prods the first hidden horror up to 2 squares away in a straight line. A trap is revealed; anything else is marked "not a trap". Each prod costs your turn and reveals your 3." | Offered only when there are targets. Each prod costs the turn. |
| Soft Shoes (`soft_shoes`) | custom, max 6 | Your 1s step up to 1+n squares in a line. | "Soft Shoes x2: your 1s may move up to three squares in a straight line. A move of up to three squares then marks "a runner or a 1"." | `farTypes` reads it, so long moves prove less. Bounded by the board edge. |
| The Netmender’s Pincers (`pincer`) | custom, max 6 | The anvil is the first piece met within n squares beyond the defender, along the line of attack, if it is a friend. | "The Netmender’s Pincers x2: your attacker wins a tie when another of your pieces stands up to 2 squares beyond the horror, in the line of the attack, with nothing between." | Reads positions only. `pincerAnvil` uses the same walk. |
| The Hobnailed Boots (`forced_march`) | add + custom | Forward! = party 1 + n a fight. The same-piece double move is on from copy 1. The bonus uses are the last n: `bonus = march && usesBefore <= n`. | "The Hobnailed Boots x2: two more Forward! a fight (three in all), and one piece may make both moves if its first is not an attack." | At most one Forward! a turn. Each use is spent. |
| The Draft Wheel (`conscription`) | custom | Every third fall owes n risings. A fall event raises up to min(owed, fallen 1s and 2s, free back-row squares), lowest first. | "The Draft Wheel x2: every third piece of yours that falls, your two lowest fallen 1s or 2s stand up again, face up, on your back row." | `fx.enter` fires no `killed`, so a rising cannot start another. Never the Volume or a trap. |
| The Fallen Officer’s Sword (`vengeance`) | custom | One avenger moves 1+n times on your next turn (a chain of n armed moves). | "The Fallen Officer’s Sword x2: when your 5, 6 or 7 falls, on your next turn one piece that stood beside it may move three times." | The chain counts down. It needs the counted exemption (question 7); without it, the card says "up to three moves in all". |
| The Wreckers’ False Light (`false_colors`) | custom | Traps dress free (as now). Up to n traps may wear the Lullaby's face while the real one is hidden. | "The Wreckers’ False Light x2: your traps dress free, and up to two of them may wear your Lullaby's face." | `checkMaskContradictions` allows `banner - 1 + n` banner faces while the Lullaby is hidden, and `banner` once it is revealed. |
| The Informer’s Letters (`counterintelligence`) | add | n uses a fight. | "The Informer’s Letters x2: twice a fight, a revealed piece of yours and an unmoved hidden one within two squares go face down." | Each use is spent. |
| The Coal-Hole Cover (`covered_pit`) | add | n slips a fight. The memo holds a list of ready traps. | "The Coal-Hole Cover x2: twice a fight, a trap that destroys an attacker may slip aside, unseen, on your next turn." | A slip needs a kill and spends a use. |
| The False-Bottomed Valise (`elastic_defense`) | add | n uses. `volumeMoves` is refused at `max(1, n)`. | "The False-Bottomed Valise x2: twice a fight, your hidden Lullaby may trade places, unseen, with an unmoved piece within two squares." | The Volume never leaves its deployment rows. Cards say "never the back row" (the Missing Courier’s Dispatch and the Masonry Lens may reach a Volume moved forward). |
| The Thimblerigger’s Cups (`shell_game`) | custom, max 13 | Reach 1+n for partners and for the eligible set. | "The Thimblerigger’s Cups x2: a piece revealed without a fight may trade with an unmoved hidden piece within three squares." | `targets` and `eligible` read the same reach. |
| The Pilot’s Sounding Lead (`deep_recon`) | add | n surveys a fight. A new survey replaces the side's older zones for the same row. | "The Pilot’s Sounding Lead x2: twice a fight, instead of moving, a 3 counts the traps in each of their two rows." | Each survey costs the turn. Replacing zones keeps Deduce fast. |
| The Runner’s Field Notes (`scout_report`) | add | Picks = runners fielded x n, never more than the other side's hidden front-row pieces (at most 8), so the loop ends. | "The Runner’s Field Notes x2: pick two horrors in their front row for each runner you field." | Front row only, compared against rank 4. |
| The Missing Courier’s Dispatch (`last_dispatch`) | add | Each fallen runner sends n reveals, 2 sanity each. | "The Missing Courier’s Dispatch x2: when your runner falls, reveal up to two hidden horrors within two squares of it, 2 sanity each." | Never the killer, never the back row. `dispatchWhy`'s sanity floor stays. |
| The Masonry Lens (`turned_eye`) | add | Each Eye sees n hidden horrors before it closes, 2 sanity each. | "The Masonry Lens x2: each Eye shows two hidden horrors beside it before it closes, 2 sanity each." | The switch E stays. Sanity clamps at 0 and does not end the descent. |
| The Spare Spool (`spare_spool`, the Watch, uncommon; the standard rule `wireSegments`) | add | n segments a fight, after the first wire; each between another pair of aligned traps, each standing and breaking alone. | "The Spare Spool x2: 2 more segments of wire each fight, each between another pair of aligned traps." | Offered while its rule is on (every descent, unless named off). Each segment's own pair, never a pair already wired. |
| The Twin Glass (`twin_glass`, new, rare) | mult | Every other relic counts 2^G times. | "The Twin Glass x2: every other relic you carry counts as 4." | Never counts a Glass. Saturates at MANY. |
| The Copying Press (`copying_press`, new, rare) | mult | Every ability counts 2^n times; never a curse. | "The Copying Press x2: each ability on your pieces counts as 4." | Saturates at MANY. |

### 8.2 Provisions

| Item | Kind / max | n copies | Printed at x2 | Guard |
|---|---|---|---|---|
| The Library’s Quarterly Draft (`funds`) | add | +12n silver after a won fight. | "The Library’s Quarterly Draft x2: +24 silver after every fight you win." | Paid on a win only. |
| Laudanum (`laudanum`) | add | +3n sanity after a won fight, clamped at the maximum. | "Laudanum x2: recover 6 sanity after every fight you win." | Clamp at `maxSanity`. |
| The Ratcatcher’s Tally Stick (`athame`) | add | Ambushes pay 10n more. | "The Ratcatcher’s Tally Stick x2: ambushes pay 20 more silver." | The ambush test (the player's own odds) is unchanged. |
| Smelling Salts (`smelling_salts`) | add, max 4 | A sighting costs `max(0, base + depthBonus - n)`. Priced reveals are never touched. | "Smelling Salts x2: seeing a horror costs 2 less sanity." | Floored at 0. The card's "against" line reads "the Leaf, or enough Salts". |
| Witch Bottle (`witch_bottle`) | custom | Recommended (question 6): n bottles let n lost fights not end the descent; each such loss breaks one. Under the Glass, a bottle cracks F-1 times before it breaks (`run.bottleWear`). The shelf price is `110 x 1.5^bought`, rounded to 5 (110, 165, 250, 370...), floorMin 3. | "Witch Bottle x2: two lost fights do not end the descent; each breaks a bottle." | Splice one copy, never filter. Charges are finite and spent only by a loss, the beating node stays, and a loss pays no silver. Fallback if the owner keeps once a descent: the bottle neither stacks nor is doubled, and its card and the Glass's say so. |

### 8.3 Abilities

| Ability | Kind / max | n copies | Printed at x2 | Guard |
|---|---|---|---|---|
| Steady | custom | Tie claim N (7.1). | "Steady x2: wins tied fights, even against a piece that wins ties itself once." | Ties always resolve. |
| Rallying | custom | Each friend beside it has a tie claim of N. The highest neighbour counts; neighbours do not add. | "Rallying x2: your pieces beside it win tied fights, even against a piece that wins ties itself once." | As Steady. |
| Forgery-sense | custom | Clearing level adds N (7.2). | "Forgery-sense x2: clears traps, as a 3 does, and one barb of a Barbed trap does not catch it." | St. Wren’s Candle Stubs x2 stops it. |
| Barbed (traps) | add | N barbs, `e = b - X` (7.2). | "Barbed x2: the first piece that clears it falls and it stands; the second clears it and falls with it." | Barbs are visible only on a revealed trap. The movers check and the turn limit end a ringed Volume. |
| Light-footed | custom, max N=6 | Reach `max(1 + N, stepReach)`. Never offered to a Fleet piece. | "Light-footed x2: can move up to three squares in a line. The horrors take it for a runner." | Bounded by the board. |
| Fleet | custom | Runs as a runner. N-1 times a fight, after a run of 2 or more squares that does not attack, it may run again at once. | "Fleet x2: runs as a runner does; once a fight, after a run that does not attack, it may run again at once." | No re-arm from the second run. Inside `maxMoves`. The memo is written on use only, so it cannot leak which piece holds it. |
| Wary | add | N draw-backs a fight (7.4). | "Wary x2: twice a fight, if its attack would lose, it draws back instead. Both pieces are still revealed." | Each draw-back ends the turn. Stored up to `fightBound`. |
| Grudge | custom | Revenge level G = N (+1 for a martyr) against resistance R (7.3). | "Grudge x2: whatever destroys it is destroyed too, even an Ironclad piece (Ironclad up to x1) or an engine (with no Ironclad)." (Hollow says the same at its count.) | Both falling is always legal. |
| Giant-killer | custom, max `max(1, 8 - rank)` of the piece (a 2: 6, a 3: 5, a 4: 4; a 7 promoted with it: 1) | Attacking first, it destroys rank `>= 8 - N` (S = N against Ironclad). Never the Walking Engine or a trap. | "Giant-killer x2: attacking first, it destroys a 7 or a 6, as a 1 destroys the 7." | Host strength counts held copies. The max holds because no horror carries an ability (the host has none in `enemyArmy`), so S never meets an Ironclad horror; if one ever does, S keeps counting and the max is dropped. |
| Ironclad | custom | Margin I, strike level, resistance (7.3). | "Ironclad x2: only a piece two ranks higher can destroy it; one rank higher ties it. Not a 1 striking first, a Giant-killer, or a piece that takes its killer with it." | Traps still destroy it. The movers check and the turn limit end the fight. |
| Two-faced | add | Its own free face, plus N-1 free disguises for the side (`freeMasks`). | "Two-faced x2: starts every fight disguised, free of your disguise count, and gives you one more free disguise." | `maskRoom` stays. Counted only for fielded, living pieces. Private (3.7). |
| Creeping (traps) | add | N steps a fight, one square each. | "Creeping x2: twice a fight, it may move one square." | Not a mover. Deduce `moveMay` once Creeping has been seen. |
| Shade | custom | 1: re-hidden after destroying a piece by attacking. 2: also after destroying an attacker. Each copy past 2: once a fight, re-hidden after one of its draw-backs. | "Shade x2: after it destroys a piece, attacking or attacked, it is hidden again: the horrors forget what it is." | Never after the Storming Ladder step, never Marked x3. The memo is written on use. |
| Marked (curse) | custom, max 3, never doubled | 1: starts revealed. 2: its abilities are shown from the start. 3: nothing hides it again (7.5). | "Marked x2: the house knows its measure and its ways: it starts every fight revealed, abilities and all." | Cleanse removes one Mark. Shows only this piece. |

### 8.4 Planned items (built later, with these declarations)

| Item (pass) | Kind / max | n copies | Printed at x2 | Guard |
|---|---|---|---|---|
| Engineer's Kit (6) | add | n raises or clears a fight. | "Engineer's Kit x2: twice a fight, instead of moving, a 3 raises or clears a barricade beside it." | `barricadeOk` (7.9). |
| Salt Circle (6) | add | The first n attackers of your Lullaby that are not 3s (with St. Wren’s Candle Stubs, any attackers) are destroyed. It is revealed after the first. A charge is spent even if the attacker draws back. | "Salt Circle x2: the first two horrors to attack your Lullaby are destroyed, unless one is a 3." | Public counter in `fightOpts`. The movers check and the turn limit. |
| The Gull Row Wards (6) | add | 3n steps for each trap. `staticSteps = 3n`; with the Pedlar’s Barrow, unlimited (computed, never stored). | "The Gull Row Wards x2: each of your traps may step six times a fight." | Traps never attack and are not movers. |
| The Gatling Crank (7) | custom, max 4 | Ladder: 1: orthogonal pairs pin, and a side of 2 movers or fewer is spared. 2: diagonal pairs too, sparing 1 mover. 3: nobody is spared. 4: a pinned piece may not attack its pinners. | "The Gatling Crank x2: diagonal pairs pin too, and only a side's last mover is spared." | Pass when pinned. Two passes in a row end the fight, scored as at the turn limit. |
| The Storming Ladder (7) | add | 2n uses. One step per kill, never an attack. | "The Storming Ladder x2: four times a fight, a piece that destroys a horror by attacking may step on." | `noAttack`. Granted only if a step exists. |
| The Signaller’s Flags (7) | add | 3n links; your turn has no move limit (the owner, 7 December 2026), so copies add links only; a horrors' side would keep `maxMoves = 3 + min(n - 1, living pieces)` (7.8). Its later links may be stood down. | "The Signaller’s Flags x2: six links a fight." | Each link needs a fresh kill and an unmoved piece. `noHidden`, `noVolume`. |
| The Lowell Mill Bell (7, Standing Order) | custom, max 6 | The two places past the expedition's own field stay two. They admit ranks 1 to n+1, never a trap. | "The Lowell Mill Bell x2: two places beyond your usual line, open to your 1s, 2s and 3s." | Places stay two on that expedition's field (the Works 12, the Kennel 22, the Grand Army 15). The old officer cap is not a rule. |
| The Regulars’ Manual (7, Standing Order) | add | A pool of 3n draw-backs when you field 10 or fewer. | "The Regulars’ Manual x2: field 10 or fewer, and six times a fight a losing attack draws back." | Spent once per rescue. Placed in the draw-back order (7.4). |
| Signaller (8) | add, max 14 | The Last Telegram for it, radius N (the larger radius if the relic is also held). | "Signaller x2: when it is destroyed, you learn for each hidden horror within two squares of its killer whether it outranks the killer." | Counts only. |
| Warden (8, traps) | add, max 14 | The Gamekeeper’s Tripwire for it, radius N. | "Warden x2: when it destroys a horror that attacked it, you learn for each hidden horror within two squares of where it came from whether it is rank 4 or higher." | Counts only. |
| Decoy (8, traps) | add | As Two-faced. | "Decoy x2: starts every fight disguised as one of your movers, free of your count, and gives you one more free disguise." | As Two-faced. |
| Recruiter (8) | add | N risings a fight. | "Recruiter x2: twice a fight, when it destroys a horror, your lowest fallen runner or seer stands up again, face up, on your back row." | A use is kept if nothing can rise. |
| Cartographer (8) | add, max 2 | Counts the cleared trap's row and the N-1 rows behind it. | "Cartographer x2: when it clears a trap, you learn how many traps are left in that row and the row behind it." | Zones, never a name. Max 2 while setups are two rows deep. |
| Mason (8) | add | N barricade actions. | "Mason x2: twice a fight, instead of moving, it raises or clears one barricade. It is revealed." | `barricadeOk` (7.9). |
| Bodyguard (8) | add | N guards a fight. | "Bodyguard x2: twice a fight, while it is revealed, it steps in for a hidden piece of yours beside it that a horror attacks." | The counter is public only while it is revealed. ROGUELIKE.md 10 q.8 stands. |

---

## 9. Where the item specifications were changed

1. **Ties.** The Steady and Rallying specifications summed every source; the Star’s took priority by count. One score now serves all three: the strongest single claim (7.1). Rallying neighbours do not add. This keeps every one-copy result (question 5).
2. **The draw-back order** is stated once (7.4). The Lantern, the Regulars’ Manual, Wary and the Catalogue specifications each placed themselves; they now agree.
3. **Maxima corrected to the 8x8 board.**
   - Soft Shoes is 6, because a 1+n span reaches the board's 7-square line at n=6 (ARCH gave 7).
   - The Netmender’s Pincers is 6, because at most 6 squares lie beyond an adjacent defender (ARCH gave 7).
   - Smelling Salts is 4 (the worst sighting costs 4).
   - Cartographer is 2 while setups are two rows deep.
4. **A barb that holds counts as a trap kill** (7.2), so the Gamekeeper’s Tripwire, Warden, the Coal-Hole Cover and St. Wren’s Candle Stubs x3 treat it alike. The item specifications did not say.
5. **Strike levels** (7.3). The Quarrymen’s Dynamite’s strike stays level 1 at any count. It widens ranks, not its strength against Ironclad. Giant-killer's strike is level S. The Ironclad, Giant-killer, Grudge and the Quarrymen’s Dynamite specifications now read one contest.
6. **St. Wren’s Candle Stubs x2 against a 3 with Forgery-sense.** The clearing level is 0 whatever the piece's natural level (7.2). The Forgery-sense specification's "a 3 with sense counts 2" now applies only without St. Wren’s Candle Stubs.
7. **The Eyes.** The Hand Mirror x2 and the Masonry Lens share one per-Eye count and one mirror check on the watched side (7.7).
8. **One forgetting** (7.5). Marked x3 refuses the Catalogue's and Planchette's re-hides and St. Wren’s Candle Stubs x3 as well, which the Marked specification did not list.
9. **Comparison reach.** The relic and the pass 8 ability fire once with the larger radius (7.6).
10. **Barricades.** Engineer's Kit takes Mason's stronger guard (7.9), so both use one filter.
11. **The Leaf's extra exposures skip your Volume.** The first exposure is drawn as today, so one copy is unchanged (the review withdrew the change at one copy and its question).
12. **The Witch Bottle under the Glass** cracks before it breaks. If the owner keeps it at once a descent, the Glass leaves it alone.
13. **Two-faced's extra free disguises stay private.** The specification said "the AI's chooseDeploy reads the same free count". That holds for the AI's own pieces. For the player's pieces, Deduce does not use the count, so nothing is misled (3.7).
14. **Legendaries rotate** instead of once a descent (question 8). Without that, a second Thimblerigger’s Cups could never be offered.

---

## 10. The screen (the Lamplit Archive)

- **The count mark.** The letter x and digits in the pixel font, on a new brass plaque `plq-count` drawn in `js/skin.js`. It is nine-slice, 2 CSS px a pixel, lit from the top left, and is added to `tools/skin-preview.html`. No × sign and no unicode icons.
- **Held and effective.** The plaque shows the effective count:
  - in brass when it equals the held count;
  - in violet (`tag-eld`) when the Glass or the Press raised it.
  - The relic's card (opened by a tap or its key, so it works on a phone, where `title` tooltips never show) says both: "Held 2. The Twin Glass doubles them: counts as 4." The `title` repeats it for a mouse.
  - With one copy and no doubler there is no plaque.
  - **At most three glyphs after the x** (the review's fix: under two Glasses and two Presses a count reaches 256, and the stored bound is 1048576). Up to 999 the number is printed; above it the plaque prints `x999` with a one-pixel-high bar drawn over the digits (a pixel mark in `js/skin.js`, not a character), and the card prints the full number. The x and three digits of the pixel font (3 by 5 pixels, 2 CSS px a pixel, one pixel apart) are 30 CSS px, inside the 32 px icon, so the plaque never widens the relic bar.
- **Relic bar** (ui.js:833): one button per id from `relicCounts`, with the plaque at the icon's bottom right. Its card prints `stack.line(n)`. Grouping keeps the bar as wide as today's for the same distinct relics: `.relics` already wraps (`flex-wrap`, css line 180), at about ten 34 px buttons a row at 390 px. Holding every one of the 36 distinct relics fills four rows of the header on a phone; that is true without stacking, and copies add no width.
- **Stand down** (7.8): a button beside the fight's actions while a stacked extra move is armed, "Stand down (X): end this turn here", in the same plate as the other action buttons, so it takes one row slot at 390 px.
- **Reward, trader and find cards** for a held relic add "You hold 2. A third:" above the text, which is `stack.line` of the count after taking it.
- **Army tab and piece card** (`quirkChips`, `quirkLines`): duplicates are grouped, "Steady x2", with the x2 line. Doubled by the Press, the plaque is violet "Steady x4". Hidden horrors are unchanged.
- **Rules in force:**
  - one entry per id, with " x4" when the effective count is above 1;
  - the Lantern reads "(k of n free spent)";
  - the doublers have entries of their own;
  - the horrors' doctrine lines print counts above 1.
- **How to play**, one paragraph under the relics: "Relics and abilities stack. You may hold any relic, or teach any piece any ability, more than once; each copy adds to the first, as its card says. The same one comes a little less often the more you hold. Two rare relics double: the Twin Glass every other relic, the Copying Press every ability on your pieces."
- **The piece's rules text** (`Content.rules`) prints the n-copy forms when the count is above 1.

The screen stage is not done until it has screenshots of the relic bar with x2 and x4, a held card, a piece card and Rules in force, at phone and desktop width.

---

## 11. The playtest bot and telemetry

- **Worth of a duplicate** (players.js:700-800): `relicWorth = base x dupFactor`, where k is the copies held:
  - `add` items: `0.8^k`;
  - `custom` items: `0.6^k`;
  - `mult` items: 1;
  - 0 at saturation.
  - The tag-sharing term is not counted again for a duplicate.
- **The doublers' worth grows with what they would double:**
  - `twinGlassWorth = 0.6 x Σ relicWorth(id) x copies x F`, over the other relics held;
  - `copyingPressWorth = 0.5 x Σ ABILITY_WORTH[tier] x copies x abilityMult`, over the last lineup.
  - Both are near 0 on Floor I.
- **Abilities.** `abilityWorth` counts each later copy at `0.8^(k-1)`.
- **Count fixes in the bot:** the Lantern's free count (players.js:57) and the trap's `moveOnce` (189).
- **A descent's length for the bot.** Witch Bottles bought again and again (and doubled by the Glass) turn each lost fight into a retreat to the step before (run.js:1190), so a bot that cannot win a fight can retreat and lose for as long as it has charges. A player has Abandon the descent (ui.js:2316); the bot gets `cfg.maxFights` (default 120, about four times a descent's fights), after which `playDescent` ends the run as `reason: 'bound'`, counted apart in `analyze.js`.
- **Standing down.** The bot's search treats Stand down as a candidate beside the moves under the lock (7.8).
- **Telemetry:**
  - cards record `held` and `eff`;
  - a run records `stacks: {relics, relicMult, abilityMult, abilityCopies}`;
  - `analyze.js` gets a `stacking` section: duplicate offer and take rates, copies held at the end, the win rate with and without a doubler, turn-limit endings in runs with any count of 5 or more (a soft-lock watch), and the longest turn.
- **`batch.js --hold id:n` and `--glass n`** measure a stacked build directly.
- **Targets to report, not to tune by:**
  - a duplicate offered on at least 15% of reward screens by Floor IV;
  - a doubler offered in 30 to 50% of descents;
  - no relic taken on more than 70% of its duplicate offers.

---

## 12. Tests

**`test/stack.test.js`** (new):
1. Every `RELICS` and `QUIRKS` record has `stack` with `kind` in `add`/`mult`/`custom`. A `custom` record has `line(n)`. `max` is null or an integer of 2 or more.
2. `line(n)` for n = 2, 3, 5 and 20 is a non-empty string, and n=2 differs from the one-copy text. No em dash, no ×, plain ASCII except the game's apostrophe.
3. An `add` relic: `relicEffects(Array(n).fill(id))` is n times the one-copy value, with no boolean `true` except a key declared in `stack.flags`.
4. **The sweep, in two tiers (the review's fix).** Measured on base6, an AI-against-AI fight with no relics takes 0.85 s on average and 1.4 s at worst (18 fights, floors I to VI, `stack/timeai.js`). The full sweep as first written (about 36 relics and some 100 ability-and-piece pairs, x 4 counts x 2 sides x 6 floors x the doublers on and off) is some 13,000 fights, about three hours: too long for `npm test`, and 1.5 s a fight would fail on the baseline's slowest fights.
   - **In `npm test`:** every relic and every ability (on one piece it fits, chosen by the test) at n = 20, held by both sides at once, one fight each on a board that rotates through the six floors by the item's index; then one fight with everything at n = 20 and two Glasses and two Presses on the player's side. About 50 fights, under a minute.
   - **`npm run sweep`** (new script, before a release, as Wrenhaven's battery): the full grid of n = 1, 2, 5 and 20, both sides, every fitting piece, every floor's first layout, doublers on and off. It may be run in shares (`SHARE=k/4`).
   - Both tiers check legal play within a simulation budget and scale the runtime allowance by the number of steps performed (12.5 ms a step; 16 for the npm tier's everything fight, which since the action economy's pass 2 plays every flagged ability under its flag).
   - After every move it passes the never-misleading check: no fact or zone on either view is false.
5. **One-copy equivalence.** A fixture of `outcome()` is taken before stage 1 and must equal the table after every stage. Every type pair against every subset of what `decide` reads is too large (11 x 11 types x 2^6 ability subsets a side x 2^7 mods a side is some 10^11), so the fixture is: every type pair with each single ability and each single mod on either side, every pair of them on the same side, and 200,000 seeded random combinations of the rest. It is a JSON file of results, about 3 MB, written once by `test/fixtures/mk-outcome.js`. The sets include a 3 with Forgery-sense against a Barbed trap (7.2) and an Ironclad piece attacking (7.3).
6. **Saturation.** A run with 30 Glasses and 30 Presses round-trips through JSON with no `null` count, and no state array is longer than `fightBound`. With the Signaller’s Flags and the Fallen Officer’s Sword under two Glasses, `maxMoves` is at most 3 + the side's living pieces and a chain's stored length at most `chainBound`.
7. **Standing down.** An armed extra from a stacked count (the Fallen Officer’s Sword chain at x2, Fleet x2, the Signaller’s Flags x2) can be stood down and the turn passes; at one copy no Stand down is offered and an armed extra is compulsory as today. The AI and the bot stand down in a position where every move under the lock loses material.

**`test/doublers.test.js`** (new) checks:
- The Glass factors: x1 gives 2, x2 gives 4, and it never counts itself.
- The Glass doubles the start relic, provisions, Standing Orders and the Press: Glass x1 with Press x1 gives abilityMult 4.
- The Press factors: x1 gives 2 and x2 gives 4.
- Marked and the doctrine are not doubled. The Burglars start with the Plaster Mask and the Spare Plaster Mask (`STARTS.burglars.relics`) and a doctrine `masks: 1`: today `masks` is 3; under one Glass it is 1 + (1 + 1) x 2 = 5. (The first draft said 3, forgetting the Spare Plaster Mask.)
- Every row of the table in 7.11, and `relicEffects` with 30 Glasses and 30 Presses gives `relicMult` and `abilityMult` equal to `MANY`, never `Infinity` or `NaN`.
- A different Standing Order replaces every copy.
- The FIRED lines, `rulesInForce` and the `relicCounts` order.

**Changes to existing suites:**
- **draw:**
  - held relics are offered (Lantern x2's share is 0.64 ± 0.05 of an unheld uncommon's over 20,000 draws);
  - a held Thimblerigger’s Cups, alone in its rarity, is offered at 0.8 ± 0.05 of its unheld chance (the rarity share, 4.2), on the lane and on the master's third card;
  - `LEGEND_TAKEN` halves another legendary, not the one held;
  - with nothing held, the rarity odds are exactly today's;
  - legendaries rotate;
  - a saturated item is never drawn;
  - the shelf never shows one provision twice;
  - the bottle price grows, once the owner agrees.
- **rewards / nocaps:**
  - `gainWhy` allows a held ability;
  - Teach shows two different abilities;
  - the 0.8^k weight is measured;
  - another piece's copies do not change it;
  - `keepAbilities` works per copy;
  - Cleanse removes one Mark;
  - refits are offered to a Steady piece.
- **army:** `unitStrength` counts held tier-3 copies and ignores the Press.
- **run:** a v5 save migrates and resumes mid-fight; a v5 save holding an unbroken Witch Bottle migrates to `bottlesBought: 1`; a v4 save still runs `migrate5` and then `migrate6`, and a v5 save never runs `migrate5`.
- **Each relic's own suite** gets its x2 cases on both sides, from section 8.
- **rules:**
  - views carry the counts, `relicMult` and `abilityMult`;
  - the odds and the engine agree;
  - a hidden piece's copies stay off the opponent's view.
- **bot:** worth falls with copies and is 0 at saturation, and a doubler's worth grows with the build; the bot and the AI use each trade source at most once a turn (3.7); `cfg.maxFights` ends a bottled descent.
- **Speed:**
  - `decide` with the precomputed maps is within ±10% of today over a million calls;
  - a fight with every relic at n=20 on both sides finishes in under 5 s (the baseline's slowest fight is 1.4 s);
  - `steadyOf` counts the quirks in the one pass it already makes over them (no extra `slice`), so a piece with 280 entries (14 abilities x 20) costs one loop of 280 per attack considered, not one per ability read.

---

## 13. The rule for every future relic and ability

Every record declares how its copies stack:
```js
stack: { kind: 'add' }                                         // every value is a count; n copies = n x one
stack: { kind: 'mult', line: n => '...' }                      // each copy multiplies (the doublers)
stack: { kind: 'custom', max: 3, line: n => '...', flags: [] } // its own rule; flags stay one flag at any count
```
- `line(n)` is the sentence printed for n of 2 or more.
- `max` is the effective count past which a copy adds nothing.
- Rule code reads counts through `Engine.copies` and `Engine.quirkN`, never through `!!m.x`, for anything that should grow.
- The new item follows section 2's shapes and section 7's shared rules (one tie score, one draw-back order, one forgetting, one reach, one barricade guard).
- `stack.test.js` fails a record without a declaration, an `add` record with a boolean mod, and any record whose n=20 fight throws, hangs or misleads.

CLAUDE.md gets one line under "No caps": "Every relic and ability stacks: each declares how (`stack`), and `test/stack.test.js` checks it; counts saturate where nothing more could happen." ROGUELIKE.md section 5 gets a "Stacks:" line for each entry, and section 10 records the decision.

---

## 14. Build stages

Each stage ends green on `npm test`, and is committed and pushed to the session branch and to `main`. Stages 1 to 3 change no rule at one copy.

1. **Counting core (3 h).**
   - Take the one-copy fixture first.
   - `copies`, `MANY`, `fightBound`, `quirkCount`/`quirkN`, `setUndoubled`.
   - `MOD_DEFAULTS` as numbers. `relicEffects` counting, with the doubler arithmetic present but no doubler relic yet (`2 ** Math.min(20, k)`, clamped before each product). Relic mods as numbers. `relicCounts`/`effCount`.
   - `giveRelic` pushes copies; a different Standing Order replaces; removal takes out one copy.
   - Save v6, the guarded chain `migrate5`/`migrate6`. Bounded `withdrawSources` and `fillUses`.
   - A `stack` declaration on every record.
   - `stack.test.js` items 1, 3, 5 and 6.
2. **Offers (3 h).**
   - `STACK_FADE`; weighted `relicPool`/`relicDraw` with the rarity share and `LEGEND_TAKEN` for other legendaries only; legendary rotation; `addsNothing` from `max`; event gates dropped; the shelf drawn by weight.
   - `gainWhy`, `rollAbility`, Teach, Study, refit, `keepAbilities`, Cleanse and the Marked event.
   - The Witch Bottle as charges, if the owner agrees.
   - The draw, rewards and nocaps tests.
3. **Uses and charges (3 h).** The Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise, the Pilot’s Sounding Lead, the Runner’s Field Notes, the Missing Courier’s Dispatch, the Masonry Lens (per-Eye counts), the Lantern, the Plaster Mask and the Spare Plaster Mask, the Hobnailed Boots, the Wreckers’ False Light, the Draft Wheel, and the four provisions. Their x2 tests on both sides.
4. **Reach and ladders (4 h).**
   - `hiddenWithin` and the three comparison relics; the Prodding Rod; Soft Shoes (span functions); the Netmender’s Pincers walk; the Quarrymen’s Dynamite; the Pedlar’s Barrow with `moveMay`.
   - St. Wren’s Candle Stubs, the Catalogue and the Planchette (`drawsBack` with the real result; the hide at 3); the Hand Mirror; the Leaf; the Thimblerigger’s Cups.
   - The never-misleading sweep for each.
5. **Abilities and the contests (4 h).**
   - `fightOpts` maps and the tie score (7.1), which includes the Star.
   - Clearing and barbs (7.2); strikes, Ironclad and revenge (7.3).
   - Light-footed, Wary, Fleet, Two-faced (`freeMasks`), Creeping, Shade and Marked.
   - The `decide` speed test.
6. **Extra moves (3 h; question 7's default unless the owner says otherwise).** `maxMoves` with its bound, `chainBound`, the counted exemption, the Fallen Officer’s Sword chain, Stand down (the action, its button and key, the AI's and the bot's use of it), `doubleMovers.times` and the AI's reach. If the owner keeps three moves, the Fallen Officer’s Sword’s card says "up to three moves in all", and Stand down is still built for Fleet's extra runs.
7. **The doublers (3 h).**
   - The two records, the `fightStart` entries and FIRED text.
   - Port the icons with `node tools/port-wrenhaven.js ../wrenhaven`.
   - Coach tips; `doublers.test.js`; the sweep with the doublers on.
8. **The screen (3 h).** `plq-count`, the grouped relic bar, held cards, piece cards, Rules in force, How to play, the piece rules text. Screenshots at both widths.
9. **Bot and telemetry (3 h).**
   - `dupFactor`, the doubler worths, the count fixes, the telemetry and analyze section, and `--hold`/`--glass`.
   - A 40-run smart batch per party, plus one with `--glass 1 --hold lantern:3`, reported as numbers and not tuned.
10. **Docs (1 h).** HANDOFF, the ROGUELIKE.md 5 "Stacks:" lines and the section 10 record, the CLAUDE.md lines, the README paragraph.

The planned pass 6 to 8 items are built later with the declarations in section 8.4. They do not block this work.

---

## 15. Decisions taken without the owner, and the questions for him

**Taken here (he can reverse any of them):**
- The fade is 0.8 a copy, one constant for relics, provisions and abilities.
- The fade counts held copies only.
- For abilities, only the same piece's copies count.
- Saturation is a storage bound (`MANY`, `fightBound`, the board).
- The tile and icon choices.
- A barb that holds counts as a trap kill.
- The Quarrymen’s Dynamite’s strike stays level 1.
- One forgetting, one reach and one barricade guard.
- Reveal prices per use never fall with copies.
- Host strength counts held copies and ignores the Press.
- The fade reaches the rarity roll (`share`), so a copy cuts an item's own chance by a fifth even when it is alone in its rarity; `LEGEND_TAKEN` halves other legendaries, not the one held (4.2).
- Stand down: an armed extra move granted by a stacked count may be refused (7.8). At one copy nothing changes.
- `maxMoves` and a counted chain are stored within `3 + living pieces` and `chainBound` (3.4, 7.8).
- The AI and the bot use each trade source at most once a turn (3.7).
- The Leaf's first exposure is as today; only its extra exposures skip the Volume (the first draft's question 10 is withdrawn).

**Questions** (each with the build's default unless he says otherwise). The review sorted them: only 6 goes against a decision he has written down, and only 3 reads his words of 2 December other than literally. The rest follow from his words, or from keeping every one-copy result, and are listed so that he can overrule them.

*Needs his word:*
- **6** sets aside his 1 December "the Witch Bottle (once a descent)", which ROGUELIKE.md 6 gives as the reason it waits for Floor III: "a lost fight ending the descent makes it the strongest single item in the game". His 2 December words cover every relic, and a provision is a relic in the code (`RELICS.witch_bottle`), so the default is charges; but he named this one limit himself the day before.
- **3** leaves Marked out of "doubles all your pieces abilities". Marked is held in the same list as the abilities (`QUIRKS`, `u.quirks`) and shown among them, so the literal reading doubles it. The default spares the player, since doubling a curse only hurts and the Press would then punish exactly the pieces the "Lie down a while" event marks.

*Follow from his words (defaults stand unless he says otherwise):* 1, 2 and 4 are the literal reading of "doubles all your relics" (the Press is a relic; a second Glass is another copy, and copies of a factor multiply; a doctrine is not a relic); 7 follows from "no caps", since three moves a turn is not one of the limits he kept; 8 and 9 follow from "an unlimited number of times" (a legendary dealt once a descent could never be taken twice; a copy that changes nothing is a dead card); 5 keeps every one-copy result.

The questions, numbered as before:
1. **The Twin Glass doubles the Copying Press.** One of each makes abilities count x4. Default: yes.
2. **A second doubler doubles again** (x4, x8). Default: yes. The alternative is x3, x4.
3. **Curses are not doubled** (Marked). Default: not doubled.
4. **The party doctrine is not doubled.** Default: not doubled.
5. **Ties go to the strongest single claim**, not the sum of claims. Default: the strongest, which keeps every one-copy result.
6. **The Witch Bottle becomes charges at a growing price** (110, 165, 250 silver), against his 1 December "once a descent". Default: charges. If not, it stays one a descent, neither stacked nor doubled.
7. **Three moves a turn.** May an extra that counts itself down pass the limit? The Fallen Officer’s Sword x3 and above and the Signaller’s Flags want it. Default: yes. If not, the Fallen Officer’s Sword stops at x2. *Answered 7 December 2026: your turn has no limit of moves at all; the horrors' keeps it.*
8. **Legendaries rotate** instead of once a descent. Default: yes.
9. **A copy that would change nothing is not offered.** Default: yes.

Files: this document (reviewed copy at `design/stack/STACKING.md`; the first draft at `design/STACKING.md`); `stack/ARCH.md` (the architecture it builds on); `stack/modreads.txt` (every read of a relic mod key), all in docs/design-support/ (some study files were not kept) .

---

## 16. Review

The skeptic's pass, read against base6 (commit 1e211bd). Every claim below was checked in the code; three were measured with scripts in `design/stack/` (`timeai.js`, `timeq.js`, `dedbench.js`).

### Checked and found sound
- **Coverage.** Every record in `content.js` has a row: the 34 relics (one start, 14 common, 8 uncommon, 5 rare, 1 legendary, 5 provisions), the two doublers, and the 14 entries of `QUIRKS` (13 earnable and Marked). The planned items of passes 6 to 8 have declarations. Retired relics are paid back per copy by `sanitize`, as today.
- **The horrors never cheat.** The horrors carry no abilities (`enemyArmy` gives none) and no run relics, so the Press and the Glass act on the player's side only; their "horrors' version" report lines are for safety. Opponent views keep `withdraws`, `moveOnce`, `withdrawFrom` and a hidden piece's quirks out (`viewFor`, engine.js:1540-1560), so Wary, Creeping and barb counts stay private until a fight reveals the piece. Every count the AI reads (`stepReach`, `farTypes`, `doubleMovers`, `dispatchRisk`, `abilityMult`) is in the public mods or memo.
- **Termination.** Turns are bounded by `maxTurns`; moves in a horrors' turn by `maxMoves` and `chainBound`, and in yours by each source's own printed limits (twice a fight, once a turn, a counted chain), with no cap past them (the owner, 7 December 2026); rule firings by the once-an-event key and the depth guard (section 2's new sixth rule). Every charge is spent on use. A sealed Volume (St. Wren’s Candle Stubs x2, rings of Barbed traps, Ironclad at MANY) ends at the movers check or the turn limit, scored by the share of strength.
- **Chances and prices.** Every chance stays in 0..1: the fade is 0.8^k, the share is a ratio of weights, `LEGEND_TAKEN` a factor of 0.5. No item has a chance of its own in a fight; the draw-back, tie, clearing and Ironclad rules are certain, and the odds on screen already show certainties as such. Prices per use never fall.
- **The Quarrymen’s Dynamite, Smelling Salts, Soft Shoes and the Netmender’s Pincers.** The Quarrymen’s Dynamite’s `>= 7 - n` is right (silver_dagger already lets a 1 kill the 6, engine.js:1001), so its last useful copy is 5. The worst sighting costs 3 + 1 at depth 4 (`revealCost`, run.js:900), so Salts' max of 4 is right. Soft Shoes and the Netmender’s Pincers at 6 are right on an 8-square line.
- **Speed.** An AI-against-AI fight on base6 takes 0.85 s on average and 1.4 s at worst (18 fights). Pieces carrying 80 ability entries each made no measurable difference (0.98 s against 0.80 s, 6 fights each: noise). Deduce with 16 hidden horrors and up to eight comparison firings, each splitting them at a different rank (what Last Telegram and Captured Orders at radius 14 would give), takes 5 ms on average and 38 ms at worst a call.

### Changed in this copy
1. **Barbs broke the one-copy invariant** (7.2). A 3 can hold Forgery-sense (a promoted 2 or 1 keeps it), and `e = b - (L - 1)` let it blunt a barb at one copy, where today it falls with the trap. Now only copies of sense past the first blunt a barb: `e = b - max(0, N(sense) - 1)`.
2. **Extra moves were compulsory and unbounded** (7.8, 3.4). An armed extra keeps the turn until it is made (engine.js:1218-1221), so the Fallen Officer’s Sword chain of n was n forced moves, and under two Glasses 2^20 of them: a hang for the AI and the bot, and a forced walk into a trap for a person. Added **Stand down** (a free action, offered only for an armed extra granted by a stacked count, so one copy is unchanged), `chainBound` for a counted chain, and a bound on `maxMoves` (3 + living pieces). Without that bound, the Signaller’s Flags under the Glass made `fightBound` 60 x 2^20 and the storage bound meaningless.
3. **The fade did nothing to a rarity of one** (4.2). The Thimblerigger’s Cups is the only legendary until pass 7, the rare rotation often leaves one fresh rare, and the master's third card asks for a legendary outright: weights inside the rarity could not lower a held Thimblerigger’s Cups’ chance at all. The fade now also weights the rarity roll (`share`), so each copy cuts an item's own chance by a fifth in any pool; with nothing held the odds are exactly today's. `LEGEND_TAKEN` now halves only other legendaries: applied to the one held, it and the fade together cut a second Thimblerigger’s Cups to 40%, "a lot".
4. **The Leaf no longer changes at one copy** (8.1, 9.11). Its first exposure is drawn as today, Volume included; only the extra exposures skip the Volume. The first draft's question 10 is withdrawn, and the invariant has no exception.
5. **The save migration** (3.5). `migrate6` counts an unbroken bottle still held (`bottlesBought` = broken + held); the old `migrate` runs for version 4 only, or a v5 save would have its lineup re-read from a mid-fight board; `turnedEye.closed` holds `[r, c]` arrays, not strings, and is keyed `r,c` with a count of 1.
6. **The Pedlar’s Barrow x2 moves traps far** (3.7). `moveMay` alone left Deduce ruling a walked trap out by the far test; `farTypes` now gives `{ mine: n }` at n of 2 or more.
7. **Arithmetic** (3.4). Factors are `2 ** Math.min(20, k)` and clamped before each product, so nothing reaches `Infinity` (`Infinity x 0` is `NaN`, which reads as false and would switch a relic off unseen).
8. **The once-a-fight exceptions and the 13** (7.10). Listed in one table: the four once-a-fight relics, Wary, Creeping, Fleet's and Shade's new uses, and Forward! (already an exception). Sleight, Raise, Steel and the doctrines stay once a fight; the 13-piece field cap is untouched.
9. **The doublers' arithmetic** (7.11). A table for G and P from 0 to 3. The Glass also doubles the Leaf's price, which is part of its rule; prices per use are never doubled. The card says so.
10. **Free actions with many uses** (3.7). The False-Bottomed Valise can trade the Volume back and forth n times in one turn. The AI and the bot use each trade source at most once a turn (a policy of the programs; a person may repeat), and the bot gets `cfg.maxFights` for a descent kept alive by many bottles (11).
11. **The sweep's size** (12). As written, some 13,000 fights, about three hours, with a 1.5 s limit the baseline's slowest fight nearly meets. Now about 50 fights in `npm test` and the full grid in `npm run sweep`, each fight under 5 s or four times its no-relic twin. The one-copy fixture is a defined sample (every single and pair, plus 200,000 seeded combinations), not every subset (some 10^11).
12. **The screen at 390 px** (10). The count plaque prints at most three digits (`x999` with a drawn bar above it past 999), held and effective counts are on the tapped card (a `title` never shows on a phone), and Stand down has a button and the key X.
13. **Smaller corrections.** Giant-killer's max is per piece, `max(1, 8 - rank)`, while no horror carries Ironclad; the Runner’s Field Notes’ picks stop at the hidden front row; the Burglars' doubler test expects 5, not 3, because they start with the Spare Plaster Mask as well; section 2 states that a count never makes a rule fire more often.

### What truly needs the owner
Two of the nine questions (section 15):
- **Question 6, the Witch Bottle.** The design sets aside a limit he named himself on 1 December ("the Witch Bottle (once a descent)") for the strongest single item in the game. His 2 December words cover it, since a provision is a relic in the code, so the default is charges at 110, 165, 250 silver; but only he can say whether this one limit stays.
- **Question 3, the Marked curse.** "Doubles all your pieces abilities" read literally includes Marked, which sits in the same list. The default leaves it out.

The other seven follow from his words or from keeping every one-copy result, and the build may take their defaults.


## 17. The owner's answers (2 December 2026)

Asked about Q6 (the Witch Bottle as charges at 110, 165, 250 silver, setting aside "once a descent") and Q3 (the Copying Press leaves curses such as Marked undoubled), the owner answered "both are fine". The two one-copy changes (legendaries may be offered again; tie claims take the strongest single claim) and every other default in section 15 drew no objection. The build takes every default.

## 18. The action economy's ceilings (7 December 2026)

The flagged revisions (docs/ACTION_ECONOMY.md section 3) stack as every relic does: each copy raises its own limit (a
use a fight, a turn, a kept action), read through `Engine.copies`, so the Twin Glass and the Copying Press multiply them.
What no count can pass: a source never triggers itself. The horrors' side also stops at six grants from a source in a
turn, sixteen in all, eight moves, and the emergency guard ends a horrors' turn of 48. Yours has none of those ceilings
(the owner, 7 December 2026: "the AI needs a limit for amount of extra actions they can make per turn, but the player
should not. Do not limit the players fun or ability to make a broken build"): each of your sources stops at its own
printed limits and no-self-triggering, and test/revisions.test.js still runs a Bayonet held `Engine.MANY` times to one
move and one strike.

Pass 2's abilities, fittings, refits and tide-marks (docs/ACTION_ECONOMY.md section 12) each declare their stacking in
js/content.js: most `add` (each copy one more use a fight, one rank, one square, one part, one steam, one redraw); four
stop at one copy (`custom`, max 1: Burrower, Emergency Valve, Auxiliary Drive, and the mutations as before). Their
counts are read through `Engine.quirkN`, and a count kept for one soldier follows the soldier through Sleight's trade.
