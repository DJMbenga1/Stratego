# Art direction: the Lamplit Archive

The interface is the expedition's kit laid out under Wrenhaven's library, by lantern light: dark oak cases with
brass fittings, catalogue cards, a stone floor for the board, and the horrors' things stained violet. Every
screen is built from those few materials, so a screenshot reads as this game with the title cropped off.

The Stratego game comes first. The board is the brightest, most detailed object on the fight screen; the
frames round it are quiet, and supporting panels never outshine it.

## Materials (what each kind of thing is made of)
| Material | Used for | Why |
| --- | --- | --- |
| **Oak and brass** | panels (`.box`), the HUD, army columns, dialogs' frames | the party's own equipment |
| **Violet-stained metal** | anything that belongs to the horrors (their column, their tokens, a master's medallion) | the horrors' side is always recognisable by material, not only by colour |
| **Catalogue card** (paper) | details cards, the coach, offers (rewards, recruits, trader), event pages, the rules and settings | information you read: dark ink on bone, the most legible surface |
| **Carved stone** | the board's housing; coordinates are engraved in it | the board is a floor of the dungeon |
| **Brass plate** | primary buttons, rank plaques on your pieces | things you press or own |
| **Iron plate** | secondary buttons | quieter than brass |
| **Violet enamel** | party actions (Forward!, Sleight, Raise) and toggled modes | a power, not a routine action |
| **Survey chart** (dark sepia) | the floor map, its paths drawn as pixel ink lines | the expedition's own map |
| **Velvet** | the recessed interior of every oak panel | quiet ground for text |

Quiet surfaces (velvet, paper, stone faces) carry at most one restrained texture. Detail is spent on focal
points: corner fittings, the board's corner stones, tokens, the selected piece.

## Pixel rules
- **One logical pixel = 2 CSS pixels** for every piece of interface art (`U = 2` in `js/skin.js`). Frames,
  buttons, tokens and icons never scale by anything else.
- Every frame is a **nine-slice** (`border-image`, `repeat`), so frames stretch without distorting a pixel.
  Edge tiles have a period that divides the edge length, so they tile without seams.
- `image-rendering: pixelated` everywhere art is drawn. No smoothing, no rotation of pixel art.
- Sprites (pieces, horrors, relics) are 32×32 and 16×16 art. On the board they scale with the cell; elsewhere
  they are shown at whole multiples.

## Light
- **One light, from the top left.** Top and left edges catch highlight, bottom and right edges fall to
  shadow; raised things cast a hard 1–2 pixel shadow down and to the right.
- Recessed areas invert it: their top-left inner edge is in shadow, the bottom-right inner lip is lit.
- Interface art is shaded automatically from silhouettes (`shade()` in `js/skin.js`), so every asset obeys the
  same light.
- No glows, bloom, vignettes, scanlines or CRT effects.

## Palette
Drawn from the sprite palette (`js/sprites.js`) so the art and the interface sit together.

| Ramp | Colours (dark → light) | Role |
| --- | --- | --- |
| Void | `#07060b` `#0d0b12` `#14111b` `#1d1828` | backgrounds, outlines, velvet |
| Slate | `#16141d` `#24212e` `#353042` `#4b4559` | stone, iron |
| Oak | `#0b0709` `#1f1410` `#33211a` `#4a3124` `#664632` | frames |
| Brass | `#140c06` `#4d3414` `#8a6326` `#c49a45` `#f0d98c` | fittings, primary buttons, your side |
| Violet | `#0d0610` `#3a1a44` `#6b2f78` `#a04fae` `#e0a0e8` | the horrors, powers |
| Bone (paper) | `#2a1f17` `#9c8a64` `#d5c8a4` `#e6dcbc` `#f4eed8` | cards, text |
| Blood | `#5a1218` `#8f1f27` `#c23a40` `#ef7b72` | danger, loss, attacks |
| Moss | `#2f5e3f` `#4f8a4f` `#8fc26a` | success |
| Amber | `#c8741f` `#f2a93b` `#ffd27a` | lantern light, selection |

Text: bone `#ece3c8` primary, `#c2b597` secondary, `#857b6c` tertiary on dark; ink `#2a2033` on paper,
with darker status colours there (moss `#2f5e3f`, blood `#8f1f27`, brass `#6b4a1f`, violet `#6b2f78`).

## Type
- **Jacquard 24** (pixel blackletter): titles and panel headings, at 24, 48 and 72 px (its grid is 24).
- **Jersey 10** (pixel sans): everything else, at 20 px (body), 15 px (dense secondary text) and 30 px
  (numbers that matter). These sit on its 10 px grid at the 2× and 3× pixel densities of most screens.
- Labels (TURN, RANK, TRAP) are Jersey 10 in capitals, letter-spaced.
- No other fonts.

## Icons
Pixel sprites only (16×16 art, auto-outlined). No emoji or unicode symbols stand in for icons. Status
markers are small cut gems: moss (good), blood (bad), amber (warning), violet (the horrors' doing).

## Motion
- Steps, not easing: animations run in 2–6 discrete frames (`steps()`), 60–90 ms a frame.
- Feedback is immediate and never blocks play: a press lands on the same frame as the click; impact effects
  play over the board while the game state is already updated.
- Buttons sink 2 px and lose their thickness when pressed; hovering lifts the highlight.
- A selected piece lifts off the board; brass brackets breathe round it.
- An attack shakes the arena (3 frames), flashes the square, throws pixel sparks in the outcome's colour and
  pops a word (Destroyed, Lost, Both fall).
- Counters roll to their new value; sanity's tube shudders when it drops.
- Screens arrive with a short 4-frame rise of their panels.
- Ambient: slow fog, a few motes of dust in the lamplight, candle flames on the title, the hidden horrors
  blinking. All of it stops under `prefers-reduced-motion`.
