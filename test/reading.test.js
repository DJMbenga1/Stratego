const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/content');
const E = require('../js/engine');
const R = require('../js/run');

function setup(ritebook = [], start = 'grandarmy') {
  const run = R.newRun({ seed: 72, start });
  run.ritebook = ritebook;
  R.enterNode(run, R.availableNodes(run)[0]);
  assert.ok(R.lockLineup(run));
  return run;
}

test('every new map has a reachable Reading Room, with an alternate route', () => {
  for (let seed = 1; seed <= 140; seed++) {
    const run = R.newRun({ seed }), rows = run.map.rows;
    const rooms = R.allNodes(run).filter(n => n.kind === 'reading');
    assert.ok(rooms.length);
    for (const room of rooms) {
      assert.ok(room.row > 0 && room.row < rows.length - 1);
      assert.ok(rows[room.row - 1].some(n => n.links.includes(room.id)));
      assert.ok(rows[room.row].some(n => n.kind !== 'reading'));
      const i = rows[room.row].indexOf(room);
      assert.ok(![rows[room.row][i - 1], rows[room.row][i + 1]].some(n => n?.kind === 'shop'));
    }
  }
});

test('a lucid visit stocks four shelves; a sale and reroll use only sanity and leave the run dice alone', () => {
  const run = R.newRun({ seed: 28 }), { rngState, silver } = run;
  R.openReading(run);
  assert.equal(run.pending.shelves.length, 4);
  const cost = R.readingPrice(run, 0);
  run.sanity = cost;
  assert.equal(R.buyReading(run, 0), null);
  run.sanity = cost + 1;
  assert.ok(R.buyReading(run, 0));
  assert.equal(run.sanity, 1);
  assert.equal(R.askReading(run, 0), false);
  assert.equal(R.buyReading(run, 0), null);
  run.sanity = 3;
  assert.ok(R.askReading(run, 1));
  assert.equal(run.sanity, 1);
  assert.equal(run.rngState, rngState);
  assert.equal(run.silver, silver);
});

test('Late Hour uses one copy and one reading and gives Lucid its discount', () => {
  const run = setup(['lateHour', 'lateHour', 'quietMind']);
  R.beginFight(run);
  const g = run.fight.game, turns = g.maxTurns, sanity = run.sanity;
  assert.ok(R.useAction(run, 'rite', { id: 'lateHour' }));
  assert.equal(g.maxTurns, turns + 10);
  assert.equal(run.sanity, sanity - 2);
  assert.deepEqual(run.ritebook, ['lateHour', 'quietMind']);
  assert.equal(R.useAction(run, 'rite', { id: 'quietMind' }), null);
  assert.equal(g.turn, 'player');
  assert.ok(!JSON.stringify(E.viewFor(g, 'enemy')).includes('ritebook'));
});

test('Cleared Aisle preserves deployment, rerolls traps into the back row and records public facts', () => {
  const run = setup(['clearedAisle']);
  const g = run.fight.game, player = g.pieces.filter(p => p.owner === 'player');
  assert.ok(R.useAction(run, 'rite', { id: 'clearedAisle' }));
  assert.deepEqual(g.pieces.filter(p => p.owner === 'player'), player);
  const front = g.pieces.filter(p => p.owner === 'enemy' && p.r === E.frontRow(g, 'enemy'));
  assert.ok(front.length);
  assert.ok(front.every(p => p.type !== 'mine'));
  R.beginFight(run);
  assert.equal(g.uses.player.rite, 0);
  assert.ok(front.every(p => g.facts.player[p.id].includes('mine')));
});

test('Misplaced Book trades the Volume unseen through the common relocation count', () => {
  const run = setup(['misplacedBook']);
  R.beginFight(run);
  const g = run.fight.game, t = R.riteTargets(run, 'misplacedBook')[0];
  assert.ok(t);
  const ev = R.useAction(run, 'rite', t);
  assert.ok(ev);
  assert.equal(E.byId(g, t.b).type, 'banner');
  assert.equal(E.byId(g, t.a).revealed, false);
  assert.equal(E.byId(g, t.b).revealed, false);
  assert.equal(g.volumeMoves.player, 1);
  assert.deepEqual(ev.fired.find(e => e.rule === 'misplacedBook').ids, []);
});

test('mutations have one effective copy, never enter the tutor pool, and can be cut at camp', () => {
  const run = R.newRun({ seed: 21 });
  const piece = run.army.find(u => E.INFO[u.type].mover);
  for (const [id, mutation] of Object.entries(C.MUTATIONS)) {
    assert.equal(mutation.stack.max, 1);
    assert.ok(!C.EARNABLE.includes(id));
  }
  piece.quirks.push('gills', 'manyJointed');
  const before = R.tollNow(run, piece.type, piece.quirks);
  assert.equal(before, R.tollNow(run, piece.type) + C.MUTATION.grief);
  run.screen = 'camp';
  assert.ok(R.cutMutation(run, piece.uid, 'gills'));
  assert.deepEqual(piece.quirks, ['manyJointed']);
  assert.equal(R.cutMutation(run, piece.uid, 'gills'), false);
});

test('diagonal and water movement leave the mover’s printed rank possible', () => {
  const run = setup();
  R.beginFight(run);
  const g = run.fight.game, p = g.pieces.find(p => p.owner === 'player' && p.type === 'captain');
  g.pieces = g.pieces.filter(q => q === p || q.type === 'banner' || q.owner === 'enemy');
  p.r = 4; p.c = 0; p.quirks.push('gills', 'manyJointed');
  g.lakeGrid[4 * g.cols + 1] = 1;
  assert.ok(E.movesFor(g,p).some(m => m.r === 4 && m.c === 1));
  const step = E.movesFor(g,p).find(m => m.diagonal);
  assert.ok(step);
  E.applyMove(g, step);
  const q = E.byId(E.viewFor(g, 'enemy'), p.id);
  assert.equal(q.moved, true);
  assert.equal(q.movedFar, false);
  assert.equal(q.type, null);
});

test('True Name wins against Grudge and a wrong name cannot draw back', () => {
  for (const [rank, expected] of [[7, 'attacker'], [6, 'defender']]) {
    const run = setup(['trueName']);
    R.beginFight(run);
    const g = run.fight.game;
    const p = g.pieces.find(p => p.owner === 'player' && p.type === 'seer');
    const q = g.pieces.find(p => p.owner === 'enemy' && p.type === 'warlord');
    Object.assign(p, { r: 5, c: 0, revealed: false, withdraws: 1 });
    Object.assign(q, { r: 4, c: 0, revealed: false, quirks: ['grudge'] });
    g.lakeGrid[4 * g.cols] = 0;
    assert.ok(R.useAction(run, 'rite', { id: 'trueName', rank }));
    const ev = E.applyMove(g, { pieceId: p.id, r: q.r, c: q.c });
    assert.equal(ev.attack.result, expected);
    assert.ok(p.revealed && q.revealed);
    assert.equal(p.alive, expected === 'attacker');
    assert.equal(q.alive, expected === 'defender');
    assert.equal(g.memo.player.trueName, undefined);
  }
});

test('Exchanged Faces reveals its two targets publicly, excluding Lidless and the player Volume', () => {
  const run = setup(['exchangedFaces']);
  R.beginFight(run);
  const g = run.fight.game;
  const eligible = g.pieces.find(p => p.owner === 'player' && p.type === 'captain');
  for (const p of g.pieces) if (p.owner === 'player' && p !== eligible && p.type !== 'banner') {
    if (E.INFO[p.type].mover) p.quirks.push('lidless');
    else E.reveal(g, p, 'start');
  }
  const t = R.riteTargets(run, 'exchangedFaces')[0];
  assert.ok(t);
  const ev = R.useAction(run, 'rite', t);
  assert.ok(ev);
  assert.ok(ev.reveals.includes(eligible.id));
  assert.equal(E.byId(E.viewFor(g, 'enemy'), eligible.id).type, eligible.type);
  assert.equal(E.byId(E.viewFor(g, 'player'), t.piece).type, E.byId(g, t.piece).type);
  assert.ok(!g.pieces.find(p => p.owner === 'player' && p.type === 'banner').revealed);
});

test('Lidless keeps its rank hidden but its Eye immunity is public', () => {
  const run = setup();
  const g = run.fight.game;
  const p = g.pieces.find(p => p.owner === 'player' && p.type === 'captain');
  p.quirks.push('lidless', 'marked');
  g.eyes = [[5, p.c]];
  p.r = 6;
  R.beginFight(run);
  assert.equal(p.revealed, false);
  assert.equal(E.reveal(g, p, 'twist'), false);
  const q = E.byId(E.viewFor(g, 'enemy'), p.id);
  assert.equal(q.type, null);
  assert.deepEqual(q.quirks, ['lidless']);
});
