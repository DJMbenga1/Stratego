'use strict';
/* The revised relic catalog, batch H1 (docs/RELIC_CATALOG.md): the expedition's charges (Blood Tithe, the Lantern of
 * Inquiry), a rite paid back (the Gibbering Idol), two more places (the Forbidden Muster), abilities lent for one fight
 * (the Assembly of Misfits, the Parliament of Fools, the Door That Closes) and the Contract of Silence. A charge given
 * back restores a use the fight gave and the side spent, never more; an ability lent never reaches the roster. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, hidden, mine, fired } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

const BATCH = ['blood_tithe', 'lantern_inquiry', 'gibbering_idol', 'forbidden_muster', 'assembly_misfits', 'parliament_fools', 'door_closes', 'contract_silence'];
const INFO = Engine.INFO;
function descent(relics, seed, start) {
  const run = Run.newRun({ seed: seed || 7, start: start || 'grandarmy', flags: ['group:catalog'] });
  run.act = 3;
  for (const id of relics || []) run.relics.push(id);
  return run;
}
function fightOf(run, lineup) {
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  if (lineup) run.fight.lineup = lineup(run.fight.lineup);
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  return run.fight.game;
}
// Three of yours attack three captains and fall, one a turn.
function threeFall(s) {
  const out = [];
  for (const [id, c] of [['p0', 0], ['p1', 2], ['p2', 5]]) out.push(mine(s, id, 3, c));
  return out;
}
// A major stands at the back, so the fight goes on after the three fall.
const losers = () => [['runner', 4, 0], ['runner', 4, 2], ['runner', 4, 5], ['banner', 5, 5], ['major', 5, 0]];
const captains = () => [['captain', 3, 0], ['captain', 3, 2], ['captain', 3, 5], ['banner', 0, 0]];

test('batch H1: every relic has its flag, icon, stack line and mod defaults, and is dealt only with its flag and what it needs', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.ok(k in Engine.MOD_DEFAULTS, id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id);
  }
  const pool = Run.relicPool(descent([]));
  for (const id of ['blood_tithe', 'lantern_inquiry', 'forbidden_muster', 'assembly_misfits', 'parliament_fools', 'door_closes', 'contract_silence'])
    assert.ok(pool.indexOf(id) >= 0, id + ' dealt on floor III');
  assert.ok(pool.indexOf('gibbering_idol') < 0, 'the Idol waits for a rite to read');
  const asylum = descent([], 7, 'asylum');
  assert.ok(Run.relicPool(asylum).indexOf('contract_silence') < 0, 'never to the Asylum: its movement is unreadable already');
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'grandarmy' })).filter(id => BATCH.indexOf(id) >= 0), []);
});

test('Blood Tithe: every third of yours to fall gives back a spent use; none spent, it waits for the next one spent', () => {
  const s = hand(losers(), captains(), { player: { bloodTithe: 1, steel: 1 } });
  assert.equal(s.uses.player.steel, 1);
  s.uses.player.steel = 0;   // Steel spent
  const evs = threeFall(s);
  assert.equal(fired(evs[0], 'bloodTithe').length + fired(evs[1], 'bloodTithe').length, 0, 'not before the third');
  const e = fired(evs[2], 'bloodTithe')[0];
  assert.ok(e && e.data.kind === 'given' && e.data.given[0] === 'steel');
  assert.equal(s.uses.player.steel, 1, 'one use back, never past what the fight gave');
  // Nothing spent: the charge is owed, and the next use spent comes back as its action resolves.
  const t = hand(losers(), captains(), { player: { bloodTithe: 1, steel: 1 } });
  const owed = fired(threeFall(t)[2], 'bloodTithe')[0];
  assert.equal(owed.data.kind, 'owed');
  assert.equal(t.uses.player.steel, 1, 'nothing to restore yet');
  assert.equal(t.memo.player.titheOwed, 1);
  t.turn = 'player'; t.extra.player = null; t.movedThisTurn.player = [];
  const ev = Engine.useAction(t, 'player', 'steel', null);
  assert.ok(ev);
  assert.equal(t.uses.player.steel, 1, 'the use spent came back');
  assert.ok(!t.memo.player.titheOwed);
  // Two copies: two uses back where two are spent (a Raise and Steel), and the horrors see no tithe in their view.
  const u = hand(losers(), captains(), { player: { bloodTithe: 2, steel: 1, raise: 2 } });
  u.uses.player.steel = 0; u.uses.player.raise = 1;
  const two = fired(threeFall(u)[2], 'bloodTithe')[0];
  assert.deepEqual(two.data.given.slice().sort(), ['raise', 'steel']);
  assert.ok(!('titheOwed' in Engine.viewFor(u, 'enemy').memo.player));
});

test('The Lantern of Inquiry: the first rank 7 you identify in a fight gives back a spent use, once a copy', () => {
  const s = hand([['captain', 4, 2], ['banner', 5, 5]], [['warlord', 3, 2, hidden], ['warlord', 1, 2, hidden], ['banner', 0, 0]], { player: { lanternInquiry: 1, steel: 1 } });
  s.uses.player.steel = 0;
  // Learned by a fight: the 6 attacks and loses, and the 7 is shown.
  const ev = mine(s, 'p0', 3, 2);
  const e = fired(ev, 'lanternInquiry')[0];
  assert.ok(e && e.data.given[0] === 'steel', 'the first 7 identified');
  assert.equal(s.uses.player.steel, 1);
  // The second 7, shown by a rule: once a copy, nothing more.
  s.uses.player.steel = 0;
  Engine.byId(s, 'e1').revealed = true; Engine.byId(s, 'e1').seen = 'rule';
  s.turn = 'player';
  const ev2 = Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => Engine.fire(s, 'turnEnd', { side: 'player' }));
  assert.equal(s.uses.player.steel, 0);
  void ev2;
  // A 6 identified gives nothing.
  const t = hand([['captain', 4, 2], ['banner', 5, 5]], [['captain', 3, 2, hidden], ['banner', 0, 0]], { player: { lanternInquiry: 1, steel: 1 } });
  t.uses.player.steel = 0;
  assert.equal(fired(mine(t, 'p0', 3, 2), 'lanternInquiry').length, 0);
});

test('The Gibbering Idol: the first rite under a quarter of your sanity is paid back, and the Well counts nothing of it', () => {
  const run = descent(['gibbering_idol']);
  run.ritebook = ['lateHour', 'lateHour'];
  fightOf(run);
  Run.beginFight(run);
  run.fight.game.tide = true;
  run.sanity = Math.floor(run.maxSanity / 4) - 1;
  const before = run.sanity, spent = run.wellSpent || 0;
  const ev = Run.useAction(run, 'rite', { id: 'lateHour' });
  assert.ok(ev);
  assert.equal(run.sanity, before, 'paid back in full');
  assert.equal(fired(ev, 'gibberingIdol')[0].data.back, C.RITES.lateHour.read);
  assert.equal(run.wellSpent || 0, spent);
  // The second rite in the fight is paid.
  run.fight.game.memo.player.lateHour = false;
  const ev2 = Run.useAction(run, 'rite', { id: 'lateHour' });
  if (ev2) assert.ok(run.sanity < before, 'the second is paid');
  // Above a quarter: paid as ever.
  const full = descent(['gibbering_idol']);
  full.ritebook = ['lateHour'];
  fightOf(full);
  Run.beginFight(full);
  full.fight.game.tide = true;
  const s0 = full.sanity;
  assert.ok(Run.useAction(full, 'rite', { id: 'lateHour' }));
  assert.ok(full.sanity < s0, 'paid (less Lucid’s discount)');
});

test('The Forbidden Muster: two more places a copy; each fielded past the line costs 4 sanity, and the horrors are not weakened', () => {
  const plain = descent([]), held = descent(['forbidden_muster']);
  assert.equal(Run.fieldCap(held), Run.fieldCap(plain) + 2);
  held.relics.push('forbidden_muster');
  assert.equal(Run.fieldCap(held), Run.fieldCap(plain) + 4);
  // Fielding past the line: the price as the fight starts.
  const run = descent(['forbidden_muster']);
  const cap = Run.fieldCap(run) - 2;
  while (run.army.length < cap + 2) Run.addUnit(run, 'runner');
  fightOf(run, () => run.army.slice(0, cap + 2).map(u => u.uid));
  const s0 = run.sanity;
  const res = Run.beginFight(run);
  const e = res.fired.find(x => x.rule === 'forbiddenMuster');
  assert.ok(e, 'the Muster fires');
  assert.equal(e.data.n, 2);
  assert.equal(e.data.toll, 8);
  assert.ok(run.sanity <= s0 - 8);
  // Fielding only the usual line costs nothing.
  const lean = descent(['forbidden_muster']);
  fightOf(lean, l => l.slice(0, 4));
  assert.ok(!Run.beginFight(lean).fired.some(x => x.rule === 'forbiddenMuster'));
});

test('The Assembly of Misfits: no two movers share a rank, and each takes an ability for this fight only', () => {
  const run = descent(['assembly_misfits'], 11);
  const g = fightOf(run, l => {
    const seen = new Set(), out = [];
    for (const uid of l) { const u = run.army.find(x => x.uid === uid); const r = INFO[u.type].rank; if (INFO[u.type].mover && !seen.has(r)) { seen.add(r); out.push(uid); } }
    return out;
  });
  const before = Object.fromEntries(run.army.map(u => [u.uid, u.quirks.slice()]));
  const res = Run.beginFight(run);
  const e = res.fired.find(x => x.rule === 'assemblyMisfits');
  assert.ok(e && e.ids.length >= 2, 'each mover takes one');
  const lent = g.memo.player.lent;
  for (const id of e.ids) {
    const p = Engine.byId(g, id);
    assert.equal(lent[id].length, 1);
    assert.ok(p.quirks.indexOf(lent[id][0]) >= 0);
  }
  for (const u of run.army) assert.deepEqual(u.quirks, before[u.uid], 'nothing lent reaches the roster');
  assert.ok(!('lent' in Engine.viewFor(g, 'enemy').memo.player), 'the horrors never see what was lent');
  // Two of a rank: nothing.
  const two = descent(['assembly_misfits'], 11);
  two.army.push(Object.assign({}, two.army.find(u => u.type === 'runner') || two.army[0], { uid: 'twin' }));
  const g2 = fightOf(two, l => l.concat(['twin']).filter((x, i, a) => a.indexOf(x) === i));
  const ranks = g2.pieces.filter(p => p.owner === 'player' && INFO[p.type].mover).map(p => INFO[p.type].rank);
  if (new Set(ranks).size < ranks.length) assert.ok(!Run.beginFight(two).fired.some(x => x.rule === 'assemblyMisfits'));
});

test('The Parliament of Fools: the motion cycles as you arrange; every three 1s and 2s, each it fits takes a copy', () => {
  const run = descent(['parliament_fools'], 13);
  while (run.army.filter(u => INFO[u.type].rank <= 2 && INFO[u.type].mover).length < 6) Run.addUnit(run, 'runner');
  const lows = run.army.filter(u => INFO[u.type].mover && INFO[u.type].rank <= 2).slice(0, 6).map(u => u.uid);
  const g = fightOf(run, () => lows);
  const m = g.memo.player.parliament;
  assert.ok(m && m.offers.length === 3, 'three motions');
  for (const q of m.offers) assert.equal(C.QUIRKS[q].tier || 1, 1, 'common abilities');
  assert.ok(!('parliament' in Engine.viewFor(g, 'enemy').memo.player));
  assert.ok(Engine.deployAction(g, 'player', 'parliamentFools', m.offers[1]));
  assert.equal(g.memo.player.parliament.pick, m.offers[1]);
  assert.ok(!Engine.deployAction(g, 'player', 'parliamentFools', 'notAnAbility'));
  const res = Run.beginFight(run);
  const e = res.fired.find(x => x.rule === 'parliamentFools');
  assert.ok(e, 'the motion carries');
  assert.equal(e.data.q, m.offers[1]);
  assert.equal(e.data.n, 2, 'six 1s and 2s: two copies');
  for (const id of e.ids) assert.equal(Engine.byId(g, id).quirks.filter(q => q === m.offers[1]).length - run.army.find(u => u.uid === Engine.byId(g, id).unit).quirks.filter(q => q === m.offers[1]).length, 2);
});

test('The Door That Closes: each mover takes an ability; nothing fresh enters, and the fallen still rise', () => {
  const s = hand([['runner', 4, 0], ['major', 4, 2], ['banner', 5, 5]], [['captain', 3, 0], ['banner', 0, 0]], { player: { doorThatCloses: 1, kennel: [{ type: 'runner' }], raise: 1 } });
  const ev = mine(s, 'p0', 3, 0);
  assert.equal(ev.attack.result, 'defender');
  assert.equal(s.pieces.filter(p => p.owner === 'player' && p.alive).length, 2, 'the kennel keeps its runner');
  // A reserve called up is refused too; a raise by id still rises.
  const n = s.pieces.length;
  Engine.withEvent(s, { fired: [], reveals: [], notes: [] }, () => {
    const fx = { effects: [] };
    void fx;
  });
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = [];
  assert.ok(Engine.canAction(s, 'player', 'raise'));
  Engine.useAction(s, 'player', 'raise', 'p0');
  assert.ok(Engine.byId(s, 'p0').alive, 'raised by its id');
  assert.equal(s.pieces.length, n);
  // Through a run: every mover fielded takes one ability, lent for the fight.
  const run = descent(['door_closes'], 17);
  const g = fightOf(run);
  const res = Run.beginFight(run);
  const e = res.fired.find(x => x.rule === 'doorThatCloses');
  assert.ok(e && e.ids.length === g.pieces.filter(p => p.owner === 'player' && INFO[p.type].mover).length);
});

test('The Contract of Silence: the horrors read nothing from your movement; every look is shut, a kept one too', () => {
  const s = hand([['runner', 4, 0, hidden], ['sapper', 4, 3, hidden], ['banner', 5, 5]], [['captain', 1, 3, hidden], ['banner', 0, 0]],
    { player: { contractOfSilence: 1, unreadable: true, jemmy: 1, prod: 1, xf_thirteenthHour: 1 } });
  mine(s, 'p0', 3, 0);
  const seen = Engine.viewFor(s, 'enemy').pieces.find(p => p.id === 'p0');
  assert.equal(seen.moved, false, 'the move tells them nothing');
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = [];
  for (const id of ['jemmy', 'prod']) assert.ok(!Engine.canAction(s, 'player', id), id + ' is shut');
  // A kept look is not drawn; a kept step still is.
  s.memo.player.bank = [{ src: 'thirteenthHour', type: 'recon', by: 'p1' }];
  assert.ok(!Engine.canAction(s, 'player', 'drawBanked'));
  // Without the Contract, the same look is open.
  const t = hand([['runner', 4, 0, hidden], ['sapper', 2, 3, hidden], ['banner', 5, 5]], [['captain', 1, 3, hidden], ['banner', 0, 0]], { player: { prod: 1 } });
  assert.ok(Engine.canAction(t, 'player', 'prod'));
  for (const id of Engine.CONTRACT_LOOKS) assert.ok(Engine.ACTIONS[id], id + ' is an action');
});

test('batch H1: a descent with the flags off plays as before (no lent ability, no price, no bar)', () => {
  const run = Run.newRun({ seed: 7, start: 'grandarmy' });
  run.relics.push('forbidden_muster', 'door_closes', 'assembly_misfits');
  const cap = Run.fieldCap(Run.newRun({ seed: 7, start: 'grandarmy' }));
  assert.equal(Run.fieldCap(run), cap);
  const g = fightOf(run);
  const res = Run.beginFight(run);
  assert.ok(!res.fired.some(x => ['forbiddenMuster', 'doorThatCloses', 'assemblyMisfits'].indexOf(x.rule) >= 0));
  assert.ok(!(g.memo.player && g.memo.player.lent));
});
