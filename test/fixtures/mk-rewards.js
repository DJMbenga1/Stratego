/* Writes test/fixtures/rewards-classic.json: the relic draws of the reward screens (an ordinary fight's, an elite's, a
 * master's), the trader's stock and an event's room, for seeded descents of every expedition on Floors I to V, under
 * the classic rules with the first three standard flags (CLASSIC below; every flag is a base rule since 7 Dec 2026, so a
 * descent with no flags named would record the base rules). Taken once with the code as it stood before the revised reward economy (the flag
 * rewardEconomy, docs/REWARD_ECONOMY.md), so test/reward-economy.test.js can show that with the flag off every draw is
 * the one it was: the same cards, the same stock and the same run stream after them.
 * Taken again when the Spare Spool became a standard rule (7 Dec 2026): the Watch's pool holds it, so 18 of the Watch's
 * cases draw differently; with the standard rules switched off every case matched the first record exactly.
 * Taken again for the occult overhaul's flesh relics (Milestone 3, 8 Dec 2026): six relics with no flag joined every
 * pool; with them taken out every case matched the record before exactly.
 * Taken again for its Milestone 5 (8 Dec 2026): seven relics of the minds with no flag joined every pool; with them
 * taken out every case matched the record before exactly.
 * Taken again for the expedition audit (8 Dec 2026): four events joined the Dig's and the Kennel's rooms (the Fallen
 * Gallery, the Old Trench, the Whelping Box, the Rat-Pit), so 59 of their cases meet another event; with those events
 * taken out every case matched the record before exactly (the artefacts are never in a pool).
 * Taken again for the combo relics (9 Dec 2026, docs/COMBOS.md): the older action relics moved down a rarity and lost
 * their Floor III wait, and twelve relics were retired, so every case draws differently; with the old rarities, floors
 * and the retired relics put back every case matched the record before exactly (the combo relics and the action
 * weight are flags, off under the classic rules).
 * Taken again the same day when the owner brought six of the twelve back (the Shipping Office Articles, the Subscribers'
 * Book, the Sword-Cane and Inspector Hale's Reward join the classic pools; the Penny and the Notebook are catalog flags,
 * off there); with those six taken out the code is the code of the record before.
 * Taken again for the engine rework's phase 4 (10 Dec 2026, docs/ENGINE_REWORK.md section 9.6): twenty-six action relics
 * became tactics and four merged into them, so they left the classic pools and every case draws differently; with
 * those thirty put back in the catalog in their old order every case matched the record before exactly.
 * Taken again for the relic audit's part 5b (10 Dec 2026, docs/ENGINE_REWORK.md section 9.7): 145 relics were retired or
 * merged and the rest changed rarities, so they left the classic pools and every case draws differently; with the 286
 * put back as they were, in their old order, every case matched the record before exactly.
 * Taken again for the relic audit's part 5c (10 Dec 2026): seven new relics joined the pools, the last three commons
 * moved up (Soft Shoes and the Pincers to uncommon, the Dissection Notebook to rare), and Hale's Reward, the Notebook and
 * the Ordered Mind changed their tags (the Reward its floor); with all of it put back as it was every case matched the
 * record before exactly.
 * Run it again only to take a new baseline on purpose:  node test/fixtures/mk-rewards.js  */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const SEEDS = [3, 17, 29, 41, 57, 73, 89, 101];
// The rules the record was taken under: every flag off but the three made standard first (the Spare Spool's segments,
// Committal's word, the sanity rebalance), as the second record was.
const CLASSIC = ['classic', 'sanityRebalance', 'committalConsent', 'wireSegments'];
const ACTS = [1, 2, 3, 4, 5];

// One case: a fresh descent put on the floor, then each screen's draws in turn. The Quarrymen’s Dynamite is held on odd seeds, so a
// master may deal its evolution.
function play(Run, C, seed, start, act) {
  const run = Run.newRun({ seed: seed * 1000 + act, start, flags: CLASSIC });
  run.act = act; run.newFloor = false; run.pos = 'r' + act + 'c1';
  if (seed % 2) run.relics.push('silver_dagger');
  const out = {};
  const cards = list => (list || []).map(o => Object.assign({}, o));
  out.fight = cards(Run.battleRewardOptions(run, 'fight'));
  out.elite = cards(Run.battleRewardOptions(run, 'elite'));
  out.boss = cards(Run.battleRewardOptions(run, 'boss'));
  Run.openShop(run);
  out.shop = JSON.parse(JSON.stringify(run.pending));
  run.pending = null; run.screen = 'map';
  Run.openEvent(run);
  out.event = run.pending && run.pending.id;
  out.queue = JSON.parse(JSON.stringify(run.catalogQueue || []));
  out.find = Run.findDraw(run);
  out.rng = run.rngState;
  const relics = [];
  for (const k of ['fight', 'elite', 'boss']) for (const o of out[k]) if (o.kind === 'relic') relics.push(o.id || (o.choices || []).map(c => c.id).join('|'));
  for (const o of out.shop.relics || []) relics.push(o.id);
  return { relics, hash: crypto.createHash('sha1').update(JSON.stringify(out)).digest('hex') };
}

function record(root) {
  const js = root || path.join(__dirname, '..', '..', 'js');
  const C = require(path.join(js, 'content.js'));
  const Run = require(path.join(js, 'run.js'));
  const cases = [];
  for (const start of Object.keys(C.STARTS)) for (const seed of SEEDS) for (const act of ACTS) {
    const r = play(Run, C, seed, start, act);
    cases.push(Object.assign({ start, seed, act }, r));
  }
  return cases;
}

module.exports = { play, record, SEEDS, ACTS };

if (require.main === module) {
  const cases = record(process.argv[2]);
  const file = path.join(__dirname, 'rewards-classic.json');
  fs.writeFileSync(file, JSON.stringify({ taken: 'before the revised reward economy; again with the standard rules of 7 Dec 2026', cases }) + '\n');
  console.log(cases.length, 'cases written to', path.relative(process.cwd(), file));
}
