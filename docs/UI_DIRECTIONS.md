# One interface, six floors: the UI and art overhaul

The owner asked (8 Dec 2026) for "a total UI/art overhaul": several directions to choose from, and the
interface's parts brought together "so they stop looking like eclectic features but a unified whole"; then
"each floor to have its own distinctive map and battlefield art flavor/direction".

The prototype is `tools/ui-directions/` (open `index.html`, no build step; on Pages,
`https://djmbenga1.github.io/Stratego/tools/ui-directions/`). It draws seven screens (fight, map, spoils,
army, title, How to play, the kit sheet) in four art directions on six floors, all from one markup, the
game's own sprites and its own words. Nothing in the game changes yet: the prototype is for choosing.

**The owner's choices (8 Dec 2026):** direction **D, Enamel & Signal** ("the UI is fine with the enamel and
signal"); the **Salt Catacombs' map on every floor** ("it looks so good"), each floor carved in its own
matter; the battlefields as they are; and the **spoils cards redrawn**, without the bright cards (section 6).
The gallery opens on Enamel; A to C stay for comparison.

Views (buttons at the top, or the URL):
- **One direction** (`?view=dir&d=lantern`): every screen in one direction, on the floor you pick.
- **Compare directions** (`?view=compare&s=fight&f=3`): one screen in all four directions.
- **The six floors** (`?view=floors&d=archive`): each floor's map and battlefield, with its idea.
- **Today** (`?view=today`): the game as it draws these screens now, with the audit below.
- `&full=1` opens one screen at its real size (1440×900); `d`, `s`, `f` pick direction, screen, floor.

## 1. Why the game looks eclectic today

Each feature was skinned well when it was added, but separately. Counted in `css/style.css` today:
167 skin assets in use, 6 button plates, 7 tag plates, 15 card frames (kind × rarity), 3 panels plus a
paper and 2 insets, 6 rank and count plaques.

- **Five materials compete.** Oak and brass frames (map, army, the wheel), violet stacks and drips (every
  room), cards on three tinted papers (blue recruits, pink relics, bone upgrades), a cream manuscript (How
  to play) and a green-stone board.
- **The HUD changes shape.** It spans the window in a fight and shrinks to a centred bar elsewhere; the tabs
  say Map and Army on the map but Army overview in a fight.
- **The fight scatters its controls.** The fight's name, turn and log sit in the left column above your army;
  Start fight and the setups stack above the right column; Actions and Fight Rules are text tabs.
- **Every floor's map is the same sepia chart**, and every board sits in the same frame, though the floors
  already have their own ground and blocks.

## 2. The unified kit (the same in every direction)

One part for each job, built once and used everywhere. A direction changes only what the parts are made of
(the frames, textures and type), never which parts exist or where they go.

| Part | Class | What it is for |
| --- | --- | --- |
| HUD | `.hud` | The same bar on every screen, full width: the floor's crest (number and name), sanity, silver, relics, the screen tabs (Map/Fight/Spoils and Army, with keys), Rules and Menu. |
| Panel | `.panel` + `.ph` | Any column or block of information: a heading, one label line under it, a rule. Army columns, the master, kit sheets. |
| Inset | `.inset` | A recessed list inside a panel (the army list on the kit sheet). |
| Card | `.card` | Everything you read and choose: offers, relics, pieces, How to play. One paper for all of them; the kind (Piece, Upgrade, Relic) and rarity ride on the card's header band, not on a different paper. |
| Buttons | `.btn`, `.btn.s`, `.btn.p`, `.btn.sm` | Primary (the one thing to do next), secondary, a power (Forward!, Steel), small. Every button shows its key. |
| Tab | `.tab`, `.tab.on` | Screen and page switching, in the HUD and in How to play. |
| Tag | `.tag` + `you` / `foe` / `bad` | A rule's name: plain, yours (an ability), theirs (a master's rule), bad (Vulnerable). |
| Plaque | `.plaque.you` / `.foe` | Whose turn it is. |
| Board token | `.pc` | A piece on the board: figure on a base over a hard shadow; brass base yours, violet a found horror, slate a hidden one; a rank plaque, a pencil mark (≤4), the chosen frame, the attack odds. |
| Chip | `.chip` | A small piece portrait in the army columns (unknown dimmed, fallen struck through). |
| Meters | `.stat`, `.tube` | Sanity (a tube) and silver. |

**Three levels of type, one body face:** display (screen titles, the logo), section (panel headings, card
names), label (small capitals for counts and headings of lists); body text for everything that explains.

### Layout grammar
- **Every screen:** the HUD on top; under it a body grid of rails (252 px) and a stage.
- **Fight:** your army in the left rail, theirs in the right, rank by rank (rank numbers in one 30 px column).
  The stage holds, top to bottom: the fight's state (its name, the turn plaque, the two action slots, the
  turn number, then the last thing that happened on one line), the board as large as the stage allows, and
  the actions (powers and Fight rules on the left, End turn on the right). Nothing else is on screen.
- **Map:** your army (compact) left, the floor's map in the stage, the master and the floor's rules right.
- **Rooms (spoils, trader, recruits, Reading Room):** your army left; the room's title, one line of state,
  the offers as cards, then Pass and the room's other choices.
- **Army:** the party's header (figures, doctrine, signature, track), piece cards by rank, then relics.
- **Pages (How to play, Fight rules):** a card over the dimmed screen, tabs and Close in its head.

## 3. Four directions

All four follow the pixel rules of `docs/ART_DIRECTION.md`: one logical pixel is 2 CSS px, nine-slice frames,
lit from the top left, no CSS gradients, glows, rounded corners, emoji or unicode icons. Their frames,
textures and plates are drawn in `tools/ui-directions/directions.js`.

**A. Archive, Bound** (oak, brass and bone). Today's Lamplit Archive with the clutter taken out: one oak frame
weight, one brass button, one bone card, violet kept for the horrors alone. Jacquard 24 for display, Jersey
10 for labels. The safest change: it is the art direction the game already has, made consistent.

**B. The Expedition Ledger** (ink on paper). The interface is the expedition's notebook, light and legible:
ruled pages with a red margin, index cards, ink-stamp buttons. Each floor's board is a photograph mounted in
it with black photo corners, and its map a plate pasted in. Jacquarda Bastarda 9 and Jersey 10. The most
readable and the most different from today; dark floors sit in it like prints, so the floors read less as
places you stand in.

**C. Lantern & Shadow** (darkness and a brass edge). Almost no chrome: the floor's own backdrop fills the
screen, the interface is dithered shadow held by brass corner brackets, and only the cards and the board are
lit. Jacquard 24, Jersey 15 and 10. The floors carry the look; it is the closest to "little on the screen".

**D. Enamel & Signal** (enamel plates), **chosen**. Flat, graphic and fast to read, like the enamel signs of
a mill or a railway: black plates with a cream pinstripe, signal yellow for yours, violet for theirs, square
sign lettering (Silkscreen for display, buttons, tags and keys; Pixelify Sans for reading). Cards are dark
plates too (section 6). It needs care with long names: labels are set tighter than in the other three.

## 4. Six floors

Under any direction, each floor owns its place: the map, the board's housing, the backdrop, the light
colour, the dust, and its ink for labels. The floor's tiles and blocks are the game's own
(`t_f{n}_floor`, `t_f{n}_block`). Drawn in `tools/ui-directions/floors.js`; set with `--fl-*` variables.

**One map on every floor: the passages as they were dug** (the Salt Catacombs' map, chosen by the owner for
all six). The floor's own matter is the rock; the ways are cut through it as tunnels with a crust at their
edge, lighter where you went, marked where you walked; the rooms are chambers; small niches sit in the
walls. One renderer (`tunnels(MATTER.<floor>)`) draws all six; only the matter changes.

| Floor | The rock, the crust, the niches (the map) | The battlefield |
| --- | --- | --- |
| I. The Marrow Collection | Shelves of book spines; loose paper at the edges; your way in red ink; empty slots with a catalogue card. | Reading-room parquet boxed in a bookcase, book spines along its head. |
| II. The Bindery | Oxblood leather; gilt at every edge; your way picked out in gold; gilt fleurons; a gilt fillet and brass corners round it all. | The board bound in the same leather and gilt. |
| III. The Drowned Chapel | Black coursed stone; every way flooded, moss at the edges; stepping stones where you went; drowned grave slabs. | Wet stone with the tide at its rim, the Eye in the Wall, an arcade behind. |
| IV. The Salt Catacombs | Dark rock; salt crust; burial niches with skulls. | A salt floor in rough-cut stone with skulls at the corners. |
| V. The Tide Engine | Riveted plate; the ducts lined with copper; sparks where you went; vents in the iron. | An iron deck in a girder frame with a steam line along its head. |
| VI. The Sleeper's Vault | Living flesh with capillaries; the ways hollow veins lined with membrane; closed eyes in the walls, a few open. | Flesh-stone in a rim of the same membrane, eyes in its corners. |

Every map keeps the same reading order and the same states (done, here, open; the rest locked), so a
floor's look never hides what you can do next.

## 5. The decision

My recommendation was C, Lantern & Shadow; the owner chose **D, Enamel & Signal**. The rest of this plan
is written for D (it holds for any direction: only the frames, textures and type would differ).

## 6. Offers: the spoils cards, redrawn

The first spoils screen was disliked ("the spoils screens look really bad... I don't like the bright colored
cards"): bone-paper cards with yellow, green and black header bands and a yellow rare edge, crowded upgrade
rows, and the offers stuck to the top of an empty stage. The redraw:
- **Every card is a dark enamel plate**, lit along its top and left, with a pinstripe in its rarity's colour
  (common dull cream, uncommon signal blue, rare brass). No coloured paper, no coloured bands. The same plate
  serves the army's piece and relic cards and the How to play page, so cards stay one part.
- **The head** says the kind (Piece, Upgrade, Relic) and the rarity, the rarity also as pips (one to three).
- **The art window**: a recess with a dithered pool of lamplight on its floor; the piece, relic or upgrade
  stands in it at three times its size.
- **The body**, centred: the name; a piece's rank on its own yellow plate (and not again in the rules); what
  it does; its tags. No lore on an offer.
- **One way to take it**, at the foot of the card, with its key. An upgrade has no foot: one row for each
  soldier it can teach, the soldier's portrait, its role small and the ability large, and the row's key.
- **The card your keys are on** wears the board's own selection brackets and its button turns yellow; every
  other card's button is a dark secondary plate. At most one bright thing on the screen.
- **The screen**: your army on the left; the title, one line of state and the places filled; the three offers
  side by side; Pass and Dismiss a piece under them; the whole set centred in the stage.

## 7. Effects: blood on good kills, louder finds

The owner asked for visual effects (8 Dec 2026): blood spatter on good kills, and effects on spoils that grow
with the rarity of the find. They are prototyped in `tools/ui-directions/fx.js` and shown in the gallery's
**Effects** view (`?view=fx&fx=kill|upset|master|rare|legendary`), playing in a loop with a Replay button.

**How they are drawn.** Pixel art like everything else: one logical pixel to two CSS px, lit from the top left; what
flies moves on the screen's clock (60 a second or more) a logical pixel at a time, and the beats (flashes, blinks, a
seal's or a card's steps) count whole frames at 24 a second (owner, 9 Dec 2026: "60FPS and smooth as butter"). Light is dithered (an ordered 4×4 pattern), never a gradient or a glow;
the only translucent things are the flash (two or three frames) and the dim behind a legendary find, both one
flat shade, as the modal's backdrop is. Each scene is a pure function of time (`frame(t)` draws the moment `t`
seconds in), so it can be scrubbed or recorded frame by frame and nothing depends on the frame before.

**Kills, in three weights** (they follow the game's gratification tiers, `GRAT_TIER` in `js/ui.js`):

| Weight | When (in the game) | What you see |
|---|---|---|
| A clean kill | an ordinary capture (`attack`, `reveal`) | the loser flashes white, blinks and sinks; a small splash and a few drops on the stone past its square |
| A good kill | an upset, first blood, a combo (`upset`, `combo`) | a beat of stillness (the hit-stop), the horror breaks into pieces of its own sprite, blood sprays across its square, splashes onto the next one and pools; the board jolts 2 px; the word (Upset, First blood, Combo 2) drops in over the square |
| Master felled | the last blow of a master's fight (`master`) | a longer hit-stop, a flash over the whole screen, blood reaching the next squares, the screen shakes 4 px, then the title card |

The blood lands where the blow went: a splash at the far edge of the square (where the victor does not cover
it), spikes thrown that way with droplets past their tips, drops on ballistic arcs that land as splats with
tails, and a pool under the fallen piece. **Stains stay on the board for the fight** and darken as they dry
(the master scene shows two earlier kills' dried stains); a new fight starts on clean stone. A piece of
yours that falls is not splashed: the blood is the reward for the kill. Books and sung pieces do not bleed
(the game's `blood` list already leaves them out).

**Finds, each rarity louder than the last:**

| Rarity | Its arrival |
|---|---|
| Common | dealt (rising into place in steps), a puff of dust where it lands |
| Uncommon | the same, then a glint across its art window and blue twinkles on its pinstripe |
| Rare | dealt face down (an enamel back with a brass medallion); light gathers to it, it turns over with a flash, brass rays turn behind it and motes rise; its pips light one by one; the row jolts 2 px; afterwards a twinkle now and then |
| Legendary | the room dims and a pillar of light falls; the card comes down it face down, light gathers, it turns over with a flash over the whole screen, a ring, two-tone rays (gilt and vermilion), sparks that burst and fall and a 4 px shake; its pips each throw a spark; afterwards embers rise from it and a shine crosses its face now and then |

The legendary card is the fourth rarity colour: a gilt edge and a signal-vermilion pinstripe (`card-l` in
`DIRS.enamel`, `--rar-legendary`). The light passes behind the cards, the words and the buttons, never over
what you have to read.

**Rules for bringing them in.** Effects never wait for you: every key works at once, and any key skips to the
end state. The Animations setting and reduced motion turn off the shakes, flashes, hit-stops and moving
particles; the stains still appear (as they land) and the cards are dealt face up. Nothing new is written on
the screen: the words are the game's own (`GRAT_WORDS`), shown where they are today.

### Everywhere else the game moves

Then the owner asked where else the game could use animations, and to add them all (8 Dec 2026). Seventeen
more scenes are in the same Effects view, grouped as the game is: `fx-board.js` holds the board's and the
army's scenes and `fx-run.js` the HUD's and the descent's, on the same raster, rules and recording as the
kills and finds (`?view=fx&fx=<id>`, and `&f=<floor>` for the scenes that show a floor's matter).

| Group | Scene (`fx=`) | What you see |
|---|---|---|
| The board | A clash (`clash`) | both rank plates fly to the middle of the two squares and meet; the loser's plate cracks and falls. Three attacks: a win (a War Eagle 6 on a hidden Hive 5), a tie (both fall), and a drawn-back attack where the power that did it shows its own violet plate (Steel, for 3 sanity) |
| | A trap (`trap`) | a Counterfeit bursts in the floor's own matter (paper, gilt, water, salt, rust, flesh) and the board jolts; an Engineer defusing one makes it crack and crumble instead |
| | A relic fires (`relic`) | the relic's icon in the HUD jumps, its light runs to the piece it acts on and rims it: you always see which relic did it (the Bull's-eye Lantern drawing a Courier back) |
| | An ability fires (`ability`) | the pieces it needs are bracketed and joined, and the ability's tag shows over them (Formation winning a tie beside a friend) |
| | A power reveals (`reveal`) | a power's reveal develops in violet (an attack's flashes white): the Eye in the Wall opens, the hidden horror shows through it, the sanity it costs leaves the HUD, the Eye closes; a deduction's pencil mark is written onto a hidden piece |
| | A move (`move`) | pieces slide square by square, a run leaves a trail and a step hops; the turn's plaque turns over; a hidden horror glides and is marked as moved |
| Your army | A promotion (`promotion`) | the rank plate turns over to its new rank and a chevron rises (the Veterans' third kill) |
| | Extra actions (`actions`) | an earned action drops onto the action list as it is earned and is struck through when spent |
| | Sanity and silver (`meters`) | sanity drains a point at a time, each point falling off the tube; crossing into Shaken cracks the tube, shakes its icon and shows the state on it; silver counts up coin by coin, each coin landing in the purse |
| | A mutation (`mutation`) | veins grow over the piece's portrait, the figure ripples, the mutation stays on it (gills on the Sharpshooter's neck), the veins sink back and the mutation's tag is stamped onto its card |
| Between fights | A master wakes (`wake`) | the board dims but for its square, rings spread, the master rises out of the floor, then the title card says why |
| | A lost fight (`defeat`) | the piece that was taken breaks, the board goes dark from its edges in, your pieces topple one by one, then the title card |
| | The map's walk (`walk`) | the way to the chosen room is carved in the floor's matter as the You plaque walks it, and the rooms beyond open one after the other |
| | The descent (`descent`) | the old floor's rock falls over the screen in columns, the new floor is named, and the rock falls away below to show it |
| | The expedition wheel (`wheel`) | each turn rolls the portraits round and ticks the stops along; turns slow as they go and the wheel settles with a small bounce |
| | A rite is read (`rite`) | in a Reading Room the rite's sigil is drawn stroke by stroke in violet ink, flares once, and its price leaves the HUD (the HUD stays lit over the room's dim) |
| | A pact is sealed (`pact`) | a wax seal comes down on the pact's plate with the pact's sign pressed in, the card jolts, the wax spreads, spatters and cools darker, and the button reads Sealed |

The same rules hold for all of them: nothing waits for you and any key ends them; the Animations setting and
reduced motion leave only the end states (a plate showing its new rank, a carved way, a stamped tag); every
word shown is one the game already prints. A scene measures the screen only after its images and fonts have
loaded (a font only one screen uses loads at that screen's first layout and moves what is under it).

### In the game

The owner asked for all of them in the game (8 Dec 2026), with two changes: the rank numbers on the pieces and
the clash looked cheap next to the art, and the effects were hard to see. So the numbers became badges in each
expedition's own metal (`docs/ART_DIRECTION.md`, Rank badges), the clash became the badges flying together and
the loser's cracking, and every effect is drawn bigger and bolder than the prototype (lines and sparks two skin
pixels thick, larger splashes, a wider rim). They live in `js/fx.js` (the raster, the clock, the stains and every
effect, `FD.FX`), called from `js/ui.js` where the game already tells the event:

| Effect | Where `js/ui.js` calls it |
|---|---|
| Blood, a shattering, a crumble, a trap's burst, the blow's star, a master's white flash | `playClash` and `clashFalls` (a skipped clash leaves its stains) |
| Stains kept for the fight, dried after two turns | `fxStains`, after every full render |
| Finds dealt by rarity | `fxDeal`, when a reward, find, stair or recruitment screen opens |
| Sanity and silver | `fxMeters`, from the HUD's numbers; a new state of mind is named under the tube |
| A power's reveal (violet), pencil marks written in | `gratParticles` (`G.shown`) and `patchBoard` (`.marks.writing`) |
| A relic's light, an ability's brackets | `sigBeats` (`fxRelics`, `sigFloat`) |
| A run's trail | `landDust`, for a slide of two squares or more |
| Extra actions dropping onto the turn plate, a slot stamped when taken | `fxSlots`, from `updateFightStatus` |
| A master waking, a lost fight | `fxBoardTurns` (the master rises in the board's middle before its banner; the window darkens round the Defeat card) |
| The map's walk | `travelTo` (matter at the head of the inked way, rings closing on the room) |
| The wheel | `turnWheel` (a twinkle on the stop) |
| The descent, a promotion, a mutation, a rite read, a pact sealed | `fxRunMarks`, from what changed in the run since the last screen |

`skipPresentation` ends them all. A figure of two frames has one hidden at any moment, so an effect reads the one
that shows (`shownImg`).

## 8. Bringing it into the game

**Done (8 Dec 2026).** The owner asked for Enamel's interface with the game's battlefield, every rank badge and every
animation kept ("I just like the enamel's UI"). What came in:
- **The look** (steps 1 and 4): `js/skin.js` draws Enamel's frames over the old names (the Enamel block: `enPlate`,
  `enSign`, `enCard`, `enFlat`, `enWell`), so every `--sk-*` the stylesheet uses is now an enamel plate, card, button,
  tab, tag, chip or plaque; the grounds are flat. The type is Silkscreen and Pixelify Sans (`index.html`), every size
  in `css/style.css` rescaled to keep its width. `docs/ART_DIRECTION.md` is Enamel & Signal.
- **The layout** (step 2): in a window at least 860 px tall the fight is Enamel's: your army in the left rail, theirs
  in the right, the fight's state over the board and its actions under it, on fixed rows so the board never moves. A
  shorter window keeps the old side rails (state over your army, actions over theirs) so the board keeps the
  window's height; a phone keeps its stacked layout.
- **Offers**: the art in a sunken window with a pool of light (`art-win`, `art-bg`), the rank on the expedition's
  badge, the name and text centred, a soldier's choices as pick rows (figure, who over what), the button at the foot.
  The Reading Room's cards have the same window.
- **The floors' maps** (step 3, the map only): `js/floor-maps.js` carves the run's real map in each floor's matter
  (`MATTER`, `tunnels` from `floors.js`): the ways cut with a crust, the rooms as chambers, the way you came marked,
  a light walking down the ways you may take; the walk to a room floors and marks its way a step at a time. The
  rooms' plates and labels are the page's buttons over it.
- **Kept as it was**: each floor's board and housing, the figures on bases, the rank badges, `fx.js` and every
  effect. The floors' backdrops, dust and the prototype's housings were not brought in.

1. **The kit first, in today's look.** Map the 167 skin assets onto the kit's parts: one panel, one inset,
   one card (kind and rarity on the header band; the tinted recruit and relic papers go), four buttons, a
   tab, four tags, two plaques. `js/skin.js` keeps drawing them under `--sk-*` names; `css/style.css` loses
   its per-screen variants. Screens should look the same or calmer, and nothing new is added.
2. **The layout grammar.** One HUD component on every screen (same height and tabs, with keys). The fight's
   stage as above: state over the board, actions under it, the board sized to what is left
   (`fitBoard` in `tools/ui-directions/screens.js` does it in whole pixels a cell); the army columns rank by
   rank in both rails.
3. **The floors.** Move the tunnel map (`tunnels` and `MATTER`), each floor's housing, backdrop and dust
   into the game (`js/skin.js` or a new `js/floors-art.js`), keyed by `data-floor` on the page; the map
   screen draws the run's real map with them (the prototype's `layout` and `edges` already take the run's
   rows).
4. **Enamel & Signal.** Swap the kit's frames, textures and type for Enamel's (`DIRS.enamel` in
   `directions.js`, with its inks in `directions.css`). Update `docs/ART_DIRECTION.md` to it and
   `tools/skin-preview.html` to the kit.
5. **Effects** (done, 8 Dec 2026: section 7, In the game). Move `fx.js`'s raster, blood and rarity reveals into the game's gratification layer
   (`js/ui.js`, which already plays a feat's title card, burst and shake on `.housing > canvas.fx-parts`): the
   stains on a canvas between the board's tiles and its pieces, cleared when a fight starts. Then the rest,
   each where the game already reports it: clashes, traps and moves from the fight's events, a relic's or
   ability's scene where its rule fires (the log already names it), the meters from `sanity()` and the
   purse, the map's walk, the descent and the wheel from their screens.
6. **Checks.** `npm test`, `tools/browser-check.js`, and the screenshots of every screen on every floor at
   1440×900 and a small window, compared with the prototype.

The prototype's files: `pixel.js` (canvas helpers, nine-slice and texture builders), `data.js` (one run's
worth of the game's words), `directions.js`, `floors.js`, `screens.js` (the markup), `kit.css` (the shared
geometry), `directions.css` (each direction's inks and type), `fx.js`, `fx-board.js`, `fx-run.js` and `fx.css` (the effects), `today/` (the game as
it is).
