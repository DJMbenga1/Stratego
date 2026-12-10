'use strict';
/* Reward choices (docs/ROGUELIKE.md 6, roguelike pass 4, the lanes stage): the three lanes of a won fight, Take
 * silver by floor, the elite's and the master's screens (none on Floor VI), relicDraw's rarity odds and its fall
 * back through empty tiers, Teach (tiers 1-2), callings and Retrain (docs/VARIETY.md 13), camp Study and Retrain,
 * the trader's tutor, the stair's choice, saves, the interface's keys and texts, and the bot's use of them. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

// A descent of the base game (every flag a standard rule), or with the flags given: ['classic'] for the classic rules,
// whose victory screen holds a relic card (the base game's reward economy deals the elite's and the master's relics on
// a screen of their own after it: test/reward-economy.test.js).
const fresh = (seed, start, act, flags) => { const r = Run.newRun({ seed, start: start || 'grandarmy', flags }); r.act = act || 1; r.newFloor = false; return r; };
const rarity = id => C.RELICS[id].rarity;
const tier = q => C.QUIRKS[q].tier || 1;
// Stub relics for the tiers that hold few or none yet (passes 5-7 add them); removed after each use.
function withStubs(stubs, fn) {
  for (const [id, r] of Object.entries(stubs)) C.RELICS[id] = Object.assign({ name: id, icon: 'r_page', price: 1, text: 'x' }, r);
  try { return fn(); } finally { for (const id of Object.keys(stubs)) delete C.RELICS[id]; }
}
// A won fight of the kind given, ended by hand.
function winFight(run, kind) {
  if (kind === 'boss') { run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); }
  else { run.map.rows[0][0].kind = kind || 'fight'; Run.enterNode(run, run.map.rows[0][0].id); }
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  return Run.endFight(run);
}

/* ---------- The screens ---------- */
test('each victory draft offers three distinct recruits and one training alternative', () => {
  const parties = Object.keys(C.STARTS).filter(id => id !== 'library');
  for (let seed = 1; seed <= 200; seed++) for (const kind of ['fight', 'elite', 'boss']) {
    const run = fresh(seed, parties[seed % parties.length], 1 + seed % 6);
    const opts = Run.rewardOptions(run, kind);
    assert.deepEqual(opts.map(o => o.lane), ['recruit', 'recruit', 'recruit', 'drill']);
    assert.equal(new Set(opts.slice(0, 3).map(o => o.type)).size, 3);
    assert.ok(opts.slice(0, 3).every(o => o.quirks.every(q => C.QUIRKS[q].fits(o.type))));
    if (kind === 'boss') assert.ok(['rare', 'legendary'].includes(opts[1].rarity));
    if (kind === 'elite') assert.notEqual(opts[1].rarity, 'common');
  }
});

test('later drafts lean into abilities and specialist rarity across printed ranks', () => {
  const quality = act => {
    const ranks = new Set();
    let gifted = 0;
    for (let seed = 1; seed <= 160; seed++) for (const card of Run.rewardOptions(fresh(seed * 13, 'grandarmy', act), 'fight').slice(0, 3)) {
      if (card.quirks.length >= 2) gifted++;
      if (['rare', 'legendary'].includes(card.rarity)) ranks.add(INFO[card.type].rank);
    }
    return { gifted, ranks };
  };
  const early = quality(1), late = quality(6);
  assert.ok(late.gifted > early.gifted * 2);
  assert.ok(late.ranks.has(2));
  assert.ok(late.ranks.size > 3);
});

test('winning opens one mixed choice; a recruit closes it after reload (the classic rules; the base game\'s relic choice follows it)', () => {
  const run = fresh(4, 'works', 1, ['classic']); run.parts = 5;
  winFight(run, 'elite');
  const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
  const before = saved.army.length, held = saved.relics.length;
  const options = saved.pending.options;
  assert.ok(saved.pending.mixedReward);
  assert.deepEqual(options, run.pending.options);
  assert.deepEqual(options.map(o => o.kind), ['unit', 'relic', 'refit']);
  assert.equal(Run.chooseReward(saved, 50), null);
  assert.equal(saved.pending.options, options);
  assert.ok(Run.chooseReward(saved, 0));
  assert.equal(saved.army.length, before + 1);
  assert.equal(saved.relics.length, held);
  assert.equal(saved.screen, 'map');
  assert.equal(Run.chooseReward(saved, 0), null);
  // The base game: the same screen develops the army alone, and survives a reload; a recruit taken, the elite's
  // relic choice comes (kept through a reload too), and taking a relic closes it.
  const base = fresh(4, 'works', 1); base.parts = 5;
  winFight(base, 'elite');
  const back = Run.sanitize(JSON.parse(JSON.stringify(base)));
  assert.ok(back.pending.mixedReward);
  assert.deepEqual(back.pending.options, base.pending.options);
  assert.deepEqual(back.pending.options.map(o => o.kind), ['unit', 'refit', 'unit']);
  assert.equal(Run.chooseReward(back, 50), null);
  const n = back.army.length, relics = back.relics.length;
  assert.ok(Run.chooseReward(back, 0));
  assert.equal(back.army.length, n + 1);
  assert.ok(back.screen === 'reward' && back.pending.victorySpoils, 'the relic choice follows');
  const spoils = back.pending.options.map(o => o.id);
  // Three relics (the elite's two tactics came at once, docs/ENGINE_REWORK.md 7.2).
  assert.equal(spoils.length, 3);
  const again = Run.sanitize(JSON.parse(JSON.stringify(back)));
  assert.deepEqual(again.pending.options.map(o => o.id), spoils);
  assert.ok(Run.chooseReward(again, 0));
  assert.equal(again.relics.length, relics + 1);
  assert.equal(again.screen, 'map');
  assert.equal(Run.chooseReward(again, 0), null);
});

test('selecting the upgrade advances a non-final master once', () => {
  // The classic rules: the upgrade taken, the descent goes down.
  const run = fresh(4, 'grandarmy', 1, ['classic']);
  winFight(run, 'boss');
  const n = run.army.length, held = run.relics.length;
  const drill = run.pending.options.findIndex(o => o.lane === 'drill');
  assert.ok(Run.chooseReward(run, drill, 0));
  assert.equal(run.army.length, n);
  assert.equal(run.relics.length, held);
  assert.equal(run.act, 2);
  assert.equal(Run.chooseReward(run, null), null);
  // The base game: the upgrade taken, the master's relic choice comes first; once it is taken the descent goes down.
  const base = fresh(4, 'grandarmy', 1);
  winFight(base, 'boss');
  const m = base.army.length, had = base.relics.length;
  const up = base.pending.options.findIndex(o => o.lane === 'drill');
  assert.ok(Run.chooseReward(base, up, 0));
  assert.equal(base.army.length, m);
  assert.equal(base.relics.length, had);
  assert.equal(base.act, 1, 'not yet: the relic choice waits');
  assert.ok(base.pending.victorySpoils && base.pending.boss);
  assert.ok(Run.chooseReward(base, 0));
  assert.equal(base.relics.length, had + 1);
  assert.equal(base.act, 2);
  assert.equal(Run.chooseReward(base, null), null);
});

test('mixed rewards always have three cards and a single recruit, relic and upgrade when available', () => {
  // The classic rules: a recruit, a relic and an upgrade.
  for (const start of Object.keys(C.STARTS).filter(id => id !== 'library')) {
    for (const kind of ['fight', 'elite', 'boss']) {
      for (let act = 1; act <= 6; act++) {
        const run = fresh(10 + act, start, act, ['classic']);
        const cards = Run.battleRewardOptions(run, kind);
        assert.deepEqual(cards.map(o => o.lane), ['recruit', 'relic', 'drill']);
      }
    }
  }
  // The base game (the reward economy): three cards, a recruit, an upgrade and a second recruit, for every
  // expedition; the elite's and the master's three relics come on their own screen after it, an ordinary fight's none.
  for (const start of Object.keys(C.STARTS)) {
    for (const kind of ['fight', 'elite', 'boss']) {
      for (let act = 1; act <= 6; act++) {
        const run = fresh(10 + act, start, act);
        const cards = Run.battleRewardOptions(run, kind);
        assert.deepEqual(cards.map(o => o.lane), ['recruit', 'drill', 'recruit'], `${start} ${kind} Floor ${act}`);
        if (kind === 'fight') assert.equal(Run.economySpoils(run, kind).length, 0);
        else if (kind === 'elite' || act <= 5) assert.equal(Run.economySpoils(run, kind).length, 3, `${start} ${kind} Floor ${act}`);
      }
    }
  }
});

test('Take silver pays 10, 15 or 20 by floor and leaves the screen', () => {
  for (const [act, n] of [[1, 10], [2, 10], [3, 15], [4, 15], [5, 20], [6, 20]]) {
    const run = fresh(act, 'grandarmy', act);
    run.screen = 'reward'; run.pending = { options: Run.rewardOptions(run, 'fight') };
    const before = run.silver;
    assert.equal(Run.takeSilver(run), n);
    assert.match(Run.chooseReward(run, null), new RegExp(`${n} silver`));
    assert.equal(run.silver, before + n);
    assert.equal(run.screen, 'map');
  }
});

test('ordinary and elite victories each offer one relic, with enhanced elite rarity (the classic rules)', () => {
  // The base game's elite deals three relics by the ordinary table, an ordinary fight none (test/reward-economy.test.js).
  let ordinary = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const run = fresh(seed, 'grandarmy', 1 + seed % 5, ['classic']);
    ordinary += Run.victorySpoils(run, 'fight').length;
    const [relic] = Run.victorySpoils(run, 'elite');
    assert.notEqual(rarity(relic.id), 'common');
  }
  assert.equal(ordinary, 400);
});

test('a master of Floors I–V offers one rare or legendary relic', () => {
  withStubs({ __leg_a: { rarity: 'legendary' }, __leg_b: { rarity: 'legendary' } }, () => {
    const legs = {};
    for (let act = 1; act <= 5; act++) {
      legs[act] = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const run = fresh(seed * 7 + act, 'grandarmy', act);
        // (Pass 4's draw stage: a legendary already offered, so Floor III's legendary pity stays out of the odds.)
        run.legendsOffered = ['__seen'];
        const opts = Run.victorySpoils(run, 'boss');
        assert.equal(opts.length, 1);
        assert.ok(['rare', 'legendary'].indexOf(rarity(opts[0].id)) >= 0, `card 3: ${opts[0].id}`);
        assert.ok(opts.filter(o => o.kind === 'relic' && rarity(o.id) === 'legendary').length <= 1, 'one legendary on a screen at most');
        if (rarity(opts[0].id) === 'legendary') legs[act]++;
      }
    }
    assert.equal(legs[1], 0, 'none on Floor I');
    for (const [act, p] of [[2, 0.25], [3, 0.35], [5, 0.45]]) assert.ok(Math.abs(legs[act] / 300 - p) < 0.09, `Floor ${act}: ${legs[act]} of 300`);
  });
});

test('relicDraw falls back through empty tiers: down first, then up, then nothing', () => {
  // Stacking (docs/STACKING.md 4.2): a relic held may be offered again, so a tier is empty only when nothing in it
  // may be offered at all. The test takes tiers out of the game to empty them.
  const gone = {};
  const take = pred => { for (const [id, r] of Object.entries(C.RELICS)) if (pred(r)) { gone[id] = r; delete C.RELICS[id]; } };
  try {
    const run = fresh(3, 'grandarmy', 2);
    take(r => r.rarity === 'legendary');
    assert.equal(rarity(Run.relicDraw(run, 'master3', { rarity: 'legendary' })), 'rare', 'no legendary: a legendary card falls to a rare');
    take(r => r.rarity === 'rare');
    assert.equal(rarity(Run.relicDraw(run, 'master3', { rarity: 'legendary' })), 'uncommon', 'no rare either: down to uncommon');
    take(r => r.rarity === 'common');
    assert.equal(rarity(Run.relicDraw(run, 'lane', { rarity: 'common' })), 'uncommon', 'no common: a common card goes up to uncommon');
    take(r => r.rarity !== 'start' && r.rarity !== 'provision');
    assert.equal(Run.relicDraw(run, 'lane'), null, 'nothing left');
    const opts = Run.rewardOptions(run, 'fight');
    assert.equal(opts.filter(o => o.kind === 'unit').length, 3, 'the draft is independent of relic availability');
  } finally { Object.assign(C.RELICS, gone); }
  // Every relic held: still offered (each a fifth less often a copy).
  const full = fresh(3, 'grandarmy', 2);
  full.relics = full.relics.concat(Run.relicPool(full));
  assert.ok(Run.relicDraw(full, 'lane'), 'a held relic may come again');
  // A stub legendary is drawn when asked for, and never twice on one screen.
  withStubs({ __leg_x: { rarity: 'legendary' } }, () => {
    const r = fresh(5, 'grandarmy', 3);
    const realLegs = Object.keys(C.RELICS).filter(id => rarity(id) === 'legendary' && id !== '__leg_x');
    r.legendsRound = realLegs.slice();   // the real legendaries offered this round, so the stub is the one left to draw
    assert.equal(Run.relicDraw(r, 'master3', { rarity: 'legendary' }), '__leg_x');
    assert.notEqual(rarity(Run.relicDraw(r, 'master3', { rarity: 'legendary', not: ['__leg_x'] }) || 'pallid_mask'), 'legendary');
  });
});

test('the rarity odds of the Relic lane follow the table by floor', () => {
  const count = act => { const n = {}; for (let s = 1; s <= 600; s++) { const r = fresh(s, 'grandarmy', act); const id = Run.relicDraw(r, 'lane'); n[rarity(id)] = (n[rarity(id)] || 0) + 1; } return n; };
  const one = count(1), five = count(5);
  // No commons since the relic audit: Floor I deals uncommons alone; deeper floors deal fewer of them.
  assert.ok(!one.common && !five.common, 'no commons');
  assert.ok(one.uncommon / 600 > 0.95, JSON.stringify(one));
  assert.ok(!one.legendary);
  assert.ok(five.uncommon / 600 < one.uncommon / 600 - 0.12, JSON.stringify(five));
});

test('the Floor VI master gives no screen: the descent is won, and the score screen counts your rules', () => {
  const run = fresh(8, 'grandarmy', 6);
  run.stats.fired = { tripwire: 2 };
  winFight(run, 'boss');
  assert.equal(run.screen, 'over');
  assert.equal(run.over.won, true);
  assert.equal(run.pending, null);
  assert.ok(run.stats.fired.tripwire >= 2);
  // A master below Floor VI still gives its screen.
  const r5 = fresh(8, 'grandarmy', 5);
  winFight(r5, 'boss');
  assert.equal(r5.screen, 'reward');
  assert.equal(r5.pending.boss, true);
});

/* ---------- Teach ---------- */
test('Teach: two different abilities of tiers 1-2 that fit, one taken for good; no count limits it', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const run = fresh(seed, 'grandarmy', 2);
    const o = Run.teachOffer(run);
    assert.ok(o);
    const u = run.army.find(x => x.uid === o.uid);
    const qs = o.choices.map(c => c.q);
    assert.equal(new Set(qs).size, qs.length);
    for (const q of qs) { assert.ok(tier(q) <= 2); assert.ok(C.QUIRKS[q].fits(u.type)); }
  }
  const run = fresh(2, 'grandarmy', 2);
  const six = Run.addUnit(run, 'captain');
  six.quirks = ['steady', 'wary'];
  assert.equal(Run.teachWhy(run, six), null, 'no limit: a 6 with two may learn a third');
  six.quirks = ['steady'];
  const qs = Run.teachChoices(run, six);
  assert.equal(qs.length, 2, 'a 6 with one ability still has two to choose from');
  run.screen = 'reward'; run.pending = { options: [{ kind: 'teach', uid: six.uid, choices: qs.map(q => ({ q })), lane: 'drill' }] };
  assert.ok(Run.chooseReward(run, 0, 1));
  assert.deepEqual(six.quirks, ['steady', qs[1]]);
  // A rare ability is never taught, whatever a card says.
  const r2 = fresh(3, 'grandarmy', 2), maj = r2.army.find(x => x.type === 'major');
  r2.screen = 'reward'; r2.pending = { options: [{ kind: 'teach', uid: maj.uid, choices: [{ q: 'slayer' }] }] };
  assert.match(Run.offerWhy(r2, r2.pending.options[0], 0), /common and uncommon/);
  assert.equal(Run.chooseReward(r2, 0, 0), null);
  assert.deepEqual(maj.quirks, []);
});

/* ---------- Callings and Retrain (docs/VARIETY.md 13) ---------- */
test('callings: a 1 rises to either 2, a runner to a 3, within its kind; a track never takes one', () => {
  const ga = fresh(1, 'grandarmy', 2);
  const one = ga.army.find(x => x.type === 'assassin'), run2 = ga.army.find(x => x.type === 'runner');
  assert.deepEqual(Run.callingsOf(one, ga), ['runner', 'seer']);
  assert.deepEqual(Run.callingsOf(run2, ga), ['sapper']);
  assert.deepEqual(Run.callingsOf(one), [], 'without the run, only the line of rank (a track)');
  assert.ok(Run.promote(ga, one.uid, false, 'seer'));
  assert.equal(one.type, 'seer');
  assert.equal(one.trackSteps || 0, 0, 'a chosen calling weighs in full');
  assert.equal(Run.promote(ga, run2.uid, true), null, 'a field promotion leaves a runner a runner');
  // The Dig's Rat (an animal 1) may become a Terrier or a Jackdaw (animals); its Terrier never an Antiquarian.
  const dig = fresh(1, 'dig', 2);
  assert.deepEqual(Run.callingsOf(dig.army.find(x => x.type === 'assassin'), dig), ['runner', 'seer']);
  const terrier = dig.army.find(x => x.type === 'runner');
  assert.deepEqual(Run.callingsOf(terrier, dig), []);
  assert.match(Run.promoteWhy(terrier, dig), /animal stays one/);
  // The Kennel's Mad Dog (an animal 1) may become a Terrier and not a Canary; the Works' Shotfirer (a person)
  // may become neither machine.
  const kennel = fresh(1, 'kennel', 2);
  assert.deepEqual(Run.callingsOf(kennel.army.find(x => x.type === 'martyr'), kennel), ['runner']);
  const works = fresh(1, 'works', 2);
  assert.deepEqual(Run.callingsOf(Run.addUnit(works, 'martyr'), works), []);
  // The Drill card's promotion asks which calling, one button each.
  const r = fresh(9, 'grandarmy', 2), a = Run.addUnit(r, 'martyr');
  r.screen = 'reward'; r.pending = { options: [{ kind: 'promote', uid: a.uid, choices: [{ to: 'runner' }, { to: 'seer' }], lane: 'drill' }] };
  assert.match(Run.chooseReward(r, 0, 0), /now a/);
  assert.equal(a.type, 'runner');
});

test('Retrain: sideways within a rank, keeping its abilities (none holds it back); animals and machines stay their kind', () => {
  const run = fresh(5, 'grandarmy', 2);
  const seer = Run.addUnit(run, 'seer');
  seer.quirks = ['wary'];
  assert.equal(Run.retrainWhy(run, seer), null);
  assert.ok(Run.retrain(run, seer.uid));
  assert.equal(seer.type, 'runner');
  assert.deepEqual(seer.quirks, ['wary']);
  const s2 = Run.addUnit(run, 'seer');
  s2.quirks = ['fleet'];
  assert.equal(Run.retrainWhy(run, s2), null, 'a Fleet seer may become a runner');
  assert.match(Run.retrainWhy(run, run.army.find(x => x.type === 'major')), /Only a 2 or a 1/);
  const kennel = fresh(5, 'kennel', 2);
  assert.match(Run.retrainWhy(kennel, kennel.army.find(x => x.type === 'runner')), /animal stays one/, 'a Terrier never becomes a Canary');
  const works = fresh(5, 'works', 2);
  assert.match(Run.retrainWhy(works, works.army.find(x => x.type === 'assassin')), /machine stays one/);
  assert.equal(Run.retrainWhy(works, works.army.find(x => x.type === 'runner')), null, 'a Tin Runner may become an Automaton');
});

/* ---------- Camp ---------- */
test('camp: Study teaches one of two stable choices and ends the night; Retrain costs 4 sanity once and does not', () => {
  const run = fresh(6, 'grandarmy', 2);
  run.screen = 'camp'; run.pending = { used: false };
  const maj = run.army.find(x => x.type === 'major');
  const qs = Run.studyChoices(run, maj.uid);
  assert.equal(qs.length, 2);
  assert.deepEqual(Run.studyChoices(run, maj.uid), qs, 'asking again shows the same two');
  // Retrain first: the night stays.
  const sanity = run.sanity, seer = Run.addUnit(run, 'seer');
  assert.match(Run.campRetrain(run, seer.uid), /retrains/);
  assert.equal(run.sanity, sanity - C.SANITY.retrain);
  assert.equal(run.screen, 'camp');
  assert.match(Run.campRetrainWhy(run, run.army.find(x => x.type === 'assassin').uid), /One piece retrains a night/);
  assert.equal(Run.campStudy(run, maj.uid, 'slayer'), null, 'only an offered ability');
  assert.match(Run.campStudy(run, maj.uid, qs[0]), /learns/);
  assert.ok(maj.quirks.indexOf(qs[0]) >= 0);
  assert.equal(run.screen, 'map');
  // Retrain wants the sanity.
  const r2 = fresh(6, 'grandarmy', 2); r2.screen = 'camp'; r2.pending = {}; r2.sanity = C.SANITY.retrain - 1;
  assert.match(Run.campRetrainWhy(r2, Run.addUnit(r2, 'seer').uid), /sanity/);
  // Train takes a calling.
  const r3 = fresh(6, 'grandarmy', 2); r3.screen = 'camp'; r3.pending = {};
  const one = Run.addUnit(r3, 'martyr');
  assert.match(Run.campTrain(r3, one.uid, 'seer'), /now a/);
  assert.equal(one.type, 'seer');
});

test('the trader’s tutor: 45 silver for one of two abilities; Training takes a calling', () => {
  const run = fresh(7, 'grandarmy', 2);
  run.screen = 'shop'; run.pending = { units: [], relics: [], sold: [] }; run.silver = 100;
  assert.equal(Run.SERVICES.teach.price, C.TEACH_PRICE);
  const u = run.army.find(x => x.type === 'sapper');
  const qs = Run.studyChoices(run, u.uid);
  assert.equal(Run.buy(run, 'teach', u.uid, 'slayer'), null);
  assert.equal(run.silver, 100, 'a refused lesson costs nothing');
  assert.match(Run.buy(run, 'teach', u.uid, qs[1]), /learns/);
  assert.equal(run.silver, 100 - Run.priceOf(run, C.TEACH_PRICE));
  const one = run.army.find(x => x.type === 'assassin');
  assert.ok(Run.buy(run, 'promote', one.uid, 'runner'));
  assert.equal(one.type, 'runner');
});

/* ---------- The stair ---------- */
test('the stair: take 2 of 4 (3 of 5 from Floor V), or spend a pick on the lesson; they wait on the bench', () => {
  const run = fresh(11, 'grandarmy', 1);
  run.screen = 'reward'; run.pending = { options: [], boss: true };
  Run.chooseReward(run, null);
  assert.equal(run.screen, 'map', 'pass 5.5: no free pieces come down the stair'); Run.openStair(run);   // an old save's stair still works
  assert.equal(run.act, 2);
  assert.equal(run.screen, 'stair');
  const p = run.pending;
  assert.equal(p.offers.length, 4); assert.equal(p.picks, 2);
  assert.ok(p.teach && p.teach.choices.every(c => tier(c.q) <= 2));
  const n = run.army.length;
  assert.ok(Run.stairPick(run, 1));
  assert.equal(Run.stairPick(run, 1), null, 'one card is taken once');
  assert.equal(run.army.length, n + 1);
  assert.deepEqual(run.reinforced, [run.army[run.army.length - 1].uid]);
  assert.ok((run.lineup || []).indexOf(run.reinforced[0]) < 0, 'a new piece waits on the bench');
  const t = run.army.find(x => x.uid === p.teach.uid), had = t.quirks.length;
  assert.ok(Run.stairPick(run, 'teach', 0));
  assert.equal(t.quirks.length, had + 1);
  assert.equal(run.screen, 'map', 'the last pick goes down');
  // From Floor V: 3 of 5.
  const deep = fresh(12, 'grandarmy', 4);
  deep.screen = 'reward'; deep.pending = { options: [], boss: true };
  Run.chooseReward(deep, null);
  assert.equal(deep.screen, 'map', 'pass 5.5: no free pieces come down the stair'); Run.openStair(deep);   // an old save's stair still works
  assert.equal(deep.pending.offers.length, 5); assert.equal(deep.pending.picks, 3);
  Run.stairDone(deep);
  assert.equal(deep.screen, 'map');
});

test('the stair with a big roster (no cap): every pick is taken; Dismiss stays a free choice, never the lesson’s piece', () => {
  const run = fresh(13, 'grandarmy', 1);
  while (run.army.length < 30) Run.addUnit(run, 'runner');
  for (const u of run.army) u.fights = 1;
  run.screen = 'reward'; run.pending = { options: [], boss: true };
  Run.chooseReward(run, null);
  assert.equal(run.screen, 'map', 'pass 5.5: no free pieces come down the stair'); Run.openStair(run);   // an old save's stair still works
  assert.equal(run.screen, 'stair');
  assert.equal(Run.stairWhy(run, 0), null);
  if (run.pending.teach) assert.match(Run.dismissWhy(run, run.pending.teach.uid), /A card here names it/);
  const other = run.army.find(u => u.type === 'runner' && (!run.pending.teach || u.uid !== run.pending.teach.uid));
  assert.ok(Run.dismiss(run, other.uid));
  assert.ok(Run.stairPick(run, 0));
  assert.ok(Run.stairPick(run, 1));
  assert.equal(run.army.length, 31);
});

/* ---------- Saves ---------- */
test('saves: a run on the stair or with choice cards resumes; an unknown ability leaves a card', () => {
  const run = fresh(14, 'grandarmy', 1);
  run.screen = 'reward'; run.pending = { options: [], boss: true };
  Run.chooseReward(run, null);
  assert.equal(run.screen, 'map', 'pass 5.5: no free pieces come down the stair'); Run.openStair(run);   // an old save's stair still works
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.ok(Run.canResume(back));
  assert.equal(back.screen, 'stair');
  assert.deepEqual(back.pending.offers, run.pending.offers);
  const r2 = fresh(15, 'grandarmy', 2);
  r2.screen = 'reward';
  r2.pending = { options: [{ kind: 'teach', uid: r2.army[0].uid, choices: [{ q: 'gone_ability' }] }, { kind: 'teach', uid: r2.army[0].uid, choices: [{ q: 'gone_ability' }, { q: 'steady' }] }] };
  const b2 = Run.sanitize(JSON.parse(JSON.stringify(r2)));
  assert.equal(b2.pending.options.length, 1);
  assert.deepEqual(b2.pending.options[0].choices, [{ q: 'steady' }]);
});

/* ---------- The interface ---------- */
test('the interface: keys, How to play lines and art for every new choice', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  assert.match(ui, /'stair-done': 'X'/, 'Go down has its key');
  assert.match(ui, /'study-back': 'B'/);
  for (const act of ['stair', 'study-pick', 'retrain-pick', 'study-who', 'study', 'retrain']) assert.match(ui, new RegExp(`NUMBERED = \\[[^\\]]*'${act}'`), `${act} is numbered`);
  // How to play names the choices after a won fight in one line (the basic rules, owner 9 Dec 2026; docs/ENGINE_REWORK.md 7.2).
  assert.match(ui, /After a won fight, take one: a relic, a piece \(a recruit, or once your field is full, training for one of yours\) or two tactics/);
  assert.doesNotMatch(ui, /<b>The stair<\/b> after each master/, 'pass 5.5: no stair in How to play');
  assert.match(ui, /Take \$\{Run\.takeSilver\(run\)\} silver/);
  const art = fs.readFileSync(path.join(__dirname, '..', 'js', 'art-wrenhaven.js'), 'utf8');
  for (const s of ['i_teach', 'i_retrain', 'i_stair']) assert.match(art, new RegExp(`"${s}"|${s}:`), `${s} is drawn`);
  // No weight or strength is named on a reward card.
  const card = ui.slice(ui.indexOf('function offerCard'), ui.indexOf('function offerOf'));
  assert.doesNotMatch(card, /STRENGTH|unitStrength|weigh/);
});

/* ---------- The bot ---------- */
test('the bot takes choice cards, the stair and the camp’s new nights', () => {
  const { makePlayer, shapeWorth } = require('../tools/playbot/players.js');
  const bot = makePlayer('smart', { samples: 1, depth: 1, width: 2 });
  const run = fresh(16, 'grandarmy', 2);
  const maj = run.army.find(x => x.type === 'major');
  run.screen = 'reward';
  run.pending = { options: [{ kind: 'teach', uid: maj.uid, choices: [{ q: 'steady' }, { q: 'rally' }], lane: 'drill' }] };
  const pick = bot.choices.reward(run, () => 0.5, {});
  assert.deepEqual(pick, { i: 0, sub: 1 }, 'the uncommon lesson is worth more');
  assert.ok(shapeWorth(run, { kind: 'promote', uid: run.army.find(x => x.type === 'runner').uid, to: 'sapper' }) > 0);
  // The stair: it takes pieces, then goes down.
  const st = fresh(17, 'grandarmy', 1);
  st.screen = 'reward'; st.pending = { options: [], boss: true };
  Run.chooseReward(st, null);
  assert.equal(st.screen, 'map', 'pass 5.5: no free pieces come down the stair'); Run.openStair(st);   // an old save's stair still works
  const log = {};
  bot.choices.stair(st, () => 0.5, log);
  assert.equal(st.screen, 'map');
  assert.ok((log.stair || []).length >= 1);
  // The camp: a steady mind studies or trains.
  const cp = fresh(18, 'grandarmy', 2);
  cp.screen = 'camp'; cp.pending = {};
  const clog = {};
  bot.choices.camp(cp, () => 0.5, clog);
  assert.equal(cp.screen, 'map');
  assert.ok(['study', 'train'].indexOf(clog.camp[clog.camp.length - 1].act) >= 0, JSON.stringify(clog.camp));
});

test('specialized recruit rooms show a guaranteed matching candidate after reload', () => {
  for (const [key, data] of Object.entries(C.RECRUIT_ROOMS)) {
    const run = fresh(24, 'grandarmy', 1);
    const node = run.map.rows[0][0];
    node.kind = 'recruit';
    for (let i = 0; i < 100 && Run.recruitRoom(run, node) !== key; i++) node.id = 'recruit-' + i;
    assert.equal(Run.recruitRoom(run, node), key);
    Run.enterNode(run, node.id);
    const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
    assert.equal(saved.pending.room, key);
    assert.ok(data.roles.includes(saved.pending.offers[0].type));
    assert.equal(new Set(saved.pending.offers.map(o => o.type)).size, 3);
  }
});

test('advanced training targets the chosen soldier exactly once', () => {
  let run, card;
  for (let seed = 1; seed <= 50 && !card; seed++) {
    run = fresh(seed, 'grandarmy', 3);
    const options = Run.rewardOptions(run, 'boss');
    card = options.find(o => o.advanced && o.choices.some(c => C.QUIRKS[c.q].tier === 3));
    run.screen = 'reward';
    run.pending = { draft: true, options };
  }
  assert.ok(card);
  assert.equal(new Set(card.choices.map(c => c.uid)).size, 2);
  const i = run.pending.options.indexOf(card);
  const k = card.choices.findIndex(c => C.QUIRKS[c.q].tier === 3);
  const choice = card.choices[k];
  run = Run.sanitize(JSON.parse(JSON.stringify(run)));
  const unit = run.army.find(u => u.uid === choice.uid);
  assert.ok(Run.chooseReward(run, i, k));
  assert.deepEqual(unit.quirks, [choice.q]);
  assert.equal(Run.chooseReward(run, i, k), null);
});
