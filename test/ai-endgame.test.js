'use strict';
/* The horrors' endgame and the objectives (js/ai.js, js/search.js; docs/ENDGAME_AUDIT.md 9-11, docs/AI.md 3.8): under the
 * combat rules the hunt starts on knowledge, walks through guards at a cost and is drawn to the first guard, keeps its
 * second action and does not end its turn while a move still closes in; the Breach and the Rout are played toward and
 * against; turn-using actions are offered only where the two-action turn allows them; a new intention gives the player
 * one vague, public clue. Classic play is decision for decision what it was (test/ai-combat.test.js holds the recorded
 * fixtures and the committed AI's comparison; here a light check of the new fields). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const Search = require('../js/search.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Kit = require('./combat-kit.js');
const { INFO } = Engine;
const clone = o => JSON.parse(JSON.stringify(o));

function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false, far: 0, steps: 0,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] };
}
/* A begun game (the fight's start fires, so each objective keeps its state) from a compact layout, with the named rules. */
function setup(player, enemy, combat, opts) {
  opts = opts || {};
  const P = Engine.PRESETS[opts.preset || 'skirmish'];
  const s = Engine.createGame(Object.assign({}, P, { presetId: P.id, armies: { player: P.army, enemy: P.army }, combat: combat || {}, seed: opts.seed || 7 }));
  s.pieces = [];
  player.forEach(([type, r, c], i) => s.pieces.push(piece('p' + i, 'player', type, r, c)));
  enemy.forEach(([type, r, c], i) => s.pieces.push(piece('e' + i, 'enemy', type, r, c)));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.notes = Engine.startBattle(s);
  if (opts.turn) s.turn = opts.turn;
  return s;
}
const show = (s, id) => { const p = Engine.byId(s, id); p.revealed = true; p.seen = 'fight'; return p; };
// A fallen piece lies face up (every view reads its kind: the public count).
const kill = (s, id) => { const p = Engine.byId(s, id); p.alive = false; p.revealed = true; p.seen = p.seen || 'fight'; s.falls[p.owner][p.type] = (s.falls[p.owner][p.type] || 0) + 1; return p; };
const prof = k => C.aiProfileOf(k, 'fight');
const bestOf = sc => sc.reduce((a, x) => (!a || x.s > a.s ? x : a), null);
const scoreOf = (sc, f) => { const x = sc.find(f); return x ? x.s : null; };
// A seeded player: half the time an attack when one is legal, else any legal move (test/ai-combat.test.js's).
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
function playerPly(run, pick) {
  const g = run.fight.game, mv = pick(g);
  if (mv) return Run.playerMove(run, mv);
  if (Engine.canAction(g, 'player', 'endTurn')) return Run.useAction(run, 'endTurn', null);
  return null;
}
function labFight(cfg, seed, scale) {
  const run = Kit.buildFight(cfg, seed);
  run.aiSearchScale = scale == null ? 0 : scale;
  assert.ok(Run.lockLineup(run), Run.lockWhy(run));
  Run.beginFight(run);
  return run;
}
// Eight movers a side on the 8x8 board (more than ENDGAME.movers), the player's Volume at (7,0).
const BIG_P = [['banner', 7, 0], ['mine', 7, 1], ['mine', 6, 0], ['warlord', 6, 3], ['captain', 6, 4], ['captain', 6, 6], ['sapper', 7, 4],
  ['runner', 7, 6], ['runner', 5, 7], ['assassin', 7, 7], ['sapper', 6, 7]];
const BIG_E = [['banner', 0, 7], ['mine', 0, 6], ['warlord', 1, 4], ['captain', 2, 3], ['captain', 1, 1], ['sapper', 1, 2], ['runner', 2, 0],
  ['runner', 0, 1], ['assassin', 0, 3], ['sapper', 0, 4]];

/* ---------- B. The pursuit ---------- */

test('the hunt starts on knowledge: a shown Volume with more than five movers a side turns the hunter on from skill 1 (combat rules only)', () => {
  for (const combat of [{ coord: 1, pressure: 1 }, { coord: 1 }, {}]) for (const skill of [0, 1, 2, 3, 4]) {
    const s = setup(BIG_P, BIG_E, combat, { preset: 'battle', turn: 'enemy' });
    show(s, 'p0');
    const v = Engine.viewFor(s, 'enemy');
    assert.ok(AI.moversLeft(v, 'enemy') > AI.ENDGAME.movers && AI.moversLeft(v, 'player') > AI.ENDGAME.movers);
    const sc = AI.scoreMoves(v, { profile: prof(skill), noise: false });
    const hunting = !!sc.hunt || sc.some(x => x.info && x.info.hunter);
    const want = Object.keys(combat).length > 0 && skill >= 1;
    assert.equal(hunting, want, `${JSON.stringify(combat)} skill ${skill}`);
    if (want) {
      assert.equal(sc.hunt.cand, 'p0', 'the shown Volume is the candidate');
      // The trade rule stays at skill 4 (the endgame layer, by the head-count): a hunt on knowledge alone is not the endgame.
      assert.equal(sc.sit.endgame, false);
    }
  }
  // Pressure's group of two (stage 3) turns it on too, and from turn ENDGAME.turn, with nothing known.
  const s = setup(BIG_P, BIG_E, { coord: 1, pressure: 1 }, { preset: 'battle', turn: 'enemy' });
  let sc = AI.scoreMoves(Engine.viewFor(s, 'enemy'), { profile: prof(1), noise: false });
  assert.ok(!sc.hunt, 'nothing known, nothing hunted');
  s.memo.enemy.pressure.stage = 3;
  sc = AI.scoreMoves(Engine.viewFor(s, 'enemy'), { profile: prof(1), noise: false });
  assert.ok(sc.hunt, 'pressure at stage 3');
  s.memo.enemy.pressure.stage = 0;
  s.turnCount = AI.ENDGAME.turn;
  sc = AI.scoreMoves(Engine.viewFor(s, 'enemy'), { profile: prof(1), noise: false });
  assert.ok(sc.hunt, 'from turn ' + AI.ENDGAME.turn);
  // Classic: from turn 40 nothing changes (the head-count alone starts the endgame).
  const c = setup(BIG_P, BIG_E, {}, { preset: 'battle', turn: 'enemy' });
  c.turnCount = AI.ENDGAME.turn + 5;
  const sc2 = AI.scoreMoves(Engine.viewFor(c, 'enemy'), { profile: prof(4), noise: false });
  assert.ok(!sc2.hunt && !sc2.some(x => x.info && x.info.hunter) && !sc2.sit.endgame);
});

test('the walk passes a guard at a cost (more for one the walker may lose to), and the hunter is drawn to the first guard on it', () => {
  // The player's Volume shown in the corner, walled by two hidden pieces; the hunter beside both.
  const P = [['banner', 5, 0], ['sapper', 4, 0], ['runner', 5, 1], ['captain', 3, 5], ['assassin', 5, 5]];
  const E = [['banner', 0, 5], ['warlord', 4, 1], ['captain', 1, 2], ['runner', 0, 0], ['mine', 0, 4]];
  for (const combat of [{ coord: 1 }, {}]) {
    const s = setup(P, E, combat, { turn: 'enemy' });
    show(s, 'p0');
    const v = Engine.viewFor(s, 'enemy');
    const sc = AI.scoreMoves(v, { profile: prof(combat.coord ? 2 : 4), noise: false });
    if (!combat.coord) {
      // Classic, at skill 4 with five movers or fewer: the old walk has no road through the guards, so no step counts.
      assert.ok(sc.sit.endgame);
      assert.ok(!sc.hunt);
      continue;
    }
    assert.ok(sc.hunt, 'hunting');
    assert.equal(sc.hunt.cand, 'p0');
    assert.ok(['p1', 'p2'].indexOf(sc.hunt.guard) >= 0, 'the first guard on the walk is one of the two: ' + sc.hunt.guard);
    const hunter = sc.hunt.hunter;
    const att = sc.find(x => x.m.pieceId === hunter && x.m.attack === sc.hunt.guard);
    assert.ok(att && att.info.hunter, 'the hunter may strike the guard');
    // The bonus is the walk's: the same attack by the same piece, with the hunt off (the profile without the hunt layer).
    // (Its combat additions off too: they bring the endgame layer, whose hunter is the same walk.)
    const noHunt = Object.assign({}, prof(2), { layers: prof(2).layers.filter(l => l !== 'hunt'), combat: null });
    const sc0 = AI.scoreMoves(v, { profile: noHunt, noise: false });
    const att0 = sc0.find(x => x.m.pieceId === hunter && x.m.attack === sc.hunt.guard);
    assert.ok(att.s > att0.s + 0.5, `drawn to the guard: ${att.s.toFixed(2)} against ${att0.s.toFixed(2)}`);
  }
  // walkCost itself: a wall of their pieces is passable at 1 + extra; water is not.
  const s = setup(P, E, { coord: 1 }, { turn: 'enemy' });
  const grid = new Array(s.rows * s.cols).fill(null);
  for (const p of s.pieces) if (p.alive) grid[p.r * s.cols + p.c] = p;
  const t0 = 5 * s.cols + 0;
  const D = AI.walkCost(s, grid, t0, 'player', null, () => 2);
  assert.equal(D[t0], 0);
  assert.equal(D[4 * s.cols + 1], 1 + (1 + 2), 'from (4,1): through a guard (3) onto the Volume (1)');
  for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) if (Engine.isLake(s, r, c)) assert.equal(D[r * s.cols + c], Infinity);
  const g2 = AI.firstOnWalk(s, grid, D, 4 * s.cols + 1, t0, 'player', () => 2);
  assert.ok(g2 && ['p1', 'p2'].indexOf(g2.id) >= 0);
  // walkInt (Dial's buckets, for a whole-number cost) gives walkCost's costs on any board.
  const rng = Engine.makeRng(5);
  for (let t = 0; t < 200; t++) {
    const view = { rows: 7, cols: 7, lakeGrid: new Array(49).fill(0) };
    for (let i = 0; i < 49; i++) if (rng() < 0.12) view.lakeGrid[i] = 1;
    const gr = new Array(49).fill(null);
    for (let i = 0; i < 49; i++) if (!view.lakeGrid[i] && rng() < 0.3) gr[i] = { alive: true, owner: rng() < 0.5 ? 'player' : 'enemy' };
    let to; do { to = Math.floor(rng() * 49); } while (view.lakeGrid[to]);
    const block = rng() < 0.3 ? new Set([Math.floor(rng() * 49)]) : null;
    assert.deepEqual(Array.from(AI.walkInt(view, gr, to, 'player', block, 2)), Array.from(AI.walkCost(view, gr, to, 'player', block, () => 2)));
  }
});

test('the walk: the walker\'s own Volume and its traps that cannot step are walls, as water is (an escort walked through its own Volume)', () => {
  // Bot measurement (7 Dec 2026): a Watch master fight ran out its 199 rounds with both Volumes shown. The escort's walk to
  // the guard took the walker's own pieces to stand aside, its Volume too, so the road round the water scored as a step
  // away and the hunt stood still. The pieces that never stand aside are walls now (AI.walkWalls), read from their view.
  const P = [['banner', 5, 0], ['mine', 4, 0], ['mine', 5, 1], ['runner', 5, 5]];
  const E = [['captain', 0, 0], ['banner', 0, 2], ['mine', 1, 2], ['sapper', 0, 3], ['runner', 1, 5]];
  const s = setup(P, E, { coord: 1 }, { turn: 'enemy' });
  const v = Engine.viewFor(s, 'enemy'), at = (r, c) => r * v.cols + c;
  const gridOf = view => { const g = new Array(view.rows * view.cols).fill(null); for (const p of view.pieces) if (p.alive && p.r >= 0) g[at(p.r, p.c)] = p; return g; };
  const grid = gridOf(v), t0 = at(4, 0);
  const D = AI.walkInt(v, grid, t0, 'player', null, 2);
  assert.equal(D[at(0, 2)], Infinity, 'their own Volume');
  assert.equal(D[at(1, 2)], Infinity, 'their own trap, which cannot step');
  assert.ok(D[at(0, 0)] < Infinity && D[at(0, 3)] < Infinity, 'their movers stand aside');
  assert.deepEqual(Array.from(AI.walkCost(v, grid, t0, 'player', null, () => 2)), Array.from(D), 'walkCost the same');
  // The same as water on those squares (and nothing there): every other square's cost unchanged.
  const w = JSON.parse(JSON.stringify(v));
  w.lakeGrid = w.lakeGrid.slice(); w.lakeGrid[at(0, 2)] = 1; w.lakeGrid[at(1, 2)] = 1;
  w.pieces = w.pieces.filter(p => !(p.owner === 'enemy' && (p.type === 'banner' || p.type === 'mine')));
  assert.deepEqual(Array.from(AI.walkInt(w, gridOf(w), t0, 'player', null, 2)), Array.from(D));
  // Their walls only: your Volume and traps are pieces of theirs to pass, at a cost.
  assert.ok(D[at(5, 0)] < Infinity && D[at(5, 1)] < Infinity);
  // A trap that can step is no wall: walking traps, or one with its step left.
  const tw = JSON.parse(JSON.stringify(v)); tw.mods.enemy.walkingWards = 1;
  assert.ok(AI.walkInt(tw, gridOf(tw), t0, 'player', null, 2)[at(1, 2)] < Infinity, 'walking traps');
  const mo = JSON.parse(JSON.stringify(v)); mo.pieces.find(p => p.owner === 'enemy' && p.type === 'mine').moveOnce = 1;
  assert.ok(AI.walkInt(mo, gridOf(mo), t0, 'player', null, 2)[at(1, 2)] < Infinity, 'a step left');
  assert.equal(AI.walkWalls(v, grid, 'player').reduce((a, x) => a + x, 0), 2);
  // The player's walls are its own: from the player's side, their Volume and trap are pieces to pass.
  const vp = Engine.viewFor(s, 'player');
  assert.equal(AI.walkWalls(vp, gridOf(vp), 'enemy') && AI.walkWalls(vp, gridOf(vp), 'enemy')[at(0, 2)], 0);
});

test('a pressure group is read as the candidates: the weighted marks keep it, and the hunter takes its member nearest by the walk', () => {
  const P = [['banner', 5, 0], ['mine', 5, 5], ['sapper', 4, 0], ['captain', 3, 5], ['assassin', 5, 4], ['runner', 4, 5]];
  const E = [['banner', 0, 5], ['warlord', 1, 0], ['captain', 1, 2], ['major', 0, 1], ['mine', 0, 4]];
  const s = setup(P, E, { coord: 1, pressure: 1 }, { turn: 'enemy' });
  // Pressure's group of two holding your Volume (stage 3): your Volume and a trap, far apart.
  s.memo.enemy.pressure.stage = 3;
  s.zones.enemy.push({ ids: ['p0', 'p1'], type: 'banner', n: 1, why: 'pressure' });
  const v = Engine.viewFor(s, 'enemy');
  const b = AI.weighBeliefs(v, AI.beliefs(v), prof(3), null);
  const pb = id => (b.pieces[id] && b.pieces[id].probs.banner) || 0;
  assert.ok(Math.abs(pb('p0') + pb('p1') - 1) < 1e-9, 'the weighted marks keep the group');
  for (const id of ['p2', 'p3', 'p4', 'p5']) assert.equal(pb(id), 0);
  // The trap in the far corner, with two still pieces beside it, is the likelier by their prior...
  assert.ok(pb('p1') > pb('p0'));
  const sc = AI.scoreMoves(v, { profile: prof(3), noise: false });
  assert.ok(sc.hunt, 'hunting from the group of two');
  // ...but your Volume's square is the nearer by the walk from their movers (the likeliest by less than ENDGAME.likely).
  assert.equal(sc.hunt.cand, 'p0', 'the member nearest by the walk');
});

test('two actions a turn: no End turn while a move of the hunter\'s or escort\'s still closes in; an escort is named for the guard', () => {
  const P = [['banner', 5, 0], ['sapper', 4, 0], ['runner', 5, 1], ['captain', 3, 5], ['assassin', 5, 5]];
  const E = [['banner', 0, 5], ['warlord', 2, 2], ['captain', 1, 2], ['major', 0, 1], ['mine', 0, 4]];
  const s = setup(P, E, { coord: 1 }, { turn: 'enemy' });
  show(s, 'p0');
  // The turn's first action: a quiet step far from the hunt.
  const ev = Engine.applyMove(s, { pieceId: 'e3', r: 0, c: 2 });
  assert.ok(ev && s.turn === 'enemy', 'the second action is open');
  const v = Engine.viewFor(s, 'enemy');
  assert.ok(Engine.ACTIONS.endTurn.canUse(v, 'enemy'));
  const sc = AI.scoreMoves(v, { profile: prof(2), noise: false });
  assert.ok(sc.hunt && sc.hunt.closes, 'a move still closes on the Volume');
  // Every score at or below standing still: End turn only without the hunt's closing move.
  const flat = sc.map(x => Object.assign({}, x, { s: -1 }));
  Object.defineProperty(flat, 'hunt', { value: sc.hunt, enumerable: false });
  assert.equal(AI.chooseEndTurn(v, { xBase: { view: v, sc: flat, swaps: null } }), null);
  const flat2 = sc.map(x => Object.assign({}, x, { s: -1 }));
  Object.defineProperty(flat2, 'hunt', { value: Object.assign({}, sc.hunt, { closes: false }), enumerable: false });
  assert.deepEqual(AI.chooseEndTurn(v, { xBase: { view: v, sc: flat2, swaps: null } }), { id: 'endTurn', target: null });
  // The playouts' End turn reads the same.
  assert.equal(AI.skipAction(v, { profile: prof(2) }), null);
  // An escort: under two actions a turn the other free mover walks too (toward the first guard, or as a second hunter).
  assert.ok(sc.hunt.escort && sc.hunt.escort !== sc.hunt.hunter, 'an escort is named');
  assert.ok(sc.some(x => x.info && x.info.escort), 'its moves are scored as the escort\'s');
});

test('whole fights under every rule: the horrors take End turn while hunting only when nothing of the hunt closes in', () => {
  let hunted = 0;
  for (let k = 0; k < 3; k++) {
    const run = labFight({ start: Kit.STARTS[(k * 3) % Kit.STARTS.length], act: 2 + k, kind: 'fight', combat: Kit.ALL }, 820 + k, 0);
    const g = run.fight.game, pick = seededPlayer(k + 5);
    for (let ply = 0; ply < 160 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { playerPly(run, pick); continue; }
      const v = Engine.viewFor(g, 'enemy');
      const sc = AI.scoreMoves(v, { profile: Run.aiProfile(run), plan: g.aiPlan, noise: false });
      const ev = Run.enemyMove(run);
      if (sc.hunt) hunted++;
      if (ev && ev.action === 'endTurn') assert.ok(!(sc.hunt && sc.hunt.closes), 'End turn while a hunt move closed in, ply ' + ply);
    }
  }
  assert.ok(hunted > 0, 'some decisions were made hunting');
});

/* ---------- A. The objectives ---------- */

test('the Breach: a piece of yours on their back row is attacked when an attack exists, even at a loss, and the search sees the end', () => {
  const P = [['banner', 5, 0], ['warlord', 1, 3], ['captain', 4, 2], ['sapper', 4, 3], ['mine', 5, 1], ['assassin', 4, 5], ['runner', 5, 5]];
  const E = [['banner', 0, 0], ['mine', 1, 0], ['sapper', 0, 4], ['major', 2, 2], ['runner', 1, 5], ['captain', 2, 0]];
  // The same with the captain beside the Volume's open side: in E a hidden piece three squares from the Volume is a
  // raider no guard of theirs reaches in time, worth a desperate strike Breach or no Breach (the race, docs/AI.md 0).
  const E2 = E.map(x => (x[0] === 'captain' ? ['captain', 1, 1] : x));
  const made = (combat, e) => {
    const s = setup(P, e || E, combat, { turn: 'player' });
    Engine.byId(s, 'p1').moved = true;
    Engine.applyMove(s, { pieceId: 'p1', r: 0, c: 3 });
    if (s.turn === 'player') Engine.useAction(s, 'player', 'endTurn', null);
    assert.equal(s.turn, 'enemy');
    return s;
  };
  for (const skill of [0, 1, 3]) for (const e of [E, E2]) {
    const v = Engine.viewFor(made({ breach: 1, coord: 1 }, e), 'enemy');
    const mv = AI.chooseMove(v, { profile: prof(skill), rng: Engine.makeRng(1) });
    assert.equal(mv.attack, 'p1', 'skill ' + skill + ': the 3 strikes the hidden piece on its back row');
    // Without the Breach the same 3 keeps away from it (a hidden piece that has moved is likely stronger), where the
    // Volume is guarded.
    if (e !== E2) continue;
    const v0 = Engine.viewFor(made({ coord: 1 }, e), 'enemy');
    assert.notEqual(AI.chooseMove(v0, { profile: prof(skill), rng: Engine.makeRng(1) }).attack, 'p1', 'skill ' + skill + ' without the Breach');
  }
  // Left standing, it wins as their turn ends: the engine says so, and the search's playouts reach it.
  const s = made({ breach: 1, coord: 1 });
  Engine.applyMove(s, { pieceId: 'e3', r: 3, c: 2 });
  if (s.turn === 'enemy') Engine.useAction(s, 'enemy', 'endTurn', null);
  assert.equal(s.phase, 'over');
  assert.deepEqual([s.winner, s.reason], ['player', 'breach']);
  const v = Engine.viewFor(made({ breach: 1, coord: 1 }), 'enemy');
  const R = Search.searchMove(v, prof(5), { rng: Engine.makeRng(4), guardMs: Infinity });
  assert.equal(R.move.attack, 'p1', 'the search strikes it too');
});

test('the Breach: a piece of theirs that steps out of a line your runner may run to their back row pays for the line it opens', () => {
  // Their 1 at (1,3) stands in column 3, between your shown runner and the open square (0,3) of their back row; it
  // beats no runner, so it guards nothing but the line. Stepping to (1,4) opens the column. With your runner in the
  // column (4,3) the line it blocked was half a wall (your runner strikes it, then runs on the turn after: two steps);
  // open, the runner arrives next turn. At (4,2) your runner runs along its row into the open column first (two steps).
  // Either way half the line's weight (OBJ.breach.guard × near[2]). Stepping along the line, to (2,3), opens nothing.
  // (9 Dec 2026: the guard read the lines as they stood, so a piece leaving one was never charged.)
  for (const rc of [[4, 3], [4, 2]]) for (const skill of [1, 3]) {
    const P = [['banner', 5, 0], ['mine', 5, 1], ['runner', rc[0], rc[1]], ['captain', 5, 3], ['sapper', 5, 5]];
    const E = [['banner', 0, 0], ['mine', 0, 1], ['assassin', 1, 3], ['major', 1, 5], ['captain', 1, 1]];
    const sc = combat => { const s = setup(P, E, combat, { turn: 'enemy' }); show(s, 'p2').moved = true;
      return AI.scoreMoves(Engine.viewFor(s, 'enemy'), { profile: prof(skill), noise: false }); };
    const a = sc({ breach: 1, coord: 1 }), b = sc({ coord: 1 });
    const d = (r, c) => scoreOf(a, x => x.m.pieceId === 'e2' && x.m.r === r && x.m.c === c) - scoreOf(b, x => x.m.pieceId === 'e2' && x.m.r === r && x.m.c === c);
    const W = AI.OBJ.breach.guard * AI.OBJ.breach.near[2];
    assert.ok(Math.abs(d(1, 4) + W) < 1e-6, `${rc} skill ${skill}: stepping aside ${d(1, 4)}`);
    assert.ok(Math.abs(d(2, 3)) < 1e-6, `${rc} skill ${skill}: along the line ${d(2, 3)}`);
  }
});

test('the Breach: a safe arrival on their back row is taken; an arrival they can strike is worth less; their movers near my back row are guarded', () => {
  const P = [['banner', 5, 0], ['mine', 5, 1], ['captain', 4, 0], ['sapper', 3, 2], ['runner', 4, 2], ['assassin', 5, 2]];
  const E = [['banner', 0, 0], ['mine', 1, 0], ['colonel', 4, 5], ['major', 1, 2], ['runner', 0, 5], ['captain', 1, 1]];
  for (const skill of [1, 3]) {
    const s = setup(P, E, { breach: 1, coord: 1 }, { turn: 'enemy' });
    const v = Engine.viewFor(s, 'enemy');
    const sc = AI.scoreMoves(v, { profile: prof(skill), noise: false });
    assert.deepEqual([bestOf(sc).m.pieceId, bestOf(sc).m.r, bestOf(sc).m.c], ['e2', 5, 5], 'skill ' + skill + ': the safe arrival');
    const ch = AI.chooseMove(v, { profile: prof(skill), rng: Engine.makeRng(2) });
    assert.deepEqual([ch.pieceId, ch.r, ch.c, ch.attack], ['e2', 5, 5, null]);
    // Without the Breach it is one quiet step among others.
    const sc0 = AI.scoreMoves(Engine.viewFor(setup(P, E, { coord: 1 }, { turn: 'enemy' }), 'enemy'), { profile: prof(skill), noise: false });
    assert.ok(scoreOf(sc0, x => x.m.pieceId === 'e2' && x.m.r === 5 && x.m.c === 5) < 1);
  }
  // An arrival a piece of theirs beside the square can strike is worth less than a safe one.
  const s2 = setup([['banner', 5, 0], ['mine', 5, 1], ['captain', 4, 0], ['sapper', 3, 2], ['captain', 5, 4], ['assassin', 5, 2]], E, { breach: 1, coord: 1 }, { turn: 'enemy' });
  show(s2, 'p4');
  const sc2 = AI.scoreMoves(Engine.viewFor(s2, 'enemy'), { profile: prof(3), noise: false });
  const safe = AI.scoreMoves(Engine.viewFor(setup(P, E, { breach: 1, coord: 1 }, { turn: 'enemy' }), 'enemy'), { profile: prof(3), noise: false });
  assert.ok(scoreOf(sc2, x => x.m.pieceId === 'e2' && x.m.r === 5 && x.m.c === 5) < scoreOf(safe, x => x.m.pieceId === 'e2' && x.m.r === 5 && x.m.c === 5) - 10);
  // The guard: a runner of theirs that may reach my open back row next turn is answered by a mover stepping beside it.
  const G = setup([['banner', 5, 0], ['mine', 5, 1], ['runner', 3, 3], ['captain', 4, 0], ['sapper', 5, 5]],
    [['banner', 0, 0], ['mine', 0, 1], ['captain', 1, 2], ['major', 2, 5], ['runner', 1, 0]], { breach: 1, coord: 1 }, { turn: 'enemy' });
  show(G, 'p2');
  const vg = Engine.viewFor(G, 'enemy');
  const scg = AI.scoreMoves(vg, { profile: prof(1), noise: false });
  const guardStep = scoreOf(scg, x => x.m.pieceId === 'e2' && x.m.r === 1 && x.m.c === 3);
  const scg0 = AI.scoreMoves(Engine.viewFor(setup([['banner', 5, 0], ['mine', 5, 1], ['runner', 3, 3], ['captain', 4, 0], ['sapper', 5, 5]],
    [['banner', 0, 0], ['mine', 0, 1], ['captain', 1, 2], ['major', 2, 5], ['runner', 1, 0]], { coord: 1 }, { turn: 'enemy' }), 'enemy'), { profile: prof(1), noise: false });
  assert.ok(guardStep != null && guardStep > scoreOf(scg0, x => x.m.pieceId === 'e2' && x.m.r === 1 && x.m.c === 3) + 1, 'the captain steps beside the open square the runner could reach');
  // A square of my back row held by a piece your runner beats is no wall: it is guarded as an open one.
  const O = (combat) => setup([['banner', 5, 5], ['runner', 4, 0], ['captain', 5, 3], ['sapper', 4, 4], ['mine', 5, 4]],
    [['assassin', 0, 0], ['banner', 0, 5], ['captain', 0, 2], ['mine', 0, 4], ['major', 1, 4], ['runner', 0, 3]], combat, { turn: 'enemy' });
  const so = O({ breach: 1, coord: 1 }), so0 = O({ coord: 1 });
  show(so, 'p1'); show(so0, 'p1');
  const cover = sc => scoreOf(sc, x => x.m.pieceId === 'e2' && x.m.r === 0 && x.m.c === 1);
  const sco = AI.scoreMoves(Engine.viewFor(so, 'enemy'), { profile: prof(1), noise: false });
  assert.ok(cover(sco) > cover(AI.scoreMoves(Engine.viewFor(so0, 'enemy'), { profile: prof(1), noise: false })) + 5, 'the 6 steps beside the 1 your runner can strike down the column');
  assert.equal(bestOf(sco).m.pieceId, 'e2');
});

test('a second move from your relics: a step two squares from your piece that beats it, an empty square between, pays only where a public relic lets that piece step and strike (the Relay Baton any piece, the Side Drum a 1 or 2)', () => {
  // Their 1 (e2) at (1,3) may step to (2,3), two squares from your shown piece at (4,3) with (3,3) empty between. Your
  // captain and your seer each beat it. Under the combat rules a relic that gives another piece of yours an extra action
  // after a move lets that piece take the turn's own after it (AI.extraTwice, Forward! aside); the Side Drum, a 1 or 2.
  for (const who of ['captain', 'seer']) for (const skill of [1, 3]) {
    const d = {};
    for (const relic of ['', 'relayBaton', 'skirmishDrum']) {
      const s = setup([['banner', 5, 0], ['mine', 5, 1], [who, 4, 3], ['sapper', 5, 5]], [['banner', 0, 0], ['mine', 0, 1], ['assassin', 1, 3], ['major', 1, 5]], { coord: 1 }, { turn: 'enemy' });
      show(s, 'p2');
      if (relic) s.mods.player[relic] = 1;
      const sc = AI.scoreMoves(Engine.viewFor(s, 'enemy'), { profile: prof(skill), noise: false });
      d[relic] = scoreOf(sc, x => x.m.pieceId === 'e2' && x.m.r === 2 && x.m.c === 3) - scoreOf(sc, x => x.m.pieceId === 'e2' && x.m.r === 1 && x.m.c === 2);
    }
    const tag = `${who}, skill ${skill}`;
    assert.ok(d.relayBaton < d[''] - 0.3, `${tag}: the Baton prices the step (${d.relayBaton} against ${d['']})`);
    if (who === 'seer') assert.ok(d.skirmishDrum < d[''] - 0.3, `${tag}: the Drum prices it for a 2`);
    else assert.ok(Math.abs(d.skirmishDrum - d['']) < 1e-9, `${tag}: the Drum never moves a 6 twice`);
  }
  // Under the classic rules (no coordinated turns) the relic changes nothing here.
  const c = setup([['banner', 5, 0], ['mine', 5, 1], ['captain', 4, 3], ['sapper', 5, 5]], [['banner', 0, 0], ['mine', 0, 1], ['assassin', 1, 3], ['major', 1, 5]], {}, { turn: 'enemy' });
  show(c, 'p2');
  const a = AI.scoreMoves(Engine.viewFor(c, 'enemy'), { profile: prof(3), noise: false });
  c.mods.player.relayBaton = 1;
  const b = AI.scoreMoves(Engine.viewFor(c, 'enemy'), { profile: prof(3), noise: false });
  assert.deepEqual(b.map(x => x.s), a.map(x => x.s));
});

test('a second move every turn from your relics: a raider six moves from their Volume\'s one way in arrives in three turns, so their 7 comes back to answer it in time (a Forward! spent once is still a turn less)', () => {
  // Their Volume at (0,0) with a trap at (1,0): the one way in is (0,1). Your shown 6 at (5,2) walks there in six moves:
  // three turns with the Relay Baton's maneuver each turn (the race, VGUARD.depth 3), five with one move to spare. Their
  // 7 at (0,5) answers it from (0,4) in two turns.
  for (const skill of [1, 3]) {
    const d = {};
    for (const relic of ['', 'relayBaton']) {
      const s = setup([['banner', 5, 5], ['mine', 5, 4], ['captain', 5, 2], ['sapper', 4, 5], ['seer', 5, 3]], [['banner', 0, 0], ['mine', 1, 0], ['warlord', 0, 5], ['sapper', 2, 5]], { coord: 1 }, { turn: 'enemy' });
      show(s, 'p2');
      if (relic) s.mods.player[relic] = 1;
      const sc = AI.scoreMoves(Engine.viewFor(s, 'enemy'), { profile: prof(skill), noise: false });
      d[relic] = scoreOf(sc, x => x.m.pieceId === 'e2' && x.m.r === 0 && x.m.c === 4) - scoreOf(sc, x => x.m.pieceId === 'e2' && x.m.r === 1 && x.m.c === 5);
    }
    assert.ok(d[''] < 0, `skill ${skill}: with no relic the step back is no answer needed (${d['']})`);
    assert.ok(d.relayBaton > 1, `skill ${skill}: with the Baton it answers the raider in time (${d.relayBaton})`);
  }
});

test('the Rout: near their own line the horrors avoid an even trade they do not strike, strike one that breaks both, and value a kill that breaks you', () => {
  // Nine movers a side set up (the line at 3); kills bring a side to one fall from it (4 left).
  const P = [['banner', 5, 0], ['captain', 3, 3], ['runner', 5, 5], ['sapper', 5, 4], ['assassin', 5, 3], ['major', 5, 2], ['colonel', 4, 5], ['runner', 4, 4], ['seer', 4, 0], ['martyr', 5, 1]];
  const E = [['banner', 0, 0], ['captain', 2, 3], ['runner', 0, 5], ['sapper', 0, 4], ['assassin', 0, 3], ['major', 0, 2], ['colonel', 1, 5], ['runner', 1, 4], ['seer', 1, 0], ['martyr', 0, 1]];
  const pos = (playerNear, enemyNear, combat) => {
    const s = setup(P, E, combat, { turn: 'enemy' });
    show(s, 'p1');
    if (playerNear) for (const id of ['p2', 'p3', 'p4', 'p5', 'p6']) kill(s, id);
    if (enemyNear) for (const id of ['e2', 'e3', 'e4', 'e5', 'e6']) kill(s, id);
    const R = s.memo.enemy.rout;
    if (R) assert.deepEqual([R.n.player, R.t.player, Engine.routCount(s, 'player'), Engine.routCount(s, 'enemy')], [9, 3, playerNear ? 4 : 9, enemyNear ? 4 : 9]);
    return Engine.viewFor(s, 'enemy');
  };
  const strike = x => x.m.pieceId === 'e1' && x.m.attack === 'p1';
  // Only the horrors one fall from the line: the even trade (6 on 6) breaks only them; striking it, or standing beside the
  // 6 where it could strike, loses. They step away.
  let sc = AI.scoreMoves(pos(false, true, { rout: 1, coord: 1 }), { profile: prof(2), noise: false });
  let b = bestOf(sc);
  assert.ok(scoreOf(sc, strike) < -20, 'striking the even trade breaks them alone');
  assert.equal(b.m.pieceId, 'e1', 'the threatened 6 moves');
  assert.ok(!b.m.attack && Math.abs(b.m.r - 3) + Math.abs(b.m.c - 3) > 1, 'away from your 6');
  // Both one fall from the line: the striker wins a double break, so they strike it.
  sc = AI.scoreMoves(pos(true, true, { rout: 1, coord: 1 }), { profile: prof(2), noise: false });
  assert.ok(strike(bestOf(sc)) && bestOf(sc).s > 20, 'the even trade struck breaks both: the striker wins');
  // Only you one fall from the line: any kill of a mover of yours breaks you.
  sc = AI.scoreMoves(pos(true, false, { rout: 1, coord: 1 }), { profile: prof(2), noise: false });
  assert.ok(strike(bestOf(sc)) && bestOf(sc).s > 20, 'a kill that breaks you is taken');
  // Without the Rout the trade is only a trade.
  const sc0 = AI.scoreMoves(pos(true, false, { coord: 1 }), { profile: prof(2), noise: false });
  assert.ok(Math.abs(scoreOf(sc0, strike)) < 10);
  // One fall from their line, a 2 in the line of a hidden piece of yours that has moved (it may run) steps out of the
  // line, not along it: the square it leaves no longer shields it.
  const s = setup([['banner', 5, 0], ['runner', 5, 3], ['captain', 5, 5], ['sapper', 4, 5], ['major', 5, 1], ['assassin', 4, 0]],
    [['banner', 0, 0], ['runner', 3, 3], ['captain', 0, 5], ['sapper', 0, 4], ['major', 0, 2], ['seer', 1, 0], ['martyr', 0, 1], ['colonel', 1, 5]], { rout: 1, coord: 1 }, { turn: 'enemy' });
  Engine.byId(s, 'p1').moved = true;
  for (const id of ['e2', 'e3', 'e4', 'e7']) kill(s, id);
  assert.equal(Engine.routCount(s, 'enemy'), s.memo.enemy.rout.t.enemy + 1);
  sc = AI.scoreMoves(Engine.viewFor(s, 'enemy'), { profile: prof(2), noise: false });
  const out = scoreOf(sc, x => x.m.pieceId === 'e1' && x.m.r === 3 && x.m.c === 2), along = scoreOf(sc, x => x.m.pieceId === 'e1' && x.m.r === 2 && x.m.c === 3);
  assert.ok(out > along + 3, `out of the line ${out.toFixed(2)}, along it ${along.toFixed(2)}`);
});

test('the objectives read only public facts: re-dealt hidden kinds of yours the horrors cannot tell apart leave every objective term the same', () => {
  // The Breach's guard and the Rout's exposure read squares, owners and counts; the horrors' view of re-dealt hidden
  // pieces is the same view, so the scores are the same.
  const P = [['banner', 5, 0], ['runner', 3, 3], ['captain', 4, 0], ['sapper', 5, 5], ['mine', 5, 1], ['assassin', 4, 4]];
  const P2 = [['banner', 5, 0], ['runner', 3, 3], ['assassin', 4, 0], ['sapper', 5, 5], ['mine', 5, 1], ['captain', 4, 4]];
  const E = [['banner', 0, 0], ['mine', 0, 1], ['captain', 1, 2], ['major', 2, 5], ['runner', 1, 0]];
  for (const combat of [{ breach: 1, coord: 1 }, { rout: 1, coord: 1 }]) {
    const a = AI.scoreMoves(Engine.viewFor(setup(P, E, combat, { turn: 'enemy' }), 'enemy'), { profile: prof(3), noise: false });
    const b = AI.scoreMoves(Engine.viewFor(setup(P2, E, combat, { turn: 'enemy' }), 'enemy'), { profile: prof(3), noise: false });
    assert.deepEqual(a.map(x => [x.m, +x.s.toFixed(9)]), b.map(x => [x.m, +x.s.toFixed(9)]), JSON.stringify(combat));
  }
});

/* ---------- C. Turn actions after the maneuver; seeded fights stay legal ---------- */

test('seeded fights with each objective and with every rule: every action the horrors choose is one the engine takes', () => {
  const cases = [];
  for (const extra of [{ breach: true }, { rout: true }, {}]) for (let k = 0; k < 3; k++) cases.push({ extra, k });
  let actions = 0, turnActs = 0, ends = new Set();
  for (const { extra, k } of cases) {
    const combat = Object.assign({}, Kit.ALL, extra);
    const run = labFight({ start: Kit.STARTS[(k * 2 + (extra.breach ? 1 : extra.rout ? 3 : 0)) % Kit.STARTS.length], act: 1 + (k * 2) % 6, kind: k === 2 ? 'elite' : 'fight', combat }, 900 + k * 7 + (extra.breach ? 1 : 0) + (extra.rout ? 2 : 0), 0);
    const g = run.fight.game, pick = seededPlayer(k + 11);
    // The horrors hold the turn-using actions too (a master may): Prod, Survey and Fortify, as second actions under coord.
    g.mods.enemy.prod = 1; g.mods.enemy.survey = 1; g.mods.enemy.fortify = 1;
    g.uses.enemy.survey = 2; g.uses.enemy.fortify = 2;
    for (let ply = 0; ply < 220 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { playerPly(run, pick); continue; }
      const T = Run.enemyThink(run, { guardMs: Infinity });
      while (!T.done) T.step(Infinity);
      if (T.action) {
        actions++;
        if (['prod', 'survey', 'fortify'].indexOf(T.action.id) >= 0) turnActs++;
        assert.ok(Engine.useAction(clone(g), 'enemy', T.action.id, T.action.target), `${JSON.stringify(extra)} k${k} ply ${ply}: ${JSON.stringify(T.action)}`);
      }
      const ev = Run.enemyCommit(run, T);
      assert.ok(ev, 'the decision was played');
    }
    ends.add(g.phase === 'over' ? g.reason : 'on');
  }
  assert.ok(actions > 0, 'actions were chosen');
  assert.ok(turnActs > 0, 'turn-using actions were chosen');
});

test('turn-using actions after the maneuver: offered only by a piece that has not acted, and only while the turn allows one', () => {
  // A 3 beside your hidden pieces makes the turn's maneuver: it may not prod after it, though it still stands beside one.
  const s = setup([['banner', 5, 0], ['captain', 4, 2], ['mine', 4, 3], ['assassin', 5, 5]],
    [['banner', 0, 5], ['sapper', 3, 2], ['sapper', 1, 3], ['mine', 0, 4], ['runner', 0, 0]], { coord: 1 }, { turn: 'enemy' });
  s.mods.enemy.prod = 1;
  assert.deepEqual(AI.turnTargets(Engine.viewFor(s, 'enemy'), 'enemy', Engine.ACTIONS.prod), [{ by: 'e1', at: 'p1' }]);
  Engine.applyMove(s, { pieceId: 'e1', r: 3, c: 3 });
  assert.equal(s.turn, 'enemy');
  let v = Engine.viewFor(s, 'enemy');
  assert.deepEqual(AI.turnTargets(v, 'enemy', Engine.ACTIONS.prod), [], 'the 3 that moved does not prod (it stands beside your trap)');
  assert.equal(Engine.canAction(s, 'enemy', 'prod'), false);
  const a = AI.chooseAction(v, { rng: Engine.makeRng(1), profile: prof(3), minTrap: 0, minRisk: 0, minHidden: 0 });
  assert.ok(!a || a.id !== 'prod');
  // A fresh 3 beside your trap after another piece's maneuver: it may prod, and the engine takes it.
  const s2 = setup([['banner', 5, 0], ['captain', 5, 3], ['mine', 4, 3], ['assassin', 5, 5]],
    [['banner', 0, 5], ['sapper', 3, 3], ['runner', 1, 3], ['mine', 0, 4], ['major', 0, 0]], { coord: 1 }, { turn: 'enemy' });
  s2.mods.enemy.prod = 1;
  Engine.applyMove(s2, { pieceId: 'e2', r: 1, c: 2 });
  assert.equal(s2.turn, 'enemy');
  v = Engine.viewFor(s2, 'enemy');
  const ts2 = AI.turnTargets(v, 'enemy', Engine.ACTIONS.prod);
  assert.deepEqual(ts2, [{ by: 'e1', at: 'p2' }]);
  assert.ok(Engine.canAction(s2, 'enemy', 'prod'));
  const a2 = AI.chooseProd(v, { minTrap: 0, minRisk: 0, minHidden: 0 });
  if (a2) assert.ok(Engine.useAction(clone(s2), 'enemy', a2.id, a2.target));
  assert.ok(Engine.useAction(clone(s2), 'enemy', 'prod', ts2[0]));
  // Classic: no turn-using action after a move (turnActionOpen), whatever the piece.
  const s3 = setup([['banner', 5, 0], ['captain', 5, 3], ['mine', 4, 3], ['assassin', 5, 5]],
    [['banner', 0, 5], ['sapper', 3, 3], ['runner', 1, 3], ['mine', 0, 4], ['major', 0, 0]], {}, { turn: 'enemy' });
  s3.mods.enemy.prod = 1;
  assert.deepEqual(AI.turnTargets(Engine.viewFor(s3, 'enemy'), 'enemy', Engine.ACTIONS.prod), [{ by: 'e1', at: 'p2' }]);
});

/* ---------- D. The intention's clue ---------- */

test('the intention clue: public, vague, the same whatever the hidden kinds of the horrors\' pieces', () => {
  let made = 0;
  for (let k = 0; k < 8; k++) {
    const temper = ['hungry', 'searching', 'patient', 'cunning'][k % 4];
    const run = labFight({ start: Kit.STARTS[k % Kit.STARTS.length], act: 1 + (k % 5), kind: 'fight', combat: Kit.ALL, temper }, 700 + k, 0);
    const g = run.fight.game, pick = seededPlayer(k);
    for (let ply = 0; ply < 40 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { playerPly(run, pick); continue; }
      const v = Engine.viewFor(g, 'enemy');
      const I = AI.intentOf(v, g.aiPlan);
      if (I) {
        const clue = AI.intentClue(v, I, null);
        assert.ok(clue && clue.type === I.type && ['left', 'centre', 'right', 'wide'].indexOf(clue.side) >= 0);
        // The same view with the horrors' own hidden kinds dealt otherwise: the same clue.
        const v2 = clone(v);
        const hid = v2.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed);
        const kinds = hid.map(p => p.type).reverse();
        hid.forEach((p, i) => { p.type = kinds[i]; });
        assert.deepEqual(AI.intentClue(v2, I, null), clue);
        // Nothing but the type and squares: kinds stripped entirely give the same.
        const v3 = clone(v);
        for (const p of v3.pieces) { p.type = null; }
        assert.deepEqual(AI.intentClue(v3, I, null), clue);
        // The same intention again gives none.
        assert.equal(AI.intentClue(v, I, I), null);
        assert.ok(typeof C.clueLine(clue, k) === 'string' && C.clueLine(clue, k).length < 60);
        made++;
      }
      Run.enemyMove(run);
    }
  }
  assert.ok(made > 0);
  // Every type and side has words, none of them advice or a number.
  for (const t of ['press', 'probe', 'hold', 'bait']) {
    assert.ok(C.INTENT_CLUES[t].length >= 2 && C.INTENT_CLUES[t].length <= 3, t);
    for (const side of ['left', 'centre', 'right', 'wide']) for (const seed of [1, 2, 3]) {
      const line = C.clueLine({ type: t, side }, seed);
      assert.ok(/^[A-Z][^0-9{}]*\.$/.test(line), line);
      assert.ok(!/\b(you should|try|attack|guard|beware|careful)\b/i.test(line), line);
    }
  }
  assert.equal(C.clueLine({ type: 'press', side: 'left' }, 5), C.clueLine({ type: 'press', side: 'left' }, 5), 'by a hash, not a die');
  assert.equal(C.clueLine(null, 1), null);
});

test('the intention\'s endings read only public facts: a fallen piece\'s place is refilled, no ending on a stall, a bait ends its rounds after its fall', () => {
  // Review (7 Dec 2026): an intention ended when one of its pieces fell or changed sides, when its pieces made no progress,
  // or when the striker reached the bait's square; its pieces are chosen by the horrors' hidden kinds, so the round it
  // ended (and the clue after it) told where they stood. The endings now read their target, the time and the bait's fall.
  const run = labFight({ start: 'grandarmy', act: 4, kind: 'fight', combat: Kit.ALL, temper: 'hungry' }, 61, 0);
  const g = run.fight.game, pick = seededPlayer(1);
  for (let guard = 0; guard < 6 && (g.turn !== 'enemy' || g.turnCount < 2) && g.phase === 'battle'; guard++) { if (g.turn === 'enemy') Run.enemyMove(run); else playerPly(run, pick); }
  const v = Engine.viewFor(g, 'enemy'), t = v.turnCount;
  const plan = { roles: {}, temper: 'hungry' };
  const movers = v.pieces.filter(p => p.owner === 'enemy' && p.alive && p.r >= 0 && INFO[p.type].mover && p.type !== 'warlord');
  const q = v.pieces.find(p => p.owner === 'player' && p.alive && !p.revealed && p.r >= 0);
  const vol = v.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
  const base = (type, pieces, target) => ({ type, pieces, target: { id: target.id, r: target.r, c: target.c }, start: t, duration: 8, progress: 0, still: 0, best: null, failed: false });
  const killed = (view, ids) => { const w = clone(view); for (const id of ids) { const x = w.pieces.find(p => p.id === id); x.alive = false; x.revealed = true; } return w; };
  for (const [type, target] of [['press', q], ['hold', vol]]) {
    const pool = AI.intentPool(v, plan, type, target);
    assert.ok(pool.length >= 3, type + ': movers to choose from');
    const I = base(type, [pool[0].id, pool[1].id], target);
    // A piece falls: the next the same rule takes stands in its place.
    const J = AI.nextIntent(killed(v, [pool[0].id]), plan, I);
    assert.ok(!J.failed && !J.done && J.start === t, JSON.stringify(J));
    assert.deepEqual(J.pieces, [pool[1].id, pool[2].id]);
    // Every mover the rule takes fallen: a press ends as lost; a hold stands with none.
    const K2 = AI.nextIntent(killed(v, pool.map(p => p.id)), plan, I);
    if (type === 'press') assert.ok(K2.failed && K2.why === 'lost'); else assert.ok(!K2.failed && !K2.done && K2.pieces.length === 0, JSON.stringify(K2));
    // No progress for many decisions ends nothing; the time does.
    const S = Object.assign(clone(I), { still: 20, best: AI.intentMetric(v, I) });
    assert.ok(!AI.nextIntent(v, plan, S).failed && !AI.nextIntent(v, plan, S).done, 'no ending on a stall');
    const T = Object.assign(clone(I), { start: t - 8 });
    const E2 = AI.nextIntent(v, plan, T);
    assert.ok((E2.done || E2.failed) && E2.why === 'time', JSON.stringify(E2));
  }
  // The bait: its striker on the square where it fell is recorded, and the intention ends `wait` rounds after the fall.
  const bait = movers.find(p => p.type !== 'captain'), striker = movers.find(p => p.id !== bait.id);
  const B = Object.assign(base('bait', [bait.id, striker.id], bait), { fell: t - 1, at: { r: striker.r, c: striker.c } });
  const vb = killed(v, [bait.id]);
  const B1 = AI.nextIntent(vb, plan, B);
  assert.ok(!B1.done && !B1.failed && B1.struck === t, 'struck, not yet ended: ' + JSON.stringify(B1));
  const B2 = AI.nextIntent(vb, plan, Object.assign(clone(B1), { fell: t - AI.XP.intent.wait }));
  assert.ok(B2.done && B2.why === 'struck', JSON.stringify(B2));
  const B3 = AI.nextIntent(vb, plan, Object.assign(clone(B), { at: { r: 9, c: 9 }, fell: t - AI.XP.intent.wait }));
  assert.ok(B3.failed && B3.why === 'cold', JSON.stringify(B3));
  // A save keeps the record (struck) and a hold with no piece left.
  assert.deepEqual(AI.sanitizeIntent(B1, () => true), B1);
  const H0 = Object.assign(base('hold', [], vol));
  assert.deepEqual(AI.sanitizeIntent(H0, () => true).pieces, []);
  assert.equal(AI.sanitizeIntent(base('press', [], q), () => true), null, 'a press with no piece is no intention');
});

/* The clue's public schedule, kept apart from AI.clueDue: a decision is scheduled when it is the horrors' first (with
 * an event) in a slot of three of their turns (their public turn count); the clue it says is the public one (publicClue,
 * modelled here: the temperament's kind of intention, a cunning host's bait a probe once no 6 or 7 of theirs can stand
 * by the public count, a press's side the third of the piece of yours their marks hold likeliest their goal), when that
 * differs from the last said. Review (7 Dec 2026): the clue once read the intention in force, whose start, end and
 * targets turn on their hidden kinds. */
const INTENT_OF = { hungry: 'press', searching: 'probe', patient: 'hold', cunning: 'bait' };
function clueModel(v, plan) {
  let type = INTENT_OF[plan && plan.temper] || 'probe';
  if (type === 'bait') {
    const shownFallen = t => v.pieces.filter(p => p.owner === v.side && !p.alive && p.revealed && p.type === t).length;
    if (!['captain', 'warlord'].some(t => ((v.armies[v.side] || {})[t] || 0) - shownFallen(t) > 0)) type = 'probe';
  }
  if (type !== 'press') return { type, side: 'wide' };
  const t = AI.pressTarget(v);
  const x = t ? (t.c + 0.5) / v.cols : null;
  return { type, side: x == null ? 'wide' : x < 1 / 3 ? 'left' : x > 2 / 3 ? 'right' : 'centre' };
}
function clueBook() {
  let lastSlot = -1, lastSaid = null;
  return {
    // Before their decision (view: theirs; plan: their plan); then after it, with its event.
    expect(v, plan) { const slot = Math.floor(((v.moves && v.moves.enemy) || 0) / 3), first = slot > lastSlot; const want = first ? clueModel(v, plan) : null; return { slot, first, want, changed: !!want && !(lastSaid && lastSaid.type === want.type && lastSaid.side === want.side) }; },
    after(x, ev) { if (!ev) return; if (x.first) lastSlot = x.slot; if (ev.clue) lastSaid = ev.clue; },
  };
}

test('the intention clue: said on a public schedule (the first decision at or after every third turn of theirs, when it changed), and never under the classic rules', () => {
  // Review (7 Dec 2026): a clue was said on the event that formed a new intention, a round after the last one ended, and
  // endings read the pieces the horrors chose by their hidden kinds (a hold's two movers nearest their Volume), so "a
  // clue came the round after their piece fell" told where that piece stood. Now its rounds follow their public turn count.
  let clues = 0, scheduled = 0;
  for (let k = 0; k < 6; k++) {
    const temper = ['hungry', 'searching', 'patient', 'cunning'][k % 4];
    const run = labFight({ start: Kit.STARTS[(k + 3) % Kit.STARTS.length], act: 1 + (k % 5), kind: 'fight', combat: Kit.ALL, temper }, 760 + k, 0);
    const g = run.fight.game, pick = seededPlayer(k + 2), book = clueBook();
    for (let ply = 0; ply < 80 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { playerPly(run, pick); continue; }
      const v = Engine.viewFor(g, 'enemy');
      const x = book.expect(v, g.aiPlan);
      // Now and then a save and a reload (Run.sanitize keeps the plan's record): the same clue, the same record after.
      const saved = ply % 9 === 0 ? Run.sanitize(clone(run)) : null;
      if (saved) { saved.aiSearchScale = run.aiSearchScale; assert.deepEqual(saved.fight.game.aiPlan.clued, g.aiPlan.clued); }
      const ev = Run.enemyMove(run);
      if (saved) {
        const ev2 = Run.enemyMove(saved);
        assert.deepEqual((ev2 && ev2.clue) || null, (ev && ev.clue) || null, 'a reload says the same clue, ply ' + ply);
        assert.deepEqual(saved.fight.game.aiPlan.clued, g.aiPlan.clued);
      }
      if (!ev) continue;
      if (x.first) scheduled++;
      if (ev.clue) {
        clues++;
        assert.ok(x.first, 'a clue only at the first decision of a slot of three turns, ply ' + ply);
        assert.ok(x.changed, 'a clue only when it differs from the last said, ply ' + ply);
        assert.deepEqual(Object.keys(ev.clue).sort(), ['side', 'type']);
        assert.equal(ev.clue.type, temper === 'cunning' && ev.clue.type === 'probe' ? 'probe' : INTENT_OF[temper], 'the temperament\'s kind of intention');
        assert.deepEqual(ev.clue, x.want);
      } else assert.ok(!x.changed, 'a changed clue at a scheduled decision is said, ply ' + ply);
      book.after(x, ev);
      // The last clue said is kept on their plan (never in a view), and a save keeps it.
      if (g.aiPlan.clued) assert.deepEqual(AI.clueKept(clone(g.aiPlan.clued)), g.aiPlan.clued);
    }
  }
  assert.ok(clues > 0 && scheduled > clues, `clues were given (${clues} of ${scheduled} scheduled decisions)`);
  // Classic: no intention, no clue.
  for (let k = 0; k < 3; k++) {
    const run = labFight({ start: Kit.STARTS[k], act: 2 + k, kind: 'fight' }, 780 + k, 0);
    const g = run.fight.game, pick = seededPlayer(k);
    for (let ply = 0; ply < 60 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { playerPly(run, pick); continue; }
      const ev = Run.enemyMove(run);
      assert.ok(!ev || !('clue' in ev), 'classic: no clue');
    }
  }
});

/* World B from world A (both at the horrors' turn): the horrors' hidden, unmoved kinds dealt otherwise among their squares,
 * to[i] taking ids[i]'s kind and abilities; the plan follows the kinds it was made for (their Volume, roles, bait, kinds).
 * Nothing the player sees changes (checked by the callers). */
function redeal(run, deal) {
  const g = run.fight.game;
  const hid = g.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed && !p.moved);
  const ids = hid.map(p => p.id), to = deal(ids, hid);
  if (!to) return false;
  const types = hid.map(p => p.type), quirks = hid.map(p => p.quirks), mp = {};
  ids.forEach((id, i) => { mp[id] = to[i]; });
  hid.forEach((p, i) => { const q = Engine.byId(g, to[i]); q._t = types[i]; q._q = quirks[i]; });
  for (const p of hid) { p.type = p._t; p.quirks = p._q; delete p._t; delete p._q; }
  const P = g.aiPlan, sw = id => (id in mp ? mp[id] : id);
  if (P) {
    if (P.volume != null) P.volume = sw(P.volume);
    const roles = {}; for (const id in P.roles || {}) roles[sw(id)] = P.roles[id]; P.roles = roles;
    if (P.bait != null) P.bait = sw(P.bait);
    if (P.kinds) { const k = {}; for (const id in P.kinds) k[sw(id)] = P.kinds[id]; P.kinds = k; }
  }
  return true;
}
const third = (c, cols) => { const x = (c + 0.5) / cols; return x < 1 / 3 ? 'left' : x > 2 / 3 ? 'right' : 'centre'; };

test('the intention clue, the whole way through Run.enemyMove: worlds that differ only in the horrors\' hidden kinds give the same clue', () => {
  // Review (6 Dec 2026): the side was read from the intention's own pieces, which the horrors choose by their hidden
  // kinds; with their Volume moved to another third, a patient host's clue moved with it. Two deals of their hidden
  // kinds the player cannot tell apart (the player's view the same) must give the same ev.clue.
  const out = { pairs: 0, volPairs: 0, byType: {}, seen: 0 };
  for (const temper of ['hungry', 'searching', 'patient', 'cunning']) for (let k = 0; k < 10; k++) {
    const combat = k % 2 ? Kit.ALL : { intent: 1 };
    const run = labFight({ start: Kit.STARTS[k % Kit.STARTS.length], act: 1 + (k % 5), kind: 'fight', combat, temper }, 5300 + k * 7, 0);
    const g = run.fight.game, pick = seededPlayer(k);
    for (let guard = 0; guard < 4 && g.turn !== 'enemy' && g.phase === 'battle'; guard++) playerPly(run, pick);
    if (g.turn !== 'enemy' || g.phase !== 'battle') continue;
    const worlds = [];
    // Any deal (a seeded shuffle), and their Volume swapped with a hidden piece of theirs in another third.
    const rng = Engine.makeRng(k * 77 + temper.length);
    worlds.push(['shuffle', ids => { const a = ids.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }]);
    worlds.push(['volume', (ids, hid) => {
      const v = hid.findIndex(p => p.type === 'banner');
      if (v < 0) return null;
      const far = hid.map((p, i) => i).filter(i => third(hid[i].c, g.cols) !== third(hid[v].c, g.cols));
      if (!far.length) return null;
      const want = g.cols - 1 - hid[v].c;
      far.sort((a, b) => Math.abs(hid[a].c - want) - Math.abs(hid[b].c - want) || a - b);
      const a = ids.slice(); [a[v], a[far[0]]] = [a[far[0]], a[v]];
      return a;
    }]);
    for (const [how, deal] of worlds) {
      const A = clone(run), B = clone(run);
      if (!redeal(B, deal)) continue;
      const gA = A.fight.game, gB = B.fight.game;
      // Only deals the player cannot tell apart (an Asylum's seizable squares list the horrors' moves, so a deal that
      // changes who can move is seen there, and is not a pair).
      if (JSON.stringify(Engine.viewFor(gB, 'player')) !== JSON.stringify(Engine.viewFor(gA, 'player'))) { out.seen = (out.seen || 0) + 1; continue; }
      if (how === 'volume') assert.notEqual(third(gB.pieces.find(p => p.owner === 'enemy' && p.type === 'banner').c, gB.cols),
        third(gA.pieces.find(p => p.owner === 'enemy' && p.type === 'banner').c, gA.cols));
      const evA = Run.enemyMove(A), evB = Run.enemyMove(B);
      const cA = (evA && evA.clue) || null, cB = (evB && evB.clue) || null;
      if (!cA || !cB) continue;
      assert.deepEqual(cB, cA, `${temper} ${how} k=${k}: the clue reads nothing hidden`);
      out.pairs++;
      if (how === 'volume') out.volPairs++;
      out.byType[cA.type] = (out.byType[cA.type] || 0) + 1;
    }
  }
  assert.ok(out.pairs >= 40 && out.volPairs >= 15, JSON.stringify(out));
  for (const t of ['press', 'probe', 'hold']) assert.ok(out.byType[t] >= 5, JSON.stringify(out));
});

test('the intention clue over whole fights: said exactly on the scheduled rounds where it changed; deals of their hidden kinds the player cannot tell apart say clues only on scheduled rounds', () => {
  // Over seeded whole fights with the rules on: the rounds a clue is said on are exactly the scheduled rounds (the first
  // decision at or after every third turn of theirs) at which the intention in force's clue differs from the last said.
  const out = { fights: 0, clues: 0, pairs: 0, pairClues: 0, lockstep: 0 };
  for (let k = 0; k < 8; k++) {
    const temper = ['hungry', 'searching', 'patient', 'cunning'][k % 4];
    const run = labFight({ start: Kit.STARTS[(k + 2) % Kit.STARTS.length], act: 1 + (k % 6), kind: k % 3 ? 'fight' : 'elite', combat: Kit.ALL, temper }, 1200 + 11 * k, 0);
    const g = run.fight.game, pick = seededPlayer(40 + k), book = clueBook();
    const said = [], want = [];
    for (let ply = 0; ply < 160 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { if (!playerPly(run, pick)) break; continue; }
      const v = Engine.viewFor(g, 'enemy');
      const x = book.expect(v, g.aiPlan);
      const ev = Run.enemyMove(run);
      if (!ev) continue;
      if (ev.clue) said.push(v.moves.enemy);
      if (x.changed) want.push(v.moves.enemy);
      book.after(x, ev);
    }
    assert.deepEqual(said, want, `${temper} k=${k}: the rounds of the clues`);
    assert.ok(said.every(m => m % 3 === 0), 'every third turn of theirs: ' + said.join(','));
    out.fights++; out.clues += said.length;
  }
  // Two worlds that differ only in the horrors' hidden kinds (the whole-pipeline test's deals, redeal), the player's view
  // the same at their first decision: each says clues only on its scheduled rounds; while the player's views stay the
  // same before a decision of theirs, the same clue.
  for (const temper of ['hungry', 'searching', 'patient', 'cunning']) for (let k = 0; k < 4; k++) {
    const run = labFight({ start: Kit.STARTS[(k + 1) % Kit.STARTS.length], act: 1 + (k % 5), kind: 'fight', combat: Kit.ALL, temper }, 5300 + k * 7, 0);
    const g = run.fight.game, pick0 = seededPlayer(k);
    for (let guard = 0; guard < 4 && g.turn !== 'enemy' && g.phase === 'battle'; guard++) playerPly(run, pick0);
    if (g.turn !== 'enemy' || g.phase !== 'battle') continue;
    const rng = Engine.makeRng(k * 77 + temper.length);
    const A = clone(run), B = clone(run);
    if (!redeal(B, ids => { const a = ids.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; })) continue;
    if (JSON.stringify(Engine.viewFor(B.fight.game, 'player')) !== JSON.stringify(Engine.viewFor(A.fight.game, 'player'))) continue;
    out.pairs++;
    const W = [A, B].map((r, i) => ({ r, g: r.fight.game, pick: seededPlayer(90 + k), book: clueBook(), clues: [] }));
    for (let ply = 0; ply < 120 && W.some(w => w.g.phase === 'battle'); ply++) {
      const same = W.every(w => w.g.phase === 'battle' && w.g.turn === 'enemy') && JSON.stringify(Engine.viewFor(W[0].g, 'player')) === JSON.stringify(Engine.viewFor(W[1].g, 'player'));
      const evs = W.map(w => {
        if (w.g.phase !== 'battle') return undefined;
        if (w.g.turn !== 'enemy') { playerPly(w.r, w.pick); return undefined; }
        const v = Engine.viewFor(w.g, 'enemy');
        const x = w.book.expect(v, w.g.aiPlan);
        const ev = Run.enemyMove(w.r);
        if (ev && ev.clue) { assert.ok(x.first && v.moves.enemy % 3 === 0, `${temper} k=${k}: a clue off the schedule at their turn ${v.moves.enemy}`); w.clues.push(v.moves.enemy); }
        w.book.after(x, ev);
        return (ev && ev.clue) || null;
      });
      if (same) { assert.deepEqual(evs[1], evs[0], `${temper} k=${k}: the same player view, the same clue`); out.lockstep++; }
    }
    out.pairClues += W[0].clues.length + W[1].clues.length;
  }
  assert.ok(out.fights === 8 && out.clues >= 8 && out.pairs >= 8 && out.pairClues >= 16 && out.lockstep >= 8, JSON.stringify(out));
});

test('the intention clue in lockstep: worlds that differ only in the horrors\' hidden kinds, the horrors in one made to play the other\'s decisions, say the same clues all fight', () => {
  // Review (7 Dec 2026): the clue read the intention in force, and an intention ends on hidden facts (a probe's target,
  // weighed by their cheap movers, ends it once shown): in one world a scheduled round fell in the round after the end and
  // said nothing, in the other it said "probe" (a cunning Order fight, seed 27 below). Here the horrors' hidden kinds are
  // dealt otherwise among pieces with the same public record, and the horrors of world B make world A's every decision,
  // so the two stay alike to the player until a clash, a probe or the movement itself tells them apart; every clue said
  // till then must agree.
  const way = t => (t === 'runner' ? 'R' : INFO[t].mover ? 'M' : 'S');
  const pub = p => [way(p.type), p.moved, p.movedFar, p.far || 0, p.steps || 0, !!p.mask, !!p.piled, !!p.borrowed, p.revealed].join('|');
  function redealSame(run, rng) {
    const g = run.fight.game, groups = {}, mp = {}, changed = [];
    for (const p of g.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed && !p.mask && !p.piled && p.r >= 0) (groups[pub(p)] = groups[pub(p)] || []).push(p);
    for (const key in groups) {
      const ps = groups[key], order = ps.map((p, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const f = ps.map(p => ({ type: p.type, quirks: p.quirks, unit: p.unit, moveOnce: p.moveOnce }));
      ps.forEach((p, i) => { mp[ps[order[i]].id] = p.id; if (p.type !== f[order[i]].type) changed.push(p.id); Object.assign(p, f[order[i]]); });
    }
    const P = g.aiPlan, sw = id => (id in mp ? mp[id] : id);
    if (P) {
      if (P.volume != null) P.volume = sw(P.volume);
      const roles = {}; for (const id in P.roles || {}) roles[sw(id)] = P.roles[id]; P.roles = roles;
      if (P.bait != null) P.bait = sw(P.bait);
      if (P.kinds) { const kk = {}; for (const id in P.kinds) kk[sw(id)] = P.kinds[id]; P.kinds = kk; }
      if (P.intent && Array.isArray(P.intent.pieces)) { P.intent.pieces = P.intent.pieces.map(sw); if (P.intent.target) P.intent.target.id = sw(P.intent.target.id); }
    }
    return changed;
  }
  // The player: now and then an action when offered (End turn, Decline, the swap, the probe), else a move.
  const player = seed => {
    const rng = Engine.makeRng(seed);
    return g => {
      const v = Engine.viewFor(g, 'player');
      const acts = ['endTurn', 'decline', 'swap', 'probe'].filter(id => Engine.canAction(g, 'player', id));
      if (acts.length && rng() < 0.25) {
        const id = acts[Math.floor(rng() * acts.length)], ts = Engine.ACTIONS[id].targets(v, 'player');
        if (ts.length) return { action: id, target: ts[Math.floor(rng() * ts.length)] };
      }
      const legal = Engine.legalMoves(v, 'player').filter(m => m.pieceId);
      if (!legal.length) return Engine.canAction(g, 'player', 'endTurn') ? { action: 'endTurn', target: null } : null;
      const att = legal.filter(m => m.attack), pool = att.length && rng() < 0.5 ? att : legal, m = pool[Math.floor(rng() * pool.length)];
      return { move: { pieceId: m.pieceId, r: m.r, c: m.c } };
    };
  };
  const view = g => JSON.stringify(Engine.viewFor(g, 'player'));
  const out = { pairs: 0, decisions: 0, clues: 0 };
  // The six fights, then more on other seeds while too few pairs, decisions or clues were met (the horrors' play moves
  // the count: 8 Dec 2026, when they began to defend their Volume).
  const enough = () => out.pairs >= 12 && out.decisions >= 150 && out.clues >= 8;
  const KS = [27, 24, 26, 29, 30, 32], MORE = [33, 34, 35];
  for (let i = 0; i < KS.length + MORE.length; i++) {
    if (i >= KS.length && enough()) break;
    const k = i < KS.length ? KS[i] : MORE[i - KS.length];
    const cfg = { start: Kit.STARTS[k % Kit.STARTS.length], act: 1 + (k % 6), kind: ['fight', 'elite'][k % 2], army: ['opening', 'moderate', 'full'][k % 3], temper: ['hungry', 'searching', 'patient', 'cunning'][k % 4] };
    const run = Kit.buildFight(cfg, 7100 + k * 17);
    delete run.combat;   // every rule, as a descent's fight plays them
    run.aiSearchScale = 0;
    assert.ok(Run.lockLineup(run), Run.lockWhy(run));
    Run.beginFight(run);
    const g = run.fight.game, pick0 = player(k + 3);
    for (let stage = 0; stage < 4 && g.phase === 'battle'; stage++) {
      const A = clone(run), B = clone(run);
      const changed = redealSame(B, Engine.makeRng(k * 97 + stage));
      const gA = A.fight.game, gB = B.fight.game;
      if (changed.length && view(gA) === view(gB)) {
        out.pairs++;
        const pick = player(k * 5 + stage);
        for (let ply = 0; ply < 200 && gA.phase === 'battle' && gB.phase === 'battle' && view(gA) === view(gB) && gA.turn === gB.turn; ply++) {
          let touched = [], evA, evB;
          if (gA.turn === 'player') {
            const d = pick(gA);
            if (!d) break;
            if (d.action === 'probe' && d.target && changed.indexOf(d.target.at) >= 0) break;
            if (d.action) { evA = Run.useAction(A, d.action, d.target); evB = Run.useAction(B, d.action, d.target); }
            else { evA = Run.playerMove(A, d.move); evB = Run.playerMove(B, d.move); }
            if (evA && evA.attack) touched = [d.move.pieceId, evA.attack.defenderId];
          } else {
            const TA = Run.enemyThink(A, { guardMs: Infinity }); while (!TA.done) TA.step(Infinity);
            const TB0 = Run.enemyThink(B, { guardMs: Infinity }); while (!TB0.done) TB0.step(Infinity);
            let TB;
            if (TA.action) {
              if (!Engine.canAction(gB, 'enemy', TA.action.id)) break;
              TB = { done: true, stamp: TB0.stamp, profile: TB0.profile, action: TA.action, key: (gB.moves && gB.moves.enemy) || 0, was: [], rng: Engine.makeRng(1) };
            } else {
              const RA = TA.result || TA.job.result(), m = RA.move;
              // Movement is a hint: a move of A's that B's piece could not make ends the pair.
              if (!Engine.legalMoves(gB, 'enemy').some(x => x.pieceId === m.pieceId && x.r === m.r && x.c === m.c && (x.attack || null) === (m.attack || null))) break;
              TB = { done: true, stamp: TB0.stamp, profile: TB0.profile, result: RA };
              touched = [m.pieceId, m.attack].filter(Boolean);
            }
            evA = Run.enemyCommit(A, TA); evB = Run.enemyCommit(B, TB);
            if (!evA || !evB) break;
            out.decisions++;
            assert.deepEqual(evB.clue || null, evA.clue || null, `k=${k} stage ${stage} ply ${ply}: the same clue`);
            if (evA.clue) out.clues++;
          }
          // A clash on a re-dealt piece shows it: from there the worlds may differ.
          if (touched.some(id => changed.indexOf(id) >= 0) && evA && evA.attack) break;
        }
      }
      // The fight itself moves on.
      for (let i = 0; i < 6 && g.phase === 'battle'; i++) {
        if (g.turn === 'enemy') { Run.enemyMove(run); continue; }
        const d = pick0(g);
        if (!d) break;
        if (d.action) Run.useAction(run, d.action, d.target); else Run.playerMove(run, d.move);
      }
    }
  }
  assert.ok(enough(), JSON.stringify(out));
});

test('the intention clue names a side only for a press, the third of its target (a piece of yours); hold, probe and bait name none', () => {
  // Review (6 Dec 2026): a hold clue named the third of the horrors' hidden Volume more often than chance (53% against
  // 36%): hold, probe and bait now say 'wide', and their words name no place. Review (7 Dec 2026): a press's side is the
  // third of the target a press of theirs would take at the clue's round (AI.pressTarget), not the one in force's.
  const seen = {};
  for (let k = 0; k < 8; k++) {
    const temper = ['hungry', 'searching', 'patient', 'cunning'][k % 4];
    const run = labFight({ start: Kit.STARTS[(k + 1) % Kit.STARTS.length], act: 1 + (k % 5), kind: 'fight', combat: k % 2 ? Kit.ALL : { intent: 1 }, temper }, 940 + k, 0);
    const g = run.fight.game, pick = seededPlayer(k + 5);
    for (let ply = 0; ply < 80 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { playerPly(run, pick); continue; }
      const tq = AI.pressTarget(Engine.viewFor(g, 'enemy'));
      const ev = Run.enemyMove(run);
      if (!ev || !ev.clue) continue;
      seen[ev.clue.type] = (seen[ev.clue.type] || 0) + 1;
      if (ev.clue.type === 'press' && !tq) assert.equal(ev.clue.side, 'wide', 'a press with no piece of yours to go for names no side');
      else if (ev.clue.type === 'press') {
        const t = Engine.byId(g, tq.id);
        assert.equal(t.owner, 'player', 'a press targets a piece of yours');
        assert.equal(ev.clue.side, third(tq.c, g.cols), 'its target\'s third');
      } else assert.equal(ev.clue.side, 'wide', ev.clue.type + ': no side');
    }
  }
  assert.ok(seen.press && seen.hold && seen.probe, JSON.stringify(seen));
  // The words: a side for a press; none for the others ('wide' names no place).
  assert.ok(/on your left\.$/.test(C.clueLine({ type: 'press', side: 'left' }, 3)));
  for (const t of ['press', 'probe', 'hold', 'bait']) for (const seed of [1, 2, 3, 4]) {
    const line = C.clueLine({ type: t, side: 'wide' }, seed);
    assert.ok(/^[A-Z][^0-9{}]*\.$/.test(line) && !/ (on your|before you|across)/.test(line) && !/ ,|  /.test(line), line);
  }
});

/* ---------- Classic unchanged (a light check; test/ai-combat.test.js holds the fixtures) ---------- */

test('classic play reads none of it: no hunt summary, no escort, no objective terms, the endgame by the head-count alone', () => {
  for (let k = 0; k < 4; k++) {
    const run = labFight({ start: Kit.STARTS[k], act: 2 + k, kind: 'fight' }, 860 + k, 0);
    const g = run.fight.game, pick = seededPlayer(k);
    for (let ply = 0; ply < 80 && g.phase === 'battle'; ply++) {
      if (g.turn !== 'enemy') { playerPly(run, pick); continue; }
      const v = Engine.viewFor(g, 'enemy');
      assert.equal(AI.combatHeld(v), false);
      const sc = AI.scoreMoves(v, { profile: Run.aiProfile(run), plan: g.aiPlan, noise: false });
      assert.ok(!sc.hunt && !sc.some(x => x.info && x.info.escort));
      const sit = AI.situation(v, AI.beliefs(v), Run.aiProfile(run));
      assert.equal(sit.endgame, Run.aiProfile(run).layers.indexOf('endgame') >= 0 && (sit.movers.me <= AI.ENDGAME.movers || sit.movers.opp <= AI.ENDGAME.movers));
      Run.enemyMove(run);
    }
  }
});
