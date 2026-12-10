'use strict';
/* The revised reward economy (the catalog's section 8, the flag rewardEconomy, docs/REWARD_ECONOMY.md), a base rule of
 * the game (the owner, 7 Dec 2026: every flag is a standard rule, played in every descent). In the base game ordinary
 * wins alternate the army's development and a choice of three relics (the owner, 9 Dec 2026), an elite and a master
 * add a choice of three relics by their tables, the trader is the
 * Antiquary with five or six relics, an unknown encounter sometimes leaves a curio, and no floor deals a rarity its
 * table holds at nothing, whatever pity, affinity, copies held or an empty pool would do. Saves keep the choices.
 * Under the classic rules (the flag named off) every draw is the one it was (test/fixtures/rewards-classic.json). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const MK = require('./fixtures/mk-rewards.js');

const PARTIES = Object.keys(C.STARTS);
// A descent of the base game (every flag), or with the flags given ('-rewardEconomy' names the economy off).
const fresh = (seed, start, act, flags) => {
  const r = Run.newRun({ seed, start: start || 'grandarmy', flags });
  r.act = act || 1; r.newFloor = false; r.pos = 'r' + (act || 1) + 'c' + (seed % 4);
  return r;
};
const rarity = id => C.RELICS[id].rarity;
const allowed = (table, act, id) => C.ECONOMY_ODDS[table][act - 1][C.RARITIES.indexOf(rarity(id))] > 0;
// A won fight of the kind given, ended by hand (as test/rewards.test.js does).
function winFight(run, kind) {
  if (kind === 'boss') { run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); }
  else { run.pos = null; run.map.rows[0][0].kind = kind || 'fight'; Run.enterNode(run, run.map.rows[0][0].id); }
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  return Run.endFight(run);
}
const relicCards = list => (list || []).filter(o => o.kind === 'relic');
// Until phase 3's reward screens (docs/ENGINE_REWORK.md section 7) one tactic card comes beside a screen's relics.
const noTactic = list => (list || []).filter(o => o.kind !== 'tactic');
const oneTactic = list => (list || []).filter(o => o.kind === 'tactic').length === 1;

test('under the classic rules every reward draw, the trader\'s stock and an event\'s room are what they were', () => {
  const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rewards-classic.json'), 'utf8'));
  // The fixture's rules: the classic rules with the first three made standard (sanityRebalance, committalConsent,
  // wireSegments: it was retaken when they were), every other flag, the economy's included, named off.
  const first = Object.keys(Engine.XFLAGS).filter(k => Engine.XFLAGS[k].standard);
  const classic = Object.assign({}, Run, { newRun: o => Run.newRun(Object.assign({}, o, { flags: ['classic'].concat(first) })) });
  const now = [];
  for (const start of Object.keys(C.STARTS)) for (const seed of MK.SEEDS) for (const act of MK.ACTS) now.push(MK.play(classic, C, seed, start, act));
  assert.equal(now.length, F.cases.length);
  let bad = 0;
  now.forEach((c, i) => { if (c.hash !== F.cases[i].hash) { bad++; if (bad < 4) console.log('changed:', JSON.stringify(F.cases[i]), JSON.stringify(c.relics)); } });
  assert.equal(bad, 0, 'every case draws the same cards and leaves the run stream where it was');
});

test('the economy is a base rule: every descent plays it; it is off only by name, and the catalog\'s group is not it', () => {
  assert.equal(Engine.XFLAGS.rewardEconomy.group, 'reward');
  assert.ok(Engine.standardFlags().includes('rewardEconomy'));
  for (const start of PARTIES) assert.equal(Run.newRun({ seed: 1, start }).flags.rewardEconomy, 1, start);
  assert.equal(Run.newRun({ seed: 1, start: 'grandarmy', flags: ['all'] }).flags.rewardEconomy, 1);
  // Off only by name: '-rewardEconomy', { rewardEconomy: 0 } (kept through a save), or the classic rules.
  assert.equal(Run.newRun({ seed: 1, start: 'grandarmy', flags: ['-rewardEconomy'] }).flags.rewardEconomy, 0);
  const named = Run.newRun({ seed: 1, start: 'grandarmy', flags: { rewardEconomy: 0 } });
  assert.equal(named.flags.rewardEconomy, 0);
  assert.equal(Run.sanitize(JSON.parse(JSON.stringify(named))).flags.rewardEconomy, 0);
  assert.equal(Run.newRun({ seed: 1, start: 'grandarmy', flags: ['classic'] }).flags.rewardEconomy, 0);
  // The flag is its own: the catalog's group, under the classic rules, leaves it off; its id switches it on.
  assert.equal(Run.newRun({ seed: 1, start: 'grandarmy', flags: ['classic', 'group:catalog'] }).flags.rewardEconomy, 0);
  assert.equal(Run.newRun({ seed: 1, start: 'grandarmy', flags: ['classic', 'rewardEconomy'] }).flags.rewardEconomy, 1);
  // Settings holds no option for it (there are no experimental rules); the shop's title names the Antiquary.
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  assert.doesNotMatch(ui, /value="catalogRewards"/);
  assert.doesNotMatch(ui, /opt-experimental/);
  assert.match(ui, /p\.antiquary \? 'The Antiquary' : 'The trader'/);
});

// Back to the map from a reward: each screen passed (an elite's development, then its relic choice).
function leave(run) { for (let i = 0; i < 4 && run.screen === 'reward'; i++) Run.chooseReward(run, null); }
// A won ordinary fight, elite or master on the opening row, again and again.
function winAgain(run, kind) {
  leave(run);
  run.screen = 'map'; run.pending = null; run.map.rows[0][0].visited = false;
  return winFight(run, kind);
}

test('ordinary wins alternate a piece and a relic: the first develops the army, the second offers three relics alone', () => {
  // The owner, 9 Dec 2026 (docs/ARMY_PACE.md). A fresh descent has no ordinary win yet: the screen is the development.
  for (let seed = 1; seed <= 60; seed++) {
    const act = 1 + seed % 6;
    const run = fresh(seed, PARTIES[seed % PARTIES.length], act);
    assert.equal(Run.relicWin(run), false);
    const cards = Run.battleRewardOptions(run, 'fight');
    assert.equal(relicCards(cards).length, 0, 'seed ' + seed);
    assert.ok(cards.length >= 2);
    assert.deepEqual(Run.economySpoils(run, 'fight'), [], 'an ordinary win never adds a second screen');
    // An even count is a relic win: three different relics by the ordinary table, and nothing else.
    run.stats.ordinaryWins = 2;
    assert.ok(Run.relicWin(run));
    const all = Run.relicWinOptions(run), relics = noTactic(all);
    assert.ok(oneTactic(all), 'and one tactic card');
    assert.equal(relics.length, C.ECONOMY.ordinaryChoice);
    assert.equal(C.ECONOMY.ordinaryChoice, 3);
    assert.ok(relics.every(o => o.kind === 'relic'));
    assert.equal(new Set(relics.map(o => o.id)).size, 3, 'three different relics');
    assert.ok(relics.every(o => allowed('ordinary', act, o.id)), `seed ${seed} Floor ${act}`);
    run.stats.ordinaryWins = 3;
    assert.equal(Run.relicWin(run), false);
  }
  // Through won fights: a piece, a relic, the elite both (its win leaves the count), a piece, a relic.
  const run = fresh(4, 'grandarmy', 1);
  const screens = [];
  for (const kind of ['fight', 'fight', 'elite', 'fight', 'fight']) {
    winAgain(run, kind);
    assert.equal(run.screen, 'reward');
    const p = run.pending;
    screens.push(p.relicWin ? 'relics' : p.mixedReward ? 'army' + (p.spoils ? '+relics' : '') : '?');
    if (p.relicWin) {
      assert.equal(noTactic(p.options).length, 3);
      assert.ok(oneTactic(p.options));
      assert.ok(noTactic(p.options).every(o => o.kind === 'relic'), 'a relic win shows relics (and a tactic) alone');
      assert.ok(p.victorySpoils && !p.mixedReward && !p.spoils);
    } else assert.equal(relicCards(p.options).length, 0);
  }
  assert.deepEqual(screens, ['army', 'relics', 'army+relics', 'army', 'relics']);
  assert.equal(run.stats.ordinaryWins, 4);
  // A relic win is taken by one card, or passed for half the silver; its screen survives a save.
  const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.ok(saved.pending.relicWin);
  assert.deepEqual(saved.pending.options.map(o => o.id), run.pending.options.map(o => o.id));
  assert.equal(saved.stats.ordinaryWins, 4);
  const pick = saved.pending.options[1].id, held = saved.relics.length;
  assert.ok(Run.chooseReward(saved, 1));
  assert.equal(saved.relics.length, held + 1);
  assert.ok(saved.relics.includes(pick));
  assert.equal(saved.screen, 'map');
  const s0 = run.silver;
  assert.equal(Run.takeSilver(run), Math.floor(C.TAKE_SILVER[0] / 2));
  Run.chooseReward(run, null);
  assert.equal(run.silver - s0, Math.floor(C.TAKE_SILVER[0] / 2));
  assert.equal(run.screen, 'map');
  // The Patron’s Engraved Card still deals its rare cards from Floor III, on either screen.
  if (C.RELICS.monstrous_patron) {
    const p = fresh(9, 'grandarmy', 3); p.relics.push('monstrous_patron');
    assert.ok(relicCards(Run.battleRewardOptions(p, 'fight')).some(o => o.patron));
    p.stats.ordinaryWins = 2;
    assert.ok(Run.relicWinOptions(p).some(o => o.patron && rarity(o.id) === 'rare'));
  }
  // Under the classic rules every ordinary win develops the army, as it did.
  const old = fresh(4, 'grandarmy', 1, ['-rewardEconomy']);
  for (let i = 0; i < 2; i++) { winAgain(old, 'fight'); assert.ok(old.pending.mixedReward && !old.pending.relicWin); }
  assert.equal(Run.relicWin(old), false);
});

test('an elite\'s relics lean higher than a relic win\'s: the elite\'s table opens the same rarities and weighs them up', () => {
  const T = C.ECONOMY_ODDS;
  for (let f = 0; f < 6; f++) {
    assert.equal(T.elite[f].reduce((a, b) => a + b, 0), 100);
    T.elite[f].forEach((w, i) => {
      assert.equal(w > 0, T.ordinary[f][i] > 0, `Floor ${f + 1}: the elite's table opens what the ordinary opens`);
    });
    assert.ok(T.elite[f][0] < T.ordinary[f][0] && T.elite[f][0] > T.master[f][0], `Floor ${f + 1}: fewer commons than the ordinary, more than the master's`);
  }
  // Dealt: over many seeds an elite's cards stand above a relic win's on the same floor.
  const rank = id => C.RARITIES.indexOf(rarity(id));
  for (const act of [2, 4]) {
    let e = 0, o = 0, ne = 0, no = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const a = fresh(seed, PARTIES[seed % PARTIES.length], act);
      for (const c of noTactic(Run.economySpoils(a, 'elite'))) { e += rank(c.id); ne++; }
      const b = fresh(seed, PARTIES[seed % PARTIES.length], act); b.stats.ordinaryWins = 2;
      for (const c of noTactic(Run.relicWinOptions(b))) { o += rank(c.id); no++; }
    }
    assert.ok(e / ne > o / no + 0.1, `Floor ${act}: elite ${(e / ne).toFixed(2)} against a relic win ${(o / no).toFixed(2)}`);
  }
});

test('an elite adds a separate choice of three relics after its reward, taken by one card or for half the silver', () => {
  const run = fresh(6, 'burglars', 2);
  winFight(run, 'elite');
  assert.equal(relicCards(run.pending.options).length, 0, 'the reward screen is development alone');
  const dealt = run.pending.spoils, spoils = noTactic(dealt);
  assert.ok(oneTactic(dealt));
  assert.equal(spoils.length, 3);
  assert.equal(new Set(spoils.map(o => o.id)).size, 3, 'three different relics');
  assert.ok(spoils.every(o => allowed('elite', 2, o.id)));
  // Passing the reward screen leads to the relic choice; taking a relic ends it.
  Run.chooseReward(run, null);
  assert.equal(run.screen, 'reward');
  assert.ok(run.pending.victorySpoils);
  assert.deepEqual(run.pending.options.map(o => o.id), dealt.map(o => o.id));
  const before = run.relics.length;
  assert.ok(Run.chooseReward(run, 1));
  assert.equal(run.relics.length, before + 1);
  assert.ok(run.relics.includes(spoils[1].id));
  // Or the choice is passed for half the silver a declined reward pays.
  const b = fresh(8, 'watch', 3);
  winFight(b, 'elite');
  assert.ok(Run.chooseReward(b, 0) !== null);
  assert.ok(b.pending.victorySpoils);
  const s0 = b.silver;
  Run.chooseReward(b, null);
  assert.equal(b.silver - s0, Math.floor(C.TAKE_SILVER[2] / 2));
  assert.equal(b.screen, 'map');
});

test('a master deals three cards by the master\'s table, its evolution card among them when due; legendary pity on Floor III', () => {
  let evo = 0, pityLegend = 0, evoAtThree = 0, dyn = 0;
  for (let seed = 1; seed <= 240; seed++) {
    const act = 1 + seed % 5;
    const run = fresh(seed, PARTIES[seed % PARTIES.length], act);
    if (seed % 3 === 0) { run.relics.push('silver_dagger'); if (act >= 3) dyn++; }
    const all = Run.economySpoils(run, 'boss'), out = noTactic(all);
    assert.ok(oneTactic(all));
    assert.equal(out.length, 3);
    const relics = out.filter(o => !o.evolution);
    if (relics.length < 3) {
      evo++;
      assert.ok(act >= 3 && out[0].evolution && run.relics.includes('silver_dagger'), 'the evolution, first, only with the Quarrymen’s Dynamite held from Floor III');
      assert.deepEqual(out[0].choices.map(c => c.id), ['red_fuse', 'black_powder']);
      if (act === 3) evoAtThree++;
    }
    assert.equal(new Set(relics.map(o => o.id)).size, relics.length);
    assert.ok(relics.every(o => allowed('master', act, o.id)), `seed ${seed} Floor ${act}: ${relics.map(o => o.id + ' ' + rarity(o.id))}`);
    assert.ok(relics.filter(o => rarity(o.id) === 'legendary').length <= 1, 'one legendary a screen at most');
    if (act === 3 && relics.some(o => rarity(o.id) === 'legendary')) pityLegend++;
  }
  assert.ok(evo > 0 && evoAtThree > 0 && pityLegend > 0, `evolutions ${evo} of ${dyn}, on Floor III ${evoAtThree}, pity ${pityLegend}`);
  // With the flag off a master's evolution still waits while legendary pity is owed (as it always did).
  const off = fresh(3, 'grandarmy', 3, ['-rewardEconomy']);
  assert.equal(Run.evolutionCard(off, true), null);
  // Through a won master: the reward screen, then the relic choice, then the next floor.
  const run = fresh(12, 'grandarmy', 2);
  winFight(run, 'boss');
  assert.equal(relicCards(run.pending.options).length, 0);
  assert.equal(noTactic(run.pending.spoils).length, 3);
  Run.chooseReward(run, null);
  assert.ok(run.pending.victorySpoils && run.pending.boss);
  Run.chooseReward(run, 0);
  assert.equal(run.act, 3, 'the master\'s reward done, the descent goes down');
});

test('hard floor limits: no draw deals a rarity its table holds at nothing, whatever pity, copies held or affinity', () => {
  let rares = 0;
  for (let seed = 1; seed <= 240; seed++) for (let act = 1; act <= 6; act++) {
    const run = fresh(seed * 7 + act, PARTIES[seed % PARTIES.length], act);
    // Owed pity, a pile of relics held (copies fade a relic's weight), and the complement draw.
    run.pity.rare = seed % 2 ? 99 : 0;
    if (seed % 3 === 0) for (const id of Run.relicPool(run, 'common').slice(0, 20)) run.relics.push(id, id);
    run.flags.complementDraw = 1;
    for (const o of noTactic(Run.economySpoils(run, 'elite'))) { assert.ok(allowed('elite', act, o.id) && allowed('ordinary', act, o.id), `elite Floor ${act}: ${o.id} ${rarity(o.id)}`); if (rarity(o.id) === 'rare') rares++; }
    run.stats.ordinaryWins = 2;
    for (const o of noTactic(Run.relicWinOptions(run))) if (!o.patron) assert.ok(allowed('ordinary', act, o.id), `relic win Floor ${act}: ${o.id} ${rarity(o.id)}`);
    if (act < 6) for (const o of noTactic(Run.economySpoils(run, 'boss'))) if (o.id) assert.ok(allowed('master', act, o.id), `master Floor ${act}: ${o.id} ${rarity(o.id)}`);
    Run.openShop(run);
    for (const o of run.pending.relics) if (!o.stolen) assert.ok(allowed('ordinary', act, o.id), `Antiquary Floor ${act}: ${o.id} ${rarity(o.id)}`);
    for (const src of ['lane', 'find', 'elite', 'trader']) {
      const id = Run.relicDraw(run, src, { affinity: true });
      if (id) assert.ok(allowed('ordinary', act, id), `${src} Floor ${act}: ${id} ${rarity(id)}`);
    }
  }
  assert.ok(rares > 0, 'rares come where the floor allows them');
});

test('an empty rarity falls only to rarities the floor allows: with no common or uncommon left, Floor I deals nothing', () => {
  const run = fresh(3, 'grandarmy', 1);
  const low = Run.relicPool(run, 'common').concat(Run.relicPool(run, 'uncommon'));
  run.pity.rare = 99;
  assert.equal(Run.relicDraw(run, 'elite', { not: low }), null);
  assert.equal(Run.relicDraw(run, 'master3', { not: low }), null);
  assert.equal(Run.relicDraw(run, 'trader', { not: low }), null);
  // A rarity a rule names (the fence's rare) is dealt as named, even where the table holds it at nothing.
  const named = Run.relicDraw(run, 'trader', { rarity: 'rare' });
  assert.ok(named && rarity(named) === 'rare');
  // On Floor II an uncommon-less, common-less elite may deal a rare (5%), never a legendary (0%).
  const two = fresh(3, 'grandarmy', 2);
  const id = Run.relicDraw(two, 'elite', { not: Run.relicPool(two, 'common').concat(Run.relicPool(two, 'uncommon')) });
  assert.ok(id && rarity(id) === 'rare');
});

test('pity: owed on a floor that allows no rare it waits, counted only by draws that could deal one', () => {
  const run = fresh(5, 'grandarmy', 1);
  run.pity.rare = 0;
  for (let i = 0; i < 30; i++) Run.relicDraw(run, 'elite', {});
  assert.equal(run.pity.rare, 0, 'Floor I\'s draws could deal no rare and count nothing');
  run.act = 2; run.pity.rare = C.PITY_RARE;
  const id = Run.relicDraw(run, 'elite', {});
  assert.equal(rarity(id), 'rare', 'where a rare is allowed, owed pity deals one');
  assert.equal(run.pity.rare, 0);
});

test('the Antiquary: five relics on its shelf, six from Floor IV, all different, with its other shelves as the trader\'s', () => {
  for (let seed = 1; seed <= 40; seed++) for (let act = 1; act <= 6; act++) {
    const run = fresh(seed, PARTIES[seed % PARTIES.length], act);
    Run.openShop(run);
    const p = run.pending;
    assert.ok(p.antiquary);
    const own = p.relics.filter(o => !o.stolen);
    assert.equal(own.length, act >= 4 ? 6 : 5, `seed ${seed} Floor ${act}`);
    assert.equal(new Set(own.map(o => o.id)).size, own.length);
    assert.ok(own.filter(o => rarity(o.id) === 'legendary').length <= 1);
    assert.ok(p.relics.every(o => o.price > 0));
    assert.ok(Array.isArray(p.units) && Array.isArray(p.services));
  }
  // The flag off: the trader's three-relic draw, as ever.
  const off = fresh(2, 'grandarmy', 4, ['-rewardEconomy']);
  Run.openShop(off);
  assert.ok(!off.pending.antiquary && off.pending.relics.length <= 3);
});

test('the curio: from Floor II, one unknown encounter in six leaves a choice of two relics, shown once the room is left', () => {
  const hits = [0, 0, 0, 0, 0, 0], tries = 300;
  let shown = 0;
  for (let act = 1; act <= 6; act++) for (let seed = 1; seed <= tries; seed++) {
    const run = fresh(seed, PARTIES[seed % PARTIES.length], act);
    run.pos = 'r' + act + 'c' + (seed % 5);
    Run.openEvent(run);
    const q = (run.catalogQueue || []).filter(c => c.curio);
    if (!q.length) continue;
    hits[act - 1]++;
    assert.ok(q[0].options.length === 2 && q[0].options.every(o => allowed('master', act, o.id) && !C.RELICS[o.id].order));
    if (shown < 3) {
      shown++;
      // Leave the room (an outcome taken or not): the card follows; passing takes nothing.
      Run.eventDone(run);
      assert.equal(run.screen, 'reward');
      assert.equal(run.pending.catalogTitle, C.ECONOMY.curioTitle);
      assert.ok(run.pending.passOnly);
      const n = run.relics.length;
      Run.chooseReward(run, null);
      assert.equal(run.relics.length, n);
      assert.equal(run.screen, 'map');
    }
  }
  assert.equal(hits[0], 0, 'none on Floor I');
  for (let a = 1; a < 6; a++) assert.ok(hits[a] > tries / 6 * 0.5 && hits[a] < tries / 6 * 1.6, `Floor ${a + 1}: ${hits[a]} of ${tries}`);
  // The flag off: no curio.
  const off = fresh(6, 'grandarmy', 3, ['-rewardEconomy']);
  Run.openEvent(off);
  assert.ok(!(off.catalogQueue || []).length);
});

test('saves keep the choices: a pending relic choice, the Antiquary\'s shelf and a curio survive a save and load', () => {
  const run = fresh(10, 'order', 3);
  winFight(run, 'elite');
  const ids = run.pending.spoils.map(o => o.id);
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(back.pending.spoils.map(o => o.id), ids);
  assert.ok(back.flags.rewardEconomy);
  Run.chooseReward(back, null);
  assert.deepEqual(back.pending.options.map(o => o.id), ids);
  const shop = fresh(10, 'order', 4);
  Run.openShop(shop);
  const shelf = shop.pending.relics.map(o => o.id);
  assert.deepEqual(Run.sanitize(JSON.parse(JSON.stringify(shop))).pending.relics.map(o => o.id), shelf);
  let ev = null;
  for (let seed = 1; seed < 200 && !ev; seed++) { const r = fresh(seed, 'order', 3); Run.openEvent(r); if ((r.catalogQueue || []).some(c => c.curio)) ev = r; }
  assert.ok(ev);
  const loaded = Run.sanitize(JSON.parse(JSON.stringify(ev)));
  Run.eventDone(loaded);
  assert.equal(loaded.pending.catalogTitle, C.ECONOMY.curioTitle);
});
