'use strict';
/* Pass 1 groundwork: views, ids and the one builder of combat options (docs/ROGUELIKE.md 3.3, 3.7, 8). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const Players = require('../tools/playbot/players.js');
const C = require('../js/content.js');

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
  assert.equal(s.mods.player.tiesWin, 0);   // a count since stacking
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
  t.tide = true;
  Engine.applyMove(t, { pieceId: 'p1', r: 6, c: 2 });
  t.openingArmy = { enemy: 2 };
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
          if (belief.pieces[def.id] && belief.pieces[def.id].doubted) continue;   // nor a face a disguise may wear (AI.faceDoubt)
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

/* ---------- Stage 2: the rule registry (docs/ROGUELIKE.md 3.2-3.9, 7, 8) ---------- */

// Probe rules for the tests below: each is active only on a side whose mods carry its id, which no game but
// these tests sets, so they change nothing elsewhere.
const PROBE = { calls: [] };
Engine.defineRule({
  id: 'probeCount',
  on: Object.fromEntries(Engine.EVENTS.map(e => [e, (s, ctx, side) => { PROBE.calls.push({ e, side, ctx }); }])),
});
Engine.defineRule({
  id: 'probeOnce', on: { revealed: (s, ctx) => ({ ids: [ctx.piece.id] }) },
});
Engine.defineRule({
  id: 'probeArm', uses: () => 2,
  on: {
    moved(s, ctx, side, fx) {
      // Its own printed limit: two uses a fight (your turn has no cap of moves to stop it).
      if (ctx.side !== side || !(Engine.usesLeft(s, side, 'probeArm') > 0)) return;
      fx.arm(side, { lock: { only: s.mods[side].probeArm }, src: 'probeArm' });
      fx.spend(side, 'probeArm');
      return { ids: [s.mods[side].probeArm] };
    },
  },
});
// A chain: probeChainA reveals one piece after a move (its reveal fires at depth 1); probeChainB answers that
// reveal by revealing another (depth 2 would follow); probeChainC answers only the second, which is cut.
Engine.defineRule({ id: 'probeChainA', depth: 1, on: { afterMove(s, ctx, side, fx) { if (ctx.side === side) { fx.reveal(s.mods[side].probeChainA[0]); return {}; } } } });
Engine.defineRule({ id: 'probeChainB', depth: 1, on: { revealed(s, ctx, side, fx) { if (ctx.piece.id === s.mods[side].probeChainB[0]) { fx.reveal(s.mods[side].probeChainB[1]); return {}; } } } });
Engine.defineRule({ id: 'probeChainC', depth: 1, on: { revealed(s, ctx, side) { if (ctx.piece.id === s.mods[side].probeChainC) return { ids: [ctx.piece.id] }; } } });

test('registry: defineRule refuses a rule that would chain too deep, a repeated id and an unknown event', () => {
  assert.throws(() => Engine.defineRule({ id: 'tooDeepRule', depth: 2, on: {} }), /chain too deep/);
  assert.throws(() => Engine.defineRule({ id: 'shade' }), /twice/);
  assert.throws(() => Engine.defineRule({ id: 'noSuchEvent', on: { lunch() {} } }), /no such event/);
});

test('registry: each event fires once per occurrence, acting side first', () => {
  const s = hand([['captain', 3, 2], ['runner', 5, 0], ['banner', 5, 5]], [['major', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  s.phase = 'deploy';
  s.armies = { player: { captain: 1, runner: 1, banner: 1 }, enemy: { major: 1, runner: 1, banner: 1 } };
  s.mods.player.probeCount = true; s.mods.enemy.probeCount = true;
  const count = (e, side) => PROBE.calls.filter(c => c.e === e && (!side || c.side === side)).length;
  PROBE.calls = [];
  Engine.startBattle(s);
  for (const e of ['deploy', 'fightStart']) assert.equal(count(e), 2, e + ' reaches each side once');
  assert.equal(PROBE.calls[0].side, 'player');
  // A plain move: moved, afterMove and turnEnd, once each (per side holding the rule).
  PROBE.calls = [];
  Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 0 });
  assert.deepEqual(['moved', 'afterMove', 'turnEnd'].map(e => count(e)), [2, 2, 2]);
  assert.equal(count('attackResolved') + count('killed') + count('revealed'), 0);
  assert.equal(PROBE.calls[0].side, 'player', 'the acting side’s rules first');
  // An attack: both revealed (once each), attackResolved once, killed once for the one that fell.
  PROBE.calls = [];
  Engine.applyMove(s, { pieceId: 'e1', r: 1, c: 0 });
  PROBE.calls = [];
  Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(count('revealed'), 4);   // two pieces, each seen by both sides' probe
  assert.equal(count('attackResolved'), 2);
  assert.equal(count('killed'), 2);
  assert.equal(PROBE.calls.find(c => c.e === 'killed').ctx.piece.id, 'e0');
  // The fight's end: fightEnd once.
  const u = hand([['captain', 1, 5], ['banner', 5, 5]], [['runner', 3, 0], ['banner', 0, 5]]);
  u.mods.player.probeCount = true;
  PROBE.calls = [];
  Engine.applyMove(u, { pieceId: 'p0', r: 0, c: 5 });
  assert.equal(u.reason, 'banner');
  assert.equal(count('fightEnd'), 1);
  assert.equal(count('turnEnd'), 0, 'a fight that ends ends no turn');
  // A rule that fires (returns an entry) does so once an event per move, however often the event comes.
  const t = hand([['captain', 3, 2], ['banner', 5, 5]], [['major', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  t.mods.player.probeOnce = true;
  const e2 = Engine.applyMove(t, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(e2.reveals.length, 2);
  assert.equal(e2.fired.filter(f => f.rule === 'probeOnce').length, 1);
});

test('registry: every reveal passes through reveal(), so ev.reveals is complete', () => {
  const t = hand([['captain', 4, 1], ['runner', 6, 1], ['banner', 7, 7]], [['sapper', 1, 1], ['banner', 0, 7]], 'battle');
  t.eyes = [[3, 1]]; t.lakeGrid[3 * 8 + 1] = 1;
  t.tide = true;
  const a = Engine.applyMove(t, { pieceId: 'p1', r: 6, c: 2 });
  assert.deepEqual(a.reveals, ['p0'], 'the Eye');
  t.openingArmy = { enemy: 2 };
  const b = Engine.applyMove(t, { pieceId: 'e0', r: 2, c: 1 });
  assert.deepEqual(b.reveals.slice().sort(), ['e1', 'p2'], 'the tide');
  const c = Engine.applyMove(t, { pieceId: 'p0', r: 4, c: 0 });
  assert.deepEqual(c.reveals, [], 'a plain move');
});

test('registry: fx.arm refuses when no legal move exists under the lock, and the use is kept', () => {
  // The lock names a piece that is boxed in: nothing is armed, the use stays, the turn passes, the report says why.
  const s = hand([['captain', 3, 2], ['sapper', 5, 0], ['mine', 4, 0], ['mine', 5, 1], ['banner', 5, 5]], [['major', 0, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  s.mods.player.probeArm = 'p1';
  Engine.fillUses(s);
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });
  const f = ev.fired.find(e => e.rule === 'probeArm');
  assert.equal(f.data.refused, 'no legal move');
  assert.equal(s.uses.player.probeArm, 2);
  assert.equal(s.extra.player, null);
  assert.equal(s.turn, 'enemy');
  assert.ok(!ev.free);
  // Locked to a piece that can move: armed, spent, and only that piece may make the extra move.
  const t = hand([['captain', 3, 2], ['runner', 5, 0], ['banner', 5, 5]], [['major', 0, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  t.mods.player.probeArm = 'p1';
  Engine.fillUses(t);
  const e2 = Engine.applyMove(t, { pieceId: 'p0', r: 2, c: 2 });
  assert.ok(e2.free);
  assert.equal(t.turn, 'player');
  assert.equal(t.uses.player.probeArm, 1);
  assert.deepEqual(Engine.legalMoves(t, 'player').map(m => m.pieceId).filter((x, i, a) => a.indexOf(x) === i), ['p1']);
  // The view agrees with the engine on the lock (the AI picks only legal moves).
  const v = Engine.viewFor(t, 'player');
  assert.deepEqual(Engine.legalMoves(v, 'player').length, Engine.legalMoves(t, 'player').length);
  assert.equal(AI.chooseMove(v, { rng: Engine.makeRng(1) }).pieceId, 'p1');
  // The extra move is a move like any other; then the turn passes once no use is left (your turn has no cap of moves).
  const e3 = Engine.applyMove(t, { pieceId: 'p1', r: 4, c: 0 });
  assert.ok(e3.free, 'the rule arms again on its own move (a different event occurrence)');
  Engine.applyMove(t, { pieceId: 'p1', r: 3, c: 0 });
  assert.equal(t.turn, 'enemy', 'the third move ends the turn: no use was left');
});

test('registry: a firing cut at depth 2 is reported as chained too deep, never dropped', () => {
  const s = hand([['captain', 5, 2], ['banner', 5, 5]], [['major', 0, 2], ['runner', 0, 0], ['sapper', 1, 4], ['banner', 0, 5]]);
  s.mods.player.probeChainA = ['e0'];
  s.mods.player.probeChainB = ['e0', 'e1'];
  s.mods.player.probeChainC = 'e1';
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 2 });
  const deep = ev.fired.filter(e => e.data.tooDeep);
  assert.equal(deep.length, 1);
  assert.equal(deep[0].rule, 'probeChainC');
  assert.equal(C.firedText(deep[0], 'player', s), 'probeChainC: no effect, chained too deep.');
  assert.deepEqual(ev.reveals, ['e0', 'e1']);
});

test('the shipped rules never chain too deep, never throw, and every fight ends (200 fights, every rule on both sides)', () => {
  const ALL = { anyWithdraw: 2, sapperWithdraw: true, extraWithdraw: 1, exposeOne: true, caseFiles: 3, forward: 2, sleight: 2, raise: 2, formation: true, masks: 2 };
  let fired = 0;
  for (let g = 0; g < 200; g++) {
    const rng = Engine.makeRng(31337 + g);
    const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f2b, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: ALL, enemy: ALL }, seed: (rng() * 4e9) >>> 0 }));
    for (const side of ['enemy', 'player']) {
      Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
      for (const p of s.pieces.filter(q => q.owner === side)) if (rng() < 0.5) p.quirks.push(['shade', 'marked', 'wary'][Math.floor(rng() * 3)]);
    }
    const start = { fired: [] };
    Engine.startBattle(s, start);
    let all = start.fired.slice(), plies = 0, perTurn = 0, lastTurn = null;
    while (s.phase === 'battle' && plies++ < 400) {
      const side = s.turn;
      for (const id of ['forward', 'sleight', 'raise']) {
        if (!Engine.canAction(s, side, id) || rng() < 0.6) continue;
        const ts = Engine.ACTIONS[id].targets(Engine.viewFor(s, side), side);
        const ev = Engine.useAction(s, side, id, ts[Math.floor(rng() * ts.length)]);
        assert.ok(ev, id + ' with a target its own view offered');
        all = all.concat(ev.fired);
      }
      if (s.phase !== 'battle') break;
      const m = plies % 7 === 0 ? AI.chooseMove(Engine.viewFor(s, side), { rng }) : randomMove(s, rng);
      if (!m) break;
      const ev = Engine.applyMove(s, m);
      all = all.concat(ev.fired);
      perTurn = lastTurn === side ? perTurn + 1 : 1; lastTurn = side;
      // The horrors' turn holds three moves at most; yours has no cap (the owner, 7 December 2026).
      if (side === 'enemy') assert.ok(perTurn <= 3, 'the horrors made more than three moves in one turn');
    }
    if (s.phase === 'over') assert.ok(['player', 'enemy', 'draw'].includes(s.winner));
    assert.ok(!all.some(e => e.data.tooDeep), 'chained too deep with the shipped rules');
    for (const e of all) for (const o of ['player', 'enemy']) {
      const t = C.firedText(e, o, s);
      assert.ok(t && t.length <= 100, `${e.rule}: "${t}" (${t.length})`);
    }
    fired += all.length;
  }
  assert.ok(fired > 1000);
});

test('ported rules: Shade hides its piece after a kill and the horrors forget it; not on a capture, not defending', () => {
  const s = hand([['captain', 3, 2], ['banner', 5, 5], ['runner', 5, 0]], [['major', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  Engine.byId(s, 'p0').quirks = ['shade'];
  Engine.learn(s, 'enemy', 'p0', ['mine'], 'test');
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });
  const p = Engine.byId(s, 'p0');
  assert.equal(p.revealed, false); assert.equal(p.seen, null);
  assert.equal(ev.shaded, 'p0');
  assert.equal(s.facts.enemy.p0, undefined, 'forgotten');
  assert.equal(s.factWhy.enemy.p0, undefined);
  const f = ev.fired.find(e => e.rule === 'shade');
  assert.ok(f && f.seen === 'all');
  assert.match(C.firedText(f, 'enemy', s), /their piece/);
  // Defending, a Shade that wins stays seen.
  const t = hand([['major', 3, 2], ['banner', 5, 5]], [['captain', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  Engine.byId(t, 'e0').quirks = ['shade'];
  Engine.applyMove(t, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(Engine.byId(t, 'e0').revealed, true);
});

test('ported rules: withdrawals (the seer, Wary, the sappers, the shared pool) as before, the pool public in uses', () => {
  const s = hand([['seer', 7, 0], ['sapper', 7, 3], ['runner', 7, 6], ['banner', 0, 7]], [['major', 6, 0], ['major', 6, 3], ['major', 6, 6], ['banner', 0, 0]], 'battle');
  Engine.byId(s, 'p2').quirks = ['wary'];
  s.phase = 'deploy';
  s.armies = { player: { seer: 1, sapper: 1, runner: 1, banner: 1 }, enemy: { major: 3, banner: 1 } };
  s.mods.player.extraWithdraw = 1; s.mods.player.sapperWithdraw = true; s.mods.player.anyWithdraw = 1;
  Engine.startBattle(s);
  assert.deepEqual(['p0', 'p1', 'p2'].map(id => Engine.byId(s, id).withdraws), [2, 1, 1]);
  assert.equal(s.uses.player.anyWithdraw, 1);
  assert.equal(Engine.viewFor(s, 'enemy').uses.player.anyWithdraw, 1, 'the pool is public');
  const go = (id, r, c) => { s.turn = 'player'; return Engine.applyMove(s, { pieceId: id, r, c }); };
  let ev = go('p1', 6, 3);
  assert.equal(ev.attack.result, 'withdrew'); assert.ok(!ev.attack.byLantern);
  // The sapper's draw-back is spent by the one withdraw rescue and fires as the rule that gave it (review fix).
  assert.equal(ev.fired.find(e => e.rule === 'sapperWithdraw').ids[0], 'p1');
  ev = go('p1', 6, 3);
  assert.equal(ev.attack.result, 'withdrew'); assert.ok(ev.attack.byLantern, 'the sapper’s own is spent: the pool saves it');
  assert.equal(ev.fired.find(e => e.rule === 'anyWithdraw').data.left, 0);
  assert.equal(s.uses.player.anyWithdraw, 0);
  ev = go('p1', 6, 3);
  assert.equal(ev.attack.result, 'defender');
  ev = go('p2', 6, 6);
  assert.equal(ev.attack.result, 'withdrew', 'Wary');
  assert.equal(ev.fired[0].rule, 'wary');
});

test('ported rules: Marked and the Leaf reveal at the start (seen start); the Leaf never picks a Marked or disguised piece', () => {
  for (let k = 0; k < 40; k++) {
    const s = hand([['captain', 5, 0], ['runner', 5, 1], ['major', 5, 2], ['sapper', 5, 3], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
    s.armies.player = { captain: 1, runner: 1, major: 1, sapper: 1, banner: 1 };
    s.phase = 'deploy'; s.ruleRng = 1000 + k;
    s.mods.player.exposeOne = true; s.mods.player.masks = 1;
    Engine.byId(s, 'p0').quirks = ['marked'];
    Engine.setMask(s, 'p1', 'captain');
    const ev = { fired: [] };
    const notes = Engine.startBattle(s, ev);
    assert.equal(Engine.byId(s, 'p0').seen, 'start');
    const exp = notes.find(n => n.kind === 'exposed');
    assert.ok(exp && ['p2', 'p3', 'p4'].includes(exp.id), 'the Leaf picks a piece that is neither Marked nor disguised');
    assert.equal(Engine.byId(s, exp.id).seen, 'start');
    assert.ok(notes.find(n => n.kind === 'marked' && n.id === 'p0' && n.rule === 'marked'));
    assert.deepEqual(ev.reveals.slice().sort(), ['p0', exp.id].sort());
  }
});

test('ported rules: the Asylum’s Case files reveal that many horrors at the start, never the Volume, with no budget', () => {
  for (let n = 0; n <= 3; n++) {
    const s = hand([['captain', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['runner', 0, 1], ['major', 0, 2], ['seer', 0, 3], ['banner', 0, 5]]);
    s.armies.enemy = { sapper: 1, runner: 1, major: 1, seer: 1, banner: 1 };
    s.phase = 'deploy'; s.mods.player.caseFiles = n; s.mods.player.exposeOne = true;
    Engine.byId(s, 'p0').quirks = ['marked'];
    const rng0 = s.rngState;
    const ev = { fired: [] };
    const notes = Engine.startBattle(s, ev);
    const files = notes.filter(x => x.kind === 'casefile');
    assert.equal(files.length, n);
    for (const f of files) {
      const p = Engine.byId(s, f.id);
      assert.equal(p.owner, 'enemy'); assert.notEqual(p.type, 'banner'); assert.equal(p.seen, 'rule');
      assert.equal(Engine.viewFor(s, 'enemy').pieces.find(q => q.id === f.id).seen, 'rule', 'the horrors know it is known');
    }
    assert.equal(new Set(files.map(f => f.id)).size, n);
    assert.equal(s.rngState, rng0, 'the rules’ dice, not nextRand');
    assert.equal(ev.reveals.filter(id => id[0] === 'e').length, n);
  }
  assert.equal(Engine.createGame('skirmish').ruleRng === Engine.createGame(Object.assign({}, Engine.PRESETS.skirmish, { armies: { player: {}, enemy: {} }, seed: 5 })).ruleRng, false);
});

test('ported rules: through the Run, Case files come from a fightStart rule and still cost sanity', () => {
  const Run = require('../js/run.js');
  const run = Run.newRun({ seed: 4, start: 'asylum' });
  run.mastersSlain = 2;
  Run.enterNode(run, run.map.rows[0].find(n => n.kind === 'fight').id); Run.lockLineup(run);
  assert.equal(run.fight.game.mods.player.caseFiles, 2);
  const s0 = run.sanity;
  const res = Run.beginFight(run);
  assert.equal(res.notes.filter(n => n.kind === 'casefile').length, 2);
  assert.ok(res.reveals.length >= 2);
  assert.ok(run.sanity <= s0);
  assert.equal(run.fight.game.mods.enemy.caseFiles, 0, 'a track, never the horrors’');
});

test('facts and zones: learn writes facts with their reasons; forget deletes zones whole (the Lodger’s shuffle)', () => {
  const s = hand([['captain', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['runner', 0, 1], ['major', 0, 2], ['mine', 0, 3], ['banner', 0, 5]]);
  Engine.learn(s, 'player', 'e0', ['banner', 'mine'], 'test');
  assert.deepEqual(s.facts.player.e0, ['banner', 'mine']);
  assert.deepEqual(s.factWhy.player.e0, [{ rule: 'test', out: ['banner', 'mine'] }]);
  Engine.learn(s, 'player', { ids: ['e0', 'e1', 'e2'], type: 'runner', n: 1 }, null, 'test');
  Engine.learn(s, 'player', { ids: ['e3', 'e4'], type: 'mine', n: 1 }, null, 'test');
  assert.equal(Engine.viewFor(s, 'player').zones.length, 2);
  assert.equal(Engine.viewFor(s, 'enemy').zones.length, 0, 'a side sees only its own zones');
  // The Lodger's shuffle: its hidden horrors trade places, so every zone over them goes whole.
  s.rngState = 5;
  assert.ok(Engine.shuffleHidden(s, 'enemy'));
  assert.deepEqual(s.zones.player, []);
  assert.equal(s.facts.player.e0, undefined);
  // A cleared trap leaves the zone and lowers its count.
  const t = hand([['sapper', 1, 3], ['banner', 5, 5]], [['mine', 0, 3], ['runner', 0, 1], ['banner', 0, 5]]);
  Engine.learn(t, 'player', { ids: ['e0', 'e1', 'e2'], type: 'mine', n: 1 }, null, 'test');
  Engine.applyMove(t, { pieceId: 'p0', r: 0, c: 3 });
  assert.deepEqual(t.zones.player, [{ ids: ['e1', 'e2'], type: 'mine', n: 0, why: 'test' }]);
});

/* Brute force over every arrangement of the hidden pieces, with facts and zones. */
function bruteZones(pieces, army, facts, zones) {
  const remaining = Object.assign({}, army);
  for (const p of pieces) if (p.revealed) remaining[p.type]--;
  const hidden = pieces.filter(p => p.alive && !p.revealed);
  const counts = {}; let total = 0;
  for (const p of hidden) counts[p.id] = {};
  const pick = {};
  (function rec(i) {
    if (i === hidden.length) {
      for (const z of zones) if (z.ids.filter(id => pick[id] === z.type).length !== z.n) return;
      total++;
      for (const p of hidden) counts[p.id][pick[p.id]] = (counts[p.id][pick[p.id]] || 0) + 1;
      return;
    }
    const p = hidden[i];
    for (const t of Engine.TYPES) {
      if (!(remaining[t] > 0)) continue;
      if (p.moved && !Engine.INFO[t].mover) continue;
      if ((facts[p.id] || []).includes(t)) continue;
      remaining[t]--; pick[p.id] = t; rec(i + 1); remaining[t]++;
    }
  })(0);
  for (const id in counts) for (const t in counts[id]) counts[id][t] /= total;
  return counts;
}

test('Deduce with zones matches brute force', () => {
  const army = { captain: 1, sapper: 2, runner: 2, mine: 2, banner: 1 };
  const bag = Object.entries(army).flatMap(([t, n]) => Array.from({ length: n }, () => t));
  const rng = Engine.makeRng(11);
  let checked = 0;
  for (let trial = 0; trial < 60; trial++) {
    const truth = bag.slice().sort(() => rng() - 0.5);
    const pieces = truth.map((t, i) => ({ id: 'x' + i, alive: true, revealed: false, type: null, moved: Engine.INFO[t].mover && rng() < 0.3, movedFar: false, _t: t }));
    for (const p of pieces) if (rng() < 0.15) { p.revealed = true; p.type = p._t; }
    const facts = {};
    for (const p of pieces) if (!p.revealed && rng() < 0.3) facts[p.id] = Engine.TYPES.filter(t => t !== p._t && rng() < 0.3);
    const zones = [];
    for (let z = 0; z < 2; z++) {
      const ids = pieces.filter(p => !p.revealed && rng() < 0.5).map(p => p.id);
      if (!ids.length) continue;
      const type = ['runner', 'mine', 'sapper'][Math.floor(rng() * 3)];
      zones.push({ ids, type, n: ids.filter(id => pieces.find(p => p.id === id)._t === type).length });
    }
    const fast = Deduce.deduce(pieces, army, facts, { zones });
    assert.equal(fast.relaxed, false);
    const slow = bruteZones(pieces, army, facts, zones);
    for (const id in slow) for (const t of Engine.TYPES) {
      assert.ok(Math.abs((fast.pieces[id].probs[t] || 0) - (slow[id][t] || 0)) < 1e-9, `trial ${trial} ${id} ${t}`);
      checked++;
    }
  }
  assert.ok(checked > 1000);
});

test('Deduce relaxes movement first, then faces from the start, and keeps rule facts and zones', () => {
  const army = { captain: 1, runner: 1, mine: 1, banner: 1 };
  // A trap that moved (a bluff): the movement fact goes, the rule fact (not the captain) stays.
  const pieces = [
    { id: 'a', alive: true, revealed: false, type: null, moved: true },
    { id: 'b', alive: true, revealed: false, type: null, moved: true },
    { id: 'c', alive: true, revealed: false, type: null, moved: true },
    { id: 'd', alive: true, revealed: false, type: null, moved: false },
  ];
  const d = Deduce.deduce(pieces, army, { a: ['captain'] });
  assert.equal(d.relaxed, true);
  assert.deepEqual(d.dropped, ['far', 'moved']);
  assert.equal(d.pieces.a.probs.captain || 0, 0, 'the rule fact is kept');
  // A false face from the start (a disguise) that contradicts a zone: the face goes, the zone stays.
  const q = [
    { id: 'a', alive: true, revealed: true, type: 'captain', seen: 'start' },
    { id: 'b', alive: true, revealed: false, type: null },
    { id: 'c', alive: true, revealed: false, type: null },
    { id: 'd', alive: true, revealed: false, type: null },
  ];
  const e = Deduce.deduce(q, army, {}, { zones: [{ ids: ['a', 'b'], type: 'captain', n: 0 }] });
  assert.deepEqual(e.dropped, ['far', 'moved', 'start']);
  assert.equal(e.pieces.a.probs.captain || 0, 0);
  assert.equal(e.pieces.b.probs.captain || 0, 0);
});

/* Every fact and zone the player holds is true of the true state. */
function checkTruth(s) {
  for (const id in s.facts.player) {
    const p = Engine.byId(s, id);
    if (!p.alive || p.revealed) continue;
    if (s.facts.player[id].includes(p.type)) return `fact on ${id} excludes its true type ${p.type}`;
  }
  for (const z of s.zones.player) {
    const n = z.ids.filter(id => Engine.byId(s, id).type === z.type).length;
    if (n !== z.n) return `zone over ${z.ids} holds ${n} ${z.type}, not ${z.n}`;
  }
  const v = Engine.viewFor(s, 'player');
  const d = Deduce.deduce(v.pieces.filter(p => p.owner === 'enemy'), v.armies.enemy, v.facts, { zones: v.zones });
  if (d.relaxed) return 'deduce relaxed';
  for (const p of s.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed && !(d.pieces[p.id].probs[p.type] > 0)) return `true type ${p.type} of ${p.id} has no weight`;
  return null;
}
function tradeFight(seed, naive) {
  const rng = Engine.makeRng(seed);
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: {}, enemy: { sleight: 6 } }, seed: (rng() * 4e9) >>> 0 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
  Engine.startBattle(s);
  let plies = 0, trades = 0;
  while (s.phase === 'battle' && plies++ < 120) {
    // The player learns true things: a few exclusions and a zone now and then.
    const hidden = s.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed);
    if (hidden.length && rng() < 0.3) {
      const p = hidden[Math.floor(rng() * hidden.length)];
      // A few coarse kinds of fact (as rules give them: "a mover", "rank 4 or lower", ...), so the classes stay few.
      const kinds = [['mine', 'banner'], ['warlord', 'captain', 'colonel'], ['runner', 'seer', 'assassin', 'martyr'], ['mine']].filter(k => !k.includes(p.type));
      Engine.learn(s, 'player', p.id, kinds[Math.floor(rng() * kinds.length)], 'test');
    }
    if (hidden.length > 2 && s.zones.player.length < 2 && rng() < 0.1) {
      const ids = hidden.filter(() => rng() < 0.5).map(p => p.id);
      const type = ['runner', 'mine', 'major', 'sapper'][Math.floor(rng() * 4)];
      if (ids.length) Engine.learn(s, 'player', { ids, type, n: ids.filter(id => Engine.byId(s, id).type === type).length }, null, 'test');
    }
    if (s.turn === 'enemy' && Engine.canAction(s, 'enemy', 'sleight') && rng() < 0.3) {
      const ts = Engine.ACTIONS.sleight.targets(Engine.viewFor(s, 'enemy'), 'enemy');
      const t = ts[Math.floor(rng() * ts.length)];
      if (naive) { const a = Engine.byId(s, t.a), b = Engine.byId(s, t.b); [a.type, b.type] = [b.type, a.type]; }
      else assert.ok(Engine.useAction(s, 'enemy', 'sleight', t));
      trades++;
    }
    const bad = checkTruth(s);
    if (bad) return { bad, trades };
    const m = randomMove(s, rng);
    if (!m) break;
    Engine.applyMove(s, m);
  }
  return { bad: checkTruth(s), trades };
}

test('Deduce never contradicts the truth with facts, zones and the Burglars’ unseen trades (and the check catches stale facts)', () => {
  let trades = 0;
  for (let g = 0; g < 40; g++) {
    const r = tradeFight(777 + g, false);
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    trades += r.trades;
  }
  assert.ok(trades > 40, 'only ' + trades + ' trades');
  // With the facts not rewritten (a bare swap), the same check finds a stale fact or zone.
  let caught = 0;
  for (let g = 0; g < 40; g++) if (tradeFight(777 + g, true).bad) caught++;
  assert.ok(caught > 5, 'the stale-fact check caught only ' + caught);
});

test('trade: the other side’s notes become the intersection over the public set; disguises stay on their squares', () => {
  const s = hand([['captain', 5, 0], ['runner', 5, 1], ['major', 5, 2], ['seer', 4, 2], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  s.mods.player.sleight = 1; Engine.fillUses(s);
  Engine.byId(s, 'p3').moved = true;   // moved: not in the public set, its facts untouched
  Engine.learn(s, 'enemy', 'p0', ['mine', 'banner', 'runner'], 'x');
  Engine.learn(s, 'enemy', 'p1', ['mine', 'banner'], 'x');
  Engine.learn(s, 'enemy', 'p3', ['mine', 'banner', 'captain'], 'x');
  assert.deepEqual(Engine.sleightEligible(s, 'player').sort(), ['p0', 'p1', 'p2', 'p4']);
  assert.ok(Engine.sleight(s, 'player', 'p0', 'p1'));
  // p2 and the book held no facts, so the intersection is empty: every note on the set is void.
  for (const id of ['p0', 'p1', 'p2', 'p4']) assert.equal(s.facts.enemy[id], undefined);
  assert.deepEqual(s.facts.enemy.p3, ['mine', 'banner', 'captain']);
  // With facts on every piece of the set, what all of them shared survives.
  const t = hand([['captain', 5, 0], ['runner', 5, 1], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  t.mods.player.sleight = 1; Engine.fillUses(t);
  for (const id of ['p0', 'p1', 'p2']) Engine.learn(t, 'enemy', id, ['seer', 'martyr'], 'x');
  Engine.learn(t, 'enemy', 'p1', ['captain'], 'x');
  Engine.sleight(t, 'player', 'p0', 'p1');
  for (const id of ['p0', 'p1', 'p2']) assert.deepEqual(t.facts.enemy[id], ['seer', 'martyr']);
  assert.equal(t.factWhy.enemy.p0[0].rule, 'sleight');
  // Targets are checked against the side's own view: a piece that moved cannot trade.
  const u = hand([['captain', 5, 0], ['runner', 5, 1], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  u.mods.player.sleight = 1; Engine.fillUses(u);
  Engine.byId(u, 'p0').moved = true;
  assert.equal(Engine.useAction(u, 'player', 'sleight', { a: 'p0', b: 'p1' }), null);
  assert.equal(Engine.useAction(u, 'player', 'sleight', { a: 'p1', b: 'p2' }), null, 'never the book');
});

test('actions: Forward! through the registry; a free move that empties the other side ends the fight at once', () => {
  const s = hand([['captain', 3, 2], ['runner', 5, 0], ['banner', 5, 5]], [['runner', 2, 2], ['mine', 0, 0], ['banner', 0, 5]]);
  s.mods.player.forward = 1; Engine.fillUses(s);
  assert.ok(Engine.canAction(s, 'player', 'forward'));
  const ev = Engine.useAction(s, 'player', 'forward', null);
  assert.equal(ev.fired[0].rule, 'forward');
  assert.equal(s.uses.player.forward, 0);
  assert.equal(Engine.viewFor(s, 'enemy').extra.player.src, 'forward', 'the extra-move state is public');
  const e2 = Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });   // the horrors' last mover falls
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 'player'); assert.equal(s.reason, 'movers');
  assert.ok(!e2.free);
  // Raise: a fallen piece rises face down on the back row; the target is checked (never the book).
  const t = hand([['captain', 3, 2], ['runner', 5, 0], ['banner', 5, 5]], [['major', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  t.mods.player.raise = 1; Engine.fillUses(t);
  Engine.byId(t, 'p0').alive = false; Engine.byId(t, 'p0').revealed = true;
  Engine.learn(t, 'enemy', 'p0', ['mine'], 'x');
  assert.equal(Engine.useAction(t, 'player', 'raise', 'p2'), null);
  const r = Engine.useAction(t, 'player', 'raise', 'p0');
  assert.ok(r);
  const p = Engine.byId(t, 'p0');
  assert.ok(p.alive && !p.revealed && p.r === 5);
  assert.equal(t.facts.enemy.p0, undefined, 'forgotten');
  assert.equal(t.uses.player.raise, 0);
  assert.equal(Engine.canAction(t, 'player', 'raise'), false);
});

test('explain names what decided a fight, and ev.attack.by carries it', () => {
  const by = (a, d, o) => Engine.explain(a, d, o).by;
  assert.deepEqual(by('assassin', 'warlord'), ['exception']);
  assert.deepEqual(by('sapper', 'mine'), ['sapper']);
  assert.deepEqual(by('warlord', 'assassin', { defQuirks: ['iron'] }), []);
  assert.deepEqual(by('assassin', 'warlord', { defQuirks: ['iron'] }), ['exception', 'iron']);
  assert.deepEqual(by('major', 'major', { attQuirks: ['steady'], attSteady: ['formation'] }), ['formation']);
  assert.deepEqual(by('major', 'major', { defMods: Object.assign({}, Engine.MOD_DEFAULTS, { tiesWin: true }) }), ['tiesWin']);
  assert.deepEqual(by('major', 'martyr'), ['martyr']);
  assert.deepEqual(by('sapper', 'mine', { defQuirks: ['barbed'] }), ['sapper', 'barbed']);
  const s = hand([['captain', 3, 2], ['runner', 3, 3], ['banner', 5, 5]], [['captain', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  s.mods.player.formation = true;
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(ev.attack.result, 'attacker');
  assert.deepEqual(ev.attack.by, ['formation']);
});

test('firedFor drops a rule seen only by its holder for the other side; every shipped rule has its sentence', () => {
  const ev = { fired: [{ rule: 'x', side: 'player', ids: [], data: {}, seen: 'owner' }, { rule: 'y', side: 'player', ids: [], data: {}, seen: 'all' }] };
  assert.deepEqual(Engine.firedFor(ev, 'player').map(e => e.rule), ['x', 'y']);
  assert.deepEqual(Engine.firedFor(ev, 'enemy').map(e => e.rule), ['y']);
  for (const id of ['withdraw', 'anyWithdraw', 'shade', 'marked', 'exposeOne', 'caseFiles', 'forward', 'sleight', 'raise']) assert.equal(typeof C.FIRED[id], 'function', id);
});

test('the stalemate score uses the share of strength still standing: a swarm hiding its pieces no longer wins on count', () => {
  const play = (playerArmy, enemyArmy, playerLost, enemyLost) => {
    const cols = 8, rows = 8;
    const s = Engine.createGame({ cols, rows, deployRows: 2, maxTurns: 1, lakes: [], armies: { player: playerArmy, enemy: enemyArmy } });
    const lay = (side, army) => {
      const out = []; let i = 0;
      const rowsOf = side === 'enemy' ? [0, 1] : [7, 6];
      for (const t of Engine.TYPES) for (let k = 0; k < (army[t] || 0); k++, i++) out.push({ type: t, r: rowsOf[Math.floor(i / cols)], c: i % cols });
      return out;
    };
    Engine.placeArmy(s, 'enemy', lay('enemy', enemyArmy)); Engine.placeArmy(s, 'player', lay('player', playerArmy));
    Engine.startBattle(s);
    const kill = (side, types) => { for (const t of types) Engine.byId(s, s.pieces.find(p => p.owner === side && p.alive && p.type === t).id).alive = false; };
    kill('player', playerLost); kill('enemy', enemyLost);
    const shares = { player: Engine.strengthShare(s, 'player'), enemy: Engine.strengthShare(s, 'enemy') };
    return { winner: shares.player > shares.enemy ? 'player' : shares.enemy > shares.player ? 'enemy' : 'draw', shares };
  };
  // A host of officers (5+4+1 = 10) loses its 2; a swarm of runners (10) loses two. More movers stand on the swarm's
  // side (8 to 2), but the host keeps 9/10 of its strength and the swarm 8/10.
  let r = play({ warlord: 1, captain: 1, runner: 1, banner: 1 }, { runner: 10, banner: 1 }, ['runner'], ['runner', 'runner']);
  assert.equal(r.winner, 'player');
  assert.ok(Math.abs(r.shares.player - 0.9) < 1e-9 && Math.abs(r.shares.enemy - 0.8) < 1e-9);
  // A wave of 15 that has lost a third of its strength loses to a host that has lost a quarter.
  r = play({ major: 4, banner: 1 }, { runner: 15, banner: 1 }, ['major'], ['runner', 'runner', 'runner', 'runner', 'runner']);
  assert.equal(r.winner, 'player', JSON.stringify(r.shares));
  // Equal shares are a draw.
  r = play({ major: 2, banner: 1 }, { runner: 4, banner: 1 }, ['major'], ['runner', 'runner']);
  assert.equal(r.winner, 'draw');
  // Higher ranks weigh more: losing the 7 costs more than losing three 2s.
  r = play({ warlord: 1, runner: 5, banner: 1 }, { warlord: 1, runner: 5, banner: 1 }, ['warlord'], ['runner', 'runner', 'runner']);
  assert.equal(r.winner, 'enemy');
  // A piece that enters mid-fight counts from its entry.
  const s = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, maxTurns: 40, lakes: [], armies: { player: { runner: 1, banner: 1 }, enemy: { runner: 1, banner: 1 } } });
  Engine.placeArmy(s, 'player', [{ type: 'runner', r: 5, c: 0 }, { type: 'banner', r: 5, c: 5 }]);
  Engine.placeArmy(s, 'enemy', [{ type: 'runner', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }]);
  Engine.startBattle(s);
  assert.equal(s.strength.player, Engine.STRENGTH.runner);
  Engine.enterPiece(s, 'player', { type: 'captain' });
  assert.equal(s.strength.player, Engine.STRENGTH.runner + Engine.STRENGTH.captain);
  assert.equal(Engine.strengthShare(s, 'player'), 1);
});

test('fx: learn, zone and terrain are queued and applied after the hook, and each is reported with its rule', () => {
  if (!Engine.RULES.probeFx) Engine.defineRule({
    id: 'probeFx',
    on: {
      afterMove(s, ctx, side, fx) {
        if (ctx.side !== side) return;
        fx.learn(side, 'e0', ['banner'], 'probeFx');
        fx.zone(side, ['e0', 'e1'], 'runner', 1);
        fx.terrain(4, 4, true);
        fx.terrain(5, 0, true);   // occupied: refused
        // Effects are queued: nothing has changed yet while the hook runs.
        return { data: { factsNow: !!s.facts[side].e0, lakeNow: s.lakeGrid[4 * s.cols + 4] } };
      },
    },
  });
  const s = hand([['captain', 3, 2], ['runner', 5, 0], ['banner', 5, 5]], [['major', 0, 2], ['runner', 0, 0], ['banner', 0, 4]]);
  s.mods.player.probeFx = true;
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });
  const f = ev.fired.find(e => e.rule === 'probeFx');
  assert.deepEqual(f.data, { factsNow: false, lakeNow: 0 });
  assert.deepEqual(s.facts.player.e0, ['banner']);
  assert.deepEqual(s.factWhy.player.e0, [{ rule: 'probeFx', out: ['banner'] }]);
  assert.deepEqual(s.zones.player, [{ ids: ['e0', 'e1'], type: 'runner', n: 1, why: 'probeFx' }]);
  assert.equal(s.lakeGrid[4 * s.cols + 4], 1);
  assert.equal(s.lakeGrid[5 * s.cols + 0], 0);
});

/* ---------- How a firing is shown, and saves (docs/ROGUELIKE.md 3.9, 3.10) ---------- */
const Run = require('../js/run.js');
const fightRun = (start, seed, setup) => {
  const run = Run.newRun({ seed, start });
  if (setup) setup(run);
  Run.enterNode(run, run.map.rows[0].find(n => n.kind === 'fight').id); Run.lockLineup(run);
  return run;
};

test('report: a reveal leads, then a fact, then the rest, each kind keeping its order', () => {
  const items = [{ text: 'a', kind: 'other' }, { text: 'b', kind: 'fact' }, { text: 'c', kind: 'reveal' }, { text: 'd', kind: 'other' }, { text: 'e', kind: 'reveal' }, { text: 'f' }];
  assert.deepEqual(C.orderReport(items).map(x => x.text), ['c', 'e', 'b', 'a', 'd', 'f']);
  assert.deepEqual(C.orderReport([]), []);
  // Every rule that can fire has its kind, its sentence (at most 100 characters) and its coach tip.
  const g = Engine.createGame('skirmish');
  for (const id of ['withdraw', 'anyWithdraw', 'shade', 'marked', 'exposeOne', 'caseFiles', 'forward', 'sleight', 'raise']) {
    const e = { rule: id, side: 'player', ids: [], data: { left: 1 }, seen: 'all' };
    assert.ok(['reveal', 'fact', 'other'].indexOf(C.firedKind(e)) >= 0, id);
    for (const o of ['player', 'enemy']) assert.ok(C.firedText(e, o, g).length <= 100, id + ' ' + o);
    assert.equal(typeof C.RULE_TIPS[id], 'string', id + ' has a coach tip');
    assert.ok(C.RULE_NAMES[id], id + ' has a name');
  }
  assert.equal(C.firedKind({ rule: 'caseFiles', data: { tooDeep: true } }), 'other', 'a firing cut short tells nothing');
});

test('report: a firing carries the icon of the relic of yours behind it, else its own', () => {
  assert.equal(C.ruleIcon('anyWithdraw', 'player', ['lantern']), 'r_lantern');
  assert.equal(C.ruleIcon('exposeOne', 'player', ['torn_page']), 'r_page');
  assert.equal(C.ruleIcon('anyWithdraw', 'enemy', ['lantern']), C.RULE_ICON.anyWithdraw, 'the Watchman’s pool: the rule’s own');
  assert.equal(C.ruleIcon('caseFiles', 'player', []), 'i_eye');
  assert.equal(C.ruleIcon('withdraw', 'player', []), null);
});

test('describeClash names what decided it: tie rules by their source, exceptions and abilities by the side that held them', () => {
  const ctx = (o) => Object.assign({ attSide: 'player', result: 'attacker', observer: 'player', relics: [], startId: 'grandarmy' }, o);
  // Formation won the tie for the attacker: named by the Grand Army's doctrine.
  assert.deepEqual(C.clashBy(['formation'], ctx()), ['Formation: your piece with a friend beside it won the tie.']);
  // The defender won the tie by the Cannon-Bronze Star (yours, defending).
  assert.deepEqual(C.clashBy(['tiesWin'], ctx({ attSide: 'enemy', result: 'defender', relics: ['iron_resolve'] })), ['The Cannon-Bronze Star: your piece won the tie.']);
  // A master's doctrine is named as such.
  assert.deepEqual(C.clashBy(['tiesWin'], ctx({ attSide: 'player', result: 'defender', bossId: 'mourner' })), ['The Mourner’s doctrine: their piece won the tie.']);
  assert.deepEqual(C.clashBy(['iron'], ctx({ result: 'defender' })), ['Ironclad: their piece falls to no exception.']);
  // A tie won and then undone by the martyr (both fell) says so, and gives the tie to the side that was not the martyr.
  assert.deepEqual(C.clashBy(['tiesWin', 'martyr'], ctx({ attSide: 'enemy', result: 'both', attType: 'martyr', defType: 'assassin', relics: ['iron_resolve'] })),
    ['The Cannon-Bronze Star: your piece won the tie, but fell with its killer all the same.']);
  assert.match(C.clashBy(['exception'], ctx())[0], /a 1 that attacks the 7/);
  // Every stage explain() can name beyond the plain clash has its sentence.
  for (const id of ['exception', 'formation', 'rally', 'pack', 'steady', 'tiesWin', 'captainTies', 'warlordTies', 'iron', 'slayer', 'grudge', 'barbed', 'engineFive', 'tomeWarded', 'wardsHold', 'sense', 'assassinKillsCaptain'])
    assert.equal(C.clashBy([id], ctx()).length, 1, id);
  // explain() and clashBy agree on a real tie won by formation.
  const s = hand([['major', 4, 3], ['runner', 4, 2]], [['major', 3, 3], ['banner', 0, 0]]);
  s.mods.player.formation = true;
  const by = Engine.explain('major', 'major', Engine.fightOpts(s, 'p0', 'e0')).by;
  assert.deepEqual(by, ['formation']);
  assert.equal(C.clashBy(by, ctx()).length, 1);
});

test('details cards: a fact reads with its reason, a zone with its count', () => {
  assert.equal(C.factLine('enemy', { rule: 'sleight', out: ['mine', 'banner'] }), 'Sleight: not a Counterfeit or the Volume.');
  assert.equal(C.factLine('enemy', { rule: 'sleight', out: ['assassin', 'martyr', 'runner', 'seer', 'sapper', 'mine', 'banner'] }), 'Sleight: rank 4 or higher.');
  assert.equal(C.factLine('enemy', { rule: 'caseFiles', out: ['assassin', 'martyr', 'runner', 'seer', 'sapper'] }), 'Case files: rank 4 or higher, or a piece that never moves.');
  assert.equal(C.zoneLine('enemy', { why: 'sleight', ids: ['a', 'b', 'c'], type: 'mine', n: 1 }), 'Sleight: 1 of these 3 is a Counterfeit.');
  assert.match(C.zoneLine('enemy', { why: 'sleight', ids: ['a', 'b', 'c', 'd'], type: 'runner', n: 2 }), /^Sleight: 2 of these 4 are /);
});

test('endcard: each rule’s firings are counted for the fight, through the Run (Case files, Forward!, Raise)', () => {
  const run = fightRun('asylum', 4, r => { r.mastersSlain = 3; });
  Run.beginFight(run);
  assert.equal(run.fight.fired['caseFiles|player'], 3);
  const ga = fightRun('grandarmy', 5);
  Run.beginFight(ga);
  assert.ok(Run.useAction(ga, 'forward'));
  assert.equal(ga.fight.fired['forward|player'], 1);
  assert.equal(Run.useAction(ga, 'forward'), null, 'spent: refused, not counted');
  assert.equal(ga.fight.fired['forward|player'], 1);
  // Played to the end: the summary lists them.
  const g = run.fight.game;
  let n = 0;
  while (g.phase === 'battle' && n++ < 400) {
    if (g.turn === 'player') { const v = Engine.viewFor(g, 'player'); Run.playerMove(run, AI.chooseMove(v, { rng: Engine.makeRng(n) })); }
    else Run.enemyMove(run);
  }
  const sum = Run.endFight(run);
  const cf = sum.fired.find(f => f.rule === 'caseFiles');
  assert.deepEqual(cf, { rule: 'caseFiles', side: 'player', n: 3 });
});

test('saves: version 7 (the ordeals; 6 since stacking, 5 since pass 3); sanitize drops unknown relic and ability ids everywhere a screen looks them up', () => {
  assert.equal(Run.VERSION, 14);   // 14 since preset encounters
  const run = fightRun('burglars', 9);
  assert.equal(run.version, Run.VERSION);
  run.relics.push('no_such_relic');
  run.army[0].quirks = ['steady', 'no_such_quirk'];
  run.fight.game.pieces.find(p => p.owner === 'player').quirks = ['ghostly'];
  run.result = { quirks: [{ quirk: 'gone' }, { quirk: 'wary' }] };
  run.pending = { units: [{ kind: 'unit', type: 'runner', quirks: ['gone', 'quick'] }], relics: [{ kind: 'relic', id: 'gone' }, { kind: 'relic', id: 'lantern' }, { kind: 'relic', id: 'funds' }], sold: ['relic2', 'unit0'] };
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.ok(back.relics.every(id => C.RELICS[id]));
  assert.deepEqual(back.army[0].quirks, ['steady']);
  assert.ok(back.fight.game.pieces.every(p => p.quirks.every(q => C.QUIRKS[q])));
  assert.deepEqual(back.result.quirks, [{ quirk: 'wary' }]);
  assert.deepEqual(back.pending.units[0].quirks, ['quick']);
  assert.deepEqual(back.pending.relics.map(o => o.id), ['lantern', 'funds']);
  assert.deepEqual(back.pending.sold.sort(), ['relic1', 'unit0'], 'what was sold still points at the same goods');
  const opts = Run.sanitize({ pending: { options: [{ kind: 'relic', id: 'gone' }, { kind: 'unit', type: 'major', quirks: ['gone'] }] } });
  assert.deepEqual(opts.pending.options, [{ kind: 'unit', type: 'major', quirks: [] }]);
  assert.equal(Run.sanitize(null), null);
});

test('saves: the report and the fight’s firings ride on run.fight, plain JSON, and survive a reload', () => {
  const run = fightRun('asylum', 4, r => { r.mastersSlain = 2; });
  Run.beginFight(run);
  run.fight.report = { items: [{ text: 'Case files: you know the Hound on b8.', kind: 'reveal', cls: 'rule', icon: 'i_eye', rule: 'caseFiles' }], cls: 'rule', head: 'As the fight began' };
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(back.fight.report, run.fight.report);
  assert.equal(back.fight.fired['caseFiles|player'], 2);
  // The screen turns away an older save (Run.canResume, which carries version 4 over) and loads through sanitize.
  const ui = require('fs').readFileSync(require('path').join(__dirname, '../js/ui.js'), 'utf8');
  assert.ok(!/version \|\| 1\) (<|>=) 3/.test(ui), 'no gate left at version 3');
  assert.equal((ui.match(/Run\.canResume\(saved\)/g) || []).length, 2);
  assert.ok(/Run\.sanitize\(saved\)/.test(ui));
});

/* ---------- Stage 4: telemetry (docs/ROGUELIKE.md 8, "Telemetry to add") ---------- */
const Sim = require('../tools/playbot/sim.js');
const blankTele = () => ({ fired: {}, reveals: {}, identified: {} });

test('telemetry: ev.revealCause says what found each piece out (a fight, a rule, an Eye, a twist)', () => {
  // A fight.
  const s = hand([['captain', 3, 2], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 5]], 'battle');
  s.armies = { player: { captain: 1, banner: 1 }, enemy: { runner: 1, banner: 1 } };
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });
  assert.deepEqual(ev.revealCause, { p0: 'fight', e0: 'fight' });
  // An Eye, and a twist, outside any rule.
  const t = hand([['captain', 4, 1], ['runner', 6, 1], ['banner', 7, 7]], [['sapper', 1, 1], ['banner', 0, 7]], 'battle');
  t.eyes = [[3, 1]]; t.lakeGrid[3 * 8 + 1] = 1;
  const e1 = Engine.withEvent(t, {}, e => { Engine.eyesLook(t); Engine.callOne(t, 'player'); return e; });
  assert.equal(e1.revealCause.p0, 'eye');
  assert.equal(Object.values(e1.revealCause).filter(c => c === 'twist').length, 1);
  // A rule, named: the Asylum's Case files as the fight begins, through the Run (every piece found out, both sides).
  const run = fightRun('asylum', 4, r => { r.mastersSlain = 2; });
  const res = Run.beginFight(run);
  const causes = res.allReveals.map(id => res.revealCause[id]);
  assert.equal(causes.filter(c => c === 'rule:caseFiles').length, 2);
  for (const c of causes) assert.match(c, /^(fight|start|eye|twist|tide|rule:\w+|act:\w+)$/);
});

test('telemetry: a horror counts as identified when Deduce leaves one candidate, credited to the last narrowing', () => {
  // A fight reveals the runner; the count then closes on the other two: all three are the fight's.
  const s = hand([['captain', 3, 0], ['banner', 7, 7]], [['runner', 2, 0], ['mine', 0, 1], ['major', 0, 2], ['banner', 0, 7]], 'battle');
  s.armies = { player: { captain: 1, banner: 1 }, enemy: { runner: 1, mine: 1, major: 1, banner: 1 } };
  s.pieces.find(p => p.id === 'e2').moved = true; s.pieces.find(p => p.id === 'e3').revealed = true;
  const t = blankTele(), known = new Set(['e3']);
  Sim.record(t, s, Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 0 }), known);
  assert.deepEqual(t.identified, { fight: 3 });
  assert.deepEqual(t.reveals, { 'player|fight': 1, 'enemy|fight': 1 });
  // A horror's own move narrows it, and the count closes on the one that stayed still: both are 'move'.
  const m = hand([['captain', 6, 0], ['banner', 7, 7]], [['runner', 1, 0], ['mine', 0, 1], ['banner', 0, 7]], 'battle');
  m.armies = { player: { captain: 1, banner: 1 }, enemy: { runner: 1, mine: 1, banner: 1 } };
  m.pieces.find(p => p.id === 'e2').revealed = true;
  m.turn = 'enemy';
  const t2 = blankTele(), known2 = new Set(['e2']);
  Sim.record(t2, m, Engine.applyMove(m, { pieceId: 'e0', r: 2, c: 0 }), known2);
  assert.deepEqual(t2.identified, { move: 2 });
  // Once identified, a horror is not counted again.
  Sim.record(t2, m, { fired: [], reveals: [] }, known2);
  assert.deepEqual(t2.identified, { move: 2 });
});

test('telemetry: a played fight and descent record firings, held rules, reveals, identities, timeouts, the party and every offer', () => {
  const f = Sim.playFloorFight(3, 2, 'naive', { start: 'grandarmy' });
  assert.equal(f.party, 'grandarmy');
  assert.ok(f.held.includes('withdraw|player'));
  for (const k of Object.keys(f.fired)) assert.match(k, /^\w+\|(player|enemy)$/);
  const revealed = Object.entries(f.reveals).filter(([k]) => k.startsWith('enemy|')).reduce((a, [, n]) => a + n, 0);
  const ids = Object.values(f.identified).reduce((a, n) => a + n, 0);
  assert.ok(ids >= f.revealedAtEnd + f.deducedAtEnd && ids <= f.theirs, 'every horror named at the end was counted, none twice');
  assert.ok(revealed >= f.revealedAtEnd);
  assert.equal(f.timeout, f.reason === 'turns');
  if (f.timeout) assert.ok(f.shares && f.shares.player >= 0 && f.shares.enemy >= 0);
  // A descent that gets past its first fight (searched for: what a seed's descent holds moves with every change).
  let r = null;
  for (let seed = 2; seed < 12 && !r?.offers.some(o => o.ordinary); seed++) r = Sim.playDescent(seed, 'naive', { start: 'asylum' });
  assert.equal(r.party, 'asylum');
  assert.ok(r.offers.some(o => o.ordinary));
  for (const o of r.offers) {
    assert.ok(['set-out', 'draft', 'draft-elite', 'draft-master', 'reward', 'reward-elite', 'reward-master', 'stair', 'recruit', 'shop'].includes(o.screen), o.screen);
    // The set-out choice (docs/ENGINE_REWORK.md 7.1) is the descent's first screen: a rare piece, a rare tactic and a rare relic.
    if (o.screen === 'set-out') {
      assert.equal(o, r.offers[0]);
      assert.deepEqual(o.cards.map(c => c.kind), ['unit', 'tactic', 'relic']);
    }
    // An ordinary win's screen (docs/ENGINE_REWORK.md 7.2): a relic, a piece (a recruit or training) and two tactics;
    // a relic after the three is the Patron's Engraved Card's (Floor III on).
    if (o.ordinary) {
      const lanes = o.cards.map(c => c.lane);
      assert.deepEqual(lanes.slice(0, 3), ['relic', lanes[1] === 'recruit' ? 'recruit' : 'drill', 'tactic'], lanes.join());
      assert.equal(o.cards[2].kind, 'tactics');
      assert.ok(lanes.slice(3).every(l => l === 'relic'), lanes.join());
    }
    // An elite's or master's screen is the army's development alone (a recruit first, the upgrade when one is offered,
    // recruits to three); its relics follow on a screen of their own (recorded as reward-elite or reward-master).
    if (o.mixedReward) {
      const lanes = o.cards.map(c => c.lane);
      assert.equal(lanes[0], 'recruit', lanes.join());
      assert.ok(lanes.length >= 3 && lanes.slice(0, 3).every(l => l === 'recruit' || l === 'drill'), lanes.join());
      assert.ok(lanes.filter(l => l === 'drill').length <= 1, lanes.join());
      assert.ok(lanes.slice(3).every(l => l === 'relic'), lanes.join());
    }
    assert.ok(o.cards.length > 0 && o.cards.every(c => c.kind));
    for (const i of o.pick) assert.ok(i >= 0 && i < o.cards.length);
  }
  JSON.parse(JSON.stringify(r));
});

/* ---------- Review fixes (pass 1) ---------- */

test('review: a view lists the pieces in id order, so the book is not first (it is always laid first)', () => {
  const N = 200, at = { enemy: {}, player: {} };
  for (let i = 0; i < N; i++) {
    const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { armies: { player: ARMY16, enemy: ARMY16 }, seed: 4242 + i * 7919 }));
    const rng = Engine.makeRng(77 + i);
    Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
    Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng));
    Engine.startBattle(s);
    for (const [side, opp] of [['player', 'enemy'], ['enemy', 'player']]) {
      const theirs = Engine.viewFor(s, side).pieces.filter(p => p.owner === opp);
      const k = theirs.findIndex(p => Engine.byId(s, p.id).type === 'banner');
      at[opp][k] = (at[opp][k] || 0) + 1;
    }
  }
  // One place in 16: about 12.5 of 200 at each index; no index holds the book much more often than chance.
  for (const opp of ['enemy', 'player']) {
    assert.ok((at[opp][0] || 0) <= 30, `${opp}: the book was first ${at[opp][0] || 0} times of ${N}`);
    assert.ok(Math.max(...Object.values(at[opp])) <= 30, opp);
    assert.ok(Object.keys(at[opp]).length >= 12, opp);
  }
});

test('review: Sleight never offers a trade that leaves its holder no legal move; an action that does loses on stuck', () => {
  const mk = () => {
    const s = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, armies: { player: { captain: 1, mine: 2, banner: 1 }, enemy: { captain: 1, mine: 2, banner: 1 } },
      mods: { player: { sleight: 1 } }, seed: 5 });
    Engine.placeArmy(s, 'player', [{ type: 'mine', r: 5, c: 0 }, { type: 'banner', r: 4, c: 0 }, { type: 'mine', r: 5, c: 1 }, { type: 'captain', r: 4, c: 3 }]);
    Engine.placeArmy(s, 'enemy', [{ type: 'mine', r: 0, c: 0 }, { type: 'banner', r: 0, c: 1 }, { type: 'mine', r: 0, c: 2 }, { type: 'captain', r: 1, c: 3 }]);
    Engine.startBattle(s);
    const at = (r, c) => s.pieces.find(p => p.owner === 'player' && p.r === r && p.c === c).id;
    return { s, cap: at(4, 3), corner: at(5, 0), edge: at(5, 1) };
  };
  const { s, cap, corner, edge } = mk();
  // Roguelike pass 5 changed this deliberately: a trap is never a Sleight partner (the partner rules, docs/ROGUELIKE.md
  // 3.6), so the trap with a way out is no longer offered either, and a Sleight never boxes its holder in.
  const offered = Engine.ACTIONS.sleight.targets(Engine.viewFor(s, 'player'), 'player').map(t => t.a + t.b);
  assert.deepEqual(offered, [], 'no trap is offered');
  assert.equal(Engine.sleight(s, 'player', cap, corner), false);
  assert.equal(Engine.sleight(s, 'player', cap, edge), false);
  assert.equal(s.uses.player.sleight, 1, 'the use is kept');
  assert.equal(s.phase, 'battle');
  assert.ok(Engine.legalMoves(s, 'player').length > 0);
  // The guard behind it: any action that leaves the side to move with no legal move ends the fight, stuck (a trade
  // the rules allow with a trap: The Coal-Hole Cover’s).
  const t = mk();
  Engine.defineAction({ id: 'testBoxIn', kind: 'free', canUse: (v, side) => v.phase === 'battle' && v.turn === side, targets: () => [null],
    apply(st, side, target, fx) { fx.trade(t.cap, t.corner, null, { trap: true }); return { data: { kind: 'testBoxIn' } }; } });
  try {
    assert.ok(Engine.useAction(t.s, 'player', 'testBoxIn', null));
    assert.equal(t.s.phase, 'over');
    assert.equal(t.s.winner, 'enemy');
    assert.equal(t.s.reason, 'stuck');
  } finally { delete Engine.ACTIONS.testBoxIn; }
});

test('review: a draw-back given by Wary or the sappers’ rule fires as that rule, and telemetry counts it there', () => {
  // A Wary Major that attacks a Captain and would lose.
  const s = hand([['major', 3, 2], ['banner', 7, 7]], [['captain', 2, 2], ['banner', 0, 7]], 'battle');
  s.armies = { player: { major: 1, banner: 1 }, enemy: { captain: 1, banner: 1 } };
  Engine.byId(s, 'p0').quirks = ['wary'];
  s.phase = 'deploy'; Engine.startBattle(s);
  assert.deepEqual(Engine.byId(s, 'p0').withdrawFrom, ['wary']);
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(ev.attack.result, 'withdrew');
  assert.deepEqual(ev.fired.map(e => e.rule), ['wary']);
  assert.equal(ev.fired[0].data.kind, 'withdraw', 'still a draw-back for the report');
  const t = blankTele();
  Sim.record(t, s, ev, new Set());
  assert.equal(t.fired['wary|player'], 1);
  assert.ok(!t.fired['withdraw|player']);
  assert.match(C.firedText(ev.fired[0], 'player', s), /draws back/);
  assert.equal(C.firedKind(ev.fired[0]), 'reveal');
  assert.ok(C.RULE_TIPS.wary && C.RULE_TIPS.sapperWithdraw);
  // A Wary seer with the Planchette: her own two first, then Wary's; each fires as its rule.
  const w = hand([['seer', 3, 2], ['banner', 7, 7]], [['captain', 2, 2], ['banner', 0, 7]], 'battle');
  w.armies = { player: { seer: 1, banner: 1 }, enemy: { captain: 1, banner: 1 } };
  w.mods.player.extraWithdraw = 1;
  Engine.byId(w, 'p0').quirks = ['wary'];
  w.phase = 'deploy'; Engine.startBattle(w);
  const rules = [];
  for (let i = 0; i < 3; i++) { w.turn = 'player'; rules.push(Engine.applyMove(w, { pieceId: 'p0', r: 2, c: 2 }).fired[0].rule); }
  assert.deepEqual(rules, ['withdraw', 'withdraw', 'wary']);
  // A count with no sources (an older save, a hand-set count) is the withdraw rule's own.
  const o = hand([['major', 3, 2], ['banner', 7, 7]], [['captain', 2, 2], ['banner', 0, 7]], 'battle');
  Engine.byId(o, 'p0').withdraws = 1;
  assert.equal(Engine.applyMove(o, { pieceId: 'p0', r: 2, c: 2 }).fired[0].rule, 'withdraw');
});

test('review: the Mourner’s grief reveals reach the telemetry as twists', () => {
  // The Mourner wakes (docs/VARIETY.md item 2): her awake hymn reveals by 'twist' too, and her waking under the wake
  // rule ('rule:wake'), one piece each (twists.called), so every such reveal is a grief or a call.
  let grief = 0, twist = 0, called = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const t = Sim.playFloorFight(seed, 0, 'naive', { boss: 'mourner' }, 'boss');
    grief += t.twists.grief; called += t.twists.called; twist += (t.reveals['player|twist'] || 0) + (t.reveals['player|rule:wake'] || 0);
  }
  assert.ok(grief > 0, 'grief found something out');
  assert.equal(twist, grief + called, 'every grief and hymn reveal is counted, by cause');
});

test('review: a horror found out again after a mend counts as identified again', () => {
  const s = hand([['captain', 3, 2], ['captain', 6, 4], ['banner', 7, 7]], [['runner', 2, 2], ['sapper', 1, 5], ['mine', 0, 3], ['banner', 0, 7]], 'battle');
  s.armies = { player: { captain: 2, banner: 1 }, enemy: { runner: 1, sapper: 1, mine: 1, banner: 1 } };
  const t = blankTele(), known = new Set();
  Sim.record(t, s, Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 2 }), known);
  assert.ok(known.has('e0'), 'the runner, found out by the fight');
  const before = t.identified.fight;
  // The Restorer mends it: it stands again, face down, and what was known of it is forgotten.
  const id = Engine.mendOne(s, 'enemy');
  assert.equal(id, 'e0');
  Sim.record(t, s, { fired: [], reveals: [], mended: id }, known);
  assert.ok(!known.has('e0'), 'unknown again');
  // A fight finds it out again: a new identification.
  // (It has walked out to a3, unmarked; the second Captain meets it there.)
  const e0 = Engine.byId(s, 'e0'), p1 = Engine.byId(s, 'p1');
  e0.r = 3; e0.c = 0; p1.r = 4; p1.c = 0;
  s.turn = 'player';
  Sim.record(t, s, Engine.applyMove(s, { pieceId: 'p1', r: 3, c: 0 }), known);
  assert.equal(t.identified.fight, before + 1);
});
