/* Recorded music for the floors, in place of the themes made in the game (owner, 8 Dec 2026: "keep it all for now, but
 * make it easy in the code for me to change it with external music files if I want to").
 *
 * Leave a floor at null and it plays its own theme (js/sound/music-2a.js and music-2b.js), whose level rises from the
 * map to a fight to a master's fight. To play a recording instead, put the file in the audio/ folder (beside the menu's,
 * audio/the-door-that-should-not-open.mp3) and name it here. Any format the browser plays: .mp3, .ogg, .m4a, .wav.
 *
 *   floor1: 'audio/floor1.mp3',
 *       One file for the whole floor: it loops on the map, in its fights and in its master's fight alike.
 *
 *   floor1: { map: 'audio/floor1-map.mp3', fight: 'audio/floor1-fight.mp3', master: 'audio/floor1-master.mp3' },
 *       A file for each level. A level left out plays the one below it (no master file: the fight's plays). Going from
 *       one to another fades across in 1.5 s, the new one from its beginning.
 *
 *   floor1: { map: 'audio/f1-map.ogg', fight: 'audio/f1-drums.ogg', master: 'audio/f1-brass.ogg', stems: true },
 *       Stems: the three are layers of one piece, all the same length. They start together and loop together; a fight
 *       fades the fight's layer in over the map's, a master's fight the master's too (as the made themes do).
 *
 *   volume: 0.14 (on a floor, or here for every floor): how loud a recording plays, 0 to 1. The menu's plays at 0.14,
 *       and a recording mastered as loud as it was sits beside it at that; a quieter recording may want more.
 *
 * Nothing else needs changing: the game reads this file as it starts. With the game opened from its folder, the file
 * must be in that folder's audio/; on the site (GitHub Pages) the audio/ folder is published as it is. */
(function (root) {
  'use strict';
  const FD = root.FD = root.FD || {};
  FD.MUSIC_FILES = {
    volume: 0.14,
    floor1: null,   // The Marrow Collection
    floor2: null,   // The Bindery
    floor3: null,   // The Drowned Chapel
    floor4: null,   // The Salt Catacombs
    floor5: null,   // The Tide Engine
    floor6: null,   // The Sleeper's Vault
  };
})(typeof self !== 'undefined' ? self : this);
