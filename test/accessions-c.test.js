'use strict';
/* The accessions, batch C (docs/ACCESSIONS.md; docs/UNLOCKS_AUDIT.md section 5): five rites (the Thinned Veil, the
 * Vigil's Frost, the Climber's Rope, the Spent Dream, the Headless Host) and six relics (the Lodger's Rent-Book, the
 * Unpicker's Needle, the Mare's Bridle, the Twice-Told Tale, the Annotated Floor-Plan, the Garrison Diary). The fight's
 * rules are js/rites.js and js/accessions.js; the run's are js/run.js. Built positions on the 6x6 skirmish board (lakes
 * at (2,1) (3,1) (2,4) (3,4)); the player's back row is row 5. Every card is open here (unlocks: 'all'). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

function setup(player, enemy, mods = {}) {
  const P = Engine.PRESETS.skirmish;
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat: {} }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c, x] of player) s.pieces.push(Object.assign(piece('p' + i++, 'player', type, r, c), x || {}));
  i = 0;
  for (const [type, r, c, x] of enemy) s.pieces.push(Object.assign(piece('e' + i++, 'enemy', type, r, c), x || {}));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, mods.player || {});
  Object.assign(s.mods.enemy, mods.enemy || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] };
}
const byId = (s, id) => Engine.byId(s, id);
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const fall = (s, id) => { const p = byId(s, id); p.alive = false; s.falls[p.owner][p.type] = (s.falls[p.owner][p.type] || 0) + 1; return p; };
const riteTs = (s, id) => Engine.ACTIONS.rite.targets(Engine.viewFor(s, 'player'), 'player', id);
function read(s, id) {
  assert.ok(riteTs(s, id).length, id + ' is offered');
  const ev = Engine.useAction(s, 'player', 'rite', { id });
  assert.ok(ev, id + ' is read');
  return ev;
}
const fired = (ev, rule) => ((ev && ev.fired) || []).filter(e => e.rule === rule);
const ICONS = (() => { const root = { FD: {} }; new Function('self', require('fs').readFileSync(require('path').join(__dirname, '../js/art-icons.js'), 'utf8').replace(/\}\)\(typeof self[^)]*\);\s*$/, '})(self);'))(root); return root.FD.SpriteData; })();

const RITES_C = ['thinnedVeil', 'vigilsFrost', 'climbersRope', 'spentDream', 'headlessHost'];
const RELICS_C = ['lodgers_rentbook', 'unpickers_needle', 'mares_bridle', 'twice_told_tale', 'annotated_floorplan', 'garrison_diary'];

/* ---------- The cards ---------- */

test('batch C: every card is printed, sealed in the register, drawn with its icon and declares how its copies stack', () => {
  for (const id of RELICS_C) {
    const R = C.RELICS[id];
    assert.ok(R && R.name && R.text && R.lore, id + ' printed');
    assert.ok(ICONS[R.icon], id + ' has its icon');
    assert.ok(R.stack && typeof R.stack.line === 'function' && R.stack.line(2), id + ' stacks');
    assert.equal(R.unlock, id, id + ' sealed in the register');
  }
  const grade = { thinnedVeil: 'ordinary', vigilsFrost: 'developed', climbersRope: 'forbidden', spentDream: 'forbidden', headlessHost: 'forbidden' };
  for (const id of RITES_C) {
    const R = C.RITES[id];
    assert.ok(R && R.name && R.text && R.read > 0 && R.buy > 0, id + ' printed');
    assert.ok(ICONS[R.icon], id + ' has its icon');
    assert.equal(R.grade, grade[id], id + ' grade');
    assert.equal(R.unlock, id, id + ' sealed in the register');
    assert.ok(C.RULE_NAMES[id], id + ' names its rule');
  }
  assert.equal(C.RITES.thinnedVeil.kind, 'deploy');
  assert.ok(C.endReason('headless', 'player'), 'the Headless Host says how it was won');
  // Sealed until the deed: a run without the Register opened deals none of them.
  const sealed = Run.newRun({ seed: 11, start: 'grandarmy' }), open = Run.newRun({ seed: 11, start: 'grandarmy', unlocks: 'all' });
  open.act = 3;
  for (const id of RELICS_C) {
    assert.equal(Run.relicPool(sealed).includes(id), false, id + ' sealed');
    assert.ok(Run.relicPool(open).includes(id), id + ' open');
  }
});

/* ---------- The rites ---------- */

test('the Vigil’s Frost: a rank of theirs is named and cannot move until two more horrors fall; it defends, and it is never all of them', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5], ['sapper', 4, 2]],
    [['major', 1, 0], ['major', 1, 2], ['sapper', 1, 3], ['runner', 0, 5], ['banner', 0, 0], ['mine', 0, 2], ['mine', 0, 1]],
    { player: { rite: 3 }, enemy: { frostGate: 1 } });
  const ev = read(s, 'vigilsFrost');
  const rank = fired(ev, 'vigilsFrost')[0].data.rank;
  assert.ok([4, 3, 2].includes(rank));
  s.turn = 'enemy';
  const moves = Engine.legalMoves(s, 'enemy');
  assert.ok(moves.length > 0);
  for (const m of moves) assert.notEqual(INFO[byId(s, m.pieceId).type].rank, rank, 'a frozen rank does not move');
  // Read again: another rank, but never the last one free.
  s.turn = 'player';
  read(s, 'vigilsFrost');
  assert.equal(riteTs(s, 'vigilsFrost').length, 0, 'never all of their ranks at once');
  // Two more horrors fall (the two traps; the Volume never counts): the frosts lift.
  fall(s, 'e5'); fall(s, 'e6');
  s.turn = 'enemy';
  const free = s.pieces.filter(p => p.owner === 'enemy' && p.alive && INFO[p.type].mover && INFO[p.type].rank === rank);
  assert.ok(free.length);
  assert.ok(Engine.legalMoves(s, 'enemy').some(m => free.some(p => p.id === m.pieceId)), 'the frozen rank moves again');
  // Without the gate on their side, the frost holds nothing (the run sets it while the rite is in your book).
  const t = setup([['captain', 5, 0], ['banner', 5, 5]], [['major', 1, 0], ['sapper', 1, 3], ['banner', 0, 0]], { player: { rite: 1 } });
  const r2 = fired(read(t, 'vigilsFrost'), 'vigilsFrost')[0].data.rank;
  t.turn = 'enemy';
  assert.ok(Engine.legalMoves(t, 'enemy').some(m => INFO[byId(t, m.pieceId).type].rank === r2));
});

test('the Climber’s Rope: when half their movers have fallen their Volume is shown; read again, a quarter sooner', () => {
  const enemy = [['major', 1, 0], ['major', 1, 2], ['sapper', 1, 3], ['runner', 0, 5], ['banner', 0, 0]];
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], enemy, { player: { rite: 3 } });
  const ev = read(s, 'climbersRope');
  assert.ok(!byId(s, 'e4').revealed);
  assert.equal(fired(ev, 'climbersRope')[0].data.kind, 'rope');
  // Read again: a quarter of their four movers (one) is enough; one has fallen, so it is shown at once.
  fall(s, 'e0');
  const ev2 = read(s, 'climbersRope');
  assert.ok(byId(s, 'e4').revealed, 'the Volume is shown');
  assert.equal(fired(ev2, 'climbersRope')[0].data.kind, 'climbed');
  assert.equal(riteTs(s, 'climbersRope').length, 0, 'done for the fight');
  // Read once, it waits for half: the second fall of four shows it, through the fight's own kill.
  const t = setup([['captain', 4, 0], ['banner', 5, 5]], [['sapper', 3, 0, { revealed: true }], ['major', 1, 2], ['sapper', 1, 3], ['runner', 0, 5], ['banner', 0, 0]], { player: { rite: 3 } });
  read(t, 'climbersRope');
  fall(t, 'e1');
  const kill = go(t, 'p0', 3, 0);
  assert.ok(!byId(t, 'e0').alive);
  assert.ok(byId(t, 'e4').revealed, JSON.stringify((kill.fired || []).map(e => e.rule)));
});

test('the Spent Dream: after every 3 falls of yours from the reading, their highest shown horror of rank 5 or more falls', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 1], ['sapper', 5, 2], ['runner', 5, 3], ['banner', 5, 5]],
    [['colonel', 1, 0, { revealed: true }], ['warlord', 0, 3], ['major', 1, 2, { revealed: true }], ['banner', 0, 0]], { player: { rite: 3 } });
  read(s, 'spentDream');
  fall(s, 'p1'); fall(s, 'p2');
  Engine.fire(s, 'turnEnd', { side: 'player' });
  assert.ok(byId(s, 'e0').alive, 'two falls: nothing yet');
  fall(s, 'p3');
  Engine.fire(s, 'turnEnd', { side: 'player' });
  assert.ok(!byId(s, 'e0').alive, 'the shown 5 falls');
  assert.ok(byId(s, 'e1').alive, 'a hidden 7 is never chosen');
  assert.ok(byId(s, 'e2').alive, 'a 4 is never chosen');
  // Read again: one fall sooner.
  read(s, 'spentDream');
  assert.equal(s.memo.player.dream.every, 2);
});

test('the Headless Host: once every horror of their highest rank has fallen, you win as their turn ends', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]],
    [['warlord', 1, 0], ['sapper', 1, 3], ['runner', 0, 5], ['banner', 0, 0]], { player: { rite: 2 } });
  read(s, 'headlessHost');
  assert.equal(riteTs(s, 'headlessHost').length, 0, 'read once');
  fall(s, 'e0');
  go(s, 'p0', 4, 0);
  assert.equal(s.phase, 'battle', 'not on your own turn');
  const m = Engine.legalMoves(s, 'enemy').find(x => !x.attack && !x.pass);
  go(s, m.pieceId, m.r, m.c);
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 'player');
  assert.equal(s.reason, 'headless');
  // Not read, the same fall wins nothing.
  const t = setup([['captain', 5, 0], ['banner', 5, 5]], [['warlord', 1, 0], ['sapper', 1, 3], ['banner', 0, 0]], { player: { rite: 2 } });
  fall(t, 'e0');
  go(t, 'p0', 4, 0);
  const n = Engine.legalMoves(t, 'enemy').find(x => !x.attack && !x.pass);
  go(t, n.pieceId, n.r, n.c);
  assert.equal(t.phase, 'battle');
});

test('the Thinned Veil: the soldiers of the front row nearest its centre step out onto the row ahead, never a runner, a trap or the Volume', () => {
  const s = setup([['runner', 4, 2], ['captain', 4, 3], ['sapper', 4, 1], ['mine', 4, 4], ['major', 4, 0], ['banner', 5, 5]],
    [['major', 0, 0], ['banner', 0, 5]]);
  const ids = Engine.veilStep(s, 'player', 2);
  // The captain (c3) and the major (c0): the runner is passed over, and the sapper's square ahead (3,1) is water.
  assert.deepEqual(ids.sort(), ['p1', 'p4']);
  assert.equal(byId(s, 'p1').r, 3);
  assert.equal(byId(s, 'p0').r, 4, 'never a runner');
  assert.equal(byId(s, 'p2').r, 4, 'never onto water');
  assert.equal(byId(s, 'p3').r, 4, 'never a trap');
  assert.deepEqual(Engine.veilStep(s, 'player', 1), [], 'no one else can step');
});

test('the Thinned Veil in a descent: read at placement, its soldiers step out as the fight begins, and the horrors see them move', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy', unlocks: 'all' });
  run.newFloor = false;
  run.ritebook = ['thinnedVeil', 'thinnedVeil'];
  run.sanity = 30;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  const g = run.fight.game;
  assert.equal(g.phase, 'deploy');
  assert.equal(Run.riteTargets(run, 'thinnedVeil').length, 1);
  const s0 = run.sanity;
  assert.ok(Run.useAction(run, 'rite', { id: 'thinnedVeil' }));
  assert.ok(run.sanity < s0, 'paid');
  assert.equal(run.fight.veil, 2);
  const front = Engine.frontRow(g, 'player');
  const before = g.pieces.filter(p => p.owner === 'player' && p.r === front && INFO[p.type].mover && !INFO[p.type].far).length;
  const res = Run.beginFight(run);
  const stepped = g.pieces.filter(p => p.owner === 'player' && p.alive && p.r === Engine.forwardRow(g, 'player'));
  assert.equal(stepped.length, Math.min(2, before));
  for (const p of stepped) assert.ok(p.moved && INFO[p.type].mover && !INFO[p.type].far);
  assert.ok(res);
});

/* ---------- The relics ---------- */

test('the Lodger’s Rent-Book: every 2 horrors they lose keeps a swap of two of theirs side by side; notes follow the pieces', () => {
  const s = setup([['captain', 4, 0], ['banner', 5, 5]],
    [['sapper', 3, 0, { revealed: true }], ['major', 1, 2], ['sapper', 1, 3], ['runner', 0, 5], ['banner', 0, 0], ['mine', 0, 2]],
    { player: { rentBook: 1 } });
  assert.ok(!Engine.canAction(s, 'player', 'rentBook'), 'nothing kept yet');
  fall(s, 'e5');
  go(s, 'p0', 3, 0);   // the second loss of theirs
  s.turn = 'player';
  assert.equal(Engine.usesLeft(s, 'player', 'rentBook'), 1);
  const t = Engine.ACTIONS.rentBook.targets(Engine.viewFor(s, 'player'), 'player').find(x => [x.a, x.b].sort().join() === 'e1,e2');
  assert.ok(t, 'their 4 and 3 stand side by side');
  const a = byId(s, 'e1'), b = byId(s, 'e2'), at = [a.r, a.c];
  const ev = Engine.useAction(s, 'player', 'rentBook', t);
  assert.ok(ev);
  assert.deepEqual([b.r, b.c], at, 'they trade squares');
  assert.ok(!a.moved && !b.moved, 'not a move: neither is marked');
  assert.equal(Engine.usesLeft(s, 'player', 'rentBook'), 0);
  // The log never names a hidden horror.
  const line = C.firedText(fired(ev, 'rentBook')[0], 'player', s);
  assert.ok(!/major|sapper|\b4\b|\b3\b/i.test(line.replace(/Rent-Book/, '')), line);
});

test('the Unpicker’s Needle: a horror that has moved beside a trap of yours they have seen must attack; with two copies, beside any shown piece', () => {
  const player = [['mine', 3, 0, { revealed: true }], ['captain', 4, 3, { revealed: true }], ['banner', 5, 5]];
  const enemy = [['major', 2, 0, { moved: true }], ['sapper', 1, 3], ['runner', 0, 5], ['banner', 0, 0]];
  const s = setup(player, enemy, { enemy: { needleGate: 1 } });
  s.turn = 'enemy';
  const moves = Engine.legalMoves(s, 'enemy');
  assert.ok(moves.length && moves.every(m => m.attack), 'every move an attack');
  // The trap unseen: nothing compels them.
  const t = setup([['mine', 3, 0], ['banner', 5, 5]], enemy, { enemy: { needleGate: 1 } });
  t.turn = 'enemy';
  assert.ok(Engine.legalMoves(t, 'enemy').some(m => !m.attack));
  // One copy: a shown captain does not compel; two copies, it does.
  const u = setup([['captain', 3, 0, { revealed: true }], ['banner', 5, 5]], enemy, { enemy: { needleGate: 1 } });
  u.turn = 'enemy';
  assert.ok(Engine.legalMoves(u, 'enemy').some(m => !m.attack));
  u.mods.enemy.needleGate = 2;
  assert.ok(Engine.legalMoves(u, 'enemy').every(m => m.attack));
  // The run sets the gate on their side from your copies.
  const run = Run.newRun({ seed: 7, start: 'grandarmy', unlocks: 'all' });
  run.relics.push('unpickers_needle', 'unpickers_needle');
  run.newFloor = false;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  assert.equal(run.fight.game.mods.enemy.needleGate, 2);
});

test('the Mare’s Bridle: every 2 horrors they lose, you may name one that has moved; their next move must be its move', () => {
  const s = setup([['captain', 4, 0], ['banner', 5, 5]],
    [['sapper', 3, 0, { revealed: true }], ['major', 1, 2, { moved: true }], ['sapper', 1, 3, { moved: true }], ['runner', 0, 5], ['banner', 0, 0], ['mine', 0, 2]],
    { player: { maresBridle: 1 }, enemy: { bridleGate: 1 } });
  fall(s, 'e5');
  go(s, 'p0', 3, 0);
  s.turn = 'player';
  assert.equal(Engine.usesLeft(s, 'player', 'bridle'), 1);
  const ts = Engine.ACTIONS.bridle.targets(Engine.viewFor(s, 'player'), 'player');
  assert.ok(ts.includes('e1') && ts.includes('e2') && !ts.includes('e3'), 'only horrors that have moved');
  assert.ok(Engine.useAction(s, 'player', 'bridle', 'e1'));
  assert.deepEqual(Engine.ACTIONS.bridle.targets(Engine.viewFor(s, 'player'), 'player'), [], 'one a turn');
  const m = Engine.legalMoves(s, 'player').find(x => !x.attack && !x.pass);
  go(s, m.pieceId, m.r, m.c);
  assert.equal(s.turn, 'enemy');
  const moves = Engine.legalMoves(s, 'enemy');
  assert.ok(moves.length && moves.every(x => x.pieceId === 'e1'), 'only the named horror moves');
  // Their view agrees: the gate reads public facts only.
  const v = Engine.viewFor(s, 'enemy');
  assert.deepEqual(Engine.legalMoves(v, 'enemy').map(x => x.pieceId + x.r + x.c).sort(), moves.map(x => x.pieceId + x.r + x.c).sort());
});

test('the Twice-Told Tale: a spent signature is told once more a copy, for 4 sanity', () => {
  const run = Run.newRun({ seed: 7, start: 'burglars', unlocks: 'all' });
  run.relics.push('twice_told_tale');
  run.newFloor = false;
  run.sanity = 30;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  Run.beginFight(run);
  const g = run.fight.game;
  assert.equal(g.mods.player.twiceSig, 'jemmy');
  // Put a hidden horror beside a soldier of yours so the Jemmy has a target.
  const mine = g.pieces.find(p => p.owner === 'player' && p.alive && INFO[p.type].mover && p.r === Engine.frontRow(g, 'player'));
  const foe = g.pieces.find(p => p.owner === 'enemy' && p.alive && !p.revealed);
  const sq = [[mine.r - 1, mine.c]].find(([r, c]) => !Engine.pieceAt(g, r, c) && !Engine.isLake(g, r, c));
  assert.ok(sq, 'the square ahead of a front-row soldier is open on this seed');
  foe.r = sq[0]; foe.c = sq[1];
  const peek = () => Engine.ACTIONS.jemmy.targets(Engine.viewFor(g, 'player'), 'player').find(t => t.at === foe.id || (t.by && t.at));
  g.turn = 'player';
  const t1 = peek();
  assert.ok(t1, 'the Jemmy has a target');
  const s0 = run.sanity;
  assert.ok(Run.useAction(run, 'jemmy', t1));
  assert.equal(run.sanity, s0, 'the first use is the signature’s own');
  assert.ok(Run.taleDue(run, 'jemmy'), 'told once more');
  assert.equal(Engine.usesLeft(g, 'player', 'jemmy'), 1);
  // A second hidden horror beside another soldier of yours, for the told use.
  const foe2 = g.pieces.find(p => p.owner === 'enemy' && p.alive && !p.revealed && p !== foe);
  const by2 = g.pieces.find(p => p.owner === 'player' && p.alive && INFO[p.type].mover && p !== mine && p.r === Engine.frontRow(g, 'player') &&
    !Engine.pieceAt(g, p.r - 1, p.c) && !Engine.isLake(g, p.r - 1, p.c));
  assert.ok(foe2 && by2, 'room for a second peek');
  foe2.r = by2.r - 1; foe2.c = by2.c;
  const t2 = Engine.ACTIONS.jemmy.targets(Engine.viewFor(g, 'player'), 'player').find(t => t.at === foe2.id);
  assert.ok(t2, 'the Jemmy has a second target');
  assert.ok(Run.useAction(run, 'jemmy', t2));
  assert.equal(s0 - run.sanity >= Run.TWICE_TOLD, true, 'the told use costs its sanity');
  assert.ok(!Run.taleDue(run, 'jemmy'));
  assert.equal(Engine.usesLeft(g, 'player', 'jemmy'), 0, 'one copy, one more use');
});

test('the Twice-Told Tale on the engine: the signature named by the run is given one more use once spent, a copy each', () => {
  const s = setup([['sapper', 3, 0], ['banner', 5, 5]], [['major', 2, 0], ['banner', 0, 0]], { player: { twiceTold: 2, twiceSig: 'jemmy', jemmy: 1 } });
  Engine.fillUses(s);
  assert.equal(Engine.usesLeft(s, 'player', 'jemmy'), 1);
  const t = Engine.ACTIONS.jemmy.targets(Engine.viewFor(s, 'player'), 'player')[0];
  assert.ok(t);
  Engine.useAction(s, 'player', 'jemmy', t);
  assert.equal(Engine.usesLeft(s, 'player', 'jemmy'), 1, 'told again');
  // The Jemmy never peeks the same horror twice: another hidden horror beside the sapper.
  s.pieces.push(piece('e9', 'enemy', 'runner', 4, 0));
  s.armies.enemy.runner = (s.armies.enemy.runner || 0) + 1;
  const t2 = Engine.ACTIONS.jemmy.targets(Engine.viewFor(s, 'player'), 'player').find(x => x.at === 'e9');
  assert.ok(t2);
  Engine.useAction(s, 'player', 'jemmy', t2);
  assert.equal(Engine.usesLeft(s, 'player', 'jemmy'), 1, 'a second copy, a third use');
  assert.equal(s.memo.player.told, 2);
});

test('the Annotated Floor-Plan: on a new floor, a room of its first two rows changes, a fight to an elite or back', () => {
  const run = Run.newRun({ seed: 5, start: 'grandarmy', unlocks: 'all' });
  run.relics.push('annotated_floorplan');
  run.pending = { boss: true };
  Run.afterReward(run);
  assert.equal(run.act, 2);
  const b = Run.boonsOf(run).findIndex(x => x.kind === 'plan');
  assert.ok(b >= 0, 'the plan waits on the map');
  const ch = Run.boonChoices(run, b);
  assert.ok(ch.draft.length > 0);
  for (const id of ch.draft) assert.ok(Run.nodeById(run, id).row <= 1);
  const id = ch.draft[0], was = Run.nodeById(run, id).kind;
  const got = Run.claimBoon(run, b, { id });
  assert.ok(got);
  assert.equal(Run.nodeById(run, id).kind, was === 'elite' ? 'fight' : 'elite');
  assert.ok(!Run.planRooms(run).includes(id), 'a room changes once');
});

test('the Garrison Diary: an elite won leaves a lesson, one of two abilities for a soldier', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy', unlocks: 'all' });
  run.relics.push('garrison_diary');
  run.newFloor = false;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id))[0];
  node.kind = 'elite';
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  Run.beginFight(run);
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  Run.endFight(run);
  const b = Run.boonsOf(run).findIndex(x => x.kind === 'lesson');
  assert.ok(b >= 0, 'a lesson waits');
  const ch = Run.boonChoices(run, b);
  assert.ok(ch.draft.length >= 1 && ch.draft.length <= 2);
  const u = run.army.find(x => x.uid === ch.uid), had = u.quirks.length;
  assert.ok(Run.claimBoon(run, b, { id: ch.draft[0] }));
  assert.equal(u.quirks.length, had + 1);
  assert.ok(u.quirks.includes(ch.draft[0]));
});
