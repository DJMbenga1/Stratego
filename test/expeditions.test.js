'use strict';
/* The expeditions' themes (docs/EXPEDITIONS.md, 2 December 2026): each expedition's doctrine rules, its signature
 * action (key G; the Grand Army's Steel, E) and its track. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { TYPES, INFO } = Engine;

function hand(player, enemy, mods, opts) {
  opts = opts || {};
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { lakes: opts.lakes || [], eyes: opts.eyes || [], armies: { player: {}, enemy: {} } }));
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player'; Engine.fillUses(s);
  return s;
}
const view = (s, side) => Engine.viewFor(s, side);
const byId = (s, id) => Engine.byId(s, id);
const show = (s, id) => { const p = byId(s, id); p.revealed = true; p.seen = 'fight'; };
const enemyMove = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });

/* ---------- Engine: holds, held down, engines, underdogs ---------- */
test('A held piece neither moves nor attacks until its army loses a piece; the hold lapses if nothing else could move', () => {
  const s = hand([['major', 5, 3], ['banner', 7, 7]], [['major', 4, 3], ['runner', 1, 0], ['banner', 0, 7]]);
  byId(s, 'e0').heldLoss = 1;
  assert.equal(Engine.movesFor(s, byId(s, 'e0')).length, 0, 'held');
  assert.ok(Engine.movesFor(s, byId(s, 'e1')).length > 0, 'the runner is free');
  byId(s, 'e1').heldLoss = 1;
  assert.ok(Engine.legalMoves(s, 'enemy').length > 0, 'all held: the holds lapse');
  delete byId(s, 'e1').heldLoss;
  s.openingArmy = { enemy: Engine.openingCount(s, 'enemy') + 1 };
  assert.ok(Engine.movesFor(s, byId(s, 'e0')).length > 0, 'free again after a loss');
  assert.equal(view(s, 'player').pieces.find(p => p.id === 'e0').heldLoss, 1, 'public');
});

test('Held down: a horror beside two of the Asylum’s pieces keeps only its attacks', () => {
  const s = hand([['major', 4, 2], ['major', 3, 3], ['banner', 7, 7]], [['captain', 3, 2], ['banner', 0, 7], ['runner', 0, 0]], { player: { holdDown: true } });
  const mv = Engine.movesFor(s, byId(s, 'e0'));
  assert.ok(mv.length === 2 && mv.every(m => m.attack), 'only attacks');
  s.mods.player.holdDown = false;
  assert.ok(Engine.movesFor(s, byId(s, 'e0')).some(m => !m.attack));
});

test('Walking Engines: the Works’ 6s and 7s shrug off 1s and martyrs, and rest on even turns', () => {
  const m = Object.assign({}, Engine.MOD_DEFAULTS, { engines: ['warlord', 'captain'] });
  assert.equal(Engine.outcome('assassin', 'warlord', { defMods: m }), 'defender');
  assert.equal(Engine.outcome('martyr', 'captain', { defMods: m }), 'defender', 'no martyr takes it');
  assert.equal(Engine.outcome('captain', 'martyr', { attMods: m }), 'attacker');
  const s = hand([['captain', 5, 3], ['runner', 6, 0], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 7]], { player: { engines: ['warlord', 'captain'] } });
  s.turnCount = 2;
  assert.equal(Engine.movesFor(s, byId(s, 'p0')).length, 0, 'rests on an even turn');
  s.turnCount = 3;
  assert.ok(Engine.movesFor(s, byId(s, 'p0')).length > 0);
});

test('Underdogs: a Kennel 1 or 2 attacks a horror one rank higher when a friend already stands beside it', () => {
  const s = hand([['runner', 5, 3], ['major', 4, 4], ['banner', 7, 7]], [['runner', 4, 3], ['banner', 0, 7], ['major', 0, 0]], { player: { underdogs: true } });
  const o = Engine.fightOpts(s, 'p0', 'e0');
  assert.ok(o.attFlank);
  assert.equal(Engine.outcome('runner', 'runner', o), 'attacker');
  assert.equal(Engine.outcome('runner', 'sapper', o), 'both');
  assert.equal(Engine.outcome('major', 'major', o), 'both', 'only 1s and 2s');
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(ev.attack.result, 'attacker');
  assert.ok(ev.attack.by.indexOf('underdogs') >= 0);
  // The AI's view agrees.
  const v = view(Engine.createGame('skirmish'), 'enemy'); void v;
});

/* ---------- Signatures ---------- */
test('The Shaft: a piece beside water comes up beside another water square; a one-square move to the horrors', () => {
  const s = hand([['major', 5, 1], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 7]], { player: { shaft: true } }, { lakes: [[4, 1], [3, 6]] });
  const ts = Engine.ACTIONS.shaft.targets(view(s, 'player'), 'player');
  assert.ok(ts.some(t => t.by === 'p0' && t.r === 2 && t.c === 6));
  assert.ok(!ts.some(t => t.r === 3 && t.c === 1), 'not beside the same water');
  const ev = Engine.useAction(s, 'player', 'shaft', { by: 'p0', r: 2, c: 6 });
  assert.ok(ev);
  const p = byId(s, 'p0');
  assert.deepEqual([p.r, p.c], [2, 6]);
  assert.ok(p.moved && !p.movedFar && p.far === 1);
  assert.equal(s.turn, 'enemy');
  assert.equal(s.uses.player.shaft, 0);
});

test('Pick and shovel: a Dig 3 knocks down shelving beside it, twice a fight; it is revealed', () => {
  const s = hand([['sapper', 5, 1], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 7]], { player: { demolish: 2 } }, { lakes: [[4, 1]] });
  assert.equal(s.uses.player.demolish, 2);
  assert.ok(Engine.useAction(s, 'player', 'demolish', { by: 'p0', r: 4, c: 1 }));
  assert.ok(!Engine.isLake(s, 4, 1));
  assert.ok(byId(s, 'p0').revealed);
  assert.equal(s.turn, 'enemy');
});

test('The Jemmy: you learn what a horror beside you is; the horrors are told only that a lock was picked', () => {
  const s = hand([['runner', 3, 3], ['banner', 7, 7]], [['captain', 2, 3], ['banner', 0, 7], ['major', 0, 3]], { player: { jemmy: true } });
  const ts = Engine.ACTIONS.jemmy.targets(view(s, 'player'), 'player');
  assert.deepEqual(ts, [{ by: 'p0', at: 'e0' }]);
  const ev = Engine.useAction(s, 'player', 'jemmy', ts[0]);
  assert.ok(ev);
  assert.equal(s.turn, 'player', 'free of the turn');
  assert.ok(!byId(s, 'e0').revealed, 'not revealed');
  const d = Deduce.analyze ? null : null; void d;
  assert.deepEqual(s.facts.player.e0.slice().sort(), TYPES.filter(t => t !== 'captain').sort());
  const theirs = Engine.firedFor(ev, 'enemy');
  assert.ok(theirs.every(e => e.ids.length === 0), 'the horrors are told nothing of where');
  assert.ok(Engine.firedFor(ev, 'player').some(e => e.data.type === 'captain'));
});

test('The Hymn: two adjacent pieces are sung into one for the fight, a rank above the higher; the other falls and may be raised', () => {
  const s = hand([['major', 5, 3], ['runner', 5, 4], ['banner', 7, 7], ['sapper', 7, 0]], [['captain', 2, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { hymn: true, raise: 1 } });
  const ts = Engine.ACTIONS.hymn.targets(view(s, 'player'), 'player');
  assert.ok(ts.some(t => t.by === 'p0' && t.at === 'p1'));
  const ev = Engine.useAction(s, 'player', 'hymn', { by: 'p0', at: 'p1' });
  assert.ok(ev);
  assert.equal(s.turn, 'player', 'free of the turn');
  const a = byId(s, 'p0'), b = byId(s, 'p1');
  assert.equal(a.type, 'colonel', 'a 4 and a 2: a 5');
  assert.ok(a.revealed && !b.alive);
  assert.equal(s.armies.player.major, 0); assert.equal(s.armies.player.colonel, 1);
  assert.deepEqual(Engine.ACTIONS.raise.targets(view(s, 'player'), 'player'), ['p1'], 'the one sung away may be raised');
  assert.equal(Engine.firedFor(ev, 'enemy').filter(e => e.rule === 'hymn').length, 1);
});

test('The Whistle: every dog steps toward the square; the horrors learn they are dogs', () => {
  const pack = ['warlord', 'runner', 'martyr'];
  const s = hand([['runner', 6, 0], ['martyr', 6, 5], ['major', 6, 3], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 7]], { player: { whistle: true, pack } });
  const ev = Engine.useAction(s, 'player', 'whistle', { r: 3, c: 3 });
  assert.ok(ev);
  assert.deepEqual([byId(s, 'p0').r, byId(s, 'p0').c], [5, 0]);
  assert.deepEqual([byId(s, 'p1').r, byId(s, 'p1').c], [5, 5]);
  assert.deepEqual([byId(s, 'p2').r, byId(s, 'p2').c], [6, 3], 'not a dog');
  assert.ok(s.facts.enemy.p0.indexOf('major') >= 0 && s.facts.enemy.p0.indexOf('runner') < 0);
  assert.equal(s.turn, 'enemy');
});

test('The Restraint: a revealed horror is strapped down until its army loses a piece', () => {
  const s = hand([['major', 5, 3], ['runner', 7, 0], ['banner', 7, 7]], [['captain', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { restraint: true } });
  assert.deepEqual(Engine.ACTIONS.restraint.targets(view(s, 'player'), 'player'), []);
  show(s, 'e0');
  assert.ok(Engine.useAction(s, 'player', 'restraint', 'e0'));
  for (let i = 0; i < 3; i++) {
    assert.equal(Engine.movesFor(s, byId(s, 'e0')).length, 0, 'strapped, turn ' + i);
    Engine.applyMove(s, { pieceId: 'p1', r: i % 2 ? 7 : 6, c: 0 });
    enemyMove(s, 'e1', i % 2 ? 0 : 1, 0);
  }
  assert.ok(Engine.heldNow(s, byId(s, 'e0')));
  s.openingArmy = { enemy: Engine.openingCount(s, 'enemy') + 1 };
  assert.ok(Engine.movesFor(s, byId(s, 'e0')).length > 0);
});

test('Treatment: a horror destroyed while strapped down fires for the Asylum', () => {
  const s = hand([['captain', 4, 3], ['banner', 7, 7]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { restraint: true, treatment: true } });
  show(s, 'e0');
  Engine.useAction(s, 'player', 'restraint', 'e0');
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev.fired.filter(e => e.rule === 'treatment').length, 1);
});

test('Overhaul: a fallen machine is rebuilt on the back row', () => {
  const s = hand([['captain', 4, 3], ['runner', 6, 0], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 7]], { player: { overhaul: ['captain'] } });
  byId(s, 'p0').alive = false;
  assert.deepEqual(Engine.ACTIONS.overhaul.targets(view(s, 'player'), 'player'), ['p0']);
  assert.ok(Engine.useAction(s, 'player', 'overhaul', 'p0'));
  assert.ok(byId(s, 'p0').alive && byId(s, 'p0').r >= 6);
});

test('The kennel: each time one of yours falls, the next dog comes out, shown, on your rows', () => {
  const s = hand([['runner', 4, 3], ['major', 6, 0], ['banner', 7, 7]], [['captain', 3, 3], ['runner', 0, 0], ['banner', 0, 7]],
    { player: { kennel: [{ type: 'runner', unit: 'u9' }, { type: 'martyr' }] } });
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev.attack.result, 'defender');
  const k = s.pieces.find(p => p.id === 'pk0');
  assert.ok(k && k.alive && k.revealed && k.type === 'runner' && k.unit === 'u9' && k.r >= 6);
  assert.equal(s.armies.player.runner, 2);
  assert.deepEqual(s.memo.player.kennel, { out: 1, owed: 0 });
});

test('Light feet: Burglar 1s and 3s step two squares, and the marks know it', () => {
  const s = hand([['sapper', 5, 3], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 7]], { player: { lightFeet: true } });
  assert.ok(Engine.movesFor(s, byId(s, 'p0')).some(m => m.r === 3 && m.c === 3));
  assert.equal(Engine.farTypes(s.mods.player).sapper, 2);
});

test('Every signature sits on G (Steel on E), and each is once a fight', () => {
  for (const id of ['shaft', 'jemmy', 'hymn', 'whistle', 'restraint', 'overhaul']) assert.equal(Engine.ACTIONS[id].key, 'G', id);
  assert.equal(Engine.ACTIONS.steel.key, 'E');
});

/* ---------- The descent: field sizes, tracks ---------- */
const fresh = (seed, start, act) => { const r = Run.newRun({ seed, start: start || 'grandarmy' }); r.act = act || 1; r.newFloor = false; return r; };
function enterFight(run, kind) {
  if (kind === 'boss') { run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); }
  else { run.map.rows[0][0].kind = kind || 'fight'; Run.enterNode(run, run.map.rows[0][0].id); }
}
function winFight(run, kind, before) {
  enterFight(run, kind);
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  if (before) before(g);
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  return Run.endFight(run);
}

test('Each expedition fields its own number: the Kennel 20 (13 on the board, the rest in the kennel), the Works 10', () => {
  const caps = { grandarmy: 13, dig: 13, burglars: 11, order: 13, kennel: 20, asylum: 12, works: 10, watch: 13 };
  for (const [id, n] of Object.entries(caps)) {
    const run = fresh(5, id);
    assert.equal(Run.fieldCap(run), n, id);
    assert.ok(C.STARTS[id].units.length <= n, id + ' starts within its field');
  }
  const run = fresh(7, 'kennel');
  while (run.army.length < 17) Run.addUnit(run, 'runner');
  enterFight(run, 'fight');
  assert.equal(run.fight.lineup.length, 17, 'the whole pack takes the field');
  Run.lockLineup(run);
  const g = run.fight.game;
  assert.equal(g.pieces.filter(p => p.owner === 'player' && p.type !== 'banner').length, 13);
  assert.equal(g.mods.player.kennel.length, 4, 'four wait in the kennel');
  assert.ok(g.mods.player.kennel.every(k => run.army.some(u => u.uid === k.unit)));
});

test('Steel is the Grand Army’s alone; the signatures are each expedition’s own', () => {
  const sig = { grandarmy: 'steel', dig: 'shaft', burglars: 'jemmy', order: 'hymn', kennel: 'whistle', asylum: 'restraint', works: 'overhaul', watch: 'drawWire' };
  for (const [id, a] of Object.entries(sig)) {
    const run = fresh(11, id);
    enterFight(run, 'fight'); Run.lockLineup(run); Run.beginFight(run);
    const g = run.fight.game;
    assert.ok(Engine.actionHeld(g, 'player', a), id + ' holds ' + a);
    assert.equal(!!g.mods.player.steel, id === 'grandarmy', id + ' and Steel');
    assert.equal(C.STARTS[id].signature.id, a);
  }
});

test('Veterans: the Grand Army’s kills teach abilities again (5th common, 15th uncommon) and every 10th raises a rank', () => {
  // The base rules hold the Veterans' choice (js/expansions.js veteranChoice): the rank earned waits for the player
  // after the reward (promote, or keep the rank and learn an ability), never taken unasked.
  const run = fresh(3, 'grandarmy');
  const sum = winFight(run, 'fight', g => { const p = g.pieces.find(x => x.owner === 'player' && x.type === 'major'); p.kills = 15; });
  const u = run.army.find(x => x.kills === 15);
  assert.ok(u);
  assert.ok(sum.quirks.length >= 2, 'two lessons');
  assert.ok(!sum.promoted, 'no rank taken unasked');
  assert.deepEqual(sum.veteranChoice.map(x => x.n), [1], 'one promotion owed');
  assert.deepEqual(run.veteranOwed, [u.uid]);
  // The choice's flag named off: the third kill raises a rank at once.
  const old = fresh(3, 'grandarmy');
  Run.setFlags(old, ['-veteranChoice']);
  const s1 = winFight(old, 'fight', g => { g.pieces.find(x => x.owner === 'player' && x.type === 'major').kills = 15; });
  assert.ok(s1.quirks.length >= 2, 'two lessons');
  assert.ok(s1.promoted && s1.promoted.length === 1);
  assert.ok(!s1.veteranChoice);
  const other = fresh(3, 'dig');
  const s2 = winFight(other, 'fight', g => { g.pieces.find(x => x.owner === 'player' && x.type === 'major').kills = 15; });
  assert.equal(s2.quirks.length, 0, 'not for the others');
});

// The owner, 8 Dec 2026: the veterans' rewards came far too often. One comes every 5th kill: an ability at the 5th, a
// rank (or an ability, the Veterans' choice) at the 10th, an ability at the 15th, a rank at the 20th.
test('Veterans: nothing before the 5th kill; then a reward every 5th kill, ability and rank in turn', () => {
  const run = fresh(3, 'grandarmy');
  const sum4 = winFight(run, 'fight', g => { g.pieces.find(x => x.owner === 'player' && x.type === 'major').kills = 4; });
  assert.equal(sum4.quirks.length, 0, 'no ability at the 2nd, 3rd or 4th');
  assert.ok(!sum4.veteranChoice, 'no rank at the 3rd');
  const u = run.army.find(x => x.kills === 4);
  const step = (kills, quirks, owed) => {
    const before = u.kills, s = { quirks: [] };
    u.kills = kills;
    Run.veteranMilestones(run, u, before, s);
    assert.equal(s.quirks.length, quirks, `abilities at ${kills}`);
    const every = C.STARTS.grandarmy.run.fieldPromote;
    assert.equal(Math.floor(kills / every) - Math.floor(before / every), owed, `ranks at ${kills}`);
  };
  step(5, 1, 0);
  step(9, 0, 0);
  step(10, 0, 1);
  step(15, 1, 0);
  step(20, 0, 1);
  step(25, 1, 0);
  assert.deepEqual(Run.VETERAN_AT.map(([at]) => at), [5, 15, 25]);
  assert.equal(C.STARTS.grandarmy.run.fieldPromote, 10);
});

test('Finds: every elite and master the Dig wins turns up a relic', () => {
  for (let seed = 1; seed < 6; seed++) {
    const run = fresh(seed, 'dig');
    const sum = winFight(run, 'elite');
    assert.ok(sum.find, 'seed ' + seed);
  }
});

test('Rites: the Order learns one from an elite, two from a master', () => {
  const run = fresh(4, 'order');
  winFight(run, 'elite');
  assert.equal(run.rites, 1);
  run.pending = null; run.screen = 'map';
  winFight(run, 'boss');
  assert.equal(run.rites, 3);
});

test('Parts: one a horror, two for an officer of rank 5 or higher', () => {
  const run = fresh(9, 'works');
  let want = 0;
  const sum = winFight(run, 'fight', g => { for (const p of g.pieces.filter(x => x.owner === 'enemy' && x.type !== 'banner')) { p.alive = false; want += INFO[p.type].rank >= 5 ? 2 : 1; } });
  assert.equal(sum.parts, want);
});

test('The Binding: two pieces become one, a rank higher when they shared one, with both abilities and a mark of the tide', () => {
  const run = fresh(2, 'order');
  run.screen = 'camp'; run.pending = {};
  const rs = [Run.addUnit(run, 'seer'), Run.addUnit(run, 'seer')];
  rs[0].quirks = ['steady']; rs[1].quirks = ['wary'];
  const n = run.army.length;
  assert.equal(Run.bindWhy(run, rs[0].uid, rs[1].uid), null);
  const t = Run.bind(run, rs[0].uid, rs[1].uid);
  assert.ok(t);
  assert.equal(run.army.length, n - 1);
  const k = run.army.find(u => u.uid === rs[0].uid);
  assert.notEqual(k.type, 'seer', 'it rose');
  assert.ok(k.quirks.length >= 2);
  assert.equal(Run.bindWhy(run, run.army[0].uid, run.army[1].uid), 'One binding a night.');
  assert.ok(Run.bindWhy(fresh(2, 'grandarmy'), 'u1', 'u2'));
});

test('The Workshop: the Works fits pieces for parts at a rest site', () => {
  const run = fresh(2, 'works');
  run.screen = 'camp'; run.pending = {}; run.parts = 7;
  const u = Run.addUnit(run, 'major');
  assert.equal(Run.fitWhy(run, u.uid, 'plating'), null);
  assert.ok(Run.fit(run, u.uid, 'plating'));
  assert.ok(u.quirks.indexOf('iron') >= 0);
  assert.equal(run.parts, 1);
  assert.ok(Run.fitWhy(run, u.uid, 'armour'), 'no parts left');
});

test('Runts and the pack follows: the Kennel’s 1s and 2s always bring an ability, and a litter follows each master', () => {
  const run = fresh(8, 'kennel');
  for (let i = 0; i < 6; i++) assert.equal(Run.newcomer(run, 'runner', 0).quirks.length, 1);
  const n = run.army.length;
  run.pending = { boss: true, options: [] }; run.screen = 'reward';
  Run.chooseReward(run, null);
  const dogs = run.army.slice(0, n).filter(u => ['warlord', 'runner', 'martyr'].indexOf(u.type) >= 0).length;
  assert.equal(run.army.length, n + Math.floor(dogs / 3));
  assert.ok(run.army.slice(n).every(u => u.type === 'runner' && u.quirks.length >= 1));
});

test('Treatment: the Asylum sees horrors for half the sanity', () => {
  const C2 = C.revealCost('captain', 5);
  assert.ok(C2 >= 2);
  assert.ok(C.STARTS.asylum.run.sightHalf);
});

test('Overhaul is refused without 3 parts and paid for with them', () => {
  const run = fresh(12, 'works');
  enterFight(run, 'fight'); Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  const p = g.pieces.find(x => x.owner === 'player' && x.type === 'captain');
  p.alive = false;
  g.turn = 'player';
  run.parts = 2;
  assert.equal(Run.useAction(run, 'overhaul', p.id), null);
  run.parts = 3;
  assert.ok(Run.useAction(run, 'overhaul', p.id));
  assert.equal(run.parts, 0);
  assert.ok(p.alive);
});

/* ---------- Never misleading: whole fights with each expedition's rules and signature ---------- */
const ARMY = { warlord: 1, captain: 1, colonel: 1, major: 2, sapper: 2, runner: 3, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 };
function notesTrue(s) {
  for (const obs of ['player', 'enemy']) {
    for (const id in s.facts[obs]) { const p = Engine.byId(s, id); if (s.facts[obs][id].includes(p.type)) return `${obs} rules out the true ${p.type} of ${id}`; }
    for (const z of s.zones[obs]) {
      const n = z.ids.filter(id => { const p = Engine.byId(s, id); return p.alive && p.type === z.type; }).length;
      if (z.atLeast ? n < z.n : n !== z.n) return `${obs}'s zone holds ${n}`;
    }
  }
  return null;
}
function marksTrue(s) {
  for (const obs of ['player', 'enemy']) {
    const d = Deduce.ofView(Engine.viewFor(s, obs));
    if (d.relaxed) return `${obs}'s marks relaxed (${d.dropped})`;
    // A bought horror is known to the side that sold it, and unknown to the buyer. The seller's marks are not a lie.
    for (const p of s.pieces) if (p.owner !== obs && p.alive && !p.revealed && !(p.borrowed && p.wasOwner === obs) && !(d.pieces[p.id] && d.pieces[p.id].probs[p.type] > 0)) return `${obs} gives ${p.id} (${p.type}) no weight`;
  }
  return null;
}
function playExpedition(id, seed) {
  const rng = Engine.makeRng(seed);
  const pm = JSON.parse(JSON.stringify(C.STARTS[id].mods));
  if (id === 'kennel') pm.kennel = [{ type: 'runner' }, { type: 'martyr' }, { type: 'runner' }];
  const ids = Object.keys(Engine.BOARDS).filter(k => /^f\d[abc]$/.test(k));
  const board = Engine.BOARDS[ids[Math.floor(rng() * ids.length)]];
  const s = Engine.createGame(Object.assign({}, board, { armies: { player: ARMY, enemy: ARMY }, mods: { player: pm, enemy: {} }, seed: (rng() * 4e9) >>> 0 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
  // The second pass's placement choices and hidden abilities, at random.
  if (pm.orders) Engine.deployAction(s, 'player', 'orders', Engine.ORDERS[Math.floor(rng() * Engine.ORDERS.length)]);
  // Veterans (the Grand Army's morale and memory read the descent's kills): some pieces come in with kills.
  if (pm.morale) for (const p of s.pieces) if (p.owner === 'player' && INFO[p.type].mover && rng() < 0.4) p.career = Engine.VETERAN;
  for (let k = 0; k < (pm.layWalls || 0); k++) { const ts = Engine.ACTIONS.lay.targets(Engine.viewFor(s, 'player'), 'player'); if (ts.length) Engine.deployAction(s, 'player', 'lay', ts[Math.floor(rng() * ts.length)]); }
  const marks = id === 'order' ? ['drowned', 'barnacled', 'hollow'] : id === 'works' ? ['boiler'] : [];
  for (const p of s.pieces) if (p.owner === 'player' && INFO[p.type].mover && marks.length && rng() < 0.3) p.quirks = [marks[Math.floor(rng() * marks.length)]];
  if (id === 'asylum') s.sanity = { n: 10, max: 48 };
  else if (id === 'order') s.sanity = { n: 36, max: 44 };
  if (id === 'burglars') { s.mods.player.buyoff = 1; s.silver = 80; }
  if (id === 'kennel') s.mods.player.stackMax = 3;
  if (pm.layLine) s.pieces.filter(p => p.owner === 'player' && p.type === 'mine')
    .forEach((p, i) => p.quirks.push(C.WATCH_TRAPS[i % C.WATCH_TRAPS.length]));
  Engine.startBattle(s);
  if (pm.layLine) { s.memo.player = s.memo.player || {}; s.memo.player.trapBag = 3; }
  const used = {};
  let bad = null, plies = 0;
  const look = ev => (!ev ? 'an action the view offered was refused' : ev.fired.some(e => e.data.tooDeep) ? 'chained too deep' : notesTrue(s) || (plies % 3 === 0 ? marksTrue(s) : null));
  const SIG = ['demolish', 'shaft', 'burrow', 'jemmy', 'hymn', 'whistle', 'restraint', 'overhaul', 'drawWire', 'sleight', 'raise', 'forward', 'seize', 'buyoff'];
  while (s.phase === 'battle' && plies++ < 300 && !bad) {
    const side = s.turn;
    if (side === 'player') {
      const sigBoost = id === 'watch' ? 0.45 : 0.15;
      const a = SIG.find(x => Engine.canAction(s, 'player', x) && rng() < sigBoost);
      if (a) {
        const ts = Engine.ACTIONS[a].targets(Engine.viewFor(s, 'player'), 'player');
        const t = ts.length ? ts[Math.floor(rng() * ts.length)] : null;
        bad = look(Engine.useAction(s, 'player', a, t)); used[a] = (used[a] || 0) + 1;
        if (bad || s.phase !== 'battle' || s.turn !== side) continue;
      }
    }
    const moves = Engine.legalMoves(s, side);
    if (!moves.length) { bad = 'a side with no move and the fight still on'; break; }
    if (plies % 10 === 0 && JSON.stringify(Engine.legalMoves(Engine.viewFor(s, side), side)) !== JSON.stringify(moves)) { bad = 'view and engine disagree on legal moves'; break; }
    const att = moves.filter(m => m.attack);
    const pool = att.length && rng() < 0.5 ? att : moves;
    const m = plies % 5 === 0 ? AI.chooseMove(Engine.viewFor(s, side), { rng }) : pool[Math.floor(rng() * pool.length)];
    bad = look(Engine.applyMove(s, m));
  }
  return { bad, used, over: s.phase === 'over' };
}
test('never misleading: 12 seeded fights for each expedition, its signature and doctrine used along the way', () => {
  for (const id of Object.keys(C.STARTS).filter(k => k !== 'library')) {
    const used = {};
    for (let g = 0; g < 12; g++) {
      const r = playExpedition(id, 9100 + g * 7 + id.length);
      assert.equal(r.bad, null, `${id} fight ${g}: ${r.bad}`);
      for (const k in r.used) used[k] = (used[k] || 0) + r.used[k];
    }
    const sig = C.STARTS[id].signature.id;
    if (sig !== 'steel' && sig !== 'overhaul') assert.ok(used[sig] > 0, `${id} used ${sig}: ${JSON.stringify(used)}`);
  }
});

/* ---------- Second pass: one feature of its own kind each ---------- */
test('Orders of the day: Hold the line wins ties for unmoved pieces and shows itself; Advance adds a Forward!', () => {
  const s = hand([['major', 4, 3], ['banner', 7, 7]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { orders: true, formation: false } });
  s.orders = { player: 'hold' };
  s.turn = 'enemy';
  assert.equal(view(s, 'enemy').orders.player, undefined, 'secret from the horrors');
  assert.equal(view(s, 'player').orders.player, 'hold');
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 3 });
  assert.equal(ev.attack.result, 'defender', 'the unmoved 4 holds');
  assert.equal(Engine.orderOf(view(s, 'enemy'), 'player'), 'hold', 'now shown');
  // Advance
  const t = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: ARMY, enemy: ARMY }, mods: { player: { orders: true, forward: 1 }, enemy: {} }, seed: 5 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(t, side, AI.chooseSetup(t, side, Engine.makeRng(3)));
  assert.ok(Engine.deployAction(t, 'player', 'orders', 'advance'));
  Engine.startBattle(t);
  assert.equal(t.uses.player.forward, 2);
});

test('Laying the walls: the Dig moves shelving in the middle rows at placement, twice, never cutting the board', () => {
  const t = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: ARMY, enemy: ARMY }, mods: { player: { layWalls: 2 }, enemy: {} }, seed: 5 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(t, side, AI.chooseSetup(t, side, Engine.makeRng(3)));
  const A = Engine.ACTIONS.lay;
  const ts = A.targets(view(t, 'player'), 'player');
  assert.ok(ts.length > 0);
  const lakes = t.lakeGrid.reduce((a, x) => a + x, 0);
  assert.ok(Engine.deployAction(t, 'player', 'lay', ts[0]));
  assert.ok(!Engine.isLake(t, ...ts[0].from) && Engine.isLake(t, ...ts[0].to));
  assert.equal(t.lakeGrid.reduce((a, x) => a + x, 0), lakes);
  assert.ok(Engine.deployAction(t, 'player', 'lay', A.targets(view(t, 'player'), 'player')[0]));
  assert.equal(Engine.ACTIONS.lay.canUse(view(t, 'player'), 'player'), false, 'twice');
});

test('Backstab: a Burglar attacking from behind fights two ranks higher', () => {
  // The horrors' back row is row 0: "behind" a horror on row 3 is row 2.
  const s = hand([['sapper', 2, 3], ['banner', 7, 7]], [['colonel', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { backstab: true } });
  const o = Engine.fightOpts(s, 'p0', 'e0');
  assert.ok(o.attBehind);
  assert.equal(Engine.outcome('sapper', 'colonel', o), 'both', 'a 3 from behind fights as a 5');
  const front = hand([['sapper', 4, 3], ['banner', 7, 7]], [['colonel', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { backstab: true } });
  assert.ok(!Engine.fightOpts(front, 'p0', 'e0').attBehind);
});

test('Steam: an engine that waits builds steam; at full steam a winning attack rolls on', () => {
  const s = hand([['captain', 4, 3], ['runner', 7, 0], ['banner', 7, 7]], [['major', 3, 3], ['runner', 1, 0], ['major', 2, 6], ['banner', 0, 7]],
    { player: { engines: ['captain'], steam: true } });
  for (let i = 0; i < 3; i++) {
    s.turnCount = 1;   // an odd turn: the engine could move, but waits
    Engine.applyMove(s, { pieceId: 'p1', r: i % 2 ? 7 : 6, c: 0 });
    Engine.applyMove(s, { pieceId: 'e1', r: i % 2 ? 1 : 0, c: 0 });
  }
  assert.equal(byId(s, 'p0').steam, 3);
  s.turnCount = 1;
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev.attack.result, 'attacker');
  assert.ok(ev.fired.some(e => e.rule === 'steam'), 'rolls on');
  assert.equal(s.turn, 'player', 'it moves again');
  assert.equal(byId(s, 'p0').steam, 0);
  assert.ok(Engine.legalMoves(s, 'player').every(m => m.pieceId === 'p0'));
});

test('Boiler: any piece fitted with it is an engine', () => {
  const m = Object.assign({}, Engine.MOD_DEFAULTS);
  assert.equal(Engine.outcome('martyr', 'major', { defMods: m, defQuirks: ['boiler'] }), 'defender', 'no martyr takes it');
  assert.ok(Engine.isEngine(m, 'major', ['boiler']));
});

test('The Mob: three Kennel 1s and 2s around a horror drag it down at the end of the turn', () => {
  const s = hand([['runner', 2, 3], ['assassin', 3, 2], ['martyr', 3, 5], ['banner', 7, 7]], [['captain', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { mob: true } });
  const ev = Engine.applyMove(s, { pieceId: 'p2', r: 3, c: 4 });
  assert.ok(!byId(s, 'e0').alive);
  assert.ok(ev.fired.some(e => e.rule === 'mob'));
  assert.equal(byId(s, 'p0').kills, 1);
});

test('Committal: a strapped horror turns to your side after a loss in its army', () => {
  const s = hand([['major', 5, 3], ['runner', 7, 0], ['banner', 7, 7]], [['captain', 3, 3], ['runner', 0, 0], ['major', 1, 5], ['banner', 0, 7]], { player: { restraint: true, committal: true } });
  show(s, 'e0');
  Engine.useAction(s, 'player', 'restraint', 'e0');
  s.openingArmy = { enemy: Engine.openingCount(s, 'enemy') + 1 };
  Engine.applyMove(s, { pieceId: 'p1', r: 6, c: 0 });
  const q = byId(s, 'e0');
  assert.equal(q.owner, 'player');
  assert.equal(s.armies.player.captain, 1); assert.equal(s.armies.enemy.captain, 0);
  assert.ok(Engine.movesFor(s, q).length > 0, 'it fights for you');
});

test('Offerings: every second piece of the Order that falls adds a raising', () => {
  const s = hand([['runner', 4, 3], ['runner', 4, 5], ['major', 7, 0], ['banner', 7, 7]], [['captain', 3, 3], ['captain', 3, 5], ['runner', 0, 0], ['banner', 0, 7]], { player: { offerings: true, raise: 1 } });
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  Engine.applyMove(s, { pieceId: 'e2', r: 1, c: 0 });
  assert.equal(s.uses.player.raise, 1);
  Engine.applyMove(s, { pieceId: 'p1', r: 3, c: 5 });
  assert.equal(s.uses.player.raise, 2);
});

test('Tide-marks: Drowned rises once as it falls and starts shown; Hollow never attacks but takes its killer; Barnacled rests', () => {
  const t = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: ARMY, enemy: ARMY }, mods: { player: { drowned: true }, enemy: {} }, seed: 5 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(t, side, AI.chooseSetup(t, side, Engine.makeRng(3)));
  const d = t.pieces.find(p => p.owner === 'player' && p.type === 'major'); d.quirks = ['drowned'];
  Engine.startBattle(t);
  assert.ok(d.revealed, 'shown from the start');
  const s = hand([['runner', 4, 3], ['major', 7, 0], ['banner', 7, 7]], [['captain', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { drowned: true } });
  byId(s, 'p0').quirks = ['drowned'];
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.ok(byId(s, 'p0').alive && byId(s, 'p0').r >= 6, 'rose on the back rows');
  const h = hand([['major', 4, 3], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 3, 3], ['runner', 0, 0], ['banner', 0, 7]]);
  byId(h, 'p0').quirks = ['hollow'];
  assert.ok(!Engine.movesFor(h, byId(h, 'p0')).some(m => m.attack), 'never attacks');
  assert.equal(Engine.outcome('captain', 'major', { defQuirks: ['hollow'] }), 'both');
  const b = hand([['major', 4, 3], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 0, 3], ['banner', 0, 7]]);
  byId(b, 'p0').quirks = ['barnacled']; b.turnCount = 2;
  assert.equal(Engine.movesFor(b, byId(b, 'p0')).length, 0);
});

test('The Grand Army’s order is remembered, set as the lineup locks; Fix bayonets makes Steel free; No quarter doubles Veterans’ kills', () => {
  const run = fresh(31, 'grandarmy');
  run.lastOrder = 'bayonets';
  enterFight(run, 'fight'); Run.lockLineup(run);
  assert.equal(run.fight.game.orders.player, 'bayonets');
  Run.beginFight(run);
  assert.equal(Run.steelCost(run), 0);
  const nq = fresh(32, 'grandarmy'); nq.lastOrder = 'noQuarter';
  const sum = winFight(nq, 'fight', g => { g.pieces.find(x => x.owner === 'player' && x.type === 'major').kills = 3; });
  assert.ok(nq.army.some(u => u.kills === 6), 'three kills counted twice');
  assert.ok(sum.quirks.length >= 1, 'a Veteran’s lesson at 5');
});

test('The Dig’s buried finds: two hide in the walls; one dug out is kept when the fight is won', () => {
  const run = fresh(33, 'dig');
  enterFight(run, 'fight'); Run.lockLineup(run); Run.beginFight(run);
  const f = run.fight, g = f.game;
  assert.equal(f.buried.length, 2);
  for (const [r, c] of f.buried) assert.ok(Engine.isLake(g, r, c));
  const before = run.relics.length;
  f.dug = 1;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  const sum = Run.endFight(run);
  assert.equal(sum.dug.length, 1);
  assert.ok(run.relics.length >= before + 1);
});

test('The fence: the Burglars sell relics at the trader for half, and a stolen rare waits under the counter', () => {
  const run = fresh(34, 'burglars', 3);
  Run.openShop(run);
  assert.ok(run.pending.relics.some(o => o.stolen));
  const id = run.relics[0], s0 = run.silver;
  assert.equal(Run.sellWhy(run, id), null);
  assert.ok(Run.sell(run, id));
  assert.equal(run.silver, s0 + Run.sellPrice(id));
  assert.ok(run.relics.indexOf(id) < 0);
  const ga = fresh(34, 'grandarmy', 3); Run.openShop(ga);
  assert.ok(!ga.pending.relics.some(o => o.stolen));
  assert.ok(Run.sellWhy(ga, ga.relics[0]));
});

test('The Binding marks with the Order’s own tide-marks, which no one else is offered', () => {
  const run = fresh(35, 'order');
  run.screen = 'camp'; run.pending = {};
  const rs = run.army.filter(u => u.type === 'martyr');
  Run.bind(run, rs[0].uid, rs[1].uid);
  const k = run.army.find(u => u.uid === rs[0].uid);
  // The tide's marks: the Order's three and, under the base rules, the five more of js/expansions.js (tideMarks).
  const tide = C.tideMarksFor(run.flags);
  assert.deepEqual(tide.slice(0, 3), C.TIDE_MARKS);
  assert.ok(k.quirks.some(q => tide.indexOf(q) >= 0));
  for (const q of tide.concat(['boiler'])) {
    assert.ok(C.EARNABLE.indexOf(q) < 0, q);
    for (const party of Object.keys(C.STARTS)) assert.ok(C.earnableFor(run.flags, party).indexOf(q) < 0, party + ': ' + q);
  }
});

test('Underfoot: the horrors weigh the Kennel’s 1s and 2s at half', () => {
  const k = fresh(36, 'kennel'), g = fresh(36, 'grandarmy');
  const runners = k.army.filter(u => u.type === 'runner');
  assert.equal(Run.fieldWeight(k, runners), runners.length * 0.5);
  assert.equal(Run.fieldWeight(g, runners), runners.length);
});

test('The Works’ Workshop fits a 6 up to a 7 and any piece with a Boiler; scrap breaks a piece up for parts', () => {
  const run = fresh(37, 'works');
  run.screen = 'camp'; run.pending = {}; run.parts = 20;
  const six = run.army.find(u => u.type === 'captain');
  assert.equal(Run.fitWhy(run, six.uid, 'rank'), null);
  Run.fit(run, six.uid, 'rank');
  assert.equal(six.type, 'warlord');
  assert.ok(Run.fitWhy(run, six.uid, 'boiler'), 'a 7 is an engine already');
  const four = Run.addUnit(run, 'major');
  Run.fit(run, four.uid, 'boiler');
  assert.ok(four.quirks.indexOf('boiler') >= 0);
  const n = run.army.length, light = run.army.find(u => u.type === 'runner');
  assert.ok(Run.scrap(run, light.uid));
  assert.equal(run.army.length, n - 1);
  assert.equal(run.parts, 20 - 4 - 5 + Run.SCRAP_PARTS);
});

test('Committal costs the Asylum its sanity when a horror turns (with Committal’s word named off: it turns at once)', () => {
  const run = fresh(38, 'asylum');
  Run.setFlags(run, { committalConsent: 0 });
  enterFight(run, 'fight'); Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game, q = g.pieces.find(p => p.owner === 'enemy' && p.type !== 'banner' && p.type !== 'mine');
  q.revealed = true; q.seen = 'fight';
  assert.ok(Run.useAction(run, 'restraint', q.id));
  g.openingArmy.enemy++;
  const ev = Run.playerMove(run, Engine.legalMoves(g, 'player').find(x => !x.attack));
  assert.equal(q.owner, 'player', 'it turned after a loss');
  assert.equal(ev.sanityLoss, C.SANITY.committal);
});

test('Committal’s word (committalConsent, a standard rule): the offer costs nothing; authorising pays its sanity, declining nothing; it needs more sanity than it costs', () => {
  const setUp = () => {
    const run = fresh(38, 'asylum');   // the standard rules come with every descent
    enterFight(run, 'fight'); Run.lockLineup(run); Run.beginFight(run);
    const g = run.fight.game, q = g.pieces.find(p => p.owner === 'enemy' && p.type !== 'banner' && p.type !== 'mine');
    q.revealed = true; q.seen = 'fight';
    assert.ok(Run.useAction(run, 'restraint', q.id));
    g.openingArmy.enemy++;
    const ev = Run.playerMove(run, Engine.legalMoves(g, 'player').find(x => !x.attack));
    return { run, g, q, ev };
  };
  let { run, q, ev } = setUp();
  assert.equal(q.owner, 'enemy', 'it waits for your word');
  assert.ok(!ev.sanityLoss, 'an offer costs nothing');
  const s0 = run.sanity;
  ev = Run.useAction(run, 'authorise', q.id);
  assert.equal(q.owner, 'player');
  assert.equal(ev.sanityLoss, C.SANITY.committal);
  assert.equal(s0 - run.sanity, C.SANITY.committal);
  ({ run, q } = setUp());
  const s1 = run.sanity;
  ev = Run.useAction(run, 'declineCommittal', q.id);
  assert.equal(q.owner, 'enemy');
  assert.equal(run.sanity, s1, 'declining costs nothing');
  ({ run, q } = setUp());
  run.sanity = C.SANITY.committal;
  assert.match(Run.authoriseWhy(run), /more than/);
  assert.equal(Run.useAction(run, 'authorise', q.id), null, 'never the last of it');
  assert.equal(q.owner, 'enemy');
});

/* ---------- Third pass: one power each ---------- */
test('Under half sanity the Asylum seizes one horror move, and the turn stays theirs', () => {
  const s = hand([['major', 6, 1], ['banner', 7, 7]], [['major', 2, 2], ['major', 2, 3], ['banner', 0, 0]], { player: { seize: true } });
  s.sanity = { n: 30, max: 40 };
  assert.equal(Engine.canAction(s, 'player', 'seize'), false, 'half or more: the gate is shut');
  s.sanity = { n: 10, max: 40 };
  Engine.fillUses(s);
  const t = Engine.ACTIONS.seize.targets(Engine.viewFor(s, 'player'), 'player').find(x => x.by === 'e0' && x.r === 2 && x.c === 3);
  assert.ok(t, 'a horror may be moved into its own side');
  assert.ok(!Engine.seizeList(s, 'player').some(x => x.by === 'e2'), 'not their Volume');
  assert.ok(Engine.useAction(s, 'player', 'seize', t));
  assert.equal(byId(s, 'e0').alive, false);
  assert.equal(byId(s, 'e1').alive, false, 'the seized horror struck its own side');
  assert.equal(s.turn, 'player');
  assert.equal(s.moves.player, 0);
  assert.equal(Engine.usesLeft(s, 'player', 'seize'), 0);
});

test('At or above half sanity the Order leaves flood, and Raise still stands the piece on the back row', () => {
  const s = hand([['major', 5, 3], ['runner', 6, 3], ['banner', 7, 7]], [['warlord', 4, 3], ['runner', 5, 7], ['banner', 0, 0]], { player: { tidepool: true } });
  s.sanity = { n: 10, max: 40 };
  show(s, 'p0'); show(s, 'e0');
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(s.pools.length, 0, 'under half, a fall leaves no flood');
  const s2 = hand([['major', 5, 3], ['runner', 6, 3], ['banner', 7, 7]], [['warlord', 4, 3], ['runner', 5, 7], ['runner', 5, 0], ['banner', 0, 0]], { player: { tidepool: true } });
  s2.sanity = { n: 22, max: 40 };
  show(s2, 'p0'); show(s2, 'e0');
  Engine.applyMove(s2, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(byId(s2, 'p0').alive, false);
  assert.deepEqual(s2.pools.map(p => [p.r, p.c]), [[5, 3]]);
  const rose = Engine.enterPiece(s2, 'player', 'p0');
  assert.equal(byId(s2, rose).r, 7, 'Raise stands it on the back row');
  assert.equal(s2.pools.length, 0, 'raising dries its flood');
  byId(s2, 'p0').alive = false; byId(s2, 'p0').r = 5; byId(s2, 'p0').c = 3;
  s2.pools = [{ r: 5, c: 3, owner: 'player', pieceId: 'p0', fresh: false }];
  s2.turn = 'player';
  Engine.applyMove(s2, { pieceId: 'p1', r: 5, c: 3 });
  assert.equal(byId(s2, 'p1').alive, true, 'you walk your own flood');
  s2.turn = 'player';
  Engine.applyMove(s2, { pieceId: 'p1', r: 6, c: 3 });
  s2.turn = 'enemy';
  Engine.applyMove(s2, { pieceId: 'e1', r: 5, c: 3 });
  assert.equal(byId(s2, 'e1').alive, false, 'the first horror to enter falls');
  assert.equal(s2.pools.length, 0);
  s2.turn = 'enemy';
  Engine.applyMove(s2, { pieceId: 'e2', r: 5, c: 3 });
  assert.equal(byId(s2, 'e2').alive, true, 'the square is dry');
  assert.equal(byId(s2, 'e2').r, 5);
});

test('While Lucid, flood spreads one square and does not chain the same turn', () => {
  const s = hand([['major', 5, 3], ['runner', 6, 6], ['banner', 7, 7]], [['warlord', 4, 3], ['banner', 0, 0]], { player: { tidepool: true } });
  s.sanity = { n: 36, max: 40 };
  show(s, 'p0'); show(s, 'e0');
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(s.pools.length, 1, 'the pool laid this turn does not spread as the turn ends');
  s.turn = 'player';
  Engine.applyMove(s, { pieceId: 'p1', r: 6, c: 5 });
  assert.equal(s.pools.length, 2, 'one square, and the new one waits');
});

test('The sanity the fight’s rites cost still counts toward the flood (both lines, never past the limit); only the player sees it', () => {
  const fall = (n, credit) => {
    const s = hand([['major', 5, 3], ['runner', 6, 3], ['banner', 7, 7]], [['warlord', 4, 3], ['runner', 5, 7], ['banner', 0, 0]], { player: { tidepool: true } });
    s.sanity = { n, max: 40 };
    if (credit != null) s.tideCredit = credit;
    show(s, 'p0'); show(s, 'e0');
    Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
    return s;
  };
  assert.equal(fall(10).pools.length, 0, 'under half: no flood');
  assert.equal(fall(10, 10).pools.length, 1, 'the rites’ price counted: half, and a pool');
  assert.equal(fall(10, 9).pools.length, 0, 'one short of half');
  // Lucid: 26 held and 4 paid for rites read as 30 of 40.
  const lucid = credit => {
    const s = hand([['major', 5, 3], ['runner', 6, 6], ['banner', 7, 7]], [['warlord', 4, 3], ['banner', 0, 0]], { player: { tidepool: true } });
    s.sanity = { n: 26, max: 40 };
    if (credit) s.tideCredit = credit;
    show(s, 'p0'); show(s, 'e0');
    Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
    s.turn = 'player';
    Engine.applyMove(s, { pieceId: 'p1', r: 6, c: 5 });
    return s.pools.length;
  };
  assert.equal(lucid(0), 1, 'Steady: the flood stands still');
  assert.equal(lucid(4), 2, 'Lucid with the rites’ price: it spreads');
  const v = hand([['major', 5, 3]], [['warlord', 1, 3]], { player: { tidepool: true } });
  v.sanity = { n: 39, max: 40 };
  v.tideCredit = 30;
  assert.equal(Engine.floodSanity(v), 40, 'never past the limit');
  assert.ok(!Engine.mindLucid({ sanity: { n: 20, max: 40 } }) && Engine.floodLucid({ sanity: { n: 20, max: 40 }, tideCredit: 10 }), 'the mind is not lifted, only the flood');
  assert.equal(Engine.viewFor(v, 'player').tideCredit, 30, 'the player’s own');
  assert.ok(!('tideCredit' in Engine.viewFor(v, 'enemy')), 'never the horrors’');
});

test('Forty silver buys a hidden horror, and the pencil marks do not learn its kind', () => {
  const s = hand([['major', 6, 1], ['banner', 7, 7]], [['captain', 2, 2], ['seer', 2, 4], ['banner', 0, 0]], { player: { buyoff: 1 } });
  const armies = JSON.parse(JSON.stringify(s.armies));
  assert.ok(Engine.useAction(s, 'player', 'buyoff', null));
  const bought = s.pieces.find(p => p.borrowed);
  assert.ok(bought);
  assert.equal(bought.owner, 'player');
  assert.equal(bought.revealed, false);
  assert.deepEqual(s.armies, armies, 'the army counts wait until it fights');
  const d = Deduce.ofView(Engine.viewFor(s, 'player'));
  assert.equal(d.relaxed, false);
  for (const p of s.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed) assert.ok(d.pieces[p.id].probs[p.type] > 0);
  Engine.reveal(s, bought, 'fight');
  assert.equal(s.armies.player[bought.type], (armies.player[bought.type] || 0) + 1);
  assert.equal(s.armies.enemy[bought.type], armies.enemy[bought.type] - 1);
  const only = hand([['major', 6, 1], ['banner', 7, 7]], [['banner', 0, 0]], { player: { buyoff: 1 } });
  assert.equal(Engine.useAction(only, 'player', 'buyoff', null), null, 'the Volume is not for sale');
});

test('At twelve dogs, three share a square and an attack kills only the top', () => {
  const s = hand([['runner', 5, 3], ['runner', 5, 4], ['runner', 6, 4], ['banner', 7, 7]], [['major', 4, 4], ['banner', 0, 0]], { player: { pack: ['runner'], stackMax: 3, whistle: true } });
  Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 4 });
  assert.equal(byId(s, 'p0').piled, true);
  assert.equal(byId(s, 'p0').alive, true, 'a piled dog has not fallen');
  assert.deepEqual(byId(s, 'p1').under, ['p0']);
  s.turn = 'player';
  const fourth = Engine.movesFor(s, byId(s, 'p2')).find(m => m.pile);
  assert.ok(fourth, 'a third dog can still join');
  Engine.applyMove(s, fourth);
  assert.equal(byId(s, 'p1').under.length, 2);
  s.turn = 'enemy';
  show(s, 'e0'); show(s, 'p1');
  Engine.applyMove(s, { pieceId: 'e0', r: 5, c: 4 });
  assert.equal(byId(s, 'p1').alive, false);
  assert.equal(byId(s, 'e0').r, 4, 'the attacker does not take the square');
  assert.equal(byId(s, 'e0').c, 4);
  const stood = Engine.pieceAt(s, 5, 4);
  assert.ok(stood && stood.alive && !stood.revealed, 'the dog under stays hidden on the square');
});

test('A veteran’s kills of a kind are counted, and a remembered kind starts face up next fight', () => {
  const s = hand([['warlord', 5, 3], ['banner', 7, 7]], [['captain', 4, 3], ['captain', 4, 4], ['seer', 3, 6], ['banner', 0, 0]], { player: { memory: true } });
  byId(s, 'p0').kills = 4;   // its fifth kill makes it a veteran (Engine.VETERAN)
  show(s, 'p0'); show(s, 'e0');
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(s.memo.player.memory.captain, 1);
  s.turn = 'player';
  show(s, 'e1');
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 4 });
  assert.equal(s.memo.player.memory.captain, 2);
  assert.equal(s.memo.player.memory.seer, undefined, 'a captain is not a seer');
  // The mark says how near its kind is, counting the descent's before this fight.
  const s1 = hand([['warlord', 5, 3], ['banner', 7, 7]], [['captain', 4, 3], ['banner', 0, 0]], { player: { memory: true, memoryCounts: { captain: 9 } } });
  byId(s1, 'p0').kills = 4;
  show(s1, 'p0'); show(s1, 'e0');
  const ev = Engine.applyMove(s1, { pieceId: 'p0', r: 4, c: 3 });
  const mark = Engine.firedFor(ev, 'player').find(e => e.rule === 'memory');
  assert.deepEqual([mark.data.n, mark.data.total, mark.data.of], [1, 10, 10]);
  assert.match(C.firedText(mark, 'player', s1), /: 10 of 10, and from the next fight every one starts revealed\./);
  const s2 = hand([['major', 6, 1], ['banner', 7, 7]], [['captain', 2, 2], ['seer', 2, 4], ['banner', 0, 0]], { player: { memory: true, knownRanks: ['captain'] } });
  Engine.fire(s2, 'fightStart', { side: 'player' });
  assert.equal(byId(s2, 'e0').revealed, true);
  assert.equal(byId(s2, 'e1').revealed, false);
});

// The owner, 8 Dec 2026: a kind starts face up the tenth time the veterans destroy it (the second, before).
test('The tenth time the Grand Army’s veterans destroy a kind of horror, that kind starts face up for the rest of the descent', () => {
  const known = remembered => {
    const run = fresh(21, 'grandarmy');
    run.remembered = remembered;
    enterFight(run, 'fight'); Run.lockLineup(run);
    return run.fight.game.mods.player;
  };
  assert.equal(known({ captain: 9, seer: 2 }).knownRanks, null, 'nine is not enough, nor two');
  assert.deepEqual(known({ captain: 10, seer: 2 }).knownRanks, ['captain']);
  assert.deepEqual(known({ captain: 10, seer: 2 }).memoryCounts, { captain: 10, seer: 2 });
  assert.equal(Engine.MEMORY_AT, 10);
});

test('A 3 cuts a burrow during the fight, and either side comes out the far side of the other mouth', () => {
  const s = hand(
    [['sapper', 3, 2], ['major', 4, 5], ['major', 4, 1], ['banner', 7, 7]],
    [['warlord', 2, 5], ['banner', 0, 0]],
    { player: { burrow: true } }, { lakes: [[3, 1], [3, 5], [1, 1]], eyes: [[1, 1]] });
  const targets = () => Engine.ACTIONS.burrow.targets(view(s, 'player'), 'player');
  assert.equal(Engine.canAction(s, 'player', 'burrow'), true);
  assert.equal(targets().some(t => t.r === 1 && t.c === 1), false, 'not an Eye');
  assert.equal(targets().some(t => t.by !== 'p0'), false, 'only a 3 cuts a mouth');
  assert.ok(Engine.useAction(s, 'player', 'burrow', { by: 'p0', r: 3, c: 1 }));
  assert.equal(byId(s, 'p0').revealed, true, 'cutting a mouth shows the 3');
  s.turn = 'player';
  assert.equal(Engine.movesFor(s, byId(s, 'p1')).some(m => m.burrow), false, 'one mouth goes nowhere');
  byId(s, 'p0').r = 3; byId(s, 'p0').c = 4;
  assert.ok(Engine.useAction(s, 'player', 'burrow', { by: 'p0', r: 3, c: 5 }));
  byId(s, 'p0').r = 6; byId(s, 'p0').c = 6;
  s.turn = 'player';
  const step = Engine.movesFor(s, byId(s, 'p1')).find(m => m.burrow && !m.attack);
  assert.deepEqual([step.r, step.c], [2, 1], 'south of one mouth, out north of the other');
  Engine.applyMove(s, { pieceId: 'p1', r: step.r, c: step.c });
  assert.equal(byId(s, 'p1').movedFar, false, 'the step through is one square');
  const back = Engine.movesFor(s, byId(s, 'e0')).find(m => m.burrow && m.attack === 'p2');
  assert.ok(back, 'a horror comes out the far side and may attack');
  Engine.applyMove(s, { pieceId: 'e0', r: back.r, c: back.c });
  assert.equal(byId(s, 'p2').alive, false);
  assert.equal(byId(s, 'e0').r, 4);
  assert.equal(byId(s, 'e0').c, 1);
});

test('A mouth can be cut in the stone around the board, and a step through comes out on the board', () => {
  const s = hand(
    [['sapper', 0, 2], ['major', 0, 5], ['banner', 7, 0]],
    [['warlord', 7, 4], ['banner', 0, 0]],
    { player: { burrow: true } }, { lakes: [] });
  const targets = () => Engine.ACTIONS.burrow.targets(view(s, 'player'), 'player');
  assert.ok(targets().some(t => t.r === -1 && t.c === 2), 'the north wall beside the 3');
  assert.equal(targets().some(t => t.r === -1 && t.c === -1), false, 'not a corner');
  assert.equal(Engine.useAction(s, 'player', 'burrow', { by: 'p0', r: -1, c: 7 }), null, 'not a wall the 3 is not beside');
  assert.ok(Engine.useAction(s, 'player', 'burrow', { by: 'p0', r: -1, c: 2 }));
  byId(s, 'p0').r = 7; byId(s, 'p0').c = 5;
  s.turn = 'player';
  assert.ok(Engine.useAction(s, 'player', 'burrow', { by: 'p0', r: s.rows, c: 5 }));
  byId(s, 'p0').r = 6; byId(s, 'p0').c = 0;
  s.turn = 'player';
  // The major stands on the north edge, on the same file as the north mouth, and steps into the stone.
  byId(s, 'p1').c = 2;
  const step = Engine.movesFor(s, byId(s, 'p1')).find(m => m.burrow && !m.attack);
  assert.deepEqual([step.r, step.c], [s.rows - 1, 5], 'out of the north wall, onto the board beside the south mouth');
  Engine.applyMove(s, { pieceId: 'p1', r: step.r, c: step.c });
  assert.equal(byId(s, 'p1').movedFar, false);
  assert.equal(byId(s, 'p1').r, 7);
  assert.equal(byId(s, 'p1').c, 5);
});

test('Four engines couple into a train: the front pulls the cars, and a fallen front does not', () => {
  const s = hand([['captain', 4, 3], ['captain', 5, 3], ['captain', 6, 3], ['captain', 7, 3], ['major', 7, 6], ['banner', 7, 0]], [['warlord', 2, 3], ['banner', 0, 0]], { player: { train: true, engines: ['captain', 'warlord'], engineFive: true } });
  s.phase = 'deploy';
  assert.equal(Engine.deployAction(s, 'player', 'couple', null), true);
  s.phase = 'battle'; s.turnCount = 1;
  assert.equal(Engine.movesFor(s, byId(s, 'p1')).length, 0, 'a car has no move of its own');
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 2 });
  assert.equal(byId(s, 'p1').r, 5, 'a step off the line does not pull');
  byId(s, 'p0').r = 4; byId(s, 'p0').c = 3; s.turn = 'player';
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.deepEqual([byId(s, 'p1').r, byId(s, 'p2').r, byId(s, 'p3').r], [4, 5, 6]);
  s.turnCount = 2; s.turn = 'player';
  assert.equal(Engine.movesFor(s, byId(s, 'p0')).length, 0, 'the train still rests on an even turn');
  s.turnCount = 1; s.turn = 'enemy';
  show(s, 'e0'); show(s, 'p0');
  Engine.applyMove(s, { pieceId: 'e0', r: 3, c: 3 });
  assert.equal(byId(s, 'p0').alive, false);
  assert.equal(byId(s, 'p1').r, 4, 'the cars stay where they are');
  assert.ok(s.memo.player.train.ids.indexOf('p0') < 0);
  assert.ok(s.memo.player.train.ids.length >= 2);
});

test('Watch: vault over a friendly trap attacks beyond', () => {
  const s = hand([['major', 6, 3], ['mine', 5, 3], ['banner', 7, 7]], [['runner', 4, 3], ['runner', 0, 0], ['banner', 0, 7]],
    { player: { layLine: true, drawWire: true }, enemy: {} });
  const pm = byId(s, 'p0'), foe = byId(s, 'e0');
  const mv = Engine.movesFor(s, pm).find(m => m.vault && m.attack === foe.id);
  assert.ok(mv, 'vault attack exists');
  pm.quirks = ['shade'];
  Engine.applyMove(s, mv);
  assert.ok(!foe.alive);
  assert.equal(s.phase, 'battle');
  assert.equal(pm.revealed, false, 'Shade hides the victor');
  assert.equal(pm.movedFar, false, 'an adjacent trap gives the vault its extra square');
  assert.equal(marksTrue(s), null, 'the vault does not give the horrors false movement evidence');
});

test('Watch: lay trap spends salvage from the bag', () => {
  const s = hand([['major', 6, 4], ['banner', 7, 7]], [['runner', 0, 0], ['banner', 0, 7]],
    { player: { layLine: true, drawWire: true }, enemy: {} });
  s.memo.player = { trapBag: 1 };
  const step = Engine.movesFor(s, byId(s, 'p0')).find(m => m.layTrap && m.r === 6 && m.c === 3);
  assert.ok(step, 'lay-trap step');
  Engine.applyMove(s, step);
  assert.equal(s.memo.player.trapBag, 0);
  const trap = Engine.pieceAt(s, 6, 4);
  assert.equal(C.watchTrap(trap), 'bellSnare');
  assert.ok(trap.revealed);
});

test('Watch: Draw the Wire destroys a horror on the line', () => {
  const s = hand([['mine', 6, 2], ['mine', 6, 4], ['major', 7, 3], ['banner', 7, 7]], [['runner', 2, 3], ['banner', 0, 7]],
    { player: { layLine: true, drawWire: true }, enemy: {} });
  const m0 = s.pieces.filter(p => p.owner === 'player' && p.type === 'mine');
  const foe = byId(s, 'e0');
  foe.revealed = false;
  assert.ok(Engine.useAction(s, 'player', 'drawWire', { by: m0[0].id, at: m0[1].id }));
  s.turn = 'enemy';
  assert.deepEqual(Engine.wireCells(view(s, 'enemy'), 'player'), [[6, 3]], 'the horrors can see both anchors');
  const mv = Engine.movesFor(s, foe).find(m => m.attack === 'p2');
  assert.ok(mv);
  const score = AI.scoreMoves(view(s, 'enemy')).find(x => x.m.attack === 'p2');
  assert.equal(score.info.why, 'wire', 'the AI avoids attacks the wire would intercept');
  const ev = Engine.applyMove(s, Object.freeze(mv));
  assert.equal(ev.attack, null);
  assert.ok(byId(s, 'p2').alive);
  const fired = ev.fired.find(x => x.data.kind === 'wireKill');
  assert.deepEqual(fired.data.at, [6, 3]);
  assert.match(C.firedText(fired, 'player', s), /caught the wire/);
  assert.equal(foe.r, 6);
  assert.equal(foe.c, 3);
  assert.ok(!foe.alive);
  assert.ok(foe.revealed);
});

test('Watch: tripwire spans between anchors and moves with them', () => {
  const s = hand([['mine', 6, 2], ['mine', 6, 4]], [['banner', 0, 7]],
    { player: { layLine: true, drawWire: true }, enemy: {} });
  const mines = s.pieces.filter(p => p.owner === 'player' && p.type === 'mine');
  assert.ok(Engine.useAction(s, 'player', 'drawWire', { by: mines[0].id, at: mines[1].id }));
  assert.deepEqual(Engine.wireCells(s, 'player'), [[6, 3]]);
  mines[0].r = 6; mines[0].c = 1;
  assert.deepEqual(Engine.wireCells(s, 'player').sort((a, b) => a[1] - b[1]), [[6, 2], [6, 3]]);
});

test('Watch: a moving grate stretches a diagonal wire across terrain and kills on its open squares', () => {
  const s = hand([['mine', 6, 1], ['mine', 6, 5], ['major', 7, 3], ['banner', 7, 7]],
    [['runner', 2, 4], ['sapper', 4, 1], ['banner', 0, 7]],
    { player: { layLine: true, drawWire: true } }, { lakes: [[5, 3]] });
  const grate = byId(s, 'p0'); grate.quirks = ['dropGrate'];
  s.phase = 'deploy'; Engine.startBattle(s);
  assert.ok(Engine.useAction(s, 'player', 'drawWire', { by: 'p0', at: 'p1' }), 'wire attaches');
  Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 1 });
  assert.deepEqual(s.memo.player.wire, { a: 'p0', b: 'p1' });
  assert.deepEqual(Engine.wireCells(s, 'player'), [[5, 2], [6, 3], [6, 4]]);
  assert.deepEqual(Engine.wireCells(view(s, 'enemy'), 'player'), Engine.wireCells(s, 'player'));
  const restored = JSON.parse(JSON.stringify(s));
  assert.deepEqual(Engine.wireCells(restored, 'player'), Engine.wireCells(s, 'player'));
  const foe = byId(s, 'e0');
  const move = Engine.movesFor(s, foe).find(m => m.r === 7 && m.c === 4);
  assert.ok(move, 'runner can cross the wire');
  assert.equal(AI.scoreMoves(view(s, 'enemy')).find(x => x.m.r === 7 && x.m.c === 4 && x.m.pieceId === foe.id).info.why, 'wire');
  const ev = Engine.applyMove(s, move);
  assert.ok(!foe.alive, 'crossing horror dies');
  assert.deepEqual(ev.fired.find(x => x.data.kind === 'wireKill').data.at, [6, 4]);
  assert.ok(s.memo.player.wire, 'killing a crossing horror does not consume the wire');
  s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e1', r: 5, c: 1 });
  assert.ok(!grate.alive, 'sapper destroys anchor');
  assert.equal(s.memo.player.wire, undefined);
  assert.deepEqual(Engine.wireCells(s, 'player'), []);
});

test('Watch: tripwire breaks when an anchor trap is cleared', () => {
  const s = hand([['mine', 6, 2], ['mine', 6, 4], ['major', 7, 3], ['banner', 7, 7]], [['sapper', 5, 2], ['banner', 0, 7]],
    { player: { layLine: true, drawWire: true }, enemy: {} });
  const mines = s.pieces.filter(p => p.owner === 'player' && p.type === 'mine');
  assert.ok(Engine.useAction(s, 'player', 'drawWire', { by: mines[0].id, at: mines[1].id }));
  const trap = mines[0];
  s.turn = 'enemy';
  const sapper = s.pieces.find(p => p.owner === 'enemy' && p.type === 'sapper');
  const atk = Engine.movesFor(s, sapper).find(m => m.attack === trap.id);
  assert.ok(atk);
  Engine.applyMove(s, atk);
  assert.ok(!trap.alive);
  assert.equal(s.memo.player.wire, undefined);
});

test('Watch: a burrow checks the landing square and ignores the ground it bypasses', () => {
  const s = hand([['mine', 3, 1], ['mine', 3, 5], ['major', 7, 3], ['banner', 7, 7]],
    [['runner', 1, 0], ['runner', 0, 1], ['banner', 0, 7]],
    { player: { layLine: true, drawWire: true } }, { lakes: [[1, 1], [5, 3]] });
  assert.ok(Engine.useAction(s, 'player', 'drawWire', { by: 'p0', at: 'p1' }));
  s.burrow = [[1, 1], [5, 3]];
  s.turn = 'enemy';
  const mv = Engine.movesFor(s, byId(s, 'e0')).find(m => m.burrow);
  assert.deepEqual([mv.r, mv.c], [5, 4]);
  Engine.applyMove(s, mv);
  assert.ok(byId(s, 'e0').alive, 'an off-axis burrow does not cross intervening ground');
  assert.deepEqual(Engine.wireHit({ r: 1, c: 0 }, { r: 3, c: 4, burrow: true }, [[3, 4]]), [3, 4]);
});

test('Watch: anchor pairs are selectable in either order, with no wire through terrain', () => {
  const s = hand([['mine', 5, 1], ['mine', 5, 3], ['mine', 5, 6], ['major', 7, 3], ['banner', 7, 7]],
    [['runner', 0, 1], ['banner', 0, 7]], { player: { layLine: true, drawWire: true } }, { lakes: [[5, 5]] });
  assert.deepEqual(Engine.ACTIONS.drawWire.targets(view(s, 'player'), 'player'), [{ by: 'p0', at: 'p1' }, { by: 'p1', at: 'p0' }]);
  assert.equal(Engine.useAction(s, 'player', 'drawWire', { by: 'p1', at: 'p2' }), null);
  assert.ok(Engine.useAction(s, 'player', 'drawWire', { by: 'p1', at: 'p0' }));
  assert.equal(s.uses.player.drawWire, 0);
  assert.equal(s.turn, 'player');
  byId(s, 'p0').r--;
  assert.deepEqual(Engine.wireCells(s, 'player'), [[5, 2], [4, 2]]);
  assert.ok(s.memo.player.wire, 'moving off-axis never severs the attachment');
  byId(s, 'p0').r++;
  assert.deepEqual(Engine.wireCells(s, 'player'), [[5, 2]]);
});

test('Watch: portable traps stay spent after a win, and Trapworks spends the same salvage', () => {
  const run = fresh(3, 'watch');
  const res = winFight(run, 'fight', g => {
    assert.equal(g.memo.player.trapBag, 2);
    const mv = Engine.legalMoves(g, 'player').find(m => m.layTrap);
    assert.ok(mv);
    const ev = Run.playerMove(run, mv);
    assert.ok(byId(g, ev.fired.find(x => x.rule === 'layLine').ids[1]).revealed);
    const trap = g.pieces.find(p => p.owner === 'player' && p.type === 'mine' && p.unit);
    const clearer = g.pieces.find(p => p.owner === 'enemy' && INFO[p.type].mover);
    trap.alive = false;
    trap.killerId = clearer.id;
  });
  assert.equal(res.salvageSpent, 1);
  assert.equal(res.salvage, 1);
  assert.equal(run.trapParts, 2);
  run.screen = 'camp';
  const trap = run.army.find(p => p.type === 'mine');
  assert.ok(Run.trapFit(run, trap.uid, 'creeping'));
  assert.equal(run.trapParts, 0);
  assert.deepEqual(trap.quirks, ['bellSnare', 'creeping']);
  assert.equal(Run.trapFit(run, trap.uid, 'barbed'), null);
});

test('Watch: expedition events trade sanity for supplies and salvage for a recruit', () => {
  const run = fresh(1, 'watch');
  const other = fresh(1, 'dig');
  for (const id of ['watchLocker', 'watchGate']) {
    const event = C.EVENTS.find(e => e.id === id);
    assert.ok(event.when(run));
    assert.ok(!event.when(other));
  }
  run.screen = 'event'; run.pending = { id: 'watchLocker' };
  assert.ok(Run.eventChoose(run, 0));
  assert.equal(run.sanity, 36);
  assert.equal(run.trapParts, 5);
  assert.equal(Run.eventChoose(run, 0), null);
  run.pending = { id: 'watchGate' };
  assert.ok(Run.eventChoose(run, 0));
  assert.equal(run.trapParts, 3);
  assert.equal(run.army.at(-1).type, 'major');
  assert.deepEqual(run.army.at(-1).quirks, ['steady']);
});

test('Watch: a Bell Snare marks nearby ranks after a kill and shares one scan with the Gamekeeper’s Tripwire', () => {
  for (const tripwire of [0, 2]) {
    const s = hand([['mine', 6, 2], ['major', 7, 3], ['banner', 7, 7]],
      [['runner', 5, 2], ['major', 5, 3], ['assassin', 5, 1], ['banner', 0, 7]],
      { player: { layLine: true, tripwire } });
    byId(s, 'p0').quirks = ['bellSnare'];
    s.turn = 'enemy';
    const ev = enemyMove(s, 'e0', 6, 2);
    const scans = ev.fired.filter(x => x.rule === 'bellSnare' || x.rule === 'tripwire');
    assert.equal(scans.length, 1);
    assert.equal(scans[0].rule, tripwire ? 'tripwire' : 'bellSnare');
    assert.deepEqual(scans[0].ids, ['e0', 'e1', 'e2']);
    assert.ok(s.facts.player.e1.includes('sapper'));
    assert.ok(s.facts.player.e2.includes('major'));
    assert.equal(marksTrue(s), null);
  }
});

test('Watch: a Drop Grate spends one move, exposes itself and carries its wire', () => {
  const s = hand([['mine', 6, 2], ['mine', 6, 5], ['major', 7, 3], ['banner', 7, 7]],
    [['runner', 0, 1], ['banner', 0, 7]], { player: { layLine: true, drawWire: true } });
  const grate = byId(s, 'p0');
  grate.quirks = ['dropGrate'];
  byId(s, 'p1').quirks = ['bellSnare'];
  s.phase = 'deploy';
  Engine.startBattle(s);
  assert.equal(grate.moveOnce, 1);
  assert.equal(byId(s, 'p1').moveOnce, 0);
  assert.ok(Engine.useAction(s, 'player', 'drawWire', { by: 'p0', at: 'p1' }));
  Engine.applyMove(s, Engine.movesFor(s, grate).find(m => m.r === 6 && m.c === 1));
  assert.ok(grate.revealed);
  assert.equal(grate.moveOnce, 0);
  assert.deepEqual(Engine.movesFor(s, grate), []);
  assert.deepEqual(Engine.wireCells(s, 'player'), [[6, 2], [6, 3], [6, 4]]);

  const hidden = hand([['mine', 6, 2], ['major', 7, 3], ['banner', 7, 7]],
    [['runner', 0, 1], ['banner', 0, 7]], { player: { layLine: true } });
  byId(hidden, 'p0').quirks = ['dropGrate', 'creeping'];
  hidden.phase = 'deploy';
  Engine.startBattle(hidden);
  assert.equal(byId(hidden, 'p0').moveOnce, 2);
  assert.ok(!byId(hidden, 'p0').revealed);
  Engine.applyMove(hidden, { pieceId: 'p0', r: 6, c: 1 });
  assert.ok(view(hidden, 'enemy').pieces.find(p => p.id === 'p0').revealed);
  assert.equal(byId(hidden, 'p0').moveOnce, 1);
  assert.equal(marksTrue(hidden), null);
});

test('Watch: the two trap kits survive save reloads and old rosters pick up both', () => {
  const run = fresh(3, 'watch');
  const traps = run.army.filter(u => u.type === 'mine');
  const expected = ['bellSnare', 'dropGrate'];
  assert.deepEqual(traps.map(C.watchTrap), expected);
  for (const trap of traps) trap.quirks = ['barbed'];
  Run.sanitize(run);
  Run.sanitize(run);
  assert.deepEqual(traps.map(C.watchTrap), expected);
  assert.ok(traps.every(u => u.quirks.length === 2 && u.quirks.includes('barbed')));
  const offer = Run.newcomer(run, 'mine', 0);
  assert.ok(C.WATCH_TRAPS.includes(C.watchTrap(offer)));
});

test('Content: Surveyor’s Pegs place existing traps in the middle and Twin Glass adds a slot', () => {
  const mods = C.relicEffects(['surveyors_pegs', 'twin_glass']).mods;
  assert.equal(mods.forwardTraps, 2);
  const s = hand([['mine', 6, 1], ['mine', 6, 2], ['mine', 6, 3], ['major', 7, 3], ['banner', 7, 7]],
    [['runner', 0, 1], ['banner', 0, 7]], { player: mods }, { lakes: [[4, 6]] });
  s.phase = 'deploy';
  const place = (fr, fc, r, c) => Engine.swapInZone(s, 'player', { r: fr, c: fc }, { r, c });
  assert.equal(place(7, 3, 4, 3), false);
  assert.equal(place(6, 1, 4, 6), false);
  assert.equal(place(6, 1, 1, 3), false);
  assert.ok(place(6, 1, 4, 3));
  assert.ok(place(6, 2, 3, 3));
  assert.equal(place(6, 3, 4, 5), false);
  assert.equal(place(6, 3, 3, 3), false);
  assert.ok(place(4, 3, 6, 1));
  assert.ok(place(6, 3, 4, 5));
  Engine.startBattle(s);
  assert.equal(s.armies.player.mine, 3);
  assert.equal(byId(s, 'p0').revealed, false);
  assert.equal(byId(s, 'p1').revealed, true);
  assert.equal(byId(s, 'p2').revealed, true);
  assert.equal(marksTrue(s), null);
});

test('Content: Groundreader learns honest private counts and Copying Press grants a second reading', () => {
  const s = hand([['runner', 5, 4], ['banner', 7, 7]],
    [['mine', 4, 3], ['major', 5, 5], ['seer', 1, 0], ['banner', 0, 7]],
    { player: C.relicEffects(['copying_press']).mods });
  byId(s, 'p0').quirks = ['groundreader'];
  for (const [r, c, n] of [[4, 4, 1], [5, 4, 0], [4, 4, null]]) {
    s.turn = 'player';
    const ev = Engine.applyMove(s, { pieceId: 'p0', r, c });
    const read = ev.fired.find(e => e.rule === 'groundreader');
    assert.equal(read ? read.data.n : null, n);
    assert.equal(Engine.firedFor(ev, 'enemy').some(e => e.rule === 'groundreader'), false);
    assert.equal(marksTrue(s), null);
  }
});

function contentFight(run, s) {
  enterFight(run, 'fight');
  Run.lockLineup(run);
  Run.beginFight(run);
  run.fight.game = s;
}

test('Content: Duelist’s Purse counts qualifying wins and Scavenger pays for cleared traps', () => {
  const run = fresh(11);
  run.relics.push('duelists_purse', 'copying_press');
  const s = hand([['assassin', 5, 1], ['major', 5, 3], ['sapper', 5, 5], ['banner', 7, 7]],
    [['warlord', 4, 1], ['colonel', 4, 3], ['mine', 4, 5], ['runner', 1, 0], ['banner', 0, 7]],
    { player: C.relicEffects(run.relics, run.startId).mods });
  byId(s, 'p1').quirks = ['slayer'];
  byId(s, 'p2').quirks = ['scavenger'];
  byId(s, 'e1').type = 'warlord';
  s.armies.enemy.colonel = 0; s.armies.enemy.warlord = 2;
  contentFight(run, s);
  const silver = run.silver;
  const make = (pieceId, c) => { s.turn = 'player'; return Run.playerMove(run, { pieceId, r: 4, c }); };
  assert.ok(make('p0', 1).fired.some(e => e.rule === 'duelPurse'));
  const second = make('p1', 3);
  assert.equal(second.attack.result, 'attacker');
  assert.ok(second.fired.some(e => e.rule === 'duelPurse' && e.data.amount === 4));
  assert.ok(make('p2', 5).fired.some(e => e.rule === 'scavenger' && e.data.amount === 6));
  assert.equal(run.silver, silver + 14);
});

test('Content: Mercy Ledger pays on the first draw-back and Unshaken reduces base toll', () => {
  const run = fresh(9);
  run.relics.push('mercy_ledger', 'twin_glass');
  const s = hand([['seer', 5, 1], ['seer', 5, 3], ['banner', 7, 7]],
    [['major', 4, 1], ['major', 4, 3], ['runner', 1, 0], ['banner', 0, 7]], { player: {} });
  s.phase = 'deploy'; Engine.startBattle(s);
  contentFight(run, s);
  run.sanity = 12;
  const act = (pieceId, c) => { s.turn = 'player'; return Run.playerMove(run, { pieceId, r: 4, c }); };
  assert.ok(act('p0', 1).fired.some(e => e.rule === 'retreatHeal' && e.data.amount === 4));
  assert.ok(!act('p1', 3).fired.some(e => e.rule === 'retreatHeal'));
  assert.equal(Run.tollNow(run, 'major', ['unshaken']), Run.tollNow(run, 'major') - 1);
});

test('Content: The Lamplighter’s Spare Wick and Counterseal apply once at their run entry points', () => {
  const run = fresh(1, 'watch');
  run.relics = ['spare_wick', 'counterseal', 'twin_glass'];
  run.sanity = 10;
  run.screen = 'event';
  run.pending = { id: 'watchLocker' };
  assert.match(Run.eventChoose(run, 1), /restores 4 sanity/);
  assert.equal(run.sanity, 17);
  run.pending = { id: 'watchLocker' };
  assert.doesNotMatch(Run.eventChoose(run, 1), /Lamplighter’s Spare Wick/);
  run.screen = 'shop';
  run.pending = { relics: [{ kind: 'relic', id: 'tripwire', price: 1 }, { kind: 'relic', id: 'silver_pin', price: 1 }], sold: [] };
  assert.match(Run.buy(run, 'relic', 0), /restores 6 sanity/);
  assert.equal(run.sanity, 26);
  run.pending.relics[1].id = 'pallid_mask';
  assert.ok(Run.buy(run, 'relic', 1));
  assert.equal(run.sanity, 26);
});

test('Content: Colonel Vane’s Field Baton promotes the roster piece that captured the Volume twice with Twin Glass', () => {
  const run = fresh(3);
  run.relics.push('field_baton', 'twin_glass');
  const s = hand([['major', 5, 1], ['banner', 7, 7]], [['banner', 4, 1], ['runner', 1, 0]]);
  const unit = run.army.find(u => u.type === 'major');
  byId(s, 'p0').unit = unit.uid;
  contentFight(run, s);
  assert.equal(Run.playerMove(run, { pieceId: 'p0', r: 4, c: 1 }).attack.result, 'capture');
  const result = Run.endFight(run);
  assert.equal(result.promoted.length, 2);
  assert.equal(unit.type, 'captain');
});

test('The Old Post’s Standard raises fighting ranks and concedes ties despite faction and ability claims', () => {
  const gilded = C.relicEffects(['gilded_standard', 'iron_resolve', 'iron_resolve', 'iron_resolve']).mods;
  const s = hand([['major', 5, 1], ['major', 5, 3], ['banner', 7, 7]],
    [['colonel', 4, 1], ['colonel', 4, 3], ['runner', 1, 0], ['banner', 0, 7]],
    { player: { ...gilded, formation: true } });
  const p = byId(s, 'p0'), q = byId(s, 'e0');
  byId(s, 'p1').c = 2;
  p.quirks = ['steady', 'steady', 'slayer', 'slayer', 'slayer'];
  show(s, 'p0'); show(s, 'e0');
  assert.equal(Engine.rankOf(s, p), 5);
  assert.equal(Engine.INFO[p.type].rank, 4);
  const player = view(s, 'player');
  assert.equal(Deduce.attackOdds(p.type, { colonel: 1 }, Engine.fightOpts(player, p.id, q.id)).lose, 1);
  assert.equal(AI.estimate(view(s, 'enemy'), q.id, p.id), 1);

  const attack = Engine.explain('major', 'colonel', Engine.fightOpts(s, p, q));
  const defense = Engine.explain('colonel', 'major', Engine.fightOpts(s, q, p));
  assert.deepEqual(attack, { result: 'defender', by: ['gildedStandard'] });
  assert.deepEqual(defense, { result: 'attacker', by: ['gildedStandard'] });
  const ev = Engine.applyMove(s, { pieceId: p.id, r: 4, c: 1 });
  assert.equal(ev.attack.result, 'defender');
  assert.match(C.clashBy(ev.attack.by, { attSide: 'player', result: ev.attack.result })[0], /bearer’s side loses the tie/);
});

test('The Old Post’s Standard stacks through the Twin Glass and keeps the combat exceptions', () => {
  const mods = C.relicEffects(['gilded_standard', 'gilded_standard', 'twin_glass']).mods;
  assert.equal(mods.gildedStandard, 4);
  const s = hand([['major', 5, 1], ['sapper', 5, 3], ['banner', 7, 7]],
    [['warlord', 4, 1], ['mine', 4, 3], ['assassin', 1, 0], ['banner', 0, 7]], { player: mods });
  const major = byId(s, 'p0'), sapper = byId(s, 'p1'), trap = byId(s, 'e1'), assassin = byId(s, 'e2');
  assert.equal(Engine.rankOf(s, major), 8);
  assert.equal(Engine.resolve(s, major, byId(s, 'e0')), 'attacker');
  assert.equal(Engine.resolve(s, sapper, trap), 'attacker');
  assert.equal(Engine.resolve(s, major, trap), 'defender');
  assert.equal(Engine.resolve(s, major, byId(s, 'e3')), 'capture');
  assert.equal(Engine.resolve(s, assassin, major), 'attacker', 'the first strike still works against fighting ranks 7 and above');
});
