'use strict';
/* Pass 1 groundwork: views, ids and the one builder of combat options (docs/ROGUELIKE.md 3.3, 3.7, 8). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const Players = require('../tools/playbot/players.js');

const ARMY16 = { warlord: 1, captain: 1, colonel: 1, major: 2, sapper: 2, runner: 3, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 };
const QUIRK_POOL = ['steady', 'sense', 'quick', 'wary', 'fleet', 'grudge', 'rally', 'twofaced', 'creeping', 'barbed', 'slayer', 'iron', 'shade', 'marked'];

function hand(player, enemy, preset) {
  const s = Engine.createGame(preset || 'skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  return s;
}

/* A random 8×8 fight with random abilities, doctrines and disguises on both sides (quirks: which sides carry abilities). */
function randomFight(seed, opt) {
  opt = opt || {};
  const rng = Engine.makeRng(seed);
  const pickMods = () => {
    const m = {};
    if (rng() < 0.3) m.formation = true;
    if (rng() < 0.25) m.pack = ['runner', 'seer', 'sapper'];
    if (rng() < 0.15) m.tiesWin = true;
    if (rng() < 0.2) m.masks = 2;
    if (rng() < 0.15) m.unreadable = true;
    if (rng() < 0.1) m.exposeOne = true;
    if (rng() < 0.1) m.wardsMove = true;
    return m;
  };
  const b = Engine.BOARDS.f4a;
  const s = Engine.createGame(Object.assign({}, b, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: pickMods(), enemy: pickMods() }, seed: (rng() * 4e9) >>> 0 }));
  for (const side of ['enemy', 'player']) {
    Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
    if ((opt.quirks || ['player', 'enemy']).includes(side)) {
      for (const p of s.pieces.filter(q => q.owner === side)) if (rng() < 0.4) p.quirks.push(QUIRK_POOL[Math.floor(rng() * QUIRK_POOL.length)]);
    }
    for (const p of s.pieces.filter(q => q.owner === side)) {
      if (s.mods[side].masks && rng() < 0.3) {
        const faces = Engine.TYPES.filter(t => s.armies[side][t] && t !== p.type);
        Engine.setMask(s, p.id, faces[Math.floor(rng() * faces.length)]);
      }
    }
  }
  Engine.startBattle(s);
  return { s, rng };
}

/* A quick move for random play: an attack half the time when there is one (so pieces get revealed), else any move. */
function randomMove(s, rng) {
  const moves = Engine.legalMoves(s, s.turn);
  if (!moves.length) return null;
  const att = moves.filter(m => m.attack);
  const pool = att.length && rng() < 0.5 ? att : moves;
  return pool[Math.floor(rng() * pool.length)];
}

/* Every check that a view leaks nothing the side may not know. */
function checkView(s, side) {
  const v = Engine.viewFor(s, side);
  for (const k of Object.keys(v)) assert.ok(Engine.VIEW_TOP.includes(k), 'view has a field outside the whitelist: ' + k);
  for (const q of v.pieces) {
    const p = Engine.byId(s, q.id);
    const allowed = q.owner === side ? Engine.VIEW_OWN : Engine.VIEW_PUBLIC;
    for (const k of Object.keys(q)) assert.ok(allowed.includes(k), `piece field outside the whitelist: ${k}`);
    if (q.owner === side) continue;
    assert.equal('mask' in q, false);
    assert.ok([null, 'start', 'fight', 'rule'].includes(q.seen));
    if (!p.revealed) {
      // A hidden piece: never its type, never its abilities; a disguise shows only its false face, as seen at the start.
      if (p.mask && p.alive) { assert.equal(q.type, p.mask); assert.equal(q.seen, 'start'); assert.notEqual(q.type, 'banner'); }
      else assert.equal(q.type, null);
      assert.deepEqual(q.quirks, []);
    } else {
      assert.equal(q.type, p.type);
      if (q.seen !== 'fight') assert.deepEqual(q.quirks, []);
    }
    if (s.mods[q.owner].unreadable && !p.revealed) assert.ok(!q.moved && !q.movedFar && !q.far && !q.steps);
  }
  for (const q of v.pieces) {
    if (!q.killedBy) continue;
    const p = Engine.byId(s, q.id), k = Engine.byId(s, p.killerId);
    assert.ok(k && (k.owner === side || k.revealed), 'killedBy names a killer that is face down');
  }
  return v;
}

test('views: a view never carries a hidden piece’s type, abilities or disguise (300 random fights)', () => {
  let checked = 0;
  for (let g = 0; g < 300; g++) {
    const { s, rng } = randomFight(5000 + g);
    let plies = 0;
    while (s.phase === 'battle' && plies++ < 80) {
      checkView(s, 'player'); checkView(s, 'enemy'); checked += 2;
      const m = plies % 10 === 0 ? AI.chooseMove(Engine.viewFor(s, s.turn), { rng }) : randomMove(s, rng);
      if (!m) break;
      Engine.applyMove(s, m);
    }
  }
  assert.ok(checked > 10000);
});

test('views: mods, lake grid, armies and facts are copies', () => {
  const s = hand([['captain', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  s.mods.enemy.pack = ['runner'];
  s.facts.player.e0 = ['mine'];
  const v = Engine.viewFor(s, 'player');
  v.mods.player.tiesWin = true; v.mods.enemy.pack.push('captain'); v.lakeGrid[0] = 1; v.armies.enemy.sapper = 9; v.facts.e0.push('banner');
  assert.equal(s.mods.player.tiesWin, false);
  assert.deepEqual(s.mods.enemy.pack, ['runner']);
  assert.equal(s.lakeGrid[0], 0);
  assert.notEqual(s.armies.enemy.sapper, 9);
  assert.deepEqual(s.facts.player.e0, ['mine']);
});

test('views: seen is start, fight or rule; a disguise looks like a Marked piece', () => {
  const s = hand([['captain', 5, 0], ['runner', 5, 1], ['major', 5, 2], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  s.armies.player = { captain: 1, runner: 1, major: 1, banner: 1 };
  s.phase = 'deploy';
  s.mods.player.masks = 1;
  Engine.byId(s, 'p2').quirks = ['marked'];
  assert.ok(Engine.setMask(s, 'p1', 'captain'));
  Engine.startBattle(s);
  const v = Engine.viewFor(s, 'enemy');
  const masked = v.pieces.find(p => p.id === 'p1'), marked = v.pieces.find(p => p.id === 'p2');
  assert.deepEqual(Object.keys(masked).sort(), Object.keys(marked).sort());
  assert.equal(masked.seen, 'start'); assert.equal(marked.seen, 'start');
  assert.equal(masked.revealed, true); assert.equal(masked.type, 'captain');
  assert.deepEqual(marked.quirks, [], 'a piece known from the start shows no abilities');
  // An Eye sees as a rule does; the tide too; a fight as a fight.
  const t = hand([['captain', 4, 1], ['runner', 6, 1], ['banner', 7, 7]], [['sapper', 1, 1], ['banner', 0, 7]], 'battle');
  t.eyes = [[3, 1]]; t.lakeGrid[3 * 8 + 1] = 1;
  Engine.eyesLook(t);
  assert.equal(Engine.byId(t, 'p0').seen, 'rule');
  assert.equal(Engine.viewFor(t, 'enemy').pieces.find(p => p.id === 'p0').seen, 'rule');
  t.tide = 2; t.turnCount = 1;
  Engine.applyMove(t, { pieceId: 'p1', r: 6, c: 2 });
  const ev = Engine.applyMove(t, { pieceId: 'e0', r: 2, c: 1 });
  assert.ok(ev.tide.length === 2);
  assert.equal(Engine.byId(t, 'e1').seen, 'rule');
  const u = hand([['captain', 3, 2], ['banner', 5, 5]], [['sapper', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  Engine.applyMove(u, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(Engine.byId(u, 'p0').seen, 'fight');
  assert.equal(Engine.viewFor(u, 'player').pieces.find(p => p.id === 'e0').seen, 'fight');
});

test('views: abilities become public once a fight reveals the piece, and only then', () => {
  // An Ironclad 7: a 1 cannot strike it down. Hidden, or seen by an Eye, the horrors cannot know that.
  const s = hand([['warlord', 3, 2], ['banner', 5, 5], ['runner', 5, 0]], [['warlord', 2, 2], ['assassin', 2, 3], ['banner', 0, 5]]);
  Engine.byId(s, 'p0').quirks = ['iron'];
  assert.deepEqual(Engine.viewFor(s, 'enemy').pieces.find(p => p.id === 'p0').quirks, []);
  Engine.reveal(s, Engine.byId(s, 'p0'), 'eye');
  const eyed = Engine.viewFor(s, 'enemy').pieces.find(p => p.id === 'p0');
  assert.equal(eyed.seen, 'rule');
  assert.deepEqual(eyed.quirks, [], 'an Eye shows the rank, not the ability');
  assert.equal(AI.estimate(Engine.viewFor(s, 'enemy'), 'e1', 'p0'), 1, 'the horrors think the 1 wins');
  // The same 7, Wary too, attacks their 7 and draws back: revealed by a fight, its abilities are public.
  const t = hand([['warlord', 3, 2], ['banner', 5, 5], ['runner', 5, 0]], [['warlord', 2, 2], ['assassin', 2, 3], ['banner', 0, 5]]);
  Engine.byId(t, 'p0').quirks = ['iron', 'wary'];
  t.phase = 'deploy';
  Engine.startBattle(t);
  const ev = Engine.applyMove(t, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(ev.attack.result, 'withdrew');
  const seen = Engine.viewFor(t, 'enemy').pieces.find(p => p.id === 'p0');
  assert.equal(seen.seen, 'fight');
  assert.deepEqual(seen.quirks, ['iron', 'wary']);
  // So the horrors' odds now know their 1 cannot strike it down, as the engine says.
  assert.equal(Engine.resolve(t, Engine.byId(t, 'e1'), Engine.byId(t, 'p0')), 'defender');
  assert.equal(AI.estimate(Engine.viewFor(t, 'enemy'), 'e1', 'p0'), 0);
});

test('views: killedBy is hidden once the killer is face down again (Shade)', () => {
  const s = hand([['captain', 3, 2], ['banner', 5, 5], ['runner', 5, 0]], [['major', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(Engine.viewFor(s, 'enemy').pieces.find(p => p.id === 'e0').killedBy, 'captain');
  const t = hand([['captain', 3, 2], ['banner', 5, 5], ['runner', 5, 0]], [['major', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  Engine.byId(t, 'p0').quirks = ['shade'];
  Engine.applyMove(t, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(Engine.byId(t, 'p0').revealed, false);
  assert.equal(Engine.viewFor(t, 'enemy').pieces.find(p => p.id === 'e0').killedBy, null);
  assert.equal(Engine.viewFor(t, 'player').pieces.find(p => p.id === 'e0').killedBy, 'captain', 'the killer’s own side knows');
});

test('views: steps and far are public; an unreadable side shows none', () => {
  const s = hand([['runner', 6, 0], ['captain', 6, 3], ['banner', 7, 7]], [['sapper', 0, 0], ['banner', 0, 7]], 'battle');
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 0 });
  let q = Engine.viewFor(s, 'enemy').pieces.find(p => p.id === 'p0');
  assert.equal(q.steps, 1); assert.equal(q.far, 3);
  s.mods.player.unreadable = true;
  q = Engine.viewFor(s, 'enemy').pieces.find(p => p.id === 'p0');
  assert.equal(q.steps, 0); assert.equal(q.far, 0); assert.equal(q.moved, false);
});

test('ids carry no type: shuffled by a seeded permutation, the same for the same game', () => {
  const N = 200, bannerAt = {};
  for (let i = 0; i < N; i++) {
    const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: ARMY16, enemy: ARMY16 }, seed: 777 + i * 7919 }));
    const rng = Engine.makeRng(31 + i);
    Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
    const b = s.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
    bannerAt[b.id] = (bannerAt[b.id] || 0) + 1;
    // Every id is used once, with the side's prefix.
    const ids = s.pieces.map(p => p.id).sort();
    assert.deepEqual(ids, Array.from({ length: 16 }, (_, k) => 'e' + k).sort());
  }
  // e0 is the Volume about one time in 16 (12.5 of 200), and no id is the Volume much more often than chance.
  assert.ok((bannerAt.e0 || 0) >= 3 && (bannerAt.e0 || 0) <= 30, 'e0 was the Volume ' + (bannerAt.e0 || 0) + ' times');
  assert.ok(Math.max(...Object.values(bannerAt)) <= 30);
  assert.ok(Object.keys(bannerAt).length >= 12);
  // Deterministic: the same game and layout give the same ids, and nextRand is untouched.
  const mk = () => {
    const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: ARMY16, enemy: ARMY16 }, seed: 99 }));
    Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', Engine.makeRng(5)));
    return s;
  };
  const a = mk(), b = mk();
  assert.deepEqual(a.pieces.map(p => p.id + p.type), b.pieces.map(p => p.id + p.type));
  assert.equal(a.rngState, Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: ARMY16, enemy: ARMY16 }, seed: 99 })).rngState);
});

test('no disguise shows the Volume’s face', () => {
  const army = { warlord: 1, captain: 1, runner: 2, mine: 1, banner: 1 };
  const s = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, maxTurns: 40, lakes: Engine.BOARDS.small.lakes, armies: { player: army, enemy: army }, mods: { player: { masks: 2 } } });
  Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', Engine.makeRng(2)));
  const runner = s.pieces.find(p => p.owner === 'player' && p.type === 'runner');
  assert.equal(Engine.canMask(s, runner, 'banner'), false);
  assert.equal(Engine.setMask(s, runner.id, 'banner'), false);
  assert.equal(Engine.setMask(s, runner.id, 'captain'), true);
});

test('odds agree with the engine: the attacker’s view puts full weight on resolve() whenever the defender is known', () => {
  let checked = 0;
  const cat = r => (r === 'attacker' || r === 'capture') ? 'win' : r === 'defender' ? 'lose' : 'tie';
  for (let g = 0; g < 150; g++) {
    // The horrors carry no abilities, as in the game; the player's pieces carry random ones.
    const { s, rng } = randomFight(9000 + g, { quirks: ['player'] });
    let plies = 0;
    while (s.phase === 'battle' && plies++ < 90) {
      for (const side of ['player', 'enemy']) {
        const v = Engine.viewFor(s, side);
        const belief = AI.beliefs(v);
        const was = s.turn; v.turn = side; s.turn = side;
        const moves = Engine.legalMoves(v, side).filter(m => m.attack);
        s.turn = was;
        for (const m of moves) {
          const att = Engine.byId(s, m.pieceId), def = Engine.byId(s, m.attack), dv = v.pieces.find(p => p.id === def.id);
          if (!def.revealed) continue;                       // a disguise is not knowing
          // Known: the defender's own abilities and its friends' Rallying are public to the attacker.
          const pub = q => !q.quirks.length || (q.revealed && q.seen === 'fight');
          if (!pub(def)) continue;
          const nearRally = Engine.DIRS.some(([dr, dc]) => { const f = Engine.pieceAt(s, def.r + dr, def.c + dc); return f && f.owner === def.owner && f !== att && Engine.hasQuirk(f, 'rally') && !pub(f); });
          if (nearRally) continue;
          // The attacker's square as if it stood there for the attack (a step or a run ends next to the defender).
          const real = Engine.outcome(att.type, def.type, Engine.fightOpts(s, att, def));
          const o = Deduce.attackOdds(att.type, Deduce.distOf(belief, dv), Engine.fightOpts(v, att.id, def.id));
          assert.ok(Math.abs(o[cat(real)] - 1) < 1e-9, `odds ${JSON.stringify(o)} but the engine says ${real}`);
          if (m.r === def.r && m.c === def.c && Math.abs(m.r - att.r) + Math.abs(m.c - att.c) >= 1) {
            const est = AI.estimate(v, att.id, def.id, belief);
            assert.equal(est, cat(real) === 'win' ? 1 : 0);
          }
          checked++;
        }
      }
      const m = randomMove(s, rng);
      if (!m) break;
      const att = Engine.byId(s, m.pieceId), def = m.attack && Engine.byId(s, m.attack);
      const expect = def ? Engine.resolve(s, att, def) : null;
      const ev = Engine.applyMove(s, m);
      // applyMove resolves through the same builder.
      if (def) assert.ok(ev.attack.result === expect || (ev.attack.result === 'withdrew' && ev.attack.would === expect));
    }
  }
  assert.ok(checked > 500, 'only ' + checked + ' known attacks checked');
});

test('the AI counts Rallying (one builder for every odds)', () => {
  const s = hand([['major', 3, 2], ['banner', 5, 5], ['runner', 5, 0]], [['major', 2, 2], ['seer', 1, 2], ['banner', 0, 5]]);
  Engine.reveal(s, Engine.byId(s, 'p0'), 'fight');
  s.turn = 'enemy';
  assert.equal(AI.estimate(Engine.viewFor(s, 'enemy'), 'e0', 'p0'), 0);   // a tie
  Engine.byId(s, 'e1').quirks = ['rally'];
  assert.equal(Engine.resolve(s, Engine.byId(s, 'e0'), Engine.byId(s, 'p0')), 'attacker');
  assert.equal(AI.estimate(Engine.viewFor(s, 'enemy'), 'e0', 'p0'), 1);
  // A hidden Rallying friend of the defender is not counted in the attacker's odds: it is not public.
  const t = hand([['major', 3, 2], ['seer', 4, 2], ['banner', 5, 5]], [['major', 2, 2], ['banner', 0, 5]]);
  Engine.byId(t, 'p1').quirks = ['rally'];
  Engine.reveal(t, Engine.byId(t, 'p0'), 'fight');
  const v = Engine.viewFor(t, 'enemy');
  assert.deepEqual(Engine.fightOpts(v, 'e0', 'p0').defQuirks, []);
  assert.deepEqual(Engine.fightOpts(t, 'e0', 'p0').defQuirks, ['steady']);
});

test('dead code is gone: no gaze, lantern or ward-sense', () => {
  for (const k of ['extraGaze', 'sapperGaze', 'lantern']) assert.equal(k in Engine.MOD_DEFAULTS, false, k);
  assert.equal(Engine.senseAround, undefined);
  assert.equal(Engine.useLantern, undefined);
  assert.equal(AI.posQuirks, undefined);
  assert.equal('lanternLeft' in Engine.createGame('skirmish'), false);
});

test('the bot samples its worlds from the player’s view, never the true state', () => {
  const { s } = randomFight(4242, { quirks: ['enemy'] });
  for (const p of s.pieces.filter(q => q.owner === 'enemy')) { p.secret = 'hidden-' + p.type; p.unit = 'u-' + p.type; }
  s.rngState = 123456789;
  s.facts.enemy.p0 = ['mine'];
  const belief = Players.playerBelief(s);
  const w = Players.sampleWorld(s, belief, Engine.makeRng(3));
  assert.ok(w);
  const json = JSON.stringify(w);
  assert.ok(!/hidden-|"u-/.test(json), 'a hidden field of the true state reached the world');
  assert.notEqual(w.rngState, s.rngState);
  assert.deepEqual(w.facts.enemy, {});
  for (const p of w.pieces.filter(q => q.owner === 'enemy')) {
    const real = Engine.byId(s, p.id);
    if (!real.revealed || real.seen !== 'fight') assert.deepEqual(p.quirks, []);
    assert.equal(p.mask, null);
    assert.ok(Engine.INFO[p.type]);
  }
  // The world plays: a rollout runs on it.
  let n = 0;
  while (w.phase === 'battle' && n++ < 20) Engine.applyMove(w, AI.chooseMove(Engine.viewFor(w, w.turn), { rng: Engine.makeRng(n) }));
});
