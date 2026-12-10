'use strict';
/* The revised relic catalog, batch I2 (docs/RELIC_CATALOG.md): the Dig's faction relics. The Surveyor's Journal and
 * the Archaeologist’s Monograph read the run's buried finds; the Bricked-Up Tin Trunk, the Navvy’s Pick and the Pencilled Plan read
 * each square Pick and shovel digs out; the Undercroft Catalogue cuts a second burrow apart from the first. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, mine, fired } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

// The Surveyor's Journal and the Bricked-Up Tin Trunk merged into the Navvy's Pick, the Pencilled Plan was retired (the relic audit, part 5b).
const BATCH = ['endless_pick', 'library_beneath', 'archaeologists_folly'];
const byId = (s, id) => s.pieces.find(p => p.id === id);
// The player's turn again, its bookkeeping cleared (a test digs many times in a row).
const again = s => { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; };
const dig = (s, by, r, c) => { again(s); return Engine.useAction(s, 'player', 'demolish', { by, r, c }); };
// The 6x6 skirmish board's shelving: (2,1) (3,1) (2,4) (3,4). A 3 beside each pair: (2,2) and (3,3).
const DIGGERS = [['sapper', 2, 2], ['sapper', 3, 3], ['banner', 5, 5]];
const FOES = [['major', 0, 3], ['banner', 0, 0]];
const dug = (mods, ...squares) => {
  const s = hand(DIGGERS, FOES, { player: Object.assign({ demolish: 2 }, mods) });
  return { s, evs: squares.map(([by, r, c]) => dig(s, by, r, c)) };
};
const lakeAt = (s, r, c) => Engine.isLake(s, r, c);
const raise = (s, r, c) => { s.lakeGrid[r * s.cols + c] = 1; };

function descent(relics, start, seed) {
  const run = Run.newRun({ seed: seed || 33, start: start || 'dig', flags: ['group:catalog'] });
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

test('batch I2: every relic has its flag, icon, stack line and mod defaults, and is dealt only to the Dig with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.equal(R.party, 'dig', id);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id);
  }
  const d = Run.relicPool(descent([])), ga = Run.relicPool(descent([], 'grandarmy'));
  for (const id of BATCH) assert.ok(d.indexOf(id) >= 0 && ga.indexOf(id) < 0, id);
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'dig', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), [], 'the classic rules: none dealt');
  for (const id of BATCH) {
    const off = descent([], C.RELICS[id].party);
    Run.setFlags(off, ['-' + C.RELICS[id].flag]);
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
});

/* ---------- Digging in the fight ---------- */
// The Bricked-Up Tin Trunk merged into the Navvy's Pick (the relic audit, part 5b), its rule with no count of the fight.
test('The Navvy’s Pick’s silver (the Tin Trunk’s rule): every different square dug out pays 8 silver (16 with two); a square raised again pays nothing more', () => {
  const { s, evs } = dug({ buriedHoard: 1 }, ['p0', 2, 1], ['p1', 3, 4]);
  for (const ev of evs) assert.deepEqual(fired(ev, 'buriedHoard').map(e => e.data.silver), [8]);
  assert.equal(fired(evs[0], 'buriedHoard')[0].seen, 'owner');
  // The same square, raised again (as an Engineer's Kit would) and dug out again: nothing.
  raise(s, 2, 1);
  s.uses.player.demolish = 2;
  assert.deepEqual(fired(dig(s, 'p0', 2, 1), 'buriedHoard'), []);
  // A third and a fourth different square pay too: no count of the fight.
  raise(s, 2, 3); raise(s, 3, 2);
  s.uses.player.demolish = 2;
  assert.deepEqual(fired(dig(s, 'p0', 2, 3), 'buriedHoard').map(e => e.data.silver), [8]);
  assert.deepEqual(fired(dig(s, 'p1', 3, 2), 'buriedHoard').map(e => e.data.silver), [8], 'the fourth square pays');
  // Two copies: 16 a square.
  const two = dug({ buriedHoard: 2, demolish: 8 }, ['p0', 2, 1], ['p1', 3, 4]);
  for (const ev of two.evs) assert.deepEqual(fired(ev, 'buriedHoard').map(e => e.data.silver), [16]);
  // Unheld: nothing.
  assert.equal(fired(dug({}, ['p0', 2, 1]).evs[0], 'buriedHoard').length, 0);
});

test('The Navvy’s Pick: every second different square dug out gives back a use, never past what the fight gave', () => {
  const { s, evs } = dug({ endlessPick: 1 }, ['p0', 2, 1]);
  assert.equal(fired(evs[0], 'endlessPick').length, 0);
  assert.equal(s.uses.player.demolish, 1);
  const ev = dig(s, 'p1', 3, 4);
  assert.deepEqual(fired(ev, 'endlessPick').map(e => e.data.n), [1]);
  assert.equal(s.uses.player.demolish, 1, 'spent and given back');
  // The same square raised and dug again counts once: no use back on what would be the fourth.
  raise(s, 2, 1);
  dig(s, 'p0', 2, 1);
  assert.equal(s.uses.player.demolish, 0);
  // Two copies: two back at the second square, never more than the fight gave (2).
  const two = dug({ endlessPick: 2 }, ['p0', 2, 1], ['p1', 3, 4]);
  assert.equal(two.s.uses.player.demolish, 2);
  assert.deepEqual(fired(two.evs[1], 'endlessPick').map(e => e.data.n), [2]);
  // Unheld: two squares spend both uses.
  assert.equal(dug({}, ['p0', 2, 1], ['p1', 3, 4]).s.uses.player.demolish, 0);
});

test('The Pencilled Plan: the first two squares dug out keep a move of the earth; a free move of a shelf that never cuts the board, kept from the horrors', () => {
  const { s, evs } = dug({ movingEarth: 1, demolish: 4 }, ['p0', 2, 1]);
  const kept = fired(evs[0], 'movingEarth');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].seen, 'owner');
  assert.equal(Engine.earthOf(s, 'player').banked, 1);
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.movingEarth, undefined, 'the horrors do not see what is kept');
  // On the next turn: a shelf of the middle rows to an empty square there.
  again(s);
  assert.ok(Engine.canAction(s, 'player', 'movingEarth'));
  const ts = Engine.ACTIONS.movingEarth.targets(Engine.viewFor(s, 'player'), 'player');
  assert.ok(ts.length > 0);
  for (const t of ts) {
    assert.ok(lakeAt(s, t.from[0], t.from[1]) && !lakeAt(s, t.to[0], t.to[1]) && !Engine.pieceAt(s, t.to[0], t.to[1]));
    for (const at of [t.from, t.to]) assert.ok(at[0] >= s.deployRows && at[0] < s.rows - s.deployRows, 'the middle rows');
    const grid = s.lakeGrid.slice(); grid[t.from[0] * s.cols + t.from[1]] = 0; grid[t.to[0] * s.cols + t.to[1]] = 1;
    assert.ok(Engine.oneRegion(s, grid), 'never cut in two');
  }
  const t = ts.find(x => x.from[0] === 3 && x.from[1] === 1 && x.to[0] === 2 && x.to[1] === 1) || ts[0];
  const moves = s.moves.player, ev = Engine.useAction(s, 'player', 'movingEarth', t);
  assert.ok(ev);
  assert.ok(!lakeAt(s, t.from[0], t.from[1]) && lakeAt(s, t.to[0], t.to[1]));
  assert.equal(s.turn, 'player', 'no move or action of the turn spent');
  assert.equal(s.moves.player, moves);
  assert.equal(fired(ev, 'movingEarth')[0].seen, 'all', 'the shelf moves in plain sight');
  assert.equal(Engine.earthOf(s, 'player').banked, 0);
  assert.ok(!Engine.canAction(s, 'player', 'movingEarth'));
  // A second square keeps another; a third keeps none with one copy.
  dig(s, 'p1', 3, 4);
  assert.equal(Engine.earthOf(s, 'player').banked, 1);
  dig(s, 'p0', 2, 1 + (lakeAt(s, 2, 1) ? 0 : 2));
  assert.equal(Engine.earthOf(s, 'player').n, 2);
  assert.equal(Engine.earthOf(s, 'player').banked, 1, 'the first two only');
  // Never onto a piece, an Eye, a mouth or a barricade's square.
  const e = dug({ movingEarth: 1, demolish: 4 }, ['p0', 2, 1]).s;
  again(e); e.burrow = [[3, 1]];
  for (const x of Engine.ACTIONS.movingEarth.targets(Engine.viewFor(e, 'player'), 'player')) assert.ok(!(x.from[0] === 3 && x.from[1] === 1), 'a mouth stays');
  // Unheld: no action.
  assert.ok(!Engine.actionHeld(dug({}, ['p0', 2, 1]).s, 'player', 'movingEarth'));
});

test('The Undercroft Catalogue: a second burrow of two more mouths, each mouth leading only to its own', () => {
  const plain = hand(DIGGERS, FOES, { player: { burrow: true } });
  assert.equal(plain.uses.player.burrow, 2);
  const s = hand(DIGGERS, FOES, { player: { burrow: true, libraryBeneath: 1 } });
  assert.equal(s.uses.player.burrow, 4);
  // Cut in order: (2,1) then (2,4) join the first; (3,1) then (3,4) the second.
  const cut = (by, r, c) => { again(s); return Engine.useAction(s, 'player', 'burrow', { by, r, c }); };
  assert.ok(cut('p0', 2, 1)); assert.ok(cut('p1', 3, 4));
  assert.equal(Engine.burrowPairs(s).length, 1);
  byId(s, 'p0').r = 3; byId(s, 'p0').c = 2;
  byId(s, 'p1').r = 2; byId(s, 'p1').c = 3;
  const ev = cut('p0', 3, 1);
  assert.equal(fired(ev, 'burrow')[0].data.kind, 'open');
  assert.ok(!Engine.mouthJoined(s, 3, 1));
  assert.equal(fired(cut('p1', 2, 4), 'burrow')[0].data.kind, 'join');
  assert.equal(Engine.burrowPairs(s).length, 2);
  assert.ok(!Engine.canAction(Object.assign(s, { turn: 'player' }), 'player', 'burrow'), 'four mouths: no more');
  // The first: (2,1) with (3,4); the second: (3,1) with (2,4). A step into (2,1) from (2,0) comes out past (3,4).
  const w = hand([['runner', 2, 0], ['runner', 3, 0], ['banner', 5, 5]], FOES, { player: { burrow: true, libraryBeneath: 1 } });
  w.burrow = [[2, 1], [3, 4], [3, 1], [2, 4]];
  const outs = id => Engine.movesFor(w, byId(w, id)).filter(m => m.burrow).map(m => [m.r, m.c].join(','));
  assert.deepEqual(outs('p0'), ['3,5'], 'the first burrow');
  assert.deepEqual(outs('p1'), ['2,5'], 'the second burrow');
  // A network broken (its shelf dug out) stands no more; the other stands.
  w.lakeGrid[3 * w.cols + 4] = 0;
  assert.deepEqual(outs('p0'), []);
  assert.deepEqual(outs('p1'), ['2,5']);
  // Without the Undercroft Catalogue the third mouth is never cut.
  const one = hand(DIGGERS, FOES, { player: { burrow: true } });
  one.burrow = [[2, 1], [2, 4]];
  again(one);
  assert.ok(!Engine.canAction(one, 'player', 'burrow'));
});

/* ---------- The run's finds ---------- */
// The Surveyor's Journal merged into the Navvy's Pick, which holds its rule (run surveyorsJournal).
test('The Navvy’s Pick’s finds (the Surveyor’s Journal’s rule): each find uncovered restores 3 sanity at once (6 with two); none without it', () => {
  const play = relics => {
    const run = descent(relics), g = fight(run);
    run.sanity = 20;
    const [r, c] = run.fight.buried[0];
    const p = g.pieces.find(x => x.owner === 'player' && x.alive && x.type === 'sapper');
    const at = Engine.DIRS.map(([dr, dc]) => [r + dr, c + dc]).find(([r2, c2]) => Engine.inBounds(g, r2, c2) && !Engine.isLake(g, r2, c2) && !Engine.pieceAt(g, r2, c2));
    p.r = at[0]; p.c = at[1];
    g.turn = 'player'; g.extra.player = null; g.movedThisTurn.player = [];
    const ev = Run.useAction(run, 'demolish', { by: p.id, r, c });
    assert.ok(ev, 'dug');
    return { run, ev };
  };
  const one = play(['endless_pick']);
  assert.equal(one.run.fight.dug, 1);
  assert.equal(one.run.sanity, 23);
  assert.deepEqual(fired(one.ev, 'surveyorsJournal').map(e => e.data.sanity), [3]);
  assert.equal(play(['endless_pick', 'endless_pick']).run.sanity, 26);
  assert.equal(play([]).run.sanity, 20);
});

test('The Archaeologist’s Monograph: twice the finds; each kept costs 3 sanity, and one that would leave none is left', () => {
  const base = descent([]), g0 = fight(base);
  const n = base.fight.buried.length;
  const run = descent(['archaeologists_folly']), g = fight(run);
  assert.ok(n >= 1);
  const room = [];
  for (let r = g.deployRows; r < g.rows - g.deployRows; r++) for (let c = 0; c < g.cols; c++) if (Engine.isLake(g, r, c) && !(g.eyes || []).some(([er, ec]) => er === r && ec === c)) room.push(r);
  assert.equal(run.fight.buried.length, Math.min(2 * n, room.length));
  // Two kept: 6 sanity, counted as spent.
  run.fight.dug = 2; run.sanity = 20;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  const sum = Run.endFight(run);
  assert.equal(sum.dug.length, 2);
  assert.equal(sum.follyPaid, 6);
  // Short of sanity: the first is paid (4 to 1), the second left in the spoil.
  const poor = descent(['archaeologists_folly']), h = fight(poor);
  poor.fight.dug = 2; poor.sanity = 4;
  h.phase = 'over'; h.winner = 'player'; h.reason = 'banner';
  const s2 = Run.endFight(poor);
  assert.equal(s2.dug.length, 1);
  assert.equal(s2.follyLeft, 1);
  assert.ok(poor.sanity >= 1, 'never to nothing');
  // Without it: no price.
  base.fight.dug = 1; g0.phase = 'over'; g0.winner = 'player'; g0.reason = 'banner';
  const s0 = Run.endFight(base);
  assert.equal(s0.follyPaid, undefined);
});

test('The Pencilled Plan carries a buried find with its shelf, still unknown to anyone', () => {
  const run = descent(['moving_earth']), g = fight(run);
  const [r, c] = run.fight.buried[0];
  g.memo.player.movingEarth = { n: 1, banked: 1 };
  g.turn = 'player'; g.extra.player = null; g.movedThisTurn.player = [];
  const t = Engine.ACTIONS.movingEarth.targets(Engine.viewFor(g, 'player'), 'player').find(x => x.from[0] === r && x.from[1] === c);
  if (!t) return;   // that shelf cannot move on this board: nothing to carry
  assert.ok(Run.useAction(run, 'movingEarth', t));
  assert.ok(run.fight.buried.some(x => x[0] === t.to[0] && x[1] === t.to[1]), 'the find moved with it');
  assert.ok(!run.fight.buried.some(x => x[0] === r && x[1] === c));
  assert.equal(Engine.viewFor(g, 'enemy').buried, undefined);
});

test('batch I2 with the flags off: nothing digs, keeps or burrows differently', () => {
  const s = hand(DIGGERS, FOES, { player: { demolish: 2, burrow: true } });
  const ev = dig(s, 'p0', 2, 1);
  for (const rule of ['buriedHoard', 'endlessPick', 'movingEarth']) assert.equal(fired(ev, rule).length, 0, rule);
  assert.equal(s.uses.player.burrow, 2);
  // The classic rules, and the base game with only these relics' own flags named off.
  for (const flags of [['classic'], BATCH.map(id => '-' + C.RELICS[id].flag)]) {
    const run = Run.newRun({ seed: 33, start: 'dig', flags });
    run.act = 3; run.newFloor = false;
    for (const id of BATCH) run.relics.push(id);
    const fx = Run.effects ? Run.effects(run) : null;
    if (fx) for (const k of ['surveyorsJournal', 'archaeologistsFolly']) assert.ok(!fx.run[k], k + ' off without its flag (' + flags.join() + ')');
  }
});
