'use strict';
/* Stacking (docs/STACKING.md), stages 1 and 2: the counting core and the offers. Every relic and ability may be held
 * any number of times; every record declares how its copies stack; with one copy of everything and no doubler, every
 * fight is what it was (the one-copy outcome fixture); counts saturate where nothing more could happen; saves move to
 * version 6; and the offers fade by a fifth a copy held. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const fixture = require('./fixtures/outcome.json');
const cases = require('./fixtures/outcome-cases.js');

const fresh = (seed, start, act) => { const r = Run.newRun({ seed, start: start || 'grandarmy' }); r.act = act || 1; r.newFloor = false; return r; };
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got.toFixed(4)} against ${want.toFixed(4)}`);
// The two doublers are built in a later stage (docs/STACKING.md 14, stage 7): their arithmetic is tested here with
// stand-in records under their ids, taken out again after.
function withDoublers(fn) {
  const had = { glass: C.RELICS[C.GLASS], press: C.RELICS[C.PRESS] };
  if (!had.glass) C.RELICS[C.GLASS] = { name: 'The Twin Glass', icon: 'r_page', rarity: 'rare', price: 140, tags: [], text: 'x', mods: { twinGlass: 1 }, stack: { kind: 'mult', line: n => `x${n}` } };
  if (!had.press) C.RELICS[C.PRESS] = { name: 'The Copying Press', icon: 'r_page', rarity: 'rare', price: 140, tags: [], text: 'x', mods: { copyingPress: 1 }, stack: { kind: 'mult', line: n => `x${n}` } };
  try { return fn(); } finally { if (!had.glass) delete C.RELICS[C.GLASS]; if (!had.press) delete C.RELICS[C.PRESS]; }
}
const many = (id, n) => Array(n).fill(id);

/* ---------- 1. Every record declares how it stacks ---------- */
test('every RELICS and QUIRKS record declares stack: a kind, a line for n copies, a max that is null, a count or a function of the piece', () => {
  const recs = Object.entries(C.RELICS).map(([id, r]) => ['relic ' + id, r]).concat(Object.entries(C.QUIRKS).map(([q, r]) => ['ability ' + q, r]));
  assert.ok(recs.length >= 50);
  for (const [what, r] of recs) {
    const st = r.stack;
    assert.ok(st && typeof st === 'object', `${what} declares stack`);
    assert.ok(['add', 'mult', 'custom'].indexOf(st.kind) >= 0, `${what}: kind ${st.kind}`);
    assert.equal(typeof st.line, 'function', `${what} has line(n)`);
    if (st.max != null) {
      if (typeof st.max === 'function') for (const t of Engine.TYPES) { if (r.fits && !r.fits(t)) continue; const m = st.max(t); assert.ok(Number.isInteger(m) && m >= 1, `${what}: max for ${t}`); }
      else assert.ok(Number.isInteger(st.max) && st.max >= 1, `${what}: max ${st.max}`);
    }
    if (st.flags) assert.ok(Array.isArray(st.flags) && st.flags.every(k => r.mods && k in r.mods), `${what}: flags name its own mods`);
    // 2. The line for n of 2, 3, 5 and 20: a sentence, unlike the one-copy text, plain (no em dash, no times sign).
    for (const n of [2, 3, 5, 20]) {
      const l = st.line(n);
      assert.ok(typeof l === 'string' && l.length > 10, `${what}: line(${n})`);
      assert.notEqual(l, r.text, `${what}: line(${n}) says more than one copy's text`);
      assert.ok(/^[\x20-\x7e’]+$/.test(l), `${what}: line(${n}) is plain: ${l}`);
      assert.ok(l.indexOf(`x${n}`) >= 0, `${what}: line(${n}) names the count`);
    }
  }
  // A curse is never doubled by the Copying Press: the engine knows which.
  const s = { mods: { player: Object.assign({}, Engine.MOD_DEFAULTS, { abilityMult: 4 }) } };
  assert.equal(Engine.quirkN(s, { owner: 'player', quirks: ['marked', 'marked', 'steady'] }, 'marked'), 2);
  assert.equal(Engine.quirkN(s, { owner: 'player', quirks: ['marked', 'marked', 'steady'] }, 'steady'), 4);
});

/* ---------- 3. Additive records add ---------- */
test('an add relic: n copies give n times one copy, and no switch is left a boolean but a declared flag', () => {
  for (const [id, R] of Object.entries(C.RELICS)) {
    const one = C.relicEffects([id]);
    for (const part of ['mods', 'run']) for (const [k, v] of Object.entries(one[part])) {
      if (part === 'mods' && (k === 'relicMult' || k === 'abilityMult')) continue;
      const flag = (R.stack.flags || []).indexOf(k) >= 0;
      if (!flag) assert.notEqual(v, true, `${id}: ${k} is a count`);
    }
    if (R.stack.kind !== 'add') continue;
    for (const n of [2, 3, 7]) {
      const got = C.relicEffects(many(id, n));
      for (const part of ['mods', 'run']) for (const [k, v] of Object.entries(one[part])) {
        // A declared flag stays a switch at any count (the Salt Circle's warded book).
        if (k === 'relicMult' || k === 'abilityMult' || typeof v !== 'number' || (R.stack.flags || []).indexOf(k) >= 0) continue;
        assert.equal(got[part][k], v * n, `${id} x${n}: ${part}.${k}`);
      }
    }
  }
  // Verified by hand in the design: two Quarterly Drafts pay 24.
  assert.equal(C.relicEffects(['funds', 'funds']).run.silverPerWin, 24);
  // The Plaster Mask’s debt stays one switch at any count.
  assert.equal(C.relicEffects(many('pallid_mask', 3)).mods.maskDebt, true);
  assert.equal(C.relicEffects(many('pallid_mask', 3)).mods.masks, 3);
  // The party doctrine is added once, never counted as a relic: 1 (the Plaster Mask) + 3 (the Spare Plaster Mask) + 1.
  assert.equal(C.relicEffects(['pallid_mask', 'many_faces'], 'burglars').mods.masks, 5);
  assert.equal(C.relicEffects(['forced_march', 'forced_march'], 'grandarmy').mods.forward, 3);
});

test('counts on the engine: copies reads true as 1 and saturates at MANY; quirkCount and quirkN count copies; MOD_DEFAULTS are numbers for relic keys', () => {
  assert.equal(Engine.MANY, 2 ** 20);
  assert.equal(Engine.copies({ a: true }, 'a'), 1);
  assert.equal(Engine.copies({ a: 3 }, 'a'), 3);
  assert.equal(Engine.copies({ a: 0 }, 'a'), 0);
  assert.equal(Engine.copies({ a: false }, 'a'), 0);
  assert.equal(Engine.copies({}, 'a'), 0);
  assert.equal(Engine.copies(null, 'a'), 0);
  assert.equal(Engine.copies({ a: Infinity }, 'a'), Engine.MANY);
  assert.equal(Engine.copies({ a: 2 ** 40 }, 'a'), Engine.MANY);
  assert.equal(Engine.copies({ a: ['x'] }, 'a'), 1);
  const p = { owner: 'player', quirks: ['steady', 'wary', 'steady'] };
  assert.equal(Engine.quirkCount(p, 'steady'), 2);
  assert.equal(Engine.quirkCount(p, 'iron'), 0);
  assert.equal(Engine.quirkN({ mods: { player: Engine.MOD_DEFAULTS } }, p, 'steady'), 2);
  assert.equal(Engine.quirkN({ mods: { player: Object.assign({}, Engine.MOD_DEFAULTS, { abilityMult: Engine.MANY }) } }, p, 'steady'), Engine.MANY);
  // Every key a relic sets defaults to a number (a count), and the doublers' factors to 1.
  // A relic behind an experimental rule (R.flag) adds no default: a game without the rule keeps the same state, byte
  // for byte (test/victory.test.js), and its reads take a missing key as no copies (Engine.copies). The revised relic
  // catalog's (group catalog, docs/RELIC_CATALOG.md) keep a numeric default each, as the classic relics do: the victory
  // fixture was replayed without them at every batch (no fight played differently) and taken again with them.
  for (const R of Object.values(C.RELICS)) for (const k of Object.keys(R.mods || {})) {
    if ((R.stack.flags || []).indexOf(k) >= 0) continue;
    if (R.flag && (Engine.XFLAGS[R.flag] || {}).group === 'catalog') { assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', `MOD_DEFAULTS.${k}`); continue; }
    // A catalog relic merged into a flagged one keeps its key's numeric default (the Spool of Black Wire in the Spare Spool).
    if ((Engine.XFLAGS[k] || {}).group === 'catalog') { assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', `MOD_DEFAULTS.${k}`); continue; }
    if (R.flag) { assert.ok(!(k in Engine.MOD_DEFAULTS), `MOD_DEFAULTS.${k} (a flagged relic's key)`); assert.equal(Engine.copies({}, k), 0); continue; }
    assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', `MOD_DEFAULTS.${k}`);
  }
  for (const k of ['transmission', 'tripwire', 'capturedOrders', 'prod', 'softShoes', 'pincer', 'forcedMarch', 'conscription', 'vengeance', 'pinningFire', 'breakthrough', 'chain', 'armyWithdraw']) assert.equal(Engine.MOD_DEFAULTS[k], 0, k);
  assert.equal(Engine.MOD_DEFAULTS.relicMult, 1);
  assert.equal(Engine.MOD_DEFAULTS.abilityMult, 1);
  // fightOpts counts each ability once, for decide.
  const s = { rows: 8, cols: 8, pieces: [{ id: 'a', owner: 'player', type: 'major', quirks: ['iron', 'iron'], r: 4, c: 4, alive: true }, { id: 'b', owner: 'enemy', type: 'major', quirks: [], r: 3, c: 4, alive: true }],
    mods: { player: Object.assign({}, Engine.MOD_DEFAULTS, { abilityMult: 2 }), enemy: Object.assign({}, Engine.MOD_DEFAULTS) }, lakes: [], lakeGrid: [] };
  const o = Engine.fightOpts(s, 'b', 'a');
  // (Every counts object has one shape since the rules stage, for decide's speed: the abilities it reads are always there.)
  const nonzero = x => Object.fromEntries(Object.entries(x).filter(([, v]) => v));
  assert.deepEqual(nonzero(o.defN), { iron: 4 });
  assert.deepEqual(nonzero(o.attN), {});
});

/* ---------- 5. One copy: every fight as it was ---------- */
// One deliberate change since the fixture (the stacking review fixes): a 7 with Giant-killer attacking an Ironclad 7
// destroyed it, against Ironclad's printed line ("an equal one ties: not ... a Giant-killer"). Ironclad now answers
// an equal rank's Giant-killer strike, so those cases (and only those) may differ from the fixture.
const IRON_VS_SLAYER = (att, def, a, d) => att === 'warlord' && def === 'warlord' &&
  a.some(i => cases.ITEMS[i].q === 'slayer') && d.some(i => cases.ITEMS[i].q === 'iron');
test('one-copy equivalence: Engine.outcome gives the fixture taken before the pass, with mods as true and as 1', () => {
  const old = [];
  for (const ch of fixture.packed) { const v = cases.ALPHA.indexOf(ch); old.push(v >> 4, (v >> 2) & 3, v & 3); }
  for (const flag of [true, 1]) {
    const r = cases.run(flag);
    assert.equal(r.count, fixture.count);
    if (r.packed === fixture.packed) continue;
    let i = 0, changed = 0;
    for (const [att, def, a, d] of cases.cases()) {
      const now = cases.CODE[Engine.outcome(att, def, cases.optsOf(a, d, flag))];
      if (now !== old[i]) {
        if (!IRON_VS_SLAYER(att, def, a, d)) assert.fail(`flag ${flag}: case ${i} (${att} against ${def}) differs from the fixture`);
        changed++;
      }
      i++;
    }
    assert.ok(changed <= 60, `flag ${flag}: ${changed} Giant-killer 7s against Ironclad 7s changed`);
  }
});

test('one copy, no doubler: relicEffects writes the same rules as before (each flag 1), and relicMult and abilityMult are 1', () => {
  // The doublers themselves are left out: holding one is a doubler (test/doublers.test.js).
  for (const id of Object.keys(C.RELICS).filter(x => x !== C.GLASS && x !== C.PRESS)) {
    const e = C.relicEffects(['pallid_mask', id]);
    assert.equal(e.mods.relicMult, 1); assert.equal(e.mods.abilityMult, 1);
    for (const [k, v] of Object.entries(C.RELICS[id].mods || {})) {
      if (k === 'masks' || k === 'maskDebt') continue;
      assert.equal(e.mods[k], v === true ? (k === 'maskDebt' ? true : 1) : v, `${id}: ${k}`);
    }
  }
});

/* ---------- The doublers' arithmetic (docs/STACKING.md 7.11), with stand-in records ---------- */
test('the doublers: the Glass doubles every other relic and the Press; the Press doubles abilities, never a curse; the table of 7.11; 30 of each saturate', () => {
  withDoublers(() => {
    const G = C.GLASS, P = C.PRESS;
    const row = (g, p) => { const e = C.relicEffects(many(G, g).concat(many(P, p), ['lantern'])); return [e.mods.lanternBack, e.mods.abilityMult]; };
    assert.deepEqual(row(0, 0), [1, 1]);
    assert.deepEqual(row(1, 0), [2, 1]);
    assert.deepEqual(row(2, 0), [4, 1]);
    assert.deepEqual(row(0, 1), [1, 2]);
    assert.deepEqual(row(0, 2), [1, 4]);
    assert.deepEqual(row(1, 1), [2, 4]);
    assert.deepEqual(row(1, 2), [2, 16]);
    assert.deepEqual(row(2, 1), [4, 16]);
    assert.deepEqual(row(2, 2), [4, 256]);
    assert.deepEqual(row(3, 3), [8, Engine.MANY]);
    // The Glass never counts itself.
    assert.equal(C.effCount(many(G, 3), G), 3);
    assert.equal(C.relicMult(many(G, 3)), 8);
    // It doubles the start relic and provisions, not the doctrine: the Burglars' masks are 1 + (1 + 3) x 2.
    assert.equal(C.relicEffects(['pallid_mask', 'many_faces', G], 'burglars').mods.masks, 9);
    assert.equal(C.relicEffects(['funds', G]).run.silverPerWin, 24);
    // Thirty of each: every factor saturates at MANY, never Infinity or NaN, and a save keeps it.
    const e = C.relicEffects(many(G, 30).concat(many(P, 30), ['lantern', 'counterintelligence', 'funds']));
    assert.equal(e.mods.relicMult, Engine.MANY); assert.equal(e.mods.abilityMult, Engine.MANY);
    assert.equal(e.mods.lanternBack, Engine.MANY); assert.equal(e.run.silverPerWin, Engine.MANY);
    const back = JSON.parse(JSON.stringify(e));
    for (const part of ['mods', 'run']) for (const [k, v] of Object.entries(back[part])) assert.notEqual(v, null, `${part}.${k} survives a save`);
  });
});

/* ---------- 6. Saturation: what a fight stores is bounded ---------- */
// A fight with these pieces ([type, r, c]) and mods, begun (Engine.startBattle fills uses and draw-backs).
function hand(player, enemy, mods) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  for (const p of s.pieces) { p.withdrawFrom = Engine.withdrawSources(s, p); p.withdraws = p.withdrawFrom.length; }
  return s;
}
const ARMY = { P: [['banner', 7, 0], ['major', 7, 1], ['major', 7, 2], ['sapper', 7, 3], ['runner', 7, 4], ['seer', 6, 0], ['mine', 6, 1], ['captain', 6, 2]], E: [['banner', 0, 0], ['major', 0, 3], ['major', 1, 4]] };
test('saturation: uses, draw-backs and moves a turn are stored within fightBound and the side\'s pieces, whatever the count', () => {
  const s = hand(ARMY.P, ARMY.E, { player: { counterintel: Engine.MANY, anyWithdraw: Engine.MANY, coveredPit: 2 ** 30, chain: Engine.MANY } });
  const bound = Engine.fightBound(s, 'player');
  const alive = s.pieces.filter(p => p.owner === 'player' && p.alive).length;
  assert.equal(Engine.maxMoves(s, 'player'), Infinity, 'your turn has no cap of moves (the owner, 7 December 2026)');
  assert.equal(bound, Engine.MANY);
  assert.equal(Engine.maxMoves(s, 'enemy'), 3, 'no Signaller’s Flags: three, as ever');
  // The horrors' turn: three, one more for each copy past the first, never more than their living pieces.
  const foes = s.pieces.filter(p => p.owner === 'enemy' && p.alive).length;
  s.mods.enemy.chain = Engine.MANY;
  assert.ok(Engine.maxMoves(s, 'enemy') <= 3 + foes);
  delete s.mods.enemy.chain;
  assert.ok(s.uses.player.counterintel <= bound && s.uses.player.counterintel > 1);
  assert.ok(s.uses.player.coveredPit <= bound);
  for (const p of s.pieces) assert.ok((p.withdrawFrom || []).length <= bound, 'draw-backs stored within the bound');
  assert.ok(Engine.chainBound(s, 'player') <= s.rows * s.cols + s.pieces.length);
  const back = JSON.parse(JSON.stringify(s));
  for (const [k, v] of Object.entries(back.uses.player)) assert.ok(typeof v === 'number', `uses.${k} survives a save`);
});

test('The False-Bottomed Valise with two copies moves the Volume twice a fight; the Informer’s Letters (twice a fight a copy), the Pilot’s Sounding Lead, the Kit and the Circle count their copies', () => {
  const s = hand(ARMY.P, ARMY.E, { player: { elasticDefense: 2, counterintel: 2, survey: 2, fortify: 2, saltCircle: 2 } });
  assert.deepEqual([s.uses.player.elasticDefense, s.uses.player.counterintel, s.uses.player.survey, s.uses.player.fortify, s.uses.player.saltCircle], [2, 4, 2, 2, 2]);
  const vol = s.pieces.find(p => p.owner === 'player' && p.type === 'banner');
  const partners = ['p1', 'p2', 'p3'].map(id => Engine.byId(s, id));
  // Each trade carries the Volume's type to its partner, so the next trade moves it from there.
  const T = (a, b) => Engine.trade(s, 'player', a.id, b.id, null, 'elasticDefense', { volume: true });
  assert.ok(T(vol, partners[0]));
  assert.equal(partners[0].type, 'banner');
  assert.ok(T(partners[0], partners[1]), 'a second relocation for a second copy');
  assert.equal(T(partners[1], partners[2]), false, 'not a third');
});

/* ---------- Saves: version 6 ---------- */
function fightRun(start, seed) {
  const run = Run.newRun({ seed, start });
  const id = Run.availableNodes(run).find(x => /fight/.test(Run.nodeById(run, x).kind)) || Run.availableNodes(run)[0];
  Run.enterNode(run, id); Run.lockLineup(run); Run.beginFight(run);
  return run;
}
test('saves: a version 5 save migrates to 6 (the bottle\'s count, the memos in their counted shapes) and resumes mid-fight; a version 4 save runs both steps; a version 5 never re-reads its lineup', () => {
  assert.equal(Run.VERSION, 14);   // Older save migrations chain to the preset encounter version.
  const run = fightRun('grandarmy', 11);
  assert.ok(run.fight && run.fight.game);
  const v5 = JSON.parse(JSON.stringify(run));
  v5.version = 5;
  v5.relics.push('witch_bottle');
  v5.bottleBroken = true;
  const g = v5.fight.game;
  const pl = g.pieces.find(p => p.owner === 'player' && p.type === 'mine');
  g.memo.player.turnedEye = { closed: [[3, 3], [4, 4]] };
  g.memo.player.coveredPit = { id: pl.id, on: 0 };
  g.memo.enemy.lastDispatch = { list: [{ at: [2, 2], killer: null }], on: 1, later: { list: [{ at: [3, 3], killer: 'p1' }], on: 2 } };
  // A lineup that is not the board's: version 5 keeps it (migrate5 runs for version 4 only).
  v5.lineup = v5.lineup.slice(0, 5);
  Run.sanitize(v5);
  assert.equal(v5.version, Run.VERSION);
  assert.equal(v5.bottlesBought, 2, 'one broken and one held');
  assert.equal(v5.bottleWear, 0);
  assert.ok(!('bottleBroken' in v5));
  assert.equal(v5.lineup.length, 5, 'a version 5 save never has its lineup read off the board');
  assert.deepEqual(v5.fight.game.memo.player.turnedEye, { seen: { '3,3': 1, '4,4': 1 } });
  assert.deepEqual(v5.fight.game.memo.player.coveredPit, { ids: [pl.id], on: 0 });
  assert.deepEqual(v5.fight.game.memo.enemy.lastDispatch.list, [{ at: [2, 2], killer: null, left: 1 }]);
  assert.equal(v5.fight.game.memo.enemy.lastDispatch.later.list[0].left, 1);
  assert.ok(Run.canResume(v5));
  // It resumes: the player moves.
  const view = Engine.viewFor(v5.fight.game, 'player');
  const mv = Engine.legalMoves(v5.fight.game, 'player')[0];
  assert.ok(mv && view);
  assert.ok(Run.playerMove(v5, mv));
  // An unbroken bottle still held counts toward the next one's price.
  const held = JSON.parse(JSON.stringify(run)); held.version = 5; held.relics.push('witch_bottle');
  Run.sanitize(held);
  assert.equal(held.bottlesBought, 1);
  // A version 4 save: migrate5 reads the lineup off the board, then migrate6.
  const v4 = JSON.parse(JSON.stringify(run)); v4.version = 4; delete v4.lineup;
  Run.sanitize(v4);
  assert.equal(v4.version, Run.VERSION);
  assert.equal(v4.lineup.length, run.fight.game.pieces.filter(p => p.owner === 'player' && p.unit && p.unit !== 'tome').length);
  assert.equal(v4.bottlesBought, 0);
});

test('the old memo shapes still read: an Eye closed in an old save stays closed; an old Coal-Hole Cover memo still offers its trap', () => {
  const s = { eyes: [[3, 3], [4, 4]], mods: { player: Object.assign({}, Engine.MOD_DEFAULTS, { turnedEye: 1, eyesTurned: true }), enemy: Object.assign({}, Engine.MOD_DEFAULTS) }, memo: { player: { turnedEye: { closed: [[3, 3]] } }, enemy: {} } };
  assert.deepEqual(Engine.openEyes(s), [[4, 4]]);
  s.memo.player.turnedEye = { seen: { '4,4': 1 } };
  assert.deepEqual(Engine.openEyes(s), [[3, 3]]);
  assert.deepEqual(Engine.eyeSeen({ closed: [[1, 2]] }), { '1,2': 1 });
});

/* ---------- Relics held any number of times ---------- */
test('giveRelic pushes a copy; a Standing Order replaces every copy of another and adds to its own; removal takes one copy', () => {
  const run = fresh(5);
  Run.giveRelic(run, 'lantern'); Run.giveRelic(run, 'lantern');
  assert.equal(Run.relicCount(run, 'lantern'), 2);
  assert.deepEqual(Run.relicCounts(run), { pallid_mask: 1, lantern: 2 });
  assert.equal(Run.effects(run).mods.lanternBack, 2);
  assert.ok(Run.takeRelic(run, 'lantern'));
  assert.equal(Run.relicCount(run, 'lantern'), 1);
  C.RELICS.__oa = { name: 'a', icon: 'r_page', rarity: 'rare', price: 1, text: 'x', tags: [], order: true, stack: { kind: 'add', line: n => `x${n}` } };
  C.RELICS.__ob = { name: 'b', icon: 'r_page', rarity: 'rare', price: 1, text: 'x', tags: [], order: true, stack: { kind: 'add', line: n => `x${n}` } };
  try {
    Run.giveRelic(run, '__oa'); Run.giveRelic(run, '__oa');
    assert.equal(Run.relicCount(run, '__oa'), 2, 'a copy of the order you hold adds to it');
    Run.giveRelic(run, '__ob');
    assert.equal(Run.relicCount(run, '__oa'), 0, 'a different order replaces every copy');
    assert.equal(Run.relicCount(run, '__ob'), 1);
  } finally { delete C.RELICS.__oa; delete C.RELICS.__ob; }
});

test('the Witch Bottle is charges: each lost fight breaks one bottle, and two bottles save two lost fights', () => {
  const run = Run.newRun({ seed: 8 });
  Run.giveRelic(run, 'witch_bottle'); Run.giveRelic(run, 'witch_bottle');
  const lose = () => {
    const id = Run.availableNodes(run)[0];
    Run.nodeById(run, id).kind = 'fight';
    Run.enterNode(run, id); Run.lockLineup(run); Run.beginFight(run);
    run.fight.game.phase = 'over'; run.fight.game.winner = 'enemy'; run.fight.game.reason = 'banner';
    return Run.endFight(run);
  };
  assert.ok(lose().secondChance);
  assert.equal(Run.relicCount(run, 'witch_bottle'), 1);
  assert.notEqual(run.screen, 'over');
  assert.ok(lose().secondChance);
  assert.equal(Run.relicCount(run, 'witch_bottle'), 0);
  assert.notEqual(run.screen, 'over');
  lose();
  assert.equal(run.screen, 'over', 'no bottle left: the descent ends');
  // Under the Twin Glass a bottle counts twice: it cracks once before it breaks.
  withDoublers(() => {
    const r = Run.newRun({ seed: 9 });
    r.relics.push(C.GLASS); Run.giveRelic(r, 'witch_bottle');
    const id = Run.availableNodes(r)[0]; Run.nodeById(r, id).kind = 'fight';
    Run.enterNode(r, id); Run.lockLineup(r); Run.beginFight(r);
    r.fight.game.phase = 'over'; r.fight.game.winner = 'enemy'; r.fight.game.reason = 'banner';
    const sum = Run.endFight(r);
    assert.ok(sum.secondChance && sum.bottleCracked);
    assert.equal(Run.relicCount(r, 'witch_bottle'), 1);
    assert.equal(r.bottleWear, 1);
  });
});

/* ---------- Offers: a fifth less often a copy (docs/STACKING.md 4) ---------- */
test('the fade: STACK_FADE is 0.8; a Lantern held twice is offered 0.64 as often as an uncommon not held', () => {
  assert.equal(C.STACK_FADE, 0.8);
  const run = fresh(1, 'grandarmy', 2);
  run.relics.push('lantern', 'lantern');
  near(Run.relicWeight(run, 'lantern'), 0.64, 1e-9, 'its weight');
  const N = 60000, c = {};   // 36 uncommons: enough draws that one relic's count is read within the tolerance
  for (let k = 0; k < N; k++) { const id = Run.relicDraw(run, 'trader', { rarity: 'uncommon' }); c[id] = (c[id] || 0) + 1; }
  const others = Object.keys(c).filter(id => id !== 'lantern' && C.RELICS[id].rarity === 'uncommon');
  const avg = others.reduce((a, id) => a + c[id], 0) / others.length;
  near(c.lantern / avg, 0.64, 0.05, 'the Lantern held twice against an unheld uncommon');
});

test('the fade reaches the rarity: a held legendary is offered 0.8 as often a copy on the master\'s card, another legendary halves, and nothing held keeps today\'s odds', () => {
  const N = 8000;
  const rate = (held, id) => {
    // Sample independent starting states so the rarity roll and the card roll do not correlate across seeds.
    const rng = Engine.makeRng(73);
    let n = 0;
    for (let s = 1; s <= N; s++) {
      const r = fresh(s, 'grandarmy', 5);
      r.rngState = Math.floor(rng() * 0x100000000);
      if (held) r.relics.push(held);
      if (Run.relicDraw(r, 'master3', { rarity: 'legendary', keepShare: true }) === id) n++;
    }
    return n / N;
  };
  const legs = Object.keys(C.RELICS).filter(id => C.RELICS[id].rarity === 'legendary');
  assert.ok(legs.indexOf('shell_game') >= 0);
  // The odds as the draw reckons them: the card is kept at the rarity's share, then the Cups weigh 0.8 of the pool's
  // weights; nothing held, they weigh their base over the pool's (each relic's base is 1).
  const odds = held => {
    const r = fresh(1, 'grandarmy', 5);
    if (held) r.relics.push(held);
    const pool = Run.relicPool(r, 'legendary'), base = () => 1;
    const W = pool.reduce((a, id) => a + base(id), 0), w = pool.reduce((a, id) => a + Run.relicWeight(r, id, base(id)), 0);
    return (w / W) * (Run.relicWeight(r, 'shell_game', base('shell_game')) / w);
  };
  near(odds('shell_game') / odds(null), 0.8, 1e-9, 'a held Thimblerigger’s Cups, as reckoned');
  // And as drawn: 8000 master's cards a side read the same within their sampling (a ratio of two rates near 1 in 25).
  near(rate('shell_game', 'shell_game') / rate(null, 'shell_game'), 0.8, 0.15, 'a held Thimblerigger’s Cups, as drawn');
  if (legs.length > 1) {
    const other = legs.find(id => id !== 'shell_game');
    near(Run.relicWeight(Object.assign(fresh(1), { relics: ['pallid_mask', 'shell_game'] }), other), C.LEGEND_TAKEN, 1e-9, 'another legendary halves');
  }
  // Nothing held: every share is 1, so a draw is the one it always was.
  const a = fresh(77, 'grandarmy', 4), b = fresh(77, 'grandarmy', 4);
  for (let k = 0; k < 30; k++) assert.equal(Run.relicDraw(a, 'elite'), Run.relicDraw(b, 'elite'));
});

test('a copy that would change nothing is never offered: Smelling Salts at 4, the Gull Row Wards at 1', () => {
  const run = fresh(3, 'grandarmy', 6);
  run.relics.push('walking_wards');
  assert.equal(Run.relicWeight(run, 'walking_wards'), 0);
  for (let k = 0; k < 400; k++) { const id = Run.relicDraw(run, 'lane', { rarity: 'legendary' }); assert.notEqual(id, 'walking_wards'); }
  run.relics.push('smelling_salts', 'smelling_salts', 'smelling_salts', 'smelling_salts');
  assert.ok(Run.provisionPool(run).indexOf('smelling_salts') < 0);
  run.relics.splice(run.relics.indexOf('smelling_salts'), 1);
  assert.ok(Run.provisionPool(run).indexOf('smelling_salts') >= 0);
});

test('events give another copy: The Spare Plaster Mask, the Leaf and the Masonry Lens are open while held', () => {
  const run = fresh(4, 'grandarmy', 3);
  run.silver = 100;
  run.relics.push('many_faces', 'torn_page', 'turned_eye');
  for (const [id, relic] of [['font', 'many_faces'], ['hearer', 'torn_page'], ['mirrorpool', 'turned_eye']]) {
    run.screen = 'event'; run.pending = { id, outcome: null };
    assert.equal(Run.eventOptions(run)[0].ok, true, id);
    assert.ok(Run.eventChoose(run, 0));
    assert.equal(Run.relicCount(run, relic), 2, relic);
  }
});

/* ---------- Abilities ---------- */
test('abilities: a piece may learn one it holds; each copy on the same piece fades it by a fifth; another piece\'s copies do not; Teach shows two different', () => {
  const run = fresh(6);
  assert.equal(Run.gainWhy('major', ['steady', 'steady'], 'steady'), null);
  // All common abilities have the same starting weight. Each held copy discounts Steady's share of the pool.
  const N = 12000;
  const p = have => { let n = 0; for (let k = 0; k < N; k++) if (Run.rollAbility(run, 'major', have, 1, 1) === 'steady') n++; return n / N; };
  // The pool is the descent's own (C.earnableFor): the base rules add the flagged abilities to the earnable list.
  const peers = C.earnableFor(run.flags, run.startId).filter(id => id !== 'steady' && C.QUIRKS[id].tier === 1 && C.QUIRKS[id].fits('major')).length;
  const expected = held => C.STACK_FADE ** held / (peers + C.STACK_FADE ** held);
  near(p([]), expected(0), 0.02, 'none held');
  near(p(['steady']), expected(1), 0.02, 'one held');
  near(p(['steady', 'steady']), expected(2), 0.02, 'two held');
  // Another piece's copies never lower it: the roll reads only the piece's own list.
  const a = fresh(9), b = fresh(9);
  b.army[1].quirks = ['steady', 'steady', 'steady'];
  for (let k = 0; k < 40; k++) assert.equal(Run.rollAbility(a, 'major', [], 1, 1), Run.rollAbility(b, 'major', [], 1, 1));
  // Teach shows two different abilities, either of which the piece may already hold.
  const t = fresh(10);
  const u = t.army.find(x => x.type === 'major');
  u.quirks = ['steady', 'wary', 'sense', 'quick'];
  for (let k = 0; k < 40; k++) {
    const qs = Run.teachChoices(t, u);
    assert.equal(qs.length, 2);
    assert.notEqual(qs[0], qs[1]);
  }
});

test('abilities at their max are not offered: Light-footed at 6, Giant-killer at 8 less the rank, Marked at 3', () => {
  assert.match(Run.gainWhy('major', many('quick', 6), 'quick'), /no further/);
  assert.equal(Run.gainWhy('major', many('quick', 5), 'quick'), null);
  assert.equal(C.stackMax(C.QUIRKS.slayer, 'runner'), 6);
  assert.match(Run.gainWhy('major', many('slayer', 4), 'slayer'), /no further/);
  assert.equal(Run.gainWhy('runner', many('slayer', 5), 'slayer'), null);
  const run = fresh(3);
  for (let k = 0; k < 60; k++) assert.notEqual(Run.rollAbility(run, 'major', many('quick', 6), 1, 1), 'quick');
});

test('keepAbilities turns each copy on its own; Cleanse lifts one Mark; the niche marks a marked piece less often and never a fourth time', () => {
  const run = fresh(12);
  const u = { type: 'mine', quirks: ['creeping', 'creeping'] };
  const ch = Run.keepAbilities(run, u, 'major');
  assert.equal(ch.length, 2, 'each copy is turned');
  assert.equal(u.quirks.length, 2);
  for (const q of u.quirks) assert.equal(C.QUIRKS[q].tier, 1);
  // Cleanse.
  const c = fresh(13);
  c.screen = 'shop';
  c.pending = { services: ['cleanse'] };
  c.silver = 200;
  const m = c.army[0]; m.quirks = ['marked', 'marked', 'steady'];
  assert.ok(Run.buy(c, 'cleanse', m.uid));
  assert.deepEqual(m.quirks, ['marked', 'steady']);
  assert.ok(Run.buy(c, 'cleanse', m.uid));
  assert.deepEqual(m.quirks, ['steady']);
  assert.equal(Run.buy(c, 'cleanse', m.uid), null, 'nothing to lift');
  // The niche: every piece at three Marks: none is marked again.
  const n = fresh(14);
  for (const x of n.army) x.quirks = many('marked', 3);
  n.screen = 'event'; n.pending = { id: 'niche', outcome: null };
  Run.eventChoose(n, 0);
  assert.ok(n.army.every(x => x.quirks.length === 3));
  // One piece with two Marks, the rest clean: it is chosen 0.64 as often as any other.
  let hit = 0, T = 3000;
  for (let s = 1; s <= T; s++) {
    const r = fresh(s);
    r.army[0].quirks = ['marked', 'marked'];
    r.screen = 'event'; r.pending = { id: 'niche', outcome: null };
    Run.eventChoose(r, 0);
    if (r.army[0].quirks.length === 3) hit++;
  }
  const k = fresh(1).army.length;
  near(hit / T, 0.64 / (0.64 + k - 1), 0.02, 'the twice-marked piece');
});

test('host strength counts held tier-3 copies and never the Copying Press', () => {
  assert.equal(Run.unitStrength({ type: 'major', quirks: ['iron', 'iron'] }), Engine.STRENGTH.major + 2 * C.STRENGTH_RARE);
  withDoublers(() => {
    const run = fresh(15);
    run.relics.push(C.PRESS);
    const u = run.army.find(x => x.type === 'major'); u.quirks = ['iron'];
    assert.equal(Run.unitStrength(u), Engine.STRENGTH.major + C.STRENGTH_RARE);
  });
});

test('How to play says that relics and abilities stack', () => {
  const ui = require('fs').readFileSync(require('path').join(__dirname, '../js/ui.js'), 'utf8');
  assert.match(ui, /<b>Copies stack\.<\/b> Hold a relic \(or teach an ability\) more than once and each copy adds to the first/);
  assert.match(C.RELICS.witch_bottle.text, /half as much again/);
});

test('Rules in force lists a relic once, with its effective count and its line for that count', () => {
  const run = fresh(32);
  Run.giveRelic(run, 'counterintelligence'); Run.giveRelic(run, 'counterintelligence');
  const R = C.rulesInForce({ g: null, startId: run.startId, relics: run.relics, act: 1 });
  const ci = R.yours.filter(x => /^The Informer’s Letters/.test(x.name));
  assert.equal(ci.length, 1);
  assert.equal(ci[0].name, 'The Informer’s Letters x2');
  assert.equal(ci[0].text, '4 times a fight, a revealed piece of yours and an unmoved hidden one within two squares go face down.');
  const one = C.rulesInForce({ g: null, startId: 'grandarmy', relics: ['pallid_mask', 'lantern'], act: 1 }).yours.find(x => x.icon === 'r_lantern');
  assert.equal(one.name, C.RELICS.lantern.name);
  assert.equal(one.text, C.RELICS.lantern.text);
});
