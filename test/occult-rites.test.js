'use strict';
/* The occult overhaul's Milestone 4 (docs/OCCULT_OVERHAUL.md section 6): rites as a progression. The nineteen new rites
 * (js/rites.js), the developed forms of the six first (Inscribed and Forbidden), the classification every rite prints,
 * the rite lore, the Reading Room's forms and the Order's inscription. Built positions on the 6x6 skirmish board (lakes at
 * (2,1) (3,1) (2,4) (3,4)); the player's back row is row 5. No flag: every rule here is the game's. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: owner === 'player' ? 'u' + id : null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const free = [[0, 5], [0, 4], [1, 5], [0, 0]].find(([r, c]) => !s.pieces.some(p => p.r === r && p.c === c));
  s.pieces.push(mk('ez', 'enemy', ['warlord', free[0], free[1]]));
  s.phase = 'battle';
  s.turn = 'player';
  Object.assign(s.mods.player, { xf_grants: 1, rite: 3 }, mods || {});
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const bank = s => (s.memo.player && s.memo.player.bank) || [];
const Q = (...q) => ({ quirks: q });
const hidden = { revealed: false, seen: null };
const dead = { alive: false };
const fight = (s, a, d) => Engine.resolve(s, Engine.byId(s, a), Engine.byId(s, d));
const endTurn = s => { s.turn = 'player'; s.extra.player = null; };
const riteTs = (s, id) => Engine.ACTIONS.rite.targets(Engine.viewFor(s, 'player'), 'player', id);
function read(s, t) {
  assert.ok(riteTs(s, t.id).some(x => JSON.stringify(x) === JSON.stringify(t)), t.id + ' is offered');
  const ev = Engine.useAction(s, 'player', 'rite', t);
  assert.ok(ev, t.id + ' is read');
  return ev;
}
const draws = s => Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player');
const draw = (s, pick) => {
  const t = draws(s).find(pick || (() => true));
  assert.ok(t, 'a kept action to draw');
  return Engine.useAction(s, 'player', 'drawBanked', t);
};
const fired = (ev, rule) => (ev.fired || []).filter(e => e.rule === rule);
const ICONS = (() => { const root = { FD: {} }; new Function('self', require('fs').readFileSync(require('path').join(__dirname, '../js/art-icons.js'), 'utf8').replace(/\}\)\(typeof self[^)]*\);\s*$/, '})(self);'))(root); return root.FD.SpriteData; })();
const FIRST = ['lateHour', 'misplacedBook', 'clearedAisle', 'quietMind', 'trueName', 'exchangedFaces'];
const LORE = ['firstLanguage', 'endlessVerse', 'boundTestament', 'hollowScripture', 'hereticsGospel', 'bookOfReturning', 'finalChapter', 'openVein', 'bookUnchanged', 'geometryTeeth'];

// A run in a fight on a built position (the player's p0 is the run's major), with rites in the book.
function runWith(ritebook, player, enemy, opts) {
  const run = Run.newRun({ seed: 7, start: (opts && opts.start) || 'grandarmy' });
  run.newFloor = false;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  run.map.rows.forEach(r => r.forEach(n => { if (n.id === node.id) n.kind = 'fight'; }));
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  Run.beginFight(run);
  const s = hand(player, enemy || [['runner', 3, 2], ['sapper', 2, 2], ['seer', 0, 2]], { rite: 3 });
  s.pieces[0].unit = run.army.find(u => u.type === 'major').uid;
  run.fight.game = s;
  run.ritebook = ritebook.slice();
  run.sanity = 30; run.maxSanity = 40;
  if (opts && opts.lore) run.lore = Object.assign({}, opts.lore);
  return run;
}

/* ---------- The catalogue ---------- */

test('every rite prints its grade, floor, forms and classification; each new rite is a rule with a pixel icon', () => {
  const floor = { ordinary: 1, developed: 2, forbidden: 3 };
  for (const [id, r] of Object.entries(C.RITES)) {
    assert.ok(r.name && r.text && r.buy > 0 && r.read > 0, id + ' printed and priced');
    assert.ok(ICONS[r.icon], id + ' has its icon');
    assert.equal(r.floorMin, floor[r.grade], id + ' opens on its grade’s floor');
    assert.equal(r.forms, C.RITE_FORMS[id] ? Object.keys(C.RITE_FORMS[id]).length : 0, id + ' forms');
    assert.ok(C.RITES[r.print], id + ' prints as a rite');
    for (const k of ['when', 'attack', 'free', 'baseline', 'grants', 'ongoing', 'targets', 'lasts', 'limit']) assert.ok(k in r.cls, id + ' classifies ' + k);
    assert.equal(r.cls.free, true, 'reading is a free action');
    assert.equal(r.cls.baseline, false, 'no rite is a baseline action');
    assert.ok(C.RULE_NAMES[id], id + ' names its rule');
  }
  // Milestone 4's nineteen, the accessions' four and the engine rework's Echoed Order (phase 6b) read in battle (the
  // Thinned Veil is read at placement, in js/run.js).
  const ids = Object.keys(Engine.RITE_DEFS);
  assert.equal(ids.length, 24);
  const count = g => ids.filter(id => C.RITES[id].grade === g).length;
  assert.deepEqual([count('ordinary'), count('developed'), count('forbidden')], [8, 9, 7]);
  for (const id of FIRST) assert.ok(C.RITES[id].forms >= 1, id + ' develops');
  assert.equal(C.RITES.misplacedBook.forms, 1);
  assert.deepEqual(C.RITE_FORM_NAMES, { 1: 'Inscribed', 2: 'Forbidden' });
  // A rite that keeps an action says which; one that keeps none says so.
  assert.equal(C.RITES.borrowedStep.cls.grants, 'Move');
  assert.equal(C.RITES.stolenSecond.cls.grants, 'Act');
  assert.equal(C.RITES.trueName.cls.grants, null);
  assert.equal(C.RITES.clearedAisle.cls.when, 'deploy');
  assert.equal(C.RITES.witnessBelow.cls.attack, true);
});

test('the rite lore: printed, priced off the limit, a pixel icon each, and each declares how copies stack', () => {
  for (const id of LORE) {
    const l = C.LORE[id];
    assert.ok(l && l.name && l.text && l.limit > 0, id);
    assert.ok(ICONS[l.icon], id + ' has its icon');
    assert.ok(l.stack && ['add', 'mult', 'custom'].includes(l.stack.kind), id + ' stacks');
  }
  assert.equal(C.LORE.geometryTeeth.needs, 'traps');
});

/* ---------- The ordinary rites ---------- */

test('the Empty Grave stands a fallen soldier up again, face down on your rows; never the Volume or a soldier of the fight only', () => {
  const s = hand([['major', 4, 2], ['captain', 3, 3, dead], ['assassin', 3, 0, Object.assign({ temp: true }, dead)]], [['runner', 1, 2]]);
  const offered = riteTs(s, 'emptyGrave').map(t => t.piece);
  assert.deepEqual(offered, ['p1']);
  const ev = read(s, { id: 'emptyGrave', piece: 'p1' });
  const p = Engine.byId(s, 'p1');
  assert.ok(p.alive && !p.revealed && p.r >= 4, 'up on its own rows, face down');
  assert.equal(p.raisedBy, 'emptyGrave');
  assert.equal(s.uses.player.rite, 2, 'one of the fight’s readings');
  assert.ok(ev);
});

test('the Borrowed Step keeps a move without attacking; drawn, it never reads another rite', () => {
  const s = hand([['major', 4, 2], ['runner', 4, 3]], [['seer', 3, 2], ['colonel', 0, 2]], { rite: 1 });
  read(s, { id: 'borrowedStep', piece: 'p1' });
  const kept = bank(s).filter(b => b.src === 'borrowedStep');
  assert.equal(kept.length, 1);
  assert.ok(kept[0].type === 'move' && kept[0].noAttack && kept[0].by === 'p1');
  assert.equal(s.uses.player.rite, 0);
  draw(s, t => t.src === 'borrowedStep');
  go(s, 'p0', 4, 1);
  const x = armed(s);
  assert.ok(x && x.noAttack && x.lock.only === 'p1', 'the runner moves again, no attack');
  assert.ok(!Engine.ACTIONS.rite.canUse(Engine.viewFor(s, 'player'), 'player'), 'the reading is spent: no rite is read again');
});

test('the Unwritten Rank: two ranks higher in its next attack, and only that one', () => {
  const s = hand([['sapper', 4, 2]], [['major', 3, 2], ['major', 4, 3], ['colonel', 0, 2]]);
  assert.equal(fight(s, 'p0', 'e0'), 'defender', 'a 3 against a 4');
  read(s, { id: 'unwrittenRank', piece: 'p0' });
  assert.equal(fight(s, 'p0', 'e0'), 'attacker', 'a 3 attacks as a 5');
  go(s, 'p0', 3, 2);
  assert.ok(!Engine.byId(s, 'e0').alive);
  assert.ok(!(s.memo.player.riteRank || {}).p0, 'spent on that attack');
  endTurn(s);
  assert.equal(fight(s, 'p0', 'e1'), 'defender');
});

test('the Borrowed Face hides a shown soldier again; the horrors forget what they saw', () => {
  const s = hand([['captain', 4, 2], ['runner', 4, 3, hidden]], [['seer', 1, 2]]);
  assert.deepEqual(riteTs(s, 'borrowedFace').map(t => t.piece), ['p0'], 'a shown soldier only');
  read(s, { id: 'borrowedFace', piece: 'p0' });
  assert.equal(Engine.byId(s, 'p0').revealed, false);
  assert.equal(Engine.byId(Engine.viewFor(s, 'enemy'), 'p0').type, null);
});

test('the Severed Thread: two soldiers side by side trade squares, both seen to move', () => {
  const s = hand([['captain', 4, 2], ['runner', 4, 3], ['mine', 5, 2]], [['seer', 1, 2]]);
  const ts = riteTs(s, 'severedThread');
  assert.deepEqual(ts, [{ id: 'severedThread', a: 'p0', b: 'p1' }], 'two movers beside each other, never a trap');
  read(s, ts[0]);
  const a = Engine.byId(s, 'p0'), b = Engine.byId(s, 'p1');
  assert.deepEqual([a.r, a.c, b.r, b.c], [4, 3, 4, 2]);
  assert.ok(a.moved && b.moved);
});

test('the Witness Below: a rank named is told right or wrong at the next attack on a hidden horror; a right name returns its price and 2', () => {
  const s = hand([['warlord', 4, 2]], [['major', 3, 2, hidden], ['colonel', 0, 2]]);
  read(s, { id: 'witnessBelow', rank: 4 });
  assert.deepEqual(riteTs(s, 'witnessBelow'), [], 'one name waits at a time');
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.witness, undefined, 'the name is the player’s own');
  const ev = go(s, 'p0', 3, 2);
  const told = fired(ev, 'witnessBelow')[0];
  assert.ok(told && told.data.kind === 'witness' && told.data.right === true && told.data.rank === 4);
  assert.equal(s.memo.player.witness, undefined);
  // Wrong, it is told wrong; a shown horror is no test of it.
  const w = hand([['warlord', 4, 2]], [['major', 3, 2], ['sapper', 3, 3, hidden], ['colonel', 0, 2]]);
  read(w, { id: 'witnessBelow', rank: 5 });
  go(w, 'p0', 3, 2);
  assert.equal(w.memo.player.witness, 5, 'a shown horror leaves the name waiting');
  endTurn(w);
  const ev2 = go(w, 'p0', 3, 3);
  assert.equal(fired(ev2, 'witnessBelow')[0].data.right, false);
  // The run: a right name returns what it cost and 2 more.
  const run = runWith(['witnessBelow'], [['warlord', 4, 2]], [['major', 3, 2, hidden], ['seer', 0, 2]]);
  const s0 = run.sanity;
  assert.ok(Run.useAction(run, 'rite', { id: 'witnessBelow', rank: 4 }));
  const paid = s0 - run.sanity;
  assert.ok(paid > 0);
  Run.playerMove(run, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(run.sanity, s0 + 2, 'the price back and 2 more');
});

test('the Warped Aisle: once, a step across one square of water to the open ground beyond', () => {
  const s = hand([['major', 4, 1]], [['seer', 0, 2]]);
  const plain = Engine.movesFor(s, Engine.byId(s, 'p0'));
  assert.ok(!plain.some(m => m.r === 1 && m.c === 1));
  read(s, { id: 'warpedAisle', piece: 'p0' });
  assert.ok(!Engine.movesFor(s, Engine.byId(s, 'p0')).some(m => m.r === 1 && m.c === 1), 'two lakes deep is too far');
  const t = hand([['major', 4, 1]], [['seer', 0, 2]]);
  t.lakeGrid[2 * t.cols + 1] = 0;
  read(t, { id: 'warpedAisle', piece: 'p0' });
  t.pieces[0].r = 4;
  const across = Engine.movesFor(t, Engine.byId(t, 'p0')).find(m => m.warp);
  assert.ok(across && across.r === 2 && across.c === 1 && !across.attack, 'across the water');
  go(t, 'p0', 2, 1);
  assert.deepEqual([t.pieces[0].r, t.pieces[0].c], [2, 1]);
  assert.ok(!(t.memo.player.warp || {}).p0, 'once');
  assert.ok(Engine.isLake(t, 3, 1), 'the water stays');
});

test('the Teeth Beneath: a trap keeps two free steps', () => {
  const s = hand([['major', 4, 2], ['mine', 5, 2]], [['seer', 0, 2]]);
  read(s, { id: 'teethBeneath', piece: 'p1' });
  const kept = bank(s).find(b => b.src === 'teethBeneath');
  assert.ok(kept && kept.free && kept.n === 2);
  draw(s, t => t.src === 'teethBeneath' && t.r === 5 && t.c === 3);
  draw(s, t => t.src === 'teethBeneath' && t.r === 5 && t.c === 4);
  assert.deepEqual([s.pieces[1].r, s.pieces[1].c], [5, 4]);
  assert.ok(!bank(s).some(b => b.src === 'teethBeneath'), 'two, no more');
});

/* ---------- The developed rites ---------- */

test('the Final Offering: a soldier given up, another’s next attack higher by its rank', () => {
  const s = hand([['runner', 4, 2], ['major', 5, 2]], [['colonel', 3, 2], ['seer', 0, 2]]);
  assert.equal(fight(s, 'p0', 'e0'), 'defender');
  read(s, { id: 'finalOffering', piece: 'p1', b: 'p0' });
  assert.ok(!Engine.byId(s, 'p1').alive, 'given up');
  assert.equal(s.memo.player.riteRank.p0, 4);
  assert.equal(fight(s, 'p0', 'e0'), 'attacker', 'a 2 attacks as a 6, against a 5');
});

test('the Summoning: a soldier of the roster not fielded enters on your back row, face down; the Barracks Door shuts it out', () => {
  const s = hand([['major', 4, 2]], [['seer', 0, 2]]);
  s.reserveRoster = [{ unit: 'u9', type: 'colonel', quirks: ['gills'] }, { unit: 'up0', type: 'major', quirks: [] }];
  assert.deepEqual(riteTs(s, 'summoning').map(t => t.unit), ['u9'], 'never a soldier already in the fight');
  read(s, { id: 'summoning', unit: 'u9' });
  const p = s.pieces.find(q => q.unit === 'u9');
  assert.ok(p && p.alive && p.type === 'colonel' && p.r === 5 && !p.revealed);
  assert.deepEqual(p.quirks, ['gills']);
  assert.deepEqual(riteTs(s, 'summoning'), []);
  const shut = hand([['major', 4, 2]], [['seer', 0, 2]], { doorThatCloses: 1 });
  shut.reserveRoster = [{ unit: 'u9', type: 'colonel', quirks: [] }];
  assert.deepEqual(riteTs(shut, 'summoning'), []);
});

test('the Stolen Second keeps three tactical actions; the Unfinished Gesture attacks again after a won attack, and goes on while it wins', () => {
  const s = hand([['major', 4, 2]], [['seer', 0, 2]]);
  read(s, { id: 'stolenSecond', piece: 'p0' });
  assert.ok(bank(s).some(b => b.src === 'stolenSecond' && b.type === 'act' && b.by === 'p0' && b.n === 3), 'three tactical actions (the occult audit)');
  const g = hand([['warlord', 4, 2]], [['runner', 3, 2], ['seer', 2, 2], ['colonel', 0, 2]]);
  read(g, { id: 'unfinishedGesture', piece: 'p0' });
  const ev = go(g, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  const x = armed(g);
  assert.ok(x && x.attackOnly && x.lock.only === 'p0', 'an attack again, at once');
  assert.deepEqual(fired(ev, 'unfinishedGesture').map(e => e.data.kind), ['again']);
  assert.equal(g.memo.player.gesture.p0, g.moves.player, 'it goes on this turn');
  const ev2 = go(g, 'p0', 2, 2);
  assert.equal(ev2.attack.result, 'attacker');
  assert.deepEqual(fired(ev2, 'unfinishedGesture').map(e => e.data.kind), ['on'], 'it won again: another');
  // A loss ends it.
  const h = hand([['major', 4, 2]], [['runner', 3, 2], ['warlord', 2, 2], ['colonel', 0, 2]]);
  read(h, { id: 'unfinishedGesture', piece: 'p0' });
  go(h, 'p0', 3, 2);
  assert.equal(go(h, 'p0', 2, 2).attack.result, 'defender');
  assert.ok(!(h.memo.player.gesture || {}).p0, 'ended by the loss');
});

test('the Borrowed Eye keeps three Recons, each at a different horror', () => {
  const s = hand([['major', 3, 2]], [['runner', 2, 2, hidden], ['seer', 3, 3, hidden], ['colonel', 0, 2]]);
  read(s, { id: 'borrowedEye', piece: 'p0' });
  assert.equal(bank(s).filter(b => b.src === 'borrowedEye').length, 3);
  draw(s, t => t.src === 'borrowedEye' && t.at === 'e0');
  const left = draws(s).filter(t => t.src === 'borrowedEye');
  assert.deepEqual([...new Set(left.map(t => t.at))], ['e1'], 'the others are for another horror');
  assert.equal(bank(s).filter(b => b.src === 'borrowedEye').length, 2, 'two left');
});

test('the Procession of the Dead: a soldier risen this turn keeps a tactical action (the occult audit)', () => {
  const s = hand([['major', 4, 2], ['captain', 3, 3, dead]], [['seer', 0, 2]]);
  read(s, { id: 'procession' });
  read(s, { id: 'emptyGrave', piece: 'p1' });
  const kept = bank(s).filter(b => b.src === 'procession');
  assert.equal(kept.length, 1);
  assert.ok(kept[0].type === 'act' && !kept[0].free && kept[0].by === 'p1' && kept[0].until === 0);
});

test('the Circle of Ash wards a soldier and its friends beside it from a 1’s strike and a martyr’s revenge, to the end of your next turn', () => {
  const s = hand([['warlord', 4, 2], ['warlord', 4, 3]], [['assassin', 3, 2], ['assassin', 3, 3], ['colonel', 0, 2]]);
  s.turn = 'enemy';
  assert.equal(fight(s, 'e0', 'p0'), 'attacker', 'the 1 strikes the 7 down');
  s.turn = 'player';
  read(s, { id: 'circleOfAsh', piece: 'p0' });
  assert.deepEqual(s.memo.player.ash.ids, ['p0', 'p1']);
  s.turn = 'enemy';
  assert.equal(fight(s, 'e0', 'p0'), 'defender', 'the 1 strikes and fails');
  assert.equal(fight(s, 'e1', 'p1'), 'defender', 'its friend beside it too');
  s.moves.player = 2;
  assert.equal(fight(s, 'e0', 'p0'), 'attacker', 'the ward is gone after your next turn');
  const m = hand([['major', 4, 2]], [['martyr', 3, 2], ['colonel', 0, 2]]);
  const before = fight(m, 'p0', 'e0');
  read(m, { id: 'circleOfAsh', piece: 'p0' });
  const after = fight(m, 'p0', 'e0');
  assert.equal(after, 'attacker');
  assert.notEqual(before, after, 'no revenge on a warded soldier');
});

/* ---------- The forbidden rites ---------- */

test('the Unholy Muster stands up the three highest fallen soldiers with a mutation', () => {
  const s = hand([['major', 4, 2], ['warlord', 3, 3, Object.assign(Q('gills'), dead)], ['captain', 3, 0, Object.assign(Q('gills'), dead)],
    ['colonel', 2, 2, Object.assign(Q('stoneBones'), dead)], ['runner', 2, 3, Object.assign(Q('gills'), dead)], ['sapper', 1, 1, dead]], [['seer', 0, 2]]);
  read(s, { id: 'unholyMuster' });
  const up = s.pieces.filter(p => p.owner === 'player' && p.alive && p.id !== 'p0').map(p => p.type).sort();
  assert.deepEqual(up, ['captain', 'colonel', 'warlord']);
  assert.ok(s.pieces.filter(p => p.raisedBy === 'unholyMuster').every(p => !p.revealed));
  const none = hand([['major', 4, 2], ['sapper', 1, 1, dead]], [['seer', 0, 2]]);
  assert.deepEqual(riteTs(none, 'unholyMuster'), [], 'no fallen with a mutation, no muster');
});

test('the Hour Without End: go again, another turn’s two actions this turn, by any pieces', () => {
  const s = hand([['major', 4, 2], ['runner', 4, 4]], [['seer', 0, 2]], { coord: 1 });
  read(s, { id: 'hourWithoutEnd' });
  assert.equal(Engine.coordAllowance(s, 'player'), 4);
  assert.deepEqual(riteTs(s, 'hourWithoutEnd'), [], 'once a turn');
  go(s, 'p0', 3, 2);
  go(s, 'p1', 4, 3);
  assert.equal(s.turn, 'player', 'the go again waits');
  const ev = go(s, 'p0', 3, 3);
  assert.equal(ev.againTaken, 'hourWithoutEnd', 'a piece that acted acts again');
  go(s, 'p1', 5, 3);
  assert.equal(s.turn, 'enemy');
  assert.ok(!bank(s).some(b => b.src === 'hourWithoutEnd'), 'nothing is kept: the turn held it');
  // The classic rules: one more move, by any piece.
  const k = hand([['major', 4, 2], ['runner', 4, 4]], [['seer', 0, 2]]);
  read(k, { id: 'hourWithoutEnd' });
  assert.equal(armed(k) && armed(k).src, 'hourWithoutEnd');
});

test('the Nameless Pursuit shows the soldier and keeps a move and then an attack', () => {
  const s = hand([['major', 4, 2, hidden]], [['seer', 0, 2]]);
  read(s, { id: 'namelessPursuit', piece: 'p0' });
  assert.ok(Engine.byId(s, 'p0').revealed);
  const kept = bank(s).find(b => b.src === 'namelessPursuit');
  assert.ok(kept && kept.type === 'advance' && kept.noAttack && kept.then && kept.then.attackOnly);
});

test('the Unnatural Host: two shown 1s for this fight only; the Barracks Door shuts them out', () => {
  const s = hand([['major', 4, 2]], [['seer', 0, 2]]);
  read(s, { id: 'unnaturalHost' });
  const host = s.pieces.filter(p => p.owner === 'player' && p.temp);
  assert.equal(host.length, 2);
  assert.ok(host.every(p => p.type === 'assassin' && p.revealed && p.alive && !p.unit && p.r >= 4));
  const shut = hand([['major', 4, 2]], [['seer', 0, 2]], { doorThatCloses: 1 });
  assert.deepEqual(riteTs(shut, 'unnaturalHost'), []);
});

/* ---------- The forms of the six first rites ---------- */

test('the True Name’s forms: a right name moves the attacker again, no attack; Forbidden also shows the hidden movers beside it', () => {
  const s = hand([['warlord', 4, 2]], [['major', 3, 2, hidden], ['sapper', 3, 3, hidden], ['colonel', 0, 2]]);
  s.memo.player.riteForms = { trueName: 2 };
  const ev = read(s, { id: 'trueName', rank: 4 });
  assert.equal(fired(ev, 'trueName')[0].data.form, 2);
  const at = go(s, 'p0', 3, 2);
  assert.equal(at.attack.result, 'attacker');
  const x = armed(s);
  assert.ok(x && x.noAttack && x.lock.only === 'p0', 'a move at once, no attack');
  assert.ok(Engine.byId(s, 'e1').revealed, 'the sapper beside it is shown');
  assert.equal(s.memo.player.trueName, undefined, 'the name is spent: a later attack is not named');
  // A wrong name keeps nothing.
  const w = hand([['warlord', 4, 2]], [['major', 3, 2, hidden], ['colonel', 0, 2]]);
  w.memo.player.riteForms = { trueName: 1 };
  read(w, { id: 'trueName', rank: 5 });
  go(w, 'p0', 3, 2);
  assert.equal(armed(w), null);
});

test('the True Name is never inherited by an extra attack: the Unfinished Gesture’s second strike is unnamed', () => {
  const s = hand([['captain', 4, 2]], [['colonel', 3, 2, hidden], ['warlord', 2, 2, hidden], ['seer', 0, 2]], { rite: 2 });
  read(s, { id: 'trueName', rank: 5 });
  read(s, { id: 'unfinishedGesture', piece: 'p0' });
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.ok(armed(s) && armed(s).attackOnly);
  const ev2 = go(s, 'p0', 2, 2);
  assert.equal(ev2.attack.result, 'defender', 'a plain 6 against a 7: no name carried');
});

test('the Late Hour’s forms: the tide waits two losses more, three Forbidden; Inscribed, a free step for any soldier as it turns', () => {
  const tide = (form) => {
    const s = hand([['major', 4, 2], ['runner', 4, 4]], [['seer', 0, 2]]);
    s.tide = true;
    if (form) s.memo.player.riteForms = { lateHour: form };
    read(s, { id: 'lateHour' });
    return s;
  };
  const a = tide(0), b = tide(1), c = tide(2);
  assert.equal(a.memo.player.lateTier, undefined);
  assert.equal(b.memo.player.lateTier, 1);
  assert.equal(c.memo.player.lateTier, 2);
  Engine.GRANT_HOOKS.tideTurned(b);
  const kept = bank(b).filter(k => k.src === 'lateHour');
  assert.equal(kept.length, 2, 'one group, every soldier');
  assert.ok(kept.every(k => k.free && k.group === kept[0].group));
  Engine.GRANT_HOOKS.tideTurned(a);
  assert.ok(!bank(a).some(k => k.src === 'lateHour'), 'the ordinary form keeps nothing');
});

test('the Exchanged Faces’ forms: a Recon for any soldier; Forbidden, the horrors beside the shown one compared with it', () => {
  const s = hand([['major', 4, 2, hidden], ['runner', 4, 4]], [['captain', 2, 2, hidden], ['sapper', 1, 2, hidden], ['seer', 0, 4]]);
  s.memo.player.riteForms = { exchangedFaces: 2 };
  const t = riteTs(s, 'exchangedFaces').find(x => x.piece === 'e0');
  const ev = read(s, t);
  assert.ok(Engine.byId(s, 'e0').revealed);
  const kept = bank(s).filter(b => b.src === 'exchangedFaces');
  assert.equal(kept.length, 2);
  assert.ok(kept.every(b => b.type === 'recon' && b.group === kept[0].group));
  assert.ok(ev);
  assert.ok((s.facts.player.e1 || []).length, 'the sapper beside the shown captain was compared with it');
  const plain = hand([['major', 4, 2, hidden], ['runner', 4, 4]], [['captain', 2, 2, hidden], ['sapper', 1, 2, hidden], ['seer', 0, 4]]);
  plain.memo.player.riteForms = { exchangedFaces: 1 };
  read(plain, riteTs(plain, 'exchangedFaces').find(x => x.piece === 'e0'));
  assert.ok(!(plain.facts.player.e1 || []).length, 'Inscribed compares nothing');
});

test('the Cleared Aisle’s forms: a sapper keeps a free step for your first turn; Forbidden, an attack later', () => {
  for (const form of [1, 2]) {
    const run = Run.newRun({ seed: 72 });
    run.ritebook = ['clearedAisle'];
    run.riteForms = ['clearedAisle:' + form];
    Run.enterNode(run, Run.availableNodes(run)[0]);
    assert.ok(Run.lockLineup(run));
    const g = run.fight.game;
    if (!g.pieces.some(p => p.owner === 'player' && p.type === 'sapper')) continue;
    const ev = Run.useAction(run, 'rite', { id: 'clearedAisle' });
    assert.ok(ev);
    assert.equal(ev.riteForm, form);
    const kept = (g.memo.player.bank || []).filter(b => b.src === 'clearedAisle');
    assert.equal(kept.length, form);
    assert.ok(kept[0].free && kept[0].until === 0);
    if (form === 2) assert.ok(kept[1].attackOnly);
    assert.deepEqual(run.riteForms, [], 'the copy read is spent with its form');
  }
});

test('the Quiet Mind’s forms ease the rout and the Listeners once; Forbidden also forgives one mutation’s grief', () => {
  const paid = form => {
    const run = runWith(['quietMind'], [['major', 4, 2, Q('gills')], ['runner', 4, 4], ['sapper', 5, 4]], [['colonel', 3, 2], ['seer', 0, 2]]);
    if (form) run.riteForms = ['quietMind:' + form];
    assert.ok(Run.useAction(run, 'rite', { id: 'quietMind' }));
    assert.equal(run.fight.game.memo.player.quietTier, form || undefined);
    const s0 = run.sanity;
    Run.playerMove(run, { pieceId: 'p0', r: 3, c: 2 });
    assert.ok(!Engine.byId(run.fight.game, 'p0').alive);
    return s0 - run.sanity;
  };
  const grief = Run.tollParts(Run.newRun({ seed: 7 }), 'major', ['gills']).mutation;
  const [a, b, c] = [paid(0), paid(1), paid(2)];
  assert.ok(a >= grief + 1, 'ordinary: the grief and the rout');
  assert.equal(b, a - 1, 'Inscribed: one less');
  assert.equal(c, a - 1 - grief, 'Forbidden: the grief forgiven too');
});

test('the Book of Returning: a soldier a rite stood up costs 2 less a copy when it next falls, once', () => {
  const paid = lore => {
    const run = runWith(['emptyGrave'], [['major', 4, 0], ['captain', 3, 3, dead]], [['warlord', 2, 2], ['seer', 0, 2]], { lore: lore ? { bookOfReturning: lore } : {} });
    assert.ok(Run.useAction(run, 'rite', { id: 'emptyGrave', piece: 'p1' }));
    const g = run.fight.game, p = Engine.byId(g, 'p1'), e = Engine.byId(g, 'e0');
    Object.assign(e, { r: p.r - 1, c: p.c });
    const s0 = run.sanity;
    Run.playerMove(run, { pieceId: 'p1', r: e.r, c: e.c });
    assert.ok(!p.alive);
    return s0 - run.sanity;
  };
  const [a, b] = [paid(0), paid(1)];
  assert.equal(b, Math.max(0, a - 2));
  assert.ok(paid(9) >= a - Run.tollParts(Run.newRun({ seed: 7 }), 'captain', []).base, 'never the rout or the Listeners');
});

/* ---------- The run: forms, prices, the Order, the lore ---------- */

test('a rite’s form in the run: the best copy is read first and spent with it; the Order keeps its inscription', () => {
  const run = runWith(['trueName', 'trueName'], [['warlord', 4, 2]], [['major', 3, 2, hidden], ['seer', 0, 2]]);
  run.riteForms = ['trueName:1'];
  assert.equal(Run.riteForm(run, 'trueName'), 1);
  const ev = Run.useAction(run, 'rite', { id: 'trueName', rank: 4 });
  assert.ok(ev && ev.riteForm === 1);
  assert.deepEqual(run.ritebook, ['trueName']);
  assert.deepEqual(run.riteForms, []);
  assert.equal(Run.riteForm(run, 'trueName'), 0);
  const order = runWith(['trueName'], [['warlord', 4, 2]], [['major', 3, 2, hidden], ['seer', 0, 2]], { start: 'order' });
  order.riteTier = { trueName: 2 };
  assert.ok(Run.useAction(order, 'rite', { id: 'trueName', rank: 4 }));
  assert.deepEqual(order.ritebook, ['trueName'], 'the Tide-Book keeps its rites');
  assert.equal(Run.storedForm(order, 'trueName'), 2, 'and their forms');
  // A draft's pick: the Order inscribes a held rite one form higher, never past its last.
  assert.ok(Run.giveRite(order, 'quietMind'));
  assert.ok(order.ritebook.includes('quietMind'));
  assert.equal(Run.giveRite(order, 'trueName'), false, 'Forbidden is the last form');
  assert.ok(Run.giveRite(order, 'quietMind'));
  assert.equal(order.riteTier.quietMind, 1);
});

test('the Reading Room: developed rites from Floor II, forbidden from Floor III; a form costs more on the shelf', () => {
  const run = Run.newRun({ seed: 11 });
  const seen = { 1: new Set(), 2: new Set(), 3: new Set() }, forms = { 1: new Set(), 2: new Set(), 3: new Set() };
  for (const act of [1, 2, 3]) {
    run.act = act;
    for (let n = 0; n < 400; n++) {
      run.pos = 'n' + n;
      const card = Run.readingDraw(run, 'rite', n);
      if (!card) continue;
      seen[act].add(C.RITES[card.id].grade);
      if (card.form) forms[act].add(card.form);
    }
  }
  assert.deepEqual([...seen[1]], ['ordinary']);
  assert.ok(seen[2].has('developed') && !seen[2].has('forbidden'));
  assert.ok(seen[3].has('forbidden'));
  assert.equal(forms[1].size, 0, 'no form on Floor I');
  assert.ok(forms[2].has(1) && !forms[2].has(2), 'Inscribed from Floor II');
  assert.ok(forms[3].has(2), 'Forbidden from Floor III');
  // The price of a form.
  run.act = 2;
  run.screen = 'reading';
  run.pending = { types: ['rite', 'rite'], shelves: [{ kind: 'rite', id: 'trueName' }, { kind: 'rite', id: 'trueName', form: 1 }], sold: [], rerolls: 0 };
  assert.equal(Run.readingPrice(run, 1) - Run.readingPrice(run, 0), C.RITE_FORM_PRICE[1]);
  run.sanity = 40;
  assert.ok(Run.buyReading(run, 1));
  assert.ok(run.ritebook.includes('trueName'));
  assert.deepEqual(run.riteForms, ['trueName:1']);
});

test('the Bound Testament: forms on the shelf more often, the shelf’s own draw unchanged', () => {
  const count = bound => {
    const run = Run.newRun({ seed: 11 });
    run.act = 3;
    if (bound) run.lore = { boundTestament: bound };
    let n = 0;
    const ids = [];
    for (let i = 0; i < 300; i++) { run.pos = 'n' + i; const c = Run.readingDraw(run, 'rite', i); if (c) { ids.push(c.id); if (c.form) n++; } }
    return { n, ids };
  };
  const a = count(0), b = count(2);
  assert.ok(b.n > a.n * 1.5, `${b.n} forms against ${a.n}`);
  assert.deepEqual(a.ids, b.ids, 'the same rites drawn');
});

test('the First Language takes 1 a copy off each reading, never under 1', () => {
  const run = runWith(['borrowedStep'], [['major', 4, 2]]);
  const base = Run.riteCost(run, 'borrowedStep');
  run.lore = { firstLanguage: 1 };
  assert.equal(Run.riteCost(run, 'borrowedStep'), base - 1);
  run.lore = { firstLanguage: 9 };
  assert.equal(Run.riteCost(run, 'borrowedStep'), 1);
});

test('the Final Chapter lifts the third reading of a fight a form; a rite with no higher form returns 2 instead', () => {
  const run = runWith(['borrowedStep', 'stolenSecond', 'trueName', 'borrowedStep'], [['major', 4, 2]], null, { lore: { finalChapter: 1 } });
  run.fight.game.mods.player.rite = 4; Engine.fillUses(run.fight.game);
  assert.ok(Run.useAction(run, 'rite', { id: 'borrowedStep', piece: 'p0' }));
  assert.ok(Run.useAction(run, 'rite', { id: 'stolenSecond', piece: 'p0' }));
  assert.equal(Run.riteForm(run, 'trueName'), 1, 'the third is read one form higher');
  const ev = Run.useAction(run, 'rite', { id: 'trueName', rank: 4 });
  assert.equal(ev.riteForm, 1);
  assert.ok(fired(ev, 'finalChapter').some(e => e.data.kind === 'form'));
  assert.equal(Run.riteForm(run, 'trueName'), 0, 'once a fight a copy');
  const b = runWith(['borrowedStep', 'stolenSecond', 'borrowedStep'], [['major', 4, 2]], null, { lore: { finalChapter: 1 } });
  b.fight.game.mods.player.rite = 4; Engine.fillUses(b.fight.game);
  Run.useAction(b, 'rite', { id: 'borrowedStep', piece: 'p0' });
  Run.useAction(b, 'rite', { id: 'stolenSecond', piece: 'p0' });
  const s0 = b.sanity, cost = Run.riteCost(b, 'borrowedStep');
  const ev2 = Run.useAction(b, 'rite', { id: 'borrowedStep', piece: 'p0' });
  assert.equal(ev2.chapterBack, 2);
  assert.equal(b.sanity, s0 - cost + 2);
  assert.equal(b.fight.game.tideCredit, 30 - b.sanity, 'the flood counts what the rites cost, less the 2 given back');
});

test('the Order reads its Tide-Book and keeps its flood: a reading’s price still counts toward it; a loss does not, and a price given back leaves it', () => {
  const run = runWith(['witnessBelow'], [['warlord', 4, 2]], [['major', 3, 2, hidden], ['seer', 0, 2]], { start: 'order' });
  const g = run.fight.game;
  g.mods.player.tidepool = true;
  const s0 = run.sanity;
  assert.equal(s0 * 4, run.maxSanity * 3, 'Lucid, on the line');
  assert.ok(Run.useAction(run, 'rite', { id: 'witnessBelow', rank: 4 }));
  const paid = s0 - run.sanity;
  assert.ok(paid > 0);
  assert.equal(g.tideCredit, paid);
  assert.ok(!Engine.mindLucid(g), 'the mind is no longer Lucid');
  assert.ok(Engine.floodLucid(g), 'the flood still is');
  Run.sanityParts(run, [{ kind: 'loss', src: 'test', n: -1 }]);
  assert.equal(g.tideCredit, paid, 'a loss is not a rite');
  assert.ok(!Engine.floodLucid(g), 'and it lowers the flood');
  Run.playerMove(run, { pieceId: 'p0', r: 3, c: 2 });
  assert.ok(!g.tideCredit, 'the right name gives the price back, and the flood no longer counts it');
  assert.equal(run.sanity, s0 - 1 + 2);
  // Shaken, the Last Thought returns 2 of the price at once: the flood counts only what the purse gave.
  const t = runWith(['witnessBelow'], [['warlord', 4, 2]], [['major', 3, 2, hidden], ['seer', 0, 2]], { start: 'order', lore: { lastThought: 1 } });
  t.sanity = 8;
  assert.ok(Run.useAction(t, 'rite', { id: 'witnessBelow', rank: 4 }));
  assert.equal(8 - t.sanity, Run.riteCost(t, 'witnessBelow') - 2, 'the Last Thought gave 2 back');
  assert.equal(t.fight.game.tideCredit, 8 - t.sanity);
});

test('the Hollow Scripture: after a reading, the next mutated soldier to fight does so a rank higher, then it is spent', () => {
  const run = runWith(['borrowedStep'], [['major', 4, 2, Q('gills')], ['sapper', 4, 4]], [['colonel', 3, 2], ['seer', 0, 2]], { lore: { hollowScripture: 1 } });
  const g = run.fight.game;
  assert.equal(fight(g, 'p0', 'e0'), 'defender', 'a 4 against a 5');
  assert.ok(Run.useAction(run, 'rite', { id: 'borrowedStep', piece: 'p1' }));
  assert.equal(g.memo.player.scripture, 1);
  assert.equal(fight(g, 'p1', 'e0'), 'defender', 'no mutation, no scripture');
  assert.equal(fight(g, 'p0', 'e0'), 'both', 'a 4 with a mutation attacks as a 5');
  Run.playerMove(run, { pieceId: 'p0', r: 3, c: 2 });
  assert.ok(!g.memo.player.scripture, 'spent on that fight');
});

test('the Doctrine of the Open Vein: a payment of 5 or more in battle keeps a move or a Recon for a mutated soldier, once a fight', () => {
  const run = runWith(['unholyMuster', 'unholyMuster'], [['major', 4, 2, Q('gills')], ['runner', 3, 3, Object.assign(Q('gills'), dead)]], null, { lore: { openVein: 1 } });
  assert.ok(Run.riteCost(run, 'unholyMuster') >= 5);
  assert.ok(Run.useAction(run, 'rite', { id: 'unholyMuster' }));
  const kept = (run.fight.game.memo.player.bank || []).filter(b => b.src === 'openVein');
  assert.ok(kept.length >= 2 && kept.every(b => b.group === kept[0].group));
  assert.ok(kept.some(b => b.type === 'move' && b.noAttack) && kept.some(b => b.type === 'recon'));
  assert.equal(run.fight.veinOpened, 1);
  // Any payment of your own will opens it (a Raise is a spend), never a loss (a toll); 5 or more, once a fight a copy.
  const open = (kind, n, copies) => {
    const r = runWith([], [['major', 4, 2, Q('gills')]], null, { lore: { openVein: copies || 1 } });
    Run.sanityParts(r, [{ kind, src: 'test', n: -n }]);
    return ((r.fight.game.memo.player.bank) || []).filter(b => b.src === 'openVein').length;
  };
  assert.ok(open('spend', 6) > 0, 'a spend of 6');
  assert.equal(open('spend', 4), 0, 'under 5');
  assert.equal(open('toll', 6), 0, 'a toll is no payment of your own');
  const r = runWith([], [['major', 4, 2, Q('gills')]], null, { lore: { openVein: 1 } });
  Run.sanityParts(r, [{ kind: 'spend', src: 'a', n: -5 }]);
  Run.sanityParts(r, [{ kind: 'spend', src: 'b', n: -5 }]);
  assert.equal(r.fight.veinOpened, 1, 'once a fight a copy');
});

test('the Book of the Unchanged: a soldier with no mutation destroys a horror, 2 a copy back, once a fight', () => {
  const kills = lore => {
    const run = runWith([], [['major', 4, 2], ['captain', 4, 3], ['colonel', 4, 4, Q('gills')]], [['runner', 3, 2], ['sapper', 3, 3], ['seer', 0, 2]], { lore: lore ? { bookUnchanged: lore } : {} });
    const g = run.fight.game, out = [];
    let s0 = run.sanity;
    Run.playerMove(run, { pieceId: 'p0', r: 3, c: 2 });
    out.push(run.sanity - s0);
    g.turn = 'player'; g.extra.player = null; s0 = run.sanity;
    Run.playerMove(run, { pieceId: 'p1', r: 3, c: 3 });
    out.push(run.sanity - s0);
    return out;
  };
  const [plain, one, two] = [kills(0), kills(1), kills(2)];
  assert.equal(one[0] - plain[0], 2);
  assert.equal(two[0] - plain[0], 4, 'each copy adds 2');
  assert.equal(one[1], plain[1], 'once a fight');
  const g = runWith([], [['colonel', 4, 2, Q('gills')]], [['runner', 3, 2], ['seer', 0, 2]], { lore: { bookUnchanged: 1 } });
  const g0 = runWith([], [['colonel', 4, 2, Q('gills')]], [['runner', 3, 2], ['seer', 0, 2]]);
  const s1 = g.sanity, s2 = g0.sanity;
  Run.playerMove(g, { pieceId: 'p0', r: 3, c: 2 }); Run.playerMove(g0, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(g.sanity - s1, g0.sanity - s2, 'a mutated soldier earns nothing');
});

test('the Heretic’s Gospel: each master beaten, a rite draft a copy, waiting on the map', () => {
  const run = Run.newRun({ seed: 9 });
  run.lore = { hereticsGospel: 2 };
  run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id);
  assert.equal(run.fight.kind, 'boss');
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  Run.endFight(run);
  const boons = (run.boons || []).filter(b => b.src === 'hereticsGospel');
  assert.equal(boons.length, 2);
  for (const b of boons) assert.ok(b.kind === 'rite' && b.draft.length === 3 && b.draft.every(id => C.RITES[id]));
  // Claimed on the map: the rite is the player's.
  const n = run.ritebook.length;
  const i = run.boons.indexOf(boons[0]);
  const ch = Run.boonChoices(run, i);
  assert.ok(ch && ch.kind === 'rite' && ch.draft.length === 3);
  assert.ok(Run.claimBoon(run, i, { id: boons[0].draft[0] }));
  assert.equal(run.ritebook.length, n + 1);
  assert.equal(run.boons.filter(b => b.src === 'hereticsGospel').length, 1);
});

test('the Geometry of Teeth: a trap that destroys a horror keeps a free step', () => {
  const s = hand([['major', 5, 0], ['mine', 4, 2]], [['runner', 3, 2], ['seer', 0, 2]], { geometryTeeth: 1 });
  s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 2 });
  assert.ok(!Engine.byId(s, 'e0').alive);
  const kept = bank(s).filter(b => b.src === 'geometryTeeth');
  assert.equal(kept.length, 1);
  assert.ok(kept[0].free && kept[0].by === 'p1');
});

test('the Endless Verse: every third reading of the descent a rite draft, one a floor a copy; the Heretic’s Gospel drafts at a master', () => {
  const run = runWith(['borrowedStep', 'borrowedStep', 'borrowedStep', 'borrowedStep'], [['major', 4, 2]], null, { lore: { endlessVerse: 1 } });
  run.mode = 'run';
  run.fight.game.mods.player.rite = 4; Engine.fillUses(run.fight.game);
  for (let i = 0; i < 3; i++) assert.ok(Run.useAction(run, 'rite', { id: 'borrowedStep', piece: 'p0' }));
  const boons = (run.boons || []).filter(b => b.kind === 'rite');
  assert.equal(boons.length, 1);
  assert.equal(boons[0].src, 'endlessVerse');
  assert.ok(boons[0].draft.length >= 1 && boons[0].draft.every(id => C.RITES[id] && (C.RITES[id].floorMin || 1) <= run.act));
  run.verses = 6;
  Run.useAction(run, 'rite', { id: 'borrowedStep', piece: 'p0' });
  assert.equal((run.boons || []).filter(b => b.kind === 'rite').length, 1, 'once a floor');
  // The draft: the Order is offered only what it can take or inscribe.
  const order = Run.newRun({ seed: 7, start: 'order' });
  order.ritebook = ['trueName'];
  order.riteTier = { trueName: 2 };
  for (let k = 0; k < 20; k++) assert.ok(!Run.riteDraft(order, 'test', k).includes('trueName'));
});
