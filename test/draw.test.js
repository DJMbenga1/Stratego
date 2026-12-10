'use strict';
/* The draw (docs/ROGUELIKE.md 6, roguelike pass 4, the draw stage): the rarity tables by source and floor, rare pity
 * at 8 on reward screens, the rare rotation, the legendary cadence and caps, one relicDraw for every caller (reward
 * screens, the trader, the Dig's finds, events), affinity capped at x2 with the doctrine's tags left out, the
 * exclusions, Works-with and Works-against lines, the Provisions shelf and the trader's specialist slot. Few rares
 * and no legendaries exist yet (passes 5-7 add them), so the cadence is tested with stub relics.
 * Every flag is a base rule (the owner, 7 Dec 2026), the revised reward economy among them (docs/REWARD_ECONOMY.md):
 * its own draws take their odds from C.ECONOMY_ODDS and keep each floor's hard limits, and the trader is the
 * Antiquary. The classic tables and the classic trader are tested under the classic rules (flags ['classic']); the
 * base game's draws beside them here, and its screens in test/reward-economy.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const fresh = (seed, start, act, flags) => { const r = Run.newRun({ seed, start: start || 'grandarmy', flags }); r.act = act || 1; r.newFloor = false; return r; };
const CLASSIC = ['classic'];
const rarity = id => C.RELICS[id].rarity;
// Stub relics for the tiers that hold few or none yet; removed after each use.
function withStubs(stubs, fn) {
  for (const [id, r] of Object.entries(stubs)) C.RELICS[id] = Object.assign({ name: id, icon: 'r_page', price: 1, text: 'x', tags: [] }, r);
  try { return fn(); } finally { for (const id of Object.keys(stubs)) delete C.RELICS[id]; }
}
// Relics taken out of the game for one test (a pool with nothing left in it), put back after.
function withoutRelics(pred, fn) {
  const gone = {};
  for (const [id, r] of Object.entries(C.RELICS)) if (pred(id, r)) { gone[id] = r; delete C.RELICS[id]; }
  try { return fn(); } finally { Object.assign(C.RELICS, gone); }
}
const stubs = (n, rar, extra) => { const o = {}; for (let i = 0; i < n; i++) o[`__${rar}_${i}`] = Object.assign({ rarity: rar }, extra || {}); return o; };
const count = (n, f) => { const c = {}; for (let s = 1; s <= n; s++) { const k = f(s); c[k] = (c[k] || 0) + 1; } return c; };
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got.toFixed(3)} against ${want}`);

/* ---------- The tables ---------- */
test('the rarity odds follow the plan’s table for each source and floor (seeded, with stubs filling every tier)', () => {
  // Enough of every tier that no draw falls through; the legendary weight is the table's.
  // Common stubs too: since the relic audit no relic is common (the classic tables still weigh the tier).
  withStubs(Object.assign(stubs(12, 'common'), stubs(12, 'rare'), stubs(12, 'legendary'), stubs(8, 'uncommon')), () => {
    // The classic rules: C.RELIC_ODDS by source.
    for (const [source, act] of [['lane', 1], ['lane', 3], ['lane', 5], ['elite', 1], ['elite', 2], ['elite', 4], ['elite', 6]]) {
      const N = 1500, c = count(N, s => rarity(Run.relicDraw(fresh(s * 13 + act, 'grandarmy', act, CLASSIC), source)));
      const odds = C.RELIC_ODDS[source][act - 1], tot = odds.reduce((a, b) => a + b, 0);
      C.RARITIES.forEach((r, i) => near((c[r] || 0) / N, odds[i] / tot, 0.04, `${source} Floor ${act} ${r}`));
    }
    // The base game: the economy's tables (C.ECONOMY_ODDS), the ordinary for an elite's choice, the master's for a master's.
    for (const [source, table, act] of [['elite', 'ordinary', 1], ['elite', 'ordinary', 3], ['elite', 'ordinary', 6], ['master3', 'master', 2], ['master3', 'master', 4], ['master3', 'master', 5]]) {
      const N = 1500, c = count(N, s => rarity(Run.relicDraw(fresh(s * 13 + act, 'grandarmy', act), source)));
      const odds = C.ECONOMY_ODDS[table][act - 1], tot = odds.reduce((a, b) => a + b, 0);
      C.RARITIES.forEach((r, i) => near((c[r] || 0) / N, odds[i] / tot, 0.04, `base ${table} Floor ${act} ${r}`));
    }
  });
});

test('the plan’s numbers are in content: pity 8, legendary pity at Floor III, halving, affinity x2, the trader’s rare chance', () => {
  assert.equal(C.PITY_RARE, 8);
  assert.equal(C.LEGEND_PITY_FLOOR, 3);
  assert.equal(C.LEGEND_TAKEN, 0.5);
  assert.deepEqual(C.AFFINITY, { per: 0.33, max: 2 });
  assert.deepEqual(C.TRADER_RARE, [0.3, 0.3, 0.3, 0.3, 0.4, 0.4]);
  assert.deepEqual(C.RELIC_ODDS.lane[0], [70, 26, 4, 0]);
  assert.deepEqual(C.RELIC_ODDS.lane[4], [45, 37, 16, 2]);
  assert.deepEqual(C.RELIC_ODDS.elite[1], [0, 65, 25, 10]);
  // Section 5's re-rarity: the Bull's-eye Lantern is uncommon; the Spare Plaster Mask is rare since the relic audit
  // (three disguises and two merged relics); the Masonry Lens (the Hand Mirror merged into it) waits for Floor III.
  assert.equal(rarity('many_faces'), 'rare');
  assert.equal(rarity('lantern'), 'uncommon');
  assert.equal(C.RELICS.turned_eye.floorMin, 3);
});

/* ---------- Pity ---------- */
test('rare pity: after 8 reward relic cards below rare the next is rare, and a rare resets the count', () => {
  // The classic rules (Floor I's relic lane deals a rare at 4%); the base game below, on a floor that allows one.
  const run = fresh(21, 'grandarmy', 1, CLASSIC);
  run.pity.rare = 7;
  assert.equal(run.pity.rare >= C.PITY_RARE, false);
  run.pity.rare = 8;
  const id = Run.relicDraw(run, 'lane');
  assert.equal(rarity(id), 'rare');
  assert.equal(run.pity.rare, 0, 'a rare resets it');
  // A common on a reward screen counts; the trader, a find and an event do not.
  const r = fresh(22, 'grandarmy', 1, CLASSIC);
  Run.relicDraw(r, 'lane', { rarity: 'common' });
  assert.equal(r.pity.rare, 1);
  Run.relicDraw(r, 'trader', { rarity: 'common' });
  Run.relicDraw(r, 'find');
  Run.relicDraw(r, 'event');
  assert.equal(r.pity.rare, 1, 'the trader, finds and events do not count');
  // Over a long run of Floor I relic lanes (4% rare), never more than 8 below rare in a row.
  withStubs(stubs(30, 'rare'), () => {
    const x = fresh(23, 'grandarmy', 1, CLASSIC);
    let run8 = 0, most = 0, rares = 0;
    for (let k = 0; k < 400; k++) {
      const got = Run.relicDraw(x, 'lane');
      if (rarity(got) === 'rare') { rares++; run8 = 0; } else { run8++; most = Math.max(most, run8); }
      x.relics = x.relics.filter(h => h === 'pallid_mask');   // nothing is taken, so the pools stay full
    }
    assert.ok(most <= 8, `${most} in a row below rare`);
    assert.ok(rares >= 400 / 9 - 2, `${rares} rares in 400`);
    // The base game: the elite's choice on Floor II (the ordinary table, a rare at 5%) never runs past eight below rare;
    // on Floor I, which allows no rare, pity is neither counted nor fired (test/reward-economy.test.js).
    const b = fresh(23, 'grandarmy', 2);
    run8 = 0; most = 0; rares = 0;
    for (let k = 0; k < 400; k++) {
      const got = Run.relicDraw(b, 'elite');
      if (rarity(got) === 'rare') { rares++; run8 = 0; } else { run8++; most = Math.max(most, run8); }
      b.relics = b.relics.filter(h => h === 'pallid_mask');
    }
    assert.ok(most <= 8, `base: ${most} in a row below rare`);
    assert.ok(rares >= 400 / 9 - 2, `base: ${rares} rares in 400`);
    const one = fresh(23, 'grandarmy', 1);
    for (let k = 0; k < 20; k++) Run.relicDraw(one, 'elite');
    assert.equal(one.pity.rare, 0, 'base: Floor I counts no pity');
  });
});

test('pity asks for a rare, and with no rare left it falls back like any draw (the count goes on)', () => {
  // Stacking (docs/STACKING.md 4.2): a rare held is still offered, so pity with every rare held deals a rare.
  const held = fresh(24, 'grandarmy', 2);
  held.relics = held.relics.concat(Run.relicPool(held, 'rare'));
  held.pity.rare = 8;
  assert.equal(rarity(Run.relicDraw(held, 'lane')), 'rare', 'a held rare may come again');
  assert.equal(held.pity.rare, 0);
  // With no rare in the game, it falls back.
  withoutRelics((id, r) => r.rarity === 'rare', () => {
    const run = fresh(24, 'grandarmy', 2);
    run.pity.rare = 8;
    const id = Run.relicDraw(run, 'lane');
    assert.equal(rarity(id), 'uncommon', 'down to uncommon');
    assert.equal(run.pity.rare, 9);
  });
});

/* ---------- Rotation ---------- */
test('rare rotation: a rare offered is not offered again until every other rare you may hold has been', () => {
  withStubs(stubs(5, 'rare'), () => {
    const run = fresh(31, 'grandarmy', 3);
    const pool = Run.relicPool(run, 'rare');
    assert.ok(pool.length >= 6);
    const seen = [];
    for (let k = 0; k < pool.length; k++) seen.push(Run.relicDraw(run, 'master3', { rarity: 'rare' }));
    assert.equal(new Set(seen).size, pool.length, 'each rare once before any comes back: ' + seen.join(' '));
    // Then the rotation begins again.
    const again = Run.relicDraw(run, 'master3', { rarity: 'rare' });
    assert.ok(pool.indexOf(again) >= 0);
    assert.deepEqual(run.raresOffered, [again]);
    // The trader's rares rotate too (an offer is an offer), and a held rare leaves the rotation.
    const t = fresh(32, 'grandarmy', 5);
    const first = Run.relicDraw(t, 'trader', { rarity: 'rare' });
    for (let k = 0; k < 4; k++) assert.notEqual(Run.relicDraw(t, 'trader', { rarity: 'rare' }), first);
  });
});

/* ---------- Legendaries ---------- */
test('legendaries: each once before any comes again (they rotate, as rares do), at most one a screen, never at the trader, in a find or an event', () => {
  withStubs(stubs(3, 'legendary'), () => {
    const run = fresh(41, 'grandarmy', 4);
    const got = [];
    // Every legendary this run may be dealt: the three stubs and the real ones (the Thimblerigger’s Cups, roguelike pass 5); a
    // catalog relic whose flag is off, or another expedition's, is never dealt (Run.relicOpen).
    const all = Object.keys(C.RELICS).filter(id => rarity(id) === 'legendary' && Run.relicOpen(run, C.RELICS[id])).length;
    for (let k = 0; k < all; k++) { const id = Run.relicDraw(run, 'master3', { rarity: 'legendary' }); if (rarity(id) === 'legendary') got.push(id); }
    assert.equal(got.length, all);
    assert.equal(new Set(got).size, all, 'each legendary offered once before any comes again');
    assert.deepEqual(run.legendsOffered.slice().sort(), got.slice().sort());
    // Stacking (docs/STACKING.md 4.2, question 8): the rotation begins again, so a legendary may be offered twice a descent.
    const again = Run.relicDraw(run, 'master3', { rarity: 'legendary' });
    assert.equal(rarity(again), 'legendary');
    assert.deepEqual(run.legendsRound, [again]);
    assert.equal(run.legendsOffered.length, all + 1, 'legendsOffered keeps every one dealt (Floor III pity)');
    for (let s = 1; s <= 200; s++) {
      const r = fresh(s, 'grandarmy', 5);
      // The classic trader never deals one; the base game's Antiquary may stock one by the ordinary table from Floor
      // III, at most one a shelf (test/reward-economy.test.js).
      assert.notEqual(rarity(Run.relicDraw(fresh(s, 'grandarmy', 5, CLASSIC), 'trader', { rarity: 'legendary' }) || 'pallid_mask'), 'legendary', 'never at the classic trader');
      assert.notEqual(rarity(Run.relicDraw(r, 'find') || 'pallid_mask'), 'legendary', 'never in a find');
      assert.notEqual(rarity(Run.relicDraw(r, 'event', { rarity: 'legendary' }) || 'pallid_mask'), 'legendary', 'never from an event');
      const opts = Run.victorySpoils(fresh(s + 7, 'grandarmy', 2, CLASSIC), 'elite');
      assert.ok(opts.filter(o => o.kind === 'relic' && rarity(o.id) === 'legendary').length <= 1, 'one a screen');
      const choice = Run.economySpoils(fresh(s + 7, 'grandarmy', 4), s % 2 ? 'elite' : 'boss');
      assert.ok(choice.filter(o => o.kind === 'relic' && rarity(o.id) === 'legendary').length <= 1, 'one a screen in the base game');
    }
  });
});

test('legendary pity: none offered by the end of Floor II, so Floor III’s master deals one; not when one was offered', () => {
  withStubs(stubs(2, 'legendary'), () => {
    for (let s = 1; s <= 40; s++) {
      const run = fresh(s, 'grandarmy', 3);
      const opts = Run.victorySpoils(run, 'boss');
      assert.equal(rarity(opts[0].id), 'legendary', 'Floor III’s master: a legendary');
    }
    const c = count(400, s => { const r = fresh(s, 'grandarmy', 3); r.legendsOffered = ['__legendary_0']; return rarity(Run.victorySpoils(r, 'boss')[0].id); });
    near((c.legendary || 0) / 400, C.MASTER_LEGENDARY[2], 0.07, 'Floor III after an offer');
  });
  // With no legendary in the game, the pity falls back to a rare.
  withoutRelics((id, r) => r.rarity === 'legendary', () => {
    const run = fresh(5, 'grandarmy', 3);
    assert.equal(rarity(Run.victorySpoils(run, 'boss')[0].id), 'rare');
  });
});

test('once a legendary is taken, the other legendaries halve, and the one held fades by a fifth (docs/STACKING.md 4.2)', () => {
  withStubs(stubs(3, 'legendary'), () => {
    const L = Object.keys(C.RELICS).filter(id => rarity(id) === 'legendary').length;
    // The legendary rarity's share with one held: the held one at 0.8, every other at 0.5.
    const share = (0.8 + (L - 1) * C.LEGEND_TAKEN) / L;
    // The classic rules: the master's card and the elite's table.
    const rate = held => { const c = count(1200, s => { const r = fresh(s * 3, 'grandarmy', 5, CLASSIC); r.legendsOffered = ['__x']; if (held) r.relics.push('__legendary_2'); return rarity(Run.victorySpoils(r, 'boss')[0].id); }); return (c.legendary || 0) / 1200; };
    near(rate(false), 0.45, 0.05, 'Floor V master');
    near(rate(true), 0.45 * share, 0.05, 'Floor V master, one held');
    // The odds table's legendary weight falls by the same share (the elite of Floor II: 10 of 100).
    const elite = held => { const c = count(2000, s => { const r = fresh(s * 5, 'grandarmy', 2, CLASSIC); if (held) r.relics.push('__legendary_2'); return rarity(Run.relicDraw(r, 'elite')); }); return (c.legendary || 0) / 2000; };
    near(elite(false), 0.10, 0.025, 'Floor II elite');
    near(elite(true), 0.10 * share / (0.9 + 0.10 * share), 0.025, 'Floor II elite, one held');
    // The base game: the master's table on Floor IV (a legendary 10 of 100) falls by the share of the legendaries open
    // to the descent (the base rules open the catalog's), the held one at 0.8 and every other at 0.5.
    const open = fresh(5, 'grandarmy', 4);
    const LB = Object.keys(C.RELICS).filter(id => rarity(id) === 'legendary' && Run.relicOpen(open, C.RELICS[id])).length;
    const shareB = (0.8 + (LB - 1) * C.LEGEND_TAKEN) / LB;
    const master = held => { const c = count(2000, s => { const r = fresh(s * 5, 'grandarmy', 4); if (held) r.relics.push('__legendary_2'); return rarity(Run.relicDraw(r, 'master3')); }); return (c.legendary || 0) / 2000; };
    near(master(false), 0.10, 0.025, 'base: Floor IV master');
    near(master(true), 0.10 * shareB / (0.9 + 0.10 * shareB), 0.025, 'base: Floor IV master, one held');
    // Which legendary: the held one is offered 0.8 as often as another is at 0.5.
    const r = fresh(7, 'grandarmy', 5); r.relics.push('__legendary_2');
    near(Run.relicWeight(r, '__legendary_2'), 0.8, 1e-9, 'the held one fades');
    near(Run.relicWeight(r, '__legendary_0'), 0.5, 1e-9, 'another halves');
  });
});

/* ---------- Every caller ---------- */
test('the Dig’s finds: a pick of two from the lane’s table, no legendary or Standing Order, not counted toward pity', () => {
  withStubs(Object.assign(stubs(2, 'legendary'), { __order_a: { rarity: 'common', order: true } }), () => {
    for (let s = 1; s <= 200; s++) {
      const run = fresh(s, 'dig', 1 + s % 6);
      const two = Run.findDraw(run);
      assert.equal(two.length, 2);
      assert.notEqual(two[0], two[1]);
      for (const id of two) { assert.notEqual(rarity(id), 'legendary'); assert.ok(!C.RELICS[id].order); assert.notEqual(rarity(id), 'provision'); }
      assert.equal(run.pity.rare, 0);
    }
  });
});

test('the find screen comes before the spoils: keep one, or leave both; a save on it resumes', () => {
  const run = fresh(51, 'dig', 1);
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  // The find's roll is a chance on the run's own dice: try the same win on other dice until one turns something up.
  let s;
  for (let k = 0; k < 40; k++) {
    const r = JSON.parse(JSON.stringify(run));
    r.rngState = (r.rngState + k * 7919) >>> 0;
    s = Run.endFight(r);
    if (r.screen === 'find') { Object.assign(run, r); break; }
  }
  assert.equal(run.screen, 'find', 'a find turned up in 40 tries');
  assert.ok(s.find && /two relics/.test(s.find));
  assert.equal(run.pending.find.length, 2);
  assert.ok(run.pending.then.options.length >= 3, 'the spoils wait behind it');
  // A save on the find screen; an unknown relic drops out of it.
  const saved = JSON.parse(JSON.stringify(run));
  saved.pending.find[1] = 'no_such_relic';
  const back = Run.sanitize(saved);
  assert.deepEqual(back.pending.find, [run.pending.find[0]]);
  const all = JSON.parse(JSON.stringify(run)); all.pending.find = ['gone_a', 'gone_b'];
  const b2 = Run.sanitize(all);
  assert.equal(b2.screen, 'reward', 'nothing left to find: the spoils');
  // Keep one.
  const keep = run.pending.find[1];
  assert.ok(Run.takeFind(run, 1));
  assert.ok(run.relics.indexOf(keep) >= 0);
  assert.equal(run.screen, 'reward');
  // Or leave both.
  const r2 = JSON.parse(JSON.stringify(saved)); r2.pending.find = ['tripwire', 'pincer'];
  const before = r2.relics.length;
  assert.equal(Run.takeFind(r2, null), 'You leave them in the spoil.');
  assert.equal(r2.relics.length, before);
  assert.equal(r2.screen, 'reward');
});

test('events: one common, never a Standing Order, never a provision; 40 silver when nothing is left', () => {
  // Common stubs: since the relic audit no relic is common, so an event's common is the next rarity up (below).
  withStubs(Object.assign({ __order_c: { rarity: 'common', order: true } }, stubs(6, 'common')), () => {
    for (let s = 1; s <= 200; s++) {
      const run = fresh(s, 'grandarmy', 1 + s % 6);
      const id = Run.giveRandomRelic(run, 'common');
      assert.equal(rarity(id), 'common');
      assert.ok(!C.RELICS[id].order);
    }
  });
  for (let s = 1; s <= 40; s++) assert.equal(rarity(Run.giveRandomRelic(fresh(s, 'grandarmy', 1 + s % 6), 'common')), 'uncommon', 'no commons: an uncommon');
  // Stacking: a held common may come again, so holding every relic still gives one.
  const all = fresh(3, 'grandarmy', 1);
  all.relics = all.relics.concat(Run.relicPool(all));
  assert.ok(Run.giveRandomRelic(all, 'common'));
  // With nothing in the game to give, 40 silver.
  withoutRelics((id, r) => r.rarity !== 'start' && r.rarity !== 'provision', () => {
    const run = fresh(3, 'grandarmy', 1);
    const silver = run.silver;
    assert.equal(Run.giveRandomRelic(run, 'common'), null);
    assert.equal(run.silver, silver + 40);
  });
});

test('the trader: two commons and one uncommon or rare (rare 30%, 40% on Floors V-VI), never legendary', () => {
  // The classic trader. The base game's is the Antiquary (five or six relics by the ordinary table, at most one
  // legendary): test/reward-economy.test.js.
  withStubs(Object.assign(stubs(6, 'common'), stubs(2, 'legendary'), stubs(10, 'rare')), () => {
    for (const [act, p] of [[1, 0.3], [5, 0.4]]) {
      let rares = 0;
      for (let s = 1; s <= 600; s++) {
        const run = fresh(s * 11 + act, 'grandarmy', act, CLASSIC);
        const { relics } = Run.shopOffers(run);
        const r = relics.map(o => rarity(o.id));
        assert.deepEqual(r.slice(0, 2), ['common', 'common']);
        assert.ok(['uncommon', 'rare'].indexOf(r[2]) >= 0, r[2]);
        if (r[2] === 'rare') rares++;
        assert.equal(new Set(relics.map(o => o.id)).size, 3);
      }
      near(rares / 600, p, 0.06, `Floor ${act} trader rare`);
    }
  });
});

/* ---------- Affinity ---------- */
test('affinity: one card a screen leans toward the tags you hold, x1.33 a tag, at most x2, the doctrine’s own tags left out', () => {
  const run = fresh(61, 'grandarmy', 1);
  run.relics = ['pallid_mask'];
  for (const u of run.army) u.quirks = [];
  // The Grand Army: tempo is its doctrine's, so the Hobnailed Boots (tempo) gains nothing from a tempo relic held.
  run.tactics = ['vengeance'];   // Take Up the Sword, a tactic (its tags count as a relic's): tempo, elite
  const held = Run.heldTags(run);
  assert.ok(!held.has('tempo'), 'tempo is the Grand Army’s own');
  assert.ok(held.has('elite') && held.has('deceive'));
  assert.equal(Run.affinity(run, 'forced_march'), 1);
  near(Run.affinity(run, 'captured_orders'), 1.33, 0.001, 'one shared tag (elite)');
  // An ability's tags count, and the multiplier stops at x2.
  run.army[0].quirks = ['sense'];   // engineer, probe
  run.relics.push('tripwire');      // intel, fort, trap
  near(Run.affinity(run, 'prodding_rod'), 1.99, 0.001, 'engineer, probe and trap: three shared');
  withStubs({ __four: { rarity: 'common', tags: ['engineer', 'probe', 'trap', 'fort'] } }, () => assert.equal(Run.affinity(run, '__four'), 2, 'four shared: capped at x2'));
  // The Burglars: deceive is theirs.
  const b = fresh(62, 'burglars', 1);
  assert.ok(!Run.heldTags(b).has('deceive'));
  assert.deepEqual(C.STARTS.grandarmy.tags, ['tempo']);
  assert.deepEqual(C.STARTS.burglars.tags, ['deceive']);
  // Seeded: with a trap relic held (the Key-Shaped Casting Die: trap, fort), the affinity card of the lane deals trap
  // uncommons more often than an even draw. (The relic audit left three commons, none of them a probe or a trap relic,
  // so the lean is measured on the uncommons.)
  const share = aff => {
    const c = count(4000, s => { const r = fresh(s, 'grandarmy', 1); r.relics.push('iron_foundry'); const id = Run.relicDraw(r, 'lane', { rarity: 'uncommon', affinity: aff }); return (C.RELICS[id].tags || []).indexOf('trap') >= 0 ? 'trap' : 'other'; });
    return (c.trap || 0) / 4000;
  };
  const leaned = share(true), even = share(false);
  assert.ok(even > 0, 'trap uncommons are dealt');
  assert.ok(leaned > even * 1.08, `${leaned} against ${even}`);
});

/* ---------- Exclusions ---------- */
test('exclusions: the Masonry Lens (with the Hand Mirror) from Floor III, a party’s own relic, the Nerve relics, and what the doctrine already gives', () => {
  for (let act = 1; act <= 6; act++) assert.equal(Run.relicPool(fresh(1, 'grandarmy', act)).indexOf('turned_eye') >= 0, act >= 3, `the Masonry Lens on Floor ${act}`);
  assert.ok(Run.relicPool(fresh(1, 'grandarmy', 1)).indexOf('forced_march') >= 0);
  assert.ok(Run.relicPool(fresh(1, 'dig', 1)).indexOf('forced_march') < 0);
  withStubs({ __nerve: { rarity: 'rare', nerve: true }, __given: { rarity: 'common', mods: { tunnel: true } }, __more: { rarity: 'common', mods: { masks: 1 } } }, () => {
    const dig = fresh(2, 'dig', 3);
    // The Nerve stage built VARIETY item 3, so a relic held back for it is dealt now (C.NERVE).
    assert.equal(Run.relicPool(dig).indexOf('__nerve') >= 0, C.NERVE, 'dealt once Nerve is built');
    assert.equal(C.NERVE, true);
    // Stacking (docs/STACKING.md 3.3): what the doctrine gives counts as one copy held: offered, a fifth less often.
    assert.ok(Run.relicPool(dig).indexOf('__given') >= 0, 'the Dig already tunnels: offered as a second copy');
    assert.equal(Run.heldCopies(dig, '__given'), 1);
    near(Run.relicWeight(dig, '__given'), C.STACK_FADE, 1e-9, 'the doctrine fades it');
    assert.ok(Run.relicPool(fresh(2, 'grandarmy', 3)).indexOf('__given') >= 0, 'another party may be offered it');
    assert.ok(Run.relicPool(fresh(2, 'burglars', 3)).indexOf('__more') >= 0, 'a number adds: more disguises are not what the doctrine gives');
  });
});

test('Standing Orders replace each other, only from a card you chose, and the card says which it replaces', () => {
  withStubs({ __order_a: { rarity: 'rare', order: true }, __order_b: { rarity: 'rare', order: true } }, () => {
    const run = fresh(71, 'grandarmy', 3);
    Run.giveRelic(run, '__order_a');
    Run.giveRelic(run, 'pincer');
    assert.equal(C.relicLinks('__order_b', { relics: run.relics }).replaces, '__order_a');
    Run.giveRelic(run, '__order_b');
    assert.ok(run.relics.indexOf('__order_a') < 0 && run.relics.indexOf('__order_b') >= 0 && run.relics.indexOf('pincer') >= 0);
  });
});

/* ---------- Works with, works against ---------- */
test('every relic has Works-with and Works-against lines, links that name real things, and its tags', () => {
  const TAGS = ['probe', 'intel', 'deceive', 'fort', 'engineer', 'tempo', 'flank', 'swarm', 'elite', 'attrition', 'trap'];
  for (const [id, r] of Object.entries(C.RELICS)) {
    assert.ok(r.works && r.against, `${id} prints both lines`);
    assert.ok(r.works.length <= 140 && r.against.length <= 140, `${id}: short lines`);
    assert.ok(Array.isArray(r.tags), `${id} has tags`);
    for (const t of r.tags) assert.ok(TAGS.indexOf(t) >= 0, `${id}: tag ${t}`);
    for (const tok of [].concat(r.links.with, r.links.against)) {
      const [k, v] = tok.indexOf(':') > 0 ? tok.split(':') : ['r', tok];
      // A link may name a tactic (a relic that became one, docs/ENGINE_REWORK.md 9.1).
      const ok = k === 'r' ? !!(C.RELICS[v] || C.TACTICS[v]) : k === 'q' ? !!C.QUIRKS[v] : k === 'u' ? !!C.NAMES.player[v] : k === 'p' ? !!C.STARTS[v] : false;
      assert.ok(ok, `${id}: link ${tok}`);
    }
  }
  for (const q of C.EARNABLE) assert.ok(Array.isArray(C.QUIRKS[q].tags) && C.QUIRKS[q].tags.length, `${q} has tags`);
  // What you hold shows on the card.
  C.setParty('grandarmy');
  const L = C.relicLinks('iron_resolve', { relics: ['pincer'], quirks: ['steady'], types: ['warlord', 'captain', 'captain'], party: 'grandarmy' });
  assert.ok(L.with.some(x => /^an? /.test(x)) && L.with.some(x => /^2 /.test(x)), JSON.stringify(L.with));
  assert.ok(L.against.indexOf('The Netmender’s Pincers') >= 0 && L.against.indexOf('a Steady piece') >= 0 && L.against.some(x => /^your doctrine, /.test(x)), JSON.stringify(L.against));
  assert.deepEqual(C.relicLinks('iron_resolve', {}).with, []);
});

/* ---------- The Provisions shelf ---------- */
test('provisions are never dealt by a draw: the trader’s shelf alone sells them', () => {
  const PROV = Object.keys(C.PROVISIONS);
  assert.deepEqual(PROV.sort(), ['athame', 'funds', 'laudanum', 'smelling_salts', 'witch_bottle']);
  for (const id of PROV) assert.equal(rarity(id), 'provision');
  for (let s = 1; s <= 200; s++) {
    const run = fresh(s, ['grandarmy', 'dig', 'burglars'][s % 3], 1 + s % 6);
    assert.ok(!Run.relicPool(run).some(id => PROV.indexOf(id) >= 0));
    for (const o of Run.victorySpoils(run, ['fight', 'elite', 'boss'][s % 3])) if (o.kind === 'relic') assert.ok(PROV.indexOf(o.id) < 0, o.id);
  }
});

test('the shelf: two a visit, the Witch Bottle only from Floor III at 110 and dearer for each one had, the Quarterly Draft dearer each floor', () => {
  let bottleEarly = 0, bottleLate = 0;
  for (let s = 1; s <= 300; s++) {
    for (const act of [1, 2, 3, 5]) {
      const run = fresh(s * 4 + act, 'grandarmy', act);
      const p = Run.shopOffers(run).provisions;
      assert.equal(p.length, C.PROVISION_SHELF);
      assert.notEqual(p[0].id, p[1].id);
      for (const o of p) {
        if (o.id === 'witch_bottle') { assert.equal(o.price, 110); if (act < 3) bottleEarly++; else bottleLate++; }
        if (o.id === 'funds') assert.equal(o.price, C.PROVISIONS.funds.price[act - 1]);
      }
    }
  }
  assert.equal(bottleEarly, 0, 'no Witch Bottle before Floor III');
  assert.ok(bottleLate > 100, `${bottleLate}`);
  assert.ok(C.PROVISIONS.funds.price[5] > C.PROVISIONS.funds.price[0]);
  // Stacking (docs/STACKING.md 8.2, the owner's answer of 2 Dec 2026): bottles are charges; each one had (broken or
  // held) makes the next dearer by half again: 110, 165, 250, 370.
  const run = fresh(9, 'grandarmy', 4);
  for (const want of [110, 165, 250, 370]) {
    assert.ok(Run.provisionPool(run).indexOf('witch_bottle') >= 0);
    assert.equal(Run.provisionPrice(run, 'witch_bottle'), want);
    Run.giveRelic(run, 'witch_bottle');
  }
  assert.equal(run.bottlesBought, 4);
  // A held provision is offered a fifth less often: the shelf draws by weight and never shows one twice.
  const held = fresh(9, 'grandarmy', 4); held.relics.push('funds', 'funds');
  near(Run.relicWeight(held, 'funds'), 0.64, 1e-9, 'two Quarterly Drafts held');
  for (let k = 0; k < 50; k++) { const sh = Run.provisionShelf(held); assert.equal(new Set(sh).size, sh.length); }
  // Bought: it works as before (a relic held), the Burglars' discount applies.
  const b = fresh(10, 'burglars', 3);
  b.screen = 'shop'; b.pending = { ...Run.shopOffers(b), services: [], sold: [] };
  const o = b.pending.provisions[0];
  const base = C.PROVISIONS[o.id].price;
  assert.equal(o.price, Math.round((Array.isArray(base) ? base[2] : base) * (1 - C.STARTS.burglars.run.discount)));
  b.silver = 500;
  assert.ok(Run.buy(b, 'provision', 0));
  assert.ok(b.relics.indexOf(o.id) >= 0);
  assert.equal(Run.buy(b, 'provision', 0), null, 'sold once');
  // A save of the shelf: an unknown provision drops out, and what was sold still points at the same goods.
  const s2 = JSON.parse(JSON.stringify(b));
  s2.pending.provisions.unshift({ kind: 'relic', id: 'gone_provision', price: 1 });
  s2.pending.sold = ['provision1'];
  const back = Run.sanitize(s2);
  assert.equal(back.pending.provisions.length, 2);
  assert.deepEqual(back.pending.sold, ['provision0']);
});

test('traders stock three or four mixed offers, and saves keep the same stock', () => {
  // The classic trader's stock; the base game's Antiquary below.
  const sizes = new Set(), categories = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const run = fresh(seed, 'grandarmy', 3, CLASSIC);
    Run.openShop(run);
    const stock = run.pending;
    const keys = ['units', 'relics', 'provisions', 'services'];
    const count = keys.reduce((n, k) => n + stock[k].length, 0);
    assert.ok(count === 3 || count === 4);
    assert.ok(keys.filter(k => stock[k].length).length >= 3);
    sizes.add(count);
    for (const k of keys.filter(k => stock[k].length)) categories.add(k);
    const unavailable = Object.keys(Run.SERVICES).find(k => !stock.services.includes(k));
    run.silver = 999;
    assert.equal(Run.buy(run, unavailable), null);
    assert.deepEqual(Run.sanitize(JSON.parse(JSON.stringify(run))).pending, stock);
  }
  assert.equal(sizes.size, 2);
  assert.equal(categories.size, 4);
  // The base game: the Antiquary's whole stock (its shelf of five relics, the recruits, provisions and services) is
  // kept by a save, and a service it does not stock cannot be bought.
  for (let seed = 1; seed <= 30; seed++) {
    const run = fresh(seed, 'grandarmy', 3);
    Run.openShop(run);
    const stock = run.pending;
    assert.ok(stock.antiquary);
    assert.equal(stock.relics.filter(o => !o.stolen).length, 5);
    const unavailable = Object.keys(Run.SERVICES).find(k => !stock.services.includes(k));
    run.silver = 999;
    if (unavailable) assert.equal(Run.buy(run, unavailable), null);
    assert.deepEqual(Run.sanitize(JSON.parse(JSON.stringify(run))).pending, stock);
  }
  const legacy = fresh(13, 'grandarmy', 3);
  legacy.screen = 'shop';
  legacy.pending = { ...Run.shopOffers(legacy), sold: ['unit0'] };
  const sold = legacy.pending.units[0];
  Run.sanitize(legacy);
  assert.ok(!legacy.pending.units.some(o => JSON.stringify(o) === JSON.stringify(sold)));
});

test('the trader’s specialist slot: a fifth hand with an ability for certain, uncommon or rarer from Floor III', () => {
  for (let s = 1; s <= 200; s++) {
    const act = 1 + s % 6, run = fresh(s, 'grandarmy', act);
    const sp = Run.shopOffers(run).units[4];
    assert.equal(sp.slot, 'specialist');
    assert.ok(sp.quirks.length >= 1);
    if (act >= 3) assert.ok((C.QUIRKS[sp.quirks[0]].tier || 1) >= 2, `Floor ${act}: ${sp.quirks}`);
    assert.ok(sp.price > C.UNIT_PRICE[sp.type] * 0.8);
  }
});

/* ---------- The interface and the bot ---------- */
test('the interface: the find screen, the shelf, the lines on every relic card, the keys, coach tips, How to play and art', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  for (const act of ['find', 'buy-provision']) assert.match(ui, new RegExp(`NUMBERED = \\[[^\\]]*'${act}'`), `${act} is numbered`);
  assert.match(ui, /act === 'find'\) && id === ''\) return 'X'/, 'Leave both has its key');
  // The base game's trader is the Antiquary (the reward economy, docs/REWARD_ECONOMY.md 4), in How to play's Glossary.
  assert.match(ui, /\['The trader', 'The Antiquary’s shop/);
  // What a relic works with or against is the player's to find out (owner, 1 Dec 2026): no card prints it; a card
  // still says when taking it replaces a Standing Order.
  const card = ui.slice(ui.indexOf('function offerCard'), ui.indexOf('function offerOf'));
  assert.match(card, /extra \+= relicOffered\(o\.id\) \+ relicNotes\(o\.id\)/);
  assert.match(card, /extra \+= relicLore\(r\)/);   // the flavour after the rule and the copies (docs/GLOSSARY.md 3)
  assert.doesNotMatch(ui, /Works with:|Works against:/);
  assert.doesNotMatch(card, /STRENGTH|unitStrength|weigh/);
  const art = fs.readFileSync(path.join(__dirname, '..', 'js', 'art-wrenhaven.js'), 'utf8');
  for (const s of ['i_provisions', 'i_find']) assert.match(art, new RegExp(`"${s}"`), `${s} is drawn`);
  const port = fs.readFileSync(path.join(__dirname, '..', 'tools', 'port-wrenhaven.js'), 'utf8');
  assert.match(port, /i_provisions: \['furn\.jarshelf'/);
  assert.match(port, /i_find: \['item\.spade'/);
});

test('the bot keeps the better find, buys from the shelf, and a descent with finds and the shelf runs to its end', () => {
  const { makePlayer, relicWorth } = require('../tools/playbot/players.js');
  const bot = makePlayer('smart', { samples: 1, depth: 1, width: 2 });
  const run = fresh(81, 'dig', 3);
  run.screen = 'find'; run.pending = { find: ['soft_shoes', 'captured_orders'], then: { options: [] } };
  const i = bot.choices.find(run, () => 0.5);
  assert.equal(i, relicWorth('captured_orders', run) > relicWorth('soft_shoes', run) ? 1 : 0);
  // The shelf: with silver to spare it buys a provision worth having.
  const sh = fresh(82, 'grandarmy', 3);
  Run.openShop(sh);
  sh.pending.provisions = [{ kind: 'relic', id: 'witch_bottle', provision: true, price: 110 }, { kind: 'relic', id: 'laudanum', provision: true, price: 60 }];
  sh.pending.sold = sh.pending.units.map((o, k) => 'unit' + k).concat(sh.pending.relics.map((o, k) => 'relic' + k));
  sh.silver = 400;
  bot.choices.shop(sh, () => 0.5, {});
  assert.ok(sh.relics.indexOf('witch_bottle') >= 0, 'the bottle is worth its price');
  // A whole descent for the Dig through the bot's telemetry: finds and the shelf are logged.
  const { playDescent } = require('../tools/playbot/sim.js');
  const out = playDescent(5, 'naive', { start: 'dig' });
  assert.ok(out.result.reason);
  assert.ok(out.draw && Array.isArray(out.draw.legends));
});
