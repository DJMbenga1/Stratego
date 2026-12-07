'use strict';
/* The revised relic catalog, batch G2 (docs/RELIC_CATALOG.md): the run's economy and what comes into your hands. A relic
 * "taken" is one you chose or bought (js/run.js acquireRelic: a reward, the trader, a find, an event); a copy a relic
 * makes is never taken, so nothing feeds on its own output. Permanent soldiers only. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

const BATCH = ['philosophers_error', 'unfinished_portrait', 'book_of_names', 'school_unpromoted', 'unwritten_commission', 'obsessive_collector',
  'broken_press', 'relic_eater', 'devils_commission', 'monstrous_patron', 'kings_ransom', 'unholy_treasury', 'unfinished_machine',
  'museum_one_object', 'last_page'];
const INFO = Engine.INFO;
function descent(relics, seed, start) {
  const run = Run.newRun({ seed: seed || 7, start: start || 'grandarmy', flags: ['group:catalog'] });
  run.act = 3;
  for (const id of relics || []) run.relics.push(id);
  return run;
}
const movers = run => run.army.filter(u => INFO[u.type].mover);
const count = (run, id) => run.relics.filter(x => x === id).length;
const unit = (type, quirks) => ({ kind: 'unit', type, quirks: quirks || [], lane: 'recruit' });
// A won fight's end as catalogDevelop reads it.
function ending(run, standing) {
  run.fight = { down: [], fellUnits: [] };
  return { pieces: standing.map((u, i) => ({ id: 'p' + i, owner: 'player', unit: u.uid, type: u.type, alive: true })), memo: { player: {} } };
}

test('batch G2: every relic has its flag, icon and stack line, and is dealt only with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id);
  }
  const pool = Run.relicPool(descent([]));
  for (const id of BATCH) assert.ok(pool.indexOf(id) >= 0, id + ' dealt on floor III');
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'grandarmy', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), []);
  for (const id of BATCH) {
    const off = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['-' + C.RELICS[id].flag] });
    off.act = 3;
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
});

test('the Museum’s Bell Jar and the Regimental History’s Last Page: copies held, never effective ones, and never the multipliers', () => {
  const three = ['lantern', 'lantern', 'lantern'];
  assert.equal(C.effCount(three.concat(['museum_one_object']), 'lantern'), 4);
  assert.equal(C.effCount(three.concat(['museum_one_object', 'museum_one_object']), 'lantern'), 5);
  assert.equal(C.effCount(['lantern', 'lantern', 'museum_one_object'], 'lantern'), 2, 'two copies are not three');
  assert.equal(C.effCount(['lantern', 'last_page'], 'lantern'), 2);
  assert.equal(C.effCount(['lantern', 'last_page', 'last_page'], 'lantern'), 4);
  assert.equal(C.effCount(three.concat(['museum_one_object', 'last_page']), 'lantern'), 8, 'the Bell Jar first, then the page');
  // The Twin Glass doubles as before; the page and the Bell Jar never touch the Glass, the Press or each other.
  assert.equal(C.effCount(['lantern', 'last_page', C.GLASS], 'lantern'), 4);
  assert.equal(C.effCount([C.GLASS, 'last_page'], C.GLASS), 1);
  assert.equal(C.effCount([C.PRESS, 'last_page', 'museum_one_object', C.PRESS, C.PRESS], C.PRESS), 3);
  assert.equal(C.effCount(['last_page', 'last_page', 'last_page', 'museum_one_object'], 'last_page'), 3);
  assert.equal(C.abilityMult([C.PRESS, 'last_page']), 2, 'the Press is not doubled by the page');
  // Through a run: only while its flag is on.
  const on = descent(['lantern', 'last_page']);
  assert.equal(Run.effects(on).mods.lanternBack, 2 * C.RELICS.lantern.mods.lanternBack);
  const off = descent(['lantern', 'last_page']);
  off.flags = Object.assign({}, off.flags, { lastPage: false });
  assert.equal(Run.effects(off).mods.lanternBack, C.RELICS.lantern.mods.lanternBack);
});

test('the Regimental History’s Last Page: no soldier joins again, by any door, even once the page is gone', () => {
  const run = descent([]);
  Run.acquireRelic(run, 'last_page');
  assert.ok(Run.recruitBlocked(run));
  const n = run.army.length;
  assert.match(Run.offerWhy(run, unit('runner')), /Regimental History’s Last Page/);
  assert.equal(Run.takeOffer(run, unit('runner')), null);
  assert.equal(Run.addUnit(run, 'runner'), null, "an event's soldier");
  assert.equal(run.army.length, n);
  // The relic gone (eaten, sold): the ban stays.
  Run.takeRelic(run, 'last_page');
  assert.ok(Run.recruitBlocked(run));
  assert.equal(Run.takeOffer(run, unit('runner')), null);
  // No Devil's recruitment either.
  run.relics.push('devils_commission');
  Run.catalogDevelop(run, ending(run, movers(run).slice(0, 2)), true, { quirks: [] });
  assert.ok(!(run.catalogQueue || []).length);
});

test('the Cracked Alembic: a rare taken brings a common; what it brings brings nothing, and a copy made never counts', () => {
  const run = descent(['philosophers_error']);
  const rare = Run.relicPool(run, 'rare').find(id => !BATCH.includes(id));
  const before = run.relics.length;
  const notes = Run.acquireRelic(run, rare);
  assert.equal(run.relics.length, before + 2);
  const added = run.relics.slice(before + 1)[0];
  assert.equal(C.RELICS[added].rarity, 'common');
  assert.match(notes.join(' '), /Cracked Alembic/);
  // A common taken brings nothing; nor does a rare merely given (a relic's copy).
  const len = run.relics.length;
  Run.acquireRelic(run, added);
  assert.equal(run.relics.length, len + 1);
  Run.giveRelic(run, rare);
  assert.equal(run.relics.length, len + 2);
  // Two copies: two commons.
  const two = descent(['philosophers_error', 'philosophers_error']);
  const b2 = two.relics.length;
  Run.acquireRelic(two, rare);
  assert.equal(two.relics.length, b2 + 3);
});

test('the Broken Press: a relic taken that is already held teaches a soldier; a first copy does not', () => {
  const run = descent(['broken_press']);
  const learned = () => run.army.reduce((n, u) => n + u.quirks.length, 0);
  const q0 = learned();
  Run.acquireRelic(run, 'lantern');
  assert.equal(learned(), q0, 'a first copy');
  const notes = Run.acquireRelic(run, 'lantern');
  assert.equal(learned(), q0 + 1);
  assert.match(notes.join(' '), /Broken Press/);
  Run.giveRelic(run, 'lantern');
  assert.equal(learned(), q0 + 1, 'a copy a relic makes is not taken');
});

test('the Half-Drawn Mechanism: every third different relic taken copies a relic you hold; its copies count for nothing', () => {
  const run = descent(['unfinished_machine', 'lantern']);
  const n0 = run.relics.length;
  Run.acquireRelic(run, 'twin_graves');
  Run.acquireRelic(run, 'twin_graves');   // the same relic again: not different
  assert.equal(run.relics.length, n0 + 2);
  assert.equal(run.machine.n, 1);
  Run.acquireRelic(run, 'lantern');
  const third = Run.relicPool(run, 'common').find(id => !run.relics.includes(id));
  const before = run.relics.length;
  const notes = Run.acquireRelic(run, third);
  assert.equal(run.relics.length, before + 2, 'the third different one, and its copy');
  assert.match(notes.join(' '), /Half-Drawn Mechanism/);
  const copied = run.relics[run.relics.length - 1];
  assert.ok(!['unfinished_machine', C.GLASS, C.PRESS, 'museum_one_object', 'last_page', 'kings_ransom'].includes(copied));
  assert.equal(run.machine.n, 0);
});

test('the Patron’s Engraved Card: from Floor III a rare card more; each rare taken lowers the most sanity by 3, never under the floor', () => {
  const run = descent(['monstrous_patron']);
  const cards = Run.battleRewardOptions(run, 'fight');
  const rares = cards.filter(c => c.patron);
  assert.equal(rares.length, 1);
  assert.equal(C.RELICS[rares[0].id].rarity, 'rare');
  const early = descent(['monstrous_patron']); early.act = 2;
  assert.ok(!Run.battleRewardOptions(early, 'fight').some(c => c.patron));
  const m0 = run.maxSanity;
  Run.acquireRelic(run, rares[0].id);
  assert.equal(run.maxSanity, m0 - 3);
  Run.acquireRelic(run, 'lantern');
  assert.equal(run.maxSanity, m0 - 3, 'a common costs nothing');
  run.maxSanity = C.SANITY.limitFloor + 1;
  Run.acquireRelic(run, rares[0].id);
  assert.equal(run.maxSanity, C.SANITY.limitFloor);
  assert.ok(run.sanity <= run.maxSanity);
});

test('the Paper-Crowned Strongbox: 300 silver for each copy as it comes, no silver of a won fight’s own, and it cannot be sold', () => {
  const run = descent([]);
  const s0 = run.silver;
  Run.acquireRelic(run, 'kings_ransom');
  assert.equal(run.silver, s0 + 300);
  Run.acquireRelic(run, 'kings_ransom');
  assert.equal(run.silver, s0 + 600, 'each copy pays once');
  assert.ok(Run.effects(run).run.kingsRansom, 'the drawback is a switch: two copies take no more');
  run.screen = 'shop';
  run.relics.push('fence_test');
  assert.match(Run.sellWhy(run, 'kings_ransom') || '', /Burglars|ransom/);
});

test('the Beetle Drawer: a relic reward may be taken as another copy of a relic held of its rarity', () => {
  const run = descent(['obsessive_collector', 'lantern', 'lantern']);
  const id = Run.relicPool(run, C.RELICS.lantern.rarity).find(x => x !== 'lantern' && !BATCH.includes(x));
  const alt = Run.collectList(run, id);
  assert.ok(alt.indexOf('lantern') >= 0);
  run.screen = 'reward';
  run.pending = { options: [{ kind: 'relic', id, lane: 'relic' }], mixedReward: true };
  const t = Run.chooseReward(run, 0, 1 + alt.indexOf('lantern'));
  assert.match(t, /lantern|Lantern/i);
  assert.equal(count(run, 'lantern'), 3);
  assert.equal(count(run, id), 0, 'instead, not as well');
  // Without the Beetle Drawer the choice is refused; with it, only within the list.
  const plain = descent(['lantern']);
  assert.deepEqual(Run.collectList(plain, id), []);
  plain.screen = 'reward'; plain.pending = { options: [{ kind: 'relic', id, lane: 'relic' }], mixedReward: true };
  assert.equal(Run.chooseReward(plain, 0, 1), null);
});

test('the Schoolroom Slate: a promotion card may be taken as two abilities at the soldier’s own rank', () => {
  const run = descent(['school_unpromoted']);
  const u = run.army.find(x => Run.promoteTargets(x, run).length);
  const card = { kind: 'promote', uid: u.uid, choices: Run.promoteTargets(u, run).map(to => ({ to })).concat([{ uid: u.uid, school: true }]) };
  run.screen = 'reward';
  run.pending = { options: [card], mixedReward: true };
  const type = u.type, q0 = u.quirks.length;
  const t = Run.chooseReward(run, 0, card.choices.length - 1);
  assert.match(t, /keeps its rank/);
  assert.equal(u.type, type);
  assert.equal(u.quirks.length, q0 + 2);
  // drillOffer's promotion card carries the choice only with the relic.
  const drills = Array.from({ length: 30 }, (_, i) => Run.drillOffer(descent(['school_unpromoted'], 40 + i))).filter(o => o && o.kind === 'promote');
  assert.ok(drills.length && drills.every(o => o.choices.some(c => c.school)));
  const none = Array.from({ length: 30 }, (_, i) => Run.drillOffer(descent([], 40 + i))).filter(o => o && o.kind === 'promote');
  assert.ok(none.every(o => !o.choices.some(c => c.school)));
});

test('the Blank Commission: a recruit of rank 3 or more joins a rank lower with a rare ability; a 2 joins as offered', () => {
  const run = descent(['unwritten_commission']);
  const t = Run.takeOffer(run, unit('colonel'));
  const u = run.army[run.army.length - 1];
  assert.equal(u.type, 'major');
  assert.match(t, /one rank lower/);
  assert.ok(u.quirks.some(q => (C.QUIRKS[q].tier || 1) >= 2));
  Run.takeOffer(run, unit('sapper'));
  assert.equal(run.army[run.army.length - 1].type, 'seer');
  Run.takeOffer(run, unit('runner'));
  const r = run.army[run.army.length - 1];
  assert.equal(r.type, 'runner');
  assert.deepEqual(r.quirks, [], 'no lower role: nothing changes');
});

test('the Twice-Written Muster Book: each recruit may inherit an ability a soldier holds; the card follows, and the holder keeps it', () => {
  const run = descent(['book_of_names']);
  const [a] = movers(run);
  a.quirks = ['steady'];
  Run.takeOffer(run, unit('major'));
  const recruit = run.army[run.army.length - 1];
  assert.equal(run.catalogQueue.length, 1);
  const card = run.catalogQueue[0].options[0];
  assert.ok(card.choices.every(c => c.uid === recruit.uid));
  assert.ok(card.choices.some(c => c.q === 'steady'));
  // A recruit bought at the trader: its card shows as the trader is left.
  Run.leave(run);
  assert.equal(run.screen, 'reward');
  assert.equal(run.pending.catalogTitle, 'The Twice-Written Muster Book');
  const i = run.pending.options[0].choices.findIndex(c => c.q === 'steady');
  Run.chooseReward(run, 0, i);
  assert.ok(recruit.quirks.includes('steady'));
  assert.deepEqual(a.quirks, ['steady']);
});

test('the Sitter’s Sketch: passing a recruitment offers an ability one of the offered soldiers holds, for nothing more', () => {
  const run = descent(['unfinished_portrait']);
  run.screen = 'recruit';
  run.pending = { offers: [unit('major', ['steady']), unit('runner')] };
  const s0 = run.silver;
  Run.recruitPick(run, null);
  assert.equal(run.screen, 'reward');
  assert.equal(run.pending.catalogTitle, 'The Sitter’s Sketch');
  assert.ok(run.pending.options[0].choices.every(c => c.q === 'steady'));
  Run.chooseReward(run, null);
  assert.equal(run.silver, s0, 'passing the card takes nothing');
  // A reward screen of soldiers passed.
  const r2 = descent(['unfinished_portrait']);
  r2.screen = 'reward';
  r2.pending = { options: [unit('major', ['steady'])], draft: true };
  Run.chooseReward(r2, null);
  assert.equal(r2.pending && r2.pending.catalogTitle, 'The Sitter’s Sketch');
});

test('the Recruiting Sergeant’s Handbill: one more recruitment after a win; every recruit costs 3 sanity, a pass nothing', () => {
  const run = descent(['devils_commission']);
  Run.catalogDevelop(run, ending(run, movers(run).slice(0, 2)), true, { quirks: [] });
  assert.equal(run.catalogQueue.length, 1);
  assert.ok(run.catalogQueue[0].options.every(o => o.kind === 'unit'));
  const s0 = run.sanity;
  Run.takeOffer(run, run.catalogQueue[0].options[0]);
  assert.equal(run.sanity, s0 - 3);
  run.sanity = 3;
  assert.match(Run.offerWhy(run, unit('runner')), /Recruiting Sergeant’s Handbill/);
  assert.equal(Run.takeOffer(run, unit('runner')), null);
});

test('the Treasurer’s Scales: the trader takes sanity, 1 for 5 silver; not for a provision that gives sanity; never sold back', () => {
  const run = descent(['unholy_treasury']);
  run.screen = 'shop';
  run.pending = { units: [Object.assign(unit('runner'), { price: 25 })], relics: [{ kind: 'relic', id: 'lantern', price: 55 }], provisions: [{ kind: 'relic', id: 'laudanum', price: 60 }], sold: [] };
  assert.equal(Run.treasuryPrice(run, 'relic', run.pending.relics[0]), 11);
  assert.equal(Run.treasuryPrice(run, 'provision', run.pending.provisions[0]), null, 'Laudanum gives sanity back');
  const s0 = run.sanity, silver0 = run.silver;
  assert.ok(Run.buy(run, 'relic', 0, undefined, 'sanity'));
  assert.equal(run.sanity, s0 - 11);
  assert.equal(run.silver, silver0);
  assert.ok(run.relics.includes('lantern'));
  assert.equal(Run.buy(run, 'provision', 0, undefined, 'sanity'), null);
  // Not sold back, even by the Burglars.
  run.startId = 'burglars';
  assert.ok(Run.sellWhy(run, 'lantern'));
  // Never the last sanity.
  run.sanity = Run.treasuryPrice(run, 'unit', run.pending.units[0]);
  assert.equal(Run.buy(run, 'unit', 0, undefined, 'sanity'), null);
  // Without the Treasurer’s Scales, no price in sanity.
  assert.equal(Run.treasuryPrice(descent([]), 'relic', { kind: 'relic', id: 'lantern', price: 55 }), null);
});

test('the Tooth-Lidded Box: at a rest site, a relic eaten teaches a chosen soldier three abilities, once a night a copy', () => {
  const run = descent(['relic_eater', 'lantern', 'twin_graves']);
  run.screen = 'camp'; run.pending = { used: false };
  const u = movers(run)[0], q0 = u.quirks.length;
  assert.equal(Run.eatWhy(run, run.relics.find(id => C.RELICS[id].rarity === 'start') || 'lantern', u.uid) === null, !run.relics.some(id => C.RELICS[id].rarity === 'start') || false);
  const t = Run.campEat(run, 'lantern', u.uid);
  assert.match(t, /Tooth-Lidded Box/);
  assert.equal(count(run, 'lantern'), 0);
  assert.equal(u.quirks.length, q0 + 3);
  assert.equal(run.screen, 'camp', 'the night stays yours');
  assert.match(Run.eatWhy(run, 'twin_graves', u.uid), /eaten tonight/);
  assert.ok(Run.eatWhy(run, 'kings_ransom', null));
  // Not away from a rest site.
  const away = descent(['relic_eater', 'lantern']);
  assert.ok(Run.eatWhy(away, 'lantern', movers(away)[0].uid));
});

test('batch G2: with none of it held, a reward, a recruit and a relic taken are as they were', () => {
  const a = descent([]), b = descent([]);
  assert.deepEqual(Run.battleRewardOptions(a, 'fight'), Run.battleRewardOptions(b, 'fight'));
  const n = a.relics.length, s0 = a.silver, m0 = a.maxSanity;
  assert.deepEqual(Run.acquireRelic(a, 'lantern'), []);
  assert.equal(a.relics.length, n + 1);
  assert.equal(a.silver, s0); assert.equal(a.maxSanity, m0);
  const t = Run.takeOffer(a, unit('colonel'));
  assert.equal(a.army[a.army.length - 1].type, 'colonel');
  assert.ok(!/rank lower|Handbill/.test(t));
  assert.ok(!(a.catalogQueue || []).length);
});
