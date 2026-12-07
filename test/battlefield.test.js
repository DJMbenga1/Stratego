'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const expeditions = Object.keys(C.STARTS).filter(id => id !== 'library');
const node = kind => ({ id: 'battlefield-test', kind });

function reachable(b, starts, blocked) {
  const queue = starts.filter(([r, c]) => !blocked.has(r * b.cols + c));
  const seen = new Set(queue.map(([r, c]) => r * b.cols + c));
  for (const [r, c] of queue) for (const [dr, dc] of Engine.DIRS) {
    const rr = r + dr, cc = c + dc, key = rr * b.cols + cc;
    if (Engine.inBounds(b, rr, cc) && !blocked.has(key) && !seen.has(key)) {
      seen.add(key);
      queue.push([rr, cc]);
    }
  }
  return seen;
}

test('all eighteen descent boards have clear deployments and at least three independent crossings', () => {
  const layouts = new Set();
  for (const floor of C.ACTS) for (const id of floor.boards) {
    const b = Engine.BOARDS[id];
    assert.deepEqual([b.rows, b.cols, b.deployRows, b.maxTurns], [7, 7, 2, 60], id);
    assert.equal(b.eyes.length, [0, 0, 1, 2, 2, 3][floor.n - 1], id);
    const key = ([r, c]) => r * b.cols + c;
    const blocked = new Set(b.lakes.map(key));
    assert.equal(blocked.size, b.lakes.length, id);
    assert.ok(b.lakes.every(([r, c]) => r >= 2 && r <= 4 && Engine.inBounds(b, r, c)), id);
    assert.ok(b.eyes.every(eye => blocked.has(key(eye))), id);
    assert.equal(reachable(b, [[0, 0]], blocked).size, 49 - blocked.size, id);
    layouts.add(b.lakes.map(key).join(','));
    const ground = Array.from({ length: 21 }, (_, i) => i + 14).filter(i => !blocked.has(i));
    // Two static traps cannot cut every route between deployment zones.
    for (const i of ground) for (const j of ground.filter(x => x > i)) {
      const seen = reachable(b, [[0, 0]], new Set([...blocked, i, j]));
      assert.ok(seen.has(48), `${id} cut by ${i}, ${j}`);
    }
  }
  assert.equal(layouts.size, 18);
});

// The classic rules (combat: {}): every piece in its own zone. The combat rules: the same, but for the horrors' forward
// ranks (forwardDeploy), at most Engine.FORWARD_MAX movers on their forward row, never a runner, the 7 or a still piece.
for (const [label, combat] of [['the classic rules', {}], ['the combat rules', null]])
test('every expedition deploys against every master and room type across all Terror levels: ' + label, () => {
  let forward = 0;
  for (const start of expeditions) for (const terror of [0, 1, 2, 3, 4, 5]) {
    const run = Run.newRun(Object.assign({ seed: 52 + terror, start, terror }, combat ? { combat } : {}));
    for (let i = 0; i < 18; i++) Run.addUnit(run, ['runner', 'mine', 'sapper', 'assassin', 'colonel'][i % 5]);
    for (const floor of C.ACTS) {
      run.act = floor.n;
      for (const encounter of ['fight', 'elite', ...C.BOSS_POOL[floor.n]]) {
        const boss = C.BOSSES[encounter];
        if (boss) run.bosses[run.act] = encounter;
        Run.setupFight(run, node(boss ? 'boss' : encounter));
        assert.ok(Run.lockLineup(run), Run.lockWhy(run));
        const g = run.fight.game;
        assert.equal(g.cols, 7);
        assert.equal(g.rows, 7);
        assert.equal(g.pieces.length, new Set(g.pieces.map(p => p.r * g.cols + p.c)).size);
        const out = g.pieces.filter(p => !Engine.inZone(g, p.owner, p.r, p.c));
        if (combat) assert.equal(out.length, 0);
        else {
          assert.ok(out.every(p => p.owner === 'enemy' && p.r === Engine.forwardRow(g, 'enemy') && Engine.INFO[p.type].mover &&
            !Engine.INFO[p.type].far && p.type !== 'warlord'), JSON.stringify(out.map(p => [p.owner, p.type, p.r, p.c])));
          assert.ok(out.length <= Engine.FORWARD_MAX);
          forward += out.length;
        }
        for (const side of ['player', 'enemy']) {
          assert.ok(Engine.armySize(g.armies[side]) <= 14);
          assert.equal(g.armies[side].banner, 1);
        }
        assert.equal(Run.hostFor(run).banner, 1);
        assert.equal(Engine.armySize(Run.hostFor(run)), Engine.armySize(g.armies.enemy) + (g.mods.enemy.kennel?.length || 0));
      }
    }
  }
  if (!combat) assert.ok(forward > 0, 'the horrors stand forward somewhere');
});

test('The Lowell Mill Bell and the Long Table commit overflow while mandatory mutations start on the board', () => {
  for (const power of ['human_wave', 'longTable']) {
    const run = Run.newRun({ seed: 68, start: 'grandarmy' });
    if (power === 'human_wave') Run.giveRelic(run, power);
    else run.pacts.push(power);
    while (run.army.length < Run.fieldCap(run) + 2) Run.addUnit(run, 'runner');
    const patient = run.army[Run.fieldCap(run) - 1];
    patient.transferred = true;
    patient.quirks.push('manyJointed');
    Run.setupFight(run, node('fight'));
    assert.ok(Run.lockLineup(run), Run.lockWhy(run));
    const g = run.fight.game;
    const piece = g.pieces.find(p => p.unit === patient.uid);
    assert.equal(piece.r, Engine.frontRow(g, 'player'));
    assert.equal(g.mods.player.kennel.length, Run.fieldCap(run) - 13);
    assert.ok(g.mods.player.kennel.every(k => run.fight.lineup.includes(k.unit) && !run.fight.bench.includes(k.unit)));
    assert.equal(run.fight.bench.length, 2);
    for (let i = 0; i < 8; i++) {
      Run.reshuffle(run);
      assert.equal(g.pieces.find(p => p.unit === patient.uid).r, 5);
    }
  }
});

test('an arranged legacy Watch fight can be edited, started, and resumed before transitioning to 7×7', () => {
  const floor = C.ACTS[0], current = floor.boards;
  const run = Run.newRun({ seed: 72, start: 'watch' });
  while (run.army.length < 16) Run.addUnit(run, 'runner');
  try {
    floor.boards = ['f1a'];
    Run.setupFight(run, node('fight'));
  } finally {
    floor.boards = current;
  }
  assert.equal(run.fight.lineup.length, 14);
  assert.ok(Run.lockLineup(run, true));
  const restored = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.ok(Run.editLineup(restored));
  assert.ok(Run.benchSwap(restored, restored.fight.lineup.at(-1), restored.fight.bench[0]));
  assert.ok(Run.lockLineup(restored, true));
  assert.equal(restored.fight.game.cols, 8);
  assert.equal(restored.fight.game.lakeGrid.length, 64);
  Run.beginFight(restored);
  const active = Run.sanitize(JSON.parse(JSON.stringify(restored)));
  assert.deepEqual(active.fight.game.pieces, restored.fight.game.pieces);
  assert.equal(active.fight.game.phase, 'battle');
  active.fight = null;
  Run.setupFight(active, node('fight'));
  assert.ok(Run.lockLineup(active));
  assert.equal(active.army.length, 16);
  assert.equal(active.fight.lineup.length, 13);
  assert.equal(active.fight.game.cols, 7);
});

test('a saved lineup with eight Many-jointed soldiers fields seven on the new front row', () => {
  const run = Run.newRun({ seed: 36, start: 'grandarmy' });
  while (run.army.length < 13) Run.addUnit(run, 'runner');
  run.lineup = run.army.map(u => u.uid);
  for (const u of run.army.slice(0, 8)) u.quirks.push('manyJointed');
  Run.setupFight(run, node('fight'));
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  const g = run.fight.game;
  const jointed = g.pieces.filter(p => p.owner === 'player' && p.quirks.includes('manyJointed'));
  assert.equal(jointed.length, 7);
  assert.ok(jointed.every(p => p.r === Engine.frontRow(g, 'player')));
  assert.equal(run.fight.bench.length, 1);
  assert.equal(run.army.length, 13);
});

test('extra Lowell Mill Bell places do not make a lineup impossible when all Transference patients are officers', () => {
  const run = Run.newRun({ seed: 89, start: 'asylum' });
  Run.giveRelic(run, 'human_wave');
  for (let i = 0; i < 13; i++) Run.addUnit(run, 'captain').transferred = true;
  Run.setupFight(run, node('fight'));
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  assert.equal(run.fight.lineup.filter(uid => run.army.find(u => u.uid === uid).transferred).length, 12);
});

test('a Works train can turn from a legal 7×7 arrangement into the neutral ground', () => {
  const run = Run.newRun({ seed: 48, start: 'works' });
  Run.addUnit(run, 'captain');
  Run.addUnit(run, 'captain');
  Run.setupFight(run, node('fight'));
  assert.ok(Run.lockLineup(run, true));
  const g = run.fight.game;
  const front = Engine.frontRow(g, 'player');
  const start = [0, 1, 2, 3].find(c => !Engine.isLake(g, front - 1, c));
  const own = g.pieces.filter(p => p.owner === 'player');
  const engines = own.filter(p => p.type === 'captain' || p.type === 'warlord');
  const rest = own.filter(p => !engines.includes(p));
  engines.forEach((p, i) => Object.assign(p, { r: front, c: start + i }));
  rest.forEach((p, c) => Object.assign(p, { r: front + 1, c }));
  assert.ok(Engine.deployAction(g, 'player', 'couple', null));
  Run.beginFight(run);
  const move = Engine.legalMoves(g, 'player').find(m => m.pieceId === engines[0].id && m.r === front - 1 && m.c === start);
  assert.ok(move);
  assert.ok(Run.playerMove(run, move));
  assert.deepEqual(engines.map(p => [p.r, p.c]), [[front - 1, start], [front, start], [front, start + 1], [front, start + 2]]);
  assert.equal(g.memo.player.train.ids.length, 4);
});

test('ordinary 7×7 horror rosters hold across recruitment, bench edits and reload for every expedition', () => {
  for (const start of expeditions) for (const { n: act } of C.ACTS) {
    const opening = Run.newRun({ seed: 12, start, terror: 4 });
    const developed = Run.newRun({ seed: 12, start, terror: 4 });
    opening.act = developed.act = act;
    const recruit = Run.addUnit(developed, 'warlord');
    const veteran = developed.army.find(unit => Engine.INFO[unit.type].mover);
    veteran.quirks.push('slayer');
    Run.setupFight(opening, node('fight'));
    Run.setupFight(developed, node('fight'));
    const host = Run.hostFor(opening);
    assert.deepEqual(Run.hostFor(developed), host, start + ' floor ' + act);
    assert.ok(Run.benchRemove(developed, recruit.uid));
    const loaded = Run.sanitize(JSON.parse(JSON.stringify(developed)));
    assert.deepEqual(Run.hostFor(loaded), host);
    assert.ok(Run.lockLineup(loaded), Run.lockWhy(loaded));
    assert.deepEqual(loaded.fight.game.armies.enemy, host);
  }
});
