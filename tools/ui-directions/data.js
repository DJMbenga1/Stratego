/* UI directions prototype: one moment of a descent, as data. Every name, rule and sprite is the game's own
 * (js/content.js, the Grand Army Post on Floor III), so each direction is judged on real content. */
(function (root) {
  'use strict';
  const D = root.UID = root.UID || {};

  D.party = {
    id: 'grandarmy', name: 'The Grand Army Post',
    short: "Veterans of the town's Grand Army recently returned from the war.",
    doctrine: ['Formation', 'Ties won beside a friend. Forward! once a fight. Before each fight, a secret order of the day.'],
    track: ['Veterans', 'Kills 2, 5, 8: an ability. Every 3rd kill: a rank, up to 6.'],
    signature: ['Steel', 'Once a fight, for sanity: a losing attack draws back.'],
  };

  // Your kinds, by rank. spr: the sprite; n: how many you field; lore and rules from js/content.js.
  D.yours = [
    { t: 'warlord', rank: 7, name: 'Colonel', spr: 'pp_grandarmy_warlord', n: 1, tags: [['Vulnerable', 'bad'], ['Formation']],
      rules: 'Rank 7. But a Whisperer (1) that attacks it first destroys it.',
      lore: 'A former infantry officer and senior member of the Wrenhaven Grand Army post.' },
    { t: 'captain', rank: 6, name: 'War Eagle', spr: 'pp_grandarmy_captain', n: 1, tags: [['Formation']],
      rules: 'Rank 6. Beats ranks 5 and below. Ties with a 6: both fall.',
      lore: 'A trained eagle kept by the veterans as the mascot of their post.' },
    { t: 'major', rank: 4, name: 'Orderly Sergeant', spr: 'pp_grandarmy_major', n: 1, tags: [['Formation']],
      rules: 'Rank 4. Beats ranks 3 and below. Ties with a 4: both fall.',
      lore: "Responsible for the post's rolls, provisions and daily orders." },
    { t: 'sapper', rank: 3, name: 'Engineer', spr: 'pp_grandarmy_sapper', n: 1, tags: [['Disarm'], ['Formation']],
      rules: 'Rank 3. Clears a Counterfeit safely.',
      lore: 'An army engineer retained by the Antiquarian Society for its excavations.' },
    { t: 'runner', rank: 2, name: 'Courier', spr: 'pp_grandarmy_runner', n: 2, tags: [['Runs'], ['Field Scout', 'you']],
      rules: 'Rank 2. Moves any distance in a straight line.',
      lore: 'A young dispatch rider from the neighboring county.' },
    { t: 'seer', rank: 2, name: 'Field Photographer', spr: 'pp_grandarmy_seer', n: 1, tags: [['Draws back']],
      rules: 'Rank 2. Once a fight, a losing attack draws back instead.',
      lore: 'An amateur photographer commissioned to document the expedition.' },
    { t: 'assassin', rank: 1, name: 'Sharpshooter', spr: 'pp_grandarmy_assassin', n: 1, tags: [['Assassin']],
      rules: 'Rank 1. Attacking first, it destroys the Cyclops (7).',
      lore: "An experienced rifleman recruited from the town's Grand Army post." },
    { t: 'martyr', rank: 1, name: 'Color Bearer', spr: 'pp_grandarmy_martyr', n: 1, tags: [['Martyr'], ['Formation']],
      rules: 'Rank 1. Whatever destroys it is destroyed too.',
      lore: 'Entrusted with the colors of the Wrenhaven regiment.' },
    { t: 'mine', rank: 'Trap', name: 'Torpedo', spr: 'pp_grandarmy_mine', n: 1, tags: [['Trap']],
      rules: 'Destroys any piece that attacks it, except a Hound of the Angles (3).',
      lore: "An explosive charge prepared by the post's engineers." },
    { t: 'banner', rank: 'Book', name: 'Lullaby', spr: 'p_banner', n: 1, tags: [['Book']],
      rules: 'If the horrors take it, you lose the fight.',
      lore: "The fourth verse of the Congregation's hymn, carried down with the expedition." },
  ];

  // Theirs: found (seen face up), fallen, and how many still hidden.
  D.theirs = [
    { t: 'captain', rank: 6, name: 'Tall Curator', spr: 'e_captain', n: 1 },
    { t: 'colonel', rank: 5, name: 'Hive', spr: 'e_colonel', n: 1 },
    { t: 'major', rank: 4, name: 'Sitter', spr: 'e_major', n: 1 },
    { t: 'sapper', rank: 3, name: 'Hound of the Angles', spr: 'e_sapper', n: 1 },
    { t: 'runner', rank: 2, name: 'Lamp-Moth', spr: 'e_runner', n: 2, found: 1 },
    { t: 'assassin', rank: 1, name: 'Whisperer', spr: 'e_assassin', n: 1 },
    { t: 'martyr', rank: 1, name: 'Drowned', spr: 'e_martyr', n: 2, fell: 1 },
    { t: 'mine', rank: 'Trap', name: 'Counterfeit', spr: 'e_mine', n: 1 },
    { t: 'banner', rank: 'Book', name: 'Volume', spr: 'e_banner', n: 1 },
  ];

  // The board: 7 by 7, the horrors on rows 0-1, yours on 5-6. Floor III's stone and flooded aisles.
  D.board = {
    floor: 3, size: 7,
    lakes: [[3, 1], [3, 5], [2, 5]],
    eye: [3, 3],
    pieces: [
      // theirs
      { r: 0, c: 0, side: 'foe' }, { r: 0, c: 1, side: 'foe' }, { r: 0, c: 3, side: 'foe' }, { r: 0, c: 4, side: 'foe' },
      { r: 0, c: 6, side: 'foe' }, { r: 1, c: 0, side: 'foe', mark: 'moved' }, { r: 1, c: 2, side: 'foe' },
      { r: 1, c: 4, side: 'foe' }, { r: 1, c: 6, side: 'foe' },
      { r: 2, c: 3, side: 'foe', open: 'e_runner', rank: 2 },
      { r: 3, c: 2, side: 'foe', mark: '≤4', target: true },
      // yours
      { r: 4, c: 2, side: 'you', spr: 'pp_grandarmy_warlord', rank: 7, sel: true },
      { r: 4, c: 6, side: 'you', spr: 'pp_grandarmy_seer', rank: 2, seen: true },
      { r: 5, c: 0, side: 'you', spr: 'pp_grandarmy_mine', rank: '' },
      { r: 5, c: 1, side: 'you', spr: 'pp_grandarmy_assassin', rank: 1 },
      { r: 5, c: 4, side: 'you', spr: 'pp_grandarmy_captain', rank: 6 },
      { r: 5, c: 6, side: 'you', spr: 'pp_grandarmy_runner', rank: 2 },
      { r: 6, c: 0, side: 'you', spr: 'p_banner', rank: '' },
      { r: 6, c: 1, side: 'you', spr: 'pp_grandarmy_sapper', rank: 3 },
      { r: 6, c: 3, side: 'you', spr: 'pp_grandarmy_runner', rank: 2 },
      { r: 6, c: 5, side: 'you', spr: 'pp_grandarmy_major', rank: 4 },
      { r: 6, c: 6, side: 'you', spr: 'pp_grandarmy_martyr', rank: 1 },
    ],
    moves: [[4, 1], [4, 3], [5, 2]],
  };

  D.fight = {
    name: 'The Flooded Aisle', floor: 'III', turn: 6,
    log: 'A Lamp-Moth (2) ran four squares and stopped before the Eye. Your Colonel is beside a hidden horror.',
    odds: 'Attack: the Colonel beats anything but the Whisperer.',
  };

  D.hud = { floor: 'Floor III', place: 'The Drowned Chapel', sanity: 31, sanityMax: 40, silver: 64,
    relics: ['r_mask', 'r_lantern', 'r_candle', 'r_coin'] };

  // Floor III's map: rows from the stair (top) to the master (bottom). x across 0..1.
  D.map = {
    title: 'Floor III', place: 'The Drowned Chapel',
    rows: [
      [{ id: 'a', k: 'fight', x: .14, to: ['d'] }, { id: 'b', k: 'fight', x: .5, to: ['d', 'e'], done: true }, { id: 'c', k: 'fight', x: .86, to: ['f'] }],
      [{ id: 'd', k: 'elite', x: .2, to: ['g', 'h'] }, { id: 'e', k: 'event', x: .5, to: ['h', 'i'], done: true, here: true }, { id: 'f', k: 'fight', x: .82, to: ['i', 'j'] }],
      [{ id: 'g', k: 'camp', x: .1, to: ['k'] }, { id: 'h', k: 'reading', x: .37, to: ['k', 'l'], open: true }, { id: 'i', k: 'camp', x: .63, to: ['l'], open: true }, { id: 'j', k: 'shop', x: .9, to: ['m'] }],
      [{ id: 'k', k: 'recruit', x: .22, to: ['z'] }, { id: 'l', k: 'fight', x: .5, to: ['z'] }, { id: 'm', k: 'event', x: .78, to: ['z'] }],
      [{ id: 'z', k: 'boss', x: .5, to: [] }],
    ],
    names: { fight: 'Fight', elite: 'Elite', event: 'Unknown', camp: 'Rest', reading: 'Chamber of Bargains', shop: 'Trader', recruit: 'Recruits', boss: 'The Follower' },
    icons: { fight: 'n_fight', elite: 'n_elite', event: 'n_event', camp: 'n_camp', reading: 'n_reading', shop: 'n_shop', recruit: 'n_recruit', boss: 'b_follower' },
  };

  D.master = {
    name: 'The Follower', spr: 'b_follower',
    lore: "The thing that walked behind the town's sleepers has found its way into the chapel. It knows the sound of every step you have taken.",
    rules: [['The Looking-Glass', 'Your first attack each turn is seen by every horror.'], ['Withdrawal', 'It wakes when half its starting horrors are gone.']],
    floor: [['Flooded aisles', 'Three squares of water; nothing crosses them.'], ['The Eye in the Wall', 'A piece of yours beside it is seen; 1 sanity each turn it stays.']],
  };

  // The spoils after a fight: one of each lane, as the game deals them.
  D.offers = [
    { kind: 'Piece', lane: 'piece', rar: 'common', spr: 'pp_grandarmy_martyr', title: 'Color Bearer', rank: 1,
      rules: 'Rank 1. Whatever destroys it is destroyed too.', tags: [['Martyr'], ['Formation']],
      lore: 'Entrusted with the colors of the Wrenhaven regiment.', act: 'Recruit', key: '1' },
    { kind: 'Upgrade', lane: 'upgrade', rar: 'uncommon', spr: 'i_teach', title: 'Field Promotion',
      rules: 'Teach a soldier one ability at their current rank.',
      picks: [['Courier', 'Field Scout', '2'], ['Courier', 'Patient Hunter', '3'], ['Sharpshooter', 'Rallying', '4']] },
    { kind: 'Relic', lane: 'relic', rar: 'rare', spr: 'r_lantern', title: 'Bull’s-eye Lantern',
      rules: 'Every attack of yours that would lose: your piece draws back instead of falling. Both pieces are still revealed.',
      lore: 'Its glass has been blackened by lamps burning on both sides of it.', act: 'Take', key: '5' },
  ];

  D.relics = [
    { spr: 'r_mask', name: 'The Plaster Mask', rar: 'common', rules: 'Before each fight, any piece may show the horrors a false rank. One disguise is free.' },
    { spr: 'r_lantern', name: 'Bull’s-eye Lantern', rar: 'rare', rules: 'An attack of yours that would lose draws back instead. Both pieces are still revealed.' },
    { spr: 'r_candle', name: 'St. Wren’s Candle Stubs', rar: 'common', rules: 'Your traps hold Hounds of the Angles too.' },
    { spr: 'r_coin', name: 'The Library’s Quarterly Draft', rar: 'common', rules: '+12 silver after every fight you win.' },
  ];

  D.tips = [
    ['Win a fight', 'Take the horrors’ Volume, or destroy every horror that can move. If they take your Lullaby, or you run out of pieces that can move, you lose. A lost fight ends the descent.'],
    ['Your turn: two actions', 'Each turn you take two actions with two different pieces: a maneuver (a move that does not attack) and a tactical action (a move, an attack, or a turn action).'],
    ['Attack', 'Move onto a horror. Both pieces turn face up. The higher rank wins and the loser is destroyed; equal ranks both fall.'],
  ];

  D.expeditions = [
    { id: 'grandarmy', name: 'The Grand Army Post', figs: ['pp_grandarmy_runner', 'pp_grandarmy_warlord', 'pp_grandarmy_assassin'] },
    { id: 'order', name: 'The Order of the Quiet Tide', figs: ['pp_order_captain', 'pp_order_warlord', 'pp_order_seer'] },
    { id: 'asylum', name: 'The Alienist’s Asylum', figs: ['pp_asylum_captain', 'pp_asylum_warlord', 'pp_asylum_seer'] },
  ];
})(typeof self !== 'undefined' ? self : this);
