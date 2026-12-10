'use strict';
/* The revised relic catalog, batch I3 (docs/RELIC_CATALOG.md): the Burglars' crew. In the fight, the Boston Calling
 * Card (a disguise given back, put on through a free action), the Crooked Purse (half a bribe back) and the Stolen
 * Signet (an assassin learns from the horror it killed, after a won fight); at the run, the Two-Handed Bill of Sale (a
 * quarter off between relics and recruits), the Unpriced Auction Catalogue (a relic sold buys a lower one, never sold again) and the
 * Turncoats’ Ledger (a bribed horror stays, for silver). Nothing here shows the horrors what the player knows, or the
 * player what the horrors are. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, hidden, mine, fired } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

const BATCH = ['boston_calling_card', 'crooked_purse', 'crooked_contract', 'black_auction', 'stolen_inheritance', 'price_of_loyalty'];
function descent(relics, start, seed) {
  const run = Run.newRun({ seed: seed || 7, start: start || 'burglars', flags: ['group:catalog'] });
  run.act = 3;
  for (const id of relics || []) run.relics.push(id);
  return run;
}
const summary = () => ({ quirks: [] });
// An ordinary ability (earnable, common to rare, never a curse) that fits each of these roles.
const fitting = (run, ...types) => C.earnableFor(run.flags, run.startId)
  .filter(q => types.every(t => C.QUIRKS[q].fits(t)) && !C.QUIRKS[q].curse && (C.QUIRKS[q].tier || 1) <= 3);
// A fight's end as the run reads it: the pieces standing, the memo and mods the fight kept.
function ending(run, pieces, memo, mods) {
  run.fight = { down: [], fellUnits: [] };
  return { pieces: pieces || [], memo: { player: memo || {} }, mods: { player: mods || {} } };
}
function fightOf(run) {
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  if (run.fight.game.phase !== 'battle') Run.beginFight(run);
  assert.equal(run.fight.game.phase, 'battle');
  return run.fight.game;
}
const reset = s => { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; };

test('batch I3: every relic has its flag, icon, stack line and mod defaults, and is dealt only to the Burglars with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.equal(R.party, 'burglars', id);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id);
  }
  const crew = Run.relicPool(descent([])), army = Run.relicPool(descent([], 'grandarmy'));
  for (const id of BATCH) assert.ok(crew.indexOf(id) >= 0 && army.indexOf(id) < 0, id);
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'burglars', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), [], 'the classic rules: none dealt');
  for (const id of BATCH) {
    const off = descent([], C.RELICS[id].party);
    Run.setFlags(off, ['-' + C.RELICS[id].flag]);
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
});

/* ---------- The Boston Calling Card ---------- */
// A backstab: the horror at (3,2) is struck from (2,2), its own side; two hidden soldiers of yours wait at the back.
const CARD_ARMY = [['major', 2, 2], ['banner', 5, 5], ['runner', 4, 0, hidden], ['captain', 5, 1, hidden]];
const card = (mods, enemy) => hand(CARD_ARMY, enemy || [['sapper', 3, 2], ['banner', 0, 0], ['captain', 0, 4]],
  { player: Object.assign({ bostonCallingCard: 1, backstab: true, masksHold: true, masks: 1 }, mods || {}) });

test('The Boston Calling Card: the first backstab that wins gives a disguise back; a loss, a second win or no card gives none', () => {
  const s = card();
  const ev = mine(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.ok(ev.attack.backstab);
  assert.equal(fired(ev, 'bostonCallingCard').length, 1);
  assert.deepEqual(s.memo.player.bostonCallingCard, { got: 1, faces: 1 });
  // The memo and the firing are yours alone.
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.bostonCallingCard, undefined);
  assert.equal(Engine.firedFor(ev, 'enemy').filter(e => e.rule === 'bostonCallingCard').length, 0);
  // A second backstab win in the fight: one copy gives one disguise.
  s.pieces.find(p => p.id === 'p0').r = 3;
  s.pieces.push(Object.assign({}, s.pieces.find(p => p.id === 'e0'), { id: 'e9', type: 'runner', r: 4, c: 2, alive: true }));
  s.armies.enemy.runner = 1;
  const again = mine(s, 'p0', 4, 2);
  assert.equal(again.attack.result, 'attacker');
  assert.equal(fired(again, 'bostonCallingCard').length, 0);
  assert.equal(s.memo.player.bostonCallingCard.faces, 1);
  // Two copies: the second win gives a second.
  const two = card({ bostonCallingCard: 2 });
  mine(two, 'p0', 3, 2);
  two.pieces.push(Object.assign({}, two.pieces.find(p => p.id === 'e0'), { id: 'e9', type: 'runner', r: 4, c: 2, alive: true }));
  two.armies.enemy.runner = 1;
  assert.equal(fired(mine(two, 'p0', 4, 2), 'bostonCallingCard').length, 1);
  assert.deepEqual(two.memo.player.bostonCallingCard, { got: 2, faces: 2 });
  // A backstab that loses: the major strikes a warlord from behind (two ranks up is still under it).
  const lost = card({}, [['warlord', 3, 2], ['banner', 0, 0]]);
  const ev2 = mine(lost, 'p0', 3, 2);
  assert.notEqual(ev2.attack.result, 'attacker');
  assert.equal(fired(ev2, 'bostonCallingCard').length, 0);
  // An attack from the front that is not in a disguise.
  const front = hand([['major', 4, 2], ['banner', 5, 5]], [['sapper', 3, 2], ['banner', 0, 0]], { player: { bostonCallingCard: 1, backstab: true } });
  const ev3 = mine(front, 'p0', 3, 2);
  assert.equal(ev3.attack.result, 'attacker');
  assert.equal(fired(ev3, 'bostonCallingCard').length, 0);
  // No card: nothing.
  const none = card({ bostonCallingCard: 0 });
  assert.equal(fired(mine(none, 'p0', 3, 2), 'bostonCallingCard').length, 0);
  assert.equal(none.memo.player.bostonCallingCard, undefined);
  // A bought horror's win never counts.
  const bought = hand([['major', 2, 2, { borrowed: true, wasOwner: 'enemy' }], ['banner', 5, 5]], [['sapper', 3, 2], ['banner', 0, 0]], { player: { bostonCallingCard: 1, backstab: true } });
  assert.equal(fired(mine(bought, 'p0', 3, 2), 'bostonCallingCard').length, 0);
});

test('The Boston Calling Card: an attack made in a disguise that wins gives a disguise back', () => {
  const s = hand([['sapper', 4, 2, { revealed: false, seen: null, mask: 'major' }], ['banner', 5, 5]], [['runner', 3, 2], ['banner', 0, 0]],
    { player: { bostonCallingCard: 1, masksHold: true, masks: 1 } });
  const ev = mine(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(fired(ev, 'bostonCallingCard').length, 1);
  assert.equal(s.memo.player.bostonCallingCard.faces, 1);
});

test('The Boston Calling Card: the disguise is put on free of the turn, as a face the army could show, and the horrors see only the face', () => {
  const s = card();
  // No disguise given back yet: no action.
  reset(s);
  assert.ok(!Engine.canAction(s, 'player', 'bostonCallingCard'));
  mine(s, 'p0', 3, 2);
  reset(s);
  assert.ok(Engine.canAction(s, 'player', 'bostonCallingCard'));
  const ts = Engine.ACTIONS.bostonCallingCard.targets(Engine.viewFor(s, 'player'), 'player');
  // Only hidden soldiers; the shown major and the Volume never; no face of its own rank, only ranks the army holds.
  assert.deepEqual(ts, [{ at: 'p2', face: 'captain' }, { at: 'p3', face: 'runner' }]);
  const ev = Engine.useAction(s, 'player', 'bostonCallingCard', { at: 'p2', face: 'captain' });
  assert.ok(ev);
  assert.equal(s.turn, 'player', 'free of the turn');
  assert.equal(Engine.byId(s, 'p2').mask, 'captain');
  const seen = Engine.viewFor(s, 'enemy').pieces.find(p => p.id === 'p2');
  assert.equal(seen.type, 'captain');
  assert.equal(seen.seen, 'start');
  assert.deepEqual(seen.quirks || [], []);
  assert.equal(Engine.callingCardFaces(s, 'player'), 0);
  assert.ok(!Engine.canAction(s, 'player', 'bostonCallingCard'), 'the disguise is spent');
  assert.equal(Engine.firedFor(ev, 'enemy').filter(e => e.rule === 'bostonCallingCard').length, 0, 'the putting on is yours to know');
  // A piece already in a face, a shown piece or a bought one is never offered; where faces do not hold, a piece that
  // went further than the face could have is not offered it.
  const t = card({ masksHold: false });
  mine(t, 'p0', 3, 2);
  reset(t);
  Engine.byId(t, 'p2').far = 3;
  assert.deepEqual(Engine.ACTIONS.bostonCallingCard.targets(Engine.viewFor(t, 'player'), 'player'), [{ at: 'p3', face: 'runner' }]);
  Engine.byId(t, 'p3').borrowed = true;
  assert.deepEqual(Engine.ACTIONS.bostonCallingCard.targets(Engine.viewFor(t, 'player'), 'player'), []);
  assert.ok(!Engine.canAction(t, 'player', 'bostonCallingCard'), 'no one to wear it');
});

/* ---------- The Crooked Purse ---------- */
const purse = (mods, bribes, extra) => {
  const s = hand([['captain', 4, 2, { borrowed: true, wasOwner: 'enemy' }], ['banner', 5, 5], ['major', 4, 3]], [['major', 3, 2], ['runner', 2, 2], ['runner', 3, 3], ['banner', 0, 0]].concat(extra || []),
    { player: Object.assign({ crookedPurse: 1 }, mods || {}) });
  s.memo.player = Object.assign(s.memo.player || {}, { bribes: bribes === undefined ? { p0: 40 } : bribes });
  return s;
};

test('The Crooked Purse: the first horror destroyed by a bribed horror gives back half that bribe; once a copy, never for nothing', () => {
  const s = purse();
  const ev = mine(s, 'p0', 3, 2);
  const f = fired(ev, 'crookedPurse');
  assert.equal(f.length, 1);
  assert.equal(f[0].data.silver, 20);
  assert.equal(Engine.firedFor(ev, 'enemy').filter(e => e.rule === 'crookedPurse').length, 0);
  const seen = Engine.viewFor(s, 'enemy').memo.player;
  assert.ok(seen.bribes === undefined && seen.crookedPurse === undefined, 'the price and the count are yours');
  assert.equal(fired(mine(s, 'p0', 2, 2), 'crookedPurse').length, 0, 'one copy, one refund');
  // Two copies: two.
  const two = purse({ crookedPurse: 2 });
  mine(two, 'p0', 3, 2);
  assert.equal(fired(mine(two, 'p0', 2, 2), 'crookedPurse').length, 1);
  // A bribe with no price written down gives nothing back; nor does a kill by a soldier of your own.
  assert.equal(fired(mine(purse({}, {}), 'p0', 3, 2), 'crookedPurse').length, 0);
  const own = purse();
  const ownEv = mine(own, 'p2', 3, 3);
  assert.equal(ownEv.attack.result, 'attacker');
  assert.equal(fired(ownEv, 'crookedPurse').length, 0);
  assert.equal(fired(mine(purse({ crookedPurse: 0 }), 'p0', 3, 2), 'crookedPurse').length, 0);
});

test('The Crooked Purse: a bribe paid in a descent is written down by the run, and only while the Purse is held', () => {
  const run = descent(['crooked_purse']);
  run.silver = 200;
  const g = fightOf(run);
  assert.equal(Run.buyoffWhy(run), null);
  const ev = Run.useAction(run, 'buyoff');
  assert.ok(ev);
  const bought = g.pieces.find(p => p.borrowed && p.owner === 'player');
  assert.ok(bought);
  assert.deepEqual(g.memo.player.bribes, { [bought.id]: 40 });
  assert.equal(Engine.viewFor(g, 'enemy').memo.player.bribes, undefined);
  // The refund reaches the purse as the kill is paid.
  const before = run.silver, fake = { fired: [{ rule: 'crookedPurse', side: 'player', ids: [bought.id], data: { kind: 'refund', silver: 20 } }] };
  Run.catalogPay(run, fake);
  assert.equal(run.silver, before + 20);
  const plain = descent([]);
  plain.silver = 200;
  const h = fightOf(plain);
  assert.ok(Run.useAction(plain, 'buyoff'));
  assert.equal((h.memo.player || {}).bribes, undefined);
});

/* ---------- The Two-Handed Bill of Sale ---------- */
test('The Two-Handed Bill of Sale: a relic bought takes a quarter off the next recruit and a recruit a quarter off the next relic; a discounted purchase gives none', () => {
  const run = descent(['crooked_contract']);
  run.silver = 5000;
  Run.openShop(run);
  const p = run.pending;
  assert.ok(p.units.length >= 1 && p.relics.length >= 1, 'a shelf to buy from');
  const unitBase = Run.recruitPrice(run, p.units[0]), relicBase = p.relics[0].price;
  assert.equal(Run.shelfPrice(run, 'unit', p.units[0]), unitBase, 'no discount before a purchase');
  assert.equal(Run.shelfPrice(run, 'relic', p.relics[0]), relicBase);
  let s0 = run.silver;
  assert.ok(Run.buy(run, 'relic', 0));
  assert.equal(s0 - run.silver, relicBase);
  assert.equal(Run.shelfPrice(run, 'unit', p.units[0]), Math.round(unitBase * 0.75));
  assert.deepEqual(run.contract, { unit: true, relic: false }, 'a relic bought discounts recruits, not relics');
  s0 = run.silver;
  assert.ok(Run.buy(run, 'unit', 0));
  assert.equal(s0 - run.silver, Math.round(unitBase * 0.75));
  // The discounted recruit gave nothing back, and its own discount is used.
  assert.deepEqual(run.contract, { unit: false, relic: false });
  // The next shelf: a recruit bought at its price discounts the next relic (and the discount waits across shelves).
  Run.openShop(run);
  const q = run.pending;
  assert.ok(q.units.length >= 1 && q.relics.length >= 1, 'a second shelf');
  const unit2 = Run.recruitPrice(run, q.units[0]);
  assert.equal(Run.shelfPrice(run, 'unit', q.units[0]), unit2);
  s0 = run.silver;
  assert.ok(Run.buy(run, 'unit', 0));
  assert.equal(s0 - run.silver, unit2);
  assert.equal(Run.shelfPrice(run, 'relic', q.relics[0]), Math.round(q.relics[0].price * 0.75));
  // Copies: a quarter each, all of it at four.
  const two = descent(['crooked_contract', 'crooked_contract']);
  two.contract = { unit: true, relic: false };
  assert.equal(Run.contractCut(two, 'unit'), 0.5);
  const four = descent(['crooked_contract', 'crooked_contract', 'crooked_contract', 'crooked_contract', 'crooked_contract']);
  four.contract = { unit: true, relic: true };
  assert.equal(Run.contractCut(four, 'relic'), 1);
  // Without the relic, or with its flag off, nothing.
  const plain = descent([]);
  plain.contract = { unit: true, relic: true };
  assert.equal(Run.contractCut(plain, 'unit'), 0);
  // The classic rules, and the base game with only its own flag named off.
  for (const flags of [['classic'], ['-crookedContract']]) {
    const off = Run.newRun({ seed: 3, start: 'burglars', flags });
    off.relics.push('crooked_contract');
    off.contract = { unit: true, relic: true };
    assert.equal(Run.contractCut(off, 'unit'), 0, flags.join());
  }
});

/* ---------- The Unpriced Auction Catalogue ---------- */
test('The Unpriced Auction Catalogue: a relic sold to the fence offers relics one rarity lower, and a relic won at auction is never sold', () => {
  const run = descent(['black_auction', 'iron_resolve', 'iron_resolve']);
  run.silver = 0;
  Run.openShop(run);
  assert.equal(Run.sellWhy(run, 'iron_resolve'), null);
  assert.ok(Run.sell(run, 'iron_resolve'));
  assert.equal(run.catalogQueue.length, 1);
  const opts = run.catalogQueue[0].options;
  assert.ok(opts.length >= 1 && opts.length <= 2);
  for (const o of opts) {
    assert.equal(o.kind, 'relic');
    assert.equal(C.RELICS[o.id].rarity, 'uncommon');
    assert.ok(o.auction);
  }
  Run.leave(run);
  assert.equal(run.screen, 'reward');
  const won = opts[0].id;
  assert.ok(Run.chooseReward(run, 0));
  assert.ok(run.relics.indexOf(won) >= 0);
  assert.equal(run.auctioned[won], 1);
  Run.openShop(run);
  assert.equal(Run.sellWhy(run, won), 'Won at auction: the trader will not take it back.');
  // A common sold offers nothing.
  const common = Object.keys(C.RELICS).find(id => C.RELICS[id].rarity === 'common' && !C.RELICS[id].curse && !C.RELICS[id].flag && !C.RELICS[id].party);
  run.relics.push(common);
  run.catalogQueue = [];
  assert.ok(Run.sell(run, common));
  assert.equal(run.catalogQueue.length, 0);
  // Two copies: two cards for one sale.
  const two = descent(['black_auction', 'black_auction', 'price_of_knowledge']);
  Run.openShop(two);
  assert.ok(Run.sell(two, 'price_of_knowledge'));
  assert.equal(two.catalogQueue.length, 2);
  // Without it, a sale is only silver.
  const plain = descent(['price_of_knowledge']);
  Run.openShop(plain);
  assert.ok(Run.sell(plain, 'price_of_knowledge'));
  assert.ok(!(plain.catalogQueue && plain.catalogQueue.length));
});

/* ---------- The Stolen Signet ---------- */
// An ability the horrors' warlord holds (one an assassin of the crew could learn).
const Q = fitting(descent([]), 'assassin')[0];
test('The Stolen Signet: an assassination of a shown horror holding an ability is written down; a hidden one, a second or a bought assassin is not', () => {
  const s = hand([['assassin', 4, 2, { unit: 'u1' }], ['banner', 5, 5]], [['warlord', 3, 2, { quirks: [Q] }], ['warlord', 3, 3, { quirks: [Q] }], ['banner', 0, 0]],
    { player: { stolenInheritance: 1 } });
  const ev = mine(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(fired(ev, 'stolenInheritance').length, 1);
  assert.deepEqual(s.memo.player.stolenInheritance, [{ unit: 'u1', quirks: [Q] }]);
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.stolenInheritance, undefined);
  assert.equal(Engine.firedFor(ev, 'enemy').filter(e => e.rule === 'stolenInheritance').length, 0);
  // The horror's abilities were the fight's to show.
  assert.deepEqual(Engine.viewFor(s, 'player').pieces.find(p => p.id === 'e0').quirks, [Q]);
  assert.equal(fired(mine(s, 'p0', 3, 3), 'stolenInheritance').length, 0, 'one copy, one');
  // A hidden horror, a horror with no ability, a bought or a fight-made assassin: none.
  const hid = hand([['assassin', 4, 2, { unit: 'u1' }], ['banner', 5, 5]], [['warlord', 3, 2, { quirks: [Q], revealed: false, seen: null }], ['banner', 0, 0]], { player: { stolenInheritance: 1 } });
  const ev2 = mine(hid, 'p0', 3, 2);
  assert.equal(ev2.attack.result, 'attacker');
  assert.equal(fired(ev2, 'stolenInheritance').length, 0);
  const bare = hand([['assassin', 4, 2, { unit: 'u1' }], ['banner', 5, 5]], [['warlord', 3, 2], ['banner', 0, 0]], { player: { stolenInheritance: 1 } });
  assert.equal(fired(mine(bare, 'p0', 3, 2), 'stolenInheritance').length, 0);
  for (const extra of [{ borrowed: true, wasOwner: 'enemy' }, { temp: true }, { unit: null }]) {
    const t = hand([['assassin', 4, 2, Object.assign({ unit: 'u1' }, extra)], ['banner', 5, 5]], [['warlord', 3, 2, { quirks: [Q] }], ['banner', 0, 0]], { player: { stolenInheritance: 1 } });
    assert.equal(fired(mine(t, 'p0', 3, 2), 'stolenInheritance').length, 0, JSON.stringify(extra));
  }
  // Two copies: two.
  const two = hand([['assassin', 4, 2, { unit: 'u1' }], ['banner', 5, 5]], [['warlord', 3, 2, { quirks: [Q] }], ['warlord', 3, 3, { quirks: [Q] }], ['banner', 0, 0]], { player: { stolenInheritance: 2 } });
  mine(two, 'p0', 3, 2);
  assert.equal(fired(mine(two, 'p0', 3, 3), 'stolenInheritance').length, 1);
});

test('The Stolen Signet: a won fight offers the assassin, for good, an ability of the horror it can learn', () => {
  const run = descent(['stolen_inheritance']);
  const u = run.army.find(x => x.type === 'assassin');
  u.quirks = [];
  const q = fitting(run, 'assassin')[0];
  const curse = Object.keys(C.QUIRKS).find(k => C.QUIRKS[k].curse);
  Run.catalogDevelop(run, ending(run, [], { stolenInheritance: [{ unit: u.uid, quirks: [q, curse] }] }, { stolenInheritance: 1 }), true, summary());
  assert.equal(run.catalogQueue.length, 1);
  const o = run.catalogQueue[0].options[0];
  assert.equal(o.kind, 'teach');
  assert.deepEqual(o.choices, [{ uid: u.uid, q }], 'never a curse');
  Run.leave(run);
  assert.ok(Run.chooseReward(run, 0, 0));
  assert.ok(u.quirks.indexOf(q) >= 0);
  // A lost fight, a soldier gone, or no relic: nothing.
  const lost = descent(['stolen_inheritance']);
  const a = lost.army.find(x => x.type === 'assassin');
  Run.catalogDevelop(lost, ending(lost, [], { stolenInheritance: [{ unit: a.uid, quirks: [q] }] }, { stolenInheritance: 1 }), false, summary());
  assert.ok(!(lost.catalogQueue && lost.catalogQueue.length));
  Run.catalogDevelop(lost, ending(lost, [], { stolenInheritance: [{ unit: 'gone', quirks: [q] }] }, { stolenInheritance: 1 }), true, summary());
  assert.ok(!(lost.catalogQueue && lost.catalogQueue.length));
  const plain = descent([]);
  const b = plain.army.find(x => x.type === 'assassin');
  Run.catalogDevelop(plain, ending(plain, [], { stolenInheritance: [{ unit: b.uid, quirks: [q] }] }, {}), true, summary());
  assert.ok(!(plain.catalogQueue && plain.catalogQueue.length));
});

/* ---------- The Turncoats’ Ledger ---------- */
test('The Turncoats’ Ledger: a bribed horror standing at a won fight’s end may stay for silver, keeping what it can hold; never under the Regimental History’s Last Page', () => {
  const run = descent(['price_of_loyalty']);
  const q = fitting(run, 'major')[0];
  const bought = () => [{ id: 'e3', owner: 'player', borrowed: true, wasOwner: 'enemy', alive: true, type: 'major', quirks: [q] },
    { id: 'e4', owner: 'player', borrowed: true, wasOwner: 'enemy', alive: false, type: 'captain', quirks: [] },
    { id: 'p0', owner: 'player', alive: true, type: 'runner', quirks: [], unit: run.army[0].uid }];
  Run.catalogDevelop(run, ending(run, bought()), true, summary());
  assert.equal(run.catalogQueue.length, 1, 'only the bought horror that stands');
  const o = run.catalogQueue[0].options[0];
  assert.deepEqual(o, { kind: 'unit', lane: 'recruit', type: 'major', quirks: [q], loyalty: 40 });
  // Short of silver: refused, and the card waits.
  run.silver = 10;
  Run.leave(run);
  assert.equal(Run.chooseReward(run, 0), null);
  run.silver = 100;
  const n = run.army.length;
  assert.ok(Run.chooseReward(run, 0));
  assert.equal(run.army.length, n + 1);
  assert.equal(run.silver, 60);
  const joined = run.army[run.army.length - 1];
  assert.equal(joined.type, 'major');
  assert.ok(joined.quirks.indexOf(q) >= 0);
  // Copies lower the price, never under 10.
  assert.equal(Run.loyaltyPrice(descent(['price_of_loyalty', 'price_of_loyalty'])), 30);
  assert.equal(Run.loyaltyPrice(descent(Array(6).fill('price_of_loyalty'))), 10);
  // A lost fight, the Regimental History’s Last Page, or no relic: no card.
  const lost = descent(['price_of_loyalty']);
  Run.catalogDevelop(lost, ending(lost, bought()), false, summary());
  assert.ok(!(lost.catalogQueue && lost.catalogQueue.length));
  const last = descent(['price_of_loyalty']);
  last.lastPage = true;
  Run.catalogDevelop(last, ending(last, bought()), true, summary());
  assert.ok(!(last.catalogQueue && last.catalogQueue.length));
  const plain = descent([]);
  Run.catalogDevelop(plain, ending(plain, bought()), true, summary());
  assert.ok(!(plain.catalogQueue && plain.catalogQueue.length));
});

/* ---------- Flags off ---------- */
test('batch I3, flags off: held without their flags, the relics do nothing', () => {
  // The classic rules, and the base game with only these relics' own flags named off.
  for (const flags of [['classic'], BATCH.map(id => '-' + C.RELICS[id].flag)]) heldOff(flags);
});
function heldOff(flags) {
  const off = Run.newRun({ seed: 3, start: 'burglars', flags });
  off.act = 3;
  off.relics.push(...BATCH);
  const fx = Run.effects(off);
  for (const k of ['bostonCallingCard', 'crookedPurse', 'stolenInheritance']) assert.ok(!fx.mods[k], k);
  for (const k of ['crookedContract', 'blackAuction', 'priceOfLoyalty']) assert.ok(!fx.run[k], k);
  off.silver = 500;
  Run.openShop(off);
  off.relics.push('iron_resolve');
  assert.ok(Run.sell(off, 'iron_resolve'));
  assert.ok(!(off.catalogQueue && off.catalogQueue.length));
  Run.catalogDevelop(off, ending(off, [{ id: 'e3', owner: 'player', borrowed: true, wasOwner: 'enemy', alive: true, type: 'major', quirks: [] }]), true, summary());
  assert.ok(!(off.catalogQueue && off.catalogQueue.length));
}
