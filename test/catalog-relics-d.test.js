'use strict';
/* The revised relic catalog, batch D (docs/RELIC_CATALOG.md): identification and what it pays. Identified means shown
 * by a fight, a rule or an act (never known as the fight began), or narrowed to one kind by the side's pencil facts;
 * each rule counts a horror once a fight. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, hidden, go, mine, fired, clash, fireOn } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

// The Unopened Dispatch Case was retired (docs/COMBOS.md section 5); its rule stays below, read by no relic. The
// Eye-Struck Penny and the Dissection Notebook were retired with it and brought back by the owner the same day.
const BATCH = ['davids_stone', 'pavlovs_bell', 'all_seeing_coin', 'notes_dissection', 'price_of_knowledge', 'the_witness',
  'empty_catalogue', 'book_reads_back', 'omniscient_eye', 'forbidden_index', 'forgotten_face', 'anatomists_lens'];
// A board with six hidden horror movers, a hidden trap and the Volume; the player's major waits at (5,0).
function field(mods) {
  return hand([['major', 5, 0], ['banner', 5, 5]],
    [['banner', 0, 0, hidden], ['mine', 0, 1, hidden], ['runner', 1, 0, hidden], ['sapper', 1, 2, hidden], ['seer', 1, 3, hidden], ['colonel', 1, 5, hidden],
      ['captain', 0, 5, hidden], ['runner', 0, 3, hidden]], { player: mods });
}
// Show k of the horrors' movers (as a fight would), then let a quiet move read them.
function identify(s, ids) {
  for (const id of ids) Object.assign(Engine.byId(s, id), { revealed: true, seen: 'fight' });
  const p = Engine.byId(s, 'p0');
  return mine(s, 'p0', p.r === 5 ? 4 : 5, p.c);
}

test('batch D: every relic has its flag, icon, stack line and a mod default', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
  }
  const on = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['group:catalog'] });
  on.act = 3;
  const pool = Run.relicPool(on);
  for (const id of BATCH.filter(x => x !== 'pavlovs_bell' || on.army.some(u => u.type === 'mine'))) assert.ok(pool.indexOf(id) >= 0, id + ' dealt on floor III');
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'grandarmy', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), []);
  for (const id of BATCH) {
    const off = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['-' + C.RELICS[id].flag] });
    off.act = 3;
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
});

test('The Unopened Dispatch Case: a draw-back from a horror already shown pays 6 silver, the first two in each fight (two more a copy)', () => {
  const w = clash('major', 'colonel', { ordersNeverDelivered: 1, anyWithdraw: 3 });
  assert.equal(w.result, 'withdrew');
  assert.deepEqual(fired(w.ev, 'ordersNeverDelivered').map(e => e.data.silver), [6]);
  // A hidden horror: no order to deliver.
  assert.equal(fired(clash('major', 'colonel', { ordersNeverDelivered: 1, anyWithdraw: 3 }, [], hidden).ev, 'ordersNeverDelivered').length, 0);
  const three = k => {
    const s = hand([['major', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 0]], { player: { ordersNeverDelivered: k, anyWithdraw: 9 } });
    Engine.byId(s, 'p0').withdraws = 9;
    let paid = 0;
    for (let i = 0; i < 3; i++) paid += fired(mine(s, 'p0', 3, 2), 'ordersNeverDelivered').length;
    return paid;
  };
  assert.equal(three(1), 2);
  assert.equal(three(2), 3);
});

test('The Slinger’s Pebble: the first defeat by three ranks or more in each fight shows the two hidden movers nearest it', () => {
  const s = field({ davidsStone: 1 });
  s.pieces.push(Object.assign({}, Engine.byId(s, 'p0'), { id: 'p2', type: 'runner', r: 2, c: 5 }));
  Engine.byId(s, 'e5').revealed = true;   // the colonel at (1,5), seen
  const ev = mine(s, 'p2', 1, 5);
  assert.equal(ev.attack.result, 'defender');
  const st = fired(ev, 'davidsStone');
  assert.equal(st.length, 1);
  assert.equal(st[0].data.n, 2);
  // The nearest two to (1,5): the captain (0,5) and the seer (1,3).
  assert.deepEqual(st[0].ids.slice(1).sort(), ['e6', 'e4'].sort());
  // Once a fight: a second such defeat shows nothing.
  s.pieces.push(Object.assign({}, Engine.byId(s, 'p0'), { id: 'p3', type: 'runner', r: 2, c: 5, alive: true }));
  assert.equal(fired(mine(s, 'p3', 1, 5), 'davidsStone').length, 0);
  // Two ranks is not enough; a strike is no defeat by rank.
  assert.equal(fired(clash('sapper', 'colonel', { davidsStone: 1 }).ev, 'davidsStone').length, 0);
});

test('The Miskatonic Handbell: each trap’s first kill shows the nearest hidden mover, at most two a fight a copy', () => {
  const s = hand([['mine', 4, 2], ['mine', 4, 3], ['mine', 4, 5], ['major', 5, 0], ['banner', 5, 5]],
    [['major', 3, 2], ['major', 3, 3], ['runner', 2, 5], ['sapper', 1, 2, hidden], ['seer', 0, 3, hidden], ['runner', 0, 5, hidden], ['banner', 0, 0, hidden]], { player: { pavlovsBell: 1 } });
  s.turn = 'enemy';
  const a = go(s, 'e0', 4, 2);
  assert.equal(a.attack.result, 'defender');
  assert.deepEqual(fired(a, 'pavlovsBell')[0].ids, ['p0', 'e3'], 'the sapper at (1,2) is nearest');
  s.turn = 'enemy'; s.movedThisTurn.enemy = [];
  assert.equal(fired(go(s, 'e1', 4, 3), 'pavlovsBell').length, 1);
  s.turn = 'enemy'; s.movedThisTurn.enemy = [];
  assert.equal(fired(go(s, 'e2', 4, 5), 'pavlovsBell').length, 0, 'two a fight with one copy');
  assert.equal(Engine.byId(s, 'e5').revealed, false);
});

test('The Eye-Struck Penny and the Dissection Notebook: every third horror identified, counted once each', () => {
  const s = field({ allSeeingCoin: 1, notesDissection: 2 });
  let ev = identify(s, ['e2', 'e3']);
  assert.equal(fired(ev, 'allSeeingCoin').length, 0);
  ev = identify(s, ['e4']);
  assert.deepEqual(fired(ev, 'allSeeingCoin').map(e => e.data.silver), [6]);
  assert.deepEqual(fired(ev, 'notesDissection').map(e => e.data.sanity), [6], 'two copies: 6 sanity');
  // Hidden and shown again: counted once.
  Object.assign(Engine.byId(s, 'e4'), { revealed: false, seen: null });
  assert.equal(fired(identify(s, ['e4']), 'allSeeingCoin').length, 0);
  // Narrowed to one kind by pencil facts counts as identified.
  s.facts.player.e5 = Engine.TYPES.filter(t => t !== 'colonel');
  ev = identify(s, ['e6', 'e7']);
  assert.deepEqual(fired(ev, 'allSeeingCoin').map(e => e.data.silver), [6]);
  // Known as the fight began: never counted.
  const t = field({ allSeeingCoin: 1 });
  for (const id of ['e2', 'e3', 'e4']) Object.assign(Engine.byId(t, id), { revealed: true, seen: 'start' });
  assert.equal(fired(mine(t, 'p0', 4, 0), 'allSeeingCoin').length, 0);
});

test('The Eye-Struck Penny stops at 18 silver a fight a copy', () => {
  const s = hand([['major', 5, 0], ['banner', 5, 5]], Array.from({ length: 12 }, (_, i) => ['runner', Math.floor(i / 6), i % 6, hidden]).concat([['banner', 2, 0, hidden]]), { player: { allSeeingCoin: 1 } });
  const ev = identify(s, s.pieces.filter(p => p.owner === 'enemy' && p.type === 'runner').map(p => p.id));
  assert.deepEqual(fired(ev, 'allSeeingCoin').map(e => e.data.silver), [18]);
});

test('The Overdue Notice: 5 silver and 1 sanity for each horror identified; the run pays and takes them', () => {
  const s = field({ priceOfKnowledge: 1 });
  const ev = identify(s, ['e2', 'e3']);
  assert.deepEqual(fired(ev, 'priceOfKnowledge').map(e => [e.data.silver, e.data.toll]), [[10, 2]]);
  const run = Run.newRun({ seed: 5, start: 'grandarmy', flags: ['group:catalog'] });
  run.silver = 0; run.sanity = 20;
  Run.catalogPay(run, ev);
  assert.deepEqual([run.silver, run.sanity], [10, 18]);
  assert.equal(ev.sanityLoss, 2);
});

test('The Unsigned Statement: a soldier that shows a hidden horror fights two ranks higher against that one for the rest of the fight', () => {
  const s = hand([['major', 4, 2], ['major', 4, 3], ['banner', 5, 5]], [['colonel', 3, 2, hidden], ['colonel', 3, 3], ['banner', 0, 0]], { player: { theWitness: 1, anyWithdraw: 2 } });
  Engine.byId(s, 'p0').withdraws = 2;
  const ev = mine(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'withdrew');
  assert.deepEqual(fired(ev, 'theWitness')[0].ids, ['p0', 'e0']);
  // 4 + 2 against the 5 it showed: a win; against the other colonel nothing changes; the other major gains nothing.
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(s, 'p0', 'e0')), 'attacker');
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(s, 'p0', 'e1')), 'defender');
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(s, 'p1', 'e0')), 'defender');
  // An attack on a horror already shown witnesses nothing.
  assert.equal(fired(clash('major', 'colonel', { theWitness: 1, anyWithdraw: 1 }).ev, 'theWitness').length, 0);
});

test('The Blank Accession Book: each horror identified fights one rank lower a copy, once a horror', () => {
  const s = field({ emptyCatalogue: 1 });
  const ev = identify(s, ['e5']);
  assert.deepEqual(fired(ev, 'emptyCatalogue')[0].ids, ['e5']);
  assert.equal(Engine.byId(s, 'e5').combatMark.emptyCatalogue, -1);
  // The colonel now fights at 4: a major ties it.
  Object.assign(Engine.byId(s, 'p0'), { r: 2, c: 5 });
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(s, 'p0', 'e5')), 'both');
  Object.assign(Engine.byId(s, 'p0'), { r: 5, c: 0 });
  Object.assign(Engine.byId(s, 'e5'), { revealed: false, seen: null });
  identify(s, ['e5']);
  assert.equal(Engine.byId(s, 'e5').combatMark.emptyCatalogue, -1, 'hidden and shown again: lowered once');
  const t = field({ emptyCatalogue: 3 });
  identify(t, ['e5']);
  assert.equal(Engine.byId(t, 'e5').combatMark.emptyCatalogue, -3);
});

test('The Self-Annotating Octavo: each of the first three of yours the horrors identify shows one of their hidden movers', () => {
  const s = hand([['major', 5, 0, hidden], ['captain', 5, 1, hidden], ['colonel', 5, 2, hidden], ['sapper', 5, 3, hidden], ['runner', 4, 3, hidden], ['banner', 5, 5]],
    [['runner', 0, 2, hidden], ['sapper', 0, 3, hidden], ['seer', 1, 0, hidden], ['major', 1, 2, hidden], ['runner', 1, 3, hidden], ['banner', 0, 0, hidden]], { player: { bookReadsBack: 1 } });
  for (const id of ['p0', 'p1']) Object.assign(Engine.byId(s, id), { revealed: true, seen: 'fight' });
  let ev = mine(s, 'p4', 4, 4);
  assert.equal(fired(ev, 'bookReadsBack')[0].data.n, 2);
  for (const id of ['p2', 'p3']) Object.assign(Engine.byId(s, id), { revealed: true, seen: 'fight' });
  ev = mine(s, 'p4', 4, 3);
  assert.equal(fired(ev, 'bookReadsBack')[0].data.n, 1, 'three a copy');
  assert.equal(s.pieces.filter(p => p.owner === 'enemy' && p.revealed).length, 3);
});

test('The Many-Pupilled Glass Eye: one look shows every hidden horror mover (never a trap or the Volume); the run takes 10 sanity and no sighting price', () => {
  const s = field({ omniscientEye: 1 });
  assert.ok(Engine.canAction(s, 'player', 'omniscientEye'));
  const ev = Engine.useAction(s, 'player', 'omniscientEye', null);
  assert.equal(fired(ev, 'omniscientEye')[0].data.n, 6);
  assert.equal(Engine.byId(s, 'e0').revealed, false);
  assert.equal(Engine.byId(s, 'e1').revealed, false);
  assert.equal(Engine.canAction(s, 'player', 'omniscientEye'), false, 'nothing left to see');
  assert.equal(Engine.canAction(field({}), 'player', 'omniscientEye'), false, 'not held');
});

test('The Painted-Over Portrait: a shown soldier is hidden again and forgotten, once in each fight a copy', () => {
  const s = hand([['major', 4, 2], ['captain', 4, 3], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: { forgottenFace: 1 } });
  s.facts.enemy.p0 = ['warlord'];
  const ev = Engine.useAction(s, 'player', 'forgottenFace', 'p0');
  assert.ok(ev);
  assert.equal(Engine.byId(s, 'p0').revealed, false);
  assert.equal(s.facts.enemy.p0, undefined, 'the horrors forget it');
  assert.equal(Engine.canAction(s, 'player', 'forgottenFace'), false, 'one a fight with one copy');
  const t = hand([['major', 4, 2], ['captain', 4, 3], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], { player: { forgottenFace: 2 } });
  Engine.useAction(t, 'player', 'forgottenFace', 'p0');
  assert.ok(Engine.canAction(t, 'player', 'forgottenFace'));
});

test('The Library’s Shelf-List: before you arrange three horror movers are shown; the horrors see three of yours as the fight starts', () => {
  const s = hand([['major', 5, 0, hidden], ['captain', 5, 1, hidden], ['colonel', 5, 2, hidden], ['sapper', 5, 3, hidden], ['mine', 4, 3, hidden], ['banner', 5, 5, hidden]],
    [['major', 0, 3], ['banner', 0, 0]], { player: { forbiddenIndex: 1 } });
  const ev = fireOn(s, 'deploy', { side: 'player', choices: s.deployChoices });
  assert.equal(fired(ev, 'forbiddenIndex')[0].data.n, 3);
  assert.equal(s.pieces.filter(p => p.owner === 'player' && p.revealed).length, 3);
  assert.ok(s.pieces.filter(p => p.owner === 'player' && p.revealed).every(p => Engine.INFO[p.type].mover));
  // The run: a lineup locked with the relic shows three of the horrors' movers before you arrange.
  const run = Run.newRun({ seed: 21, start: 'grandarmy', flags: ['group:catalog'] });
  run.relics.push('forbidden_index');
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  const g = run.fight.game;
  assert.equal(g.phase, 'deploy');
  assert.equal(g.pieces.filter(p => p.owner === 'enemy' && p.revealed && Engine.INFO[p.type].mover).length, 3);
  assert.equal(run.fight.indexShown.length, 3);
});

test('The Anatomist’s Lens: destroying a horror it knew counts a fight; the third teaches an ability', () => {
  const won = clash('major', 'sapper', { anatomistsLens: 1 });
  assert.equal(won.result, 'attacker');
  assert.deepEqual(won.s.memo.player.anatomistsLens, { p0: 1 });
  assert.equal(clash('major', 'sapper', { anatomistsLens: 1 }, [], hidden).s.memo.player.anatomistsLens, undefined, 'a hidden horror was not known');
  const run = Run.newRun({ seed: 9, start: 'grandarmy', flags: ['group:catalog'] });
  run.relics.push('anatomists_lens');
  const u = run.army.find(x => Engine.INFO[x.type].mover), before = u.quirks.length;
  const g = { pieces: [{ id: 'p0', owner: 'player', unit: u.uid, type: u.type, alive: true }], memo: { player: { anatomistsLens: { p0: 1 } } } };
  for (let i = 0; i < 3; i++) Run.catalogAfterFight(run, g, i !== 1, { quirks: [] });
  assert.equal(u.quirks.length, before + 1);
  assert.equal(u.dev.lens, 0);
});
