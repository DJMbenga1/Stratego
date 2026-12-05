'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const C = require('../js/content.js');
const R = require('../js/run.js');
const Search = require('../js/search.js');
const { worldFromView } = require('../tools/playbot/players.js');

function battle(player, enemy, config = {}) {
  const counts = pieces => pieces.reduce((a, [type]) => { a[type] = (a[type] || 0) + 1; return a; }, {});
  const g = E.createGame({
    cols: 7, rows: 7, deployRows: 2, maxTurns: 2, ...config,
    armies: { player: counts(player), enemy: counts(enemy) },
  });
  for (const [owner, prefix, pieces] of [['player', 'p', player], ['enemy', 'e', enemy]]) {
    pieces.forEach(([type, r, c], i) => g.pieces.push({
      id: prefix + i, owner, type, r, c, alive: true, quirks: [], revealed: false,
    }));
  }
  E.startBattle(g);
  return g;
}
const move = (g, pieceId, r, c) => E.applyMove(g, { pieceId, r, c });
const wake = { when: { kind: 'armyHalf' }, burst: 'call2', twists: [{ kind: 'vigil', every: 1 }] };

test('quiet play runs beyond the old limit without a tide or a master waking', () => {
  for (const twists of [[], [{ kind: 'timer' }]]) {
    const g = battle([['runner', 6, 0], ['banner', 6, 6]],
      [['runner', 0, 0], ['banner', 0, 6]], { tide: 35, wake, twists });
    for (let i = 0; i < 70; i++) {
      const p = move(g, 'p0', 6, 1 - (i % 2));
      const e = move(g, 'e0', 0, 1 - (i % 2));
      assert.ok(!p.woke && !p.tide && !e.woke && !e.tide);
    }
    assert.equal(g.turnCount, 71);
    assert.equal(g.phase, 'battle');
    assert.equal(g.winner, null);
  }
});

test('half the opening horror field rounds up, counts traps, and is public without exposing ranks', () => {
  const g = battle([['sapper', 4, 0], ['warlord', 4, 2], ['banner', 6, 6]],
    [['mine', 3, 0], ['runner', 3, 2], ['runner', 0, 0], ['banner', 0, 6]], { wake });
  assert.equal(E.wakeLeft(g), 2);
  assert.ok(!move(g, 'p0', 3, 0).woke);
  assert.equal(E.wakeLeft(g), 1);
  const view = E.viewFor(g, 'player');
  assert.equal(E.wakeLeft(view), 1);
  assert.equal(view.pieces.find(p => p.id === 'e1').type, null);
  for (const sample of [worldFromView, Search.worldFromView]) {
    const world = sample(view, { e1: 'runner', e2: 'runner', e3: 'banner' }, E.makeRng(55));
    assert.equal(E.wakeLeft(world), 1);
  }
  move(g, 'e2', 0, 1);
  const ev = move(g, 'p1', 3, 2);
  assert.equal(ev.woke.burst, 'call2');
  assert.equal(ev.fired.filter(e => e.rule === 'wake').length, 1);
  assert.ok(!move(g, 'e2', 0, 0).woke);
  assert.equal(g.awakeLoss, 2);
});

test('player losses turn the tide without waking the master', () => {
  const g = battle([['runner', 4, 0], ['runner', 6, 0], ['banner', 6, 6]],
    [['captain', 3, 0], ['runner', 0, 0], ['banner', 0, 6]], { wake, tide: 35 });
  const ev = move(g, 'p0', 3, 0);
  assert.deepEqual(ev.tide.sort(), ['e2', 'p2']);
  assert.equal(E.wakeLeft(g), 1);
  assert.ok(!ev.woke);
  assert.equal(E.viewFor(g, 'enemy').tideTurned, true);
});

test('a restored horror offsets a loss before the half-army threshold', () => {
  const g = battle([['warlord', 4, 0], ['runner', 6, 0], ['banner', 6, 6]],
    [['runner', 3, 0], ['runner', 2, 0], ['runner', 0, 0], ['banner', 0, 6]], { wake });
  move(g, 'p0', 3, 0);
  assert.ok(E.mendOne(g, 'enemy'));
  assert.equal(E.wakeLeft(g), 2);
  move(g, 'e2', 0, 1);
  assert.ok(!move(g, 'p0', 2, 0).woke);
  assert.equal(E.wakeLeft(g), 1);
});

test('the Climber exposes the player book at half losses without ending the fight', () => {
  const g = battle([['runner', 4, 0], ['runner', 6, 0], ['banner', 6, 6]],
    [['captain', 3, 0], ['runner', 0, 0], ['banner', 0, 6]], { twists: [{ kind: 'climb' }] });
  const ev = move(g, 'p0', 3, 0);
  assert.equal(ev.called, 'p2');
  assert.equal(g.phase, 'battle');
});

test('Restraint commits its target on another loss of its army, with no waiting timer', () => {
  const g = battle([['warlord', 4, 0], ['runner', 6, 0], ['banner', 6, 6]],
    [['runner', 3, 0], ['runner', 0, 0], ['captain', 0, 3], ['banner', 0, 6]],
    { mods: { player: { restraint: true, committal: true } } });
  const target = E.byId(g, 'e1');
  target.revealed = true;
  assert.ok(E.useAction(g, 'player', 'restraint', target.id));
  assert.ok(E.heldNow(g, target));
  const ev = move(g, 'p0', 3, 0);
  assert.ok(ev.fired.some(e => e.rule === 'committal'));
  assert.equal(target.owner, 'player');
  assert.ok(!E.heldNow(g, target));
});

test('every waking master on a descent uses the half-army trigger on a 7×7 board', () => {
  for (const [id, boss] of Object.entries(C.BOSSES)) {
    if (!boss.wake) continue;
    const run = R.newRun({ seed: 42 });
    run.act = boss.act;
    run.bosses[boss.act] = id;
    R.setupFight(run, { kind: 'boss', id: boss.act + '-boss' });
    R.beginFight(run);
    const g = run.fight.game;
    assert.equal(g.wake.when.kind, 'armyHalf');
    assert.equal(E.wakeNeed(g), Math.ceil(g.openingArmy.enemy / 2));
    assert.equal(g.rows, 7);
    assert.equal(g.cols, 7);
  }
});

test('Borrowed Hours and Late Hour postpone the tide by additional army losses', () => {
  const g = battle(
    [['warlord', 5, 0], ['banner', 6, 6]],
    [['runner', 0, 0], ...[1, 2, 3, 4, 5, 6, 7].map(i => ['runner', 4 - Math.floor((i - 1) / 2), (i - 1) % 2]), ['banner', 0, 6]],
    { tide: true, tideDelay: 1, mods: { player: { ritebook: ['lateHour'] } } });
  g.memo.player.lateHour = true;
  // Eight opening horrors. Half is four, plus one for the pact and two for the rite.
  for (let i = 1; i <= 6; i++) E.byId(g, 'e' + i).alive = false;
  const quiet = move(g, 'p0', 5, 1);
  assert.ok(!quiet.tide);
  move(g, 'e0', 0, 1);
  E.byId(g, 'e7').alive = false;
  assert.deepEqual(move(g, 'p0', 5, 0).tide.sort(), ['e8', 'p1']);
});

test('a saved battle keeps the opening denominator when a reserve has already entered', () => {
  const g = battle([['runner', 6, 0], ['banner', 6, 6]],
    [['runner', 0, 0], ['runner', 1, 0], ['banner', 0, 6]], { wake });
  delete g.openingArmy;
  g.wake.when = { kind: 'turn', n: 2 };
  g.armies.enemy.runner++;
  g.pieces.push({ ...E.byId(g, 'e0'), id: 'en1', c: 1 });
  const run = R.newRun({ seed: 1 });
  run.fight = { game: g };
  const saved = R.sanitize(JSON.parse(JSON.stringify(run))).fight.game;
  assert.equal(saved.openingArmy.enemy, 2);
  assert.equal(saved.wake.when.kind, 'armyHalf');
  assert.equal(E.wakeLeft(saved), 1);
});

test('waking resets a recurring twist counter even if the same twist ran while asleep', () => {
  const g = battle([['warlord', 6, 0], ['runner', 6, 2], ['banner', 6, 6]],
    [['runner', 5, 0], ['runner', 4, 0], ['runner', 3, 0], ['runner', 0, 0], ['banner', 0, 6]],
    { twists: [{ kind: 'vigil', every: 1 }], wake });
  move(g, 'p0', 5, 0);
  assert.equal(g.twistLoss.vigil, 1);
  move(g, 'e3', 0, 1);
  assert.ok(move(g, 'p0', 4, 0).woke);
  assert.equal(g.twistLoss.vigil, undefined);
  move(g, 'e3', 0, 0);
  move(g, 'p0', 3, 0);
  assert.equal(g.twistLoss.vigil, 1);
});

test('a restraint that ends at a loss stays lifted when a horror returns', () => {
  const g = battle([['warlord', 4, 0], ['runner', 6, 0], ['banner', 6, 6]],
    [['runner', 3, 0], ['captain', 0, 0], ['banner', 0, 6]],
    { mods: { player: { restraint: true } } });
  const captive = E.byId(g, 'e1');
  captive.revealed = true;
  assert.ok(E.useAction(g, 'player', 'restraint', captive.id));
  assert.ok(E.heldNow(g, captive));
  move(g, 'p0', 3, 0);
  assert.ok(!E.heldNow(g, captive));
  assert.ok(E.mendOne(g, 'enemy'));
  assert.ok(!E.heldNow(g, captive));
});

test('a shuffle moves the trap and its abilities together and leaves disguised ranks in place', () => {
  const g = battle([['runner', 6, 0], ['banner', 6, 6]],
    [['mine', 0, 1], ['captain', 0, 2], ['runner', 0, 3], ['banner', 0, 6]]);
  const trap = E.byId(g, 'e0');
  trap.quirks = ['creeping'];
  trap.moveOnce = 1;
  trap.unit = 'trap-unit';
  const masked = E.byId(g, 'e2');
  masked.mask = 'colonel';
  for (let i = 0; i < 12 && trap.type === 'mine'; i++) E.shuffleHidden(g, 'enemy');
  assert.notEqual(trap.type, 'mine');
  assert.equal(masked.type, 'runner');
  assert.equal(masked.mask, 'colonel');
  const movedTrap = g.pieces.find(p => p.type === 'mine');
  assert.deepEqual(movedTrap.quirks, ['creeping']);
  assert.equal(movedTrap.moveOnce, 1);
  assert.equal(movedTrap.unit, 'trap-unit');
  assert.equal(trap.moveOnce, 0);
});

test('legacy bargains and pacts keep their effects after loading without restoring a deadline', () => {
  const g = battle([['runner', 6, 0], ['banner', 6, 6]],
    [['runner', 0, 0], ['banner', 0, 6]], { wake });
  g.wake.notBefore = 20;
  delete g.openingArmy;
  const run = R.newRun({ seed: 1 });
  run.fight = { game: g, soldHour: true, wake: { ...g.wake } };
  R.sanitize(run);
  R.sanitize(run);
  assert.equal(g.wake.quiet, true);
  assert.equal(run.fight.wake.quiet, true);
  assert.deepEqual(g.twists, [{ kind: 'pursuit' }]);
  assert.deepEqual(run.fight.twists, [{ kind: 'pursuit' }]);

  delete g.tideDelay;
  g.tide = 35;
  run.pacts = ['borrowedHours'];
  R.sanitize(run);
  assert.equal(g.tideDelay, 1);
});
