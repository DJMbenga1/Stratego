'use strict';
/* The horrors and the combat rules (js/ai.js and js/search.js, "Combat rules" blocks; docs/COMBAT.md): with none of
 * the rules held the horrors play exactly as before; holding them they use End turn, Decline, Probe, the tactical swap,
 * supported attacks, forward ranks, the pressure, the Manuscript, the Shelves and intentions, from their own view alone
 * and deterministically. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const Search = require('../js/search.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Kit = require('./combat-kit.js');
const { INFO } = Engine;
const ROOT = path.join(__dirname, '..');
const ALL = Kit.ALL;
const clone = o => JSON.parse(JSON.stringify(o));

// A seeded player: half the time an attack when one is legal, else any legal move.
function seededPlayer(seed) {
  const rng = Engine.makeRng(seed);
  return g => {
    const legal = Engine.legalMoves(Engine.viewFor(g, 'player'), 'player').filter(m => m.pieceId);
    if (!legal.length) return null;
    const att = legal.filter(m => m.attack);
    const pool = att.length && rng() < 0.5 ? att : legal;
    const m = pool[Math.floor(rng() * pool.length)];
    return { pieceId: m.pieceId, r: m.r, c: m.c };
  };
}
// A fight placed and begun.
function labFight(cfg, seed, scale) {
  const run = Kit.buildFight(cfg, seed);
  run.aiSearchScale = scale == null ? 0 : scale;
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  Run.beginFight(run);
  return run;
}
// One player ply: a seeded move, or End turn when the turn's second action has no move left.
function playerPly(run, pick) {
  const g = run.fight.game, mv = pick(g);
  if (mv) return Run.playerMove(run, mv);
  if (Engine.canAction(g, 'player', 'endTurn')) return Run.useAction(run, 'endTurn', null);
  return null;
}
// A battle-phase game from a compact layout (test/combat.test.js's), with the given switches.
function setup(player, enemy, exp = {}, preset = 'skirmish') {
  const P = Engine.PRESETS[preset];
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat: exp }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c] of player) s.pieces.push(piece('p' + i++, 'player', type, r, c));
  i = 0;
  for (const [type, r, c] of enemy) s.pieces.push(piece('e' + i++, 'enemy', type, r, c));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.phase = 'battle';
  Engine.fillUses(s);
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null };
}
const shown = (s, id) => { const p = Engine.byId(s, id); p.revealed = true; p.seen = 'fight'; return p; };
const best = sc => sc.reduce((a, x) => Math.max(a, x.s), -Infinity);

/* ---------- Classic control ---------- */

test('classic control: every switch off, whole fights play exactly as recorded before the experiment work', () => {
  const F = require('./fixtures/ai-combat-classic.json');
  for (const f of F.fights) {
    // The army the fight was recorded with, where the expedition's start changed since (the Works', 10 Dec 2026).
    const kept = C.STARTS[f.start].units;
    if (f.units) C.STARTS[f.start].units = f.units;
    // Every switch off, the standard rules too (they came after the recording).
    let run;
    try { run = Kit.buildFight({ start: f.start, act: f.act, kind: f.kind, flags: Engine.standardFlags().map(k => '-' + k) }, f.seed); }
    finally { C.STARTS[f.start].units = kept; }
    run.aiSearchScale = f.scale;
    assert.ok(Run.lockLineup(run));
    Run.beginFight(run);
    const g = run.fight.game, pick = seededPlayer(f.seed);
    const layout = g.pieces.filter(p => p.owner === 'enemy').map(p => p.type + '@' + p.r + ',' + p.c).sort().join(' ');
    let h = 0, n = 0;
    const why = [];
    for (let ply = 0; ply < f.plies && g.phase === 'battle'; ply++) {
      if (g.turn === 'enemy') { const ev = Run.enemyMove(run); if (ev && ev.ai) why.push((ev.ai.why || '-') + (ev.ai.searched ? '*' : '')); else why.push(ev && ev.action ? 'A:' + ev.action : '?'); }
      else { const mv = pick(g); if (!mv) break; Run.playerMove(run, mv); }
      h = Engine.hashOf(h, Kit.stateHash(g)); n++;
    }
    const at = `${f.start} ${f.act} ${f.kind} seed ${f.seed}`;
    assert.equal(Engine.hashOf(layout) >>> 0, f.layout, at + ': the horrors\' layout');
    assert.equal((g.aiPlan && g.aiPlan.temper) || null, f.temper, at);
    assert.equal(why.join(' '), f.why, at + ': what the horrors weighed, ply by ply');
    assert.equal(n, f.n, at);
    assert.equal(h >>> 0, f.hash, at + ': every position on the way');
    assert.equal(Kit.stateHash(g), f.final, at);
  }
});

// The AI as committed before the experiment work, loaded beside the live one (null without git or that commit).
const BASE = '131dd7f';
function baseModules() {
  let aiSrc, searchSrc;
  try {
    const { execFileSync } = require('child_process');
    const show = f => execFileSync('git', ['show', BASE + ':' + f], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    aiSrc = show('js/ai.js'); searchSrc = show('js/search.js');
  } catch (e) { return null; }
  const Module = require('module');
  const saved = Object.assign({}, Engine.CHOOSERS);
  const load = (src, name, map) => {
    const file = path.join(ROOT, 'js', name);
    const m = new Module(file, module);
    m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
    const req = m.require.bind(m);
    m.require = id => (map && map[id]) || req(id);
    m._compile(src, file);
    return m.exports;
  };
  const ai = load(aiSrc, '__base_ai.js');
  const search = load(searchSrc, '__base_search.js', { './ai.js': ai });
  Object.assign(Engine.CHOOSERS, saved);   // the old file installs its own choosers on the shared engine: keep the live ones
  return { AI: ai, Search: search };
}

test('classic control: every switch off, the horrors\' setup, actions, scores, moves and searches equal the committed AI\'s (git show ' + BASE + ')', t => {
  const B = baseModules();
  if (!B) { t.skip('git or the base commit is not available'); return; }
  let n = 0;
  const fights = [['grandarmy', 2, 'fight', 5], ['dig', 4, 'elite', 6], ['kennel', 3, 'fight', 7], ['order', 5, 'boss', 8],
    ['asylum', 1, 'fight', 9], ['works', 6, 'elite', 10], ['burglars', 2, 'boss', 11], ['watch', 3, 'fight', 12]];
  for (const [start, act, kind, seed] of fights) {
    const run = Kit.buildFight({ start, act, kind }, seed);
    run.aiSearchScale = 0.3;
    assert.ok(Run.lockLineup(run));
    const g = run.fight.game;
    // The setup, drawn on an empty board's view as the lineup draws it.
    const g0 = clone(g); g0.pieces = [];
    const v0 = Engine.viewFor(g0, 'enemy');
    const so = { layouts: C.HORROR_LAYOUTS, floor: act, skill: run.fight.skill, opp: v0.armies.player, oppMods: v0.mods.player,
      temper: g.aiPlan && g.aiPlan.temper, memo: null };
    for (const k of [1, 2, 3]) assert.deepEqual(AI.chooseHorrorSetup(v0, 'enemy', Engine.makeRng(k), so), B.AI.chooseHorrorSetup(v0, 'enemy', Engine.makeRng(k), so));
    Run.beginFight(run);
    const profile = Run.aiProfile(run), pick = seededPlayer(seed);
    let e = 0;
    for (let ply = 0; ply < 44 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { const mv = pick(g); if (!mv) break; Run.playerMove(run, mv); continue; }
      const view = Engine.viewFor(g, 'enemy'), plan = g.aiPlan || null, at = `${start} ply ${ply}`;
      const R = () => Engine.makeRng(1000 + ply);
      assert.deepEqual(AI.chooseAction(view, { rng: R(), traded: [], profile, expPlan: plan, expMemo: null }), B.AI.chooseAction(view, { rng: R(), traded: [], profile }), at);
      assert.deepEqual(AI.scoreMoves(view, { rng: R(), profile, plan }), B.AI.scoreMoves(view, { rng: R(), profile, plan }), at);
      assert.deepEqual(AI.scoreMoves(view, { rng: R() }), B.AI.scoreMoves(view, { rng: R() }), at + ' (the reference scorer)');
      const w1 = {}, w2 = {};
      assert.deepEqual(AI.chooseMove(view, { rng: R(), profile, plan, why: w1 }), B.AI.chooseMove(view, { rng: R(), profile, plan, why: w2 }), at);
      assert.deepEqual(w1, w2, at);
      if (e++ % 4 === 0) {
        const r1 = Search.searchMove(view, profile, { rng: R(), plan, guardMs: Infinity, scale: 0.3 });
        const r2 = B.Search.searchMove(view, profile, { rng: R(), plan, guardMs: Infinity, scale: 0.3 });
        for (const k of ['move', 'why', 'searched', 'playouts', 'worlds', 'cands', 'value', 'oneply']) assert.deepEqual(r1[k], r2[k], at + ' search ' + k);
      }
      n++;
      Run.enemyMove(run);
    }
  }
  assert.ok(n >= 100, 'decisions compared: ' + n);
});

test('classic control: without the switch the setup is the layout as it always was, and nothing stands forward', () => {
  for (const start of Kit.STARTS) for (const seed of [1, 2]) {
    const run = Kit.buildFight({ start, act: 1 + seed, temper: seed === 1 ? 'hungry' : 'searching' }, seed);
    assert.ok(Run.lockLineup(run));
    const g = run.fight.game;
    assert.ok(g.pieces.filter(p => p.owner === 'enemy').every(p => Engine.inZone(g, 'enemy', p.r, p.c)), start);
    const g0 = clone(g); g0.pieces = [];
    const v0 = Engine.viewFor(g0, 'enemy');
    const so = { layouts: C.HORROR_LAYOUTS, floor: 2, skill: 3, opp: v0.armies.player, temper: 'hungry' };
    const a = AI.chooseHorrorSetup(v0, 'enemy', Engine.makeRng(seed), so), b = AI.horrorSetup0(v0, 'enemy', Engine.makeRng(seed), so);
    assert.deepEqual(a, b);
    assert.ok(!('forward' in a));
  }
});

/* ---------- Honesty and determinism ---------- */

/* A copy of a run whose game has the player's hidden pieces re-dealt so that the horrors' view cannot tell (test/honesty.test.js's). */
function redeal(run, rng) {
  const r2 = clone(run), g = r2.fight.game;
  const hid = g.pieces.filter(p => p.owner === 'player' && p.alive && !p.revealed && !p.mask);
  for (let tries = 0; tries < 20; tries++) {
    const a = hid[Math.floor(rng() * hid.length)], b = hid[Math.floor(rng() * hid.length)];
    if (!a || !b || a === b || a.type === b.type) continue;
    const still = t => !INFO[t].mover;
    if ((a.moved && still(b.type)) || (b.moved && still(a.type))) continue;
    if ((a.movedFar && b.type !== 'runner') || (b.movedFar && a.type !== 'runner')) continue;
    for (const k of ['type', 'quirks', 'unit', 'withdraws', 'moveOnce', 'kills']) [a[k], b[k]] = [b[k], a[k]];
    return r2;
  }
  return null;
}
function decide(run) {
  const T = Run.enemyThink(run, { guardMs: Infinity });
  while (!T.done) T.step(Infinity);
  return T.action ? { action: T.action } : { move: T.job.result().move };
}

test('honesty: with every switch on, a player army re-dealt so the horrors\' view cannot tell gives the same decision and the same intention', () => {
  const rng = Engine.makeRng(17);
  let checked = 0, acts = 0;
  const tempers = ['hungry', 'searching', 'patient', 'cunning'];
  for (let k = 0; k < 8; k++) {
    const run = labFight({ start: Kit.STARTS[k % Kit.STARTS.length], act: 1 + (k % 6), kind: k % 3 === 2 ? 'elite' : 'fight', combat: ALL, temper: tempers[k % 4] }, 400 + k, 0.2);
    const g = run.fight.game, pick = seededPlayer(k);
    for (let ply = 0; ply < 50 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      const r2 = redeal(run, rng);
      if (r2) {
        const v1 = Engine.viewFor(g, 'enemy'), v2 = Engine.viewFor(r2.fight.game, 'enemy');
        assert.deepEqual(v1, v2, 'the re-deal is invisible to the horrors');
        const d1 = decide(run), d2 = decide(r2);
        assert.deepEqual(d1, d2, `fight ${k} ply ${ply}`);
        assert.deepEqual(AI.intentOf(v1, g.aiPlan), AI.intentOf(v2, r2.fight.game.aiPlan));
        if (d1.action) acts++;
        checked++;
      }
      if (!Run.enemyMove(run)) break;
    }
  }
  assert.ok(checked >= 80, 'positions checked: ' + checked);
  assert.ok(acts > 0, 'some decisions were experimental actions');
});

test('honesty: the horrors\' plan and intention are never in a view, and the view-only choosers ignore hidden state', () => {
  const run = labFight({ start: 'grandarmy', act: 2, combat: ALL, temper: 'hungry' }, 41, 0);
  const g = run.fight.game, pick = seededPlayer(3);
  for (let ply = 0; ply < 30 && g.phase === 'battle'; ply++) { if (g.turn === 'enemy') Run.enemyMove(run); else playerPly(run, pick); }
  assert.ok(g.aiPlan && g.aiPlan.intent, 'an intention is kept');
  for (const side of ['enemy', 'player']) {
    const v = Engine.viewFor(g, side);
    assert.ok(!('aiPlan' in v));
    assert.ok(!JSON.stringify(v).includes('"duration"'), 'no intention fields in the ' + side + '\'s view');
  }
});

test('determinism: the same fight with every rule on plays the same twice, intentions included', () => {
  const play = () => {
    const run = labFight({ start: 'kennel', act: 3, combat: ALL, temper: 'cunning', army: 'moderate' }, 77, 0.3);
    const g = run.fight.game, pick = seededPlayer(5), out = [];
    for (let ply = 0; ply < 90 && g.phase === 'battle'; ply++) {
      if (g.turn === 'enemy') { const ev = Run.enemyMove(run); out.push(ev ? (ev.action || ev.pieceId + '>' + ev.to) : '-'); }
      else if (!playerPly(run, pick)) break;
      out.push(Kit.stateHash(g), JSON.stringify(g.aiPlan && g.aiPlan.intent));
    }
    return out;
  };
  assert.deepEqual(play(), play());
});

test('streams: under coordinated turns the turn\'s two decisions draw on streams of their own; the first, and every classic one, as it always was', () => {
  const classicSeed = run => {
    const f = run.fight, g = f.game, key = g.moves.enemy || 0, was = f.aiTraded && f.aiTraded.on === key ? f.aiTraded.srcs.length : 0;
    return Engine.hashOf(f.seed, g.turnCount || 0, key, 'ai', was);
  };
  let pairs = 0;
  for (const [start, seed] of [['grandarmy', 21], ['kennel', 22], ['works', 23]]) {
    const run = labFight({ start, act: 4, combat: { coord: true }, army: 'moderate' }, seed, 0), g = run.fight.game, pick = seededPlayer(seed);
    for (let ply = 0; ply < 60 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      const first = Engine.coordActs(g, 'enemy').length === 0 && !(g.movedThisTurn.enemy || []).length;
      const sd = Run.enemyInput(run).seed;
      if (first) assert.equal(sd, classicSeed(run), 'a turn\'s first decision keeps the classic stream');
      else { assert.notEqual(sd, classicSeed(run), 'the second decision draws apart'); pairs++; }
      if (!Run.enemyMove(run)) break;
    }
    // Without the rule: the stream as it always was, every decision.
    const rc = labFight({ start, act: 4, army: 'moderate' }, seed, 0), gc = rc.fight.game, pc = seededPlayer(seed);
    for (let ply = 0; ply < 30 && gc.phase === 'battle'; ply++) {
      if (gc.turn !== 'enemy') { if (!playerPly(rc, pc)) break; continue; }
      assert.equal(Run.enemyInput(rc).seed, classicSeed(rc));
      if (!Run.enemyMove(rc)) break;
    }
  }
  assert.ok(pairs >= 10, pairs + ' second decisions');
});

/* ---------- End turn and Decline ---------- */

test('End turn: after the first baseline action, used when no move left scores above standing still', () => {
  const s = setup([['captain', 3, 0], ['banner', 5, 5], ['sapper', 5, 0], ['major', 5, 3]],
    [['major', 0, 3], ['sapper', 1, 0], ['mine', 0, 0], ['mine', 1, 1], ['banner', 0, 1]], { coord: true });
  s.turn = 'enemy';
  shown(s, 'p0');
  assert.equal(AI.chooseEndTurn(Engine.viewFor(s, 'enemy'), {}), null, 'never before the first action');
  Engine.applyMove(s, { pieceId: 'e0', r: 0, c: 4 });
  assert.equal(s.turn, 'enemy', 'the turn goes on for the second action');
  const v = Engine.viewFor(s, 'enemy');
  assert.ok(AI.scoreMoves(v, { noise: false }).every(x => x.s <= 0), 'the only step left walks into a shown 6');
  assert.deepEqual(AI.chooseAction(v, { rng: Engine.makeRng(1) }), { id: 'endTurn', target: null });
  assert.deepEqual(AI.skipAction(v, {}), { id: 'endTurn', target: null }, 'the search\'s playouts end the turn too');
  assert.ok(Engine.useAction(s, 'enemy', 'endTurn', null));
  assert.equal(s.turn, 'player');
  // With the shown 6 gone the step is worth taking: no End turn.
  const s2 = setup([['banner', 5, 5], ['sapper', 5, 0], ['major', 5, 3]],
    [['major', 0, 3], ['sapper', 1, 0], ['mine', 0, 0], ['mine', 1, 1], ['banner', 0, 1]], { coord: true });
  s2.turn = 'enemy';
  Engine.applyMove(s2, { pieceId: 'e0', r: 0, c: 4 });
  const v2 = Engine.viewFor(s2, 'enemy');
  assert.ok(AI.scoreMoves(v2, { noise: false }).some(x => x.s > 0));
  assert.equal(AI.chooseEndTurn(v2, {}), null);
});

test('End turn in whole fights: chosen only when nothing scores above standing still, and then whenever no other action comes first', () => {
  let ends = 0, mids = 0;
  for (const [start, seed] of [['grandarmy', 3], ['works', 9], ['order', 21], ['asylum', 5]]) {
    const run = labFight({ start, act: 3, combat: { coord: true, swap: true }, army: 'moderate' }, seed, 0);
    const g = run.fight.game, pick = seededPlayer(seed), profile = Run.aiProfile(run);
    for (let ply = 0; ply < 160 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      const v = Engine.viewFor(g, 'enemy');
      if (Engine.coordActs(v, 'enemy').length === 1 && !(v.extra.enemy && v.extra.enemy.armed)) {
        mids++;
        const a = AI.chooseAction(v, { rng: Engine.makeRng(ply), traded: [], profile, expPlan: g.aiPlan });
        const sc = AI.scoreMoves(v, { noise: false, profile, plan: g.aiPlan }), top = best(sc);
        // The pursuit (js/ai.js, nothingBetter): while hunting, never while a move of the hunter's or escort's still
        // closes in. (The relic audit's part 5b changed these fights' relics, and the Order's seed 21 now meets a hunt.)
        const hunting = !!(sc.hunt && sc.hunt.closes);
        if (a && a.id === 'endTurn') { ends++; assert.ok(top <= 0 && !hunting, 'ended with a move worth ' + top + (hunting ? ', hunting' : '')); }
        if (top <= 0 && !hunting && !a) assert.fail('nothing better than standing still, and the turn was not ended');
      }
      if (!Run.enemyMove(run)) break;
    }
  }
  assert.ok(mids > 20 && ends > 0, `second actions ${mids}, ended ${ends}`);
});

test('Decline: an optional Exploitation step is refused when no step scores above holding, and taken when one does', () => {
  const s = setup([['major', 4, 3], ['captain', 3, 0], ['banner', 5, 5], ['sapper', 5, 0]],
    [['captain', 3, 3], ['sapper', 1, 0], ['mine', 0, 0], ['mine', 1, 1], ['banner', 0, 1]], { exploit: true });
  s.turn = 'enemy';
  shown(s, 'p0'); shown(s, 'p1');
  Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 3 });   // a 6 beats a shown 4: the follow-up is armed
  assert.equal(s.turn, 'enemy');
  assert.ok(s.extra.enemy && s.extra.enemy.armed && s.extra.enemy.optional);
  const v = Engine.viewFor(s, 'enemy');
  assert.ok(AI.scoreMoves(v, { noise: false }).every(x => x.s <= 0));
  assert.deepEqual(AI.chooseAction(v, { rng: Engine.makeRng(1) }), { id: 'decline', target: null });
  assert.deepEqual(AI.skipAction(v, {}), { id: 'decline', target: null });
  assert.ok(Engine.useAction(s, 'enemy', 'decline', null));
  assert.equal(s.turn, 'player');
  // The same, the shown 6 of theirs away from the step: the step is taken.
  const s2 = setup([['major', 4, 3], ['captain', 5, 2], ['banner', 5, 5], ['sapper', 5, 0]],
    [['captain', 3, 3], ['sapper', 1, 0], ['mine', 0, 0], ['mine', 1, 1], ['banner', 0, 1]], { exploit: true });
  s2.turn = 'enemy';
  shown(s2, 'p0');
  Engine.applyMove(s2, { pieceId: 'e0', r: 4, c: 3 });
  const v2 = Engine.viewFor(s2, 'enemy');
  assert.ok(AI.scoreMoves(v2, { noise: false }).some(x => x.s > 0));
  assert.equal(AI.chooseDecline(v2, {}), null);
});

/* ---------- Probe ---------- */

test('Probe: used beside a hidden piece the mover weighs attacking when the answer changes the decision; the answer comes back through the engine', () => {
  const profile = C.aiProfileOf(4, 'fight');
  const s = setup([['colonel', 4, 2], ['sapper', 4, 3], ['banner', 5, 5]], [['major', 3, 2], ['sapper', 1, 0], ['banner', 0, 5]], { probe: true });
  s.turn = 'enemy';
  Engine.byId(s, 'p0').moved = true; Engine.byId(s, 'p1').moved = true;   // both movers: a 5 or a 2 beside the 4
  const v = Engine.viewFor(s, 'enemy');
  const a = AI.chooseAction(v, { rng: Engine.makeRng(1), profile });
  assert.deepEqual(a, { id: 'probe', target: { by: 'e0', at: 'p0' } });
  const ev = Engine.useAction(s, 'enemy', a.id, a.target);
  assert.ok(ev && s.turn === 'enemy', 'free: the turn is still theirs');
  const ans = ev.fired.find(f => f.data && f.data.kind === 'probe').data.answer;
  assert.equal(ans, 'above', 'the 5 answers above the 4');
  const v2 = Engine.viewFor(s, 'enemy');
  assert.ok(v2.facts.p0 && v2.facts.p0.indexOf('sapper') >= 0, 'the facts are in the horrors\' own view');
  const dq = Deduce.distOf(AI.beliefs(v2), v2.pieces.find(p => p.id === 'p0'));
  assert.equal(dq.colonel, 1, 'their marks now know the 5');
  assert.equal(AI.chooseAction(v2, { rng: Engine.makeRng(1), profile }), null, 'once a fight');
  const mv = AI.chooseMove(v2, { rng: Engine.makeRng(1), profile, temperature: 0 });
  assert.notEqual(mv.attack, 'p0', 'and the 4 does not strike the 5');
  // Where any answer leaves the decision as it was (the piece may still be their Volume and the reference scorer
  // strikes it whatever it answers), no probe.
  const s3 = setup([['colonel', 4, 2], ['sapper', 4, 3], ['banner', 5, 5]], [['major', 3, 2], ['sapper', 1, 0], ['banner', 0, 5]], { probe: true });
  s3.turn = 'enemy';
  assert.equal(AI.chooseProbe(Engine.viewFor(s3, 'enemy'), {}), null);
  // Without the switch the action is never weighed.
  const s4 = setup([['colonel', 4, 2], ['sapper', 4, 3], ['banner', 5, 5]], [['major', 3, 2], ['sapper', 1, 0], ['banner', 0, 5]]);
  s4.turn = 'enemy';
  assert.equal(AI.chooseProbe(Engine.viewFor(s4, 'enemy'), { profile }), null);
});

/* ---------- Tactical swap ---------- */

test('tactical swap: in whole fights, used only when it beats the best move (and standing still, mid-turn) by the margin', () => {
  let swaps = 0;
  // A swap is worth the margin in about one fight in three (since a swap needs each piece able to step onto the other's
  // square, Engine.swapStep); works 2 and kennel 4 are fights where it is, one in each kind of turn.
  for (const [start, seed, exp] of [['grandarmy', 3, { swap: true }], ['burglars', 3, { swap: true, coord: true }], ['kennel', 3, { swap: true, coord: true }], ['works', 9, { swap: true }],
    ['works', 2, { swap: true }], ['kennel', 4, { swap: true, coord: true }]]) {
    const run = labFight({ start, act: 3, combat: exp, army: 'moderate' }, seed, 0);
    const g = run.fight.game, pick = seededPlayer(seed), profile = Run.aiProfile(run);
    for (let ply = 0; ply < 160 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      const v = Engine.viewFor(g, 'enemy');
      const a = AI.chooseSwap(v, { profile, expPlan: g.aiPlan });
      if (a) {
        swaps++;
        const A = Engine.ACTIONS.swap;
        let ts = A.targets(v, 'enemy');
        if (exp.coord) ts = ts.filter(t => Engine.coordAllowsAction(v, 'enemy', A, t));
        const sc = AI.scoreMoves(v, { noise: false, profile, plan: g.aiPlan, swaps: ts });
        const sw = sc.swaps.find(x => x.t.a === a.target.a && x.t.b === a.target.b);
        const mid = exp.coord && Engine.ACTIONS.endTurn.canUse(v, 'enemy');
        assert.ok(sw.s > Math.max(best(sc), mid ? 0 : -Infinity) + AI.XP.swap.margin);
        assert.ok(sc.swaps.every(x => x.s <= sw.s + 1e-9), 'the best swap');
      }
      if (!Run.enemyMove(run)) break;
    }
  }
  assert.ok(swaps > 0, 'swaps used: ' + swaps);
  // Without the switch: never.
  const s = setup([['captain', 4, 0], ['banner', 5, 5]], [['major', 2, 2], ['sapper', 2, 3], ['banner', 0, 5]]);
  s.turn = 'enemy';
  assert.equal(AI.chooseSwap(Engine.viewFor(s, 'enemy'), {}), null);
});

test('tactical swap: a run of swaps is worth more each time (the margin, and as much again for each swap of theirs in their last six turns), their record kept on their plan and by a save; never the pair just swapped', () => {
  // Bot measurement (7 Dec 2026): each half of a swap is scored as a step by that piece, so a term that follows a piece
  // (the hunter's step) paid a swap of two pieces that could stand for each other, and the next turn the other was the
  // hunter and paid it back: 7 fights in 432 with more than 10 swaps of theirs (23 at most), 57 to 110 rounds.
  // The first eight fights always; the rest only until a swap has been refused (the horrors' own play decides how often
  // they swap: valuing their 1 more, 9 Dec 2026, left the first eight with one swap).
  let swaps = 0, refused = 0, checked = 0, backs = 0, fought = 0;
  for (const [start, seed, exp] of [['grandarmy', 3, { swap: true }], ['burglars', 3, { swap: true, coord: true }], ['kennel', 3, { swap: true, coord: true }], ['works', 9, { swap: true }],
    ['works', 2, { swap: true }], ['kennel', 4, { swap: true, coord: true }], ['order', 5, Kit.ALL], ['grandarmy', 6, Kit.ALL],
    ['works', 3, { swap: true }], ['grandarmy', 4, { swap: true }], ['burglars', 5, { swap: true, coord: true }], ['order', 7, Kit.ALL],
    ['works', 5, { swap: true }], ['kennel', 6, { swap: true, coord: true }], ['grandarmy', 8, Kit.ALL], ['works', 7, { swap: true }]]) {
    if (fought++ >= 8 && swaps > 0 && refused > 0 && checked > 50 && backs > 0) break;
    const run = labFight({ start, act: 3, combat: exp, army: 'moderate' }, seed, 0);
    const g = run.fight.game, pick = seededPlayer(seed), profile = Run.aiProfile(run);
    const mine = [];
    for (let ply = 0; ply < 160 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      const v = Engine.viewFor(g, 'enemy'), now = v.moves.enemy, A = Engine.ACTIONS.swap;
      // Their last swap is public and in their view; the pair swapped on their last turn is not offered (no swapping back).
      assert.deepEqual((v.memo.enemy && v.memo.enemy.swapped) || null, (g.memo.enemy && g.memo.enemy.swapped) || null);
      const last = g.memo.enemy && g.memo.enemy.swapped, back = last && last.key === now - 1 ? last : null;
      let ts = A.targets(v, 'enemy');
      if (exp.coord) ts = ts.filter(t => Engine.coordAllowsAction(v, 'enemy', A, t));
      if (back) { assert.ok(!ts.some(t => t.a === back.a && t.b === back.b), 'the pair just swapped is not offered'); backs++; }
      // The record: the turns they swapped on, by the public count.
      const n = AI.swapsLately(v, g.aiPlan);
      assert.equal(n, mine.filter(k => k < now && k >= now - AI.XP.swap.window).length);
      const a = AI.chooseSwap(v, { profile, expPlan: g.aiPlan });
      if (ts.length && A.canUse(v, 'enemy')) {
        const sc = AI.scoreMoves(v, { noise: false, profile, plan: g.aiPlan, swaps: ts });
        let bs = null; for (const x of sc.swaps) if (!bs || x.s > bs.s + 1e-9) bs = x;
        const bar = Math.max(best(sc), exp.coord && Engine.ACTIONS.endTurn.canUse(v, 'enemy') ? 0 : -Infinity);
        assert.equal(!!a, bs.s > bar + AI.XP.swap.margin + AI.XP.swap.again * n, `${start} ${seed} ply ${ply}: the margin with ${n} swaps lately`);
        if (!a && bs.s > bar + AI.XP.swap.margin) refused++;
        checked++;
        // The same position after a run of swaps of theirs: refused once enough of them fall in the last six turns, and
        // taken again when they are older.
        if (a && now >= 8) {
          const k = Math.floor((bs.s - bar - AI.XP.swap.margin) / AI.XP.swap.again) + 1;
          const lately = Object.assign({}, g.aiPlan, { swaps: Array.from({ length: k }, (_, i) => now - 1 - (i % AI.XP.swap.window)) });
          const older = Object.assign({}, g.aiPlan, { swaps: Array.from({ length: k }, () => now - AI.XP.swap.window - 1) });
          assert.equal(AI.swapsLately(v, lately), k);
          assert.equal(AI.chooseSwap(v, { profile, expPlan: lately }), null, 'refused after a run of swaps');
          assert.deepEqual(AI.chooseSwap(v, { profile, expPlan: older }), a, 'taken when the swaps are older than the window');
          refused++;
        }
      } else assert.equal(a, null);
      const ev = Run.enemyMove(run);
      if (!ev) break;
      if (ev.action === 'swap') { mine.push(now); swaps++; }
      assert.deepEqual(g.aiPlan.swaps || [], mine.slice(-12), 'their own record');
      if (ply % 13 === 0) assert.deepEqual(Run.sanitize(clone(run)).fight.game.aiPlan.swaps || [], g.aiPlan.swaps || [], 'kept by a save');
    }
  }
  assert.ok(swaps > 0 && refused > 0 && checked > 50 && backs > 0, JSON.stringify({ swaps, refused, checked, backs }));
  // The classic rules: no swap, no record.
  const run = labFight({ start: 'grandarmy', act: 3, army: 'moderate' }, 3, 0);
  const g = run.fight.game, pick = seededPlayer(3);
  for (let ply = 0; ply < 40 && g.phase === 'battle'; ply++) { if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; } Run.enemyMove(run); }
  assert.ok(!g.aiPlan || !('swaps' in g.aiPlan));
});

/* ---------- Supported attacks and coordinated threats ---------- */

test('supported attacks: AI.estimate and the one-ply score read the +1, and a hidden supporter of theirs counts only once it has moved', () => {
  // The horrors' 4 strikes a shown 4 of yours; another mover of theirs, one that has moved (so both sides know it as
  // a mover), stands beside it.
  const mk = (support, exp, stillHidden) => {
    const enemy = [['major', 3, 2], ['banner', 0, 5]];
    if (support) enemy.push(['sapper', 4, 1]);
    else enemy.push(['sapper', 1, 1]);
    const s = setup([['major', 4, 2], ['banner', 5, 5], ['colonel', 5, 0]], enemy, exp);
    s.turn = 'enemy';
    shown(s, 'p0');
    if (!stillHidden) Engine.byId(s, 'e2').moved = true;
    return s;
  };
  const est = s => AI.estimate(Engine.viewFor(s, 'enemy'), 'e0', 'p0');
  const att = s => AI.scoreMoves(Engine.viewFor(s, 'enemy'), { noise: false }).find(x => x.m.attack === 'p0').s;
  assert.equal(est(mk(true, { support: true })), 1, 'supported: the 4 fights as a 5 and wins');
  assert.equal(est(mk(false, { support: true })), 0, 'unsupported: a tie');
  assert.equal(est(mk(true, {})), 0, 'without the switch: a tie');
  // Their own sapper, hidden and unmoved, is no mover you know of: the clash would not count it, and neither do they.
  assert.equal(est(mk(true, { support: true }, true)), 0, 'an unmoved hidden supporter of theirs: a tie');
  assert.ok(att(mk(true, { support: true })) > att(mk(true, {})) + 1, 'the one-ply score sees the win');
  // Your 4 strikes their shown 4 with a piece of yours beside it: in the horrors' view it counts once it has moved.
  const s = setup([['major', 4, 2], ['sapper', 3, 3], ['banner', 5, 5]], [['major', 3, 2], ['banner', 0, 5], ['sapper', 1, 1]], { support: true });
  shown(s, 'e0');
  const vE = Engine.viewFor(s, 'enemy');
  const fo = Engine.fightOpts(vE, vE.pieces.find(p => p.id === 'p0'), vE.pieces.find(p => p.id === 'e0'), { attType: 'major', defType: 'major' });
  assert.equal(fo.attSupport, false, 'an unmoved hidden piece may be a trap or the Volume');
  Engine.byId(s, 'p1').moved = true;
  const vE2 = Engine.viewFor(s, 'enemy');
  assert.equal(Engine.fightOpts(vE2, vE2.pieces.find(p => p.id === 'p0'), vE2.pieces.find(p => p.id === 'e0'), { attType: 'major', defType: 'major' }).attSupport, true);
});

test('the fight table\'s positional flags (Underdogs, backstab, supported attacks) are the engine\'s, read from either side\'s view on any squares', () => {
  // AI.fightFlags keeps the flags once per pair of pieces and squares (js/ai.js fightTable); Engine.fightPair is the rule.
  const eng = o => (o.attFlank ? 1 : 0) + (o.attBehind ? 2 : 0) + (o.attSupport ? 4 : 0) + (o.defStrongroom ? 8 : 0);
  let n = 0;
  const bits = new Set();
  for (const [start, seed] of [['kennel', 5], ['burglars', 6], ['grandarmy', 7], ['asylum', 8]]) {
    const run = labFight({ start, act: 3, combat: ALL, army: 'moderate' }, seed, 0);
    const g = run.fight.game, pick = seededPlayer(seed);
    // Both sides hold the rule of the other expedition too, so every flag is asked from both views.
    for (const sd of ['player', 'enemy']) Object.assign(g.mods[sd], { underdogs: true, backstab: true, strongroom: true });
    for (let ply = 0; ply < 40 && g.phase === 'battle'; ply++) {
      if (ply % 4 === 0) for (const side of ['player', 'enemy']) {
        const v = Engine.viewFor(g, side), on = v.pieces.filter(p => p.alive && p.r >= 0);
        for (const att of on.filter(p => p.owner === side)) for (const def of on.filter(p => p.owner !== side)) {
          const hyps = [{}];
          for (const [dr, dc] of Engine.DIRS) {
            const r = def.r + dr, c = def.c + dc;
            if (!Engine.inBounds(v, r, c)) continue;
            const by = Engine.pieceAt(v, r, c);
            hyps.push({ attAt: [r, c], defAt: [def.r, def.c] });
            if (by) hyps.push({ attAt: [r, c], defAt: [def.r, def.c], gone: by.id });
          }
          for (const h of hyps) {
            const o = Engine.fightOpts(v, att, def, Object.assign({ attType: att.type || 'major', defType: def.type || 'major' }, h));
            const f = AI.fightFlags(v, att, def, h);
            assert.equal(f, eng(o), `${start} ${side} ${att.id}>${def.id} ${JSON.stringify(h)}`);
            bits.add(f); n++;
          }
        }
      }
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      if (!Run.enemyMove(run)) break;
    }
  }
  assert.ok(n > 5000, n + ' fights compared');
  assert.ok([1, 2, 4].every(b => [...bits].some(f => f & b)), 'every flag was seen: ' + [...bits].join(','));
});

test('coordinated turns: the threat model counts a line one piece of theirs may step out of before another strikes down it', () => {
  // Your runner (known: it ran far) behind a piece of yours that has moved; their 1 at the line's end (a piece the
  // runner beats: a sapper there, which a 2 cannot beat, stands in no danger down the line under either rule).
  const mk = (exp, end = 'assassin') => {
    const s = setup([['runner', 5, 2], ['major', 4, 2], ['banner', 5, 5]], [[end, 2, 2], ['banner', 0, 5], ['major', 0, 0]], exp);
    s.turn = 'enemy';
    Object.assign(Engine.byId(s, 'p0'), { moved: true, movedFar: true, far: 2, steps: 1 });
    Object.assign(Engine.byId(s, 'p1'), { moved: true, steps: 1 });
    return Engine.viewFor(s, 'enemy');
  };
  const off = AI.scoreMoves(mk({}), { noise: false }), on = AI.scoreMoves(mk({ coord: true }), { noise: false });
  const away = sc => sc.find(x => x.m.pieceId === 'e0' && x.m.c !== 2).s;
  assert.ok(away(on) > away(off) + 0.1, 'stepping out of the line is worth more when two of theirs may act');
  const other = sc => sc.find(x => x.m.pieceId === 'e2').s;
  assert.equal(other(on), other(off), 'nothing else changes');
  // A sapper at the line's end: the runner that would strike down it loses, so the opened line threatens nothing.
  const offS = AI.scoreMoves(mk({}, 'sapper'), { noise: false }), onS = AI.scoreMoves(mk({ coord: true }, 'sapper'), { noise: false });
  assert.deepEqual(onS.map(x => x.s), offS.map(x => x.s), 'a line to a piece it cannot beat is no threat');
});

/* ---------- Forward deployment ---------- */

// A random legal placement of the player's army in its zone (the many-jointed on the front row), with the Dig's walls
// laid and the Grand Army's order given at random, then the fight begun.
function randomPlacement(run, rng) {
  const r2 = clone(run), g = r2.fight.game;
  const mine = g.pieces.filter(p => p.owner === 'player');
  const front = Engine.frontRow(g, 'player');
  const sq = [];
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (Engine.inZone(g, 'player', r, c) && !Engine.isLake(g, r, c)) sq.push({ r, c, k: rng() });
  sq.sort((a, b) => a.k - b.k);
  const jointed = p => (p.quirks || []).indexOf('manyJointed') >= 0;
  const order = mine.filter(jointed).concat(mine.filter(p => !jointed(p)));
  const layout = [];
  for (const p of order) {
    const i = sq.findIndex(x => !jointed(p) || x.r === front);
    if (i < 0) return null;
    const [x] = sq.splice(i, 1);
    layout.push({ type: p.type, r: x.r, c: x.c, unit: p.unit, quirks: (p.quirks || []).slice() });
  }
  Engine.placeArmy(g, 'player', layout);
  const m = g.mods.player;
  if (m.layWalls) for (let k = 0; k < m.layWalls; k++) {
    const ts = Engine.ACTIONS.lay.targets(Engine.viewFor(g, 'player'), 'player');
    if (ts.length) Engine.deployAction(g, 'player', 'lay', ts[Math.floor(rng() * ts.length)]);
  }
  if (m.orders) Engine.deployAction(g, 'player', 'orders', Engine.ORDERS[Math.floor(rng() * Engine.ORDERS.length)]);
  Run.beginFight(r2);
  return r2;
}
// The player's attacks on the given pieces on its first turn: one move, and where a rule gives a second (Forward!, the
// second baseline action of coordinated turns), every first step that keeps the turn followed by every second.
// Fleet held twice (an ability, hidden from the horrors, any mover's, its copies stacking without limit) runs a piece
// again after a run of two squares or more: no forward square of a 7x7 board is out of reach of that second run (with
// it assumed, AI.forwardSafe placed no forward piece in any of this test's 48 fights), so the forward ranks are kept
// from every reach the horrors can know of, and a Fleet run here is stood down before the turn's other action is tried.
function firstTurnHits(g, ids) {
  const hits = s => Engine.legalMoves(s, 'player').filter(m => m.attack && ids.has(m.attack));
  const out = hits(g);
  const seconds = s0 => {
    for (const m1 of Engine.legalMoves(s0, 'player')) {
      if (m1.attack || m1.pass) continue;
      const s1 = clone(s0);
      Engine.applyMove(s1, { pieceId: m1.pieceId, r: m1.r, c: m1.c });
      if (s1.phase === 'battle' && s1.turn === 'player' && s1.extra.player && s1.extra.player.src === 'fleet' &&
        !Engine.useAction(s1, 'player', 'standDown', null)) continue;
      if (s1.phase === 'battle' && s1.turn === 'player') out.push(...hits(s1));
    }
  };
  seconds(g);
  if (Engine.canAction(g, 'player', 'forward')) { const s = clone(g); if (Engine.useAction(s, 'player', 'forward', null)) seconds(s); }
  return out;
}

test('forward deployment: every expedition, many seeds and tempers, random legal placements: no forward horror can be attacked on your first turn', () => {
  const rng = Engine.makeRng(99);
  const tempers = ['hungry', 'patient', 'searching', 'cunning'];
  let forward = 0, placements = 0;
  const shapes = new Set();
  for (const start of Kit.STARTS) for (let k = 0; k < 6; k++) {
    const cfg = { start, act: 1 + ((k * 2 + start.length) % 6), kind: ['fight', 'elite', 'fight', 'boss'][k % 4], army: ['opening', 'moderate', 'full'][k % 3],
      temper: tempers[k % 4], combat: { forwardDeploy: true, coord: k % 2 === 1 } };
    const run = Kit.buildFight(cfg, 500 + k * 13 + start.length);
    assert.ok(Run.lockLineup(run), `${start} ${k}: ${Run.lockWhy(run)}`);
    const g = run.fight.game;
    const fwd = g.pieces.filter(p => p.owner === 'enemy' && !Engine.inZone(g, 'enemy', p.r, p.c));
    assert.ok(fwd.length <= Engine.FORWARD_MAX);
    for (const p of fwd) {
      assert.equal(p.r, Engine.forwardRow(g, 'enemy'));
      assert.ok(INFO[p.type].mover && !INFO[p.type].far && p.type !== 'warlord', p.type);
      const vol = g.pieces.find(q => q.owner === 'enemy' && q.type === 'banner');
      assert.ok(Math.abs(vol.r - p.r) + Math.abs(vol.c - p.c) > 1);
    }
    forward += fwd.length;
    for (let t = 0; t < 4; t++) {
      const r2 = randomPlacement(run, rng);
      if (!r2) continue;
      const g2 = r2.fight.game;
      if (g2.phase !== 'battle' || g2.turn !== 'player') continue;
      // A forward piece some rule has moved at the start (a master's own shuffle) is no longer on its square.
      const ids = new Set(fwd.filter(p => { const q = Engine.byId(g2, p.id); return q && q.alive && q.r === p.r && q.c === p.c; }).map(p => p.id));
      if (!ids.size) continue;
      const h = firstTurnHits(g2, ids);
      assert.equal(h.length, 0, `${start} ${JSON.stringify(cfg)}: ${JSON.stringify(h[0])}`);
      placements++;
    }
  }
  assert.ok(forward >= 25, 'forward pieces placed: ' + forward);
  assert.ok(placements >= 60, 'placements checked: ' + placements);
});

test('forward deployment: the Volume is never more exposed than in the classic layout, and the setup names its shape', () => {
  for (const start of Kit.STARTS) for (const temper of ['hungry', 'patient', 'searching', 'cunning']) for (const seed of [1, 2, 3]) {
    const run = Kit.buildFight({ start, act: seed + 1, temper, combat: { forwardDeploy: true } }, seed * 31);
    assert.ok(Run.lockLineup(run));
    const g = run.fight.game, g0 = clone(g);
    g0.pieces = [];
    const v0 = Engine.viewFor(g0, 'enemy');
    const so = { layouts: C.HORROR_LAYOUTS, floor: seed + 1, skill: 3, opp: v0.armies.player, oppMods: v0.mods.player, temper };
    const a = AI.chooseHorrorSetup(v0, 'enemy', Engine.makeRng(seed), so), b = AI.horrorSetup0(v0, 'enemy', Engine.makeRng(seed), so);
    const ra = AI.volumeReach(v0, 'enemy', a.layout), rb = AI.volumeReach(v0, 'enemy', b.layout);
    assert.ok(ra.d >= rb.d && ra.open <= rb.open, `${start} ${temper} ${seed}`);
    if (a.forward) {
      assert.equal(a.forward.shape, { hungry: 'spear', patient: 'outpost', searching: 'pickets', cunning: 'lure' }[temper]);
      assert.ok(a.forward.squares.length <= AI.FORWARD[a.forward.shape].n);
      assert.ok(AI.forwardSafe(v0, 'enemy', a.layout));
    }
    // Every piece of the army, once; the roles' squares as they were.
    assert.deepEqual(a.layout.map(it => it.type).sort(), b.layout.map(it => it.type).sort());
    assert.deepEqual(a.plan, b.plan);
  }
});

test('forward deployment: the safety check reads the other side\'s public movement (a runner\'s line, the pack\'s two steps)', () => {
  // A small 6 by 6 board (water at 2,1 and 3,4): forward row 2, your front row 4. A two-step dog reaches the forward
  // row; a plain army does not.
  const g = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, maxTurns: 60, lakes: [[2, 1], [3, 4]],
    armies: { player: { major: 2, banner: 1 }, enemy: { major: 1, banner: 1 } }, combat: { forwardDeploy: true } });
  const v = Engine.viewFor(g, 'enemy');
  const lay = [{ type: 'banner', r: 0, c: 0 }, { type: 'major', r: 2, c: 2 }];
  // A runner is always assumed (a hidden kind may be one): column 2 is open, so the square is not safe...
  assert.equal(AI.forwardSafe(v, 'enemy', lay), false);
  // ...but behind water (at 3,4) a line cannot reach it, and no plain piece steps two squares.
  const lay2 = [{ type: 'banner', r: 0, c: 0 }, { type: 'major', r: 2, c: 4 }];
  assert.equal(AI.forwardSafe(v, 'enemy', lay2), true);
  // The pack's dogs step two: from (4,3) to (2,3) beside it is no attack, but a dog straight below a forward square
  // two rows down strikes it; with water between, it cannot.
  const vk = clone(v);
  vk.mods.player.pack = ['major'];
  assert.equal(AI.forwardSafe(vk, 'enemy', lay2), true);
  vk.mods.player.forcedMarch = 1; vk.mods.player.forward = 1;
  assert.equal(AI.forwardSafe(vk, 'enemy', lay2), false, 'moving twice, a piece walks round the water');
});

/* ---------- Intentions ---------- */

test('intentions: chosen by temperament, kept over several turns with progress, plain JSON, kept by a save', () => {
  const kinds = {};
  for (const [temper, type] of [['hungry', 'press'], ['searching', 'probe'], ['patient', 'hold'], ['cunning', 'bait']]) {
    const run = labFight({ start: 'grandarmy', act: 2, combat: { intent: true }, temper, army: 'moderate' }, 61, 0);
    const g = run.fight.game, pick = seededPlayer(2);
    let first = null, kept = 0, progressed = 0;
    for (let ply = 0; ply < 40 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      Run.enemyMove(run);
      const I = g.aiPlan && g.aiPlan.intent;
      if (!I) continue;
      kinds[I.type] = true;
      if (!first) { first = I; continue; }
      if (I.start === first.start && I.type === first.type && JSON.stringify(I.pieces) === JSON.stringify(first.pieces)) kept++;
      if (I.progress > 0) progressed++;
    }
    assert.ok(first, temper + ': an intention');
    assert.ok(first.type === type || (temper === 'cunning' && first.type === 'probe'), `${temper}: ${first.type}`);
    assert.ok(kept >= 2, `${temper}: kept over turns (${kept})`);
    const I = g.aiPlan.intent;
    assert.deepEqual(clone(I), I, 'plain JSON');
    // A save keeps it, over their own pieces only.
    const g2 = clone(g);
    Run.sanitizePlan(g2);
    assert.deepEqual(g2.aiPlan.intent, AI.sanitizeIntent(I, id => g.pieces.some(p => p.id === id && p.owner === 'enemy')));
    assert.deepEqual(g2.aiPlan.intent, I);
    if (progressed) kinds.progress = true;
  }
  assert.ok(kinds.press && kinds.hold && kinds.probe && kinds.progress, JSON.stringify(kinds));
  // Garbage is dropped.
  assert.equal(AI.sanitizeIntent({ type: 'press', pieces: ['p0'], target: { id: 'x', r: 1, c: 1 } }, id => id[0] === 'e'), null);
  assert.equal(AI.sanitizeIntent({ type: 'conquer', pieces: ['e0'], target: { id: 'x', r: 1, c: 1 } }, () => true), null);
});

test('intentions: a save keeps one whose piece changed sides, ended or still stored, and the decision after a reload is the same', () => {
  // Review (6 Dec 2026): sanitizeIntent kept only intentions over the horrors' own pieces, so one whose piece had changed
  // sides (bought, or committed by the Asylum) was dropped by a save: the stored plan said "none in the round after one
  // ended" (or none while it no longer stands) and the reloaded one drew a fresh intention, and another move.
  const think = r => { const T = Run.enemyThink(r, { guardMs: Infinity }); while (!T.done) T.step(Infinity); return T; };
  const decKey = T => (T.action ? 'A:' + JSON.stringify(T.action) : 'M:' + JSON.stringify((T.result || T.job.result()).move));
  let cases = 0, refilled = 0;
  for (const temper of ['hungry', 'searching', 'patient']) for (const ended of [true, false]) {
    const run = labFight({ start: 'grandarmy', act: 2, combat: { intent: true }, temper, army: 'moderate' }, 61, 0);
    const g = run.fight.game, pick = seededPlayer(3);
    const can = id => { const p = Engine.byId(g, id); return p && p.alive && p.owner === 'enemy' && !p.revealed && !p.borrowed && p.type !== 'banner'; };
    let I = null;
    for (let ply = 0; ply < 60 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      const J = g.aiPlan && g.aiPlan.intent;
      if (J && !J.failed && !J.done && J.pieces.some(can)) { I = J; break; }
      Run.enemyMove(run);
    }
    assert.ok(I, `${temper}: an intention in force at their turn`);
    // One of its pieces changes sides (bought for the fight, face down) while it is stored.
    const gone = I.pieces.find(can);
    assert.ok(Engine.borrowPiece(g, gone, 'player'));
    if (ended) g.aiPlan.intent = Object.assign(clone(I), { failed: true, end: g.turnCount || 0, why: 'lost' });
    const saved = Run.sanitize(clone(run));
    saved.aiSearchScale = run.aiSearchScale;
    const g2 = saved.fight.game;
    assert.deepEqual(g2.aiPlan.intent, g.aiPlan.intent, `${temper}${ended ? ', ended' : ''}: kept as it was`);
    // The same decided by now in both, and the same decision: none in the round after one ended; one still stored is
    // refilled (review, 7 Dec 2026: the piece that changed sides gives its place to the next mover the same rule takes,
    // where it once ended the intention, and an ending on their own pieces told their kinds by its timing).
    const iA = AI.intentOf(Engine.viewFor(g, 'enemy'), g.aiPlan), iB = AI.intentOf(Engine.viewFor(g2, 'enemy'), g2.aiPlan);
    assert.deepEqual(iB, iA, `${temper}${ended ? ', ended' : ''}: the same intention after a reload`);
    if (ended) { assert.equal(iA, null); assert.equal(iB, null); }
    else {
      const v = Engine.viewFor(g, 'enemy'), rest = I.pieces.filter(id => id !== gone);
      const pool = AI.intentPool(v, g.aiPlan, I.type, v.pieces.find(p => p.id === I.target.id)).filter(p => rest.indexOf(p.id) < 0);
      // Only where no mover can take its place does none stand (it ends as lost, as before).
      if (!rest.length && !pool.length && I.type !== 'hold') assert.equal(iA, null, `${temper}: no mover to take its place`);
      else {
        assert.ok(iA && iA.type === I.type && iA.start === I.start && iA.target.id === I.target.id && iA.pieces.indexOf(gone) < 0 &&
          rest.every(id => iA.pieces.indexOf(id) >= 0) && (!pool.length || iA.pieces.indexOf(pool[0].id) >= 0), `${temper}: refilled ${JSON.stringify(iA)}`);
        refilled++;
      }
    }
    assert.equal(decKey(think(clone(saved))), decKey(think(clone(run))), `${temper}${ended ? ', ended' : ''}: the same decision`);
    // And the same after it: the stored intention, and no clue in either.
    const ev1 = Run.enemyMove(run), ev2 = Run.enemyMove(saved);
    assert.deepEqual(g2.aiPlan.intent, g.aiPlan.intent);
    assert.equal((ev2 && ev2.clue) || null, (ev1 && ev1.clue) || null);
    cases++;
  }
  assert.equal(cases, 6);
  assert.ok(refilled >= 1, 'a refilled intention was decided by: ' + refilled);
  // Without the known-piece test, the old rule: only their own pieces (garbage is still dropped).
  const x = { type: 'probe', pieces: ['e1', 'e2'], target: { id: 'p0', r: 1, c: 1 }, failed: true, end: 4, why: 'lost' };
  assert.equal(AI.sanitizeIntent(x, id => id === 'e1'), null);
  assert.deepEqual(AI.sanitizeIntent(x, id => id === 'e1', id => id === 'e1' || id === 'e2').pieces, ['e1', 'e2']);
  assert.equal(AI.sanitizeIntent(x, () => true, id => id === 'e1'), null, 'a piece the fight does not hold drops it');
});

test('intentions: refilled when a piece of it is lost, dropped only when no mover can take its place, a new one drawn a round later; the bonus reaches the one-ply score', () => {
  const run = labFight({ start: 'grandarmy', act: 2, combat: { intent: true }, temper: 'hungry', army: 'moderate' }, 61, 0);
  const g = run.fight.game, pick = seededPlayer(2);
  for (let ply = 0; ply < 12 && g.phase === 'battle'; ply++) { if (g.turn === 'enemy') Run.enemyMove(run); else playerPly(run, pick); }
  while (g.turn !== 'enemy' && g.phase === 'battle') playerPly(run, pick);
  const I = g.aiPlan.intent;
  assert.ok(I && !I.failed && !I.done, 'an intention in force');
  const view = Engine.viewFor(g, 'enemy'), profile = Run.aiProfile(run);
  // The bonus: the one-ply score of a step by one of its pieces differs with and without the intention.
  const noI = Object.assign({}, g.aiPlan); delete noI.intent;
  const noIntentPlan = Object.assign({}, noI, { intent: Object.assign({}, I, { failed: true, end: 9999 }) });
  const a = AI.scoreMoves(view, { noise: false, profile, plan: g.aiPlan }), b = AI.scoreMoves(view, { noise: false, profile, plan: noIntentPlan });
  const mine = x => I.pieces.indexOf(x.m.pieceId) >= 0;
  assert.ok(a.some((x, i) => mine(x) && Math.abs(x.s - b[i].s) > 1e-9), 'its pieces\' moves are weighed by it');
  assert.ok(a.every((x, i) => mine(x) || x.s === b[i].s), 'no other piece\'s');
  // One of its pieces falls (as if struck): after their next move it stands, refilled (review, 7 Dec 2026: it was dropped
  // as failed, and an ending on their own pieces told their kinds by its timing): the same start and target, the fallen
  // piece's place taken by the next mover the same rule takes (AI.intentPool, nearest the target).
  const lost = Engine.byId(g, I.pieces[0]);
  lost.alive = false;
  const v1 = Engine.viewFor(g, 'enemy');
  const next = AI.intentPool(v1, g.aiPlan, I.type, v1.pieces.find(p => p.id === I.target.id)).find(p => I.pieces.indexOf(p.id) < 0);
  assert.ok(next, 'a mover to take the place');
  assert.deepEqual(AI.intentOf(v1, g.aiPlan).pieces, I.pieces.slice(1).concat([next.id]), 'decided by the refilled intention');
  Run.enemyMove(run);
  const J = g.aiPlan.intent;
  assert.ok(!J.failed && !J.done && J.start === I.start && J.target.id === I.target.id && J.pieces.indexOf(lost.id) < 0 &&
    J.pieces.length === I.pieces.length, JSON.stringify(J));
  // Only where no mover can take the place is it dropped as failed (the view with every mover the rule takes fallen).
  const vx = clone(Engine.viewFor(g, 'enemy'));
  for (const p of AI.intentPool(vx, g.aiPlan, J.type, vx.pieces.find(p => p.id === J.target.id))) { const x = vx.pieces.find(q => q.id === p.id); x.alive = false; x.revealed = true; }
  const L = AI.nextIntent(vx, g.aiPlan, J);
  assert.ok(L.failed && L.why === 'lost' && L.start === I.start, JSON.stringify(L));
  g.aiPlan.intent = L;
  // No intention in the round it ended; a fresh one after.
  assert.equal(AI.intentOf(Engine.viewFor(g, 'enemy'), Object.assign({}, g.aiPlan, { intent: L })), null);
  for (let ply = 0; ply < 8 && g.phase === 'battle'; ply++) { if (g.turn === 'enemy') Run.enemyMove(run); else playerPly(run, pick); }
  const K = g.aiPlan.intent;
  assert.ok(K && K.start > L.start && K.pieces.indexOf(lost.id) < 0, JSON.stringify(K));
});

test('intentions: only for the horrors with the switch; without it the plan carries none', () => {
  const run = labFight({ start: 'dig', act: 2, temper: 'hungry' }, 61, 0);
  const g = run.fight.game, pick = seededPlayer(2);
  for (let ply = 0; ply < 20 && g.phase === 'battle'; ply++) { if (g.turn === 'enemy') Run.enemyMove(run); else playerPly(run, pick); }
  assert.ok(!g.aiPlan || !('intent' in g.aiPlan));
  assert.equal(AI.intentOf(Engine.viewFor(g, 'enemy'), g.aiPlan || {}), null);
  const r2 = Kit.buildFight({ start: 'dig', act: 2, combat: { intent: true } }, 61);
  assert.ok(Run.lockLineup(r2));
  assert.ok(r2.fight.game.mods.enemy.intent && !r2.fight.game.mods.player.intent);
});

/* ---------- Pressure, the Manuscript and the Shelves ---------- */

test('the Manuscript: ending a move on it is valued as a read (less a hidden reader\'s cover), movers close in; pressure prefers progress', () => {
  const mk = exp => {
    const s = setup([['captain', 5, 0], ['banner', 5, 5], ['sapper', 4, 4]], [['major', 2, 2], ['runner', 1, 3], ['banner', 0, 5], ['sapper', 1, 0]], exp);
    s.turn = 'enemy';
    return s;
  };
  const sOn = mk({ manuscript: true }), sOff = mk({});
  const M = Engine.manuscriptSquare(sOn);
  sOn.memo.enemy.manuscript = { r: M.r, c: M.c, by: null };
  sOff.memo.enemy.manuscript = { r: M.r, c: M.c, by: null };   // the switch, not the memo, turns it on
  const on = AI.scoreMoves(Engine.viewFor(sOn, 'enemy'), { noise: false }), off = AI.scoreMoves(Engine.viewFor(sOff, 'enemy'), { noise: false });
  const onto = sc => sc.find(x => x.m.r === M.r && x.m.c === M.c && !x.m.attack);
  assert.ok(onto(on), 'a move ends on the Manuscript');
  assert.ok(onto(on).s > onto(off).s + 0.3, 'the read is worth something');
  sOn.memo.enemy.manuscript.by = 'player';
  const spent = AI.scoreMoves(Engine.viewFor(sOn, 'enemy'), { noise: false });
  assert.deepEqual(spent, off, 'once read, nothing');
  // Pressure: stage 2, a round before the narrowing: every attack and every new depth is pushed.
  const sp = mk({ pressure: true }), sq = mk({});
  const P = Engine.PRESSURE;
  const memo = { quiet: P.narrow - 1, stage: 2, low: 99, seen: [], depth: { player: 1, enemy: 1 } };
  sp.memo.enemy.pressure = clone(memo); sq.memo.enemy.pressure = clone(memo);
  const a = AI.scoreMoves(Engine.viewFor(sp, 'enemy'), { noise: false }), b = AI.scoreMoves(Engine.viewFor(sq, 'enemy'), { noise: false });
  const pu = 2.5;
  for (let i = 0; i < a.length; i++) {
    const deeper = !a[i].m.attack && a[i].m.r > 1 && INFO[Engine.byId(sp, a[i].m.pieceId).type].mover;
    const want = a[i].m.attack ? pu * AI.XP.pressure.fight : deeper ? pu * AI.XP.pressure.depth : 0;
    assert.ok(Math.abs(a[i].s - b[i].s - want) < 1e-9, JSON.stringify(a[i].m));
  }
});

test('the Shifting Shelves: a passage closing within a round is no road for the routes', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['major', 0, 2], ['banner', 0, 5]], { shelves: true });
  s.memo.enemy.shelves = { cells: [{ r: 2, c: 2, lake: false }, { r: 2, c: 1, lake: true }], next: 5, changes: 0 };
  s.turnCount = 3;
  let v = Engine.viewFor(s, 'enemy');
  const closing = AI.shelvesClosing(v, 'enemy');
  assert.ok(closing && closing.has(2 * s.cols + 2) && closing.size === 1, 'the open passage only');
  const D = AI.routeMap(v, 0, 2, closing), D0 = AI.routeMap(v, 0, 2, null);
  assert.ok(D[3 * s.cols + 2] > D0[3 * s.cols + 2], 'the way round');
  s.turnCount = 1;
  assert.equal(AI.shelvesClosing(Engine.viewFor(s, 'enemy'), 'enemy'), null, 'not yet');
  const s2 = setup([['captain', 5, 0], ['banner', 5, 5]], [['major', 0, 2], ['banner', 0, 5]]);
  s2.memo.enemy.shelves = s.memo.enemy.shelves; s2.turnCount = 3;
  assert.equal(AI.shelvesClosing(Engine.viewFor(s2, 'enemy'), 'enemy'), null, 'without the switch');
});

/* ---------- Every switch at once ---------- */

test('every rule at once: fights end in a result, the new actions are used, and nothing illegal is tried', () => {
  const used = {};
  const play = (start, seed) => {
    const run = labFight({ start, act: 3, combat: ALL, army: 'moderate', temper: ['hungry', 'cunning', 'patient', 'searching'][start.length % 4] }, seed, 0.2);
    const g = run.fight.game, pick = seededPlayer(start.length);
    let ply = 0;
    for (; ply < 400 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      const ev = Run.enemyMove(run);
      assert.ok(ev, `${start} ply ${ply}: the horrors always act`);
      if (ev.action) used[ev.action] = (used[ev.action] || 0) + 1;
    }
  };
  const all = () => used.endTurn > 0 && used.swap > 0 && used.probe > 0;
  for (const start of Kit.STARTS) play(start, 11 + start.length);
  // Seven fights can leave a rare action unused as the horrors' play changes (the swap, 8 Dec 2026, when they began to
  // defend their Volume): a second round of fights on other seeds, every rule still checked in each.
  for (let round = 1; round <= 2 && !all(); round++) for (const start of Kit.STARTS) play(start, 11 + start.length + 100 * round);
  assert.ok(all(), JSON.stringify(used));
});
