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
| **Catalogue card** (paper) | details cards, offers (rewards, recruits, trader), event pages, the rules and settings | information you read: dark ink on bone, the most legible surface |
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
- `image-rendering: pixelated` everywhere art is drawn. No smoothing, and no rotation of pixel art except the
  offer cards' tilt toward the pointer (a few degrees; owner, 2 Dec 2026).
- **Pieces on the board are figures** (owner, 2 Dec 2026): no frame round them; each stands on a small base
  (brass yours, violet a found horror, slate a hidden one) over a hard shadow, both drawn in `js/skin.js`
  (`base-you`, `base-foe`, `base-hid`, `pshadow`) and scaled with the cell like the sprites.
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
The owner found the game flat and lifeless next to Slay the Spire, Balatro and Into the Breach (2 Dec 2026) and
chose, from mock-ups (`tools/look-mockups.html`): the clash as a scene, figures on bases, weight in the motion,
and contrast. The mock-up's lantern was too dark; a much lighter one followed (below).
- **Idles and small loops stay stepped**: 2–6 discrete frames (`steps()`), 60–90 ms a frame (figures bob a pixel
  at their own pace, hidden horrors sway and blink one at a time, never all together).
- **Movement is eased** (the exception to steps): a move slides with a small hop and overshoot and lands with a
  squash and a puff of dust; a horror's piece lifts and waits a moment before it moves, so you see it coming.
  Sprites stay whole and pixelated while they move.
- **Turns are announced on plaques** (owner, 7 Dec 2026): a plaque drops over the board's head frame and names the
  turn or the action about to play, brass for yours (`turn-you`), violet for theirs (`turn-foe`), and steps out again.
  The turn plate under the fight's name uses the same two plates, with the turn's slots as tags (`turn-slot-*`,
  `tag-brass`, `tag-eld`) and their icons (`slot-m` an arrow for the maneuver, `slot-t` a blade for the tactical
  action, `slot-x` a plus for an extra move). The piece about to act is held in brackets (violet; amber on the square
  it attacks) for a beat before it moves.
- **An attack is a short scene** (under a second, a little longer when a hidden piece turns over; `playClash` in
  `js/ui.js`; the owner found 1.5 s clunky): the attacker lifts, draws back and
  lunges; everything holds on a white frame for a beat; a hidden piece turns over; both ranks slam up large
  ("7 vs 6"); the loser breaks into pixel chunks with a word (Destroyed, Lost, Both fall) and the winner lands.
  The game state is already decided; a click or a key skips to the end; the board does not redraw meanwhile.
  Under reduced motion the old instant impact plays instead (flash, sparks, word).
- **Gratification** (owner, 6 Dec 2026; `js/ui.js`, "Gratification"; the pace of a fight's events is in
  `docs/COMBAT.md` 15): a little more to see and hear in every fight, read from what you saw and never taking a
  click. **Particles** are drawn on one canvas over the board, a canvas pixel to a skin pixel (2 CSS px), so each
  sprite (`pt-*` in `js/skin.js`, lit from the top left and outlined: scraps of catalogue card and flecks of ink where
  a piece falls, a brass spark for your upset, a puff of dust where a long route ends, a violet mote on a piece a rule
  shows, torn ruled pages for their Volume taken and over the whole board for a master's fall) sits on the pixel grid
  and steps through its frames; a tumbling one blinks out rather than fading. How many and how long follow the
  event's tier. **Words** (Upset, First blood, Supported, Combo n from 3, Held the line, They break, Master felled,
  Flawless) stand beside their square on a catalogue card (`grat-card`, a rare one brass-edged), one a square, never
  over the chosen piece's plates, and go in about a second, in steps. **The combo** shows "Combo n" on the brass
  count plaque at the head of the board for two or more of your rules in one turn; at 3 the plaque grows a step and
  the squares ring amber and brass (`hl-combo`), at 4 and more it grows again on an amber plaque (`plq-combo`).
  **Accolades** close the end card: at most four lines, words only, each after a brass pip. **Sounds** are
  synthesized (`js/audio.js`), at most three for one event and never more than three ringing at once: a fourth is
  dropped, and only a lead (a master's fall, the victory or defeat fanfare) may hush the voice that began first.
  Particles and words follow **Animations** (fewer and shorter at Quick, none at Off or under reduced motion) and go
  with a skip; sounds follow **Sound**.
- Feedback is otherwise immediate: a press lands on the same frame as the click.
- Buttons sink 2 px and lose their thickness when pressed; hovering lifts the highlight.
- A selected piece lifts off its base; brass brackets breathe round it. Pointing at one of yours lifts it a little.
- Offer cards float slightly, each at its own phase, and tilt toward the pointer.
- Counters roll to their new value; sanity's tube shudders when it drops.
- Screens arrive with a short 4-frame rise of their panels.
- **Contrast in a fight**: the library behind it falls back into the dark, the board brightens a little and stands
  on a hard shadow, and dust drifts over it. The army columns keep their full light.
- **The lantern** (Settings, on by default): your pieces carry the light; squares far from all of them sit a
  little in the dark, at most about a third, in four dithered pixel steps (no gradient, no glow), and a piece
  there dims a little. Both armies stay easy to read.
- **A taken card** flips to its back (an ornament on bone) and flies to where it now belongs (a relic to the
  bar, anything else to the Army tab). **On the map**, the way to the chosen room draws itself in the ink of a
  way taken before you go in.
- **Settings:** Animations Full, Quick (half the time) or Off (results at once, the old instant impact for a
  clash); Pieces on framed tiles brings back the rimmed tiles round the figures (they still idle).
- **The restricted stacks** (owner, 2 Dec 2026, chosen from `tools/thematic-mockups.html`): the screens between
  fights (spoils, trader, recruits, the stair, a find, a rest, an event) are things pulled from where the horrors
  keep them. Deep shelves behind (`tex-deep`) with eyes blinking in the gaps, a violet fog over their floor
  (`fog-floor`), ink dripping from the heading (`drip`), violet headings. Every card and page there is damp at the
  edges with violet mould creeping in from the lower right corner (more the rarer the card), drawn to its size in
  `ui.js` (`wearArt`); rare and legendary cards carry a violet RESTRICTED stamp. How to play and the fight's rules
  are a forbidden manuscript: the same damp, illuminated initials, eyes in the margin, a candle burn (`burn`) at
  the corner. Wear stays at the edges: text reads exactly as before. The fight and the map are untouched.
- Ambient: slow fog, a few motes of dust in the lamplight, candle flames on the title, the hidden horrors
  blinking. All of it stops under `prefers-reduced-motion`.
