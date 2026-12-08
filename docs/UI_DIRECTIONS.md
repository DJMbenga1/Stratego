# One interface, six floors: the UI and art overhaul

The owner asked (8 Dec 2026) for "a total UI/art overhaul": several directions to choose from, and the
interface's parts brought together "so they stop looking like eclectic features but a unified whole"; then
"each floor to have its own distinctive map and battlefield art flavor/direction".

The prototype is `tools/ui-directions/` (open `index.html`, no build step; on Pages,
`https://djmbenga1.github.io/Stratego/tools/ui-directions/`). It draws seven screens (fight, map, spoils,
army, title, How to play, the kit sheet) in four art directions on six floors, all from one markup, the
game's own sprites and its own words. Nothing in the game changes yet: the prototype is for choosing.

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

**D. Enamel & Signal** (enamel plates). Flat, graphic and fast to read, like the enamel signs of a mill or a
railway: black plates with a cream pinstripe, signal yellow for yours, violet for theirs, square sign
lettering (Silkscreen, Pixelify Sans). The most modern; it loses some of Wrenhaven's period voice and needs
the most care with long names.

## 4. Six floors

Under any direction, each floor owns its place: the map's cartography, the board's housing, the backdrop,
the light colour, the dust, and its ink for labels. The floor's tiles and blocks are the game's own
(`t_f{n}_floor`, `t_f{n}_block`). Drawn in `tools/ui-directions/floors.js`; set with `--fl-*` variables.

| Floor | The map | The battlefield |
| --- | --- | --- |
| I. The Marrow Collection | An architect's plan of the stacks on cartridge paper: shelf ranges hatched in sepia, the ways ruled in ink (red where you went), scale bar and north arrow. | Reading-room parquet boxed in a bookcase, book spines along its head. |
| II. The Bindery | Tooled into a book's oxblood leather: blind-tooled ways, gilt where you went, rooms as brass bosses, brass corners. | The board bound in the same leather and gilt. |
| III. The Drowned Chapel | Soundings of the nave: black water, two rows of pillars, stepping-stone ways, the apse at the foot where the master waits. | Wet stone with the tide at its rim, the Eye in the Wall, an arcade behind. |
| IV. The Salt Catacombs | No paper: the map is the rock, the ways cut through it as salt-crusted tunnels, rooms as chambers lined with burial niches. | A salt floor in rough-cut stone with skulls at the corners. |
| V. The Tide Engine | A machinist's schematic on riveted iron: pipes for ways (copper where you went, verdigris where you have not), gauges for rooms. | An iron deck in a girder frame with a steam line along its head. |
| VI. The Sleeper's Vault | The floor is alive: a membrane with veins for ways, closed eyes for rooms, the master its heart. | Flesh-stone in a rim of the same membrane, eyes in its corners. |

Every map keeps the same reading order and the same three states (done, here, open; the rest locked), so a
floor's look never hides what you can do next.

## 5. Recommendation

**C, Lantern & Shadow**, with the kit above. It is the Lamplit Archive's own idea (lantern light and brass)
taken further, it puts the least on the screen, and it lets the six floors be the look, which is what the
owner asked of them. Cards stay bone paper, so offers and pages are as legible as in B. If the owner wants
the smallest step from today, A is the fallback; the kit and the floors are the same work under either.

The owner decides. The rest of this plan holds for any direction.

## 6. Bringing it into the game

1. **The kit first, in today's look.** Map the 167 skin assets onto the kit's parts: one panel, one inset,
   one card (kind and rarity on the header band; the tinted recruit and relic papers go), four buttons, a
   tab, four tags, two plaques. `js/skin.js` keeps drawing them under `--sk-*` names; `css/style.css` loses
   its per-screen variants. Screens should look the same or calmer, and nothing new is added.
2. **The layout grammar.** One HUD component on every screen (same height and tabs, with keys). The fight's
   stage as above: state over the board, actions under it, the board sized to what is left
   (`fitBoard` in `tools/ui-directions/screens.js` does it in whole pixels a cell); the army columns rank by
   rank in both rails.
3. **The floors.** Move each floor's map, housing, backdrop and dust into the game (`js/skin.js` or a new
   `js/floors-art.js`), keyed by `data-floor` on the page; the map screen draws the run's real map with
   the floor's `drawMap` and node art (the prototype's `layout` and `edges` already take the run's rows).
4. **The chosen direction.** Swap the kit's frames, textures and type for the direction's (one function each
   in `directions.js` today). Update `docs/ART_DIRECTION.md` to it and `tools/skin-preview.html` to the kit.
5. **Checks.** `npm test`, `tools/browser-check.js`, and the screenshots of every screen on every floor at
   1440×900 and a small window, compared with the prototype.

The prototype's files: `pixel.js` (canvas helpers, nine-slice and texture builders), `data.js` (one run's
worth of the game's words), `directions.js`, `floors.js`, `screens.js` (the markup), `kit.css` (the shared
geometry), `directions.css` (each direction's inks and type), `today/` (the game as it is).
