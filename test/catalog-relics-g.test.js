'use strict';
/* The revised relic catalog, batch G (docs/RELIC_CATALOG.md): what a fight leaves the army, read by the run as a won
 * fight ends (js/run.js catalogDevelop), as a mutation is taken (gainMutation) and as sanity moves (sanity). Cards
 * built here wait in run.catalogQueue and follow the fight's reward. Permanent soldiers only. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, go, fired } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

// The relics of the batch that stay after the relic audit (docs/RELIC_AUDIT.md); the rest were retired or merged into
// the Oilcloth Will.
const BATCH = ['well_of_madness', 'shattered_self', 'feast_of_victory', 'black_testament'];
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
  for (const id of BATCH) assert.ok(pool.indexOf(id) >= 0, id + ' dealt on floor III');
  // Under the classic rules none is dealt; in the base game each waits for its own flag (named off, it is not dealt).
  assert.deepEqual(Run.relicPool(Run.newRun({ seed: 3, start: 'grandarmy', flags: ['classic'] })).filter(id => BATCH.indexOf(id) >= 0), []);
  for (const id of BATCH) {
    const off = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['-' + C.RELICS[id].flag] });
    off.act = 3;
    assert.ok(Run.relicPool(off).indexOf(id) < 0, id + ' is not dealt with its own flag off');
  }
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
