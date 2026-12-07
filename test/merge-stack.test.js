'use strict';
/* The merge of the stacking pass (docs/STACKING.md) with the expeditions' themes (docs/EXPEDITIONS.md): the
 * expeditions' own abilities (the Order's tide-marks, the Works' Boiler) declare how their copies stack and are read
 * as counts; the expeditions' rank boosts (Underdogs, a backstab) and their tie claims (Hold the line, Barnacled) meet
 * the stacked contests (Ironclad's levels, the one strongest tie claim); the Binding keeps every copy; and with one copy
 * of everything each expedition rule is what it was. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { lakes: [], eyes: [], armies: { player: {}, enemy: {} } }));
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player'; Engine.fillUses(s);
  return s;
}
const byId = (s, id) => Engine.byId(s, id);

test('the expeditions’ own abilities declare how they stack, and stay out of the common pool', () => {
  for (const q of ['boiler', 'drowned', 'barnacled', 'hollow']) {
    const st = C.QUIRKS[q].stack;
    assert.ok(st && typeof st.line === 'function', q);
    assert.ok(st.line(2).indexOf('x2') >= 0, q);
    assert.ok(C.EARNABLE.indexOf(q) < 0, q);
  }
  assert.equal(C.QUIRKS.boiler.stack.max, 1, 'one Boiler makes an engine; another adds nothing');
});

test('Drowned x2 rises twice a fight; Drowned x1 once, as before', () => {
  for (const n of [1, 2]) {
    const s = hand([['runner', 4, 3], ['major', 7, 0], ['banner', 7, 7]], [['captain', 3, 3], ['captain', 3, 5], ['runner', 0, 0], ['banner', 0, 7]], { player: { drowned: true } });
    byId(s, 'p0').quirks = Array(n).fill('drowned');
    let rose = 0;
    for (let k = 0; k < 3; k++) {
      const p = byId(s, 'p0');
      if (!p.alive) break;
      // Walk the runner into a captain: it falls, and rises while it has risings left.
      const foe = s.pieces.find(q => q.owner === 'enemy' && q.alive && q.type === 'captain');
      s.turn = 'player'; s.extra = { player: null, enemy: null }; s.movedThisTurn = { player: [], enemy: [] };
      p.r = foe.r + 1; p.c = foe.c;
      Engine.applyMove(s, { pieceId: 'p0', r: foe.r, c: foe.c });
      if (byId(s, 'p0').alive) rose++;
    }
    assert.equal(rose, n, `Drowned x${n}`);
  }
});

test('Hollow is a level, as Grudge is: x1 takes a plain killer but not an Ironclad one; x2 takes an Ironclad x1', () => {
  assert.equal(Engine.outcome('captain', 'major', { defQuirks: ['hollow'] }), 'both');
  assert.equal(Engine.outcome('captain', 'major', { attQuirks: ['iron'], defQuirks: ['hollow'] }), 'attacker');
  assert.equal(Engine.outcome('captain', 'major', { attQuirks: ['iron'], defQuirks: ['hollow', 'hollow'] }), 'both');
  const works = Object.assign({}, Engine.MOD_DEFAULTS, { engines: ['warlord', 'captain'] });
  assert.equal(Engine.outcome('captain', 'major', { attMods: works, defQuirks: ['hollow'] }), 'attacker', 'an engine shrugs off one');
  assert.equal(Engine.outcome('captain', 'major', { attMods: works, defQuirks: ['hollow', 'hollow'] }), 'both', 'not two');
});

test('Barnacled claims ties at its count, against Steady at its own; Hold the line claims one', () => {
  const s = hand([['major', 4, 3], ['banner', 7, 7], ['runner', 7, 0]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 7]]);
  byId(s, 'p0').quirks = ['barnacled', 'barnacled'];
  byId(s, 'e0').quirks = ['steady'];
  assert.equal(Engine.outcome('major', 'major', Engine.fightOpts(s, 'e0', 'p0')), 'defender', 'Barnacled x2 beats Steady x1');
  byId(s, 'e0').quirks = ['steady', 'steady'];
  assert.equal(Engine.outcome('major', 'major', Engine.fightOpts(s, 'e0', 'p0')), 'both', 'equal claims: a tie');
  byId(s, 'p0').quirks = [];
  s.mods.player.orders = true; s.orders = { player: 'hold' };
  byId(s, 'e0').quirks = [];
  assert.equal(Engine.outcome('major', 'major', Engine.fightOpts(s, 'e0', 'p0')), 'defender', 'Hold the line wins the tie');
  byId(s, 'e0').quirks = ['steady', 'steady'];
  assert.equal(Engine.outcome('major', 'major', Engine.fightOpts(s, 'e0', 'p0')), 'attacker', 'Steady x2 beats the order’s one');
});

test('Underdogs and a backstab raise the rank Ironclad’s levels read', () => {
  const s = hand([['sapper', 2, 3], ['banner', 7, 7]], [['colonel', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { backstab: true } });
  const o = Engine.fightOpts(s, 'p0', 'e0');
  assert.equal(Engine.outcome('sapper', 'colonel', o), 'both', 'a 3 from behind fights as a 5');
  byId(s, 'e0').quirks = ['iron'];
  assert.equal(Engine.outcome('sapper', 'colonel', Engine.fightOpts(s, 'p0', 'e0')), 'both', 'Ironclad does not hold against a 5 that ties it');
  // A 3 striking from behind a 4 (as a 5) beats it; Ironclad x2 asks two ranks, so the 5 only ties it.
  const t = hand([['sapper', 2, 3], ['banner', 7, 7]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 7]], { player: { backstab: true } });
  assert.equal(Engine.outcome('sapper', 'major', Engine.fightOpts(t, 'p0', 'e0')), 'attacker');
  byId(t, 'e0').quirks = ['iron', 'iron'];
  assert.equal(Engine.outcome('sapper', 'major', Engine.fightOpts(t, 'p0', 'e0')), 'both');
});

test('Giant-killer’s ladder never strikes an engine; the 1 never takes a Walking Engine', () => {
  const works = Object.assign({}, Engine.MOD_DEFAULTS, { engines: ['warlord', 'captain'] });
  assert.equal(Engine.outcome('major', 'captain', { attQuirks: ['slayer', 'slayer'], defMods: works }), 'defender');
  assert.equal(Engine.outcome('major', 'captain', { attQuirks: ['slayer', 'slayer'] }), 'attacker');
  assert.equal(Engine.outcome('major', 'major', { attQuirks: ['slayer'], defQuirks: ['boiler'] }), 'both', 'a Boiler is an engine');
  assert.equal(Engine.outcome('assassin', 'warlord', { defMods: works }), 'defender');
});

test('the Binding keeps every copy of both pieces’ abilities, and a held tide-mark may come again', () => {
  const run = Run.newRun({ seed: 7, start: 'order' });
  run.act = 1; run.newFloor = false; run.screen = 'camp'; run.pending = {};
  const rs = run.army.filter(u => u.type === 'assassin' || u.type === 'martyr' || u.type === 'runner');
  const [a, b] = rs.filter(u => Engine.INFO[u.type].mover).slice(0, 2);
  a.quirks = ['steady', 'steady']; b.quirks = ['steady', 'wary'];
  assert.equal(Run.bindWhy(run, a.uid, b.uid), null);
  Run.bind(run, a.uid, b.uid);
  const k = run.army.find(u => u.uid === a.uid);
  assert.equal(k.quirks.filter(q => q === 'steady').length >= 3, true, 'three Steady');
  assert.ok(k.quirks.indexOf('wary') >= 0);
  // The tide's marks: the Order's three, and the five more the base rules add (C.tideMarksFor, js/expansions.js).
  const tide = C.tideMarksFor(run.flags);
  assert.deepEqual(tide.slice(0, 3), C.TIDE_MARKS);
  assert.equal(tide.length, 8);
  assert.ok(k.quirks.some(q => tide.indexOf(q) >= 0), 'a tide-mark');
  // A piece that holds every mark that fits it is still marked by the tide (a copy), never handed a common ability
  // instead; under the classic rules, the Order's three.
  for (const flags of [undefined, ['classic']]) {
    let marked = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const r = Run.newRun({ seed, start: 'order', flags });
      r.act = 1; r.newFloor = false; r.screen = 'camp'; r.pending = {};
      const marks = C.tideMarksFor(r.flags);
      const [x, y] = r.army.filter(u => Engine.INFO[u.type].mover && u.type !== 'warlord').slice(0, 2);
      x.quirks = marks.filter(q => C.QUIRKS[q].fits(x.type)); y.quirks = [];
      const held = x.quirks.length;
      assert.ok(held >= 3, x.type + ' holds the marks');
      Run.bind(r, x.uid, y.uid);
      const kk = r.army.find(u => u.uid === x.uid);
      if (kk.quirks.filter(q => marks.indexOf(q) >= 0).length === held + 1) marked++;
    }
    assert.equal(marked, 6, flags ? 'classic' : 'the base rules');
  }
});

test('the Workshop: a second Boiler adds nothing and is refused; armour is fitted again as a copy', () => {
  const run = Run.newRun({ seed: 3, start: 'works' });
  run.act = 1; run.newFloor = false; run.screen = 'camp'; run.pending = {}; run.parts = 40;
  const u = Run.addUnit(run, 'major');
  assert.equal(Run.fitWhy(run, u.uid, 'boiler'), null);
  Run.fit(run, u.uid, 'boiler');
  assert.ok(Run.fitWhy(run, u.uid, 'boiler'));
  assert.equal(Run.fitWhy(run, u.uid, 'armour'), null);
  Run.fit(run, u.uid, 'armour');
  assert.equal(Run.fitWhy(run, u.uid, 'armour'), null, 'Steady stacks');
  Run.fit(run, u.uid, 'armour');
  assert.equal(u.quirks.filter(q => q === 'steady').length, 2);
});

test('every expedition’s doctrine stays a switch or its own count, never doubled by the Twin Glass', () => {
  for (const [id, P] of Object.entries(C.STARTS)) {
    const one = C.relicEffects([], id).mods, two = C.relicEffects([C.GLASS, C.GLASS], id).mods;
    for (const k of Object.keys(P.mods || {})) assert.deepEqual(two[k], one[k], `${id}.${k}`);
  }
  assert.equal(C.relicEffects([], 'dig').mods.demolish, 2);
  assert.equal(C.relicEffects([], 'grandarmy').mods.steel, 1, 'Steel is the Grand Army’s');
  assert.ok(!C.relicEffects([], 'burglars').mods.steel);
});
