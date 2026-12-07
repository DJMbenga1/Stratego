/* The combat presentation's facts (docs/COMBAT.md 15, "Presentation by significance"): what the engine records for the
 * clash on the screen. Only the game the screen marks (Engine.present) records the ranks a clash was fought at and the
 * named steps that bent them; a copy (the horrors' search, a view) records nothing, and the outcome is the same. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Engine = require('../js/engine.js');

function piece(id, owner, type, r, c, x) {
  return Object.assign({ id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null }, x || {});
}
function setup(player, enemy, combat = {}, mods = {}) {
  const P = Engine.PRESETS.skirmish;
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c, x] of player) s.pieces.push(piece('p' + i++, 'player', type, r, c, x));
  i = 0;
  for (const [type, r, c, x] of enemy) s.pieces.push(piece('e' + i++, 'enemy', type, r, c, x));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, mods);
  s.phase = 'battle';
  s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
const clone = s => JSON.parse(JSON.stringify(s));

test('a supported attack records the ranks it was fought at, support named, only on the game on the screen', () => {
  // Your 4 attacks their shown 4 with a moved soldier of yours beside it: support makes it a 5, and it wins.
  const make = () => setup([['major', 4, 3], ['runner', 3, 4, { moved: true, revealed: true }], ['banner', 6, 0]],
    [['major', 3, 3, { revealed: true }], ['banner', 0, 6]], { coord: true, support: true });
  const shown = make();
  Engine.present(shown);
  const plain = make();
  const ev = Engine.applyMove(shown, { pieceId: 'p0', r: 3, c: 3 });
  const ev2 = Engine.applyMove(plain, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(ev2.attack.result, 'attacker', 'the same outcome either way');
  assert.deepEqual(ev.attack.ranks, { a: { base: 4, rank: 5, steps: [{ by: 'support', n: 1 }] }, d: { base: 4, rank: 4, steps: [] } });
  assert.equal(ev2.attack.ranks, undefined, 'a game the screen does not show records nothing');
  // A copy of the shown game (the horrors' search clones it) is not shown.
  const copy = clone(make());
  Engine.present(make());
  const ev3 = Engine.applyMove(copy, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev3.attack.ranks, undefined);
});

test('the fought ranks: a trap or the book has none; the steps always add up to the rank fought at', () => {
  const s = setup([['sapper', 4, 3], ['banner', 6, 0]], [['mine', 3, 3], ['banner', 0, 6]], { coord: true, support: true });
  Engine.present(s);
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev.attack.result, 'attacker');
  assert.deepEqual(ev.attack.ranks.d, null, 'a trap fights at no rank');
  assert.deepEqual(ev.attack.ranks.a, { base: 3, rank: 3, steps: [] });
  // Every step adds to the printed rank to reach the rank fought at.
  for (const side of ['a', 'd']) {
    const x = ev.attack.ranks[side];
    if (x) assert.equal(x.steps.reduce((t, y) => t + y.n, x.base), x.rank);
  }
});

test('a backstab and an ability\'s bonus are each named, in the order they were added', () => {
  // Your 2 comes at their shown 4 from behind (their back row's side), and carries Executioner (+1 against a piece a
  // fight showed): 2 + 2 + 1 = 5 beats 4.
  const s = setup([['runner', 2, 3, { quirks: ['executioner'] }], ['banner', 6, 0]],
    [['major', 3, 3, { revealed: true, seen: 'fight' }], ['banner', 0, 6]], {}, { backstab: true });
  Engine.present(s);
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  const a = ev.attack.ranks.a;
  assert.equal(a.base, 2);
  assert.deepEqual(a.steps.map(x => x.by), ['backstab', 'executioner']);
  assert.equal(a.rank, 5);
  assert.equal(ev.attack.result, 'attacker');
});
