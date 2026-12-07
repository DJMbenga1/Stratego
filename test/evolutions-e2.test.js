'use strict';
/* The revised relic catalog's evolutions, part E2 (docs/RELIC_CATALOG.md, Evolutions): the branches of the Funeral Bell,
 * the Broken Spring (the Works' alone), Crane's Duelist's Purse and Twin Graves, offered on part E1's card (js/run.js
 * evolutionCard, Content.EVOLUTIONS). These tests check the rules as written; they do not show that a branch is fun or
 * balanced. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Engine, hand, go, fired, fireOn } = require('./helpers/catalog.js');
const Run = require('../js/run.js');
const C = require('../js/content.js');

const E2 = {
  toll_of_returning: ['funeral_bell', 'tollReturning', 'rare'], march_of_dead: ['funeral_bell', 'marchOfDead', 'legendary'],
  divided_current: ['broken_spring', 'dividedCurrent', 'rare'], central_furnace: ['broken_spring', 'centralFurnace', 'legendary'],
  gilded_duel: ['duelists_purse', 'gildedDuel', 'rare'], masters_duel: ['duelists_purse', 'mastersDuel', 'rare'],
  silent_graves: ['twin_graves', 'silentGraves', 'rare'], open_graves: ['twin_graves', 'openGraves', 'legendary'],
};
const E1_BASES = ['mercy_ledger', 'tripwire', 'conscription', 'engineers_kit'];
const E2_BASES = ['funeral_bell', 'broken_spring', 'duelists_purse', 'twin_graves'];
const B = (s, id) => Engine.byId(s, id);
const bank = s => (s.memo.player && s.memo.player.bank) || [];
const of = (s, src) => bank(s).filter(b => b.src === src);
// A side's mods with a flag's switch on, so the bank's J is held.
const M = (flag, k, more) => Object.assign({ [flag]: k == null ? 1 : k, ['xf_' + flag]: 1 }, more || {});
const myTurn = s => { s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; };
function descent(relics, opts) {
  const run = Run.newRun(Object.assign({ seed: 7, start: 'grandarmy', flags: ['group:catalog'] }, opts || {}));
  run.act = 3;
  for (const id of relics || []) run.relics.push(id);
  return run;
}
function cards(run, n) {
  const out = [];
  for (let i = 0; i < (n || 60); i++) { run.pos = 'boss-' + i; out.push(Run.evolutionCard(run, false)); }
  return out;
}
const ids = card => card ? card.choices.map(c => c.id) : null;

/* ---------- The records ---------- */
test('E2: each branch has its base, its flag in the catalog group, its rarity, an icon, a stack line and numeric mod defaults', () => {
  for (const [id, [base, flag, rarity]] of Object.entries(E2)) {
    const R = C.RELICS[id];
    assert.ok(R, id);
    assert.equal(R.evolution, base, id);
    assert.equal(R.flag, flag, id);
    assert.equal(R.rarity, rarity, id);
    assert.equal(Engine.XFLAGS[flag].group, 'catalog', id);
    assert.equal(Engine.XFLAGS[flag].batch, 'E2', id);
    assert.equal(Engine.CATALOG_RELICS[id], flag, id);
    assert.equal(R.icon, 'r_' + id, id);
    assert.equal(R.price, 0, id);
    assert.equal(R.stack.kind, 'add', id);
    for (const n of [1, 2, 3]) assert.equal(typeof R.stack.line(n), 'string', id);
    for (const k of Object.keys(R.mods || {})) assert.equal(Engine.MOD_DEFAULTS[k], 0, id + ' ' + k);
    for (const k of Object.keys(R.run || {})) assert.equal(typeof R.run[k], 'number', id + ' ' + k);
    assert.ok(!/(once|twice|three times) (a|per|each) fight/i.test(R.text), id + ': no count a fight in its text');
    assert.ok(C.EVOLUTIONS[base].indexOf(id) >= 0, id + ' listed under its base');
    assert.equal(R.party || null, base === 'broken_spring' ? 'works' : null, id + ': the Spring’s branches are the Works’ alone');
  }
  // Every base of the catalog's evolutions now has its two branches.
  for (const base of E1_BASES.concat(E2_BASES)) assert.equal(C.EVOLUTIONS[base].length, 2, base);
  assert.deepEqual(C.EVOLUTIONS.silver_dagger, ['red_fuse', 'black_powder'], 'the Quarrymen’s Dynamite’s branches as they were');
  // The icons are drawn, sixteen square, in the content palette.
  const vm = require('node:vm'), fs = require('node:fs'), root = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/art-icons.js'), 'utf8'), root);
  for (const id of Object.keys(E2)) {
    const sp = root.FD.SpriteData['r_' + id];
    assert.ok(sp && sp.rows.length === 16 && sp.rows.every(r => r.length === 16 && [...r].every(k => k === '.' || sp.pal[k])), id);
  }
  // Each line of the report renders, even for an entry missing its data.
  for (const flag of Object.values(E2).map(x => x[1])) {
    for (const data of [{}, { n: 2, back: 3, kind: 'parts', amount: 4, sanity: 4, q: 'wary' }]) {
      assert.equal(typeof C.firedText({ rule: flag, side: 'player', ids: ['p0'], data }, 'player', null), 'string', flag);
    }
  }
});

test('E2: a branch is never dealt by a pool, a trader, the fence or an event, flags on or off', () => {
  for (const flags of [[], ['group:catalog']]) {
    for (const start of ['grandarmy', 'works']) {
      const run = descent(E2_BASES, { flags, start });
      run.act = 5;
      const pool = Run.relicPool(run);
      for (const id of Object.keys(E2)) {
        assert.ok(pool.indexOf(id) < 0, id + ' in no pool');
        assert.equal(Run.relicOpen(run, C.RELICS[id]), false, id);
      }
    }
  }
  const run = descent(['twin_graves', 'open_graves']);
  for (const id of Object.keys(E2)) assert.equal(Run.sellWhy(run, id), 'An evolution stays with the descent.', id);
});

/* ---------- The offer ---------- */
test('E2: a held base offers its two branches; the Broken Spring’s only to the Works; flags off, none', () => {
  for (const base of E2_BASES) {
    const branches = C.EVOLUTIONS[base];
    const start = base === 'broken_spring' ? 'works' : 'grandarmy';
    const got = cards(descent([base], { start })).filter(Boolean);
    assert.ok(got.length > 5, base + ': the card falls due');
    for (const c of got) { assert.equal(c.evolution, true); assert.deepEqual(ids(c), branches, base); }
    // One flag off: the other branch alone.
    const one = descent([base], { start, flags: ['-' + C.RELICS[branches[0]].flag] });
    assert.ok(cards(one).filter(Boolean).every(c => ids(c).join() === branches[1]), base);
    // Every flag off (the classic rules): no card for it.
    assert.ok(cards(descent([base], { start, flags: ['classic'] })).every(c => c === null), base + ': flags off');
  }
  // The Broken Spring held by any other expedition: never a card (its branches are the Works').
  for (const start of ['grandarmy', 'burglars', 'order', 'kennel']) {
    assert.ok(cards(descent(['broken_spring'], { start })).every(c => c === null), start);
  }
});

test('E2: with all eight bases held, one is chosen by a hash of the seed, the floor and the room; never the run’s stream', () => {
  const all = E1_BASES.concat(E2_BASES);
  for (const start of ['works', 'grandarmy']) {
    const run = descent(all, { start });
    const rng = JSON.stringify(run.rng);
    const got = cards(run, 120);
    assert.equal(JSON.stringify(run.rng), rng, 'no draw from the run’s stream');
    // The rooms are the Quarrymen’s Dynamite’s rule as before; the base is the registry's held bases in order, by the hash.
    const open = Object.keys(C.EVOLUTIONS).filter(b => all.indexOf(b) >= 0 && (b !== 'broken_spring' || start === 'works'));
    assert.equal(open.length, start === 'works' ? 8 : 7);
    for (let i = 0; i < got.length; i++) {
      const pos = 'boss-' + i;
      const due = Engine.hashOf(run.rngState0, 'Dynamite evolution', run.act, pos) % 3 === 0;
      if (!due) { assert.equal(got[i], null, pos); continue; }
      const base = open[Engine.hashOf(run.rngState0, 'evolution base', run.act, pos) % open.length];
      assert.deepEqual(ids(got[i]), C.EVOLUTIONS[base], pos);
    }
    const seen = new Set(got.filter(Boolean).map(c => C.RELICS[c.choices[0].id].evolution));
    assert.ok(seen.size >= 5, 'the base varies with the room: ' + [...seen].join(', '));
    assert.deepEqual(cards(descent(all, { start }), 120).map(ids), got.map(ids), 'the same seed, the same cards');
  }
});

test('E2: a branch taken closes its base; the card survives a save and a load', () => {
  const run = descent(['twin_graves', 'duelists_purse']);
  let card = null;
  for (let i = 0; i < 60 && !card; i++) {
    run.pos = 'boss-' + i;
    const c = Run.evolutionCard(run, false);
    if (c && C.RELICS[c.choices[0].id].evolution === 'twin_graves') card = c;
  }
  assert.ok(card, 'a Twin Graves card');
  run.screen = 'reward';
  run.pending = { mixedReward: true, options: [card] };
  const loaded = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(ids(loaded.pending.options[0]), ['silent_graves', 'open_graves']);
  assert.ok(Run.chooseReward(loaded, 0, 1));
  assert.ok(loaded.relics.indexOf('open_graves') >= 0 && loaded.relics.indexOf('silent_graves') < 0);
  assert.equal(Run.offerWhy(loaded, { kind: 'relic', id: 'silent_graves' }), 'The original relic must be held with no evolution yet.');
  const left = cards(loaded).filter(Boolean);
  assert.ok(left.length && left.every(c => C.RELICS[c.choices[0].id].evolution === 'duelists_purse'));
  // A legendary branch counts as a legendary held (the pools weigh another legendary down, as for any).
  assert.equal(C.RELICS.open_graves.rarity, 'legendary');
});

/* ---------- The Funeral Bell's branches ---------- */
// Your back row has one free square, (5, 2), with a 4 beside it (5, 1), a 2 (5, 3) and a 3 above (4, 2); a 5 of yours
// lies fallen. Raise stands it up there.
function raised(mods, more) {
  const s = hand([['major', 5, 1], ['runner', 5, 3], ['sapper', 4, 2], ['colonel', 5, 2, { alive: false }], ['banner', 5, 5], ['mine', 5, 0], ['mine', 5, 4]].concat(more || []),
    [['sapper', 3, 2], ['banner', 0, 0]], { player: Object.assign({ raise: 1 }, mods) });
  const ev = Engine.useAction(s, 'player', 'raise', 'p3');
  assert.ok(ev, 'raised');
  assert.deepEqual([B(s, 'p3').r, B(s, 'p3').c], [5, 2]);
  return { s, ev };
}
test('The Funeral Bell’s Rope: every soldier beside a returning piece keeps a step and a rank; the Bell’s step goes to the rest', () => {
  // The Bell alone: one step, among the three beside it.
  const bell = raised({ funeralBell: 1 });
  assert.equal(bell.s.extra.player && bell.s.extra.player.src, 'funeralBell');
  assert.deepEqual(bell.s.extra.player.lock.among.slice().sort(), ['p0', 'p1', 'p2']);
  for (const k of [1, 2]) {
    const { s, ev } = raised({ funeralBell: 1, marchOfDead: k, xf_marchOfDead: 1 });
    const f = fired(ev, 'marchOfDead');
    assert.equal(f.length, 1);
    assert.deepEqual(f[0].ids.slice(1).sort(), ['p0', 'p1', 'p2']);
    assert.equal(f[0].data.n, 3);
    assert.deepEqual(of(s, 'marchOfDead').map(b => [b.by, b.type, b.free]).sort(), [['p0', 'step', true], ['p1', 'step', true], ['p2', 'step', true]]);
    for (const id of ['p0', 'p1', 'p2']) { assert.equal(B(s, id).combatMark.marchOfDead, 1); assert.equal(Engine.catalogMarks(B(s, id)), 1); }
    // The Bell's step is widened, not doubled: every one beside it is reached, so the Bell arms nothing and spends nothing.
    assert.equal(s.extra.player, null);
    assert.equal(s.memo.player.funeralBell, undefined);
    const view = Engine.viewFor(s, 'enemy').memo.player;
    assert.ok(view.marchOfDead === undefined && view.bank === undefined, 'the Rope’s count and steps are yours alone');
    // Another return in the same turn: with one copy the soldiers are not reached again, and the Bell has its step back.
    const again = fireOn(s, 'entered', { side: 'player', piece: B(s, 'p3') });
    if (k === 1) {
      assert.equal(fired(again, 'marchOfDead').length, 0);
      assert.equal(s.extra.player && s.extra.player.src, 'funeralBell');
      assert.equal(B(s, 'p0').combatMark.marchOfDead, 1);
    } else {
      assert.equal(fired(again, 'marchOfDead')[0].data.n, 3);
      assert.equal(s.extra.player, null);
      assert.equal(B(s, 'p0').combatMark.marchOfDead, 2);
      assert.equal(of(s, 'marchOfDead').length, 6);
    }
    // A new turn: reached again.
    s.turnCount += 1;
    s.extra.player = null;
    assert.equal(fired(fireOn(s, 'entered', { side: 'player', piece: B(s, 'p3') }), 'marchOfDead').length, 1);
  }
  // Without the Bell held, or without the branch: no Rope.
  const bare = raised({ marchOfDead: 1, xf_marchOfDead: 1 });
  assert.equal(fired(bare.ev, 'marchOfDead').length, 0);
  assert.equal(of(bare.s, 'marchOfDead').length, 0);
  // A horror's return reaches nothing of yours.
  const s = raised({ funeralBell: 1, marchOfDead: 1, xf_marchOfDead: 1 }).s;
  s.turnCount += 1;
  assert.equal(fired(fireOn(s, 'entered', { side: 'enemy', piece: B(s, 'e0') }), 'marchOfDead').length, 0);
});

test('The Funeral Bell’s Rope: the kept step is drawn on your turn, and the rank is spent by the next attack', () => {
  // The 3 above the square (4, 2) faces a hidden horror 3 at (3, 2): a tie without the rank, a win with it.
  const { s } = raised({ funeralBell: 1, marchOfDead: 1, xf_marchOfDead: 1 });
  const ts = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player').filter(t => t.src === 'marchOfDead');
  assert.ok(ts.some(t => t.by === 'p1'), 'the 2 may step');
  const t = ts.find(x => x.by === 'p1');
  assert.ok(Engine.useAction(s, 'player', 'drawBanked', t));
  assert.deepEqual([B(s, 'p1').r, B(s, 'p1').c], [t.r, t.c]);
  assert.equal(s.turn, 'player', 'the step is free of the turn');
  assert.equal(of(s, 'marchOfDead').length, 2);
  const ev = go(s, 'p2', 3, 2);
  assert.equal(ev.attack.result, 'attacker', 'a 3 a rank higher beats a 3');
  assert.equal(B(s, 'p2').combatMark.marchOfDead, 0, 'spent by the attack');
  // Without the Rope, the same attack is a tie.
  const plain = raised({ funeralBell: 1 });
  myTurn(plain.s);
  assert.equal(go(plain.s, 'p2', 3, 2).attack.result, 'both');
});

// Raise in a descent of the Order's: 6 sanity, with the Funeral Bell and its Toll.
function orderFight(relics, flags) {
  const run = descent(['funeral_bell'].concat(relics || []), { start: 'order', flags: flags || ['group:catalog'] });
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  const g = run.fight.game;
  g.phase = 'battle'; g.turn = 'player'; g.extra.player = null;
  Engine.fillUses(g);
  run.sanity = run.maxSanity;
  return { run, g };
}
const fell = (g, n) => g.pieces.filter(p => p.owner === 'player' && p.type !== 'banner' && p.type !== 'mine').slice(0, n).map(p => { p.alive = false; return p; });
test('The Bell Tower’s Fee Box: the first paid raising a copy in each fight costs half, and only what is paid is lost', () => {
  for (const k of [1, 2]) {
    const { run, g } = orderFight(Array(k).fill('toll_of_returning'));
    g.mods.player.raise = 3; Engine.fillUses(g);
    fell(g, 3);
    const s0 = run.sanity, lost0 = run.fight.sanityLost;
    const a = Run.raise(run);
    assert.ok(a, 'raised');
    assert.equal(s0 - run.sanity, 3, 'half of 6');
    assert.equal(a.sanityLoss, 3);
    assert.equal(run.fight.sanityLost - lost0, 3, 'the half given back is never counted as lost');
    const f = fired(a, 'tollReturning');
    assert.equal(f.length, 1);
    assert.deepEqual([f[0].data.kind, f[0].data.back, f[0].data.cost], ['sanity', 3, 6]);
    assert.match(C.firedText(f[0], 'player', g), /\+3 sanity/);
    const s1 = run.sanity;
    const b = Run.raise(run);
    assert.equal(s1 - run.sanity, k === 1 ? 6 : 3, k === 1 ? 'the second pays in full' : 'two copies: the second costs half too');
    assert.equal(fired(b, 'tollReturning').length, k === 1 ? 0 : 1);
  }
  // Without the Bell, or with the flag off: full price.
  const off = orderFight(['toll_of_returning'], ['-tollReturning']);
  fell(off.g, 1);
  const o0 = off.run.sanity;
  Run.raise(off.run);
  assert.equal(o0 - off.run.sanity, 6);
  const run = Run.newRun({ seed: 7, start: 'order', flags: ['group:catalog'] });
  run.relics.push('toll_of_returning');
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.lockLineup(run));
  const g = run.fight.game;
  g.phase = 'battle'; g.turn = 'player'; g.extra.player = null;
  Engine.fillUses(g);
  run.sanity = run.maxSanity;
  fell(g, 1);
  const n0 = run.sanity;
  Run.raise(run);
  assert.equal(n0 - run.sanity, 6, 'not without the Bell');
});

test('The Bell Tower’s Fee Box: an Overhaul’s parts are halved, rounded down', () => {
  const run = descent(['funeral_bell', 'toll_of_returning'], { start: 'works' });
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  const g = run.fight.game;
  g.phase = 'battle'; g.turn = 'player'; g.extra.player = null;
  Engine.fillUses(g);
  run.parts = 10;
  const machine = g.pieces.find(p => p.owner === 'player' && (g.mods.player.overhaul || []).indexOf(p.type) >= 0);
  machine.alive = false;
  const ev = Run.useAction(run, 'overhaul', machine.id);
  assert.ok(ev, Run.overhaulWhy(run));
  assert.equal(10 - run.parts, 2, 'three parts, one back');
  assert.equal(ev.partsSpent, 2);
  assert.deepEqual(fired(ev, 'tollReturning').map(e => [e.data.kind, e.data.back]), [['parts', 1]]);
});

/* ---------- The Broken Spring's branches ---------- */
// The Works: a 7 at full steam on (4, 3) beats a 2 on (3, 3) and rolls on; a 6 (4, 4) with 1 steam and a 4 (4, 2) with
// none are engines within the Spring's two squares of (3, 3).
const WORKS = { brokenSpring: 1, steam: true, engines: ['warlord', 'captain', 'major'] };
function rolled(mods, steam) {
  const st = steam || [1, 0];
  const s = hand([['warlord', 4, 3, { steam: Engine.STEAM_FULL }], ['captain', 4, 4, { steam: st[0] }], ['major', 4, 2, { steam: st[1] }], ['banner', 5, 5]],
    [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 5]], { player: Object.assign({}, WORKS, mods) });
  go(s, 'p0', 3, 3);
  assert.equal(s.extra.player && s.extra.player.src, 'steam', 'the roll-on is armed');
  return s;
}
test('The Spring-Loaded Valve: each steam the Spring passes sends one more a copy, the emptiest engine in reach first', () => {
  for (const revised of [false, true]) {
    const rv = revised ? { xf_brokenSpring: 1 } : {};
    // The classic Spring ends the turn, and the engines that stood still build their steam as it ends.
    const built = revised ? 0 : 1;
    const plain = rolled(rv);
    const p0 = Engine.useAction(plain, 'player', 'brokenSpring', 'p1');
    assert.ok(p0);
    assert.deepEqual([B(plain, 'p1').steam, B(plain, 'p2').steam || 0], [2 + built, built]);
    assert.equal(fired(p0, 'dividedCurrent').length, 0);
    for (const k of [1, 2]) {
      const s = rolled(Object.assign(M('dividedCurrent', k), rv));
      const ev = Engine.useAction(s, 'player', 'brokenSpring', 'p1');
      assert.ok(ev);
      assert.equal(B(s, 'p1').steam, 2 + built, 'the Spring’s own steam');
      assert.equal(B(s, 'p2').steam, k + built, 'the emptiest in reach takes the rest');
      assert.deepEqual(fired(ev, 'dividedCurrent').map(e => e.data.n), [k]);
      assert.equal(B(s, 'p0').steam || 0, 0, 'the rolling engine takes none');
      // The classic Spring spends the roll-on; the revised one keeps it.
      if (revised) { assert.equal(s.turn, 'player'); assert.equal(s.extra.player.src, 'steam'); }
      else assert.equal(s.turn, 'enemy');
    }
  }
  // Every engine in reach full: nothing more, and the Spring's own steam is refused as before.
  const full = rolled(M('dividedCurrent', 2, { xf_brokenSpring: 1 }), [2, 3]);
  const ev = Engine.useAction(full, 'player', 'brokenSpring', 'p1');
  assert.equal(B(full, 'p1').steam, 3);
  assert.equal(fired(ev, 'dividedCurrent').length, 0);
  // Out of reach: a third engine three squares off takes nothing.
  const far = hand([['warlord', 4, 3, { steam: Engine.STEAM_FULL }], ['captain', 4, 4, { steam: 0 }], ['major', 5, 1, { steam: 0 }], ['banner', 5, 5]],
    [['runner', 3, 3], ['banner', 0, 0], ['major', 0, 5]], { player: Object.assign({}, WORKS, M('dividedCurrent', 1, { xf_brokenSpring: 1 })) });
  go(far, 'p0', 3, 3);
  Engine.useAction(far, 'player', 'brokenSpring', 'p1');
  assert.deepEqual([B(far, 'p1').steam, B(far, 'p2').steam], [2, 0], 'the 6 takes both: the 4 is out of reach');
});

// Three engines stand still as a turn of yours ends: a 7 at full steam two squares from the furnace (a 6 with none), a 4
// at full steam three squares off. A 2 makes the turn's move.
function furnaceTurn(mods, chosen, more) {
  const s = hand([['warlord', 5, 0, { steam: Engine.STEAM_FULL }], ['captain', 5, 2, { steam: 0 }], ['major', 4, 4, { steam: Engine.STEAM_FULL }], ['runner', 4, 0], ['banner', 5, 5]].concat(more || []),
    [['runner', 0, 3], ['banner', 0, 0]], { player: Object.assign({}, WORKS, mods) });
  if (chosen) {
    s.phase = 'deploy';
    for (const id of chosen) assert.ok(Engine.deployAction(s, 'player', 'centralFurnace', id), id);
    s.phase = 'battle';
  }
  const ev = go(s, 'p3', 3, 0);
  assert.equal(s.turn, 'enemy');
  return { s, ev };
}
test('The Spring-Latched Firebox: steam built past full by an engine within two squares goes into the chosen furnace', () => {
  const plain = furnaceTurn({}, null);
  assert.deepEqual([B(plain.s, 'p0').steam, B(plain.s, 'p1').steam, B(plain.s, 'p2').steam], [3, 1, 3], 'built steam past full is lost');
  const { s, ev } = furnaceTurn(M('centralFurnace', 1), ['p1']);
  assert.deepEqual([B(s, 'p0').steam, B(s, 'p1').steam, B(s, 'p2').steam], [3, 2, 3], 'the 7’s spare steam stoked the furnace; the 4 is too far');
  const f = fired(ev, 'centralFurnace');
  assert.equal(f.length, 1);
  assert.deepEqual([f[0].ids, f[0].data.n, f[0].seen], [['p1'], 1, 'owner']);
  assert.deepEqual(s.memo.player.centralFurnace, { ids: ['p1'] });
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.centralFurnace, undefined, 'the furnace is yours to know');
  // Chosen but not held (or the Spring not held): nothing.
  const noSpring = furnaceTurn(Object.assign(M('centralFurnace', 1), { brokenSpring: 0 }), ['p1']);
  assert.equal(B(noSpring.s, 'p1').steam, 1);
  // The chooser: only engines, a copy each, chosen again to let go.
  const t = hand([['warlord', 5, 0], ['captain', 5, 2], ['runner', 4, 0], ['banner', 5, 5]], [['banner', 0, 0]], { player: Object.assign({}, WORKS, M('centralFurnace', 1)) });
  t.phase = 'deploy';
  assert.deepEqual(Engine.ACTIONS.centralFurnace.targets(Engine.viewFor(t, 'player'), 'player'), ['p0', 'p1']);
  assert.ok(!Engine.deployAction(t, 'player', 'centralFurnace', 'p2'), 'a runner is no engine');
  Engine.deployAction(t, 'player', 'centralFurnace', 'p0');
  Engine.deployAction(t, 'player', 'centralFurnace', 'p1');
  assert.deepEqual(Engine.furnacesOf(t, 'player'), ['p1'], 'one copy, one furnace: the last chosen');
  Engine.deployAction(t, 'player', 'centralFurnace', 'p1');
  assert.deepEqual(Engine.furnacesOf(t, 'player'), []);
  // Two copies, two furnaces: each engine's spare steam goes to the furnace in its own reach (a 6 beside the 4 is the
  // second).
  const two = furnaceTurn(M('centralFurnace', 2), ['p1', 'p5'], [['captain', 4, 5, { steam: 0 }]]);
  assert.deepEqual(Engine.furnacesOf(two.s, 'player'), ['p1', 'p5']);
  assert.deepEqual([B(two.s, 'p1').steam, B(two.s, 'p5').steam], [2, 2]);
  assert.deepEqual(fired(two.ev, 'centralFurnace').map(e => [e.ids, e.data.n]), [[['p1', 'p5'], 2]]);
  // One copy, the second chosen last: only it is a furnace.
  const one = furnaceTurn(M('centralFurnace', 1), ['p1', 'p5'], [['captain', 4, 5, { steam: 0 }]]);
  assert.deepEqual([B(one.s, 'p1').steam, B(one.s, 'p5').steam], [1, 2]);
});

/* ---------- The Duelist's Purse's branches ---------- */
// A descent's fight replaced by a position: your assassin (a soldier of the army) attacks a horror 7 and wins.
function duel(relics, unitOf, flags) {
  const run = descent(['duelists_purse'].concat(relics || []), { start: 'burglars', flags: flags || ['group:catalog'] });
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  const u = run.army.find(x => x.type === 'assassin');
  const g = hand([['assassin', 4, 2, { unit: unitOf === undefined ? u.uid : unitOf }], ['banner', 5, 5]], [['warlord', 3, 2], ['banner', 0, 0], ['runner', 0, 5]], { player: {} });
  run.fight.game = g;
  return { run, g, u };
}
const strike = (run, g) => Run.playerMove(run, Engine.legalMoves(g, 'player').find(m => m.pieceId === 'p0' && m.r === 3 && m.c === 2));
test('Crane’s Gold-Stitched Purse: the Purse’s bounty again a copy', () => {
  for (const k of [0, 1, 2]) {
    const { run, g } = duel(Array(k).fill('gilded_duel'));
    const s0 = run.silver;
    const ev = strike(run, g);
    assert.equal(ev.attack.result, 'attacker');
    assert.equal(run.silver - s0, 4 * (1 + k));
    assert.deepEqual(fired(ev, 'gildedDuel').map(e => e.data.amount), k ? [4 * k] : []);
  }
  // Its flag off: the Purse alone.
  const off = duel(['gilded_duel'], undefined, ['-gildedDuel']);
  const s0 = off.run.silver;
  strike(off.run, off.g);
  assert.equal(off.run.silver - s0, 4);
  // Without the Purse: nothing.
  const run = descent(['gilded_duel'], { start: 'burglars' });
  Run.enterNode(run, run.map.rows[0].find(x => x.kind === 'fight').id);
  assert.ok(Run.lockLineup(run));
  const g = hand([['assassin', 4, 2], ['banner', 5, 5]], [['warlord', 3, 2], ['banner', 0, 0], ['runner', 0, 5]], { player: {} });
  run.fight.game = g;
  const n0 = run.silver;
  assert.equal(fired(strike(run, g), 'gildedDuel').length, 0);
  assert.equal(run.silver, n0);
});

test('Crane’s Blank Coin: a soldier’s every third victory over a higher rank teaches it an ability a copy', () => {
  for (const k of [1, 2]) {
    let run = null, u = null;
    const had = [];
    for (let i = 0; i < 3; i++) {
      const d = duel(Array(k).fill('masters_duel'));
      if (run) { d.run.army = run.army; d.run.rng = run.rng; }
      run = d.run; u = run.army.find(x => x.uid === d.u.uid);
      had.push(u.quirks.length);
      const ev = strike(run, d.g);
      const f = fired(ev, 'mastersDuel');
      if (i < 2) { assert.equal(f.length, 0); assert.equal(u.dev.duels, i + 1); }
      else {
        assert.equal(u.dev.duels, 0, 'the count begins again');
        assert.ok(f.length >= 1 && f.length <= k, 'an ability a copy, where one fits');
        assert.equal(u.quirks.length, had[2] + f.length);
        assert.ok(f.every(e => typeof C.firedText(e, 'player', d.g) === 'string'));
      }
    }
  }
  // A piece of no soldier of the army (a borrowed piece, a copy): no count.
  const { run, g } = duel(['masters_duel'], null);
  strike(run, g);
  assert.ok(run.army.every(x => !(x.dev && x.dev.duels)));
  // Its flag off, or without the Purse: no count.
  const off = duel(['masters_duel'], undefined, ['-mastersDuel']);
  strike(off.run, off.g);
  assert.ok(!(off.u.dev && off.u.dev.duels));
});

/* ---------- Twin Graves' branches ---------- */
// Your 4 meets a horror's 4: both fall (or a 4 meets a 6 under the Wrenhaven Spirit Level).
function tie(mods, foe, more) {
  const s = hand([['major', 4, 2], ['major', 4, 3], ['banner', 5, 5]].concat(more || []), [[foe || 'major', 3, 2], ['major', 3, 3], ['banner', 0, 0]], { player: mods });
  const ev = go(s, 'p0', 3, 2);
  return { s, ev };
}
test('The Bench by Twin Graves: a tie in which both fall restores 4 sanity a copy, a levelled one too', () => {
  for (const k of [1, 2]) {
    const { ev } = tie({ twinGraves: 1, silentGraves: k });
    assert.equal(ev.attack.result, 'both');
    assert.deepEqual(fired(ev, 'silentGraves').map(e => e.data.sanity), [4 * k]);
    assert.deepEqual(fired(ev, 'twinGraves').map(e => e.data.silver), [6], 'the original benefit stands');
  }
  const lev = tie({ twinGraves: 1, silentGraves: 1, greatLeveller: 1 }, 'captain');
  assert.equal(lev.ev.attack.result, 'both');
  assert.equal(fired(lev.ev, 'silentGraves').length, 1);
  // Not without Twin Graves; not a win or a loss.
  assert.equal(fired(tie({ silentGraves: 1 }).ev, 'silentGraves').length, 0);
  assert.equal(fired(tie({ twinGraves: 1, silentGraves: 1 }, 'sapper').ev, 'silentGraves').length, 0);
  // Paid through the descent's purse.
  const run = descent(['twin_graves', 'silent_graves']);
  run.sanity = 10;
  Run.catalogPay(run, { fired: [{ rule: 'silentGraves', side: 'player', ids: ['p0'], data: { sanity: 4 } }] });
  assert.equal(run.sanity, 14);
});

test('The Spade at Twin Graves: the first soldier a copy in each fight to fall in such a tie comes back once the move is done', () => {
  for (const k of [1, 2]) {
    const { s, ev } = tie({ twinGraves: 1, openGraves: k });
    assert.equal(ev.attack.result, 'both');
    const f = fired(ev, 'openGraves');
    assert.equal(f.length, 1);
    assert.deepEqual(f[0].ids, ['p0']);
    const p = B(s, 'p0');
    assert.ok(p.alive && p.revealed);
    assert.deepEqual([p.r, p.c], [5, 0], 'the first free square of your back row');
    assert.ok(!B(s, 'e0').alive, 'the horror stays fallen');
    assert.equal(s.memo.player.openGraves, 1);
    assert.equal(Engine.viewFor(s, 'enemy').memo.player.graveMark, undefined);
    // A second tie in the same fight: a copy's worth only.
    myTurn(s);
    const ev2 = go(s, 'p1', 3, 3);
    assert.equal(ev2.attack.result, 'both');
    assert.equal(fired(ev2, 'openGraves').length, k === 1 ? 0 : 1);
    assert.equal(B(s, 'p1').alive, k === 2);
  }
  // A levelled tie; the horrors' attack (the soldier comes back as their move ends).
  const lev = tie({ twinGraves: 1, openGraves: 1, greatLeveller: 1 }, 'captain');
  assert.equal(fired(lev.ev, 'openGraves').length, 1);
  const theirs = hand([['major', 4, 2], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 0]], { player: { twinGraves: 1, openGraves: 1 } });
  theirs.turn = 'enemy';
  const te = go(theirs, 'e0', 4, 2);
  assert.equal(te.attack.result, 'both');
  assert.ok(B(theirs, 'p0').alive);
  // Not without Twin Graves; not a win or a loss; no room, no return and no use spent.
  assert.equal(fired(tie({ openGraves: 1 }).ev, 'openGraves').length, 0);
  const lost = tie({ twinGraves: 1, openGraves: 1 }, 'captain');
  assert.equal(lost.ev.attack.result, 'defender');
  assert.equal(fired(lost.ev, 'openGraves').length, 0);
  const crowd = [];
  for (let c = 0; c < 6; c++) for (const r of [4, 5]) if (!(r === 4 && (c === 2 || c === 3)) && !(r === 5 && c === 5)) crowd.push(['mine', r, c]);
  const full = tie({ twinGraves: 1, openGraves: 1 }, 'major', crowd);
  assert.equal(full.ev.attack.result, 'both');
  // The 4 that fell left (4, 2) free: it comes back there, the only free square of your rows.
  assert.deepEqual(fired(full.ev, 'openGraves').map(e => e.ids), [['p0']]);
  assert.deepEqual([B(full.s, 'p0').r, B(full.s, 'p0').c], [4, 2]);
});

test('The Spade at Twin Graves: the Twice-Signed Certificate rises first and the use is kept; the Rope follows a return', () => {
  // The Twice-Signed Certificate raises its own (a soldier of the army); the Spade at Twin Graves finds it standing and keeps its use.
  const s = hand([['major', 4, 2, { unit: 'u0' }], ['major', 4, 3, { unit: 'u1' }], ['banner', 5, 5]], [['major', 3, 2], ['major', 3, 3], ['banner', 0, 0]],
    { player: { twinGraves: 1, openGraves: 1, twoDeaths: 1 } });
  const ev = go(s, 'p0', 3, 2);
  assert.equal(fired(ev, 'twoDeaths').length, 1);
  assert.equal(fired(ev, 'openGraves').length, 0);
  assert.ok(B(s, 'p0').alive);
  assert.equal(s.memo.player.openGraves, undefined, 'the use is kept');
  // The Rope: a return by the Spade at Twin Graves is a fallen piece raised; the soldier beside its square falls in.
  const m = tie({ twinGraves: 1, openGraves: 1, funeralBell: 1, marchOfDead: 1, xf_marchOfDead: 1 }, 'major', [['runner', 5, 1]]);
  assert.equal(fired(m.ev, 'openGraves').length, 1);
  const march = fired(m.ev, 'marchOfDead');
  assert.equal(march.length, 1);
  assert.ok(march[0].ids.indexOf('p3') > 0, 'the 2 beside the back-row square');
  assert.deepEqual(of(m.s, 'marchOfDead').map(b => b.by), ['p3']);
});

/* ---------- Flags off ---------- */
test('E2: with the flags off a branch held gives nothing; with no branch held every rule is quiet', () => {
  const ids2 = Object.keys(E2);
  const off = C.relicEffects(['funeral_bell', 'broken_spring', 'duelists_purse', 'twin_graves'].concat(ids2), 'works', {});
  for (const [, flag] of Object.values(E2)) assert.ok(!off.mods[flag] && !off.run[flag], flag + ' off');
  const on = C.relicEffects(['funeral_bell', 'broken_spring', 'duelists_purse', 'twin_graves'].concat(ids2), 'works', Object.fromEntries(Object.values(E2).map(x => [x[1], true])));
  for (const [, flag] of Object.values(E2)) assert.equal(on.mods[flag] || on.run[flag], 1, flag + ' on');
  // A tie and a raising with only the bases: none of the branches' entries.
  const t = tie({ twinGraves: 1 });
  for (const f of ['silentGraves', 'openGraves']) assert.equal(fired(t.ev, f).length, 0);
  const r = raised({ funeralBell: 1 });
  assert.equal(fired(r.ev, 'marchOfDead').length, 0);
});
