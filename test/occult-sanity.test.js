'use strict';
/* The occult overhaul's Milestone 1, the sanity foundation (docs/SANITY.md section 23): the sanity accounts (every
 * change by class and source, as asked and as it came to) and the flag Sanity for small armies (sanityFoundation): the
 * rout's floors for small fields, casualties counted once a soldier, the near-destruction rout, the victory's own
 * sanity, the limited roll call at two, the Listeners' cap and its once-a-turn variant, a sighting paid once a fight,
 * Broken's fear once a turn, and the Order's deferred due. Like every flag it is a base rule (the owner, 7 Dec 2026:
 * "I want everything implemented into the game as the base rules"), played in every descent; named off (or under the
 * classic rules) every fight plays as before. The rules are tested with every flag on (the game players get), against
 * every flag but this one.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

// Every flag on is the game players get (the owner, 7 Dec 2026: "All is all that matters as these new rules are
// becoming integrated into the game"): each rule is tested with every flag, against every flag but this one.
const FLAG = ['all'];
const OFF = ['all', '-sanityFoundation'];
/* A hand-set 8x8 board in battle: pieces as [type, r, c, shown]; yours carry units, so they are soldiers of the roster. */
function hand(player, enemy, mods) {
  const army = list => list.reduce((a, [t]) => { a[t] = (a[t] || 0) + 1; return a; }, {});
  const s = Engine.createGame({ cols: 8, rows: 8, deployRows: 2, maxTurns: 60, armies: { player: army(player), enemy: army(enemy) }, mods: mods || {} });
  const mk = (id, owner, [type, r, c, shown]) => ({ id, owner, type, r, c, alive: true, revealed: !!shown, seen: shown ? 'fight' : null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: owner === 'player' ? (type === 'banner' ? 'tome' : 'u' + id) : null });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  Engine.startBattle(s, {});
  return s;
}
/* A descent's fight, locked and begun, with a hand-set board in its place. opts.flags: the run's flags. */
function runOn(player, enemy, opts) {
  opts = opts || {};
  const run = Run.newRun({ seed: opts.seed || 11, start: opts.start || 'grandarmy', flags: opts.flags });
  run.newFloor = false;
  if (!opts.seeCosts) run.relics.push('torn_page');   // the Leaf: no sighting costs, so each check reads the toll alone
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  run.map.rows.forEach(r => r.forEach(n => { if (n.id === node.id) n.kind = 'fight'; }));
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  Run.beginFight(run);
  run.fight.game = hand(player, enemy, { player: opts.mods || {}, enemy: {} });
  Object.assign(run.fight, { field: opts.field || 6, falls: 0, down: [], tollPaid: 0, fallOrder: [], stared: 0, wakePaid: 0 });
  delete run.fight.fellUnits; delete run.fight.distinctFallen; delete run.fight.casualtyKeys; delete run.fight.casualtyBook;
  run.sanity = opts.sanity != null ? opts.sanity : 30; run.maxSanity = opts.max || 40;
  return run;
}
const pm = (run, id, r, c) => Run.playerMove(run, { pieceId: id, r, c });
/* A soldier falls (or rises) outside a move, as a rule would make it: the run accounts for it at once. */
function fell(run, id, s0) {
  const p = Engine.byId(run.fight.game, id), before = run.sanity;
  p.alive = false;
  const ev = { fired: [], reveals: [] };
  Run.houseDrains(run, ev, ev, s0);
  return { paid: before - run.sanity, ev };
}
function rise(run, id) {
  Engine.byId(run.fight.game, id).alive = true;
  const ev = { fired: [], reveals: [] };
  Run.houseDrains(run, ev, ev);
}
function win(run) {
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  return Run.endFight(run);
}
const SIX = [['runner', 4, 0], ['runner', 4, 1], ['runner', 4, 2], ['runner', 4, 3], ['runner', 4, 4], ['runner', 4, 5], ['banner', 7, 0]];
const THEM = [['captain', 0, 3], ['banner', 0, 0], ['major', 0, 7]];
// The shipped levers again: a run under the classic rules, without the flag (a plain run plays every flag, this one too).
const off = () => Run.newRun({ seed: 1, flags: ['classic'] });

/* ---------- The levers ---------- */
test('without the flag the levers are absent and the rout, the Listeners and a rout read as shipped', () => {
  Run.newRun({ seed: 1, flags: OFF });
  for (const k of Object.keys(C.SANITY_FOUNDATION.sanity)) assert.equal(C.SANITY[k], undefined, 'every other flag on: ' + k);
  off();
  for (const k of Object.keys(C.SANITY_FOUNDATION.sanity)) assert.equal(C.SANITY[k], undefined, k);
  for (let n = 1; n <= 20; n++) {
    const L = C.routLines(n);
    assert.equal(L.q, Math.ceil(n / 4)); assert.equal(L.h, Math.ceil(n / 2)); assert.equal(L.few, L.q);
    for (let f = 0; f <= n; f++) {
      assert.equal(C.routOf(f, n), f > L.h ? 2 : f > L.q ? 1 : 0);
      assert.equal(C.routedBy(f, n), f > L.h);
    }
  }
  assert.equal(C.listenerCharge(3), 3);
  // A base rule like every flag (Engine.standardFlags), though not one of the first three marked standard.
  assert.equal(Engine.XFLAGS.sanityFoundation.standard, undefined, 'not one of the first three marked standard');
  assert.ok(Engine.standardFlags().includes('sanityFoundation'), 'a base rule');
  assert.equal(Run.newRun({ seed: 1 }).flags.sanityFoundation, 1, 'a plain descent plays it');
  off();
});

test('the flag: the rout starts past three (or a quarter) and its severe line past four (or half); a few is two (or a quarter)', () => {
  Run.newRun({ seed: 1, flags: FLAG });
  const row = n => Array.from({ length: n }, (_, i) => C.routOf(i + 1, n));
  assert.deepEqual(row(5), [0, 0, 0, 1, 2]);
  assert.deepEqual(row(6), [0, 0, 0, 1, 2, 2]);
  assert.deepEqual(row(8), [0, 0, 0, 1, 2, 2, 2, 2]);
  assert.deepEqual(row(10), [0, 0, 0, 1, 1, 2, 2, 2, 2, 2]);
  assert.deepEqual(row(13).slice(0, 9), [0, 0, 0, 0, 1, 1, 1, 2, 2], 'a large field keeps its quarter and half');
  assert.deepEqual(row(20).slice(0, 12), [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2]);
  assert.deepEqual([4, 5, 8, 13, 20].map(n => C.routLines(n).few), [2, 2, 2, 4, 5]);
  // A Haunt (a rout survived) needs five casualties in a field of eight or fewer; three quarters of a small field routs it.
  assert.deepEqual([2, 3, 4, 5, 6, 8, 10, 13].map(n => Array.from({ length: n + 1 }, (_, f) => f).find(f => C.routedBy(f, n))), [2, 3, 3, 4, 5, 5, 6, 8]);
  assert.equal(C.listenerCharge(1), 1); assert.equal(C.listenerCharge(5), 2);
  // The flag alone (under the classic rules otherwise) puts the same levers in force.
  const levers = JSON.stringify(Object.keys(C.SANITY_FOUNDATION.sanity).map(k => C.SANITY[k]));
  Run.newRun({ seed: 1, flags: ['classic', 'sanityFoundation'] });
  assert.equal(JSON.stringify(Object.keys(C.SANITY_FOUNDATION.sanity).map(k => C.SANITY[k])), levers);
  off();
  assert.equal(C.SANITY.victory, undefined, 'a run without the flag takes the levers away again');
});

/* ---------- Casualties counted once a soldier ---------- */
test('a soldier that falls and rises again counts once toward the rout, the roll call and a Haunt', () => {
  // Under the flag: one runner falls four times. Each fall pays its toll and nothing more; the win pays the roll call.
  let run = runOn(SIX, THEM, { flags: FLAG });
  const paid = [];
  for (let i = 0; i < 4; i++) { paid.push(fell(run, 'p0').paid); if (i < 3) rise(run, 'p0'); }
  assert.deepEqual(paid, [1, 1, 1, 1]);
  assert.equal(run.fight.falls, 4, 'every fall is still counted');
  assert.equal(Run.casualtiesOf(run.fight), 1);
  let s = win(run);
  assert.deepEqual([s.casualties.falls, s.casualties.distinct, s.casualties.repeats, s.casualties.restored, s.casualties.counted, s.casualties.final], [4, 1, 3, 3, 1, 1]);
  assert.equal(s.rollCall, C.SANITY.rollCall.few); assert.equal(s.victory, 2);
  assert.ok(!s.routed && !s.haunted); assert.equal(run.haunts, 0);
  // Without the flag the same four falls are four casualties: the rout's surcharges, no roll call, a rout and a Haunt.
  run = runOn(SIX, THEM, { flags: OFF });
  paid.length = 0;
  for (let i = 0; i < 4; i++) { paid.push(fell(run, 'p0').paid); if (i < 3) rise(run, 'p0'); }
  assert.deepEqual(paid, [1, 1, 2, 3]);
  s = win(run);
  assert.ok(!s.rollCall && !s.victory);
  assert.ok(s.routed && s.haunted); assert.equal(run.haunts, 1);
});

test('a repeated fall pays the surcharge the fight has reached, and moves no line (repeatRout)', () => {
  let run = runOn(SIX, THEM, { flags: FLAG });
  assert.deepEqual(['p0', 'p1', 'p2', 'p3'].map(id => fell(run, id).paid), [1, 1, 1, 2], 'the fourth soldier is past three: +1');
  rise(run, 'p0');
  assert.equal(fell(run, 'p0').paid, 2, 'four soldiers fallen still: +1 on the repeat');
  assert.equal(Run.casualtiesOf(run.fight), 4);
  assert.equal(fell(run, 'p4').paid, 3, 'the fifth soldier is past four: +2');
  // The lever off: a repeat pays its toll alone.
  run = runOn(SIX, THEM, { flags: FLAG });
  C.SANITY.repeatRout = false;
  ['p0', 'p1', 'p2', 'p3'].forEach(id => fell(run, id));
  rise(run, 'p0');
  assert.equal(fell(run, 'p0').paid, 1);
  off();
});

test('falls on a move count by the engine’s casualty list: a soldier killed attacking counts once', () => {
  const run = runOn([['runner', 4, 3], ['runner', 3, 4], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { flags: FLAG });
  const ev = pm(run, 'p0', 3, 3);
  assert.equal(ev.attack.result, 'defender');
  assert.equal(Run.casualtiesOf(run.fight), 1);
  assert.deepEqual(run.fight.distinctFallen, ['up0']);
});

/* ---------- The near-destruction rout and Haunts ---------- */
test('a Haunt needs five casualties in a small field; three quarters of a field of five routs it', () => {
  // Six fielded: four fallen is no rout under the flag (it was, as shipped); five is.
  let run = runOn(SIX, THEM, { flags: FLAG });
  ['p0', 'p1', 'p2', 'p3'].forEach(id => fell(run, id));
  let s = win(run);
  assert.ok(!s.routed); assert.equal(run.haunts, 0);
  run = runOn(SIX, THEM, { flags: FLAG });
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach(id => fell(run, id));
  s = win(run);
  assert.ok(s.routed && s.haunted); assert.equal(run.haunts, 1);
  // Five fielded: four fallen routs it (near destruction), though four is not past the severe line.
  run = runOn(SIX, THEM, { flags: FLAG, field: 5 });
  ['p0', 'p1', 'p2', 'p3'].forEach(id => fell(run, id));
  s = win(run);
  assert.ok(s.routed && s.haunted);
  assert.equal(run.floorRouted, true, 'and the floor’s limit rises less');
  // The lever off: no near-destruction rout.
  run = runOn(SIX, THEM, { flags: FLAG, field: 5 });
  C.SANITY.nearRout = 0;
  ['p0', 'p1', 'p2', 'p3'].forEach(id => fell(run, id));
  assert.ok(!win(run).routed);
  off();
});

/* ---------- The victory and the roll call ---------- */
test('every won fight returns 2 besides the roll call; Laudanum and the Roll of Names never multiply it', () => {
  let run = runOn(SIX, THEM, { flags: FLAG });
  let s = win(run);
  assert.equal(s.rollCall, 6); assert.equal(s.victory, 2); assert.equal(run.sanity, 38);
  assert.equal(s.accounts.srcs.victory, 2); assert.equal(s.accounts.srcs.rollCall, 6);
  run = runOn(SIX, THEM, { flags: FLAG });
  run.relics.push('laudanum', 'laudanum');
  run.lore = { rollNames: 1 };
  s = win(run);
  assert.equal(s.rollCall, 6 + 6 + 2, 'the roll call takes both');
  assert.equal(s.victory, 2, 'the victory takes neither');
  // A won fight past the roll call still returns its 2.
  run = runOn(SIX, THEM, { flags: FLAG });
  ['p0', 'p1', 'p2', 'p3'].forEach(id => fell(run, id));
  s = win(run);
  assert.ok(!s.rollCall); assert.equal(s.victory, 2);
});

test('no victory sanity on a lost fight or after the last master', () => {
  let run = runOn(SIX, THEM, { flags: FLAG });
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'enemy'; g.reason = 'banner';
  let s = Run.endFight(run);
  assert.ok(!s.victory && !s.rollCall);
  run = runOn(SIX, THEM, { flags: FLAG });
  run.act = C.ACTS.length; run.fight.kind = 'boss';
  s = win(run);
  assert.ok(!s.victory, 'the descent is won there');
  assert.ok(!s.rollCall);
});

test('two casualties still earn the limited roll call in a small field', () => {
  // Four fielded: a quarter is one, so two fallen earned nothing as shipped; under the flag two earn the limited call.
  let run = runOn(SIX, THEM, { flags: FLAG, field: 4 });
  ['p0', 'p1'].forEach(id => fell(run, id));
  assert.equal(win(run).rollCall, C.SANITY.rollCall.few);
  run = runOn(SIX, THEM, { field: 4, flags: OFF });
  ['p0', 'p1'].forEach(id => fell(run, id));
  assert.ok(!win(run).rollCall);
  run = runOn(SIX, THEM, { flags: FLAG, field: 4 });
  ['p0', 'p1', 'p2'].forEach(id => fell(run, id));
  assert.ok(!win(run).rollCall, 'three is past the few');
});

/* ---------- The Listeners ---------- */
test('the Listeners add at most 2 to a fall; the once-a-turn variant charges the first fall of a turn only', () => {
  const them = [['captain', 0, 3], ['seer', 0, 5], ['seer', 1, 5], ['seer', 1, 6, true], ['banner', 0, 0]];
  let run = runOn(SIX, them, { flags: FLAG });
  assert.equal(Run.tollNow(run, 'runner'), 3, 'the card counts the cap');
  assert.equal(fell(run, 'p0').paid, 3);
  run = runOn(SIX, them, { flags: OFF });
  assert.equal(fell(run, 'p0').paid, 4, 'without the flag: one a Listener');
  // The variant to compare.
  run = runOn(SIX, them, { flags: FLAG });
  C.SANITY.listenerTurn = true;
  assert.deepEqual([fell(run, 'p0').paid, fell(run, 'p1').paid], [3, 1]);
  run.fight.game.moves.player++;
  assert.equal(fell(run, 'p2').paid, 3, 'a new turn: the first fall pays again');
  off();
});

/* ---------- Sightings ---------- */
test('a horror hidden and seen again in a fight costs no second sighting', () => {
  const build = flags => {
    const run = runOn([['runner', 4, 3], ['runner', 3, 4], ['banner', 7, 0]], [['captain', 3, 3], ['banner', 0, 0], ['major', 0, 7]], { flags, seeCosts: true });
    assert.equal(C.revealCost('captain', run.act), 1);
    const g = run.fight.game, e = Engine.byId(g, 'e0'), s0 = run.sanity;
    pm(run, 'p0', 3, 3);
    const first = s0 - run.sanity;
    Object.assign(e, { revealed: false, seen: null });   // hidden again (a mask, the Planchette, a shuffle of faces)
    g.turn = 'player';
    const s1 = run.sanity;
    pm(run, 'p1', 3, 3);
    return { first, second: s1 - run.sanity, run };
  };
  const on = build(FLAG);
  assert.deepEqual([on.first, on.second], [2, 1], 'the first: toll 1 and sight 1; the second: the toll alone');
  assert.equal(on.run.fight.sightRepeats, 1);
  const shipped = build(OFF);
  assert.deepEqual([shipped.first, shipped.second], [2, 2]);
  off();
});

/* ---------- Broken's fear ---------- */
test('Broken shows at most one piece a turn under the flag, however many losses the turn holds', () => {
  const mine = [['runner', 4, 0], ['runner', 4, 1], ['runner', 4, 2], ['captain', 5, 3], ['major', 5, 4], ['colonel', 5, 5], ['banner', 7, 0]];
  const shown = run => run.fight.game.pieces.filter(p => p.owner === 'player' && p.alive && p.revealed).length;
  let run = runOn(mine, THEM, { flags: FLAG, sanity: 0 });
  const fears = [fell(run, 'p0', 0), fell(run, 'p1', 0)].map(x => x.ev.fired.filter(e => e.rule === 'fear').length);
  assert.deepEqual(fears, [1, 0]);
  assert.equal(shown(run), 1);
  assert.equal(run.fight.fearHeld, 1);
  run.fight.game.moves.player++;
  assert.equal(fell(run, 'p2', 0).ev.fired.filter(e => e.rule === 'fear').length, 1, 'the next turn shows one more');
  run = runOn(mine, THEM, { sanity: 0, flags: OFF });
  assert.deepEqual([fell(run, 'p0', 0), fell(run, 'p1', 0)].map(x => x.ev.fired.filter(e => e.rule === 'fear').length), [1, 1], 'without the flag: one a loss');
  off();
});

/* ---------- Turn timing ---------- */
test('an earned extra action is no completed turn: the turn counters move once, when the turn passes', () => {
  // The grant system's own position (test/grants.test.js): Forward! and the Storming Ladder's step in one turn.
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null });
  [['captain', 4, 2], ['major', 5, 0], ['runner', 5, 5], ['banner', 5, 3]].forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  [['runner', 3, 2], ['banner', 0, 0], ['major', 0, 5]].forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle'; s.turn = 'player';
  Object.assign(s.mods.player, { forward: 1, breakthrough: 1, xf_grants: 1 });
  Engine.fillUses(s);
  const m0 = s.moves.player, t0 = s.turnCount || 0;
  const go = (id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
  Engine.useAction(s, 'player', 'forward', null);
  go('p0', 3, 2);
  assert.equal(s.turn, 'player'); assert.equal(s.moves.player, m0);
  go('p1', 4, 0);
  assert.equal(s.turn, 'player'); assert.equal(s.moves.player, m0, 'an extra move is not a turn');
  go('p0', 3, 3);
  assert.equal(s.turn, 'enemy');
  assert.equal(s.moves.player, m0 + 1, 'one completed turn');
  assert.equal(s.turnCount || 0, t0, 'the round counts when the horrors have answered');
});

/* ---------- The accounts ---------- */
test('the accounts: every change by class and source, as asked and as it came to', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy' });
  run.sanity = 2; run.maxSanity = 40;
  Run.sanity(run, -5, 'spend', 'steel');
  assert.deepEqual(run.sanityAccounts.kinds.spend, { n: 1, asked: -5, got: -2 }, 'a price met from two points');
  Run.sanity(run, 50, 'recovery', 'inn');
  assert.deepEqual(run.sanityAccounts.kinds.recovery, { n: 1, asked: 50, got: 40 }, 'clamped at the limit');
  // A stake refunded nets to nothing; lore is the limit, never spending.
  run.sanity = 30;
  Run.sanity(run, -4, 'spend', 'witness');
  Run.sanity(run, 4, 'refund', 'witness');
  assert.deepEqual(Run.sanitySpent(run.sanityAccounts), { gross: 6, refunded: 4, net: 2 });
  run.screen = 'reading'; run.pending = { shelves: [{ kind: 'lore', id: 'rollNames' }], sold: [] };
  const max = run.maxSanity;
  Run.sanity(run, 40);
  Run.buyReading(run, 0);
  assert.equal(run.maxSanity, max - 5);
  assert.equal(run.sanityAccounts.max.cut, 5);
  assert.equal(run.sanityAccounts.kinds.limit.got, -5);
  assert.equal(Run.sanitySpent(run.sanityAccounts).gross, 6, 'lore is not spending');
  for (const k of Object.keys(run.sanityAccounts.kinds)) assert.ok(Run.SANITY_KINDS.includes(k), k);
});

test('the Hathorne Hill Well halves a recovery: asked +4, got +2', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy', flags: ['wellOfMadness'] });
  run.relics.push('well_of_madness');
  run.sanity = 10; run.maxSanity = 40;
  Run.sanity(run, 4, 'recovery', 'rest');
  assert.equal(run.sanity, 12);
  assert.deepEqual(run.sanityAccounts.kinds.recovery, { n: 1, asked: 4, got: 2 });
});

test('a fall’s parts are paid as one change and recorded apart: toll, rout, Listeners; the fight logs its events', () => {
  const run = runOn(SIX, [['captain', 0, 3], ['seer', 0, 5], ['banner', 0, 0]], { flags: FLAG });
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach(id => fell(run, id));
  const a = run.fight.sanityAccounts;
  assert.equal(a.kinds.toll.got, -5);
  assert.equal(a.kinds.listener.got, -5);
  assert.equal(a.kinds.rout.got, -(1 + 2));
  assert.ok(a.log.every(([kind, , asked, got]) => Run.SANITY_KINDS.includes(kind) && Math.sign(got) <= 0 && asked <= 0));
  assert.equal(run.sanity, 30 - 13);
  // Clamped at zero: the parts share what was actually paid, in order.
  const poor = runOn(SIX, [['captain', 0, 3], ['seer', 0, 5], ['banner', 0, 0]], { flags: FLAG, sanity: 1 });
  fell(poor, 'p0');
  assert.deepEqual([poor.fight.sanityAccounts.kinds.toll, poor.fight.sanityAccounts.kinds.listener], [{ n: 1, asked: -1, got: -1 }, { n: 1, asked: -1, got: 0 }]);
});

test('the Order’s due stays deferred under the flag, its surcharge read by the flag’s lines', () => {
  const run = runOn([['captain', 4, 3], ['martyr', 4, 5], ['major', 4, 6], ['runner', 6, 1], ['banner', 7, 0]],
    [['warlord', 3, 3], ['warlord', 3, 5], ['warlord', 3, 6], ['banner', 0, 0], ['major', 0, 7]], { start: 'order', field: 4, flags: FLAG });
  pm(run, 'p0', 3, 3);
  run.fight.game.turn = 'player'; pm(run, 'p1', 3, 5);
  run.fight.game.turn = 'player'; pm(run, 'p2', 3, 6);
  assert.equal(run.sanity, 30, 'nothing as they fall');
  // Three soldiers in a field of four: none past three, so no surcharge; the Offering pays the 6's toll, the 4 owes 2.
  assert.deepEqual(Run.tideDue(run, run.fight.game), { due: 2, paid: 1 });
  const s = win(run);
  assert.equal(s.due, 2);
  assert.equal(s.accounts.kinds.due.got, -2);
});

test('the Hathorne Hill Well counts spending net of refunds: a Witness Page stake given back is taken back', () => {
  const run = runOn(SIX, THEM, { flags: FLAG });
  run.relics.push('well_of_madness');
  const stake = C.WITNESS_PAGE.stake;
  run.wellSpent = 3 + stake; run.wellStaked = stake;
  run.witnesses = ['up0']; run.fight.witnessAttacks = ['up0'];
  const s = win(run);
  assert.equal(s.witness.fulfilled, 1);
  assert.equal(run.wellSpent, 3, 'the refunded stake no longer counts');
  assert.equal(run.wellStaked, 0);
});

/* ---------- Honesty, saves ---------- */
test('the horrors never see the accounts or the casualty counts; a save keeps them', () => {
  const run = runOn(SIX, THEM, { flags: FLAG });
  fell(run, 'p0'); rise(run, 'p0'); fell(run, 'p0');
  const view = JSON.stringify(Engine.viewFor(run.fight.game, 'enemy'));
  for (const k of ['sanityAccounts', 'casualtyBook', 'distinctFallen', 'casualtyKeys', 'sighted', 'fearCycle']) assert.ok(!view.includes(k), k);
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'ai.js'), 'utf8');
  assert.ok(!/sanityAccounts|casualtyBook|distinctFallen/.test(src), 'the horrors’ code never reads them');
  const back = JSON.parse(JSON.stringify(run));
  Run.sanitize(back);
  assert.equal(Run.casualtiesOf(back.fight), 1);
  assert.deepEqual(back.fight.casualtyBook, run.fight.casualtyBook);
  rise(back, 'p0');
  assert.equal(fell(back, 'p1').paid, 1);
  assert.equal(Run.casualtiesOf(back.fight), 2);
  assert.equal(back.sanityAccounts.kinds.toll.got, run.sanityAccounts.kinds.toll.got - 1);
  off();
});

test('the flag is named and explained, and is a base rule of every descent', () => {
  const f = Engine.XFLAGS.sanityFoundation;
  assert.ok(f && f.name && f.text);
  assert.equal(f.group, 'core');
  const all = Run.newRun({ seed: 2, flags: ['all'] });
  assert.equal(all.flags.sanityFoundation, 1, 'every new rule includes it');
  assert.equal(C.SANITY.victory, 2);
  const plain = Run.newRun({ seed: 2 });
  assert.equal(plain.flags.sanityFoundation, 1, 'a plain descent plays it');
  assert.equal(C.SANITY.victory, 2);
  off();
});
