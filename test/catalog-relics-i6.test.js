'use strict';
/* The revised relic catalog, batch I6 (docs/RELIC_CATALOG.md): the Machinist's Works' faction relics. The Interchangeable
 * Gear and the Foundry Plan are the run's (the Workshop, a won fight); the Salvager's Patent and the Patent
 * Drawing of a Man read a machine the Overhaul restores; the Coupling Pin reads the train's lead engine winning; the
 * Model Engine Under Glass reads an engine winning an attack. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, mine, fired } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

// The Interchangeable Gear and the Salvager's Patent merged into the Patent Drawing of a Man (the relic audit, part 5b),
// which holds their rules (mods salvagersPatent, run interchangeableGear).
const BATCH = ['coupling_pin', 'factory_below', 'patent_immortality', 'perpetual_engine'];
const FIGHT_KEYS = ['salvagersPatent', 'couplingPin', 'patentImmortality', 'perpetualEngine'];
const WORKS = { steam: true, engineFive: true, engines: ['warlord', 'captain'], overhaul: ['warlord', 'captain', 'colonel', 'runner', 'seer', 'assassin'], train: true };
const byId = (s, id) => s.pieces.find(p => p.id === id);
const act = (s, id, t) => { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; return Engine.useAction(s, 'player', id, t); };
const works = mods => ({ player: Object.assign({}, WORKS, mods || {}) });
const fallen = (s, id) => { const p = byId(s, id); p.alive = false; p.r = -1; p.c = -1; p.fallCause = 'fight'; };

function descent(relics, start, seed) {
  const run = Run.newRun({ seed: seed || 33, start: start || 'works', flags: ['group:catalog'] });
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

test('batch I6: every relic has its flag, icon, stack line and mod defaults, and is dealt only to the Works with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.equal(R.party, 'works', id);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id);
  }
  const w = Run.relicPool(descent([])), ga = Run.relicPool(descent([], 'grandarmy'));
  for (const id of BATCH) assert.ok(w.indexOf(id) >= 0 && ga.indexOf(id) < 0, id);
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'works', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), [], 'the classic rules: none dealt');
  for (const id of BATCH) {
    const off = descent([], C.RELICS[id].party);
    Run.setFlags(off, ['-' + C.RELICS[id].flag]);
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
  // Flags off: the records give nothing.
  const off = C.relicEffects(BATCH, 'works', {});
  for (const k of FIGHT_KEYS) assert.ok(!off.mods[k], k);
  assert.ok(!off.run.interchangeableGear && !off.run.factoryBelow);
  // One Model Engine Under Glass is all there is: a second copy adds nothing, so none is offered again.
  assert.equal(C.RELICS.perpetual_engine.stack.max, 1);
});

/* ---------- The Model Engine Under Glass ---------- */
const ENGINE = () => [['warlord', 4, 2, { steam: 3 }], ['colonel', 4, 3, { steam: 0 }], ['sapper', 5, 0], ['banner', 5, 5]];
const ENGINE_FOES = () => [['colonel', 3, 2], ['major', 2, 2], ['banner', 0, 0]];
test('The Model Engine Under Glass: a winning engine spends one steam; a win at full steam still rolls on, and the roll-on never comes back by itself', () => {
  const s = hand(ENGINE(), ENGINE_FOES(), works({ perpetualEngine: 1 }));
  const ev = mine(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(byId(s, 'p0').steam, 2);
  assert.deepEqual(fired(ev, 'perpetualEngine').map(e => [e.data.kind, e.data.n, e.seen]), [['kept', 2, 'owner']]);
  assert.equal(fired(ev, 'steam').length, 1, 'it rolls on');
  assert.ok(s.extra.player && s.extra.player.armed);
  // The roll-on wins again: one steam more is spent, and below full there is no further roll-on.
  const ev2 = Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(ev2.attack.result, 'attacker');
  assert.equal(byId(s, 'p0').steam, 1);
  assert.equal(fired(ev2, 'steam').length, 0);
  assert.ok(!(s.extra.player && s.extra.player.armed));
  // Without it, the attack spends it all.
  const t = hand(ENGINE(), ENGINE_FOES(), works());
  mine(t, 'p0', 3, 2);
  assert.equal(byId(t, 'p0').steam, 0);
});
test('The Model Engine Under Glass: a lost attack, a quiet move and a piece that is no engine keep nothing', () => {
  // A loss (a 6 on a 7) spends it all.
  const s = hand([['captain', 4, 2, { steam: 2 }], ['sapper', 5, 0], ['banner', 5, 5]], [['warlord', 3, 2], ['banner', 0, 0]], works({ perpetualEngine: 1 }));
  const ev = mine(s, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'defender');
  assert.equal(fired(ev, 'perpetualEngine').length, 0);
  // A move that is no attack spends it as ever.
  const t = hand([['captain', 4, 2, { steam: 2 }], ['sapper', 5, 0], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 0]], works({ perpetualEngine: 1 }));
  mine(t, 'p0', 3, 2);
  assert.equal(byId(t, 'p0').steam, 0);
  // A colonel holds no steam to keep (it is no engine of the Works without a boiler).
  const u = hand([['colonel', 4, 2, { steam: 2 }], ['sapper', 5, 0], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 0]], works({ perpetualEngine: 1 }));
  assert.equal(fired(mine(u, 'p0', 3, 2), 'perpetualEngine').length, 0);
});

/* ---------- The Coupling Pin ---------- */
// A train of four engines along row 4, its lead at (4,0) (the lower column is the front of a row). The lead holds full
// steam, so its winning attack rolls on and the turn goes on: what the cars hold is read before the turn's end builds.
const TRAIN = () => [['warlord', 4, 0, { steam: 3 }], ['captain', 4, 1, { steam: 0 }], ['captain', 4, 2, { steam: 3 }], ['captain', 4, 3, { steam: 1 }], ['sapper', 5, 0], ['banner', 5, 5]];
const TRAIN_FOES = () => [['major', 3, 0], ['seer', 2, 0], ['warlord', 0, 5], ['banner', 0, 0]];
function train(mods, lead) {
  const s = hand(TRAIN(), TRAIN_FOES(), works(mods));
  s.memo.player.train = { ids: ['p0', 'p1', 'p2', 'p3'] };
  if (lead) Object.assign(byId(s, 'p0'), lead);
  return s;
}
test('The Coupling Pin: the lead engine winning gives each engine behind it with room one steam, one a turn a copy', () => {
  const s = train({ couplingPin: 1 });
  const ev = mine(s, 'p0', 3, 0);
  assert.equal(ev.attack.result, 'attacker');
  assert.ok(s.extra.player && s.extra.player.armed, 'the lead rolls on: the turn goes on');
  assert.deepEqual(['p1', 'p2', 'p3'].map(id => byId(s, id).steam), [1, 3, 2], 'the full one has no room');
  assert.deepEqual(fired(ev, 'couplingPin').map(e => [e.ids, e.data.n, e.seen]), [[['p1', 'p3'], 2, 'owner']]);
  // The roll-on wins again in the same turn: one copy has given its steam this turn.
  const ev2 = Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 0 });
  assert.equal(ev2.attack.result, 'attacker');
  assert.equal(fired(ev2, 'couplingPin').length, 0);
  // Two copies: the second win in the turn gives again.
  const t = train({ couplingPin: 2 });
  mine(t, 'p0', 3, 0);
  const tev = Engine.applyMove(t, { pieceId: 'p0', r: 2, c: 0 });
  assert.deepEqual(fired(tev, 'couplingPin').map(e => e.ids), [['p1', 'p3']]);
  // A later turn of yours gives again (a lead short of full steam: the turn ends with the attack).
  const u = train({ couplingPin: 1 }, { steam: 0 });
  assert.equal(fired(mine(u, 'p0', 3, 0), 'couplingPin').length, 1);
  u.turnCount += 2; // a later turn of the same parity (the Works' heavy engines rest on the others)
  assert.equal(fired(mine(u, 'p0', 2, 0), 'couplingPin').length, 1);
  // The horrors' view holds none of it.
  assert.ok(!('couplingPin' in (Engine.viewFor(u, 'enemy').memo.player || {})));
});
test('The Coupling Pin: a lead that loses, an engine that is not the lead and no train give nothing', () => {
  const lose = hand([['captain', 4, 0, { steam: 3 }], ['captain', 4, 1], ['captain', 4, 2], ['captain', 4, 3], ['sapper', 5, 0], ['banner', 5, 5]], [['warlord', 3, 0], ['banner', 0, 0]], works({ couplingPin: 1 }));
  lose.memo.player.train = { ids: ['p0', 'p1', 'p2', 'p3'] };
  const lev = mine(lose, 'p0', 3, 0);
  assert.equal(lev.attack.result, 'defender');
  assert.equal(fired(lev, 'couplingPin').length, 0);
  // A car never moves by itself (the train is read from its front), so only the lead's attack is ever read.
  const car = train({ couplingPin: 1 });
  assert.deepEqual(Engine.movesFor(car, byId(car, 'p2')), []);
  // No train: the same engine winning gives nothing.
  const none = hand(TRAIN(), TRAIN_FOES(), works({ couplingPin: 1 }));
  const nev = mine(none, 'p0', 3, 0);
  assert.equal(fired(nev, 'couplingPin').length, 0);
  assert.deepEqual(['p1', 'p3'].map(id => byId(none, id).steam), [0, 1]);
  // Not held: nothing.
  const off = train({});
  mine(off, 'p0', 3, 0);
  assert.deepEqual(['p1', 'p3'].map(id => byId(off, id).steam), [0, 1]);
});

/* ---------- The Salvager's Patent and the Patent Drawing of a Man ---------- */
const SHOP = () => [['captain', 4, 2, { unit: 'u1' }], ['colonel', 4, 3, { unit: 'u2' }], ['sapper', 4, 0], ['banner', 5, 5]];
const SHOP_FOES = () => [['major', 3, 0], ['seer', 2, 2], ['banner', 0, 0]];
test('The Salvager’s Patent: a restored engine starts with a steam a copy; the first kill of a restored machine banks two parts a copy', () => {
  const s = hand(SHOP(), SHOP_FOES(), works({ salvagersPatent: 1 }));
  fallen(s, 'p0');
  const ev = act(s, 'overhaul', 'p0');
  assert.equal(byId(s, 'p0').alive, true);
  assert.equal(byId(s, 'p0').steam, 1);
  assert.deepEqual(fired(ev, 'salvagersPatent').map(e => [e.data.kind, e.data.n, e.seen]), [['steam', 1, 'owner']]);
  // Its first kill: two parts, banked for the run.
  const p = byId(s, 'p0');
  byId(s, 'e0').r = p.r - 1; byId(s, 'e0').c = p.c;
  const k = mine(s, 'p0', p.r - 1, p.c);
  assert.equal(k.attack.result, 'attacker');
  assert.deepEqual(fired(k, 'salvagersPatent').map(e => e.data.parts), [2]);
  assert.equal(s.memo.player.salvagersPatent.parts, 2);
  // Its second kill banks nothing more.
  const q = byId(s, 'p0');
  byId(s, 'e1').r = q.r; byId(s, 'e1').c = q.c + 1;
  const k2 = mine(s, 'p0', q.r, q.c + 1);
  assert.equal(k2.attack.result, 'attacker');
  assert.equal(fired(k2, 'salvagersPatent').length, 0);
  assert.equal(s.memo.player.salvagersPatent.parts, 2);
  // Two copies: two steam, four parts.
  const t = hand(SHOP(), SHOP_FOES(), works({ salvagersPatent: 2 }));
  fallen(t, 'p0');
  act(t, 'overhaul', 'p0');
  assert.equal(byId(t, 'p0').steam, 2);
  const r = byId(t, 'p0');
  byId(t, 'e0').r = r.r - 1; byId(t, 'e0').c = r.c;
  mine(t, 'p0', r.r - 1, r.c);
  assert.equal(t.memo.player.salvagersPatent.parts, 4);
  // A machine that is no engine comes back with no steam, and still counts as restored.
  const u = hand(SHOP(), SHOP_FOES(), works({ salvagersPatent: 1 }));
  fallen(u, 'p1');
  const uev = act(u, 'overhaul', 'p1');
  assert.equal(byId(u, 'p1').steam || 0, 0);
  assert.equal(fired(uev, 'salvagersPatent').length, 0);
  assert.deepEqual(u.memo.player.salvagersPatent.restored, ['p1']);
  // A kill by a machine never restored banks nothing.
  const v = hand(SHOP(), SHOP_FOES(), works({ salvagersPatent: 1 }));
  byId(v, 'e0').r = 3; byId(v, 'e0').c = 2;
  assert.equal(fired(mine(v, 'p0', 3, 2), 'salvagersPatent').length, 0);
  assert.ok(!('salvagersPatent' in (Engine.viewFor(s, 'enemy').memo.player || {})));
});
test('The Salvager’s Patent (held by the Patent Drawing of a Man): the run adds the banked parts as the fight is won, told under the Drawing', () => {
  const run = descent(['patent_immortality']);
  const g = fight(run);
  g.memo.player.salvagersPatent = { restored: ['x'], paid: ['x'], parts: 4 };
  const before = run.parts || 0;
  const sm = win(run);
  assert.equal(run.parts, before + 4);
  assert.ok((sm.catalog || []).some(x => x.relic === 'patent_immortality'));
});
test('The Patent Drawing of a Man: a restored machine takes a fitting it lacks and can hold, for the fight, the first restoration a copy', () => {
  const s = hand(SHOP(), SHOP_FOES(), works({ patentImmortality: 1 }));
  s.uses.player.overhaul = 2;
  const before = byId(s, 'p0').quirks.slice();
  fallen(s, 'p0');
  const ev = act(s, 'overhaul', 'p0');
  const q = fired(ev, 'patentImmortality')[0].data.q;
  assert.ok(q && before.indexOf(q) < 0, q);
  assert.ok(C.QUIRKS[q].fits('captain'));
  assert.deepEqual(byId(s, 'p0').quirks, before.concat([q]));
  assert.deepEqual(s.memo.player.lent, { p0: [q] });
  assert.equal(fired(ev, 'patentImmortality')[0].seen, 'owner');
  // Restored again: one copy gives nothing more.
  fallen(s, 'p0');
  assert.equal(fired(act(s, 'overhaul', 'p0'), 'patentImmortality').length, 0);
  assert.equal(byId(s, 'p0').quirks.length, before.length + 1);
  // Two copies: the second restoration gives a second, different fitting.
  const t = hand(SHOP(), SHOP_FOES(), works({ patentImmortality: 2 }));
  t.uses.player.overhaul = 2;
  fallen(t, 'p0'); act(t, 'overhaul', 'p0');
  fallen(t, 'p0'); act(t, 'overhaul', 'p0');
  const got = byId(t, 'p0').quirks;
  assert.equal(got.length, 2);
  assert.notEqual(got[0], got[1]);
  // The pool: an engine takes steam fittings, never a boiler; a machine that is no engine may take a boiler, no steam fitting.
  const eng = Engine.patentFittings(s, Object.assign({}, byId(s, 'p0'), { quirks: [] }));
  const plain = Engine.patentFittings(s, Object.assign({}, byId(s, 'p1'), { quirks: [] }));
  assert.ok(eng.indexOf('boiler') < 0 && eng.indexOf('condenser') >= 0, eng.join());
  assert.ok(plain.indexOf('boiler') >= 0 && plain.indexOf('condenser') < 0, plain.join());
  // A flagged fitting only while its flag is on.
  assert.ok(eng.indexOf('pressureChamber') < 0);
  s.mods.player[Engine.flaggedQuirk('pressureChamber')] = true;
  assert.ok(Engine.patentFittings(s, Object.assign({}, byId(s, 'p0'), { quirks: [] })).indexOf('pressureChamber') >= 0);
  assert.ok(!('patentImmortality' in (Engine.viewFor(s, 'enemy').memo.player || {})));
});
test('The Patent Drawing of a Man: what it fits is the fight’s, never the roster soldier’s', () => {
  const run = descent(['patent_immortality']);
  const g = fight(run);
  const p = g.pieces.find(x => x.owner === 'player' && x.unit && x.type === 'captain');
  const u = run.army.find(x => x.uid === p.unit), had = u.quirks.slice();
  p.alive = false; p.r = -1; p.c = -1;
  g.turn = 'player'; g.extra.player = null; run.parts = 20;
  assert.equal(Run.overhaulWhy(run), null);
  const ev = Run.useAction(run, 'overhaul', p.id);
  assert.ok(ev && fired(ev, 'patentImmortality').length === 1);
  assert.equal(run.parts, 20 - Run.overhaulCost(run));
  assert.deepEqual(u.quirks, had);
  win(run);
  assert.deepEqual(run.army.find(x => x.uid === u.uid).quirks, had);
});

/* ---------- The Interchangeable Gear ---------- */
function workshop(relics) {
  const run = descent(relics);
  run.screen = 'camp'; run.parts = 30; run.pos = 'rest-a';
  return run;
}
const movers = run => run.army.filter(u => Engine.INFO[u.type].mover);
test('The Interchangeable Gear (held by the Patent Drawing of a Man): a fitting at full parts makes the next one at the rest site cost half; one at half makes none cheaper', () => {
  const run = workshop(['patent_immortality']);
  const [a, b] = movers(run);
  assert.equal(Run.fitPrice(run, 'armour'), 3);
  assert.ok(Run.fit(run, a.uid, 'armour'));
  assert.equal(run.parts, 27);
  assert.equal(Run.fitPrice(run, 'armour'), 2, 'half of 3, rounded up');
  assert.equal(Run.fitPrice(run, 'plating'), 3);
  assert.ok(Run.fit(run, b.uid, 'armour'));
  assert.equal(run.parts, 25);
  assert.equal(Run.fitPrice(run, 'armour'), 3, 'the half-price fitting made none cheaper');
  // Leaving the rest site lets what waits lapse.
  Run.fit(run, a.uid, 'gears');
  assert.equal(Run.fitPrice(run, 'plating'), 3);
  run.pos = 'rest-b';
  assert.equal(Run.fitPrice(run, 'plating'), 6);
  // Two copies: the next two cost half.
  const two = workshop(['patent_immortality', 'patent_immortality']);
  const [c, d] = movers(two);
  Run.fit(two, c.uid, 'armour');
  Run.fit(two, d.uid, 'armour');
  assert.equal(Run.fitPrice(two, 'plating'), 3);
  // Not held: always full.
  const none = workshop([]);
  Run.fit(none, movers(none)[0].uid, 'armour');
  assert.equal(Run.fitPrice(none, 'armour'), 3);
  // The price the Workshop asks is the one it checks.
  const poor = workshop(['patent_immortality']);
  poor.parts = 5;
  Run.fit(poor, movers(poor)[0].uid, 'armour');
  assert.equal(poor.parts, 2);
  assert.equal(Run.fitWhy(poor, movers(poor)[1].uid, 'armour'), null, 'two parts buy the half-price armour');
});

/* ---------- The Foundry Plan ---------- */
test('The Foundry Plan: a won fight offers three machine patterns for parts, taken as a recruit, a card a copy', () => {
  const run = descent(['factory_below']);
  fight(run);
  win(run);
  const cards = (run.catalogQueue || []).filter(c => c.title === C.RELICS.factory_below.name);
  const pend = run.pending && run.pending.catalogTitle === C.RELICS.factory_below.name ? [run.pending] : [];
  const all = cards.map(c => c.options).concat(pend.map(p => p.options));
  assert.equal(all.length, 1);
  const opts = all[0];
  assert.equal(opts.length, 3);
  for (const o of opts) {
    assert.equal(o.kind, 'unit');
    assert.ok(C.STARTS.works.machines.indexOf(o.type) >= 0, o.type);
    assert.ok(o.parts > 0 && o.factory);
    for (const q of o.quirks) assert.ok(C.QUIRKS[q].fits(o.type), o.type + ' ' + q);
  }
  // Too few parts: refused, with the price named.
  const o = opts[0];
  run.parts = o.parts - 1;
  assert.match(Run.unitWhy(run, o), /parts/);
  // Enough: it joins with its fittings and the parts are spent.
  run.parts = o.parts + 2;
  const n = run.army.length;
  assert.ok(Run.takeOffer(run, o));
  assert.equal(run.army.length, n + 1);
  assert.equal(run.parts, 2);
  const u = run.army[run.army.length - 1];
  assert.equal(u.type, o.type);
  for (const q of o.quirks) assert.ok(u.quirks.indexOf(q) >= 0, q);
});
test('The Foundry Plan: two copies give two cards; the Regimental History’s Last Page and a lost fight give none; not held, none', () => {
  const count = run => (run.catalogQueue || []).filter(c => c.title === C.RELICS.factory_below.name).length + (run.pending && run.pending.catalogTitle === C.RELICS.factory_below.name ? 1 : 0);
  const two = descent(['factory_below', 'factory_below']);
  fight(two); win(two);
  assert.equal(count(two), 2);
  const shut = descent(['factory_below']);
  shut.lastPage = true; shut.flags.lastPage = true;
  fight(shut); win(shut);
  assert.equal(count(shut), 0);
  const none = descent([]);
  fight(none); win(none);
  assert.equal(count(none), 0);
  const lost = descent(['factory_below']);
  const lg = fight(lost);
  lg.phase = 'over'; lg.winner = 'enemy'; lg.reason = 'banner';
  Run.endFight(lost);
  assert.equal(count(lost), 0);
});

/* ---------- Every report line, and the horrors' view ---------- */
test('batch I6: every report line reads with an entry of any kind, even one with no data of its own', () => {
  for (const rule of FIGHT_KEYS) {
    for (const data of [{}, { kind: 'steam' }, { kind: 'parts' }, { kind: 'kept', n: 2 }, { kind: 'fitted', q: 'nope' }]) {
      const line = C.firedText({ rule, side: 'player', ids: [], data, seen: 'owner' }, 'player');
      assert.equal(typeof line, 'string', rule);
      assert.ok(!/undefined|NaN/.test(line), rule + ': ' + line);
    }
  }
});
