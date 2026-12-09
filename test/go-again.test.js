'use strict';
/* Go again and the chain (docs/ENGINE_REWORK.md section 6.1, phase 1). Go again is another turn's two actions in the
 * same turn, by any pieces, those that acted included: the allowance of a coordinated turn grows by a pair, each pair
 * its own for who may act and which half is left, the turn's own limits kept. A pair that cannot be finished skips its
 * other half. The horrors never go again. The chain counts each of your actions in a turn (ev.chain, memo.links), the
 * fight's longest kept (Engine.chainBest); the horrors' turns are not counted, and nothing in the rules reads it. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');

// A battle-phase game from a compact layout, coordinated turns on (as coord-actions.test.js builds them).
function setup(player, enemy, combat = { coord: true }) {
  const P = Engine.PRESETS.skirmish;
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c] of player) s.pieces.push(piece('p' + i++, 'player', type, r, c));
  i = 0;
  for (const [type, r, c] of enemy) s.pieces.push(piece('e' + i++, 'enemy', type, r, c));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.phase = 'battle';
  s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: true, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null };
}
const mv = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const movesOf = (s, id) => Engine.legalMoves(s, 'player').filter(m => m.pieceId === id).length;
// Go again as a source gives it (the Hour Without End, the Second Arm: Engine.goAgain sets the same memo).
const again = (s, src = 'test') => { s.memo.player.again = Engine.againNext(s, 'player', src); };
const army = () => setup([['captain', 5, 0], ['major', 5, 2], ['banner', 5, 5]], [['runner', 0, 0], ['major', 0, 2], ['banner', 0, 5]]);

test('go again: another pair in the same turn, by any pieces, those that acted included', () => {
  const s = army();
  const turn0 = s.moves.player;
  assert.equal(Engine.coordAllowance(s, 'player'), 2);
  assert.ok(Engine.againOpen(s, 'player'));
  again(s);
  assert.equal(Engine.coordAllowance(s, 'player'), 4);
  mv(s, 'p0', 4, 0);
  mv(s, 'p1', 4, 2);
  assert.equal(s.turn, 'player', 'the pair is done, the go again waits');
  assert.equal(s.moves.player, turn0, 'still the same turn: turn-start rules do not fire again');
  assert.ok(movesOf(s, 'p0') > 0 && movesOf(s, 'p1') > 0, 'either piece may begin the next pair');
  const ev = mv(s, 'p0', 3, 0);
  assert.equal(ev.againTaken, 'test', 'the event that begins the pair names its go again');
  assert.equal(movesOf(s, 'p0'), 0, 'the pair is a turn of its own: its other half is another piece');
  assert.ok(movesOf(s, 'p1') > 0);
  mv(s, 'p1', 3, 2);
  assert.equal(s.turn, 'enemy', 'four actions, and the turn passes');
});

test('go again given mid-pair: the pair is finished first', () => {
  const s = army();
  const a = mv(s, 'p0', 4, 0);
  assert.ok(!a.againTaken);
  again(s);
  assert.equal(movesOf(s, 'p0'), 0, 'the open pair still wants its other half');
  const b = mv(s, 'p1', 4, 2);
  assert.ok(!b.againTaken, 'the half that finishes a pair is not the go again');
  assert.equal(s.turn, 'player');
  assert.equal(mv(s, 'p0', 3, 0).againTaken, 'test');
});

test('a pair that cannot be finished skips its other half, and the go again still comes', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]]);
  again(s);
  mv(s, 'p0', 4, 0);
  assert.equal(s.turn, 'player', 'no other piece can move: the half is skipped, the go again is not lost');
  assert.ok(movesOf(s, 'p0') > 0, 'the one piece begins the next pair');
  const ev = mv(s, 'p0', 3, 0);
  assert.equal(ev.againTaken, 'test');
  assert.equal(s.turn, 'enemy');
  // Without go again, the one piece's turn is one action, as before.
  const k = setup([['captain', 5, 0], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]]);
  mv(k, 'p0', 4, 0);
  assert.equal(k.turn, 'enemy');
});

test('two go agains: three pairs, the allowance six', () => {
  const s = army();
  again(s, 'a');
  again(s, 'b');
  assert.equal(Engine.againCount(s, 'player'), 2);
  assert.equal(Engine.coordAllowance(s, 'player'), 6);
  const taken = [];
  for (const [id, r, c] of [['p0', 4, 0], ['p1', 4, 2], ['p0', 3, 0], ['p1', 3, 2], ['p0', 4, 0], ['p1', 4, 2]]) {
    assert.equal(s.turn, 'player');
    const ev = mv(s, id, r, c);
    if (ev.againTaken) taken.push(ev.againTaken);
  }
  assert.deepEqual(taken, ['a', 'b'], 'each pair names its own');
  assert.equal(s.turn, 'enemy');
});

test('the horrors never go again', () => {
  const s = army();
  assert.ok(!Engine.againOpen(s, 'enemy'), 'not theirs');
  mv(s, 'p0', 4, 0);
  mv(s, 'p1', 4, 2);
  assert.equal(s.turn, 'enemy');
  assert.ok(!Engine.againOpen(s, 'enemy'), 'not even on their own turn');
  assert.ok(!Engine.againOpen(s, 'player'), 'and not yours while it is theirs');
});

test('the chain: each action of yours is a link, the fight keeps the longest, the horrors are not counted', () => {
  const s = army();
  again(s);
  const links = [['p0', 4, 0], ['p1', 4, 2], ['p0', 3, 0], ['p1', 3, 2]].map(([id, r, c]) => mv(s, id, r, c).chain);
  assert.deepEqual(links, [1, 2, 3, 4]);
  assert.equal(Engine.chainBest(s, 'player'), 4);
  assert.equal(s.turn, 'enemy');
  assert.equal(Engine.chainNow(s, 'player'), 0, 'a new turn counts from nothing');
  const theirs = mv(s, 'e1', 1, 2);
  assert.equal(theirs.chain, undefined, 'their actions are no links');
  assert.equal(s.turn, 'enemy', 'their turn is two actions too');
  mv(s, 'e0', 1, 0);
  assert.equal(s.turn, 'player');
  assert.equal(mv(s, 'p0', 4, 0).chain, 1, 'your next turn starts at 1');
  assert.equal(Engine.chainBest(s, 'player'), 4, 'the longest stays');
});
