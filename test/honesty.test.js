'use strict';
/* The horrors never cheat (docs/AI.md 5 and 7, tests 3-6; the owner, 1 Dec 2026: "the AI should never cheat").
 * Shared with the Terrors design (docs/TERRORS.md 7): one honesty file for both. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');
const { INFO } = Engine;

/* A copy of a run whose game has the player's hidden pieces re-dealt: two of them that the horrors' view cannot tell
 * apart (both hidden, neither masked, alive) swap kinds and abilities. Returns null when no such pair differs. */
function redeal(run, rng) {
  const r2 = JSON.parse(JSON.stringify(run)), g = r2.fight.game;
  const hid = g.pieces.filter(p => p.owner === 'player' && p.alive && !p.revealed && !p.mask);
  for (let tries = 0; tries < 20; tries++) {
    const a = hid[Math.floor(rng() * hid.length)], b = hid[Math.floor(rng() * hid.length)];
    if (!a || !b || a === b || a.type === b.type) continue;
    // A piece that has moved cannot be a trap or the book in anyone's marks: keep the deal one the view allows.
    const still = t => !INFO[t].mover;
    if ((a.moved && still(b.type)) || (b.moved && still(a.type))) continue;
    if ((a.movedFar && b.type !== 'runner') || (b.movedFar && a.type !== 'runner')) continue;
    for (const k of ['type', 'quirks', 'unit', 'withdraws', 'moveOnce', 'kills']) [a[k], b[k]] = [b[k], a[k]];
    return r2;
  }
  return null;
}

test('3: indistinguishability: a re-dealt player army the horrors\' view cannot tell apart gives the same horror move and action, at skills 0, 2, 4, 7 and 9 (one ply here; Run.enemyMove searches at its own skill, and search.test.js checks the search alone)', () => {
  const rng = Engine.makeRng(3);
  let checked = 0;
  for (let k = 0; k < 40 && checked < 300; k++) {
    // With each expedition's starting tactic (opts.kit): an owner-only tactic never shows in the horrors' view.
    const run = K.fightRun(300 + k, { floor: 1 + (k % 6), start: K.STARTS[k % K.STARTS.length], kind: k % 4 === 3 ? 'boss' : 'fight', kit: true });
    try { K.begin(run); } catch (e) { continue; }
    const g = run.fight.game;
    const pr = Engine.makeRng(k + 1);
    for (let ply = 0; ply < 40 && g.phase === 'battle' && checked < 300; ply++) {
      if (g.turn === 'player') { const m = K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: pr }); if (!m) break; Run.playerMove(run, m); continue; }
      const r2 = redeal(run, rng);
      if (r2) {
        const v1 = Engine.viewFor(g, 'enemy'), v2 = Engine.viewFor(r2.fight.game, 'enemy');
        assert.deepEqual(v2, v1, 'the re-deal is one the horrors\' view allows');
        for (const skill of [0, 2, 4, 7, 9]) {
          run.aiSkillForce = skill; r2.aiSkillForce = skill;
          const P = Run.aiProfile(run);
          const m1 = AI.chooseMove(v1, { rng: Run.aiRng(run), profile: P }), m2 = AI.chooseMove(v2, { rng: Run.aiRng(r2), profile: P });
          assert.deepEqual(m2, m1, `skill ${skill}: the same move`);
          assert.deepEqual(AI.chooseAction(v2, { rng: Engine.makeRng(5), profile: P }), AI.chooseAction(v1, { rng: Engine.makeRng(5), profile: P }));
        }
        delete run.aiSkillForce; delete r2.aiSkillForce;
        // Through the run as the game plays it: the same piece goes to the same square.
        const e1 = Run.enemyMove(JSON.parse(JSON.stringify(run))), e2 = Run.enemyMove(r2);
        assert.deepEqual([e2.pieceId, e2.to], [e1.pieceId, e1.to]);
        checked++;
      }
      Run.enemyMove(run);
    }
  }
  assert.ok(checked >= 150, `${checked} positions re-dealt`);
});

test('4: the AI reads only the view: no field outside the whitelist on the player\'s pieces, and no owner-only use', () => {
  const reads = new Set();
    const watch = (p) => new Proxy(p, { get(t, k) { if (typeof k === 'string') reads.add(k); return t[k]; } });
  for (const { view } of K.recordedViews(40, 3)) {
    const v = Object.assign({}, view, { pieces: view.pieces.map(p => (p.owner === 'player' ? watch(p) : p)) });
    for (const skill of [0, 1, 2, 3, 4, 9]) {
      const P = C.aiProfileOf(skill, 'fight');
      AI.chooseMove(v, { rng: Engine.makeRng(1), profile: P, plan: { roles: {}, nests: [], hist: {} }, memo: [{ board: 'x', r: 7, c: 3 }] });
      AI.chooseAction(v, { rng: Engine.makeRng(1), profile: P });
    }
    // An owner-only rule's counter is never in the horrors' view.
    for (const id in v.uses.player) assert.notEqual(Engine.RULES[id] && Engine.RULES[id].seen, 'owner', `owner-only ${id} in the view`);
  }
  // Every key the AI asked of a player piece is one a view may carry; a key outside the whitelist could only come back empty.
  assert.ok(reads.size > 0);
  for (const k of reads) assert.ok(Engine.VIEW_OWN.includes(k) || ['withdrawFrom', 'killerId', 'lastFrom'].includes(k) || typeof k !== 'string' || !/^[a-z]/i.test(k) || ['toJSON', 'constructor', 'then'].includes(k), `the AI read ${k} of a player piece`);
  const hidden = ['unit', 'kills', 'withdraws', 'mask', 'withdrawFrom', 'killerId', 'rngState'];
  // None of these is in a player piece's view: had the AI found one, it would have read a value; prove there is none.
  for (const { view } of K.recordedViews(10, 3)) for (const p of view.pieces) if (p.owner === 'player') for (const k of hidden) assert.equal(p[k], undefined, k);
});

test('5: the prior keeps Deduce\'s support, its Lullaby chances sum as the marks do, and known pieces are untouched', () => {
  let n = 0;
  for (const { view } of K.recordedViews(300, 1).concat(K.stressViews(40))) {
    const b = AI.beliefs(view), w = AI.weighBeliefs(view, b, C.aiProfileOf(0));
    let sb = 0, sw = 0;
    for (const id in b.pieces) {
      const x = b.pieces[id], y = w.pieces[id];
      assert.deepEqual(Object.keys(y.probs).filter(t => y.probs[t] > 0).sort(), Object.keys(x.probs).filter(t => x.probs[t] > 0).sort(), 'the support never changes');
      let s = 0; for (const t in y.probs) s += y.probs[t];
      assert.ok(Math.abs(s - 1) < 1e-9, 'each piece still sums to one');
      if (x.known) assert.deepEqual(y, x);
      if (!x.known) { sb += x.probs.banner || 0; sw += y.probs.banner || 0; }
    }
    assert.ok(Math.abs(sb - sw) < 1e-9, 'the Lullaby chances sum as before');
    n++;
  }
  assert.ok(n >= 300);
});

test('5b: the prior leans to the back row and to still pieces, and not where the Asylum blanks its moves', () => {
  const s = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, maxTurns: 40, lakes: [], armies: { player: { runner: 3, banner: 1 }, enemy: { runner: 1, banner: 1 } } });
  Engine.placeArmy(s, 'player', [{ type: 'runner', r: 4, c: 1 }, { type: 'banner', r: 5, c: 2 }, { type: 'runner', r: 4, c: 3 }, { type: 'runner', r: 5, c: 4 }]);
  Engine.placeArmy(s, 'enemy', [{ type: 'runner', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }]);
  Engine.startBattle(s);
  const v = Engine.viewFor(s, 'enemy'), b = AI.beliefs(v), w = AI.weighBeliefs(v, b, C.aiProfileOf(0));
  const ids = v.pieces.filter(p => p.owner === 'player').map(p => p.id);
  const at = (r, c) => v.pieces.find(p => p.owner === 'player' && p.r === r && p.c === c).id;
  assert.ok(Math.abs(b.pieces[ids[0]].probs.banner - 0.25) < 1e-9, 'the marks alone cannot tell');
  assert.ok(w.pieces[at(5, 2)].probs.banner > w.pieces[at(4, 1)].probs.banner, 'the back row leans');
  // The Asylum's blanked moves: the still-neighbour weight is off.
  s.mods.player.unreadable = true;
  const v2 = Engine.viewFor(s, 'enemy'), w2 = AI.weighBeliefs(v2, AI.beliefs(v2), C.aiProfileOf(0));
  assert.ok(w2.pieces[at(5, 2)].probs.banner > w2.pieces[at(4, 1)].probs.banner);
});

test('6: the player\'s marks and the horrors\' cached marks are the same before and after every horror think', () => {
  for (let k = 0; k < 4; k++) {
    const run = K.fightRun(600 + k, { floor: 1 + (k * 2) % 6 });
    K.begin(run);
    const g = run.fight.game, pr = Engine.makeRng(k + 9);
    for (let ply = 0; ply < 80 && g.phase === 'battle'; ply++) {
      if (g.turn === 'player') { Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: pr })); continue; }
      const vp = Engine.viewFor(g, 'player'), ve = Engine.viewFor(g, 'enemy');
      const p1 = JSON.stringify(Deduce.ofView(vp)), e1 = JSON.stringify(AI.beliefs(ve)), g1 = JSON.stringify(g);
      for (const skill of [0, 2, 4, 9]) AI.scoreMoves(ve, { profile: C.aiProfileOf(skill), rng: Engine.makeRng(1), plan: g.aiPlan || null });
      assert.equal(JSON.stringify(Deduce.ofView(Engine.viewFor(g, 'player'))), p1);
      assert.equal(JSON.stringify(AI.beliefs(Engine.viewFor(g, 'enemy'))), e1, 'the memo\'s entry is never changed');
      assert.equal(JSON.stringify(g), g1, 'thinking changes nothing in the game');
      Run.enemyMove(run);
    }
  }
});

test('7: the horrors\' choices are deterministic for a stream, and a profile never reaches the player\'s view', () => {
  const run = K.fightRun(901, { floor: 3 });
  K.begin(run);
  const g = run.fight.game;
  if (g.turn === 'player') Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(2) }));
  const v = Engine.viewFor(g, 'enemy'), P = Run.aiProfile(run);
  assert.deepEqual(AI.chooseMove(v, { rng: Engine.makeRng(4), profile: P }), AI.chooseMove(v, { rng: Engine.makeRng(4), profile: P }));
  const vp = Engine.viewFor(g, 'player');
  assert.equal(vp.skill, undefined); assert.equal(vp.aiPlan, undefined);
  for (const k of Object.keys(vp)) assert.ok(Engine.VIEW_TOP.includes(k));
});
