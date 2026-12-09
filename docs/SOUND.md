# Sound and music

The owner's sound and music pass (8 Dec 2026): "half the volume of the main menu music, and cause it to stay into all
the menus from the main menu, including expedition selection", then "prototyping music for the floors and unique sound
effects for all aspects of the game. I want to listen before implementation." Rounds 1 to 3 were heard and chosen by
the owner in the Sound Lab; round 4 was left to Claude ("Add new sounds as you think appropriate. I don't want to review
anymore"), and so is every sound after it: made in the Sound Lab, measured, and chosen by Claude (`by: 'claude'`).

## What plays

- **The menu loop** (`audio/the-door-that-should-not-open.mp3`, at 0.14, half what it was): the title, its dialogs and
  the expedition picker, without a break. It stops when a descent or a single fight begins and starts from its
  beginning the next time the menus are reached (`FD.Audio.setMenu`).
- **The floor music**: one theme a floor, kept by the owner in round 2, in three levels. The Map level plays on the
  floor's map and in its rooms; a fight adds the Fight level; a master's fight adds the Master level. Nothing plays in
  the menus or on a descent's end screen. Settings has **Floor music** (apart from **Sound**, which silences all).
  `js/ui.js` `floorMusic()` says which floor and level; `FD.Audio.music(floor, level)` plays it.
- **The music breathes** (owner, 8 Dec 2026: "the music in battles/map drones a bit too much, I wonder if there is a
  way to make it fade away and come back quietly, or respond to moments of action"). A floor's theme plays for 80 to
  130 s, fades away over 12 s, rests in silence for 25 to 50 s, and comes back quietly (to 0.6 over 15 s, then up to
  full over 45 s). In a fight the action has a heat: each move, action, clash, fall and a master waking warms it
  (`FD.Audio.stir`, called by `js/ui.js` `tellEvent`), and it halves every 25 s. The fight's drums (the Fight level,
  and a master's Master level) follow it: at their bed in a quiet stretch (0.3, a master's 0.5), full at the height of
  the action. A busy fight keeps its music past its time; a clash in a rest, or a fight beginning, calls it back at
  once. On the map a clash never calls it back. Every number is in `js/audio.js` `BREATH` and `STIR`, to tune by ear;
  `FD.Audio.musicState()` shows the phase, heat, presence and layers. A recording plays the same breath (its volume),
  and its stems the heat. `test/sound-library.test.js` checks it with the numbers shortened.
- **Stings**: short music at the descent's turns (setting out, a new floor, a fight, an elite's, a master's fight
  beginning, a master waking, a fight won, flawless, lost, a master falling, the descent won and lost). A sting lowers
  the floor music while it plays.
- **Effects**: every moment of the game that has one (the interface, the map's rooms, the lineup, the board, the clash,
  finding out, the conditions, each expedition's actions, sanity, spoils and growth, the occult, the horrors). No moment
  plays the older synth's beeps any more (`test/sound-library.test.js` checks that every sound the interface asks for
  is in the library). The horrors thinking is shown, not heard (owner: "Remove the tick while the horrors think").

All of it but the menu loop is made in the browser (no recordings): `js/sound/`, the Sound Lab's library.

## The files

| File | What it holds |
|---|---|
| `js/sound/engine.js` | The instruments (struck and bowed bodies, bells, voices, wind, water, fire), the rooms (reverb), the music player, the meter |
| `js/sound/music.js`, `music-2a.js`, `music-2b.js` | Round 1's floor music and stings; round 2's floors I to III and IV to VI (the ones played) and their stings |
| `js/sound/sfx-a.js`, `sfx-b.js` | Round 1's effects, two versions (A, B) each |
| `js/sound/sfx-2a.js`, `sfx-2b.js`, `sfx-2c.js` | Round 2: what the owner sent back, three versions (A, B, C) each |
| `js/sound/round-3.js` | Round 3: what the owner sent back twice; its materials are shared with later rounds (`Lab.mat`) |
| `js/sound/round-4.js` | Round 4: one sound each for the moments still on the older synth (Claude's) |
| `js/sound/picks.js` | **The owner's picks**: the version of each sound the game plays |
| `js/sound/music-files.js` | **Recordings** to play in place of a floor's theme (none as shipped) |
| `js/audio.js` | The game's sound: plays the chosen versions, the floor music, the menu loop, and the older synth |
| `tools/sound-lab/index.html` | The Sound Lab: hear everything, compare versions, pick, copy the picks back |
| `tools/sound-lab/measure.js` | The meter (below) |

A later round's definition replaces an earlier one with the same id (`Lab.sound`, `Lab.track`).

## Changing a sound

Each sound has an entry in `js/sound/picks.js`, for example

```js
"clash-win": { pick: "B", by: 'owner', round: 2 },
```

`pick` is the version the game plays: `'A'`, `'B'` or `'C'` (as the Sound Lab names them), or `'silence'` for none.
Change the letter to hear another version in the game. `'again'` means it was sent back and waits on the next round;
until it is chosen the game plays the older sound it replaces, if any. `by: 'claude'` marks the ones the owner left to
Claude ("Err on the side of sound effects that are more realistic, less 8-bit sounding, more haunting").

## Recordings for the floors

`js/sound/music-files.js` (owner: "make it easy in the code for me to change it with external music files"): put a
file in `audio/` and name it for a floor:

```js
floor1: 'audio/floor1.mp3',                                     // one file for the whole floor
floor1: { map: 'audio/f1-map.mp3', fight: 'audio/f1-fight.mp3' },   // a file a level (master: the fight's)
floor1: { map: 'audio/a.ogg', fight: 'audio/b.ogg', master: 'audio/c.ogg', stems: true },   // layers of one piece
```

A level left out plays the one below it; changing level fades across in 1.5 s, the new file from its beginning, or with
`stems: true` all three play together and the levels fade in over each other. `volume` (0 to 1, 0.14 by default, the
menu's) sets how loud a recording plays, for one floor or for all.

## The Sound Lab and its rounds

`tools/sound-lab/index.html` (on the site: `/tools/sound-lab/`). **New to hear** shows what was sent back and has been
made again; **Everything** shows the rest with the version chosen. Picks are kept in the browser and copied from **Your
picks** to send back.

- Round 1: six floors in three levels, 12 stings, 206 effects (A physical, B musical). The owner kept 94 and sent back
  every floor ("harpsichord would be too annoying for long term play", "too similar to Floor 1", "more drums", "the high
  pitched noise with the master has to go", "the tremolo is too annoying", "should just be creepy, low tuned ambience",
  "can't hear anything") and 39 sounds; 84 left blank were Claude's to choose.
- Round 2: six new floors (low, dark ambience, no lead to tire the ear, drums in the fights, each floor its own) and
  three versions of each sound sent back, built from real materials rather than oscillator beeps. The owner kept every
  floor and chose 38 sounds; seven went back again.
- Round 3: those seven, three versions each. The owner chose one of each and kept the floors: every sound now plays
  the version chosen, and nothing waits on another round.
- Round 4 (Claude's, one version each): a relic's trade, the Pencilled Plan's shelf, the Boston Calling Card, the
  Pawnbroker's Ticket, a relic's choice in the setup, the Masonry Lens, a rule's name by its weight (minor, major,
  rare), the rule that decided a clash, the feats A Heroic Defence, Against the Odds and Risen, an ambush, and the tide
  turning. The horrors' thinking tick was made silent.

## The meter

`node tools/sound-lab/measure.js` renders every floor (each level) and every version offline and prints its loudness
(LUFS, BS.1770), peak and length; `--round 3` only what round 3 made, `--only clash` by id or group. Its targets:

- Music at −35 to −28 LUFS (the Map level near −33, a fight near −31.5, a master's near −30; the menu loop plays at
  about −31 in the game), peaks under −3 dBFS, each level no quieter than the one below and at most 3 LU louder.
- Effects at a momentary loudness (the loudest 100 ms) of −46 to −20 LUFS, peaks under −6 dBFS, ringing no longer than
  they say.
- Calibrated on the owner's round-1 notes: what a phone or laptop speaker keeps (above 250 Hz) is all but 6 LU of the
  music and 9 LU of an effect (round 1's Floor VI lost 18 and could not be heard); the music's highs (above 2 kHz) sit
  20 LU under the whole and rise no faster than it from level to level (Floor III's master whined).

Some sounds the owner chose in round 1 are thin on a phone speaker (low thumps: `ui-refuse`, `ui-close`,
`ui-wheel-settle`, `ui-set-out`, `map-fight`, `map-master`, `map-stair`, `san-last`, `san-toll`, `occ-reading` and a few
more); they are played as chosen.
