'use strict';
/* Tactics in the shops (docs/ENGINE_REWORK.md section 8): one on the Antiquary's shelf for silver, one on the Reading
 * Room's for sanity; sanity stays mainly for rites and mutations, silver for relics. */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const P = C.TACTIC_PRICE;
const fresh = (seed, start, act) => { const r = Run.newRun({ seed, start: start || 'grandarmy' }); r.act = act || 1; r.newFloor = false; r.pos = 'r' + (act || 1) + 'c' + (seed % 4); return r; };

test('the Antiquary keeps one tactic beside its relics, priced in silver by its rarity', () => {
  assert.deepEqual(P.silver, { common: 35, uncommon: 55, rare: 80 });
  for (let seed = 1; seed <= 24; seed++) {
    const run = fresh(seed, 'grandarmy', 1 + seed % 6);
    Run.openShop(run);
    const p = run.pending;
    assert.ok(p.antiquary);
    assert.equal(p.tactics.length, 1, 'seed ' + seed);
    const o = p.tactics[0], T = C.TACTICS[o.id];
    assert.ok(T && Run.tacticOpen(run, T));
    assert.equal(o.price, P.silver[T.rarity]);
    // Bought for its silver: the tactic is held, the shelf empty.
    run.silver = o.price - 1;
    assert.equal(Run.buy(run, 'tactic', 0), null, 'not enough silver');
    run.silver = o.price + 7;
    const held = run.tactics.length;
    assert.match(Run.buy(run, 'tactic', 0), new RegExp(T.name));
    assert.equal(run.silver, 7);
    assert.equal(run.tactics.length, held + 1);
    assert.equal(run.tactics[held], o.id);
    assert.equal(Run.buy(run, 'tactic', 0), null, 'sold');
  }
  // The Burglars' discount applies.
  const b = fresh(5, 'burglars', 2);
  Run.openShop(b);
  const o = b.pending.tactics[0];
  assert.ok(Run.effects(b).run.discount > 0);
  assert.equal(o.price, Run.priceOf(b, P.silver[C.TACTICS[o.id].rarity]));
  assert.ok(o.price < P.silver[C.TACTICS[o.id].rarity]);
  // The classic rules' trader sells none.
  const old = Run.newRun({ seed: 5, start: 'grandarmy', flags: ['classic'] });
  Run.openShop(old);
  assert.ok(!old.pending.tactics);
});

test('the Reading Room keeps one tactic on its shelf for sanity; Shaken or Broken closes it with the other shelves', () => {
  assert.deepEqual(P.sanity, { common: 4, uncommon: 6, rare: 9 });
  for (let seed = 1; seed <= 20; seed++) for (const act of [1, 4]) {
    const run = fresh(seed, 'grandarmy', act);
    run.sanity = run.maxSanity;
    Run.openReading(run);
    const p = run.pending, i = p.types.indexOf('tactic');
    assert.ok(i >= 0, `seed ${seed}: a tactic shelf`);
    assert.equal(p.types.filter(t => t === 'tactic').length, 1);
    const card = p.shelves[i], T = C.TACTICS[card.id];
    assert.equal(card.kind, 'tactic');
    const price = P.sanity[T.rarity] + (act >= 4 ? P.deep : 0);
    assert.equal(Run.readingPrice(run, i), price, `Floor ${act}`);
    const before = run.sanity, held = run.tactics.length;
    assert.ok(Run.buyReading(run, i));
    assert.equal(run.sanity, before - price);
    assert.equal(run.tactics[held], card.id);
    assert.equal(Run.buyReading(run, i), null, 'a bought shelf stays empty');
  }
  // Steady keeps it; Shaken and Broken close it.
  for (const [sanity, shelf] of [[20, true], [8, false], [0, false]]) {
    const run = fresh(3, 'grandarmy', 1);
    run.sanity = sanity;
    Run.openReading(run);
    assert.equal(run.pending.types.includes('tactic'), shelf, Run.mindOf(run));
  }
  // Ask for another rerolls it with the others, for the room's price, and never touches the run's dice.
  let changed = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const run = fresh(seed, 'grandarmy', 2);
    run.sanity = run.maxSanity;
    Run.openReading(run);
    const i = run.pending.types.indexOf('tactic'), was = run.pending.shelves[i].id, dice = run.rngState;
    assert.ok(Run.askReading(run));
    if (run.pending.shelves[i].id !== was) changed++;
    assert.equal(run.pending.shelves[i].kind, 'tactic');
    assert.equal(run.rngState, dice);
  }
  assert.ok(changed >= 10, `rerolled ${changed} of 12`);
  // Kept through a save.
  const run = fresh(9, 'grandarmy', 1);
  run.sanity = run.maxSanity;
  Run.openReading(run);
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(back.pending.shelves, run.pending.shelves);
});
