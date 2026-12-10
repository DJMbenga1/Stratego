'use strict';
/* The bot's reward choices (docs/ROGUELIKE.md 6 and 8, roguelike pass 4, the bot stage): the tag scorer (every relic
 * priced by its tags, rarity, Works with and Works against lines, the army's fit and the Standing Order it replaces,
 * with no hand values), the provisions by what they pay back, the short rollouts that price a piece or a shaping by
 * the lineup it would field against the host it meets in a probe fight (honest: the probes never read the run's own
 * dice and leave the run as it was), and the bot's use of them on the reward screens, the stair, the rest sites and
 * the trader; and the telemetry that reports them. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Players = require('../tools/playbot/players.js');
const { INFO } = Engine;

const fresh = (seed, start, act) => { const r = Run.newRun({ seed, start: start || 'grandarmy' }); r.act = act || 1; r.newFloor = false; return r; };
function withStubs(stubs, fn) {
  for (const [id, r] of Object.entries(stubs)) C.RELICS[id] = Object.assign({ name: id, icon: 'r_page', price: 1, text: 'x', links: { with: [], against: [] } }, r);
  try { return fn(); } finally { for (const id of Object.keys(stubs)) delete C.RELICS[id]; }
}
const bot = () => Players.makePlayer('smart', { samples: 1, depth: 1, width: 2 });

/* ---------- The tag scorer ---------- */
test('every relic is priced by the tag scorer, with no hand value and no stale entry', () => {
  for (const id of Object.keys(Players.RELIC_WORTH)) assert.ok(C.RELICS[id], `${id} is a relic of this build`);
  for (const [id, R] of Object.entries(C.RELICS)) {
    const v = Players.relicWorth(id);
    assert.ok(Number.isFinite(v) && v > 0, `${id} ${v}`);
    if (R.rarity !== 'provision') assert.equal(v, Players.tagWorth(id), id);
  }
  // Rarer is worth more on the same tags, a legendary most; more tags fit more builds but count a quarter each.
  withStubs({
    s_c: { rarity: 'common', tags: ['intel'] }, s_u: { rarity: 'uncommon', tags: ['intel'] }, s_r: { rarity: 'rare', tags: ['intel'] },
    s_l: { rarity: 'legendary', tags: ['intel'] }, s_many: { rarity: 'common', tags: ['intel', 'fort', 'trap'] },
  }, () => {
    const w = ['s_c', 's_u', 's_r', 's_l'].map(Players.tagWorth);
    for (let i = 1; i < w.length; i++) assert.ok(w[i] > w[i - 1], 'rarer is worth more');
    assert.ok(Players.tagWorth('s_many') > w[0] && Players.tagWorth('s_many') < w[1], 'extra tags add a little');
  });
});

test('a relic is worth more beside what its Works with line names, and less beside what it works against', () => {
  // The Cannon-Bronze Star works against the Grand Army's formation and the Netmender’s Pincers.
  const dig = fresh(3, 'dig'), ga = fresh(3, 'grandarmy');
  dig.relics = []; ga.relics = [];
  assert.ok(Players.relicWorth('iron_resolve', ga) < Players.relicWorth('iron_resolve', dig) - 1);
  assert.ok(Players.relicWorth('iron_resolve', Object.assign({}, dig, { relics: ['pincer'] })) < Players.relicWorth('iron_resolve', dig) - 1);
  // Captured Orders works with the Silver Dagger (half a point), and shares its intel tag with the Gamekeeper’s Tripwire
  // (half a point): a point more beside both. (The Last Telegram, which was both, merged into it in the audit's part 5b.)
  const co = Players.relicWorth('captured_orders', dig);
  assert.equal(Players.relicWorth('captured_orders', Object.assign({}, dig, { relics: ['silver_dagger'] })), co + 0.5);
  assert.equal(Players.relicWorth('captured_orders', Object.assign({}, dig, { relics: ['silver_dagger', 'tripwire'] })), co + 1);
  // Links count what you have: an expedition, an ability on a piece, a kind only when you field two of it.
  assert.equal(Players.linkHeld(dig, 'p:dig'), 1);
  assert.equal(Players.linkHeld(dig, 'p:kennel'), 0);
  const u = dig.army.find(x => INFO[x.type].mover);
  const taught = Object.assign({}, dig, { army: dig.army.map(x => x === u ? Object.assign({}, x, { quirks: ['wary'] }) : x) });
  assert.equal(Players.linkHeld(taught, 'q:wary'), 1);
  assert.equal(Players.linkHeld(dig, 'u:sapper'), dig.army.filter(x => x.type === 'sapper').length);
  // The army's fit: Prodding Rod with no 3 to prod with is worth 3 less.
  const noSappers = Object.assign({}, dig, { army: dig.army.filter(x => x.type !== 'sapper') });
  assert.ok(Players.relicWorth('prodding_rod', noSappers) <= Players.relicWorth('prodding_rod', dig) - 3);
});

test('a Standing Order is worth only what it adds over the one it replaces', () => {
  withStubs({ o_a: { rarity: 'uncommon', tags: ['tempo'], order: true }, o_b: { rarity: 'common', tags: ['intel'], order: true } }, () => {
    const run = fresh(5, 'dig');
    run.relics = [];
    const alone = Players.relicWorth('o_b', run);
    run.relics = ['o_a'];
    assert.equal(Players.relicWorth('o_b', run), alone - Players.relicWorth('o_a', Object.assign({}, run, { relics: [] })));
    assert.ok(Players.relicWorth('o_b', run) < 0, 'a weaker order is not worth swapping in');
  });
});

test('the provisions are priced by what they pay back', () => {
  const run = fresh(6, 'grandarmy', 1);
  const at = (act, f) => { run.act = act; return f(); };
  assert.ok(at(1, () => Players.provisionWorth('funds', run)) > at(4, () => Players.provisionWorth('funds', run)), 'the Quarterly Draft pays less the later it is bought');
  run.act = 3;
  run.sanity = run.maxSanity;
  const calm = Players.provisionWorth('laudanum', run);
  run.sanity = Math.round(run.maxSanity * 0.4);
  assert.ok(Players.provisionWorth('laudanum', run) > calm, 'Laudanum is worth more to a shaken expedition');
  run.relics = run.relics.concat(['torn_page']);
  assert.equal(Players.provisionWorth('smelling_salts', run), 0, 'Salts are worthless beside the Leaf');
  assert.ok(Players.provisionWorth('witch_bottle', run) > Players.provisionWorth('athame', run));
});

/* ---------- The rollouts ---------- */
test('a probe prices the best lineup on a copy, never reads the run’s dice, and leaves the run as it was', () => {
  const run = fresh(7, 'grandarmy', 2);
  const before = JSON.stringify(run);
  const v = Players.probeWorth(run, {});
  assert.ok(Number.isFinite(v));
  assert.equal(JSON.stringify(run), before, 'the run is untouched');
  assert.equal(Players.probeWorth(run, {}), v, 'the same twice');
  // The run's own stream does not move the price: the probes take fixed seeds by floor.
  const other = JSON.parse(before);
  other.rngState = (other.rngState ^ 0x5bd1e995) >>> 0;
  assert.equal(Players.probeWorth(other, {}), v);
  // It reads no weight or budget (as the bot's fielding never does).
  const keep = { s: Run.unitStrength, b: Run.hostBudget };
  Run.unitStrength = () => { throw new Error('read a weight'); };
  Run.hostBudget = () => { throw new Error('read a budget'); };
  try { assert.equal(Players.probeWorth(run, {}), v); } finally { Run.unitStrength = keep.s; Run.hostBudget = keep.b; }
});

test('a rollout prices a piece or a shaping by the lineup it makes; a stronger piece keeps its gain against a fixed host', () => {
  const run = fresh(8, 'grandarmy', 2);
  const base = Players.probeWorth(run, {});
  const fielded = run.army.find(u => u.type === 'major');
  // A lesson adds to a fielded piece and brings no stronger host: worth more than nothing, the uncommon one more.
  const t1 = Players.rolloutGain(run, { kind: 'teach', uid: fielded.uid, q: 'steady' }, {}, base);
  const t2 = Players.rolloutGain(run, { kind: 'teach', uid: fielded.uid, q: 'rally' }, {}, base);
  assert.ok(t1 > 0 && t2 > t1, `${t1} ${t2}`);
  // A piece's price is its lineup gain plus a reserve's worth; it is never the piece's worth alone.
  const cap = Players.rolloutGain(run, { kind: 'unit', type: 'captain', quirks: [] }, {}, base);
  assert.ok(cap >= Players.FIELD_WORTH.captain, 'the recruit can fill a vacant place without strengthening the host');
  // A choice that cannot be made is worth nothing to take.
  assert.equal(Players.rolloutGain(run, { kind: 'teach', uid: 'nobody', q: 'steady' }, {}, base), -Infinity);
  // The copy is made, not the run.
  assert.ok(run.army.find(u => u.uid === fielded.uid).quirks.indexOf('rally') < 0);
});

/* ---------- The bot's choices ---------- */
test('the bot weighs every card and choice on one scale, logs the prices, and takes silver when nothing is worth it', () => {
  const run = fresh(9, 'grandarmy', 2);
  const maj = run.army.find(u => u.type === 'major');
  run.screen = 'reward';
  run.pending = { options: [
    { kind: 'unit', type: 'runner', quirks: [], lane: 'recruit' },
    { kind: 'relic', id: 'prodding_rod', lane: 'relic' },
    { kind: 'teach', uid: maj.uid, choices: [{ q: 'steady' }, { q: 'rally' }], lane: 'drill' },
  ] };
  const log = {};
  const pick = bot().choices.reward(run, () => 0.5, log);
  assert.ok(log.worth && log.worth.cards.length === 3 && Array.isArray(log.worth.cards[2]), 'the prices are logged, a card with choices as a list');
  const flat = [log.worth.cards[0], log.worth.cards[1]].concat(log.worth.cards[2]);
  const best = Math.max(...flat);
  const got = typeof pick === 'object' && pick ? log.worth.cards[pick.i][pick.sub] : log.worth.cards[pick];
  assert.equal(got, best, 'it takes the dearest');
  // A screen of things worth less than the silver: it takes the silver.
  const poor = fresh(10, 'grandarmy', 6);
  poor.army = poor.army.filter(u => u.type !== 'sapper');
  poor.screen = 'reward';
  poor.pending = { options: [{ kind: 'relic', id: 'prodding_rod', lane: 'relic' }] };
  assert.equal(bot().choices.reward(poor, () => 0.5, {}), null);
});

test('the bot takes a legendary when one is dealt, and passes a weaker Standing Order', () => {
  withStubs({ s_leg: { rarity: 'legendary', tags: ['tempo', 'elite'] }, o_a: { rarity: 'rare', tags: ['elite'], order: true }, o_b: { rarity: 'common', tags: ['probe'], order: true } }, () => {
    const run = fresh(11, 'dig', 3);
    while (run.army.length < Run.fieldCap(run)) Run.addUnit(run, 'major');
    run.screen = 'reward';
    run.pending = { boss: true, options: [{ kind: 'relic', id: 'lantern', lane: 'relic' }, { kind: 'unit', type: 'runner', quirks: [], lane: 'recruit' }, { kind: 'relic', id: 's_leg', lane: 'relic' }] };
    assert.equal(bot().choices.reward(run, () => 0.5, {}), 2);
    const ord = fresh(12, 'dig', 3);
    Run.addUnit(ord, 'seer');
    ord.relics = ord.relics.concat(['o_a']);
    ord.screen = 'reward';
    ord.pending = { options: [{ kind: 'relic', id: 'o_b', lane: 'relic' }, { kind: 'relic', id: 'lantern', lane: 'relic' }] };
    assert.equal(bot().choices.reward(ord, () => 0.5, {}), 1);
  });
});

test('at a rest site the bot rests when shaken and otherwise trains or studies by rollout; at the trader it may hire the tutor', () => {
  const acts = {};
  for (let seed = 20; seed < 32; seed++) {
    const run = fresh(seed, ['grandarmy', 'dig', 'kennel', 'order'][seed % 4], 1 + seed % 5);
    run.screen = 'camp'; run.pending = {};
    if (seed % 6 === 0) run.sanity = Math.round(run.maxSanity * 0.5);
    const log = {};
    bot().choices.camp(run, () => 0.5, log);
    assert.equal(run.screen, 'map', 'the night ends');
    // Retrain and Drill are beside the night (Drill: free, once a night, every expedition with a tactic).
    const night = (log.camp || []).filter(c => c.act !== 'retrain' && c.act !== 'drill');
    assert.equal(night.length, 1);
    assert.equal((log.camp || []).filter(c => c.act === 'drill').length, run.tactics.length ? 1 : 0, 'a tactic drilled');
    if (seed % 6 === 0) assert.equal(night[0].act, 'rest', 'shaken: rest');
    acts[night[0].act] = (acts[night[0].act] || 0) + 1;
  }
  assert.ok((acts.train || 0) + (acts.study || 0) > 0, JSON.stringify(acts));
  // The trader: with silver and nothing else worth buying, a lesson worth more than its price is bought.
  const sh = fresh(40, 'grandarmy', 2);
  Run.openShop(sh);
  sh.pending.sold = sh.pending.units.map((o, k) => 'unit' + k).concat(sh.pending.relics.map((o, k) => 'relic' + k), (sh.pending.provisions || []).map((o, k) => 'provision' + k));
  sh.silver = 500;
  const log = {};
  bot().choices.shop(sh, () => 0.5, log);
  assert.equal(sh.screen, 'map');
  assert.ok((log.services || []).every(x => x.what === 'teach' || x.what === 'promote'));
  assert.ok(sh.silver <= 500);
});

test('the stair takes the best pieces and lessons by rollout while one adds anything', () => {
  const st = fresh(41, 'grandarmy', 1);
  st.screen = 'reward'; st.pending = { options: [], boss: true };
  Run.chooseReward(st, null);
  assert.equal(st.screen, 'map', 'pass 5.5: no free pieces come down the stair'); Run.openStair(st);   // an old save's stair still works
  assert.equal(st.screen, 'stair');
  const log = {};
  bot().choices.stair(st, () => 0.5, log);
  assert.equal(st.screen, 'map');
  assert.ok((log.stair || []).length >= 1 && log.stair.length <= 2);
});

/* ---------- Telemetry ---------- */
test('analyze reports reward cards by kind and lane, flags the obvious and the ignored, and the deep descents’ draw', () => {
  const A = require('../tools/playbot/analyze.js');
  const offer = (pick) => ({ screen: 'reward', floor: 1, cards: [{ kind: 'unit', lane: 'recruit' }, { kind: 'relic', id: 'pincer', rarity: 'common', lane: 'relic' }, { kind: 'teach', lane: 'drill' }], pick });
  const runs = [{ party: 'dig', result: { won: true, floor: 6 }, fights: [], offers: Array.from({ length: 12 }, (_, i) => offer(i < 11 ? [1] : [])), services: [{ floor: 1, what: 'teach' }] }];
  const lines = [];
  const log = console.log;
  console.log = (...a) => lines.push(a.join(' '));
  try { A.kindRates(runs); A.draws(runs); } finally { console.log = log; }
  const out = lines.join('\n');
  assert.match(out, /relic 11\/12 \(92%\) OBVIOUS/);
  assert.match(out, /teach 0\/12 \(0%\) IGNORED/);
  assert.match(out, /by lane \(12\): .*recruit 0\/12/);
  assert.match(out, /silver 1\/12/);
  assert.match(out, /the trader's services: teach 1/);
  assert.match(out, /reached Floor V or won \(1\): relics taken 11\.0/);
});

/* ---------- The draw's weights tuned in this stage ---------- */
test('a Drill card names a piece of your last lineup three times as often as one on the bench, and offers Teach most', () => {
  let fielded = 0, all = 0;
  const kinds = {};
  for (let seed = 1; seed <= 300; seed++) {
    const run = fresh(seed, ['grandarmy', 'dig', 'kennel', 'order'][seed % 4], 1 + seed % 5);
    run.lineup = run.army.filter((u, i) => i % 2 === 0).map(u => u.uid);
    const o = Run.drillOffer(run);
    if (!o || o.kind === 'refit') continue;
    kinds[o.kind] = (kinds[o.kind] || 0) + 1;
    if (o.kind === 'retrain') continue;
    all++;
    if (run.lineup.indexOf(o.uid) >= 0) fielded++;
  }
  // About half the roster is in the lineup: at weight 3 about three in four cards name one of it.
  assert.ok(fielded / all > 0.62 && fielded / all < 0.88, `${fielded}/${all}`);
  assert.ok(kinds.teach > kinds.promote && kinds.promote > kinds.retrain, JSON.stringify(kinds));
  assert.deepEqual(C.DRILL_WEIGHTS, { teach: 5, promote: 3, retrain: 1 });
  assert.equal(C.DRILL_FIELDED, 3);
  // With no lineup locked yet (a new descent), every piece alike.
  const run = fresh(3, 'grandarmy', 1);
  assert.equal(run.lineup, undefined);
  assert.ok(Run.drillOffer(run));
});
