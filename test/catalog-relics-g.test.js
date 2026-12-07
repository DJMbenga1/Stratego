'use strict';
/* The revised relic catalog, batch G (docs/RELIC_CATALOG.md): what a fight leaves the army, read by the run as a won
 * fight ends (js/run.js catalogDevelop), as a mutation is taken (gainMutation) and as sanity moves (sanity). Cards
 * built here wait in run.catalogQueue and follow the fight's reward. Permanent soldiers only. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, go, fired } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

const BATCH = ['nameless_dead', 'last_testament', 'inheritance_tax', 'cracked_mirror', 'madmans_testament', 'unfinished_prayer', 'unfinished_duel',
  'humble_standard', 'last_communion', 'ledger_departed', 'well_of_madness', 'shattered_self', 'feast_of_victory', 'black_testament'];
const INFO = Engine.INFO;
// A descent with the catalog on, at floor III, holding these relics.
function descent(relics, seed, start) {
  const run = Run.newRun({ seed: seed || 7, start: start || 'grandarmy', flags: ['group:catalog'] });
  run.act = 3;
  for (const id of relics || []) run.relics.push(id);
  return run;
}
// A fight's end as the run reads it: a piece for each soldier named, standing or down (down: in the order they fell),
// and the soldiers that fell in it (fell, each once).
function ending(run, standing, down, opts) {
  opts = opts || {};
  const pieces = [];
  standing.forEach((u, i) => pieces.push({ id: 'p' + i, owner: 'player', unit: u.uid, type: u.type, alive: true }));
  down.forEach((u, i) => pieces.push({ id: 'd' + i, owner: 'player', unit: u.uid, type: u.type, alive: false }));
  run.fight = { down: down.map((u, i) => 'd' + i), fellUnits: (opts.fell || down).map(u => u.uid) };
  return { pieces, memo: { player: opts.memo || {} } };
}
const movers = run => run.army.filter(u => INFO[u.type].mover);
const summary = () => ({ quirks: [] });

test('batch G: every relic has its flag, icon and stack line, and is dealt only with its flag', () => {
  for (const id of BATCH) {
    const R = C.RELICS[id];
    assert.ok(R && R.flag && Engine.XFLAGS[R.flag].group === 'catalog', id);
    assert.equal(Engine.CATALOG_RELICS[id], R.flag);
    assert.ok(R.icon && R.icon !== 'r_unknown' && typeof R.stack.line(2) === 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per) fight/i.test(R.text), id);
  }
  const pool = Run.relicPool(descent([]));
  for (const id of BATCH.filter(x => x !== 'unfinished_prayer')) assert.ok(pool.indexOf(id) >= 0, id + ' dealt on floor III');
  assert.ok(pool.indexOf('unfinished_prayer') < 0, 'the Unfinished Breviary waits for a rite');
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'grandarmy', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), []);
  for (const id of BATCH) {
    const off = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['-' + C.RELICS[id].flag] });
    off.act = 3;
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
});

test('The Mass Grave Register: the first soldier down as a won fight ends leaves a free lesson, once a floor', () => {
  const run = descent(['nameless_dead']);
  const [a, b] = movers(run);
  a.quirks = ['steady'];
  const s = summary();
  Run.catalogDevelop(run, ending(run, [b], [a]), true, s);
  assert.equal(run.catalogQueue.length, 1);
  const card = run.catalogQueue[0].options[0];
  assert.equal(card.kind, 'teach');
  assert.ok(card.choices.every(c => c.q === 'steady'));
  assert.ok(card.choices.every(c => c.uid !== a.uid || !Run.offerWhy(run, Object.assign({}, card, c))), 'a soldier that can learn it');
  assert.deepEqual(a.quirks, ['steady'], 'the fallen keeps its own');
  assert.equal(s.catalog.length, 1);
  // Once a floor: a second won fight on the floor leaves nothing.
  Run.catalogDevelop(run, ending(run, [b], [a]), true, summary());
  assert.equal(run.catalogQueue.length, 1);
  // A lost fight leaves nothing.
  const t = descent(['nameless_dead']);
  const [c, d] = movers(t);
  c.quirks = ['steady'];
  Run.catalogDevelop(t, ending(t, [d], [c]), false, summary());
  assert.ok(!(t.catalogQueue && t.catalogQueue.length));
});

test('The Mass Grave Register: the lesson follows the reward, is free, and passing it takes nothing', () => {
  const run = descent(['nameless_dead']);
  const [a, b] = movers(run);
  a.quirks = ['steady'];
  Run.catalogDevelop(run, ending(run, [b], [a]), true, summary());
  run.screen = 'reward';
  run.pending = { options: [{ kind: 'relic', id: 'twin_graves', lane: 'relic' }], mixedReward: true };
  const silver0 = run.silver;
  assert.ok(Run.chooseReward(run, null));
  assert.equal(run.pending.catalogTitle, 'The Mass Grave Register');
  assert.ok(run.pending.passOnly);
  assert.ok(Run.chooseReward(run, null));
  assert.equal(run.silver, silver0, 'passing a lesson takes no silver');
  assert.equal(run.pending, null);
});

test('The Will on the Casualty List: two of yours fell in a won fight: a standing soldier learns an ability', () => {
  const run = descent(['last_testament']);
  const [a, b, c] = movers(run);
  const q0 = a.quirks.length;
  const s = summary();
  // One fell and rose again, one is down: two fell.
  Run.catalogDevelop(run, ending(run, [a], [b], { fell: [b, c] }), true, s);
  assert.equal(a.quirks.length, q0 + 1);
  assert.equal(s.quirks[0].by, 'lastTestament');
  // One fall is not enough.
  const before = a.quirks.length;
  Run.catalogDevelop(run, ending(run, [a], [b]), true, summary());
  assert.equal(a.quirks.length, before);
});

test('The Probate Stamps: the first soldier down pays 3 silver a rank and 2 an ability, at most 24 a copy', () => {
  const run = descent(['inheritance_tax']);
  const officer = run.army.find(u => INFO[u.type].mover && INFO[u.type].rank >= 5) || run.army[0];
  officer.quirks = ['steady', 'quick'];
  const other = run.army.find(u => u !== officer && INFO[u.type].mover);
  const s0 = run.silver;
  Run.catalogDevelop(run, ending(run, [other], [officer]), true, summary());
  assert.equal(run.silver - s0, Math.min(24, 3 * INFO[officer.type].rank + 2 * 2));
  // Two copies pay twice.
  const t = descent(['inheritance_tax', 'inheritance_tax']);
  const one = t.army.find(u => INFO[u.type].mover && INFO[u.type].rank === 1);
  if (one) {
    one.quirks = [];
    const u0 = t.silver;
    Run.catalogDevelop(t, ending(t, [t.army.find(u => u !== one && INFO[u.type].mover)], [one]), true, summary());
    assert.equal(t.silver - u0, 6);
  }
});

test('The Cracked Mirror: a win under half the limit offers a mutation to a standing soldier, once a floor', () => {
  const run = descent(['cracked_mirror']);
  const [a] = movers(run);
  run.sanity = Math.floor(run.maxSanity / 2);
  Run.catalogDevelop(run, ending(run, [a], []), true, summary());
  assert.ok(!(run.catalogQueue && run.catalogQueue.length), 'half is not under half');
  run.sanity = Math.floor(run.maxSanity / 2) - 1;
  Run.catalogDevelop(run, ending(run, [a], []), true, summary());
  const card = run.catalogQueue[0].options[0];
  assert.ok(card.mutation && card.choices.every(c => C.MUTATIONS[c.q] && c.uid === a.uid));
  Run.catalogDevelop(run, ending(run, [a], []), true, summary());
  assert.equal(run.catalogQueue.length, 1, 'once a floor');
});

test('a mutation card takes the mutation through gainMutation: the Spliced Portrait teaches an ability with it', () => {
  const run = descent(['shattered_self']);
  const a = movers(run).find(u => Object.keys(C.MUTATIONS).some(id => C.MUTATIONS[id].fits(u.type)));
  const id = Object.keys(C.MUTATIONS).find(m => C.MUTATIONS[m].fits(a.type));
  const n0 = a.quirks.length;
  run.screen = 'reward';
  run.pending = { options: [{ kind: 'teach', lane: 'drill', targeted: true, mutation: true, advanced: true, choices: [{ uid: a.uid, q: id }] }], catalogTitle: 'x', passOnly: true };
  assert.ok(Run.chooseReward(run, 0, 0));
  assert.ok(a.quirks.includes(id));
  assert.equal(a.quirks.length, n0 + 2, 'the mutation and an ability');
  // The same mutation twice is refused.
  assert.ok(Run.offerWhy(run, { kind: 'teach', targeted: true, mutation: true, uid: a.uid, q: id }));
});

test('The Unfinished Breviary: the first mutation each floor keeps one more reading, which leaves the rite in the book', () => {
  const run = descent(['unfinished_prayer']);
  run.ritebook = ['quietMind'];
  const a = movers(run).find(u => Object.keys(C.MUTATIONS).some(id => C.MUTATIONS[id].fits(u.type)));
  const ids = Object.keys(C.MUTATIONS).filter(m => C.MUTATIONS[m].fits(a.type));
  assert.ok(Run.gainMutation(run, a, ids[0]));
  assert.equal(run.prayers, 1);
  if (ids[1]) { Run.gainMutation(run, a, ids[1]); assert.equal(run.prayers, 1, 'the first each floor'); }
  run.act = 4;
  const b = movers(run).find(u => u !== a && Object.keys(C.MUTATIONS).some(id => C.MUTATIONS[id].fits(u.type)));
  if (b) { Run.gainMutation(run, b, Object.keys(C.MUTATIONS).find(m => C.MUTATIONS[m].fits(b.type))); assert.equal(run.prayers, 2, 'a new floor'); }
});

test('The Three-Hand Confession: crossing three quarters, a half and a quarter each teaches once in the descent', () => {
  const run = descent(['madmans_testament']);
  run.maxSanity = 100; run.sanity = 100;
  const total = () => run.army.reduce((n, u) => n + u.quirks.length, 0);
  const q0 = total();
  Run.sanity(run, -30);
  assert.equal(total(), q0 + 1, 'under three quarters');
  Run.sanity(run, 30); Run.sanity(run, -30);
  assert.equal(total(), q0 + 1, 'crossed again: nothing');
  Run.sanity(run, -50);
  assert.equal(total(), q0 + 3, 'a half and a quarter at once');
  assert.ok(run.catalogNotes.length >= 3, 'told on the next end card');
});

test('The Duelling Pistol Case: two ties in a won fight; a soldier that tied learns two abilities', () => {
  // The rule counts the fight's ties.
  const s = hand([['major', 4, 2], ['major', 4, 3], ['banner', 5, 5]], [['major', 3, 2], ['major', 3, 3], ['banner', 0, 0]], { player: { unfinishedDuel: 1 } });
  go(s, 'p0', 3, 2);
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = [];
  const ev = go(s, 'p1', 3, 3);
  assert.deepEqual(s.memo.player.unfinishedDuel, { n: 2, ids: ['p0', 'p1'] });
  assert.equal(fired(ev, 'unfinishedDuel').length, 1);
  // The run teaches one that tied and stands.
  const run = descent(['unfinished_duel']);
  const [a, b] = movers(run);
  const q0 = a.quirks.length;
  const g = ending(run, [a, b], [], { memo: { unfinishedDuel: { n: 2, ids: ['p0'] } } });
  Run.catalogDevelop(run, g, true, summary());
  assert.equal(a.quirks.length, q0 + 2);
  const one = ending(run, [a, b], [], { memo: { unfinishedDuel: { n: 1, ids: ['p0'] } } });
  Run.catalogDevelop(run, one, true, summary());
  assert.equal(a.quirks.length, q0 + 2, 'one tie is not enough');
});

test('The Flour-Sack Flag: nothing fielded above rank 3 gives a free lesson; one officer spoils it', () => {
  const run = descent(['humble_standard']);
  const low = movers(run).filter(u => INFO[u.type].rank <= 3), high = movers(run).find(u => INFO[u.type].rank > 3);
  Run.catalogDevelop(run, ending(run, low, []), true, summary());
  assert.equal(run.catalogQueue.length, 1);
  assert.equal(run.catalogQueue[0].options[0].kind, 'teach');
  if (high) {
    Run.catalogDevelop(run, ending(run, low.concat([high]), []), true, summary());
    assert.equal(run.catalogQueue.length, 1);
  }
});

test('The Silver Pyx: one mover left standing learns two abilities', () => {
  const run = descent(['last_communion']);
  const [a, b] = movers(run);
  const q0 = a.quirks.length;
  Run.catalogDevelop(run, ending(run, [a], [b]), true, summary());
  assert.equal(a.quirks.length, q0 + 2);
  Run.catalogDevelop(run, ending(run, [a, b], []), true, summary());
  assert.equal(a.quirks.length, q0 + 2, 'two standing');
});

test('The Sexton’s Burial Book: every five falls over the descent add a relic reward, at most one a floor', () => {
  const run = descent(['ledger_departed']);
  const ms = movers(run).slice(0, 3);
  Run.catalogDevelop(run, ending(run, [ms[0]], [ms[1], ms[2]]), true, summary());
  Run.catalogDevelop(run, ending(run, [ms[0]], [ms[1], ms[2]]), true, summary());
  assert.ok(!(run.catalogQueue && run.catalogQueue.length), 'four');
  Run.catalogDevelop(run, ending(run, [ms[0]], [ms[1], ms[2]]), true, summary());
  assert.equal(run.catalogQueue.length, 1, 'six: one reward, one carried');
  assert.ok(run.catalogQueue[0].options.every(o => o.kind === 'relic'));
  assert.equal(run.catalogQueue[0].pass, false, 'a relic card may be passed for silver');
  for (let i = 0; i < 3; i++) Run.catalogDevelop(run, ending(run, [ms[0]], [ms[1], ms[2]]), true, summary());
  assert.equal(run.catalogQueue.length, 1, 'one a floor');
  run.act = 4;
  Run.catalogDevelop(run, ending(run, [ms[0]], []), true, summary());
  assert.equal(run.catalogQueue.length, 2, 'the carried falls pay on the next floor');
});

test('The Hathorne Hill Well: recovery at half; ten spent of your own will offers a mutation after a won fight', () => {
  const run = descent(['well_of_madness']);
  run.maxSanity = 100; run.sanity = 50;
  Run.sanity(run, 7);
  assert.equal(run.sanity, 53);
  run.wellSpent = 23;
  const a = movers(run).find(u => Object.keys(C.MUTATIONS).some(id => C.MUTATIONS[id].fits(u.type)));
  Run.catalogDevelop(run, ending(run, [a], []), true, summary());
  assert.equal(run.catalogQueue.length, 1, 'one a fight');
  assert.equal(run.wellSpent, 13, 'the rest carries');
  // Without it, recovery is whole.
  const t = descent([]);
  t.maxSanity = 100; t.sanity = 50;
  Run.sanity(t, 7);
  assert.equal(t.sanity, 57);
});

test('The Victory Banquet Menu: a win teaches a standing soldier; resting restores no sanity', () => {
  const run = descent(['feast_of_victory']);
  const [a] = movers(run);
  const q0 = a.quirks.length;
  Run.catalogDevelop(run, ending(run, [a], []), true, summary());
  assert.equal(a.quirks.length, q0 + 1);
  run.sanity = 10; run.screen = 'camp'; run.pending = { used: false };
  Run.campRest(run);
  assert.equal(run.sanity, 10);
});

test('The Oilcloth Will: the first soldier down passes each of its abilities once to the soldiers standing', () => {
  const run = descent(['black_testament']);
  const [a, b, c] = movers(run);
  a.quirks = ['steady', 'quick'];
  b.quirks = []; c.quirks = [];
  const s = summary();
  Run.catalogDevelop(run, ending(run, [b, c], [a]), true, s);
  assert.deepEqual(a.quirks, ['steady', 'quick'], 'the fallen keeps its own');
  const passed = b.quirks.concat(c.quirks).sort();
  assert.ok(passed.length >= 1 && passed.every(q => q === 'steady' || q === 'quick'));
  assert.ok(s.quirks.every(x => x.by === 'blackTestament'));
  Run.catalogDevelop(run, ending(run, [b, c], [a]), true, summary());
  assert.equal(b.quirks.concat(c.quirks).length, passed.length, 'once a floor');
});

test('batch G: a save keeps every count the run holds', () => {
  const run = descent(['ledger_departed', 'well_of_madness', 'nameless_dead']);
  const [a, b, c] = movers(run);
  a.quirks = ['steady'];
  run.wellSpent = 4;
  Run.catalogDevelop(run, ending(run, [b], [a, c]), true, summary());
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  for (const k of ['ledger', 'wellSpent', 'nameless', 'catalogQueue']) assert.deepEqual(back[k], run[k], k);
});
