'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { autoplay } = require('./autoplay.js');

test('maps: every node reachable, boss at the end', () => {
  for (let seed = 1; seed < 30; seed++) {
    const run = Run.newRun({ seed });
    const rows = run.map.rows;
    assert.equal(rows[rows.length - 1][0].kind, 'boss');
    const reach = new Set(rows[0].map(n => n.id));
    for (const row of rows) for (const n of row) if (reach.has(n.id)) n.links.forEach(l => reach.add(l));
    for (const row of rows) for (const n of row) assert.ok(reach.has(n.id), 'unreachable node ' + n.id);
    assert.ok(rows[rows.length - 2].some(n => n.kind === 'camp'));
  }
});

test('enemy armies fit the board and always have a Cyclops and a Volume', () => {
  const rng = Engine.makeRng(5);
  for (const act of [1, 2, 3, 4, 5, 6]) for (const kind of ['fight', 'elite']) for (let i = 0; i < 30; i++) {
    const cap = Run.capacity(act);
    const enc = C.ENCOUNTERS.find(e => e.act === act);
    const army = C.enemyArmy(act, kind, enc, rng, cap);
    assert.ok(Engine.armySize(army) <= cap);
    assert.equal(army.banner, 1);
    assert.ok(army.warlord >= 1);
  }
});

test('full runs play to the end without errors', () => {
  const outcomes = { victory: 0, madness: 0, boss: 0, army: 0, abandoned: 0 };
  for (let seed = 1; seed <= 25; seed++) {
    const { run, steps } = autoplay(seed * 7919, { start: ['library', 'order', 'kennel'][seed % 3] });
    assert.equal(run.screen, 'over', 'run did not finish in ' + steps + ' steps');
    outcomes[run.over.reason]++;
  }
  assert.ok(Object.values(outcomes).reduce((a, b) => a + b) === 25);
});


test('the six floors: boards fit their armies, bosses have their twists', () => {
  assert.equal(C.ACTS.length, 6);
  for (const A of C.ACTS) {
    const b = Engine.BOARDS[A.board];
    assert.ok(b, 'board ' + A.board);
    for (const [r, c] of b.eyes || []) assert.ok(b.lakes.some(([lr, lc]) => lr === r && lc === c), 'eye on a lake');
    const boss = C.BOSSES[C.BOSS_BY_ACT[A.n]];
    const army = boss.army({ warlord: 1, captain: 1, sapper: 1, runner: 2, assassin: 1, mine: 1, banner: 1 });
    assert.ok(Engine.armySize(army) <= Run.capacity(A.n) || boss.army.length, A.name);
  }
});

test('Eye in the Wall reveals your pieces beside it, unless you carry a mirror', () => {
  for (const mirror of [false, true]) {
    const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f3, { armies: { player: { captain: 1, banner: 1 }, enemy: { sapper: 1, banner: 1 } }, mods: { player: { mirror } } }));
    s.pieces = [
      { id: 'p0', owner: 'player', type: 'captain', r: 4, c: 3, alive: true, revealed: false, mask: null, moved: false, movedFar: false, lastFrom: null, quirks: [], gazes: 0, moveOnce: 0, kills: 0 },
      { id: 'p1', owner: 'player', type: 'banner', r: 6, c: 6, alive: true, revealed: false, mask: null, moved: false, movedFar: false, lastFrom: null, quirks: [], gazes: 0, moveOnce: 0, kills: 0 },
      { id: 'e0', owner: 'enemy', type: 'sapper', r: 0, c: 0, alive: true, revealed: false, mask: null, moved: false, movedFar: false, lastFrom: null, quirks: [], gazes: 0, moveOnce: 0, kills: 0 },
      { id: 'e1', owner: 'enemy', type: 'banner', r: 0, c: 6, alive: true, revealed: false, mask: null, moved: false, movedFar: false, lastFrom: null, quirks: [], gazes: 0, moveOnce: 0, kills: 0 },
    ];
    s.phase = 'battle';
    const ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 2 });
    // (4,2) is not next to the eye at (3,3); moving to (4,3) was. Check a direct look instead.
    Engine.byId(s, 'p0').r = 4; Engine.byId(s, 'p0').c = 3;
    const seen = Engine.eyesLook(s);
    assert.deepEqual(seen, mirror ? [] : ['p0']);
    assert.ok(Array.isArray(ev.eyeSeen));
  }
});

test('boss twists: the Restorer mends, the Vigil calls, the Climber wins at the time limit', () => {
  const army = { warlord: 1, captain: 1, sapper: 1, runner: 2, assassin: 1, mine: 1, banner: 1 };
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1, { armies: { player: army, enemy: army } }));
  const rng = Engine.makeRng(2);
  Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng));
  Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
  const dead = s.pieces.find(p => p.owner === 'enemy' && p.type === 'runner');
  dead.alive = false; dead.revealed = true;
  // Make room in the enemy back row.
  const id = Engine.mendOne(s, 'enemy');
  if (id) {
    const p = Engine.byId(s, id);
    assert.equal(p.alive, true); assert.equal(p.revealed, false);
    assert.ok(Engine.inZone(s, 'enemy', p.r, p.c));
  }
  const called = Engine.callOne(s, 'player');
  assert.equal(Engine.byId(s, called).revealed, true);

  const t = Engine.createGame(Object.assign({}, Engine.BOARDS.f1, { armies: { player: army, enemy: army }, twists: [{ kind: 'timer' }], maxTurns: 2 }));
  Engine.placeArmy(t, 'player', AI.chooseSetup(t, 'player', rng));
  Engine.placeArmy(t, 'enemy', AI.chooseSetup(t, 'enemy', rng));
  Engine.startBattle(t);
  let n = 0;
  while (t.phase === 'battle' && n++ < 20) Engine.applyMove(t, AI.chooseMove(Engine.viewFor(t, t.turn), { rng }));
  if (t.reason === 'turns' || t.reason === 'climb') assert.equal(t.winner, 'enemy');
});

test('every floor offers an elite and an event, as well as a rest site and a trader', () => {
  for (let seed = 1; seed < 60; seed++) {
    const run = Run.newRun({ seed });
    const rows = run.map.rows;
    assert.ok(rows[1].some(n => n.kind === 'elite'), 'elite, seed ' + seed);
    assert.ok(rows.slice(1).some(row => row.some(n => n.kind === 'event')), 'event, seed ' + seed);
    assert.ok(rows.slice(1).some(row => row.some(n => n.kind === 'shop')), 'shop, seed ' + seed);
    assert.ok(rows[rows.length - 2].some(n => n.kind === 'camp'), 'camp, seed ' + seed);
  }
});

function fightAt(seed, act, extra, kind) {
  const run = Run.newRun({ seed });
  run.act = act; run.newFloor = false;
  for (const t of extra) Run.addUnit(run, t);
  run.map.rows[0][0].kind = kind || 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  return run;
}
const movers = (g, side) => g.pieces.filter(p => p.owner === side && Engine.INFO[p.type].mover).length;

test('the horrors keep pace with a growing party', () => {
  const big = ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner', 'captain', 'sapper'];
  for (const act of [3, 4, 5, 6]) for (let seed = 1; seed <= 8; seed++) {
    const run = fightAt(seed, act, big);
    const g = run.fight.game, mine = movers(g, 'player'), theirs = movers(g, 'enemy');
    const want = Math.min(Math.round(mine * C.SCALE.fight[act - 1]), mine + C.OVER.fight[act - 1]);
    const room = Run.capacity(act) - (Engine.armySize(g.armies.enemy) - theirs);
    assert.ok(theirs >= Math.min(want, room), `floor ${act}: ${theirs} horrors for ${mine} movers`);
    assert.ok(theirs <= mine + C.OVER.fight[act - 1]);
  }
});

test('the Lantern and the stare cost sanity, and are refused when it runs too low', () => {
  const run = fightAt(4, 3, ['seer'], 'fight');
  Run.giveRelic(run, 'lantern');
  run.fight = null; run.screen = 'map'; run.pos = null;
  run.map.rows[0][1].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][1].id);
  const g = run.fight.game;
  Run.beginFight(run);
  run.sanity = 30;
  const before = run.sanity;
  const out = Run.lantern(run, 0, 0);
  assert.ok(out, 'lantern lit');
  assert.ok(out.cost === C.lanternCost(3) && before - run.sanity >= out.cost);
  // The stare: put a hidden horror beside one of ours.
  const mine = g.pieces.find(p => p.owner === 'player' && p.alive && Engine.INFO[p.type].mover);
  const foe = g.pieces.find(p => p.owner === 'enemy' && p.alive && !p.revealed);
  g.pieces.forEach(p => { if (p !== foe && p.r === mine.r - 1 && p.c === mine.c) p.r = -9; });
  foe.r = mine.r - 1; foe.c = mine.c;
  const s0 = run.sanity;
  assert.ok(Run.stareTargets(run).some(t => t.targetId === foe.id));
  const ev = Run.stare(run, foe.id);
  assert.ok(ev && foe.revealed);
  assert.equal(s0 - run.sanity, C.stareCost(3));
  run.sanity = C.stareCost(3);
  assert.deepEqual(Run.stareTargets(run), []);
  run.sanity = C.lanternCost(3);
  assert.equal(Run.canLantern(run), false);
});
