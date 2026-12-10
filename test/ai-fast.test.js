'use strict';
/* The AI pass, speed and plumbing (docs/AI.md 7, tests 1, 2 and 20): the fast scorer against the frozen reference,
 * the pencil-mark memo keyed by side, the view's strength share, the fight's own streams. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const REFAI = require('../tools/playbot/ref-ai.js');
const K = require('./ai-kit.js');

// The classic rules (combat {}): the reference (test/fixtures/ai-ref.js) predates the combat rules, whose terms the fast
// scorer asks only while a rule is held; the same test under the game's combat rules stands beside test 1.
const REC = K.recordedViews(60, 5, {}), STRESS = K.stressViews(100, {});
// Views from fights under the game's own rules (the combat rules held).
const CREC = K.recordedViews(30, 5).concat(K.stressViews(40));

test('1: the fast scorer gives the reference scores on every move, with no profile (recorded and stress views)', () => {
  assert.ok(REC.length >= 60 && STRESS.length >= 100, `views ${REC.length} + ${STRESS.length}`);
  // The stress set holds positional rules (the Netmender’s Pincers), the Kennel's Underdogs and the Burglars' backstab.
  const held = k => STRESS.concat(REC).some(x => ['player', 'enemy'].some(sd => x.view.mods[sd] && x.view.mods[sd][k]));
  assert.ok(held('pincer') && held('underdogs') && held('backstab'), 'the views reach the paths the fast port branches on');
  let n = 0;
  for (const { view } of REC.concat(STRESS)) {
    const a = AI.scoreMoves(view, { noise: false }), r = K.REF.scoreMoves(view, { noise: false }), f = REFAI.scoreMoves(view, { noise: false });
    assert.equal(a.length, r.length);
    for (let i = 0; i < a.length; i++) {
      assert.deepEqual(a[i].m, r[i].m);
      assert.ok(Math.abs(a[i].s - r[i].s) < 1e-9, `score ${a[i].s} vs ${r[i].s}`);
      assert.ok(Math.abs(f[i].s - r[i].s) < 1e-9, 'the frozen yardstick (tools/playbot/ref-ai.js) is the reference');
      n++;
    }
    // The same stream picks the same move; a certain capture of the Volume aside (AI.certainCapture, newer than the
    // reference: first reached here on 10 Dec 2026, when a Grand Army fight held its starting tactic).
    if (!AI.certainCapture(view)) assert.deepEqual(AI.chooseMove(view, { rng: Engine.makeRng(7) }), K.REF.chooseMove(view, { rng: Engine.makeRng(7) }));
  }
  assert.ok(n > 1500, `${n} moves compared`);
});

test('1, the combat rules: in fights with the game\'s own rules, the scorer with the rules\' mods taken off the view gives the reference scores (their terms are asked only while a rule is held)', () => {
  const views = CREC;
  assert.ok(views.length >= 70);
  assert.ok(views.every(({ view }) => view.mods.enemy.coord && view.mods.player.coord), 'the views hold the combat rules');
  let n = 0, differ = 0;
  for (const { view } of views) {
    const plain = JSON.parse(JSON.stringify(view));
    for (const sd of ['player', 'enemy']) for (const k of Engine.COMBAT_RULES) delete plain.mods[sd][k];
    const a = AI.scoreMoves(plain, { noise: false }), r = K.REF.scoreMoves(plain, { noise: false });
    assert.equal(a.length, r.length);
    for (let i = 0; i < a.length; i++) { assert.deepEqual(a[i].m, r[i].m); assert.ok(Math.abs(a[i].s - r[i].s) < 1e-9, `score ${a[i].s} vs ${r[i].s}`); n++; }
    const live = AI.scoreMoves(view, { noise: false }), ref = K.REF.scoreMoves(view, { noise: false });
    if (live.length !== ref.length || live.some((x, i) => Math.abs(x.s - ref[i].s) > 1e-9)) differ++;
  }
  assert.ok(n > 600, `${n} moves compared`);
  assert.ok(differ > 0, 'held, the rules change some scores');
});

test('1b: the fast scorer is faster than the reference', () => {
  const vs = REC.slice(0, 40).map(x => x.view);
  const time = f => { const t0 = process.hrtime.bigint(); for (let k = 0; k < 2; k++) for (const v of vs) f(JSON.parse(JSON.stringify(v))); return Number(process.hrtime.bigint() - t0); };
  time(v => AI.scoreMoves(v, { noise: false }));
  const fast = time(v => AI.scoreMoves(v, { noise: false })), ref = time(v => K.REF.scoreMoves(v, { noise: false }));
  assert.ok(fast < ref, `fast ${fast / 1e6} ms, reference ${ref / 1e6} ms`);
});

test('2b: a kept fight table answers for its own board: under a growth rule that reads the turn (the Stairwell Pendulum), and a piece\'s combat marks', () => {
  // Your shown 4 beside their shown 5: the Pendulum lifts your attacks two ranks on the odd rounds and drops them one on
  // the even ones, so whether your 4 threatens their 5 turns with the round.
  const make = (turn, mark) => {
    const s = K.position(
      [{ type: 'major', r: 3, c: 2, shown: true }, { type: 'banner', r: 5, c: 5 }, { type: 'runner', r: 4, c: 0 }],
      [{ type: 'colonel', r: 2, c: 2, shown: true }, { type: 'banner', r: 0, c: 5 }, { type: 'runner', r: 1, c: 0 }],
      { turn, mods: { player: { pendulum: 1 } } });
    if (mark) s.pieces.find(p => p.owner === 'player' && p.type === 'major').combatMark = mark;
    return Engine.viewFor(s, 'enemy');
  };
  const scores = v => AI.scoreMoves(v, { noise: false }).map(x => x.s);
  assert.ok(AI.growthHeld(make(3)) && !AI.growthHeld(Engine.viewFor(K.position([{ type: 'banner', r: 5, c: 5 }], [{ type: 'banner', r: 0, c: 5 }]), 'enemy')));
  AI.resetCaches(); const odd = scores(make(3));
  AI.resetCaches(); const even = scores(make(4));
  assert.notDeepEqual(odd, even, 'the round is read');
  AI.resetCaches(); scores(make(3)); const warm = scores(make(4));
  assert.deepEqual(warm, even, 'the odd round\'s tables never answer for the even one');
  // The marks: a table kept for a piece with no wins never answers for it once it has some (Blooded reads them).
  AI.resetCaches(); scores(make(4)); const marked = scores(make(4, { wins: 3 }));
  AI.resetCaches(); assert.deepEqual(marked, scores(make(4, { wins: 3 })));
});

test('2: the pencil-mark memo never serves one side the other side\'s marks', () => {
  // The classic rules' views and the combat rules'.
  for (const { g } of REC.slice(0, 30).concat(CREC.slice(0, 15))) {
    const vp = Engine.viewFor(g, 'player'), ve = Engine.viewFor(g, 'enemy');
    assert.ok(AI.beliefKey(vp).startsWith('player|') && AI.beliefKey(ve).startsWith('enemy|'));
    // Interleaved: each side's entry is that side's own marks (with the doubt of a face that may be a disguise,
    // AI.faceDoubt), whichever was asked first.
    const own = v => { const b = Deduce.ofView(v); return AI.faceDoubt(v, b) || b; };
    assert.deepEqual(AI.beliefs(ve), own(ve));
    assert.deepEqual(AI.beliefs(vp), own(vp));
    assert.deepEqual(AI.beliefs(ve), own(ve));
    assert.notEqual(AI.beliefKey(vp), AI.beliefKey(ve));
  }
});

test('20: the view carries the fielded strength, and Engine.shareOfView equals strengthShare on 300 positions', () => {
  const pos = K.recordedViews(300, 2);
  assert.ok(pos.length >= 300);
  for (const { g } of pos) {
    for (const viewer of ['player', 'enemy']) {
      const v = Engine.viewFor(g, viewer);
      assert.ok(Engine.VIEW_TOP.includes('strength'));
      for (const side of ['player', 'enemy']) assert.ok(Math.abs(Engine.shareOfView(v, side) - Engine.strengthShare(g, side)) < 1e-9, `${viewer} sees ${side}`);
    }
  }
});

test('Engine.hashOf is stable and mixes every argument', () => {
  assert.equal(Engine.hashOf(1, 'ai'), Engine.hashOf(1, 'ai'));
  assert.notEqual(Engine.hashOf(1, 'ai'), Engine.hashOf(1, 'setup'));
  assert.notEqual(Engine.hashOf(12, 3), Engine.hashOf(1, 23));
  assert.ok(Engine.hashOf('x') >>> 0 === Engine.hashOf('x'));
});

test('the horrors play on the fight\'s own stream: never the run\'s, the same move after a reload', () => {
  // The classic rules (combat {}): one player move ends the turn. The combat rules' two decisions a turn are below.
  const run = K.fightRun(42, { floor: 2, combat: {} });
  K.begin(run);
  const g = run.fight.game;
  assert.ok(run.fight.seed > 0 && run.fight.skill === 1);
  if (g.turn === 'player') Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(1) }));
  const saved = JSON.parse(JSON.stringify(run));
  const before = run.rngState;
  const ev = Run.enemyMove(run);
  assert.equal(run.rngState, before, 'the run\'s stream is untouched by the horrors\' move');
  const again = Run.enemyMove(saved);
  assert.deepEqual([again.pieceId, again.to], [ev.pieceId, ev.to], 'a reload replays the same horror move');
  assert.equal(ev.ai.skill, 1);
});

test('the horrors play on the fight\'s own stream under the combat rules: never the run\'s, the same two decisions after a reload, each on a stream of its own', () => {
  const run = K.fightRun(42, { floor: 2 });
  K.begin(run);
  const g = run.fight.game;
  assert.ok(g.mods.enemy.coord);
  // The player's turn: moves until it passes (End turn when the second action has no move left).
  for (let k = 0; k < 4 && g.phase === 'battle' && g.turn === 'player'; k++) {
    const m = Engine.legalMoves(Engine.viewFor(g, 'player'), 'player').find(x => x.pieceId && !x.attack);
    if (m) Run.playerMove(run, m); else Run.useAction(run, 'endTurn', null);
  }
  assert.equal(g.turn, 'enemy');
  const saved = JSON.parse(JSON.stringify(run)), before = run.rngState;
  const seeds = [], evs = [];
  for (let k = 0; k < 2 && g.turn === 'enemy' && g.phase === 'battle'; k++) { seeds.push(Run.enemyInput(run).seed); evs.push(Run.enemyMove(run)); }
  assert.equal(run.rngState, before, 'the run\'s stream is untouched by the horrors\' turn');
  assert.ok(evs.every(Boolean));
  const sg = saved.fight.game;
  for (let k = 0; k < evs.length; k++) {
    assert.equal(Run.enemyInput(saved).seed, seeds[k]);
    const again = Run.enemyMove(saved);
    assert.deepEqual([again.pieceId, again.to, again.action], [evs[k].pieceId, evs[k].to, evs[k].action], 'a reload replays the same decision');
  }
  assert.equal(sg.turn, g.turn);
  if (seeds.length === 2) assert.notEqual(seeds[0], seeds[1], 'the turn\'s two decisions draw apart');
});

test('the setups draw on the fight\'s seed: the run\'s stream is the same whatever the horrors set up', () => {
  const a = K.fightRun(77, { floor: 1 }), b = K.fightRun(77, { floor: 1 });
  b.fight.seed = (b.fight.seed + 1) >>> 0;
  Run.lockLineup(a); Run.lockLineup(b);
  assert.equal(a.rngState, b.rngState);
  const lay = r => r.fight.game.pieces.filter(p => p.owner === 'enemy').map(p => p.type + p.r + p.c).join();
  assert.notEqual(lay(a), lay(b));
  // A fight saved before it had a seed takes one at the lock.
  const c = K.fightRun(78, { floor: 1 });
  delete c.fight.seed;
  Run.lockLineup(c);
  assert.ok(c.fight.seed > 0);
});

test('C.AI_SKILL: the ladder by floor and kind, rows that only sharpen, a master at or above its floor\'s fights', () => {
  for (let act = 1; act <= 6; act++) {
    const f = C.aiSkillOf(act, 'fight'), e = C.aiSkillOf(act, 'elite'), b = C.aiSkillOf(act, 'boss');
    // Floor I's elites play as its fights and its master a step above (docs/combat-results/BALANCE.md); below, one and two.
    assert.equal(f, act - 1); assert.equal(e, f + (act === 1 ? 0 : 1)); assert.equal(b, f + (act === 1 ? 1 : 2));
    if (act > 1) assert.ok(f >= C.aiSkillOf(act - 1, 'fight'));
  }
  assert.equal(C.aiSkillOf(6, 'boss', 9), 9, 'the clamp holds');
  for (let k = 1; k < C.AI_SKILL.length; k++) {
    const a = C.AI_SKILL[k - 1], b = C.AI_SKILL[k];
    assert.ok(b.temp <= a.temp && b.noise <= a.noise, 'temperature never rises');
    for (const l of a.layers) assert.ok(b.layers.includes(l), `row ${k} keeps ${l}`);
    assert.ok(b.probeMargin <= a.probeMargin);
  }
  for (const row of C.AI_SKILL) { assert.ok(row.say && row.name); assert.ok(!/skill|0\.\d|level/i.test(row.say), 'a say line names none of the table\'s numbers'); }
  assert.equal(C.aiProfileOf(9).row, C.AI_SKILL.length - 1, 'a skill above the last row plays the last row');
  assert.ok(C.aiProfileOf(1, 'elite').temp < C.aiProfileOf(1, 'fight').temp, 'an elite plays a little sharper');
});
