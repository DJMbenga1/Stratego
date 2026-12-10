'use strict';
/* The builds' tactics (docs/ENGINE_REWORK.md section 4.5, phase 4): Hem In (the engine), Rampage and Stand Fast (the
 * champion), Cut and Run (the assassin) and Kindred Flesh (the occultist), each a combo flag in js/combos.js and a card
 * in C.TACTICS. Built positions on the 6x6 skirmish board (lakes at (2,1) (3,1) (2,4) (3,4)); the player's back row is
 * row 5, the horrors' row 0. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const BUILD = { hem_in: 'engine', rampage: 'champion', stand_fast: 'champion', cut_and_run: 'assassin', kindred_flesh: 'occultist' };

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  s.turn = 'player';
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces.filter(q => q.owner === side)) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, { xf_grants: 1, xf_twoActions: 1 }, mods || {});
  Engine.fillUses(s);
  return s;
}
const HIDDEN = { revealed: false, seen: null };
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const fired = (ev, rule) => (ev.fired || []).filter(e => e.rule === rule);
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const queue = s => ((s.memo.player && s.memo.player.xQueue) || {}).list || [];
const given = (s, src) => (armed(s) && armed(s).src === src ? 1 : 0) + queue(s).filter(x => x.src === src).length;
// Their turn's move, and the turn coming back to the player (turnBegun fires as it does).
const theirs = (s, id, r, c) => { s.turn = 'enemy'; s.extra.enemy = null; return go(s, id, r, c); };

test('the builds\' tactics: a card each in the grammar, a combo flag, a grant from a tactic, a report line; every build has two or more', () => {
  for (const [id, build] of Object.entries(BUILD)) {
    const T = C.TACTICS[id];
    assert.ok(T && T.combo && T.action && T.tactic, id);
    assert.equal(T.build, build, id);
    assert.equal(Engine.COMBO_TACTICS[id], T.flag, id);
    assert.equal(Engine.XFLAGS[T.flag].group, 'combo', id);
    assert.equal(Engine.GRANT_SOURCES[T.flag].origin, 'tactic', id);
    assert.ok(C.FIRED[T.flag], id);
    assert.ok(Engine.standardFlags().includes(T.flag), id + ' is a base rule');
  }
  const by = {};
  for (const T of Object.values(C.TACTICS)) by[T.build] = (by[T.build] || 0) + 1;
  for (const b of ['engine', 'champion', 'swarm', 'fortress', 'assassin', 'occultist']) assert.ok(by[b] >= 2, b + ' has ' + by[b]);
  // Dealt in a descent whose army can meet them: Cut and Run wants a 1, Kindred Flesh a mutation.
  const run = Run.newRun({ seed: 5, start: 'burglars' });
  for (const id of ['hem_in', 'rampage', 'stand_fast', 'cut_and_run']) assert.ok(Run.tacticOpen(run, C.TACTICS[id]), id);
  assert.equal(Run.tacticOpen(run, C.TACTICS.kindred_flesh), false, 'no mutation, no Kindred Flesh');
  run.army[0].quirks = (run.army[0].quirks || []).concat(['gills']);
  assert.ok(Run.tacticOpen(run, C.TACTICS.kindred_flesh));
});

test('Hem In: a maneuver to beside a hidden horror another of yours stands beside gives the mover a tactical action; never its own', () => {
  // A hidden runner at (2,3) with your sapper beside it at (2,2); your 4 steps up to (3,3), beside it too.
  const s = hand([['major', 4, 3], ['sapper', 2, 2], ['banner', 5, 5]], [['runner', 2, 3, HIDDEN], ['runner', 0, 3, HIDDEN], ['banner', 0, 0]], { hemIn: 1 });
  const ev = go(s, 'p0', 3, 3);
  assert.equal(fired(ev, 'hemIn').length, 1);
  assert.equal(armed(s).src, 'hemIn');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  assert.ok(!armed(s).noAttack, 'a tactical action: it may attack the horror');
  assert.equal(go(s, 'p0', 2, 3).attack.result, 'attacker');
  // A revealed horror, no; no other piece of yours beside it, no; an attack, no.
  const t = hand([['major', 4, 3], ['sapper', 2, 2], ['banner', 5, 5]], [['runner', 2, 3], ['banner', 0, 0]], { hemIn: 1 });
  assert.equal(fired(go(t, 'p0', 3, 3), 'hemIn').length, 0, 'the horror is revealed');
  const u = hand([['major', 4, 3], ['banner', 5, 5]], [['runner', 2, 3, HIDDEN], ['banner', 0, 0]], { hemIn: 1 });
  assert.equal(fired(go(u, 'p0', 3, 3), 'hemIn').length, 0, 'none of yours beside it');
  // Its own action does not set it off again: the 4 steps from one hemmed horror to beside another.
  // A second hidden horror at (4,2) with your runner beside it at (5,2): the 4's step to (3,2), made under Hem In, gives none.
  const w = hand([['major', 4, 3], ['sapper', 2, 2], ['runner', 5, 2], ['banner', 5, 5]], [['runner', 2, 3, HIDDEN], ['seer', 4, 2, HIDDEN], ['banner', 0, 0]], { hemIn: 1 });
  go(w, 'p0', 3, 3);
  assert.equal(armed(w).src, 'hemIn');
  const ev2 = go(w, 'p0', 3, 2);
  assert.ok(!ev2.attack, 'a maneuver under its own action');
  assert.equal(fired(ev2, 'hemIn').length, 0);
  // Two copies: two actions.
  const x = hand([['major', 4, 3], ['sapper', 2, 2], ['banner', 5, 5]], [['runner', 2, 3, HIDDEN], ['banner', 0, 0]], { hemIn: 2 });
  go(x, 'p0', 3, 3);
  assert.equal(given(x, 'hemIn'), 2);
});

test('Rampage: your highest rank that destroys a horror by attacking gets a tactical action, and goes on while it wins', () => {
  const s = hand([['warlord', 3, 2], ['colonel', 5, 0], ['banner', 5, 5]], [['runner', 2, 2], ['major', 1, 2], ['sapper', 0, 2], ['banner', 0, 0]], { rampage: 1 });
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(fired(ev, 'rampage').length, 1);
  assert.equal(armed(s).src, 'rampage');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  assert.ok(armed(s).ownerOnly, 'that it is your highest rank is yours to know');
  // Under it, another win: it goes on.
  const ev2 = go(s, 'p0', 1, 2);
  assert.equal(ev2.attack.result, 'attacker');
  assert.equal(fired(ev2, 'rampage')[0].data.kind, 'rampageOn');
  assert.equal(armed(s).src, 'rampage');
  assert.equal(go(s, 'p0', 0, 2).attack.result, 'attacker', 'and on');
  // Not your highest rank: no Rampage.
  const t = hand([['warlord', 5, 3], ['colonel', 3, 2], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0]], { rampage: 1 });
  assert.equal(fired(go(t, 'p1', 2, 2), 'rampage').length, 0);
  // A 5 that is your highest is the champion.
  const u = hand([['colonel', 3, 2], ['major', 5, 0], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0]], { rampage: 1 });
  assert.equal(fired(go(u, 'p0', 2, 2), 'rampage').length, 1);
  // The horrors never see it.
  assert.equal(Engine.viewFor(u, 'enemy').extra.player, null);
});

test('Stand Fast: a horror that attacks your highest rank and falls leaves it a tactical action first thing on your turn', () => {
  const s = hand([['warlord', 4, 0], ['runner', 5, 2], ['banner', 5, 5]], [['runner', 3, 0], ['major', 0, 5], ['banner', 0, 0]], { standFast: 1 });
  const ev = theirs(s, 'e0', 4, 0);
  assert.equal(ev.attack.result, 'defender');
  assert.ok(fired(ev, 'standFast').some(e => e.data.kind === 'owed'));
  assert.equal(s.turn, 'player');
  assert.equal(armed(s).src, 'standFast');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  assert.ok(!armed(s).noAttack, 'a tactical action');
  // Your 2 holds while your 7 stands: not your highest, nothing.
  const t = hand([['warlord', 5, 0], ['sapper', 4, 0], ['banner', 5, 5]], [['runner', 3, 0], ['major', 0, 5], ['banner', 0, 0]], { standFast: 1 });
  const e2 = theirs(t, 'e0', 4, 0);
  assert.equal(e2.attack.result, 'defender');
  assert.equal(fired(e2, 'standFast').length, 0);
  assert.equal(armed(t), null);
});

test('Cut and Run: your 1 that attacks gives another piece a tactical action, and a maneuver to itself if it wins', () => {
  const s = hand([['assassin', 3, 2], ['major', 5, 0], ['banner', 5, 5]], [['warlord', 2, 2], ['runner', 0, 3], ['banner', 0, 0]], { cutAndRun: 1 });
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.attack.result, 'attacker', 'the striking 1');
  assert.equal(fired(ev, 'cutAndRun').length, 1);
  assert.equal(given(s, 'cutAndRun'), 2);
  assert.equal(armed(s).src, 'cutAndRun');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  assert.ok(armed(s).noAttack, 'first the 1 runs: a maneuver');
  const next = queue(s).find(x => x.src === 'cutAndRun');
  assert.ok(next && !next.noAttack, 'then another piece: a tactical action');
  // A 1 that loses: it learned what it hit, and another piece gets a tactical action.
  const l = hand([['assassin', 3, 2], ['major', 5, 0], ['banner', 5, 5]], [['colonel', 2, 2], ['banner', 0, 0]], { cutAndRun: 1 });
  const lost = go(l, 'p0', 2, 2);
  assert.equal(lost.attack.result, 'defender');
  assert.equal(fired(lost, 'cutAndRun').length, 1);
  assert.equal(given(l, 'cutAndRun'), 1);
  assert.ok(!armed(l).noAttack && armed(l).lock.not, 'another piece, a tactical action');
  // Another rank's attack, no; a 1's move that does not attack, no.
  const t = hand([['runner', 3, 2], ['banner', 5, 5]], [['assassin', 2, 2], ['banner', 0, 0]], { cutAndRun: 1 });
  assert.equal(go(t, 'p0', 2, 2).attack.result, 'attacker');
  assert.equal(armed(t), null);
  const m = hand([['assassin', 4, 2], ['major', 5, 0], ['banner', 5, 5]], [['colonel', 0, 2], ['banner', 0, 0]], { cutAndRun: 1 });
  assert.equal(fired(go(m, 'p0', 3, 2), 'cutAndRun').length, 0);
});

test('Kindred Flesh: a piece with a mutation that destroys a horror by attacking gives another with a mutation a tactical action; never its own', () => {
  const MUT = { quirks: ['gills'] };
  const s = hand([['colonel', 3, 2, MUT], ['runner', 5, 0, MUT], ['major', 5, 3], ['banner', 5, 5]], [['runner', 2, 2], ['major', 0, 3], ['banner', 0, 0]], { kindredFlesh: 1 });
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(fired(ev, 'kindredFlesh').length, 1);
  assert.equal(armed(s).src, 'kindredFlesh');
  assert.deepEqual(armed(s).lock, { among: ['p1'] }, 'only the other mutated piece');
  assert.ok(armed(s).ownerOnly);
  // No mutation on the killer, nothing.
  const t = hand([['colonel', 3, 2], ['runner', 5, 0, MUT], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0]], { kindredFlesh: 1 });
  go(t, 'p0', 2, 2);
  assert.equal(armed(t), null);
  // No other mutated piece, nothing.
  const u = hand([['colonel', 3, 2, MUT], ['runner', 5, 0], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 0]], { kindredFlesh: 1 });
  go(u, 'p0', 2, 2);
  assert.equal(armed(u), null);
});
