#!/usr/bin/env node
/* Seeded reward-generation simulations (the revised relic catalog's section 11; docs/REWARD_ECONOMY.md): what the relic
 * screens deal over whole descents, with the revised reward economy on (the base rules, every flag) and off (the base
 * rules with rewardEconomy named off), on the same seeds. Writes docs/REWARD_SIM.md.
 *
 *   node tools/reward-sim.js [--descents 40] [--out docs/REWARD_SIM.md]
 *
 * A descent here walks each floor's real map (Run.generateMap) by a seeded path and deals each room's relic screens
 * with the run's own functions (battleRewardOptions, economySpoils, openShop, openEvent, the Quartermaster's draw); no
 * fight is played, every fight is won, and the Dig's finds (dug in a fight) and the events' own relic options (chosen
 * in the room) are not dealt. The taking is a fixed policy, an upper bound: a relic is taken from every relic screen
 * (the first card of a choice, the relic card of an old-economy screen), and one relic, the cheapest, is bought at
 * every trader or Antiquary. Deterministic: the same arguments write the same file. */
'use strict';
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const DESCENTS = Math.max(1, +arg('descents', 40) | 0);
const OUT = path.resolve(arg('out', path.join(__dirname, '..', 'docs', 'REWARD_SIM.md')));
const ARMS = [
  // The base rules, and the same with only the reward economy named off (every flag is a base rule: js/grants.js).
  { key: 'on', name: 'Economy on', flags: undefined },
  { key: 'off', name: 'Economy off', flags: ['-rewardEconomy'] },
];
// The expeditions a descent may start with (the Library is the Grand Army's tutorial copy, left out as test/rewards.test.js does).
const STARTS = Object.keys(C.STARTS).filter(id => id !== 'library');
const FLOORS = C.ACTS.length;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const RAR = C.RARITIES;
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) : '0.0');
const tableOf = source => (source === 'master choice' || source === 'curio' || source === 'master card') ? 'master' : source === 'elite choice' ? 'elite' : 'ordinary';
const allowedBy = (table, act, rarity) => C.ECONOMY_ODDS[table][act - 1][RAR.indexOf(rarity)] > 0;
// The kinds the report reads: action generation (the catalog's batch F, or tempo), strength (batch E, or elite) and
// intelligence (batch D, or intel and probe).
const batchOf = id => { const R = C.RELICS[id]; return R && R.flag && Engine.XFLAGS[R.flag] ? Engine.XFLAGS[R.flag].batch : null; };
const hasTag = (id, ...t) => ((C.RELICS[id] && C.RELICS[id].tags) || []).some(x => t.indexOf(x) >= 0);
const isAction = id => batchOf(id) === 'F' || hasTag(id, 'tempo');
const isStrength = id => batchOf(id) === 'E' || hasTag(id, 'elite');
const isIntel = id => batchOf(id) === 'D' || hasTag(id, 'intel', 'probe');

function nodes(run) { const m = new Map(); for (const row of run.map.rows) for (const n of row) m.set(n.id, n); return m; }

function descent(arm, start, seed) {
  const run = Run.newRun({ seed, start, flags: arm.flags });
  const rng = Engine.makeRng(Engine.hashOf(seed, 'reward sim path', start));
  const offers = [], got = [], seen = new Set(), screens = [];
  const evo = { eligible: 0, dealt: 0 };
  const pity = { fired: 0, max: 0, waits: [] };
  const offer = (act, source, id, extra) => {
    const R = C.RELICS[id];
    if (!R) return;
    offers.push(Object.assign({ act, source, id, rarity: R.rarity, party: !!R.party, repeat: seen.has(id),
      nothing: Run.relicAddsNothing(run, id), closed: !R.evolution && !Run.relicOpen(run, R) }, extra || {}));
    seen.add(id);
  };
  const take = (act, id) => { if (id && C.RELICS[id]) { Run.giveRelic(run, id); got.push({ act, id }); } };
  for (let act = 1; act <= FLOORS; act++) {
    run.act = act; run.newFloor = false; run.screen = 'map'; run.pending = null;
    if (act > 1) run.map = Run.generateMap(run);
    const by = nodes(run);
    let pos = null;
    for (let guard = 0; guard < 40; guard++) {
      const ids = pos ? by.get(pos).links : run.map.rows[0].map(n => n.id);
      if (!ids || !ids.length) break;
      pos = ids[Math.floor(rng() * ids.length)];
      const node = by.get(pos);
      run.pos = pos;
      if (node.kind === 'fight' || node.kind === 'elite' || node.kind === 'boss') {
        if (node.kind === 'boss' && act >= FLOORS) break;     // the last master gives no screen
        const kind = node.kind, p0 = run.pity.rare;
        const dyn = kind === 'boss' && act >= 3 && Run.relicCount(run, 'silver_dagger') > 0 && !run.relics.some(id => C.RELICS[id] && C.RELICS[id].evolution === 'silver_dagger');
        // An ordinary win alternates a piece and a relic (docs/ARMY_PACE.md): a relic win's screen is its choice of three.
        if (kind === 'fight') run.stats.ordinaryWins = (run.stats.ordinaryWins || 0) + 1;
        const relicWin = kind === 'fight' && Run.relicWin(run);
        const cards = relicWin ? [] : Run.battleRewardOptions(run, kind).filter(o => o.kind === 'relic');
        const spoils = relicWin ? Run.relicWinOptions(run) : Run.economySpoils(run, kind);
        const name = kind === 'fight' ? 'fight card' : kind === 'elite' ? 'elite card' : 'master card';
        const all = [];
        for (const o of cards) {
          if (o.evolution) { all.push(o); continue; }
          offer(act, o.patron ? 'patron card' : name, o.id, { named: !!o.patron }); all.push(o);
        }
        for (const o of spoils) {
          if (o.evolution) { all.push(o); continue; }
          offer(act, o.patron ? 'patron card' : relicWin ? 'relic win' : kind === 'boss' ? 'master choice' : 'elite choice', o.id, { named: !!o.patron }); all.push(o);
        }
        if (dyn) { evo.eligible++; if (all.some(o => o.evolution)) evo.dealt++; }
        const rareDealt = all.some(o => o.id && C.RELICS[o.id].rarity === 'rare');
        if (p0 >= C.PITY_RARE && rareDealt) pity.fired++;
        pity.max = Math.max(pity.max, p0);
        if (kind !== 'fight' || cards.length || relicWin) pity.waits.push(p0);
        screens.push({ act, kind, relics: all.length });
        // The policy: the economy's choice first (its first card), else the screen's relic card.
        const pick = spoils[0] || cards.find(o => !o.patron) || cards[0];
        if (pick) take(act, pick.evolution ? pick.choices[0].id : pick.id);
        run.stats.wins++;
      } else if (node.kind === 'shop') {
        Run.openShop(run);
        const shelf = run.pending.relics || [];
        for (const o of shelf) offer(act, arm.key === 'on' ? 'antiquary' : 'trader', o.id, { named: !!o.stolen, shelf: screens.length });
        screens.push({ act, kind: 'shop', shelf: shelf.map(o => o.id) });
        const cheap = shelf.slice().sort((a, b) => a.price - b.price)[0];
        if (cheap) take(act, cheap.id);
        run.pending = null; run.screen = 'map';
      } else if (node.kind === 'event') {
        Run.openEvent(run);
        for (const c of run.catalogQueue || []) if (c.curio) {
          for (const o of c.options) offer(act, 'curio', o.id);
          take(act, c.options[0] && c.options[0].id);
          screens.push({ act, kind: 'curio' });
        }
        delete run.catalogQueue;
        run.pending = null; run.screen = 'map';
      } else if (node.kind === 'quartermaster') {
        const id = Run.relicDraw(run, 'find', { affinity: true });
        if (id) offer(act, 'quartermaster', id);
      }
    }
  }
  return { start, seed, offers, got, screens, evo, pity };
}

function simulate(arm) {
  const out = [];
  for (const start of STARTS) for (let i = 0; i < DESCENTS; i++) out.push(descent(arm, start, 1000 + 37 * i + 7));
  return out;
}

/* ---------- The report ---------- */
function poolTable(arm) {
  const rows = ['| Expedition | ' + ROMAN.map(r => `Floor ${r}`).join(' | ') + ' |', '| --- |' + ROMAN.map(() => ' --- |').join('')];
  for (const start of STARTS) {
    const cells = [];
    for (let act = 1; act <= FLOORS; act++) {
      const run = Run.newRun({ seed: 5, start, flags: arm.flags });
      run.act = act;
      const n = RAR.map(r => Run.relicPool(run, r).length);
      const party = Run.relicPool(run).filter(id => C.RELICS[id].party).length;
      cells.push(`${n.join(' / ')} (${party} own)`);
    }
    rows.push(`| ${C.STARTS[start].name || start} | ${cells.join(' | ')} |`);
  }
  return rows.join('\n');
}

function rarityTable(list, source, table) {
  const rows = [`| Floor | Cards | Common | Uncommon | Rare | Legendary |`, '| --- | --- | --- | --- | --- | --- |'];
  for (let act = 1; act <= FLOORS; act++) {
    const of = list.filter(o => o.source === source && o.act === act && !o.named);   // a rarity a rule named (the fence) apart
    if (!of.length) continue;
    const cell = (r, i) => `${pct(of.filter(o => o.rarity === r).length, of.length)}%` + (table ? ` (${C.ECONOMY_ODDS[table][act - 1][i]})` : '');
    rows.push(`| ${ROMAN[act - 1]} | ${of.length} | ${RAR.map(cell).join(' | ')} |`);
  }
  return rows.join('\n');
}

function summary(arm, runs) {
  const offers = runs.flatMap(r => r.offers);
  const early = offers.filter(o => o.act <= 2);
  const violations = {};
  for (const o of offers) if (!o.named && !allowedBy(tableOf(o.source), o.act, o.rarity)) violations[o.source] = (violations[o.source] || 0) + 1;
  const perDescent = runs.map(r => { const ids = r.offers.map(o => o.id); return ids.length ? new Set(ids).size / ids.length : 1; });
  const shelves = runs.flatMap(r => r.screens.filter(s => s.kind === 'shop'));
  const shelfIds = shelves.flatMap(s => s.shelf);
  const shelfDup = shelves.filter(s => new Set(s.shelf).size !== s.shelf.length).length;
  const shelfRar = shelves.map(s => new Set(s.shelf.map(id => C.RELICS[id].rarity)).size);
  const gotByFloor = ROMAN.map((_, i) => runs.reduce((a, r) => a + r.got.filter(g => g.act === i + 1).length, 0) / runs.length);
  const earlyOf = pred => runs.filter(r => r.offers.some(o => o.act <= 2 && pred(o.id))).length;
  const evo = runs.reduce((a, r) => ({ eligible: a.eligible + r.evo.eligible, dealt: a.dealt + r.evo.dealt }), { eligible: 0, dealt: 0 });
  const pity = runs.reduce((a, r) => ({ fired: a.fired + r.pity.fired, max: Math.max(a.max, r.pity.max), waits: a.waits.concat(r.pity.waits) }), { fired: 0, max: 0, waits: [] });
  return { offers, early, violations, perDescent, shelves, shelfIds, shelfDup, shelfRar, gotByFloor, earlyOf, evo, pity };
}

function factionTable(arm, runs) {
  const rows = ['| Expedition | Own relics open (Floor I / III) | Offers that are its own | Own relics seen |', '| --- | --- | --- | --- |'];
  for (const start of STARTS) {
    const pool = act => { const r = Run.newRun({ seed: 5, start, flags: arm.flags }); r.act = act; return Run.relicPool(r).filter(id => C.RELICS[id].party); };
    const of = runs.filter(r => r.start === start).flatMap(r => r.offers);
    const own = of.filter(o => o.party);
    const all = new Set(pool(FLOORS));
    rows.push(`| ${C.STARTS[start].name || start} | ${pool(1).length} / ${pool(3).length} | ${pct(own.length, of.length)}% (${own.length}) | ${new Set(own.map(o => o.id)).size} of ${all.size} |`);
  }
  return rows.join('\n');
}

function evolutionCheck() {
  // The Quarrymen’s Dynamite held from the start: how often a master on Floors III to V deals its evolution (one in three by design).
  let masters = 0, dealt = 0;
  for (let seed = 1; seed <= 300; seed++) for (let act = 3; act <= 5; act++) {
    const run = Run.newRun({ seed, start: STARTS[seed % STARTS.length], flags: ARMS[0].flags });
    run.act = act; run.pos = 'r' + act + 'c' + (seed % 4); run.relics.push('silver_dagger');
    masters++;
    if (Run.economySpoils(run, 'boss').some(o => o.evolution)) dealt++;
  }
  return { masters, dealt };
}

function main() {
  const t0 = Date.now();
  const res = ARMS.map(arm => ({ arm, runs: simulate(arm) }));
  const S = res.map(({ arm, runs }) => Object.assign({ arm, runs }, summary(arm, runs)));
  const on = S[0], off = S[1];
  const evoCheck = evolutionCheck();
  const L = [];
  L.push('# Reward-generation simulations');
  L.push('');
  L.push('Written by `node tools/reward-sim.js` (deterministic; the revised relic catalog\'s section 11). What the relic screens');
  L.push('deal over whole descents, with the revised reward economy on (the base rules, every flag) and off (the base rules');
  L.push('with `rewardEconomy` named off), on the same seeds. The rules are in [REWARD_ECONOMY.md](REWARD_ECONOMY.md).');
  L.push('');
  L.push(`**The run.** ${DESCENTS} descents for each of the ${STARTS.length} expeditions in each arm (${DESCENTS * STARTS.length} a arm), Floors I to VI. Each floor's real map is walked by a seeded path and each room's relic screens are dealt by the run's own functions; every fight is won, no fight is played, and the Dig's finds (dug in a fight) and the events' own relic options are not dealt. The taking is a fixed policy and an upper bound: the first card of every relic choice, the relic card of an old-economy screen, and the cheapest relic at every trader or Antiquary.`);
  L.push('');
  L.push('## Headline');
  L.push('');
  L.push('| | Economy on | Economy off |');
  L.push('| --- | --- | --- |');
  const v = s => Object.values(s.violations).reduce((a, b) => a + b, 0);
  L.push(`| Relic cards dealt | ${on.offers.length} | ${off.offers.length} |`);
  L.push(`| Floor-limit violations (a rarity the floor's table holds at 0) | **${v(on)}** | ${v(off)} (the old odds; shown for comparison) |`);
  L.push(`| Relics taken a descent (policy upper bound) | ${(on.gotByFloor.reduce((a, b) => a + b, 0)).toFixed(1)} | ${(off.gotByFloor.reduce((a, b) => a + b, 0)).toFixed(1)} |`);
  L.push(`| Different relics among Floors I–II's cards | ${new Set(on.early.map(o => o.id)).size} of ${on.early.length} | ${new Set(off.early.map(o => o.id)).size} of ${off.early.length} |`);
  L.push(`| A card already dealt in the same descent | ${pct(on.offers.filter(o => o.repeat).length, on.offers.length)}% | ${pct(off.offers.filter(o => o.repeat).length, off.offers.length)}% |`);
  L.push(`| A card whose copy would change nothing, or closed to the expedition | ${on.offers.filter(o => o.nothing || o.closed).length} | ${off.offers.filter(o => o.nothing || o.closed).length} |`);
  L.push('');
  L.push('## Eligible pool by expedition and floor (economy on)');
  L.push('');
  L.push('Relics open to a draw on a fresh descent (`relicPool`: the expedition, `needs`, flags and `floorMin`): common / uncommon / rare / legendary, and how many are the expedition\'s own. The rare catalog relics open from Floor III (their `floorMin`); the table\'s hard limits then decide which rarities a floor deals.');
  L.push('');
  L.push(poolTable(ARMS[0]));
  L.push('');
  L.push('## Rarity frequencies against the tables (economy on)');
  L.push('');
  L.push('Each cell: the share of cards dealt, and in brackets the table\'s weight. The weights are per draw; a share differs where a rarity\'s pool is small (copies held fade it) or empty (it falls to an allowed rarity). A master on Floor III deals a legendary first while none has been offered (legendary pity, and the tables offer none before Floor III), so its legendary share there stands well above 5; once a legendary is taken every legendary chance is halved (`C.LEGEND_TAKEN`). The Burglars\' fence, a rare the relic names, is left out of the Antiquary\'s rows.');
  for (const [source, table, title] of [['relic win', 'ordinary', 'A relic win\'s choice of three (every second ordinary win)'], ['elite choice', 'elite', 'An elite\'s choice of three'], ['master choice', 'master', 'A master\'s choice of three'], ['antiquary', 'ordinary', 'The Antiquary\'s shelf'], ['curio', 'master', 'The curio (unknown encounters)'], ['quartermaster', null, 'The Quartermaster (the find\'s odds, held to the floor\'s limits)']]) {
    L.push('');
    L.push(`### ${title}`);
    L.push('');
    L.push(rarityTable(on.offers, source, table));
  }
  L.push('');
  L.push('## For comparison: the old screens (economy off)');
  for (const [source, title] of [['fight card', 'An ordinary victory\'s relic card'], ['elite card', 'An elite\'s relic card'], ['master card', 'A master\'s relic card'], ['trader', 'The trader\'s shelf (as displayed)']]) {
    L.push('');
    L.push(`### ${title}`);
    L.push('');
    L.push(rarityTable(off.offers, source, null));
  }
  L.push('');
  L.push('## Floor restrictions');
  L.push('');
  L.push(`Economy on: **${v(on)}** cards of a rarity the floor's table holds at 0 (a rarity a rule names, the fence's rare and the Patron’s Engraved Card’s, is left out: it is dealt as named). Economy off, measured against the same tables: ${Object.entries(off.violations).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}.`);
  L.push('');
  L.push('## Diversity and repeats');
  L.push('');
  const meanShare = s => (100 * s.perDescent.reduce((a, b) => a + b, 0) / s.perDescent.length).toFixed(1);
  L.push(`- Early diversity (Floors I and II, every descent together): economy on ${new Set(on.early.map(o => o.id)).size} different relics among ${on.early.length} cards; off ${new Set(off.early.map(o => o.id)).size} among ${off.early.length}.`);
  L.push(`- Within a descent, the share of its cards that are different relics: on ${meanShare(on)}%, off ${meanShare(off)}%.`);
  L.push(`- Repeated offers (a relic already dealt earlier in the same descent): on ${pct(on.offers.filter(o => o.repeat).length, on.offers.length)}%, off ${pct(off.offers.filter(o => o.repeat).length, off.offers.length)}%. A held relic may be dealt again by design (docs/STACKING.md); each copy held fades it by a fifth.`);
  L.push(`- Unusable relics dealt (a copy that would change nothing, \`relicAddsNothing\`, or a relic closed to the expedition by \`party\`, \`needs\` or its flag): on ${on.offers.filter(o => o.nothing || o.closed).length}, off ${off.offers.filter(o => o.nothing || o.closed).length}.`);
  L.push('');
  L.push('## The Antiquary\'s stock');
  L.push('');
  L.push(`- ${on.shelves.length} shelves; ${(on.shelfIds.length / Math.max(1, on.shelves.length)).toFixed(2)} relics a shelf (five, six from Floor IV, and the Burglars\' fence one more); ${on.shelfDup} shelves with a relic twice.`);
  L.push(`- Different rarities on a shelf: ${(on.shelfRar.reduce((a, b) => a + b, 0) / Math.max(1, on.shelfRar.length)).toFixed(2)} on average; ${new Set(on.shelfIds).size} different relics among ${on.shelfIds.length} on every shelf together.`);
  L.push(`- The old trader, for comparison: ${(off.shelfIds.length / Math.max(1, off.shelves.length)).toFixed(2)} relics displayed a visit (its stock shows three or four things of every kind).`);
  L.push('');
  L.push('## Relics taken per floor (policy upper bound)');
  L.push('');
  L.push('| | ' + ROMAN.map(r => `Floor ${r}`).join(' | ') + ' | Descent |');
  L.push('| --- |' + ROMAN.map(() => ' --- |').join('') + ' --- |');
  for (const s of S) L.push(`| ${s.arm.name} | ${s.gotByFloor.map(x => x.toFixed(2)).join(' | ')} | ${s.gotByFloor.reduce((a, b) => a + b, 0).toFixed(2)} |`);
  L.push('');
  L.push('## Faction relics (economy on)');
  L.push('');
  L.push(factionTable(ARMS[0], on.runs));
  L.push('');
  L.push('## Pity');
  L.push('');
  for (const s of S) {
    const w = s.pity.waits;
    L.push(`- ${s.arm.name}: pity owed (at ${C.PITY_RARE} cards below rare) and a rare dealt on ${s.pity.fired} screens; the most cards below rare counted at a screen ${s.pity.max}; on average ${(w.reduce((a, b) => a + b, 0) / Math.max(1, w.length)).toFixed(2)}.`);
  }
  L.push('- Under the economy pity is counted only by draws that could deal a rare and fires only where the floor allows one, so Floor I\'s draws neither count nor fire it.');
  L.push('');
  L.push('## Early action generation, strength and intelligence');
  L.push('');
  L.push('Descents whose Floors I and II dealt at least one relic of the kind (action generation: the catalog\'s batch F or `tempo`; strength: batch E or `elite`; intelligence: batch D, `intel` or `probe`). Every relic dealt is open to the expedition (`party`, `needs`), so each is compatible.');
  L.push('');
  L.push('| | Action generation | Strength | Intelligence | Action and strength or intelligence |');
  L.push('| --- | --- | --- | --- | --- |');
  for (const s of S) {
    const n = s.runs.length, both = s.runs.filter(r => r.offers.some(o => o.act <= 2 && isAction(o.id)) && r.offers.some(o => o.act <= 2 && (isStrength(o.id) || isIntel(o.id)))).length;
    L.push(`| ${s.arm.name} | ${pct(s.earlyOf(isAction), n)}% | ${pct(s.earlyOf(isStrength), n)}% | ${pct(s.earlyOf(isIntel), n)}% | ${pct(both, n)}% |`);
  }
  L.push('');
  L.push('## Evolutions');
  L.push('');
  L.push(`- The Quarrymen’s Dynamite held with no evolution: a master on Floors III to V dealt its evolution card on ${evoCheck.dealt} of ${evoCheck.masters} screens (${pct(evoCheck.dealt, evoCheck.masters)}%; one in three by design, by the descent's seed; under the economy it takes one of the master's three places and legendary pity never holds it back).`);
  L.push(`- In the simulated descents (the Quarrymen’s Dynamite taken by the policy): economy on ${on.evo.dealt} of ${on.evo.eligible} eligible masters, off ${off.evo.dealt} of ${off.evo.eligible}. Evolutions are never on an ordinary screen or a shelf.`);
  L.push('');
  L.push('## What this does not show');
  L.push('');
  L.push('It counts what is dealt, not what a player would take or how a descent would fare: whether the economy is fun or balanced needs play with the flag on. The taking policy is an upper bound, fights are not played (so nothing a fight earns is dealt), and the Dig\'s finds and the events\' own relic options are left out.');
  L.push('');
  fs.writeFileSync(OUT, L.join('\n'));
  console.log(`wrote ${path.relative(process.cwd(), OUT)} in ${((Date.now() - t0) / 1000).toFixed(1)}s; violations on ${v(on)}, off ${v(off)}`);
}

if (require.main === module) main();
module.exports = { descent, simulate, ARMS };
