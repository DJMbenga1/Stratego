'use strict';
/* The revised relic catalog, batch I4 (docs/RELIC_CATALOG.md): the Order of the Quiet Tide's faction relics. The
 * Salt-Stained Altar reads a soldier given up (sung away by the Hymn, a Martyr fallen in its own attack) and halves the
 * next rite; the Inked Tide Chart and the Breakwater Crown read a horror drowned in your flood; the Drowned Rosary and the Seawater
 * Gospel read every rising; the Many-Named Anatomy Chart reads the Hymn. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, mine, fired } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

// The Inked Tide Chart merged into the Drowned Rosary; the Salt-Stained Altar and the Many-Named Anatomy Chart were retired (the relic audit, part 5b).
const BATCH = ['drowned_rosary', 'gospel_returned', 'drowned_kingdom'];
const byId = (s, id) => s.pieces.find(p => p.id === id);
const again = s => { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; };
const act = (s, id, t) => { again(s); return Engine.useAction(s, 'player', id, t); };
// The horrors' move, on their turn.
const theirs = (s, id, r, c) => { s.turn = 'enemy'; s.extra.enemy = null; s.movedThisTurn.enemy = []; return Engine.applyMove(s, { pieceId: id, r, c }); };
const down = (s, ...ids) => { for (const id of ids) { const p = byId(s, id); p.alive = false; p.fallCause = 'fight'; } };
// A piece set on a square (whatever stood there moved to an empty square of your rows).
function standAt(s, id, r, c) {
  const p = byId(s, id), there = Engine.pieceAt(s, r, c);
  if (there && there !== p) {
    for (let rr = 4; rr <= 5; rr++) for (let cc = 0; cc < s.cols; cc++) if (!Engine.pieceAt(s, rr, cc) && !(rr === r && cc === c) && there.r === r) { there.r = rr; there.c = cc; }
  }
  p.r = r; p.c = c;
}
const flood = (s, r, c) => s.pools.push({ r, c, owner: 'player', pieceId: null, fresh: false });
const sum = evs => evs.reduce((n, ev) => n + fired(ev, 'drownedRosary').filter(e => e.data.kind === 'given').length, 0);

function descent(relics, start, seed) {
  const run = Run.newRun({ seed: seed || 33, start: start || 'order', flags: ['group:catalog'] });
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

test('batch I4: every relic has its flag, icon, stack line and mod defaults, and is dealt only to the Order with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.equal(R.party, 'order', id);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id);
  }
  const o = Run.relicPool(descent([])), ga = Run.relicPool(descent([], 'grandarmy'));
  for (const id of BATCH) assert.ok(o.indexOf(id) >= 0 && ga.indexOf(id) < 0, id);
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'order', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), [], 'the classic rules: none dealt');
  for (const id of BATCH) {
    const off = descent([], C.RELICS[id].party);
    Run.setFlags(off, ['-' + C.RELICS[id].flag]);
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
  // Flags off: the records give nothing.
  const off = C.relicEffects(BATCH, 'order', {});
  for (const k of ['saltAltar', 'blackEstuary', 'drownedRosary', 'gospelReturned', 'fleshOfMany', 'drownedKingdom']) assert.ok(!off.mods[k], k);
});

/* ---------- The Salt-Stained Altar ---------- */
const ALTAR = () => [['major', 4, 2], ['sapper', 4, 3], ['martyr', 3, 0], ['colonel', 4, 5], ['banner', 5, 4]];
const ALTAR_FOES = () => [['captain', 2, 0], ['warlord', 3, 5], ['colonel', 0, 3], ['banner', 0, 0]];
test('The Salt-Stained Altar: the one the Hymn sings away and a Martyr fallen in its own attack are given up; an ordinary fall is not', () => {
  const s = hand(ALTAR(), ALTAR_FOES(), { player: { hymn: true, saltAltar: 1 } });
  const ev = act(s, 'hymn', { by: 'p0', at: 'p1' });
  assert.deepEqual(fired(ev, 'saltAltar').map(e => e.data.kind), ['hymn']);
  assert.equal(fired(ev, 'saltAltar')[0].seen, 'owner');
  assert.deepEqual(s.memo.player.saltAltar, { n: 1 });
  // One copy: the Martyr's attack is not counted again.
  assert.equal(fired(mine(s, 'p2', 2, 0), 'saltAltar').length, 0);
  assert.deepEqual(s.memo.player.saltAltar, { n: 1 });
  // Two copies: the Martyr falling in its own attack is the second.
  const t = hand(ALTAR(), ALTAR_FOES(), { player: { hymn: true, saltAltar: 2 } });
  act(t, 'hymn', { by: 'p0', at: 'p1' });
  const mev = mine(t, 'p2', 2, 0);
  assert.equal(byId(t, 'p2').alive, false);
  assert.deepEqual(fired(mev, 'saltAltar').map(e => e.data.kind), ['martyr']);
  assert.deepEqual(t.memo.player.saltAltar, { n: 2 });
  // An ordinary fall (a soldier losing its own attack) and a Martyr attacked are not given up.
  const u = hand(ALTAR(), ALTAR_FOES(), { player: { saltAltar: 3 } });
  assert.equal(fired(mine(u, 'p3', 3, 5), 'saltAltar').length, 0, 'the colonel lost to the warlord');
  assert.equal(fired(theirs(u, 'e0', 3, 0), 'saltAltar').length, 0, 'the Martyr was attacked');
  assert.equal(u.memo.player.saltAltar, undefined);
  // Unheld: nothing.
  const v = hand(ALTAR(), ALTAR_FOES(), { player: { hymn: true } });
  assert.equal(fired(act(v, 'hymn', { by: 'p0', at: 'p1' }), 'saltAltar').length, 0);
});

test('The Salt-Stained Altar: the next rite read costs half, rounded down, and the halving is spent; the horrors never see it', () => {
  const run = descent(['salt_altar']);
  run.ritebook = ['lateHour', 'quietMind'];
  const g = fight(run);
  g.tide = true;
  const full = Run.riteCost(run, 'lateHour'), full2 = Run.riteCost(run, 'quietMind');
  g.memo.player.saltAltar = { n: 1 };
  assert.equal(Run.riteCost(run, 'lateHour'), Math.floor(full / 2));
  const before = run.sanity;
  const ev = Run.useAction(run, 'rite', { id: 'lateHour' });
  assert.ok(ev);
  assert.equal(before - run.sanity, Math.floor(full / 2), 'paid half');
  assert.equal(fired(ev, 'saltAltar')[0].data.kind, 'halved');
  assert.equal(run.fight.altarUsed, 1);
  // Spent: the next rite costs what it did (the Lucid discount, read on the first rite only, is gone).
  assert.ok(Run.riteCost(run, 'quietMind') >= full2);
  // The horrors' view holds no Altar.
  assert.equal(Engine.viewFor(g, 'enemy').memo.player.saltAltar, undefined);
});

/* ---------- The floods: the Inked Tide Chart and the Breakwater Crown ---------- */
// A flood of yours at (2,2): the horror at (1,2) steps into it and drowns.
const DROWN = () => [['major', 4, 2], ['sapper', 4, 0], ['banner', 5, 5]];
const DROWN_FOES = () => [['colonel', 1, 2], ['colonel', 1, 3], ['banner', 0, 0]];
// The Inked Tide Chart merged into the Drowned Rosary, its rule with no count of the fight (the relic audit, part 5b).
test('The Drowned Rosary’s drowning (the Inked Tide Chart’s rule): every horror drowned in your flood gives back a spent use of Raise, or owes it to the next one spent', () => {
  const s = hand(DROWN(), DROWN_FOES(), { player: { blackEstuary: 1, raise: 2 } });
  s.uses.player.raise = 1;
  flood(s, 2, 2);
  const ev = theirs(s, 'e0', 2, 2);
  assert.equal(byId(s, 'e0').alive, false);
  assert.deepEqual(fired(ev, 'blackEstuary').map(e => e.data.kind), ['given']);
  assert.equal(s.uses.player.raise, 2);
  // No count of the fight: a second drowned horror gives a use back too.
  flood(s, 2, 3);
  s.uses.player.raise = 1;
  const ev1 = theirs(s, 'e1', 2, 3);
  assert.equal(byId(s, 'e1').alive, false);
  assert.deepEqual(fired(ev1, 'blackEstuary').map(e => e.data.kind), ['given']);
  assert.equal(s.uses.player.raise, 2);
  // None spent: owed, and given back as the next Raise is used.
  const t = hand(DROWN(), DROWN_FOES(), { player: { blackEstuary: 1, raise: 1 } });
  flood(t, 2, 2);
  assert.deepEqual(fired(theirs(t, 'e0', 2, 2), 'blackEstuary').map(e => e.data.kind), ['owed']);
  assert.equal(t.uses.player.raise, 1, 'never past what the fight gave');
  assert.equal(t.memo.player.estuaryOwed, 1);
  down(t, 'p1');
  const rev = act(t, 'raise', 'p1');
  assert.equal(byId(t, 'p1').alive, true);
  assert.equal(fired(rev, 'blackEstuary')[0].data.kind, 'given');
  assert.equal(t.uses.player.raise, 1, 'the spent use is back');
  assert.equal(t.memo.player.estuaryOwed, undefined);
  assert.equal(Engine.viewFor(t, 'enemy').memo.player.estuaryOwed, undefined, 'the horrors never see what is owed');
  // A soldier of yours drowned by a horror's flood is no horror drowned; unheld, nothing.
  const u = hand(DROWN(), DROWN_FOES(), { player: { raise: 2 } });
  u.uses.player.raise = 1;
  flood(u, 2, 2);
  assert.equal(fired(theirs(u, 'e0', 2, 2), 'blackEstuary').length, 0);
});

test('The Breakwater Crown: each different horror drowned floods the empty squares beside it, within a step a copy', () => {
  const s = hand([['major', 2, 3], ['sapper', 4, 0], ['banner', 5, 5]], [['colonel', 0, 2], ['banner', 0, 0]], { player: { drownedKingdom: 1 } });
  flood(s, 1, 2);
  const ev = theirs(s, 'e0', 1, 2);
  const got = fired(ev, 'drownedKingdom');
  assert.equal(got.length, 1);
  assert.equal(got[0].seen, 'all', 'a flood is in plain sight');
  // (1,2)'s neighbours: (0,2) empty now (the colonel moved), (2,2) empty, (1,1) empty, (1,3) empty; never a piece.
  const at = got[0].data.at.map(x => x.join(',')).sort();
  assert.deepEqual(at, ['0,2', '1,1', '1,3', '2,2']);
  for (const [r, c] of got[0].data.at) assert.ok(Engine.poolAt(s, r, c) && Engine.poolAt(s, r, c).owner === 'player');
  assert.ok(!Engine.poolAt(s, 1, 2), 'the square it drowned in is not flooded again');
  // Never on water or a piece: (2,1) is water, (2,3) holds your major.
  const t = hand([['major', 2, 3], ['sapper', 4, 0], ['banner', 5, 5]], [['colonel', 1, 2], ['banner', 0, 0]], { player: { drownedKingdom: 1 } });
  flood(t, 2, 2);
  const tev = theirs(t, 'e0', 2, 2);
  const tat = fired(tev, 'drownedKingdom')[0].data.at.map(x => x.join(','));
  assert.ok(tat.indexOf('2,1') < 0 && tat.indexOf('2,3') < 0);
  // Two copies: within two steps.
  const u = hand([['major', 4, 2], ['sapper', 4, 0], ['banner', 5, 5]], [['colonel', 0, 2], ['banner', 0, 0]], { player: { drownedKingdom: 2 } });
  flood(u, 1, 2);
  const uat = fired(theirs(u, 'e0', 1, 2), 'drownedKingdom')[0].data.at.map(x => x.join(','));
  assert.ok(uat.indexOf('3,2') >= 0 && uat.indexOf('1,0') >= 0, 'two steps away');
  assert.ok(uat.indexOf('4,2') < 0, 'never three');
  // Unheld: the flood drowns, and floods nothing more.
  const v = hand([['major', 4, 2], ['banner', 5, 5]], [['colonel', 0, 2], ['banner', 0, 0]], {});
  flood(v, 1, 2);
  assert.equal(fired(theirs(v, 'e0', 1, 2), 'drownedKingdom').length, 0);
  assert.equal(v.pools.length, 0);
});

/* ---------- The risings: the Drowned Rosary and the Seawater Gospel ---------- */
const RISE = () => [['major', 4, 2, { unit: 'u1' }], ['sapper', 4, 3, { unit: 'u2' }], ['colonel', 4, 0, { unit: 'u3' }], ['banner', 5, 5]];
const RISE_FOES = () => [['captain', 0, 3], ['banner', 0, 0]];
test('The Drowned Rosary: every second rising gives back a spent use of Raise, a copy each; a soldier risen twice counts twice', () => {
  const s = hand(RISE(), RISE_FOES(), { player: { drownedRosary: 1, raise: 3 } });
  down(s, 'p0', 'p1', 'p2');
  const a = act(s, 'raise', 'p0');
  assert.equal(fired(a, 'drownedRosary').length, 0, 'the first rising gives nothing');
  assert.equal(s.uses.player.raise, 2);
  const b = act(s, 'raise', 'p1');
  assert.deepEqual(fired(b, 'drownedRosary').map(e => e.data.kind), ['given']);
  assert.equal(s.uses.player.raise, 2, 'the second Raise came back');
  // The relic audit's rework: the fourth rising (the same soldier risen again counts) gives back again; the third does not.
  const c = act(s, 'raise', 'p2');
  assert.equal(sum([c]), 0);
  down(s, 'p0');
  const d = act(s, 'raise', 'p0');
  assert.equal(sum([d]), 1);
  assert.equal(s.memo.player.drownedRosary.risen, 4);
  // Two copies: two uses back at the second and at the fourth (p0 twice), never past what was spent.
  const t = hand(RISE(), RISE_FOES(), { player: { drownedRosary: 2, raise: 4 } });
  down(t, 'p0', 'p1');
  const evs = [act(t, 'raise', 'p0'), act(t, 'raise', 'p1')];
  assert.equal(t.uses.player.raise, 4, 'two spent, two back');
  down(t, 'p0', 'p1');
  evs.push(act(t, 'raise', 'p0'), act(t, 'raise', 'p1'));
  assert.equal(t.uses.player.raise, 4, 'four spent, four back');
  // A rising by another rule (no Raise spent) owes the use, paid back with the next Raise.
  const u = hand(RISE(), RISE_FOES(), { player: { drownedRosary: 1, raise: 1 } });
  down(u, 'p0', 'p1');
  Engine.enterPiece(u, 'player', 'p0');
  Engine.enterPiece(u, 'player', 'p1');
  assert.equal(u.memo.player.rosaryOwed, 1);
  assert.equal(u.uses.player.raise, 1);
  down(u, 'p2');
  const owed = act(u, 'raise', 'p2');
  assert.equal(fired(owed, 'drownedRosary').filter(e => e.data.kind === 'given').length, 1);
  assert.equal(u.uses.player.raise, 1);
  assert.equal(Engine.viewFor(u, 'enemy').memo.player.drownedRosary, undefined, 'private');
  // Unheld: nothing.
  const v = hand(RISE(), RISE_FOES(), { player: { raise: 2 } });
  down(v, 'p0', 'p1');
  act(v, 'raise', 'p0'); act(v, 'raise', 'p1');
  assert.equal(v.uses.player.raise, 0);
});

test('The Seawater Gospel: the first rising of each soldier gives a mutation for the fight; a clash won and a won fight keep it, the first a copy', () => {
  const s = hand(RISE(), [['major', 3, 2], ['major', 3, 3], ['captain', 0, 3], ['banner', 0, 0]], { player: { gospelReturned: 1, raise: 4 } });
  down(s, 'p0', 'p1');
  const ev = act(s, 'raise', 'p0');
  const muts = Engine.MUTATION_IDS;
  const q0 = byId(s, 'p0').quirks.find(q => muts.indexOf(q) >= 0);
  assert.ok(q0, 'risen with a mutation');
  assert.deepEqual(fired(ev, 'gospelReturned').map(e => e.data.q), [q0]);
  assert.equal(s.memo.player.returned.p0.q, q0);
  // Its second rising in the fight gives nothing more.
  down(s, 'p0');
  act(s, 'raise', 'p0');
  assert.equal(byId(s, 'p0').quirks.filter(q => muts.indexOf(q) >= 0).length, 1);
  // A piece with no roster soldier behind it (one the fight made) takes none.
  byId(s, 'p1').unit = null;
  act(s, 'raise', 'p1');
  assert.equal(byId(s, 'p1').quirks.filter(q => muts.indexOf(q) >= 0).length, 0);
  const p0 = byId(s, 'p0');
  // It wins a clash: marked (made a colonel, a 5, against a 4, standing below the horror).
  p0.type = 'colonel';
  standAt(s, 'p0', 4, 2);
  const r = mine(s, 'p0', 3, 2);
  assert.equal(r.attack.result, 'attacker');
  assert.equal(s.memo.player.returned.p0.won, 1);
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.returned, undefined, 'private');
  // The run keeps it on the soldier after a won fight, the first a copy, and only then.
  const run = descent(['gospel_returned']);
  const units = run.army.filter(u => Engine.INFO[u.type].mover).slice(0, 2);
  for (const u of units) u.quirks = u.quirks.filter(q => muts.indexOf(q) < 0);
  const g = { pieces: units.map((u, i) => ({ id: 'p' + i, owner: 'player', unit: u.uid, type: u.type, alive: true })),
    memo: { player: { returned: { p0: { q: 'gills', won: 1 }, p1: { q: 'paleHunger', won: 1 } } } } };
  const lost = { quirks: [] };
  Run.returnedAfterFight(run, g, false, lost);
  assert.ok(units[0].quirks.indexOf('gills') < 0, 'a lost fight keeps nothing');
  const sm = { quirks: [] };
  Run.returnedAfterFight(run, g, true, sm);
  assert.ok(units[0].quirks.indexOf('gills') >= 0);
  assert.ok(units[1].quirks.indexOf('paleHunger') < 0, 'one copy: the first only');
  assert.deepEqual(sm.quirks.map(x => x.quirk), ['gills']);
  // Two copies: both; a soldier that won no clash, or fell, keeps nothing.
  const two = descent(['gospel_returned', 'gospel_returned']);
  const tu = two.army.filter(u => Engine.INFO[u.type].mover).slice(0, 3);
  for (const u of tu) u.quirks = u.quirks.filter(q => muts.indexOf(q) < 0);
  const tg = { pieces: tu.map((u, i) => ({ id: 'p' + i, owner: 'player', unit: u.uid, type: u.type, alive: i !== 2 })),
    memo: { player: { returned: { p0: { q: 'gills', won: 0 }, p1: { q: 'lidless', won: 1 }, p2: { q: 'gills', won: 1 } } } } };
  Run.returnedAfterFight(two, tg, true, { quirks: [] });
  assert.ok(tu[0].quirks.indexOf('gills') < 0 && tu[1].quirks.indexOf('lidless') >= 0 && tu[2].quirks.indexOf('gills') < 0);
  // The roster's soldier is not touched in the fight: the mutation lives on the piece only.
  const real = descent(['gospel_returned']);
  const rg = fight(real);
  const mover = rg.pieces.find(p => p.owner === 'player' && p.unit && Engine.INFO[p.type].mover && p.r >= 0);
  const unit = real.army.find(u => u.uid === mover.unit), had = unit.quirks.slice();
  mover.alive = false;
  Engine.enterPiece(rg, 'player', mover.id);
  assert.deepEqual(unit.quirks, had);
});

/* ---------- The Many-Named Anatomy Chart ---------- */
test('The Many-Named Anatomy Chart: the one sung away takes the other’s abilities for the fight; raised, it holds both; nothing it lends is sung on', () => {
  const s = hand([['major', 4, 2, { quirks: ['steady'] }], ['sapper', 4, 3, { quirks: ['wary'] }], ['banner', 5, 5]], [['captain', 0, 3], ['banner', 0, 0]],
    { player: { hymn: true, fleshOfMany: 1, raise: 2 } });
  const ev = act(s, 'hymn', { by: 'p0', at: 'p1' });
  const a = byId(s, 'p0'), b = byId(s, 'p1');
  assert.deepEqual(a.quirks.slice().sort(), ['steady', 'wary'], 'the Hymn as ever');
  assert.deepEqual(b.quirks.slice().sort(), ['steady', 'wary'], 'the one sung away takes the other’s');
  assert.equal(fired(ev, 'fleshOfMany')[0].data.n, 1);
  assert.deepEqual(s.memo.player.fleshOfMany, { p1: ['steady'] });
  // Raised, it holds both.
  act(s, 'raise', 'p1');
  assert.deepEqual(byId(s, 'p1').quirks.slice().sort(), ['steady', 'wary']);
  // A second Hymn of the same two (beside each other again): the lent copy is never carried on, and the vessel's
  // lending is replaced, not added to, so the two stay as they were.
  s.uses.player.hymn = 1;
  standAt(s, 'p1', 4, 3);
  standAt(s, 'p0', 4, 2);
  const ev2 = act(s, 'hymn', { by: 'p0', at: 'p1' });
  assert.ok(ev2, 'the second Hymn is sung');
  const count = (p, q) => p.quirks.filter(x => x === q).length;
  // The one that stays: its own steady once; the base Hymn carried the vessel's own wary in each time.
  assert.equal(count(byId(s, 'p0'), 'steady'), 1, 'the lent steady carried in is taken back');
  assert.equal(count(byId(s, 'p0'), 'wary'), 2);
  assert.deepEqual(byId(s, 'p1').quirks.slice().sort(), ['steady', 'wary'], 'the vessel as it was');
  assert.deepEqual(s.memo.player.fleshOfMany, { p1: ['steady'] });
  // An ability the vessel cannot hold is not lent (a 1's own ability on a 3, say): only those Engine.quirkFits allows.
  const fitsAll = Engine.quirkFits;
  Engine.quirkFits = (q, t) => q !== 'steady' && fitsAll(q, t);
  const w = hand([['major', 4, 2, { quirks: ['steady', 'wary'] }], ['sapper', 4, 3], ['banner', 5, 5]], [['captain', 0, 3], ['banner', 0, 0]], { player: { hymn: true, fleshOfMany: 1 } });
  act(w, 'hymn', { by: 'p0', at: 'p1' });
  Engine.quirkFits = fitsAll;
  assert.deepEqual(byId(w, 'p1').quirks, ['wary']);
  // Unheld: the Hymn as ever, the vessel keeps its own.
  const t = hand([['major', 4, 2, { quirks: ['steady'] }], ['sapper', 4, 3, { quirks: ['wary'] }], ['banner', 5, 5]], [['captain', 0, 3], ['banner', 0, 0]], { player: { hymn: true } });
  act(t, 'hymn', { by: 'p0', at: 'p1' });
  assert.deepEqual(byId(t, 'p1').quirks, ['wary']);
});

test('batch I4: the horrors’ view holds none of the Order’s private memo', () => {
  const s = hand(RISE(), RISE_FOES(), { player: { drownedRosary: 1, gospelReturned: 1, raise: 3, saltAltar: 1, blackEstuary: 1, fleshOfMany: 1 } });
  down(s, 'p0', 'p1');
  act(s, 'raise', 'p0'); act(s, 'raise', 'p1');
  s.memo.player.saltAltar = { n: 1 }; s.memo.player.fleshOfMany = { p1: [] }; s.memo.player.estuaryOwed = 1; s.memo.player.blackEstuary = 1;
  const seen = Engine.viewFor(s, 'enemy').memo.player;
  for (const k of ['saltAltar', 'blackEstuary', 'estuaryOwed', 'drownedRosary', 'rosaryOwed', 'orderNews', 'returned', 'fleshOfMany']) assert.equal(seen[k], undefined, k);
  assert.ok(Engine.viewFor(s, 'player').memo.player.returned, 'yours to see');
});
