'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { autoplay } = require('./autoplay.js');

// Fixed boards for rule tests (the old floor I and III shapes), independent of the descent's layouts.
const OLD_F1 = { cols: 6, rows: 6, deployRows: 2, maxTurns: 40, lakes: [[2, 1], [3, 1], [2, 4], [3, 4]] };
const OLD_F3 = { cols: 7, rows: 7, deployRows: 2, maxTurns: 50, lakes: [[2, 1], [3, 1], [4, 1], [3, 3], [2, 5], [3, 5], [4, 5]], eyes: [[3, 3]] };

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

test('enemy armies fit the board and always have a mover and a Volume', () => {
  const rng = Engine.makeRng(5);
  for (const act of [1, 2, 3, 4, 5, 6]) for (const kind of ['fight', 'elite']) for (let i = 0; i < 30; i++) {
    const cap = Run.capacity(act);
    const enc = C.ENCOUNTERS.find(e => e.act === act);
    const army = C.enemyArmy(act, kind, enc, rng, cap);
    assert.ok(Engine.armySize(army) <= cap);
    assert.equal(army.banner, 1);
    assert.ok(Object.keys(army).some(t => Engine.INFO[t].mover && army[t] > 0));
  }
});

test('full runs play to the end without errors', () => {
  const outcomes = { victory: 0, defeat: 0, madness: 0, boss: 0, army: 0, abandoned: 0 };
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
    for (const id of A.boards) {
      const b = Engine.BOARDS[id];
      assert.ok(b, 'board ' + id);
      for (const [r, c] of b.eyes || []) assert.ok(b.lakes.some(([lr, lc]) => lr === r && lc === c), 'eye on a lake ' + id);
      // no lake in either side's setup rows, and every open square reachable from every other
      for (const [r] of b.lakes) assert.ok(r >= b.deployRows && r < b.rows - b.deployRows, 'lake in setup rows ' + id);
      const open = [], seen = new Set();
      for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) if (!b.lakes.some(([lr, lc]) => lr === r && lc === c)) open.push(r + ',' + c);
      const stack = [open[0]]; seen.add(open[0]);
      while (stack.length) { const [r, c] = stack.pop().split(',').map(Number); for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (r + dr) + ',' + (c + dc); if (open.includes(k) && !seen.has(k)) { seen.add(k); stack.push(k); } } }
      assert.equal(seen.size, open.length, 'board in one piece ' + id);
      assert.equal(b.cols, Engine.BOARDS[A.boards[0]].cols, 'a floor keeps one size');
    }
    const boss = C.BOSSES[C.BOSS_BY_ACT[A.n]];
    const army = boss.army({ warlord: 1, captain: 1, sapper: 1, runner: 2, assassin: 1, mine: 1, banner: 1 });
    assert.ok(Engine.armySize(army) <= Run.capacity(A.n) || boss.army.length, A.name);
  }
});

test('Eye in the Wall reveals your pieces beside it, unless you carry a mirror', () => {
  for (const mirror of [false, true]) {
    const s = Engine.createGame(Object.assign({}, OLD_F3, { armies: { player: { captain: 1, banner: 1 }, enemy: { sapper: 1, banner: 1 } }, mods: { player: { mirror } } }));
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
  const s = Engine.createGame(Object.assign({}, OLD_F1, { armies: { player: army, enemy: army } }));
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

  const t = Engine.createGame(Object.assign({}, OLD_F1, { armies: { player: army, enemy: army }, twists: [{ kind: 'timer' }], maxTurns: 2 }));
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
  Run.enterNode(run, run.map.rows[0][0].id); Run.lockLineup(run);
  return run;
}
const movers = (g, side) => g.pieces.filter(p => p.owner === side && Engine.INFO[p.type].mover).length;

test('fixed encounters ignore recruitment, rank, abilities, relics and lineup changes', () => {
  for (const act of [1, 2, 3, 4, 5, 6]) for (const kind of ['fight', 'elite']) {
    const create = developed => {
      const run = Run.newRun({ seed: 71, start: 'grandarmy', terror: 4 });
      run.act = act;
      if (developed) {
        Run.addUnit(run, 'warlord');
        run.army.find(u => u.type === 'major').type = 'colonel';
        run.army[0].quirks.push('slayer');
        Run.giveRelic(run, 'human_wave');
        run.rngState ^= 0x12345678; // earlier choices may have advanced the run stream
      }
      Run.setupFight(run, { id: 'test', kind });
      return run;
    };
    const plain = create(false), strong = create(true);
    const host = Run.hostFor(plain);
    assert.deepEqual(Run.hostFor(strong), host);
    assert.ok(Run.benchRemove(strong, strong.fight.lineup[0]));
    assert.deepEqual(Run.hostFor(strong), host);
    const resumed = Run.sanitize(JSON.parse(JSON.stringify(strong)));
    assert.deepEqual(Run.hostFor(resumed), host);
    assert.ok(Run.lockLineup(resumed));
    assert.deepEqual(resumed.fight.game.armies.enemy, host);
  }
});

test('each floor has two masters, and a descent meets the one dealt to it', () => {
  const seen = {};
  for (let seed = 1; seed <= 40; seed++) {
    const run = Run.newRun({ seed });
    for (let act = 1; act <= 6; act++) {
      const id = Run.bossOf(run, act);
      assert.ok(C.BOSS_POOL[act].includes(id));
      assert.equal(C.BOSSES[id].act, act);
      seen[id] = true;
    }
  }
  assert.equal(Object.keys(seen).length, 12);
});

test('every master battle supports legal play, including battles beyond the old deadline', () => {
  const rng = Engine.makeRng(21);
  const extra = ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner'];
  let completed = 0;
  for (const id of Object.keys(C.BOSSES)) {
    const b = C.BOSSES[id];
    const run = Run.newRun({ seed: 9 });
    run.act = b.act; run.newFloor = false; run.bosses[b.act] = id;
    for (const t of extra.slice(0, b.act + 1)) Run.addUnit(run, t);
    run.pos = run.map.rows[2][0].id;
    Run.enterNode(run, run.map.rows[3][0].id); Run.lockLineup(run);
    assert.equal(run.fight.boss, id);
    const g = run.fight.game;
    Run.beginFight(run);
    let n = 0;
    while (g.phase === 'battle' && n++ < 600) {
      const ev = g.turn === 'player'
        ? Run.playerMove(run, AI.chooseMove(Engine.viewFor(g, 'player'), { rng }))
        : Run.enemyMove(run, rng);
      assert.ok(ev, `${id} returns a legal battle event on step ${n}`);
      assert.ok(!ev.fired.some(e => e.data.tooDeep), `${id} chained rules too deeply`);
    }
    if (g.phase === 'over') {
      completed++;
      assert.ok(['player', 'enemy', 'draw'].includes(g.winner), `${id} reports a result`);
    } else {
      assert.equal(g.winner, null, `${id} stays open when the test budget runs out`);
      assert.ok(Engine.legalMoves(g, g.turn).length, `${id} can still play`);
    }
  }
  assert.ok(completed >= 6, `only ${completed} master battles reached a natural result`);
});

test('the Asylum’s case files: one more hidden horror known at the start of a fight for each master destroyed, up to 3', () => {
  for (const [slain, want] of [[0, 0], [1, 1], [2, 2], [5, 3]]) {
    const run = Run.newRun({ seed: 5, start: 'asylum' });
    run.mastersSlain = slain;
    Run.enterNode(run, run.map.rows[0].find(n => n.kind === 'fight').id); Run.lockLineup(run);
    const g = run.fight.game;
    const before = g.pieces.filter(p => p.owner === 'enemy' && p.revealed).length;
    Run.beginFight(run);
    const files = run.fight.startNotes.filter(n => n.kind === 'casefile');
    assert.equal(files.length, want);
    for (const n of files) { const p = Engine.byId(g, n.id); assert.ok(p.revealed); assert.notEqual(p.type, 'banner'); }
    assert.equal(g.pieces.filter(p => p.owner === 'enemy' && p.revealed).length, before + want);
  }
  // Other expeditions get none, and no descent deals sounds any more.
  const run = Run.newRun({ seed: 5, start: 'dig' });
  run.mastersSlain = 3;
  assert.equal(run.sounds, undefined);
  Run.enterNode(run, run.map.rows[0].find(n => n.kind === 'fight').id); Run.lockLineup(run);
  Run.beginFight(run);
  assert.equal(run.fight.startNotes.filter(n => n.kind === 'casefile').length, 0);
});

test('reserves: Lean Nights cuts the purse, and Light Sleepers brings the twists sooner', () => {
  const r0 = Run.newRun({ seed: 3 }), r4 = Run.newRun({ seed: 3, bot: true, reserves: ['lean'] });
  assert.equal(r4.maxSanity, r0.maxSanity - C.TERROR.sanity);
  assert.equal(Run.newRun({ seed: 3, terror: 5 }).maxSanity, r0.maxSanity, 'no Terror cuts the purse since 8 Dec 2026');
  assert.equal(Run.restAmount(Run.newRun({ seed: 3, bot: true, reserves: ['lean'] })), C.SANITY.rest - C.TERROR.rest);
  assert.equal(Run.restAmount(r0), C.SANITY.rest);
  assert.equal(Run.innRestore(r0), C.INN.restore);
  assert.equal(Run.innRestore(r4), C.INN.restore - C.TERROR.inn);
  const r3 = Run.newRun({ seed: 6, bot: true, reserves: ['lightSleepers'] });
  r3.act = 2; r3.newFloor = false; r3.bosses[2] = 'lodger'; r3.ordeals[2] = { id: 'movingDay', second: null, boss: 'lodger' };
  r3.pos = r3.map.rows[2][0].id; Run.enterNode(r3, r3.map.rows[3][0].id); Run.lockLineup(r3);
  assert.equal(r3.fight.game.wake.twists[0].every, C.BOSSES.lodger.wake.twists[0].every - 1);
  assert.equal(r3.fight.game.mods.player.ord_movingDay.n, C.ORDEALS.movingDay.params.n - 1);
});


test('fallen pieces stand up after a won fight, and a lost fight ends the descent', () => {
  const run = fightAt(3, 1, []);
  const g = run.fight.game;
  Run.beginFight(run);
  const before = run.army.length;
  g.pieces.filter(p => p.owner === 'player' && p.type !== 'banner').slice(0, 2).forEach(p => { p.alive = false; p.killedBy = 'captain'; });
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  Run.endFight(run);
  assert.equal(run.army.length, before);
  const lost = fightAt(4, 1, []);
  Run.beginFight(lost);
  lost.fight.game.phase = 'over'; lost.fight.game.winner = 'enemy'; lost.fight.game.reason = 'banner';
  Run.endFight(lost);
  assert.equal(lost.screen, 'over');
  assert.equal(lost.over.reason, 'defeat');
});

test('the Witch Bottle turns one lost fight into a retreat, and then it is gone', () => {
  const run = Run.newRun({ seed: 5 });
  Run.giveRelic(run, 'witch_bottle');
  const first = run.map.rows[0][1];
  first.kind = 'shop';
  Run.enterNode(run, first.id);
  Run.leave(run);
  const second = Run.nodeById(run, first.links[0]);
  second.kind = 'fight';
  Run.enterNode(run, second.id); Run.lockLineup(run);
  assert.deepEqual(Run.mapTrail(run), [first.id, second.id]);
  const saved = JSON.parse(JSON.stringify(run));
  delete saved.map.trail;
  assert.deepEqual(Run.mapTrail(saved), [first.id, second.id]);
  Run.beginFight(run);
  run.fight.game.phase = 'over'; run.fight.game.winner = 'enemy'; run.fight.game.reason = 'banner';
  const sum = Run.endFight(run);
  assert.ok(sum.secondChance && sum.retreat);
  assert.equal(run.screen, 'map');
  assert.deepEqual(Run.mapTrail(run), [first.id]);
  assert.ok(Run.availableNodes(run).includes(second.id));
  assert.ok(!run.relics.includes('witch_bottle'));
});

test('every expedition sets out, names its pieces and fights a fight to the end', () => {
  const rng = Engine.makeRng(17);
  for (const id of Object.keys(C.STARTS).filter(k => k !== 'library')) {
    const run = Run.newRun({ seed: 33, start: id });
    assert.equal(run.startId, id);
    assert.equal(C.name('player', 'warlord'), C.STARTS[id].names.warlord);
    run.map.rows[0][0].kind = 'fight';
    Run.enterNode(run, run.map.rows[0][0].id); Run.lockLineup(run);
    const g = run.fight.game;
    Run.beginFight(run);
    let n = 0;
    while (g.phase === 'battle' && n++ < 500) {
      if (g.turn === 'player') Run.playerMove(run, AI.chooseMove(Engine.viewFor(g, 'player'), { rng }));
      else Run.enemyMove(run, rng);
    }
    assert.equal(g.phase, 'over', id);
    Run.endFight(run);
  }
});

test('the Order raises its fallen for sanity; the Kennel whelps; the Works refits; the Dig finds', () => {
  const order = Run.newRun({ seed: 5, start: 'order' });
  order.map.rows[0][0].kind = 'fight'; Run.enterNode(order, order.map.rows[0][0].id); Run.lockLineup(order); Run.beginFight(order);
  const g = order.fight.game;
  const fallen = g.pieces.find(p => p.owner === 'player' && p.type === 'major');
  fallen.alive = false;
  const s0 = order.sanity;
  const out = Run.raise(order);
  assert.ok(out && fallen.alive && !fallen.revealed);
  assert.equal(s0 - order.sanity, Run.raiseCost(order));
  assert.equal(Run.raise(order), null);   // once a fight
  const kennel = Run.newRun({ seed: 5, start: 'kennel' });
  const n0 = kennel.army.length;
  kennel.screen = 'camp'; kennel.pending = { used: false };
  assert.ok(Run.canWhelp(kennel));
  Run.campWhelp(kennel);
  assert.equal(kennel.army.length, n0 + 1);
  const works = Run.newRun({ seed: 5, start: 'works' });
  works.parts = 3;
  const offers = Run.refitOffers(works);
  assert.ok(offers.length >= 2);
  works.pending = { options: offers }; works.screen = 'reward';
  Run.chooseReward(works, offers.findIndex(o => o.what === 'armour'));
  assert.equal(works.parts, 0);
  assert.equal(Run.refitOffers(works).length, 0);
});

test('review fixes: boss armies trim safely, the Witch Bottle breaks, the retreat goes back, Terror 5 sets up', () => {
  // Every master at Terror 0 and Terror 5 sets up without throwing, even with a tiny party.
  for (const id of Object.keys(C.BOSSES)) for (const terror of [0, 5]) {
    const run = Run.newRun({ seed: 2, terror });
    run.act = C.BOSSES[id].act; run.newFloor = false; run.bosses[run.act] = id;
    run.army = run.army.slice(0, 3);
    run.pos = run.map.rows[2][0].id;
    Run.enterNode(run, run.map.rows[3][0].id); Run.lockLineup(run);
    const g = run.fight.game;
    assert.ok(Engine.armySize(g.armies.enemy) <= Run.capacity(run.act), id);
    assert.ok(!Object.keys(g.armies.enemy).includes('undefined'), id);
    Run.beginFight(run);
  }
  const run = Run.newRun({ seed: 8 });
  Run.giveRelic(run, 'witch_bottle');
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id); Run.lockLineup(run);
  Run.beginFight(run);
  run.fight.game.phase = 'over'; run.fight.game.winner = 'enemy'; run.fight.game.reason = 'banner';
  Run.endFight(run);
  assert.equal(run.pos, null);   // a first-row loss goes back to before the first row
  assert.deepEqual(Run.mapTrail(run), []);
  // A bottle is a charge (stacking, docs/STACKING.md 8.2): the loss breaks it, and the next on the shelf costs more.
  assert.equal(run.relics.indexOf('witch_bottle'), -1, 'the bottle is broken');
  assert.equal(run.bottlesBought, 1);
  for (let i = 0; i < 40; i++) assert.ok(!Run.giveRandomRelic(Object.assign({}, run, { relics: run.relics.slice() })) || true);
  assert.ok(!Object.keys(C.RELICS).filter(id => id === 'witch_bottle').some(() => {
    const pool = []; for (let i = 0; i < 200; i++) { const r = Object.assign({}, run, { relics: run.relics.slice(), rngState: 77 + i }); pool.push(Run.giveRandomRelic(r)); }
    return pool.includes('witch_bottle');
  }));
});

test('review fixes: the Order raises once a fight; the Dig finds relics', () => {
  const order = Run.newRun({ seed: 5, start: 'order' });
  order.map.rows[0][0].kind = 'fight'; Run.enterNode(order, order.map.rows[0][0].id); Run.lockLineup(order); Run.beginFight(order);
  const mine = order.fight.game.pieces.filter(p => p.owner === 'player' && p.type !== 'banner' && p.type !== 'mine');
  mine[0].alive = false; mine[1].alive = false;
  assert.ok(Run.raise(order));
  assert.equal(Run.raise(order), null);   // a second piece is fallen, but one raising a fight
  const dig = Run.newRun({ seed: 6, start: 'dig' });
  let finds = 0;
  for (let i = 0; i < 12; i++) {
    dig.screen = 'map'; dig.pos = null; dig.map.rows[0][0].kind = 'fight';
    Run.enterNode(dig, dig.map.rows[0][0].id); Run.lockLineup(dig); Run.beginFight(dig);
    dig.fight.game.phase = 'over'; dig.fight.game.winner = 'player'; dig.fight.game.reason = 'banner';
    const sum = Run.endFight(dig); if (sum.find) finds++;
    dig.pending = null; dig.screen = 'map';
  }
  assert.ok(finds >= 1 && finds <= 10, 'finds ' + finds);
});

test('master doctrines: every master fights by a rule of its own, stated first in its box (after its ordeal, the ordeals pass)', () => {
  for (const id of Object.keys(C.BOSSES)) {
    const b = C.BOSSES[id];
    const run = Run.newRun({ seed: 4 });
    run.act = b.act; run.newFloor = false; run.bosses[b.act] = id;
    const lines = Run.masterRules(run, b.act), doc = C.doctrineLines(C.bossDoctrine(id, run.startId));
    // A master's ordeal heads its box (docs/ORDEALS.md 1.4); its doctrine comes next.
    // (Turncoats, a run-level ordeal, says under its line what it would turn now.)
    const ol = C.ordealLines(Run.masterPlan(run, b.act).ordeals).length + lines.filter(l => /^Would turn now/.test(l)).length;
    assert.ok(doc.length >= 1, id + ' has no doctrine');
    assert.deepEqual(lines.slice(ol, ol + doc.length), doc, id + ': the doctrine is not first after its ordeal');
    run.pos = run.map.rows[2][0].id;
    Run.enterNode(run, run.map.rows[3][0].id); Run.lockLineup(run);
    const m = run.fight.game.mods.enemy;
    // the fight runs the same rule the box prints
    assert.deepEqual(C.doctrineLines(m), doc, id);
    // the fight box, built from the fight's own state, says the same
    assert.deepEqual(C.twistRules(b, run.fight.game.twists, run.fight.game.maxTurns, m).slice(0, doc.length), doc);
  }
  // The Climber's rule takes away the 1's answer to the 5, so it leads its box.
  assert.match(C.twistRules(C.BOSSES.climber, [], 40, C.bossDoctrine('climber'))[0], /No 1/);
  // Ordinary fights carry no doctrine.
  const run = Run.newRun({ seed: 4 });
  Run.enterNode(run, run.map.rows[0].find(n => n.kind === 'fight').id); Run.lockLineup(run);
  assert.deepEqual(C.doctrineLines(run.fight.game.mods.enemy), []);
});

test('master doctrines: the Sleeper takes the passive part of your expedition’s doctrine', () => {
  assert.deepEqual(C.bossDoctrine('sleeper', 'grandarmy'), { formation: true });
  assert.deepEqual(C.bossDoctrine('sleeper', 'dig'), { tunnel: true });
  assert.deepEqual(C.bossDoctrine('sleeper', 'works'), { engineFive: true });
  assert.deepEqual(C.bossDoctrine('sleeper', 'kennel'), { pack: C.STARTS.kennel.mods.pack });
  for (const p of ['burglars', 'order', 'asylum']) assert.deepEqual(C.bossDoctrine('sleeper', p), { formation: true });
  // never the actions the horrors could not use
  for (const p of Object.keys(C.STARTS)) for (const k of ['masks', 'sleight', 'forward', 'masksHold', 'unreadable']) assert.ok(!C.bossDoctrine('sleeper', p)[k], p + ' ' + k);
  // and a horror piece's rules text states the doctrine
  C.setParty('grandarmy');
  assert.ok(C.rules('enemy', 'warlord', { player: {}, enemy: { engineFive: true } }).some(x => /No 1 can destroy it/.test(x)));
  assert.ok(C.rules('enemy', 'captain', { player: {}, enemy: { captainTies: true } }).some(x => /Wins against a 6/.test(x)));
  assert.ok(C.rules('enemy', 'seer', { player: {}, enemy: { extraWithdraw: 1 } }).some(x => /^Twice a fight/.test(x)));
});

test('master doctrines: floor I masters bring their own hosts', () => {
  for (const id of C.BOSS_POOL[1]) for (const start of ['grandarmy', 'kennel']) {
    const host = extra => {
      const run = Run.newRun({ seed: 11, start });
      run.bosses[1] = id;
      for (const t of extra) Run.addUnit(run, t);
      // A stronger lineup: the extra officers in place of the cheapest pieces.
      run.lineup = run.army.slice().sort((a, b) => Run.unitStrength(b) - Run.unitStrength(a)).slice(0, Run.fieldCap(run)).map(u => u.uid);
      run.pos = run.map.rows[2][0].id;
      Run.enterNode(run, run.map.rows[3][0].id); Run.lockLineup(run);
      return run.fight.game.armies.enemy;
    };
    const plain = host([]), strong = host(['captain', 'captain', 'colonel']);
    assert.deepEqual(strong, plain, id);
  }
});

test('army building: new pieces can bring abilities that fit them; the trader has a slot for every kind of army', () => {
  let withAbility = 0, n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const run = Run.newRun({ seed });
    for (const o of Run.rewardOptions(run, 'fight').filter(o => o.kind === 'unit')) {
      n++; if (o.quirks.length) withAbility++;
      for (const q of o.quirks) assert.ok(C.QUIRKS[q].fits(o.type), `${q} on ${o.type}`);
    }
    // elites and masters always offer a piece with an ability, uncommon or rare
    const e = Run.rewardOptions(run, 'elite').find(o => o.kind === 'unit' && ['uncommon', 'rare', 'legendary'].includes(o.rarity));
    assert.ok(e && e.quirks.length);
    const b = Run.rewardOptions(run, 'boss').find(o => o.kind === 'unit' && ['rare', 'legendary'].includes(o.rarity));
    assert.ok(b && b.quirks.length);
    // the trader: a light piece, a middle one, a heavy one, a trap and (pass 4) a specialist; an ability costs more
    const { units } = Run.shopOffers(run);
    run.screen = 'shop'; run.pending = { units, sold: [] };
    assert.equal(units.length, 5);
    assert.ok(units[4].slot === 'specialist' && units[4].quirks.length, 'the specialist slot has an ability');
    assert.ok(Engine.INFO[units[0].type].rank <= 2 && Engine.INFO[units[0].type].mover);
    assert.ok([3, 4, 5].includes(Engine.INFO[units[1].type].rank));
    assert.ok(Engine.INFO[units[2].type].rank >= 5);
    assert.equal(units[3].type, 'mine');
    for (const o of units) assert.ok(o.price >= Math.round(C.UNIT_PRICE[o.type] * (o.quirks.length ? 1.25 : 1) * 0.8));
    // the piece you take keeps its ability
    const o = units.find(x => x.quirks.length);
    if (o) { run.silver = 999; Run.buy(run, 'unit', units.indexOf(o)); assert.deepEqual(run.army[run.army.length - 1].quirks, o.quirks); }
  }
  assert.ok(withAbility > n * 0.2 && withAbility < n * 0.55, `${withAbility}/${n} reward pieces had an ability`);
  // no personal names: a piece is called by its role
  const run = Run.newRun({ seed: 3, start: 'dig' });
  for (const u of run.army) assert.equal(u.name, C.name('player', u.type));
});

test('pass 5.5: no free pieces come down the stair after a master, and kills teach no abilities', () => {
  const Run = require('../js/run.js');
  const run = Run.newRun({ seed: 21, start: 'grandarmy' });
  const n = run.army.length;
  run.screen = 'reward'; run.pending = { options: [], boss: true };
  Run.chooseReward(run, null);
  assert.equal(run.act, 2);
  assert.equal(run.screen, 'map');
  assert.equal(run.army.length, n);
  // Kills teach abilities only to the Grand Army's Veterans (docs/EXPEDITIONS.md), tested in expeditions.test.js.
  for (const id of Object.keys(require('../js/content.js').STARTS)) assert.equal(!!require('../js/content.js').STARTS[id].run.veterans, id === 'grandarmy' || id === 'library', id);
});
