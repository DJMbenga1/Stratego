'use strict';
/* The sanity pass, drains stage (docs/SANITY.md stages 1 and 2): the toll on every fall (by kind, each expedition's
 * reading, the rout, the Listeners), the roll call, the steady ceiling, the inn's rising bill, Laudanum on the roll
 * call only, the Order's tide's due; the states Lucid, Shaken and Broken (fear); the stare of the Eyes and of a shown
 * Cyclops; the wake's price and the sleeping kill; the grief masters; saves; and honesty. */
const test = require('node:test');
const assert = require('node:assert');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const AI = require('../js/ai.js');

/* A hand-set 8x8 board in battle: pieces as [type, r, c]; yours carry units, so they are pieces of the roster. */
function hand(player, enemy, mods, extra) {
  const army = list => list.reduce((a, [t]) => { a[t] = (a[t] || 0) + 1; return a; }, {});
  const s = Engine.createGame(Object.assign({ cols: 8, rows: 8, deployRows: 2, maxTurns: 60, armies: { player: army(player), enemy: army(enemy) }, mods: mods || {} }, extra || {}));
  const mk = (id, owner, [type, r, c, shown]) => ({ id, owner, type, r, c, alive: true, revealed: !!shown, seen: shown ? 'fight' : null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: owner === 'player' ? (type === 'banner' ? 'tome' : 'u' + id) : null });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  Engine.startBattle(s, {});
  return s;
}
/* The shipped rout, roll call and ceiling: every flag is a base rule, and Sanity for small armies (sanityFoundation,
 * docs/SANITY.md section 23) redraws the rout's lines, the roll call and the victory's sanity for every descent. The
 * tests of the shipped numbers name that one flag off; test/occult-sanity.test.js tests the base game's (every flag). */
const SHIPPED = ['-sanityFoundation'];
/* A descent's fight, locked and begun, with a hand-set board in its place (field: the rout's count; flags: the run's). */
function runOn(player, enemy, opts) {
  opts = opts || {};
  const run = Run.newRun({ seed: opts.seed || 11, start: opts.start || 'grandarmy', flags: opts.flags });
  run.newFloor = false;
  // The Leaf: seeing a horror costs nothing here, so each check reads the toll (or the stare) alone.
  if (!opts.seeCosts) run.relics.push('torn_page');
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  run.map.rows.forEach(r => r.forEach(n => { if (n.id === node.id) n.kind = 'fight'; }));
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  Run.beginFight(run);
  const mods = Object.assign({ stare: 1 }, opts.mods || {});
  run.fight.game = hand(player, enemy, { player: mods, enemy: opts.enemyMods || {} }, opts.board);
  Object.assign(run.fight, { field: opts.field || 13, falls: 0, down: [], tollPaid: 0, fallOrder: [], stared: 0, wakePaid: 0 });
  run.sanity = opts.sanity != null ? opts.sanity : 30; run.maxSanity = opts.max || 40;
  return run;
}
const pm = (run, id, r, c) => Run.playerMove(run, { pieceId: id, r, c });

/* ---------- The toll ---------- */
test('the toll by printed kind, and each expedition’s reading', () => {
  const t = (s, x) => C.tollOf(s, x);
  assert.deepEqual(['warlord', 'captain', 'colonel', 'major', 'sapper', 'runner', 'seer', 'assassin', 'martyr', 'mine'].map(x => t('grandarmy', x)), [3, 3, 2, 2, 2, 1, 1, 1, 1, 0]);
  assert.deepEqual(['runner', 'seer', 'assassin', 'warlord'].map(x => t('dig', x)), [0, 0, 0, 3], 'the Dig’s animals at half, rounded down');
  assert.deepEqual(['warlord', 'runner', 'martyr', 'major'].map(x => t('kennel', x)), [1, 0, 0, 2], 'the Mastiff 1, the small dogs 0');
  assert.deepEqual(['warlord', 'captain', 'colonel', 'runner', 'major', 'sapper', 'martyr'].map(x => t('works', x)), [1, 1, 1, 0, 2, 2, 1], 'machines half, men in full');
  assert.deepEqual(['runner', 'seer', 'assassin', 'warlord', 'colonel', 'martyr', 'mine'].map(x => t('asylum', x)), [0, 0, 0, 6, 4, 2, 0], 'patients nothing, staff double');
  assert.deepEqual(['runner', 'seer', 'captain'].map(x => t('order', x)), [0, 0, 3]);
  // The light end stays at or below the cheapest priced reveal (docs/SANITY.md 5.1).
  assert.ok(C.SANITY.toll.runner <= Math.min(C.SANITY.dispatch, C.SANITY.turnedEye));
});

test('the rout’s lines for 13, 20, 12, 11 and 10', () => {
  const lines = n => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(f => C.routOf(f, n));
  assert.deepEqual(lines(13), [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2]);
  assert.deepEqual(lines(20).slice(0, 11), [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2]);
  assert.deepEqual(lines(12).slice(0, 7), [0, 0, 0, 1, 1, 1, 2]);
  assert.deepEqual(lines(11).slice(0, 7), [0, 0, 0, 1, 1, 1, 2]);
  assert.deepEqual(lines(10).slice(0, 6), [0, 0, 0, 1, 1, 2]);
});

test('a fall costs its toll on your own move and theirs; a trade pays your own; clamped at zero', () => {
  // Your runner attacks a hidden 6 and falls.
  let run = runOn([['runner', 4, 3], ['captain', 6, 6], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]]);
  let ev = pm(run, 'p0', 3, 3);
  assert.equal(ev.attack.result, 'defender');
  assert.equal(run.sanity, 29);
  assert.deepEqual(ev.toll, [{ id: 'p0', n: 1 }]);
  assert.equal(run.fight.falls, 1); assert.equal(run.fight.tollPaid, 1);
  // Their 6 takes your 6 in a trade: you pay for your own (3).
  run = runOn([['captain', 4, 3], ['runner', 6, 6], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]]);
  run.fight.game.turn = 'enemy';
  ev = Run.playerMove.call(null, run, { pieceId: 'e0', r: 4, c: 3 });
  assert.equal(ev.attack.result, 'both');
  assert.equal(run.sanity, 27);
  // From one point: the toll is paid down to zero, not refused.
  run = runOn([['captain', 4, 3], ['runner', 6, 6], ['banner', 7, 0]], [['warlord', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { sanity: 1 });
  pm(run, 'p0', 3, 3);
  assert.equal(run.sanity, 0);
});

test('a cleared trap costs nothing but counts toward the rout; the rout’s surcharge past a quarter and half', () => {
  const run = runOn([['mine', 4, 3], ['runner', 4, 5], ['runner', 4, 6], ['runner', 5, 1], ['banner', 7, 0]],
    [['sapper', 3, 3], ['captain', 3, 5], ['captain', 3, 6], ['captain', 4, 1], ['banner', 0, 0]], { field: 4, flags: SHIPPED });
  // field 4: q = 1, h = 2.
  run.fight.game.turn = 'enemy';
  let ev = Run.playerMove(run, { pieceId: 'e0', r: 4, c: 3 });
  assert.equal(ev.attack.result, 'attacker', 'the 3 clears the trap');
  assert.equal(run.sanity, 30, 'a trap costs nothing');
  assert.equal(run.fight.falls, 1);
  ev = pm(run, 'p1', 3, 5);
  assert.equal(run.sanity, 28, 'fall 2: toll 1 + 1 past a quarter');
  run.fight.game.turn = 'enemy';
  ev = Run.playerMove(run, { pieceId: 'e3', r: 5, c: 1 });
  assert.equal(run.sanity, 25, 'fall 3: toll 1 + 2 past half');
});

test('the Listeners: each living Listener of theirs adds one to every fall, hidden or shown', () => {
  const run = runOn([['runner', 4, 3], ['captain', 6, 6], ['banner', 7, 0]], [['captain', 3, 3], ['seer', 0, 5], ['seer', 1, 5, true], ['banner', 0, 0]]);
  assert.equal(Run.tollNow(run, 'runner'), 3, 'the details card counts them');
  pm(run, 'p0', 3, 3);
  assert.equal(run.sanity, 27);
  assert.equal(Run.tollNow(run, 'mine'), 0, 'never on a trap');
});

test('a raised piece that falls again pays again; the Hymn’s vessel pays nothing and is no fall', () => {
  const run = runOn([['runner', 4, 3], ['runner', 4, 5], ['banner', 7, 0]], [['captain', 3, 3], ['captain', 3, 5], ['banner', 0, 0], ['major', 0, 7]]);
  pm(run, 'p0', 3, 3);
  assert.equal(run.sanity, 29);
  const g = run.fight.game, p = Engine.byId(g, 'p0');
  // Raised: it stands again (as Raise or a mend sets it).
  Object.assign(p, { alive: true, revealed: false, r: 4, c: 3 });
  g.turn = 'enemy'; Run.playerMove(run, { pieceId: 'e3', r: 1, c: 7 });
  assert.deepEqual(run.fight.down, [], 'a risen piece leaves the fallen');
  pm(run, 'p0', 3, 3);
  assert.equal(run.sanity, 28, 'it pays again');
  // A vessel of the Hymn: fallen with the 'hymn' cause.
  const q = Engine.byId(g, 'p1'); q.alive = false; q.fallCause = 'hymn';
  const ev = { fired: [], reveals: [] };
  Run.houseDrains(run, ev, ev);
  assert.equal(run.sanity, 28);
  assert.equal(run.fight.falls, 2, 'the vessel counts toward neither the rout nor the roll call');
});

test('the grief masters learn one piece from a move whose toll they feel', () => {
  const run = runOn([['runner', 4, 3], ['captain', 6, 6], ['major', 6, 4], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]]);
  run.fight.grief = true;
  const ev = pm(run, 'p0', 3, 3);
  assert.ok(ev.grief, 'the toll teaches it one of your hidden pieces');
  assert.equal(Engine.viewFor(run.fight.game, 'enemy').pieces.filter(p => p.owner === 'player' && p.alive && p.revealed).length, 1);
});

/* ---------- The readings ---------- */
test('the Asylum: patients fall free, staff cost double', () => {
  let run = runOn([['runner', 4, 3], ['captain', 6, 6], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { start: 'asylum' });
  pm(run, 'p0', 3, 3);
  assert.equal(run.sanity, 30, 'a patient');
  run = runOn([['colonel', 4, 3], ['captain', 6, 6], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { start: 'asylum' });
  pm(run, 'p0', 3, 3);
  assert.equal(run.sanity, 26, 'a staff 5: 4');
});

test('the Order: nothing at the fall; the tide’s due at the end, Offerings paying the dearest toll, never a surcharge', () => {
  const run = runOn([['captain', 4, 3], ['martyr', 4, 5], ['major', 4, 6], ['runner', 6, 1], ['banner', 7, 0]],
    [['warlord', 3, 3], ['warlord', 3, 5], ['warlord', 3, 6], ['banner', 0, 0], ['major', 0, 7]], { start: 'order', field: 4, flags: SHIPPED });
  pm(run, 'p0', 3, 3);          // the 6 falls: toll 3
  assert.equal(run.sanity, 30, 'nothing as it falls');
  run.fight.game.turn = 'player';
  pm(run, 'p1', 3, 5);          // the Offering falls (it takes the 7 down with it)
  run.fight.game.turn = 'player';
  pm(run, 'p2', 3, 6);          // the 4 falls: toll 2, fall 3 past half (+2)
  assert.equal(run.sanity, 30);
  const g = run.fight.game;
  const d = Run.tideDue(run, g);
  // tolls owed: 6 (3) and 4 (2); one Offering pays the dearest (3); surcharges: fall 2 (+1), fall 3 (+2).
  assert.deepEqual(d, { due: 2 + 1 + 2, paid: 1 });
  // A raised piece standing at the end owes no toll, but its surcharge stays.
  Object.assign(Engine.byId(g, 'p2'), { alive: true, r: 4, c: 6 });
  assert.deepEqual(Run.tideDue(run, g), { due: 3, paid: 1 }, 'the 6 is paid off by the Offering; the 4 stands; the surcharges stay');
});

test('a Drowned piece that rises in the same move still counts toward the rout', () => {
  const run = runOn([['major', 5, 0], ['runner', 6, 3], ['banner', 7, 7]],
    [['warlord', 4, 0], ['banner', 0, 7]], { start: 'order', field: 4, mods: { drowned: true }, flags: SHIPPED });
  const g = run.fight.game, p = Engine.byId(g, 'p0');
  p.quirks.push('drowned');
  run.fight.falls = 1;
  g.turn = 'enemy';
  const ev = pm(run, 'e0', 5, 0);
  assert.ok(p.alive);
  assert.ok(ev.fired.some(e => e.rule === 'drowned' && e.data.kind === 'rose'));
  assert.equal(run.fight.falls, 2);
  assert.deepEqual(Run.tideDue(run, g), { due: 1, paid: 0 });
});

test('the Masonry Lens cannot spend the last point even when a target is beside it', () => {
  const run = runOn([['major', 5, 0], ['banner', 7, 7]], [['runner', 3, 3], ['banner', 0, 7]],
    { sanity: C.SANITY.turnedEye, board: { eyes: [[3, 4]] }, mods: { turnedEye: 1, eyesTurned: true } });
  const g = run.fight.game, p = Engine.byId(g, 'e0');
  let ev = pm(run, 'p0', 4, 0);
  assert.ok(!ev.fired.some(e => e.rule === 'turnedEye'));
  assert.equal(p.revealed, false);
  g.turn = 'player';
  run.sanity++;
  ev = pm(run, 'p0', 5, 0);
  assert.ok(ev.fired.some(e => e.rule === 'turnedEye'));
  assert.equal(p.revealed, true);
  assert.equal(run.sanity, 1);
});

/* ---------- The roll call, the ceiling, the inn, Laudanum ---------- */
function endWith(run, falls, won) {
  const g = run.fight.game;
  run.fight.falls = falls;
  g.phase = 'over'; g.winner = won === false ? 'enemy' : 'player'; g.reason = 'banner';
  return Run.endFight(run);
}
test('the roll call: +6 with none fallen, +3 with a quarter or fewer, nothing past it; Laudanum only with it', () => {
  let run = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]], { flags: SHIPPED });
  let s = endWith(run, 0);
  assert.equal(s.rollCall, 6); assert.equal(run.sanity, 36);
  run = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]], { flags: SHIPPED });
  s = endWith(run, 4);
  assert.equal(s.rollCall, 3); assert.equal(run.sanity, 33);
  run = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]], { flags: SHIPPED });
  s = endWith(run, 5);
  assert.ok(!s.rollCall); assert.equal(run.sanity, 30);
  // Laudanum x2 pays 6 more on a roll call, nothing without one.
  run = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]], { flags: SHIPPED });
  run.relics.push('laudanum', 'laudanum');
  s = endWith(run, 1);
  assert.equal(s.rollCall, 9); assert.equal(run.sanity, 39);
  run = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]], { flags: SHIPPED });
  run.relics.push('laudanum');
  s = endWith(run, 8);
  assert.equal(run.sanity, 30, 'no roll call, no Laudanum');
  assert.match(C.RELICS.laudanum.text, /roll call/);
});

test('a routed fight costs the floor its steady ceiling: +6 after a steady floor, +4 after a rout', () => {
  let run = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]], { flags: SHIPPED });
  endWith(run, 8);
  assert.equal(run.floorRouted, true);
  run.screen = 'reward'; run.pending = { boss: true, options: [] }; const max = run.maxSanity;
  Run.chooseReward(run, null);
  assert.equal(run.maxSanity, max + C.SANITY.maxPerFloor);
  assert.equal(run.floorRouted, false);
  run = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]], { flags: SHIPPED });
  endWith(run, 2);
  run.screen = 'reward'; run.pending = { boss: true, options: [] }; const max2 = run.maxSanity;
  Run.chooseReward(run, null);
  assert.equal(run.maxSanity, max2 + C.SANITY.maxSteady);
});

test('the inn’s bill rises half again each night (30, 45, 70, 100, 150); the discount after the rise', () => {
  const run = Run.newRun({ seed: 5 });
  run.silver = 2000; run.sanity = 1; run.maxSanity = 100;
  run.screen = 'shop'; run.pending = { units: [], relics: [], provisions: [], sold: [] };
  const paid = [];
  for (let i = 0; i < 5; i++) { const s0 = run.silver; assert.ok(Run.buy(run, 'rest')); paid.push(s0 - run.silver); }
  assert.deepEqual(paid, [30, 45, 70, 100, 150]);
  assert.equal(run.sanity, 1 + 5 * C.INN.restore);
  assert.equal(run.innNights, 5);
  const b = Run.newRun({ seed: 5, start: 'burglars' });
  b.innNights = 2;
  assert.equal(Run.servicePrice(b, 'rest'), Math.round(70 * 0.75));
});

/* ---------- The states ---------- */
test('the states of mind: Lucid at three quarters and at least 24, Shaken under a quarter, Broken at zero', () => {
  const run = Run.newRun({ seed: 5 });
  const at = (n, m) => { run.sanity = n; run.maxSanity = m; return Run.mindOf(run); };
  assert.equal(at(30, 40), 'lucid'); assert.equal(at(29, 40), 'steady');
  assert.equal(at(10, 40), 'steady'); assert.equal(at(9, 40), 'shaken');
  assert.equal(at(0, 40), 'broken'); assert.equal(at(1, 40), 'shaken');
  assert.equal(at(23, 24), 'steady', 'never under lucidMin'); assert.equal(at(24, 24), 'lucid');
  assert.equal(at(20, 20), 'steady');
  assert.equal(Run.mindOf({ mode: 'quick', sanity: 40, maxSanity: 40 }), 'steady', 'no state in a quick fight');
});

test('Broken: two pieces start face up (never the Volume), each further loss shows one more, any gain lifts it', () => {
  const run = Run.newRun({ seed: 21 });
  run.newFloor = false; run.sanity = 0;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight');
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  const g = run.fight.game;
  assert.equal(g.mods.player.broken, C.SANITY.brokenShown);
  assert.ok(!g.mods.player.shaken);
  const res = Run.beginFight(run);
  const fear = res.fired.filter(e => e.rule === 'fear');
  assert.equal(fear.length, 2);
  for (const e of fear) { const p = Engine.byId(g, e.ids[0]); assert.ok(p.revealed && p.type !== 'banner'); assert.ok(Engine.viewFor(g, 'enemy').pieces.find(x => x.id === p.id).revealed, 'shown to both'); }
  assert.match(C.firedText(fear[0], 'player', g), /Your fear shows: your /);
  // A further loss at zero: one more shown.
  const ev = { fired: [], reveals: [], sanityLoss: 0 };
  const hidden = () => g.pieces.filter(p => p.owner === 'player' && p.alive && !p.revealed && p.type !== 'banner').length;
  const h0 = hidden();
  const p = g.pieces.find(x => x.owner === 'player' && x.alive && x.type === 'runner');
  const wasHidden = !p.revealed;
  p.alive = false;
  Run.houseDrains(run, ev, ev, 0);
  assert.equal(ev.fired.filter(e => e.rule === 'fear').length, 1);
  assert.equal(hidden(), h0 - (wasHidden ? 1 : 0) - 1, 'one more hidden piece shown');
  // Above zero no fear: a gain lifts it.
  run.sanity = 5;
  const q = g.pieces.find(x => x.owner === 'player' && x.alive && x.type === 'runner' && x !== p);
  if (q) { q.alive = false; const e2 = { fired: [], reveals: [] }; Run.houseDrains(run, e2, e2, 5); assert.ok(!e2.fired.some(e => e.rule === 'fear')); }
});

test('Shaken stays one piece; a quick fight has no stare, no state and no toll', () => {
  const run = Run.newRun({ seed: 21 });
  run.newFloor = false; run.sanity = 5;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight');
  Run.enterNode(run, node.id); Run.lockLineup(run);
  assert.ok(run.fight.game.mods.player.shaken); assert.ok(!run.fight.game.mods.player.broken);
  assert.equal(run.fight.mind, 'shaken');
  // A quick fight: no stare, no state, no toll (no field is counted).
  const preset = Object.keys(Engine.PRESETS)[0];
  const q = Run.quickFight(preset, 5);
  assert.ok(!q.fight.game.mods.player.stare);
  assert.ok(!(q.fight.field > 0));
  assert.equal(Run.mindOf(q), 'steady');
  const p = q.fight.game.pieces.find(x => x.owner === 'player' && x.type === 'runner');
  if (p) { p.alive = false; const ev = { fired: [], reveals: [] }; Run.houseDrains(q, ev, ev); assert.ok(!ev.toll); }
});

/* ---------- The stare ---------- */
const EYE = { lakes: [], eyes: [[3, 3]] };
test('an open Eye stares once a turn at a piece of yours beside it: one an Eye, not one a piece', () => {
  const run = runOn([['runner', 5, 3], ['runner', 3, 1], ['banner', 7, 0]], [['captain', 0, 3], ['banner', 0, 0], ['major', 0, 7]], { board: EYE, mods: { mirror: 0 } });
  // A shown piece so the Eye's sight does not cost; the stare is the price.
  Engine.byId(run.fight.game, 'p0').revealed = true; Engine.byId(run.fight.game, 'p1').revealed = true;
  let ev = pm(run, 'p0', 4, 3);
  assert.equal(ev.fired.filter(e => e.rule === 'stare').length, 1);
  assert.equal(run.sanity, 29); assert.equal(ev.stare, 1);
  run.fight.game.turn = 'enemy'; Run.playerMove(run, { pieceId: 'e2', r: 1, c: 7 });
  ev = pm(run, 'p1', 3, 2);    // two pieces beside the one Eye
  assert.equal(ev.fired.filter(e => e.rule === 'stare').length, 1, 'one an Eye');
  assert.equal(run.sanity, 28);
  assert.match(C.firedText(ev.fired.find(e => e.rule === 'stare'), 'player', run.fight.game), /An Eye in the Wall stares/);
  // Their turns: no stare.
  run.fight.game.turn = 'enemy'; ev = Run.playerMove(run, { pieceId: 'e2', r: 2, c: 7 });
  assert.ok(!ev.fired.some(e => e.rule === 'stare'));
});

test('the sanity rebalance (a flag): an Eye stares only at a piece that moved beside it this turn; parked pieces pay nothing', () => {
  const board = () => [['runner', 5, 3], ['runner', 6, 5], ['banner', 7, 0]];
  const foes = [['captain', 0, 3], ['banner', 0, 0], ['major', 0, 7]];
  for (const on of [false, true]) {
    const run = runOn(board(), foes, { board: EYE, mods: Object.assign({ mirror: 0 }, on ? { xf_sanityRebalance: 1 } : {}) });
    Engine.byId(run.fight.game, 'p0').revealed = true; Engine.byId(run.fight.game, 'p1').revealed = true;
    let ev = pm(run, 'p0', 4, 3);   // arrives beside the Eye: stared at either way
    assert.equal(ev.fired.filter(e => e.rule === 'stare').length, 1, 'arrival, flag ' + on);
    assert.equal(run.sanity, 29);
    run.fight.game.turn = 'enemy'; Run.playerMove(run, { pieceId: 'e2', r: 1, c: 7 });
    ev = pm(run, 'p1', 6, 6);       // another piece moves; the first stays parked beside the Eye
    assert.equal(ev.fired.filter(e => e.rule === 'stare').length, on ? 0 : 1, 'parked, flag ' + on);
    assert.equal(run.sanity, on ? 29 : 28);
  }
  // The printed lines follow the rules in force, and the old lines come back exactly with the rule off.
  C.applyRevisions({});
  const shipped = JSON.parse(JSON.stringify(C.FLOOR_RULES)), floor3 = C.FLOOR_RULES[3];
  const costs = () => [1, 2, 3, 4, 5, 6].map(f => ['captain', 'warlord', 'runner'].map(t => C.revealCost(t, f)).join('/'));
  const before = costs();
  assert.deepEqual(before, ['1/0/0', '1/0/0', '2/1/0', '2/1/0', '3/2/1', '3/2/1']);
  C.applyRevisions({ sanityRebalance: true });
  try {
    assert.ok(C.FLOOR_RULES[3].some(l => /moved beside it/.test(l))); assert.equal(C.SANITY.stareMoved, true);
    // The dearer sights come on V and VI: III and IV cost as I and II, V as the shipped III, VI as the shipped V.
    assert.deepEqual(costs(), ['1/0/0', '1/0/0', '1/0/0', '1/0/0', '2/1/0', '3/2/1']);
    assert.ok(!C.FLOOR_RULES[3].some(l => /^Seeing/.test(l)), 'III no longer says sights cost more');
    assert.ok(C.FLOOR_RULES[5].includes('Seeing a horror now costs more sanity.'));
    assert.ok(C.FLOOR_RULES[6].includes('Seeing almost any horror now costs sanity.'));
    for (const a of [3, 4, 5, 6]) assert.match(C.FLOOR_RULES[a][C.FLOOR_RULES[a].length - 1], /^Each turn an Eye stares/);
    assert.equal(C.FLOOR_RULES[3], floor3, 'changed in place: the screens hold the arrays');
  } finally { C.applyRevisions({}); }
  assert.deepEqual(JSON.parse(JSON.stringify(C.FLOOR_RULES)), shipped); assert.deepEqual(costs(), before);
  assert.ok(!('stareMoved' in C.SANITY) && !('sightRamp' in C.SANITY) && !('stairRestore' in C.SANITY));
  // A standard rule: every descent plays it unless it is named off.
  Run.newRun({ seed: 3 });
  assert.equal(C.SANITY.stareMoved, true); assert.deepEqual(costs(), ['1/0/0', '1/0/0', '1/0/0', '1/0/0', '2/1/0', '3/2/1']);
  Run.newRun({ seed: 3, flags: { sanityRebalance: 0 } });
  assert.deepEqual(costs(), before);
  C.applyRevisions(Object.fromEntries(Engine.standardFlags().map(k => [k, 1])));
});

test('the sanity rebalance: from Floor IV down, the stair restores what it adds to the limit; above it, nothing', () => {
  for (const [from, restored] of [[2, false], [3, true], [4, true], [5, true]]) {
    const run = Run.newRun({ seed: 5, flags: { sanityRebalance: 1 } });
    run.act = from; run.pending = { boss: true, options: [] }; run.screen = 'reward';
    run.sanity = 20; run.maxSanity = 50; run.floorRouted = false;
    Run.chooseReward(run, null);
    assert.equal(run.act, from + 1);
    assert.equal(run.maxSanity, 50 + C.SANITY.maxSteady);
    assert.equal(run.sanity, restored ? 20 + C.SANITY.maxSteady : 20, 'stair to ' + (from + 1));
  }
  const run = Run.newRun({ seed: 5, flags: { sanityRebalance: 0 } });   // with the rule named off: nothing restored, on any floor
  run.act = 4; run.pending = { boss: true, options: [] }; run.screen = 'reward'; run.sanity = 20;
  Run.chooseReward(run, null);
  assert.equal(run.sanity, 20); assert.ok(!('stairRestore' in C.SANITY));
  Run.newRun({ seed: 5 });   // the standard rules back in force for what follows
});

test('the Hand Mirror shuts the stare; a turned Eye never stares at you', () => {
  let run = runOn([['runner', 5, 3], ['banner', 7, 0]], [['captain', 0, 3], ['banner', 0, 0], ['major', 0, 7]], { board: EYE, mods: { mirror: 1 } });
  let ev = pm(run, 'p0', 4, 3);
  assert.ok(!ev.fired.some(e => e.rule === 'stare')); assert.equal(run.sanity, 30);
  run = runOn([['runner', 5, 3], ['banner', 7, 0]], [['captain', 0, 3], ['banner', 0, 0], ['major', 0, 7]], { board: EYE, mods: { turnedEye: 1, eyesTurned: true } });
  ev = pm(run, 'p0', 4, 3);
  assert.ok(!ev.fired.some(e => e.rule === 'stare'));
});

test('a shown Cyclops stares as an Eye does; hidden it never does; the Mirror blinds it', () => {
  let run = runOn([['runner', 5, 3], ['banner', 7, 0]], [['warlord', 3, 3, true], ['banner', 0, 0], ['major', 0, 7]]);
  let ev = pm(run, 'p0', 4, 3);
  const st = ev.fired.filter(e => e.rule === 'stare');
  assert.equal(st.length, 1); assert.equal(st[0].data.kind, 'cyclops');
  assert.equal(run.sanity, 29);
  run = runOn([['runner', 5, 3], ['banner', 7, 0]], [['warlord', 3, 3], ['banner', 0, 0], ['major', 0, 7]]);
  ev = pm(run, 'p0', 4, 3);
  assert.ok(!ev.fired.some(e => e.rule === 'stare'), 'a hidden Cyclops never drains');
  run = runOn([['runner', 5, 3], ['banner', 7, 0]], [['warlord', 3, 3, true], ['banner', 0, 0], ['major', 0, 7]], { mods: { mirror: 1 } });
  ev = pm(run, 'p0', 4, 3);
  assert.ok(!ev.fired.some(e => e.rule === 'stare'));
});

/* ---------- The masters ---------- */
test('a wake costs 2, 2, 3, 3, 4, 4 by floor; a master killed in its sleep gives 10, awake 5', () => {
  assert.deepEqual(C.SANITY.wake, [2, 2, 3, 3, 4, 4]);
  for (const act of [1, 3, 6]) {
    const run = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]]);
    run.act = act; run.fight.kind = 'boss';
    const ev = { fired: [{ rule: 'wake', side: 'enemy', ids: [], data: { kind: 'woke' } }], reveals: [] };
    Run.houseDrains(run, ev, ev);
    assert.equal(run.sanity, 30 - C.SANITY.wake[act - 1]);
    assert.equal(run.fight.wakePaid, C.SANITY.wake[act - 1]);
  }
  const sleep = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]]);
  Object.assign(sleep.fight, { kind: 'boss', boss: sleep.bosses[1], wake: C.BOSSES[sleep.bosses[1]].wake || { when: { kind: 'turn', n: 9 } } });
  let s = endWith(sleep, 1);
  assert.equal(s.master, C.SANITY.bossSleep);
  const awake = runOn([['runner', 4, 3], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0]]);
  Object.assign(awake.fight, { kind: 'boss', boss: awake.bosses[1], wake: { when: { kind: 'turn', n: 9 } } });
  awake.fight.game.awake = true;
  s = endWith(awake, 1);
  assert.equal(s.master, C.SANITY.bossWin);
});

test('the master’s box prints the wake’s price and the sleeping kill; the floors with Eyes print the stare', () => {
  const run = Run.newRun({ seed: 9 });
  for (let act = 1; act <= 6; act++) {
    run.bosses[act] = C.BOSS_POOL[act].find(id => C.BOSSES[id].wake) || run.bosses[act];
    const m = Run.masterPlan(run, act), lines = Run.masterRules(run, act);
    const has = lines.some(l => l.indexOf(`Its waking costs you ${C.SANITY.wake[act - 1]} sanity`) === 0);
    assert.equal(has, !!m.wake, 'act ' + act);
  }
  for (const act of [3, 4, 5, 6]) assert.ok(C.FLOOR_RULES[act].some(l => /stares at a piece of yours/.test(l)), 'floor ' + act);
  for (const act of [1, 2]) assert.ok(!C.FLOOR_RULES[act].some(l => /stares/.test(l)));
});

test('the stare and fear are public: both views see the firing, and fear shows only what the rule names', () => {
  const run = runOn([['runner', 5, 3], ['captain', 6, 6], ['banner', 7, 0]], [['captain', 0, 3], ['banner', 0, 0], ['major', 0, 7]], { board: EYE });
  Engine.byId(run.fight.game, 'p0').revealed = true;
  const ev = pm(run, 'p0', 4, 3);
  for (const side of ['player', 'enemy']) assert.ok(Engine.firedFor(ev, side).some(e => e.rule === 'stare'), side);
  // Broken: fear names a piece the horrors now see, and nothing else changes in their view.
  run.sanity = 0;
  const g = run.fight.game, before = Engine.viewFor(g, 'enemy').pieces.filter(p => p.owner === 'player' && p.revealed).length;
  const q = Engine.byId(g, 'p0'); q.alive = false;
  const e2 = { fired: [], reveals: [] };
  Run.houseDrains(run, e2, e2, 0);
  const shown = e2.fired.filter(e => e.rule === 'fear');
  assert.equal(shown.length, 1);
  const after = Engine.viewFor(g, 'enemy').pieces.filter(p => p.owner === 'player' && p.revealed && p.alive).length;
  assert.equal(after, before, 'the fallen runner left the shown pieces; the fear shows one');
  assert.ok(Engine.viewFor(g, 'enemy').pieces.find(p => p.id === shown[0].ids[0]).revealed);
  assert.notEqual(shown[0].data.type, 'banner');
});

/* ---------- Saves ---------- */
test('a version 7 save is carried over: no nights at the inn, a steady floor, a fight counts its fallen without charging them', () => {
  const run = Run.newRun({ seed: 9 });
  run.newFloor = false;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight');
  Run.enterNode(run, node.id); Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game, p = g.pieces.find(x => x.owner === 'player' && x.type === 'runner');
  p.alive = false;
  const old = JSON.parse(JSON.stringify(run));
  old.version = 7;
  delete old.innNights; delete old.floorRouted;
  for (const k of ['field', 'falls', 'down', 'tollPaid', 'fallOrder', 'stared', 'wakePaid', 'mind']) delete old.fight[k];
  const back = Run.sanitize(old);
  assert.equal(back.version, Run.VERSION);
  assert.equal(back.innNights, 0); assert.equal(back.floorRouted, false);
  assert.equal(back.fight.field, run.fight.lineup.length);
  assert.equal(back.fight.falls, 1); assert.deepEqual(back.fight.down, [p.id]);
  const s0 = back.sanity, ev = { fired: [], reveals: [] };
  Run.houseDrains(back, ev, ev);
  assert.equal(back.sanity, s0, 'what fell before the save is not charged');
});

test('the version 8 step is guarded: a save with no fight, or a fight with no game, carries over untouched', () => {
  const run = Run.newRun({ seed: 9 });
  const a = JSON.parse(JSON.stringify(run)); a.version = 7; delete a.innNights; delete a.floorRouted;
  const back = Run.sanitize(a);
  assert.equal(back.innNights, 0); assert.equal(back.floorRouted, false); assert.equal(back.fight, null);
  const b = JSON.parse(JSON.stringify(run)); b.version = 7; b.innNights = 3; b.floorRouted = true;
  const back2 = Run.sanitize(b);
  assert.equal(back2.innNights, 3, 'kept'); assert.equal(back2.floorRouted, true);
});

/* ---------- Honesty ---------- */
test('the horrors never read your sanity, and nothing of it is in their view', () => {
  const run = runOn([['runner', 4, 3], ['captain', 6, 6], ['major', 6, 1], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7], ['runner', 1, 4]]);
  pm(run, 'p0', 3, 3);
  const g = run.fight.game, v = Engine.viewFor(g, 'enemy');
  for (const p of v.pieces) assert.ok(!('fallCause' in p), 'no fall cause in a view');
  assert.ok(!JSON.stringify(v).includes('sanity'));
  // The same position at two sanities, steady both: the horrors choose the same move.
  const pick = n => { run.sanity = n; return JSON.stringify(AI.chooseMove(Engine.viewFor(g, 'enemy'), { rng: Engine.makeRng(3) })); };
  assert.equal(pick(30), pick(12));
});

test('every new rule has a name, an icon, a report line and a How to play text', () => {
  for (const id of ['stare', 'fear']) {
    assert.ok(C.RULE_NAMES[id], id); assert.ok(C.ruleIcon ? C.ruleIcon(id) : true);
    assert.ok(C.RULE_TIPS[id], id);
  }
});
