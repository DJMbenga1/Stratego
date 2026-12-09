'use strict';
/* The read of your habits (docs/AI.md "The read of your habits"; the owner, 8 Dec 2026: "If I'm moving a big rank 7
 * frequently the AI should send a counter, if I'm running a bunch of small low ranks, the ai should send its larger
 * units"). AI.habitsOf reads which of your pieces do the work from the public record alone; the horrors answer a menace
 * with its counter and walls and a swarm with their officers. Combat rules only: classic play is as it was. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
require('../js/run.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');

const piece = (id, owner, type, r, c, x) => Object.assign({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null,
  moved: false, movedFar: false, far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] }, x || {});
/* A begun fight on the 7×7 board d1a (water at (3,1), (4,1), (3,5), (4,5)). A piece is [type, r, c, fields]; one with
 * { dead: true, killedBy: kind } lies fallen, taken by the first piece of the other side of that kind. */
function setup(player, enemy, combat) {
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.d1a, { armies: { player: {}, enemy: {} }, combat: combat || {}, seed: 7 }));
  s.pieces = [];
  player.forEach(([type, r, c, x], i) => s.pieces.push(piece('p' + i, 'player', type, r, c, x)));
  enemy.forEach(([type, r, c, x], i) => s.pieces.push(piece('e' + i, 'enemy', type, r, c, x)));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.notes = Engine.startBattle(s);
  for (const p of s.pieces) {
    if (!p.dead) continue;
    const k = s.pieces.find(x => x.owner !== p.owner && x.type === p.killedBy);
    if (k) p.killerId = k.id;
    p.alive = false; p.r = -1; p.c = -1; p.revealed = true; delete p.dead;
    s.falls[p.owner][p.type] = (s.falls[p.owner][p.type] || 0) + 1;
  }
  s.turn = 'enemy';
  return s;
}
const scored = (s, skill) => {
  const v = Engine.viewFor(s, 'enemy');
  return AI.scoreMoves(v, { profile: C.aiProfileOf(skill, 'fight'), noise: false }).sort((a, b) => b.s - a.s)
    .map(x => Object.assign(x, { p: v.pieces.find(q => q.id === x.m.pieceId) }));
};
const read = s => AI.habitsOf(Engine.viewFor(s, 'enemy'));

// Your 7, shown, out in the middle: it has made six moves and taken two horrors. The horrors' 1 (the assassin) waits at
// (1,0), their martyr at (1,6), their Volume at (0,3) between two traps.
const shown = x => Object.assign({ revealed: true, seen: 'fight', moved: true }, x);
const yours = seven => [['warlord', seven[0], seven[1], shown({ steps: seven[2] == null ? 6 : seven[2] })],
  ['captain', 5, 2], ['colonel', 5, 4], ['sapper', 5, 0], ['runner', 5, 6], ['assassin', 6, 2], ['mine', 6, 3], ['banner', 6, 4], ['major', 6, 1], ['seer', 6, 5]];
const theirs = (kills, at) => [['banner', 0, 3], ['mine', 0, 2], ['mine', 0, 4], ['assassin', (at || [1, 0])[0], (at || [1, 0])[1]], ['martyr', 1, 6],
  ['captain', 1, 4], ['colonel', 1, 2], ['sapper', 0, 0], ['runner', 0, 6]].concat(kills ? [['major', -1, -1, { dead: true, killedBy: 'warlord' }], ['seer', -1, -1, { dead: true, killedBy: 'warlord' }]] : []);

test('the read: a shown 7 that does the work is the menace, by its moves or its kills; an idle one is none', () => {
  const s = setup(yours([4, 3]), theirs(true), { coord: 1 });
  const h = read(s);
  assert.equal(h.menace && h.menace.q.type, 'warlord');
  assert.equal(h.act.get('p0'), 6 + 2 * AI.HABIT.kill);
  // Idle and with no kills: no menace. Its kills alone (two, at AI.HABIT.kill each) make it one.
  assert.equal(read(setup(yours([4, 3, 0]), theirs(false), { coord: 1 })).menace, null);
  assert.equal(read(setup(yours([4, 3, 0]), theirs(true), { coord: 1 })).menace.q.type, 'warlord');
});

test('the read is honest: dealing your hidden pieces again changes nothing in it', () => {
  const s = setup(yours([4, 3]), theirs(true), { coord: 1 });
  const t = JSON.parse(JSON.stringify(s));
  // Two of your hidden pieces trade kinds (the army is the same): the captain and the colonel, the trap and the Volume.
  const by = id => t.pieces.find(p => p.id === id);
  [by('p1').type, by('p2').type] = [by('p2').type, by('p1').type];
  [by('p6').type, by('p7').type] = [by('p7').type, by('p6').type];
  const a = read(s), b = read(t);
  assert.deepEqual([a.share, a.swarm, a.menace && a.menace.q.id, [...a.act]], [b.share, b.swarm, b.menace && b.menace.q.id, [...b.act]]);
});

test('a menace\'s counter: the horrors\' 1 walks to your 7 and the martyr with it; under the classic rules neither', () => {
  for (const skill of [1, 3]) {
    const sc = scored(setup(yours([4, 3]), theirs(true), { coord: 1 }), skill);
    assert.equal(sc[0].p.type, 'assassin', `skill ${skill}: ${JSON.stringify(sc[0].m)} ${JSON.stringify(sc[0].info)}`);
    assert.ok(sc[0].info.counter > 0);
    assert.ok(sc.some(x => x.p.type === 'martyr' && x.info.counter > 0), 'the martyr walks to it too');
    assert.ok(scored(setup(yours([4, 3]), theirs(true), {}), skill).every(x => !x.info.counter), `classic, skill ${skill}`);
  }
});

test('a counter your 7 beats striking first waits two squares off, where your 7 must come to it', () => {
  // Your 7 at (4,0) below the water; the horrors' 1 at (2,0), two squares off: the step beside it earns nothing.
  const sc = scored(setup(yours([4, 0]), theirs(true, [2, 0]), { coord: 1 }), 3);
  const beside = sc.find(x => x.p.type === 'assassin' && x.m.r === 3 && x.m.c === 0);
  assert.ok(beside && !(beside.info.counter > 0), JSON.stringify(beside && beside.info));
  assert.ok(sc[0] !== beside, 'the step beside your 7 is not their choice');
  // From three squares off it closes to two.
  const far = scored(setup(yours([4, 0]), theirs(true, [1, 0]), { coord: 1 }), 3);
  assert.ok(far.find(x => x.p.type === 'assassin' && x.m.r === 2 && x.m.c === 0).info.counter > 0);
});

// Your small pieces out in front, your officers at home: two runners, a seer and a sapper shown (the seer and the 3 come
// into the horrors' half), your 7 shown and idle at home.
const smallOut = (steps, kills) => {
  const sh = { revealed: true, seen: 'fight', moved: !!steps, steps };
  return {
    P: [['runner', 3, 2, sh], ['runner', 2, 4, sh], ['seer', 3, 3, sh], ['sapper', 3, 6, Object.assign({}, sh, { steps: steps ? 4 : 0 })],
      ['warlord', 6, 2, { revealed: true, seen: 'fight' }], ['captain', 6, 4], ['colonel', 5, 3], ['assassin', 6, 1], ['mine', 6, 3], ['banner', 6, 5], ['major', 5, 0]],
    E: [['banner', 0, 3], ['mine', 0, 2], ['mine', 0, 4], ['assassin', 1, 0], ['martyr', 0, 6], ['captain', 0, 1], ['colonel', 1, 2],
      ['sapper', 1, 3], ['runner', 0, 0], ['major', 1, 5], ['warlord', 0, 5]].concat(kills ? [['seer', -1, -1, { dead: true, killedBy: 'sapper' }]] : []),
  };
};

test('the read\'s share: your 1s to 3s doing more than their part of the known work read as a swarm, your officers doing it as none', () => {
  const { P, E } = smallOut(5, true);
  const h = read(setup(P, E, { coord: 1 }));
  // The known pieces, runners left out: the seer, the 3 and your 7. The 1s to 3s did all the work and are two of three.
  assert.ok(Math.abs(h.share - (1 - 2 / 3)) < 1e-9 && h.swarm === 1, JSON.stringify({ share: h.share, swarm: h.swarm }));
  // The same board with your officers shown and doing the moving instead.
  const P2 = P.map(([t, r, c, x]) => (['warlord', 'captain', 'colonel'].indexOf(t) >= 0 ? [t, r, c, shown({ steps: 5 })] : [t, r, c, x && x.revealed ? Object.assign({}, x, { steps: 0 }) : x]));
  const h2 = read(setup(P2, E, { coord: 1 }));
  assert.ok(h2.share < 0 && h2.swarm === 0, JSON.stringify({ share: h2.share, swarm: h2.swarm }));
  // Your runners alone doing the work (every army scouts with them): no swarm.
  const P3 = P.map(([t, r, c, x]) => [t, r, c, x && x.revealed && t !== 'runner' ? Object.assign({}, x, { steps: 0 }) : x]);
  assert.equal(read(setup(P3, smallOut(5, false).E, { coord: 1 })).swarm, 0);
  // Too little done to read: no swarm.
  assert.equal(read(setup(smallOut(0, false).P, E, { coord: 1 })).swarm, 0);
});

test('against a swarm the horrors\' officers are drawn to the small prey and hunt your busy small pieces in their half, more than with no read', () => {
  const on = smallOut(5, false), off = smallOut(0, false);
  for (const skill of [1, 3]) {
    const a = scored(setup(on.P, on.E, { coord: 1 }), skill), b = scored(setup(off.P, off.E, { coord: 1 }), skill);
    const step = (sc, t, r, c) => sc.find(x => x.p.type === t && x.m.r === r && x.m.c === c);
    // The colonel's step toward your runner at (3,2) and your seer at (3,3), and the 4's toward the seer and the 3.
    for (const [t, r, c] of [['colonel', 2, 2], ['major', 2, 5]]) {
      const x = step(a, t, r, c), y = step(b, t, r, c);
      assert.ok(x.s > y.s + 0.05, `skill ${skill} ${t}: ${x.s} vs ${y.s}`);
    }
    // Your busy small pieces in their half (not a runner) each draw a hunter: an officer of theirs that takes it, walking to it.
    assert.ok(a.some(x => ['captain', 'colonel', 'major'].indexOf(x.p.type) >= 0 && x.info.counter > 0), `skill ${skill}: a hunter's step`);
    assert.ok(b.every(x => !x.info.counter), `skill ${skill}: no hunter with no read`);
    // A small piece of theirs gains nothing from it.
    const ra = step(a, 'runner', 1, 1), rb = step(b, 'runner', 1, 1);
    if (ra && rb) assert.ok(Math.abs(ra.s - rb.s) < 0.05, `the runner: ${ra.s} vs ${rb.s}`);
  }
});
