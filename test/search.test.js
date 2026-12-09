'use strict';
/* The horrors' look-ahead (docs/AI.md 3.11-3.12 and 7, tests 18, 19 and the search's half of 3; pass P7): an honest
 * search over worlds drawn from the horrors' own marks. Counts are kept small so the suite stays quick. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const Search = require('../js/search.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');

// A profile whose search runs on every move, at a small count.
function forced(skill, playouts) {
  const P = C.aiProfileOf(skill, 'fight');
  P.search = Object.assign({}, P.search, { when: ['all'], playouts: playouts || P.search.playouts, guardMs: Infinity });
  return P;
}
const legal = (view, m) => Engine.legalMoves(view, view.side).some(x => x.pieceId === m.pieceId && x.r === m.r && x.c === m.c);
const same = (a, b) => a && b && a.pieceId === b.pieceId && a.r === b.r && a.c === b.c;

/* The player's turn played out with the reference AI (End turn when no move is left), so it is the horrors' to move. Under
 * the classic rules that is one move, as these tests were written for; under the combat rules (two actions a turn), a
 * second action, or End turn. */
function endPlayerTurn(run, rng) {
  const g = run.fight.game;
  for (let k = 0; k < 6 && g.phase === 'battle' && g.turn === 'player'; k++) {
    const m = K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng });
    if (m) Run.playerMove(run, m); else Run.useAction(run, 'endTurn', null);
  }
}
// Each such test runs under the classic rules (combat {}) and under the game's own (the combat rules).
const RULESETS = [['the classic rules', {}], ['the combat rules', undefined]];

let VIEWS = null;
const views = () => (VIEWS = VIEWS || K.recordedViews(18, 7).concat(K.stressViews(8)));

test('18a: the search returns a legal move on recorded and stress views, is deterministic for a stream and a count, and reads its own stream only', () => {
  let searched = 0;
  for (const [i, { view }] of views().entries()) {
    const P = forced([3, 5, 7, 9][i % 4], 8);
    const a = Search.searchMove(view, P, { rng: Engine.makeRng(i + 1) });
    const b = Search.searchMove(JSON.parse(JSON.stringify(view)), P, { rng: Engine.makeRng(i + 1) });
    assert.ok(legal(view, a.move), 'a legal move');
    assert.deepEqual(b.move, a.move, 'the same stream gives the same move');
    assert.equal(b.playouts, a.playouts);
    if (a.searched) { searched++; assert.ok(a.playouts > 0 && a.worlds > 0 && a.cands >= 2); }
  }
  assert.ok(searched >= views().length / 2, `${searched} searched`);
});

test('18b: at a count of 0, with no search budget, or when its gate is shut, the search plays exactly the one-ply move', () => {
  for (const [i, { view }] of views().slice(0, 12).entries()) {
    for (const skill of [0, 2, 3, 4, 7]) {
      const P = C.aiProfileOf(skill, 'fight');
      const one = AI.chooseMove(view, { rng: Engine.makeRng(i + 3), profile: P });
      const s0 = Search.searchMove(view, P, { rng: Engine.makeRng(i + 3), scale: 0 });
      assert.deepEqual(s0.move, one, `skill ${skill}, count 0`);
      assert.equal(s0.searched, false);
      if (!AI.profileFor(view, P).search) assert.deepEqual(Search.searchMove(view, P, { rng: Engine.makeRng(i + 3) }).move, one, `skill ${skill}: no budget`);
    }
    // A gate that does not open: 'attacks' on a view where none of the top three is an attack (skill 3's own row,
    // without its combat additions, which open on the Volume and the endgame too).
    const P = Object.assign(C.aiProfileOf(3, 'fight'), { combat: null });
    const top = AI.scoreMoves(view, { profile: P, noise: false }).sort((a, b) => b.s - a.s).slice(0, 3);
    if (!top.some(x => x.m.attack)) {
      const R = Search.searchMove(view, P, { rng: Engine.makeRng(9) });
      assert.equal(R.searched, false);
      assert.deepEqual(R.move, AI.chooseMove(view, { rng: Engine.makeRng(9), profile: P }));
    }
  }
});

test('18c: worlds keep the marks: every guess is a kind the marks allow, the army counts hold, the zones hold, the side\'s own pieces are untouched, and the dice are reseeded', () => {
  let n = 0;
  for (const [i, { view, g }] of views().entries()) {
    const opp = Engine.opponent(view.side);
    const b = AI.weighBeliefs(view, AI.beliefs(view), C.aiProfileOf(7), null);
    const rng = Engine.makeRng(i + 17);
    for (let k = 0; k < 4; k++) {
      const w = Search.sampleWorld(view, b, rng);
      if (!w) continue;
      n++;
      const count = {};
      for (const p of w.pieces) {
        const v = view.pieces.find(x => x.id === p.id);
        if (p.owner === view.side) { assert.equal(p.type, v.type); assert.equal(p.r, v.r); continue; }
        if (p.alive) count[p.type] = (count[p.type] || 0) + 1;
        if (!p.alive) continue;
        const bp = b.pieces[p.id];
        if (v.revealed && !(bp && bp.doubted)) assert.equal(p.type, v.type, 'a face the marks trust stays');
        else assert.ok(bp.cands.indexOf(p.type) >= 0, `${p.type} is in the marks of ${p.id}`);
      }
      // The living pieces of each kind are at most what the army holds less its fallen (public counts).
      for (const t in count) {
        const fallen = view.pieces.filter(p => p.owner === opp && !p.alive && p.type === t).length;
        assert.ok(count[t] <= (view.armies[opp][t] || 0) - fallen + 1e-9, `${t}: ${count[t]}`);
      }
      for (const z of view.zones || []) {
        const m = z.ids.filter(id => (w.pieces.find(p => p.id === id) || {}).type === z.type).length;
        assert.ok(z.atLeast ? m >= z.n : m === z.n, 'a zone holds');
      }
      assert.deepEqual(w.history, []);
      assert.deepEqual(w.facts[opp], {});
      // The real game's dice are never copied into a world.
      assert.notEqual(w.rngState, g.rngState);
      assert.notEqual(w.ruleRng, g.ruleRng);
    }
  }
  assert.ok(n >= 40, `${n} worlds`);
});

test('18d: the guard: a clock that passes guardMs ends the search; with too few worlds the one-ply move is played, and either way cut is set', () => {
  const { view } = views()[3];
  const P = forced(7, 24);
  P.search.guardMs = 50;
  P.search.halving = false;
  // A clock that jumps 40 ms at every look: the guard trips after the first units.
  let t = 0;
  const R = Search.searchMove(view, P, { rng: Engine.makeRng(5), now: () => (t += 40) });
  assert.equal(R.cut, true);
  assert.deepEqual(R.move, AI.chooseMove(view, { rng: Engine.makeRng(5), profile: P }), 'too few worlds: the one-ply move');
  // A guard that trips late keeps the partial result (every survivor has two worlds).
  let u = 0;
  P.search.guardMs = 1e6;
  const full = Search.searchMove(view, P, { rng: Engine.makeRng(5), now: () => (u += 1) });
  assert.equal(full.cut, false);
  const P2 = forced(7, 24);
  P2.search.guardMs = full.ms * 0.8;
  P2.search.halving = false;
  let v = 0;
  const part = Search.searchMove(view, P2, { rng: Engine.makeRng(5), now: () => (v += 1) });
  assert.equal(part.cut, true);
  assert.ok(legal(view, part.move));
  assert.ok(part.playouts < full.playouts);
  assert.equal(part.compared % part.cands, 0, 'only complete sets of shared worlds count');
});

test('18e: the search plays through an armed extra move, Forward!, a master waking in the look-ahead, and every master\'s twists without a throw', () => {
  const masters = ['sleeper', 'curator', 'mourner', 'mothmother', 'unpicker', 'lodger', 'mare'].filter(id => C.BOSSES[id]);
  let n = 0, woke = 0;
  for (const [k, boss] of masters.entries()) {
    const floor = C.BOSSES[boss].act || 1 + (k % 6);
    let run;
    try { run = K.fightRun(1300 + k, { floor, kind: 'boss', boss }); K.begin(run); } catch (e) { continue; }
    run.aiSkillForce = 7; run.aiSearchScale = 0.25;
    const g = run.fight.game, pr = Engine.makeRng(k + 41);
    for (let ply = 0; ply < 40 && g.phase === 'battle'; ply++) {
      if (g.turn === 'player') { Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: pr })); continue; }
      const ev = Run.enemyMove(run);
      assert.ok(ev, 'the horrors move');
      n++;
      if (g.awake) woke++;
    }
  }
  assert.ok(n >= 40, `${n} horror moves`);
  // The classic rules (one move a turn, as written) and the combat rules (the player's turn played out first).
  for (const [label, combat] of RULESETS) {
    // An armed extra move of the horrors (the Fallen Officer’s Sword avenger's, say): the search keeps to its lock.
    const run = K.fightRun(1400, { floor: 4, combat });
    K.begin(run);
    const g = run.fight.game;
    assert.equal(!!g.mods.enemy.coord, !combat, label);
    endPlayerTurn(run, Engine.makeRng(1));
    assert.equal(g.turn, 'enemy', label);
    const mover = g.pieces.find(p => p.owner === 'enemy' && p.alive && Engine.movesFor(g, p).length);
    g.extra.enemy = { armed: true, src: 'vengeance', lock: { only: mover.id } };
    const view = Engine.viewFor(g, 'enemy');
    const R = Search.searchMove(view, forced(7, 8), { rng: Engine.makeRng(2) });
    assert.equal(R.move.pieceId, mover.id, 'the lock holds: ' + label);
    // Forward! held by the player, in the worlds: the engine runs it; nothing throws.
    const r2 = K.fightRun(1401, { floor: 3, start: 'grandarmy', combat });
    K.begin(r2);
    const g2 = r2.fight.game;
    endPlayerTurn(r2, Engine.makeRng(1));
    assert.equal(g2.turn, 'enemy', label);
    assert.ok(legal(Engine.viewFor(g2, 'enemy'), Search.searchMove(Engine.viewFor(g2, 'enemy'), forced(5, 8), { rng: Engine.makeRng(3) }).move), label);
  }
});

test('18f: an action comes first: when the horrors choose an action the search is not asked, and an action the engine refuses becomes a move on the same stream', () => {
  // The classic rules (one move a turn, as written) and the combat rules (the player's turn played out first).
  for (const [label, combat] of RULESETS) {
    const run = K.fightRun(1500, { floor: 4, combat });
    K.begin(run);
    const g = run.fight.game;
    assert.equal(!!g.mods.enemy.coord, !combat, label);
    endPlayerTurn(run, Engine.makeRng(1));
    assert.equal(g.turn, 'enemy', label);
    run.aiSkillForce = 7; run.aiSearchScale = 0.25;
    const ca = AI.chooseAction, job = Search.job;
    try {
      AI.chooseAction = () => ({ id: 'no-such-action', target: null });
      Search.job = () => { throw new Error('the search was asked before the action'); };
      const T = Run.enemyThink(run);
      assert.equal(T.done, true);
      assert.equal(T.action.id, 'no-such-action');
      Search.job = job;
      // The engine refuses it: the horrors move instead, a legal move.
      const ev = Run.enemyCommit(run, T);
      assert.ok(ev && ev.pieceId && !ev.action, 'a move after the refused action: ' + label);
    } finally { AI.chooseAction = ca; Search.job = job; }
  }
});

test('19: Run.enemyThink stepped in slices gives the same move as Run.enemyMove, a stale thought is never played, and a save made mid-think plays the same move', () => {
  let checked = 0;
  for (let k = 0; k < 6; k++) {
    const run = K.fightRun(1600 + k, { floor: 2 + (k % 5), kind: k % 3 === 2 ? 'boss' : 'fight', start: K.STARTS[k % K.STARTS.length] });
    try { K.begin(run); } catch (e) { continue; }
    run.aiSkillForce = 5 + (k % 3); run.aiSearchScale = 0.5;
    const g = run.fight.game, pr = Engine.makeRng(k + 5);
    for (let ply = 0; ply < 16 && g.phase === 'battle'; ply++) {
      if (g.turn === 'player') { Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: pr })); continue; }
      const whole = Run.enemyMove(JSON.parse(JSON.stringify(run)));
      // The same think, sliced: a clock that moves one ms a look, so step(10) does a few plies at a time.
      let t = 0;
      const T = Run.enemyThink(run, { now: () => (t += 1), guardMs: Infinity });
      let slices = 0;
      while (!T.done) { T.step(10); slices++; }
      // A save made mid-think: the copy has no thought, and thinks the same one again.
      const saved = JSON.parse(JSON.stringify(run));
      const again = Run.enemyMove(saved);
      const ev = Run.enemyCommit(run, T);
      assert.deepEqual([ev.pieceId, ev.to, !!ev.action], [whole.pieceId, whole.to, !!whole.action], 'sliced and whole agree');
      assert.deepEqual([again.pieceId, again.to], [ev.pieceId, ev.to], 'a reload thinks the same');
      if (T.job && T.job.result().searched) { checked++; assert.ok(slices > 1, 'it took more than one slice'); }
      // The thought is spent: committing it again, on the position after it, does nothing.
      assert.equal(Run.enemyCommit(run, T), null, 'a stale thought is dropped');
    }
  }
  assert.ok(checked >= 5, `${checked} searched thoughts sliced`);
});

test('the worker input survives a round trip and its decision uses the same commit path', () => {
  // The classic rules (combat {}): one player move ends the turn. Both decisions of a two-action turn are below.
  const run = K.fightRun(1600, { floor: 4, combat: {} });
  K.begin(run);
  run.aiSearchScale = 0;
  const g = run.fight.game;
  Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(18) }));
  const input = structuredClone(Run.enemyInput(run));
  assert.equal(input.view.side, 'enemy');
  assert.equal(input.view.sanity, undefined);
  assert.ok(input.view.pieces.some(p => p.owner === 'player' && !p.type));
  const decision = structuredClone(Run.enemyDecision(input));
  const expected = Run.enemyMove(structuredClone(run));
  const thought = Run.enemyThought(input, decision);
  const ev = Run.enemyCommit(run, thought);
  assert.deepEqual([ev.pieceId, ev.to, ev.action], [expected.pieceId, expected.to, expected.action]);
  assert.equal(Run.enemyCommit(run, thought), null);
});

test('the worker input survives a round trip under the combat rules: both decisions of a two-action turn, the same as Run.enemyMove', () => {
  const run = K.fightRun(1600, { floor: 4 });
  K.begin(run);
  run.aiSearchScale = 0.5;
  const g = run.fight.game;
  assert.ok(g.mods.enemy.coord);
  let checked = 0;
  for (let ply = 0; ply < 24 && g.phase === 'battle'; ply++) {
    if (g.turn === 'player') {
      const m = K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(18 + ply) });
      if (m) Run.playerMove(run, m); else Run.useAction(run, 'endTurn', null);
      continue;
    }
    const input = structuredClone(Run.enemyInput(run));
    const decision = structuredClone(Run.enemyDecision(input));
    const expected = Run.enemyMove(structuredClone(run));
    const thought = Run.enemyThought(input, decision);
    const ev = Run.enemyCommit(run, thought);
    assert.deepEqual([ev.pieceId, ev.to, ev.action], [expected.pieceId, expected.to, expected.action]);
    assert.equal(Run.enemyCommit(run, thought), null);
    checked++;
  }
  assert.ok(checked >= 6, checked + ' decisions');
});

test('the leaf: AI.evaluate is symmetric between the sides but for a drawn fight, which is near a win for the horrors', () => {
  for (const { g } of views().slice(0, 10)) {
    const a = AI.evaluate(g, 'enemy'), b = AI.evaluate(g, 'player');
    assert.ok(Math.abs(a + b) < 1e-9, 'symmetric');
  }
  const s = JSON.parse(JSON.stringify(views()[0].g));
  s.phase = 'over'; s.winner = 'draw';
  assert.equal(AI.evaluate(s, 'enemy'), AI.EVAL.draw);
  assert.equal(AI.evaluate(s, 'player'), -AI.EVAL.draw);
  s.winner = 'enemy';
  assert.equal(AI.evaluate(s, 'enemy'), AI.EVAL.win);
});

test('3 (search): a re-dealt player army the horrors\' view cannot tell apart gives the same searched move at skills 4, 7 and 9', () => {
  const rng = Engine.makeRng(33);
  let checked = 0;
  for (let k = 0; k < 12 && checked < 24; k++) {
    const run = K.fightRun(1700 + k, { floor: 1 + (k % 6), start: K.STARTS[k % K.STARTS.length], kind: k % 4 === 3 ? 'boss' : 'fight' });
    try { K.begin(run); } catch (e) { continue; }
    const g = run.fight.game, pr = Engine.makeRng(k + 1);
    for (let ply = 0; ply < 30 && g.phase === 'battle' && checked < 24; ply++) {
      if (g.turn === 'player') { Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: pr })); continue; }
      if (ply % 6 === 1) {
        // Two hidden pieces the view cannot tell apart swap kinds.
        const r2 = JSON.parse(JSON.stringify(run)), g2 = r2.fight.game;
        const hid = g2.pieces.filter(p => p.owner === 'player' && p.alive && !p.revealed && !p.mask && !p.moved && Engine.INFO[p.type].mover);
        const a = hid[Math.floor(rng() * hid.length)], b = hid.find(p => a && p.type !== a.type && !p.movedFar && !a.movedFar);
        if (a && b) {
          for (const key of ['type', 'quirks', 'unit', 'withdraws', 'moveOnce', 'kills']) [a[key], b[key]] = [b[key], a[key]];
          const v1 = Engine.viewFor(g, 'enemy'), v2 = Engine.viewFor(g2, 'enemy');
          assert.deepEqual(v2, v1);
          for (const skill of [4, 7, 9]) {
            const P = forced(skill, 8);
            const m1 = Search.searchMove(v1, P, { rng: Engine.makeRng(ply + 1), plan: g.aiPlan || null }).move;
            const m2 = Search.searchMove(v2, P, { rng: Engine.makeRng(ply + 1), plan: g2.aiPlan || null }).move;
            assert.deepEqual(m2, m1, `skill ${skill}`);
          }
          checked++;
        }
      }
      run.aiSkillForce = 2;
      Run.enemyMove(run);
    }
  }
  assert.ok(checked >= 12, `${checked} positions`);
});

test('4 (search): the search reads only the view: no hidden field of a player piece, and the player\'s marks and the game are unchanged by a think', () => {
  const reads = new Set();
  const watch = p => new Proxy(p, { get(t, k) { if (typeof k === 'string') reads.add(k); return t[k]; } });
  for (const { view, g } of views().slice(0, 8)) {
    const v = Object.assign({}, view, { pieces: view.pieces.map(p => (p.owner === 'player' ? watch(p) : p)) });
    const before = JSON.stringify(g), marks = JSON.stringify(Deduce.ofView(Engine.viewFor(g, 'player')));
    Search.searchMove(v, forced(7, 8), { rng: Engine.makeRng(1) });
    assert.equal(JSON.stringify(g), before);
    assert.equal(JSON.stringify(Deduce.ofView(Engine.viewFor(g, 'player'))), marks);
  }
  for (const k of reads) assert.ok(Engine.VIEW_OWN.includes(k) || ['withdrawFrom', 'killerId', 'lastFrom'].includes(k) || !/^[a-z]/i.test(k) || ['toJSON', 'constructor', 'then'].includes(k), `the search read ${k} of a player piece`);
});

test('ladder (search): budgets never fall as the skill rises, the gates only widen, and searching rows hold every layer', () => {
  let prev = null;
  const rank = w => (w.indexOf('all') >= 0 ? 9 : w.length);
  for (const row of C.AI_SKILL) {
    if (!row.search) { assert.ok(prev === null, `skill ${row.skill}: no search after a searching row`); continue; }
    const S = row.search;
    for (const k of ['playouts', 'minWorlds', 'plies', 'width', 'guardMs']) assert.ok(S[k] > 0, `skill ${row.skill}: ${k}`);
    if (prev) {
      for (const k of ['playouts', 'minWorlds', 'plies', 'width']) assert.ok(S[k] >= prev[k], `skill ${row.skill}: ${k} never falls`);
      assert.ok(rank(S.when) >= rank(prev.when), `skill ${row.skill}: the gate widens`);
      assert.ok(S.playTemp <= prev.playTemp, `skill ${row.skill}: the playouts never play softer`);
      assert.ok(!prev.halving || S.halving);
    }
    prev = S;
  }
  assert.equal(C.AI_SKILL[3].search != null, true, 'under the classic rules the search begins at skill 3');
  assert.equal(C.AI_SKILL[2].search, null);
  // The combat additions (rows 1-3, 9 Dec 2026): under the combat rules the search begins at skill 1, its gates widen
  // and its budget never falls up the ladder into skill 4's row; every row from 4 holds what they add.
  assert.equal(C.AI_SKILL[0].combat || null, null, 'skill 0 plays as it did');
  let cPrev = null;
  for (const k of [1, 2, 3, 4]) {
    const row = C.AI_SKILL[k], S = (row.combat && row.combat.search) || row.search;
    assert.ok(S, `skill ${k}: a search under the combat rules`);
    for (const l of (row.combat && row.combat.layers) || []) assert.ok(C.AI_SKILL[4].layers.includes(l), `skill ${k}: ${l} is skill 4's`);
    if (cPrev) {
      for (const x of ['playouts', 'minWorlds', 'plies', 'width']) assert.ok(S[x] >= cPrev[x], `skill ${k}: ${x} never falls`);
      assert.ok(rank(S.when) >= rank(cPrev.when), `skill ${k}: the gate widens`);
    }
    cPrev = S;
  }
  for (const row of C.AI_SKILL.slice(4)) assert.equal(row.combat || null, null, `skill ${row.skill}: no additions`);
});

test('a confirmed capture takes priority over optional actions and look-ahead', () => {
  const g = K.position(
    [{ type: 'banner', r: 4, c: 3, shown: true }, { type: 'runner', r: 5, c: 0 }],
    [{ type: 'captain', r: 3, c: 3 }, { type: 'runner', r: 0, c: 2 }, { type: 'banner', r: 0, c: 0 }],
    { mods: { enemy: { prod: 2 } } });
  const view = Engine.viewFor(g, 'enemy');
  const move = Engine.legalMoves(view, 'enemy').find(m => m.attack === Engine.pieceAt(g, 4, 3).id);
  assert.ok(move);
  assert.equal(AI.chooseAction(view, { profile: forced(7, 8) }), null);
  const decision = Search.searchMove(view, forced(7, 8), { rng: Engine.makeRng(1) });
  assert.deepEqual(decision.move, move);
  assert.equal(decision.searched, false);
  assert.equal(decision.why.why, 'capture');
});

test('a sampled the Wreckers’ False Light trap keeps its visible disguise in the horrors’ next view', () => {
  const g = K.position(
    [{ type: 'mine', r: 5, c: 2 }, { type: 'banner', r: 5, c: 5 }, { type: 'runner', r: 5, c: 0 }],
    [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 0 }],
    { mods: { player: { falseColors: 1 } } });
  const trap = Engine.pieceAt(g, 5, 2);
  trap.mask = 'banner';
  const view = Engine.viewFor(g, 'enemy');
  const w = Search.worldFromView(view, { [trap.id]: 'mine' }, Engine.makeRng(1));
  const visible = Engine.byId(Engine.viewFor(w, 'enemy'), trap.id);
  assert.equal(Engine.byId(w, trap.id).type, 'mine');
  assert.equal(visible.type, 'banner');
  assert.equal(visible.seen, 'start');
});

test('look-ahead falls back when a sampled assignment contradicts a zone', () => {
  const g = K.position(
    [{ type: 'runner', r: 5, c: 2 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 0 }]);
  const view = Engine.viewFor(g, 'enemy');
  const id = Engine.pieceAt(g, 5, 2).id;
  const marks = AI.beliefs(view);
  view.zones = [{ ids: [id], type: 'mine', n: 1 }];
  assert.equal(Search.sampleWorld(view, marks, Engine.makeRng(1)), null);
});

test('a possible false Lullaby does not get the same priority as a proven capture', () => {
  const g = K.position(
    [{ type: 'mine', r: 4, c: 3 }, { type: 'banner', r: 5, c: 5 }, { type: 'runner', r: 5, c: 0 }],
    [{ type: 'captain', r: 3, c: 3 }, { type: 'banner', r: 0, c: 0 }],
    { mods: { player: { falseColors: 1 } } });
  Engine.pieceAt(g, 4, 3).mask = 'banner';
  const view = Engine.viewFor(g, 'enemy');
  const why = {};
  AI.chooseMove(view, { profile: forced(7, 8), why, rng: Engine.makeRng(1) });
  assert.notEqual(why.why, 'capture');
});

test('worlds and piles: the dogs under a pile are dealt from the piled ones, so a world\'s own views, its legal moves and applyMove agree (the Kennel)', () => {
  // Review (7 Dec 2026): a world copied a view's pile count (p.pile) without the dogs under it (p.under), so its own views
  // (which count under[]) offered a pile move the world refused ("Illegal move"), and a fallen top brought no dog up:
  // the playouts ended early in Kennel fights with piles (in 4 full Kennel fights, 2268 refused moves, 186 the horrors').
  const pack = { player: { pack: ['runner', 'martyr', 'warlord'], stackMax: 3 } };
  const g = K.position(
    [{ type: 'runner', r: 4, c: 1 }, { type: 'martyr', r: 4, c: 2 }, { type: 'runner', r: 4, c: 3 }, { type: 'runner', r: 4, c: 4 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'captain', r: 1, c: 2 }, { type: 'sapper', r: 1, c: 4 }, { type: 'runner', r: 2, c: 0 }, { type: 'banner', r: 0, c: 0 }],
    { mods: pack });
  const top = Engine.pieceAt(g, 4, 1), dog = Engine.pieceAt(g, 4, 2);
  assert.ok(Engine.pileOnto(g, dog, top), 'a dog piles onto a dog of its pack');
  const view = Engine.viewFor(g, 'enemy');
  const vt = view.pieces.find(p => p.id === top.id), vd = view.pieces.find(p => p.id === dog.id);
  assert.ok(vt.pile === 1 && vd.piled && !('under' in vt) && !('underHost' in vd), 'the view gives the count, never which dog lies under which');
  const pick = {}; for (const p of g.pieces) if (p.owner === 'player' && p.alive) pick[p.id] = p.type;
  const W = Search.worldFromView(view, pick, Engine.makeRng(3));
  const wt = Engine.byId(W, top.id), wd = Engine.byId(W, dog.id);
  assert.deepEqual(wt.under, [dog.id]);
  assert.equal(wd.underHost, top.id);
  assert.ok(W.pieces.every(p => !('pile' in p)), 'no copied count');
  // Every move each side's own view of the world offers, the world takes.
  let offered = 0;
  for (const side of ['player', 'enemy']) {
    const W2 = JSON.parse(JSON.stringify(W)); W2.turn = side;
    for (const m of Engine.legalMoves(Engine.viewFor(W2, side), side)) {
      offered++;
      assert.doesNotThrow(() => Engine.applyMove(JSON.parse(JSON.stringify(W2)), m), `${side} ${JSON.stringify(m)}`);
    }
  }
  assert.ok(offered > 10);
  // The copied count with no dog under it (the old world) offers the pile move it refuses.
  const old = JSON.parse(JSON.stringify(W)); old.turn = 'player';
  const ot = Engine.byId(old, top.id); delete ot.under; ot.pile = 1;
  const od = Engine.byId(old, dog.id); delete od.underHost;
  const bad = Engine.legalMoves(Engine.viewFor(old, 'player'), 'player').filter(m => m.pile && m.pieceId === top.id);
  assert.ok(bad.length && bad.every(m => { try { Engine.applyMove(JSON.parse(JSON.stringify(old)), m); return false; } catch (e) { return true; } }), 'the old world refused what its view offered');
  // A fallen top brings the dog under it up, as the game does.
  const W3 = JSON.parse(JSON.stringify(W));
  const up = Engine.peelUnder(W3, Engine.byId(W3, top.id));
  assert.ok(up && up.id === dog.id && up.r === 4 && up.c === 1 && !up.piled);
  // Honest: the deal reads only the view (which dog lies under which is in no view): two games with two piles each, the
  // dogs under them crossed, show the same view and give the same world.
  const two = () => K.position(
    [{ type: 'runner', r: 4, c: 1 }, { type: 'martyr', r: 4, c: 2 }, { type: 'runner', r: 4, c: 3 }, { type: 'runner', r: 4, c: 4 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'captain', r: 1, c: 2 }, { type: 'sapper', r: 1, c: 4 }, { type: 'runner', r: 2, c: 0 }, { type: 'banner', r: 0, c: 0 }],
    { mods: pack });
  const gA = two(), gB = two(), at = (s, r, c) => Engine.pieceAt(s, r, c);
  const [a1, a2, a3, a4] = [[4, 1], [4, 2], [4, 3], [4, 4]].map(([r, c]) => at(gA, r, c));
  const [b1, b2, b3, b4] = [[4, 1], [4, 2], [4, 3], [4, 4]].map(([r, c]) => at(gB, r, c));
  assert.ok(Engine.pileOnto(gA, a2, a1) && Engine.pileOnto(gA, a4, a3));
  assert.ok(Engine.pileOnto(gB, b4, b1) && Engine.pileOnto(gB, b2, b3));
  const vA = Engine.viewFor(gA, 'enemy'), vB = Engine.viewFor(gB, 'enemy');
  assert.deepEqual(vB, vA, 'the horrors cannot tell the two apart');
  const pk = {}; for (const p of gA.pieces) if (p.owner === 'player' && p.alive) pk[p.id] = p.type;
  const wA = Search.worldFromView(vA, pk, Engine.makeRng(4)), wB = Search.worldFromView(vB, pk, Engine.makeRng(4));
  assert.deepEqual(wB, wA, 'the same world');
  assert.deepEqual([Engine.byId(wA, a1.id).under, Engine.byId(wA, a3.id).under].map(u => u.length), [1, 1]);
  // And a search over a view with a pile plays through without a refused move.
  const orig = Engine.applyMove;
  let refused = 0;
  Engine.applyMove = function () { try { return orig.apply(this, arguments); } catch (e) { refused++; throw e; } };
  try { Search.searchMove(view, forced(7, 24), { rng: Engine.makeRng(5) }); } finally { Engine.applyMove = orig; }
  assert.equal(refused, 0, 'no move refused in the look-ahead');
  // A world with no pile is left exactly as it was built.
  const plain = K.position([{ type: 'runner', r: 4, c: 1 }, { type: 'banner', r: 5, c: 5 }], [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 0 }]);
  const pv = Engine.viewFor(plain, 'enemy'), pw = Search.worldFromView(pv, {}, Engine.makeRng(2));
  assert.ok(pw.pieces.every(p => p.pile === 0 && !('under' in p)), 'untouched without a pile');
});
