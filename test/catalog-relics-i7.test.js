'use strict';
/* The revised relic catalog, batch I7 (docs/RELIC_CATALOG.md): the Wrenhaven Watch's faction relics. The Watch-House
 * Map and the Wrenhaven Guillotine are actions (a counted use each, js/catalog-relics.js); the Salvager's Hook,
 * the Watch-House Roster and the Fever Ward Bell read a fall. The Widow's Web is consolidated into the Spare Spool
 * (main's, a standard rule since 7 Dec 2026: the docs say why); the wire relics read its segments. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, go, mine, fired } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

// The Salvager's Hook merged into the Watch-House Map (the relic audit, part 5b); its rule's key stays in KEYS.
const BATCH = ['invisible_labyrinth', 'watch_never_ends', 'wrenhaven_guillotine', 'bell_without_end'];
const KEYS = ['invisibleLabyrinth', 'salvagersHook', 'watchNeverEnds', 'guillotine', 'bellWithoutEnd'];
const byId = (s, id) => s.pieces.find(p => p.id === id);
const at = (s, r, c) => s.pieces.find(p => p.alive && p.r === r && p.c === c);
const act = (s, id, t) => { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; return Engine.useAction(s, 'player', id, t); };
const theirs = (s, id, r, c) => { s.turn = 'enemy'; s.extra.enemy = null; s.movedThisTurn.enemy = []; return go(s, id, r, c); };
// The Watch's own mods (the line advances, Draw the Wire), the relics', and a trap bag of `bag` salvage.
function watch(player, enemy, mods, bag) {
  const s = hand(player, enemy, { player: Object.assign({ layLine: true, drawWire: 1 }, mods || {}) });
  s.memo.player.trapBag = bag == null ? 3 : bag;
  return s;
}
const wire = (s, a, b) => act(s, 'drawWire', { by: a, at: b });

function descent(relics, start, seed) {
  const run = Run.newRun({ seed: seed || 33, start: start || 'watch', flags: ['group:catalog'] });
  run.act = 3; run.newFloor = false;
  for (const id of relics || []) run.relics.push(id);
  return run;
}
function fight(run) {
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run); Run.beginFight(run);
  return run.fight.game;
}
function win(run) {
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  return Run.endFight(run);
}

test('batch I7: every relic has its flag, icon, stack line and mod defaults, and is dealt only to the Watch with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.XFLAGS[R.flag].batch, 'I7', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.equal(R.party, 'watch', id);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text + ' ' + Engine.XFLAGS[R.flag].text), id);
    assert.equal(typeof C.FIRED[R.flag], 'function', id);
  }
  const w = Run.relicPool(descent([])), ga = Run.relicPool(descent([], 'grandarmy'));
  for (const id of BATCH) assert.ok(w.indexOf(id) >= 0 && ga.indexOf(id) < 0, id);
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'watch', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), [], 'the classic rules: none dealt');
  for (const id of BATCH) {
    const off = descent([], C.RELICS[id].party);
    Run.setFlags(off, ['-' + C.RELICS[id].flag]);
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
  // Flags off: the records give nothing.
  const off = C.relicEffects(BATCH, 'watch', {});
  for (const k of KEYS) assert.ok(!off.mods[k], k);
  // The wire reconnects as often as it is cut: a second copy adds nothing, so none is offered again.
  assert.equal(C.RELICS.watch_never_ends.stack.max, 1);
  // The Widow's Web is not built (consolidated into the Spare Spool): no record, no flag.
  assert.ok(!C.RELICS.widows_web && !Engine.XFLAGS.widowsWeb);
  // The report lines stand on entries of every kind, their data's fields missing included.
  for (const k of KEYS) for (const e of [{ rule: k, side: 'player', ids: [], data: {} }, { rule: k, side: 'enemy', ids: [], data: {} }])
    assert.equal(typeof C.FIRED[k](e, 'player', null), 'string', k);
});

/* ---------- The Watch-House Map ---------- */
const LAB = () => [['sapper', 4, 2], ['banner', 5, 5]];
const LAB_FOES = () => [['major', 0, 3], ['banner', 0, 0]];
test('The Watch-House Map: a soldier sets a shown Bell Snare beside it for a salvage, without a move, two a copy in each fight', () => {
  const s = watch(LAB(), LAB_FOES(), { invisibleLabyrinth: 1 }, 3);
  assert.equal(s.uses.player.invisibleLabyrinth, 2);
  const ts = Engine.ACTIONS.invisibleLabyrinth.targets(Engine.viewFor(s, 'player'), 'player');
  assert.deepEqual(ts.map(t => [t.by, t.r, t.c]).sort(), [['p0', 3, 2], ['p0', 4, 1], ['p0', 4, 3], ['p0', 5, 2]].sort());
  const ev = act(s, 'invisibleLabyrinth', { by: 'p0', r: 3, c: 2 });
  assert.ok(ev);
  const t = at(s, 3, 2);
  assert.ok(t && t.type === 'mine' && t.owner === 'player' && t.revealed && !t.temp);
  assert.deepEqual(t.quirks, ['bellSnare']);
  assert.equal(s.memo.player.trapBag, 2);
  assert.equal(s.uses.player.invisibleLabyrinth, 1);
  assert.equal(s.turn, 'player', 'it costs no move');
  assert.deepEqual(fired(ev, 'invisibleLabyrinth').map(e => [e.data.kind, e.seen]), [['set', 'all']]);
  // The soldier still moves.
  assert.ok(Engine.legalMoves(s, 'player').some(m => m.pieceId === 'p0'));
  act(s, 'invisibleLabyrinth', { by: 'p0', r: 4, c: 1 });
  assert.equal(s.uses.player.invisibleLabyrinth, 0);
  assert.equal(s.memo.player.trapBag, 1);
  assert.equal(Engine.canAction(s, 'player', 'invisibleLabyrinth'), false, 'two a copy');
  assert.equal(new Set(s.pieces.map(p => p.id)).size, s.pieces.length, 'every trap its own id');
  // Two copies: four.
  assert.equal(watch(LAB(), LAB_FOES(), { invisibleLabyrinth: 2 }).uses.player.invisibleLabyrinth, 4);
});

test('The Watch-House Map: never with an empty bag, never without the line, never unheld; the Barracks Door lets it through', () => {
  const empty = watch(LAB(), LAB_FOES(), { invisibleLabyrinth: 1 }, 0);
  assert.equal(Engine.canAction(empty, 'player', 'invisibleLabyrinth'), false);
  const s = hand(LAB(), LAB_FOES(), { player: { invisibleLabyrinth: 1 } });
  s.memo.player.trapBag = 3;
  assert.equal(Engine.canAction(s, 'player', 'invisibleLabyrinth'), false, 'the line must advance');
  const none = watch(LAB(), LAB_FOES(), {}, 3);
  assert.equal(Engine.canAction(none, 'player', 'invisibleLabyrinth'), false);
  assert.equal(Engine.usesLeft(none, 'player', 'invisibleLabyrinth'), 0);
  // A laid trap is no reinforcement: the Door shuts out neither.
  const door = watch(LAB(), LAB_FOES(), { invisibleLabyrinth: 1, doorThatCloses: 1 }, 3);
  act(door, 'invisibleLabyrinth', { by: 'p0', r: 3, c: 2 });
  assert.equal(at(door, 3, 2) && at(door, 3, 2).type, 'mine');
  // Never on water or a taken square.
  const ts = Engine.ACTIONS.invisibleLabyrinth.targets(Engine.viewFor(watch([['sapper', 3, 0], ['mine', 4, 0], ['banner', 5, 5]], LAB_FOES(), { invisibleLabyrinth: 1 }), 'player'), 'player');
  assert.deepEqual(ts.map(t => [t.r, t.c]), [[2, 0]]);
});

test('The Watch-House Map in a descent: the salvage it spends is the run’s, as a laid trap’s is', () => {
  const run = descent(['invisible_labyrinth']);
  const before = run.trapParts;
  const g = fight(run);
  assert.equal(g.memo.player.trapBag, before);
  g.turn = 'player';
  const t = Engine.ACTIONS.invisibleLabyrinth.targets(Engine.viewFor(g, 'player'), 'player')[0];
  assert.ok(t);
  assert.ok(Run.useAction(run, 'invisibleLabyrinth', t));
  win(run);
  assert.equal(run.trapParts, before - 1);
});

/* ---------- The Salvager's Hook ---------- */
const HOOK = () => [['mine', 3, 2], ['mine', 3, 3], ['sapper', 5, 0], ['banner', 5, 5]];
const HOOK_FOES = () => [['major', 2, 2], ['colonel', 2, 3], ['banner', 0, 0], ['runner', 0, 5]];
test('The Salvager’s Hook: every second different horror a trap destroys puts a salvage in the bag at once, a copy each', () => {
  const s = watch(HOOK(), HOOK_FOES(), { salvagersHook: 1 }, 3);
  const ev1 = theirs(s, 'e0', 3, 2);
  assert.equal(ev1.attack.result, 'defender');
  assert.equal(fired(ev1, 'salvagersHook').length, 0);
  assert.equal(s.memo.player.trapBag, 3);
  const ev2 = theirs(s, 'e1', 3, 3);
  assert.deepEqual(fired(ev2, 'salvagersHook').map(e => [e.data.kind, e.data.n, e.seen]), [['salvage', 1, 'owner']]);
  assert.equal(s.memo.player.trapBag, 4);
  // What it counts is the Watch's alone.
  assert.ok(!('salvagersHook' in (Engine.viewFor(s, 'enemy').memo.player || {})));
  // Two copies: two salvage.
  const two = watch(HOOK(), HOOK_FOES(), { salvagersHook: 2 }, 3);
  theirs(two, 'e0', 3, 2); theirs(two, 'e1', 3, 3);
  assert.equal(two.memo.player.trapBag, 5);
  // Unheld, or without the line: nothing.
  const none = watch(HOOK(), HOOK_FOES(), {}, 3);
  theirs(none, 'e0', 3, 2); theirs(none, 'e1', 3, 3);
  assert.equal(none.memo.player.trapBag, 3);
});

test('The Salvager’s Hook: a horror counts once; a soldier’s kill counts never; the wire’s kills count', () => {
  // One already counted (raised and destroyed again) is not counted twice.
  const s = watch(HOOK(), HOOK_FOES(), { salvagersHook: 1 }, 3);
  s.memo.player.salvagersHook = { ids: ['e0'] };
  assert.equal(fired(theirs(s, 'e0', 3, 2), 'salvagersHook').length, 0);
  assert.equal(s.memo.player.trapBag, 3);
  // A soldier's kill is no trap's.
  const k = watch([['warlord', 3, 2], ['mine', 3, 3], ['banner', 5, 5]], HOOK_FOES(), { salvagersHook: 1 }, 3);
  k.memo.player.salvagersHook = { ids: ['eX'] };
  assert.equal(fired(mine(k, 'p0', 2, 2), 'salvagersHook').length, 0);
  // A horror the wire destroys counts: a trap's kill and then the wire's make two.
  const w = watch([['mine', 4, 0], ['mine', 4, 3], ['mine', 3, 2], ['banner', 5, 5], ['sapper', 5, 4]], [['major', 2, 2], ['runner', 5, 1], ['banner', 0, 0], ['colonel', 0, 5]], { salvagersHook: 1 }, 3);
  assert.ok(wire(w, 'p0', 'p1'));
  theirs(w, 'e0', 3, 2);
  const ev = theirs(w, 'e1', 4, 1);
  assert.equal(byId(w, 'e1').alive, false);
  assert.equal(fired(ev, 'salvagersHook').length, 1);
  assert.equal(w.memo.player.trapBag, 4);
});

test('The Salvager’s Hook adds to what Recover the Line adds on the same kill (fx.bump): neither salvage is lost', () => {
  const s = watch(HOOK(), HOOK_FOES(), { salvagersHook: 1, xf_recoverLine: true }, 3);
  s.memo.player.recoverLine = { kills: 2, parts: 0 };
  s.memo.player.salvagersHook = { ids: ['eX'] };
  theirs(s, 'e0', 3, 2);
  assert.equal(s.memo.player.recoverLine.parts, 1);
  assert.equal(s.memo.player.trapBag, 5);
});

/* ---------- The Watch-House Roster ---------- */
// p0 and p1 hold the wire along row 4; the horrors' 3 clears p1 from (3,5).
const NEVER = extra => [['mine', 4, 2], ['mine', 4, 5], ['banner', 5, 5], ['sapper', 5, 0]].concat(extra || []);
const NEVER_FOES = () => [['sapper', 3, 5], ['banner', 0, 0], ['runner', 5, 1]];
test('The Watch-House Roster: the other anchor draws the wire to the nearest trap it can, both shown', () => {
  const s = watch(NEVER([['mine', 4, 0, { revealed: false, seen: null }], ['mine', 0, 2]]), NEVER_FOES(), { watchNeverEnds: 1 });
  assert.ok(wire(s, 'p0', 'p1'));
  assert.deepEqual(s.memo.player.neverEnds, [{ a: 'p0', b: 'p1', seg: 0 }]);
  const ev = theirs(s, 'e0', 4, 5);
  assert.equal(byId(s, 'p1').alive, false);
  assert.deepEqual(s.memo.player.wire, { a: 'p0', b: 'p4' }, 'the nearest, (4,0), before (0,2)');
  assert.equal(byId(s, 'p4').revealed, true);
  assert.deepEqual(fired(ev, 'watchNeverEnds').map(e => [e.ids, e.data.kind, e.seen]), [[['p0', 'p4'], 'rewired', 'all']]);
  assert.equal(s.uses.player.drawWire, 0, 'it spends no draw of its own');
  // The new wire holds: a horror stepping onto it falls.
  const ev2 = theirs(s, 'e2', 4, 1);
  assert.equal(byId(s, 'e2').alive, false);
  assert.equal(fired(ev2, 'drawWire').length, 1);
});

test('The Watch-House Roster: a tie in distance goes by board order; with none in reach the wire stays cut; unheld, it stays cut', () => {
  const tie = watch(NEVER([['mine', 4, 0], ['mine', 2, 2]]), NEVER_FOES(), { watchNeverEnds: 1 });
  wire(tie, 'p0', 'p1');
  theirs(tie, 'e0', 4, 5);
  assert.deepEqual(tie.memo.player.wire, { a: 'p0', b: 'p5' }, '(2,2) before (4,0)');
  const lone = watch(NEVER(), NEVER_FOES(), { watchNeverEnds: 1 });
  wire(lone, 'p0', 'p1');
  const ev = theirs(lone, 'e0', 4, 5);
  assert.equal(lone.memo.player.wire, undefined);
  assert.equal(lone.memo.player.neverEnds, undefined);
  assert.equal(fired(ev, 'watchNeverEnds').length, 0);
  // A trap out of line, or past water, is no anchor: the wire is drawn by Draw the Wire's own test.
  const off = watch(NEVER([['mine', 3, 3], ['mine', 0, 3]]), NEVER_FOES(), { watchNeverEnds: 1 });
  wire(off, 'p0', 'p1');
  theirs(off, 'e0', 4, 5);
  assert.equal(off.memo.player.wire, undefined, '(3,3) is out of line with (4,2); (0,3) too');
  const none = watch(NEVER([['mine', 4, 0]]), NEVER_FOES(), {});
  wire(none, 'p0', 'p1');
  theirs(none, 'e0', 4, 5);
  assert.equal(none.memo.player.wire, undefined);
  assert.ok(!('neverEnds' in (Engine.viewFor(tie, 'enemy').memo.player || {})));
});

/* ---------- The Wrenhaven Guillotine ---------- */
// The wire along row 4 from (4,0) to (4,3); the horror at (4,1) stands on it.
const GUIL = extra => [['mine', 4, 0], ['mine', 4, 3], ['sapper', 5, 4], ['banner', 5, 5]].concat(extra || []);
const GUIL_FOES = extra => [['major', 4, 1], ['banner', 0, 0], ['runner', 0, 5]].concat(extra || []);
test('The Wrenhaven Guillotine: the anchors step aside together and the wire cuts down the horror it ran across, using the turn', () => {
  const s = watch(GUIL(), GUIL_FOES(), { guillotine: 1 });
  assert.equal(s.uses.player.guillotine, 1);
  assert.equal(Engine.canAction(s, 'player', 'guillotine'), false, 'no wire yet');
  assert.ok(wire(s, 'p0', 'p1'));
  const ts = Engine.ACTIONS.guillotine.targets(Engine.viewFor(s, 'player'), 'player');
  assert.deepEqual(ts, [{ by: 'p0', r: 3, c: 0 }, { by: 'p1', r: 3, c: 3 }, { by: 'p0', r: 5, c: 0 }, { by: 'p1', r: 5, c: 3 }]);
  const ev = act(s, 'guillotine', { by: 'p1', r: 3, c: 3 });
  assert.ok(ev);
  assert.deepEqual([byId(s, 'p0').r, byId(s, 'p0').c, byId(s, 'p1').r, byId(s, 'p1').c], [3, 0, 3, 3]);
  assert.equal(byId(s, 'e0').alive, false);
  assert.equal(byId(s, 'e0').fallCause, 'wire');
  assert.deepEqual(fired(ev, 'guillotine').map(e => [e.data.kind, e.data.cut, e.data.shown, e.seen]), [['sweep', 1, 0, 'all']]);
  assert.equal(s.turn, 'enemy', 'it uses the turn');
  assert.equal(s.uses.player.guillotine, 0);
  assert.deepEqual(s.memo.player.wire, { a: 'p0', b: 'p1' }, 'the wire still runs between them');
  // Two copies: two sweeps.
  assert.equal(watch(GUIL(), GUIL_FOES(), { guillotine: 2 }).uses.player.guillotine, 2);
});

test('The Wrenhaven Guillotine: never the Volume, which is shown and stands; never without a horror on the wire, room for both, or a straight wire', () => {
  const s = watch(GUIL(), [['major', 4, 1], ['banner', 4, 2, { revealed: false, seen: null }], ['runner', 0, 5]], { guillotine: 1 });
  // The Volume stands on the wire's last open square: draw it with the major gone first.
  byId(s, 'e0').alive = false;
  assert.ok(wire(s, 'p0', 'p1'));
  byId(s, 'e0').alive = true;
  const ev = act(s, 'guillotine', { by: 'p0', r: 3, c: 0 });
  assert.equal(byId(s, 'e0').alive, false);
  assert.equal(byId(s, 'e1').alive, true);
  assert.equal(byId(s, 'e1').revealed, true);
  assert.equal(s.phase, 'battle');
  assert.deepEqual(fired(ev, 'guillotine').map(e => [e.data.cut, e.data.shown]), [[1, 1]]);
  // No horror on the wire: nothing to sweep.
  const empty = watch(GUIL(), [['banner', 0, 0], ['runner', 0, 5]], { guillotine: 1 });
  wire(empty, 'p0', 'p1');
  assert.deepEqual(Engine.ACTIONS.guillotine.targets(Engine.viewFor(empty, 'player'), 'player'), []);
  // A square taken above: only downward.
  const half = watch(GUIL([['seer', 3, 3]]), GUIL_FOES(), { guillotine: 1 });
  wire(half, 'p0', 'p1');
  assert.deepEqual(Engine.ACTIONS.guillotine.targets(Engine.viewFor(half, 'player'), 'player').map(t => t.r), [5, 5]);
  // A wire whose anchors moved out of line sweeps nothing.
  const bent = watch(GUIL(), GUIL_FOES(), { guillotine: 1 });
  wire(bent, 'p0', 'p1');
  byId(bent, 'p1').r = 5; byId(bent, 'p1').c = 3;
  assert.equal(Engine.canAction(bent, 'player', 'guillotine'), false);
  // Unheld: no sweep; the traps' ordinary moves sweep nothing either (the wire only catches what enters it).
  const none = watch(GUIL(), GUIL_FOES(), {});
  wire(none, 'p0', 'p1');
  assert.equal(Engine.canAction(none, 'player', 'guillotine'), false);
  assert.equal(Engine.usesLeft(none, 'player', 'guillotine'), 0);
});

test('The Wrenhaven Guillotine and the Salvager’s Hook: two horrors cut in one sweep count as two', () => {
  const s = watch([['mine', 4, 0], ['mine', 4, 5], ['banner', 5, 5], ['sapper', 5, 0]], [['major', 4, 1], ['colonel', 4, 2], ['banner', 0, 0], ['runner', 0, 5]], { guillotine: 1, salvagersHook: 1 }, 3);
  assert.ok(wire(s, 'p0', 'p1'));
  const ev = act(s, 'guillotine', { by: 'p0', r: 3, c: 0 });
  assert.equal(byId(s, 'e0').alive || byId(s, 'e1').alive, false);
  assert.equal(fired(ev, 'salvagersHook').length, 1);
  assert.equal(s.memo.player.trapBag, 4);
});

/* ---------- The Spare Spool's segments (a standard rule since 7 Dec 2026) ---------- */
const SPOOL = { wireSegments: 1, xf_wireSegments: 1 };
test('The Watch-House Roster with the Spare Spool: a trap holding the wire and a segment falls, and each is drawn again as it was', () => {
  // p0 (4,2) and p1 (4,5) hold the wire; p1 and p5 (0,5) a segment. The horrors' 3 clears p1 from (3,5).
  const s = watch(NEVER([['mine', 0, 2], ['mine', 0, 5], ['mine', 4, 0]]), NEVER_FOES(), Object.assign({ watchNeverEnds: 1 }, SPOOL));
  assert.ok(wire(s, 'p0', 'p1'));
  assert.ok(wire(s, 'p1', 'p5'));
  assert.deepEqual(s.memo.player.wireSegs, [{ a: 'p1', b: 'p5' }]);
  assert.deepEqual(s.memo.player.neverEnds, [{ a: 'p0', b: 'p1', seg: 0 }, { a: 'p1', b: 'p5', seg: 1 }]);
  const ev = theirs(s, 'e0', 4, 5);
  assert.equal(byId(s, 'p1').alive, false);
  assert.deepEqual(s.memo.player.wire, { a: 'p0', b: 'p6' }, 'the wire from p0 to the nearest, (4,0)');
  assert.deepEqual(s.memo.player.wireSegs, [{ a: 'p5', b: 'p4' }], 'the segment from p5 to (0,2): still one segment');
  assert.deepEqual(s.memo.player.neverEnds, [{ a: 'p0', b: 'p6', seg: 0 }, { a: 'p5', b: 'p4', seg: 1 }]);
  assert.deepEqual(fired(ev, 'watchNeverEnds').map(e => [e.ids, e.data.kind]), [[['p0', 'p6', 'p5', 'p4'], 'rewired']]);
  assert.equal(Engine.wireSegments(s, 'player'), 0, 'no segment draw spent or given back');
  // A segment's trap falling leaves the wire alone and draws the segment again; a trap already linked is passed over.
  const t = watch([['mine', 4, 0], ['mine', 4, 3], ['mine', 1, 3], ['mine', 1, 0], ['banner', 5, 5], ['sapper', 5, 4]],
    [['sapper', 2, 0], ['banner', 0, 5], ['runner', 0, 4]], Object.assign({ watchNeverEnds: 1 }, SPOOL));
  assert.ok(wire(t, 'p0', 'p1'));
  assert.ok(wire(t, 'p1', 'p2'));
  theirs(t, 'e0', 1, 0);
  assert.equal(byId(t, 'p3').alive, false);
  assert.deepEqual([t.memo.player.wire, t.memo.player.wireSegs], [{ a: 'p0', b: 'p1' }, [{ a: 'p1', b: 'p2' }]], 'p3 held no link');
  const u = watch([['mine', 4, 0], ['mine', 4, 3], ['mine', 1, 3], ['mine', 1, 0], ['banner', 5, 5], ['sapper', 5, 4]],
    [['sapper', 2, 3], ['banner', 0, 5], ['runner', 0, 4]], Object.assign({ watchNeverEnds: 1 }, SPOOL));
  assert.ok(wire(u, 'p0', 'p1'));
  assert.ok(wire(u, 'p1', 'p2'));
  theirs(u, 'e0', 1, 3);
  assert.equal(byId(u, 'p2').alive, false);
  assert.deepEqual(u.memo.player.wire, { a: 'p0', b: 'p1' });
  assert.deepEqual(u.memo.player.wireSegs, [], 'p1 is linked to p0 already, and (1,0) is out of its line: the segment stays cut');
});

test('The Wrenhaven Guillotine sweeps a segment of the Spare Spool, chosen by its trap; the wire stays where it was', () => {
  // The wire p0 (4,0) to p1 (4,3) crosses the horror at (4,1); the segment p1 to p4 (1,3) crosses the horror at (2,3).
  const s = watch(GUIL([['mine', 1, 3]]), GUIL_FOES([['captain', 2, 3]]), Object.assign({ guillotine: 1 }, SPOOL));
  assert.ok(wire(s, 'p0', 'p1'));
  assert.ok(wire(s, 'p1', 'p4'));
  const ts = Engine.ACTIONS.guillotine.targets(Engine.viewFor(s, 'player'), 'player');
  assert.deepEqual(ts.filter(t => t.c !== 0 && t.c !== 3 || t.by === 'p4').map(t => [t.by, t.r, t.c]), [['p1', 4, 2], ['p4', 1, 2], ['p1', 4, 4], ['p4', 1, 4]]);
  const ev = act(s, 'guillotine', { by: 'p4', r: 1, c: 4 });
  assert.ok(ev);
  assert.equal(byId(s, 'e3').alive, false, 'the segment cut down the horror it ran across');
  assert.equal(byId(s, 'e0').alive, true, 'the wire swept nothing');
  assert.deepEqual([byId(s, 'p1').r, byId(s, 'p1').c, byId(s, 'p4').r, byId(s, 'p4').c], [4, 4, 1, 4]);
  assert.deepEqual(fired(ev, 'guillotine').map(e => [e.ids, e.data.cut]), [[['p1', 'p4', 'e3'], 1]]);
  assert.deepEqual(s.memo.player.wireSegs, [{ a: 'p1', b: 'p4' }]);
});

test('The Watch’s Pole Lantern with the Spare Spool: the traps holding the segment that cut the horror keep the steps', () => {
  const s = watch(GUIL([['mine', 1, 3]]), [['captain', 2, 2], ['banner', 0, 0], ['runner', 0, 5]], Object.assign({ livingPerimeter: 1, xf_livingPerimeter: 1 }, SPOOL));
  assert.ok(wire(s, 'p0', 'p1'));
  assert.ok(wire(s, 'p1', 'p4'));
  const ev = theirs(s, 'e0', 2, 3);
  assert.equal(byId(s, 'e0').alive, false);
  assert.equal(fired(ev, 'livingPerimeter')[0].data.n, 2);
  assert.deepEqual(((s.memo.player.bank) || []).filter(b => b.src === 'livingPerimeter').map(b => b.by).sort(), ['p1', 'p4'], 'not p0, which holds only the wire');
});

/* ---------- The Fever Ward Bell ---------- */
const BELL = () => [['mine', 4, 2], ['sapper', 5, 0], ['banner', 5, 5]];
const BELL_FOES = () => [['major', 3, 2], ['colonel', 2, 2], ['banner', 0, 0], ['runner', 0, 5]];
test('The Fever Ward Bell: a trap that destroys a horror sets a shown Bell Snare on the nearest empty square, for the fight', () => {
  const s = watch(BELL(), BELL_FOES(), { bellWithoutEnd: 1 });
  const ev = theirs(s, 'e0', 4, 2);
  assert.equal(ev.attack.result, 'defender');
  const b = at(s, 3, 2);
  assert.ok(b && b.type === 'mine' && b.owner === 'player' && b.revealed && b.temp && !b.unit);
  assert.deepEqual(b.quirks, ['bellSnare']);
  assert.deepEqual(fired(ev, 'bellWithoutEnd').map(e => [e.ids, e.data.n, e.seen]), [[['p0', b.id], 1, 'all']]);
  // Its own kill rings no further bell.
  const ev2 = theirs(s, 'e1', 3, 2);
  assert.equal(ev2.attack.result, 'defender');
  assert.equal(fired(ev2, 'bellWithoutEnd').length, 0);
  assert.equal(s.pieces.filter(p => p.temp).length, 1);
  // Two copies: two snares, the nearest first (distance, then board order).
  const two = watch(BELL(), BELL_FOES(), { bellWithoutEnd: 2 });
  theirs(two, 'e0', 4, 2);
  assert.deepEqual(two.pieces.filter(p => p.temp).map(p => [p.r, p.c]), [[3, 2], [4, 1]]);
});

test('The Fever Ward Bell: never for a soldier’s kill, never through the Barracks Door, never unheld', () => {
  const k = watch([['warlord', 3, 2], ['mine', 4, 2], ['banner', 5, 5]], [['major', 2, 2], ['banner', 0, 0]], { bellWithoutEnd: 1 });
  assert.equal(fired(mine(k, 'p0', 2, 2), 'bellWithoutEnd').length, 0);
  const door = watch(BELL(), BELL_FOES(), { bellWithoutEnd: 1, doorThatCloses: 1 });
  const ev = theirs(door, 'e0', 4, 2);
  assert.equal(fired(ev, 'bellWithoutEnd').length, 0);
  assert.equal(door.pieces.filter(p => p.temp).length, 0);
  const none = watch(BELL(), BELL_FOES(), {});
  theirs(none, 'e0', 4, 2);
  assert.equal(none.pieces.filter(p => p.temp).length, 0);
});

test('The Fever Ward Bell in a descent: a snare the horrors clear pays no salvage', () => {
  const run = descent(['bell_without_end']);
  const g = fight(run);
  const before = run.trapParts;
  const foe = g.pieces.find(p => p.owner === 'enemy' && p.alive && p.type !== 'banner');
  const trap = g.pieces.find(p => p.owner === 'player' && p.type === 'mine');
  assert.ok(foe && trap);
  // One of the roster's traps and one snare the bell set, both cleared by the horrors.
  trap.alive = false; trap.killerId = foe.id;
  g.pieces.push({ id: 'pbw0', owner: 'player', type: 'mine', temp: true, quirks: ['bellSnare'], r: -1, c: -1, alive: false, killerId: foe.id, revealed: true, unit: null });
  win(run);
  assert.equal(run.trapParts, before + 1);
});
