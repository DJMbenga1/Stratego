'use strict';
/* How the horrors play (docs/AI.md 7, tests 8-11): the moth reflex gone, free kills taken, the cautious 7, the
 * Volume guarded. Constructed positions, each with its stream set. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');

const board = K.position;
const at = (s, r, c) => s.pieces.find(p => p.alive && p.r === r && p.c === c);
const P = k => C.aiProfileOf(k, 'fight');
function picks(s, skill, n) {
  const out = [];
  for (let k = 0; k < (n || 60); k++) out.push(AI.chooseMove(Engine.viewFor(s, 'enemy'), { rng: Engine.makeRng(k + 1), profile: P(skill) }));
  return out;
}

test('8: no moth reflex: in 200 fresh Floor I fights a moth attacks an unmoved hidden piece on the horrors\' first move in at most a tenth (skills 0, 1, 2), where the reference did so in most', () => {
  const rate = { ref: 0, 0: 0, 1: 0, 2: 0 };
  let n = 0;
  for (let seed = 1; n < 200 && seed < 400; seed++) {
    const run = K.fightRun(seed, { floor: 1, start: K.STARTS[seed % K.STARTS.length] });
    try { K.begin(run); } catch (e) { continue; }
    const g = run.fight.game;
    if (!g.pieces.some(p => p.owner === 'enemy' && p.type === 'runner')) continue;
    if (g.turn === 'player') {
      // The player's first move: a quiet step of a piece in its front row, so the horrors' choice is their opening.
      const v = Engine.viewFor(g, 'player');
      const m = Engine.legalMoves(v, 'player').find(x => !x.attack);
      Run.playerMove(run, m);
    }
    const v = Engine.viewFor(g, 'enemy');
    const reflex = m => !!(m && m.attack && v.pieces.find(p => p.id === m.pieceId).type === 'runner' && (() => { const q = v.pieces.find(p => p.id === m.attack); return !q.revealed && !q.moved; })());
    if (reflex(K.REF.chooseMove(v, { rng: Engine.makeRng(seed) }))) rate.ref++;
    for (const skill of [0, 1, 2]) if (reflex(AI.chooseMove(v, { rng: Engine.makeRng(seed), profile: P(skill) }))) rate[skill]++;
    n++;
  }
  assert.equal(n, 200);
  for (const skill of [0, 1, 2]) assert.ok(rate[skill] <= 20, `skill ${skill}: ${rate[skill]} of 200 (reference ${rate.ref})`);
  assert.ok(rate.ref > 60, `the reference flew moths in ${rate.ref} of 200`);
});

test('8b: a moth beside a revealed player 5 never attacks it', () => {
  const s = board([{ type: 'colonel', r: 2, c: 2, shown: true }, { type: 'banner', r: 5, c: 5 }, { type: 'runner', r: 4, c: 0 }],
    [{ type: 'runner', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'major', r: 0, c: 0 }]);
  for (const skill of [0, 1, 2]) for (const m of picks(s, skill)) assert.ok(!(m.attack && m.attack === at(s, 2, 2).id), `skill ${skill}`);
});

test('8c: the last moth stays home with no likely Lullaby, and flies a clear line at a candidate the prior favours', () => {
  // Home: four hidden, unmoved pieces of yours, none likelier than a quarter; the horrors' only moth.
  const s = board([{ type: 'major', r: 4, c: 1 }, { type: 'sapper', r: 4, c: 4 }, { type: 'runner', r: 5, c: 1 }, { type: 'banner', r: 5, c: 4 }],
    [{ type: 'runner', r: 1, c: 1 }, { type: 'banner', r: 0, c: 5 }, { type: 'major', r: 0, c: 0 }, { type: 'mine', r: 0, c: 4 }]);
  for (const skill of [0, 1, 2]) for (const m of picks(s, skill)) assert.ok(!(m.attack && at(s, 1, 1) && m.pieceId === at(s, 1, 1).id), `skill ${skill}: the moth stays`);
  // The lane: your runner and 4 have shown themselves; two still pieces remain, the book and a trap, and the one on
  // the back row in the moth's open column is the likelier.
  const t = board([{ type: 'major', r: 4, c: 0, shown: true }, { type: 'runner', r: 3, c: 5, shown: true, moved: true }, { type: 'mine', r: 4, c: 3 }, { type: 'banner', r: 5, c: 2 }],
    [{ type: 'runner', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'major', r: 0, c: 0 }], { turn: 30 });
  const v = Engine.viewFor(t, 'enemy');
  const w = AI.weighBeliefs(v, AI.beliefs(v), P(0));
  const cand = at(t, 5, 2);
  assert.ok(w.pieces[cand.id].probs.banner >= 0.3, 'the candidate is favoured');
  for (const skill of [0, 1, 2]) {
    const sc = AI.scoreMoves(v, { profile: P(skill), noise: false }).sort((a, b) => b.s - a.s);
    assert.equal(sc[0].m.attack, cand.id, `skill ${skill}: the moth flies the lane`);
  }
});

test('9: a free kill is taken: a revealed player 2 beside a hidden horror 5 with nothing covering it (skills 1 and 2)', () => {
  const s = board([{ type: 'runner', r: 2, c: 2, shown: true, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'major', r: 5, c: 0 }],
    [{ type: 'colonel', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'runner', r: 0, c: 1 }, { type: 'major', r: 1, c: 1 }, { type: 'mine', r: 0, c: 4 }]);
  const kill = at(s, 2, 2).id;
  for (const skill of [1, 2]) {
    const v = Engine.viewFor(s, 'enemy');
    const sc = AI.scoreMoves(v, { profile: P(skill), noise: false }).sort((a, b) => b.s - a.s);
    assert.equal(sc[0].m.attack, kill, `skill ${skill}: the kill scores best`);
    const taken = picks(s, skill).filter(m => m.attack === kill).length;
    assert.ok(taken >= 42, `skill ${skill}: taken ${taken} of 60`);
  }
});

test('10: the cautious 7: its attack into a hidden piece that may be a trap is priced dearer as the skill rises; a 6\'s is not', () => {
  const s = board([{ type: 'mine', r: 2, c: 2 }, { type: 'runner', r: 2, c: 4 }, { type: 'banner', r: 5, c: 5 }, { type: 'major', r: 5, c: 0 }],
    [{ type: 'warlord', r: 1, c: 2 }, { type: 'captain', r: 1, c: 4 }, { type: 'banner', r: 0, c: 5 }, { type: 'runner', r: 0, c: 0 }]);
  const v = Engine.viewFor(s, 'enemy');
  const of = (skill, from, to) => AI.scoreMoves(v, { profile: P(skill), noise: false }).find(x => x.m.pieceId === at(s, ...from).id && x.m.attack === at(s, ...to).id).s;
  assert.ok(of(2, [1, 2], [2, 2]) < of(1, [1, 2], [2, 2]), 'the 7 at skill 2 fears the hidden piece more');
  assert.equal(C.aiProfileOf(0).sevenLoss, 1.6);
  assert.ok(Math.abs(of(2, [1, 4], [2, 4]) - of(1, [1, 4], [2, 4])) < 0.6, 'a 6 is priced as before (only the guard and hunt terms move it)');
});

test('11: the Volume guarded: the only piece in front of it does not leave while a moth of yours faces it down the column (skills 1 and 2)', () => {
  const s = board([{ type: 'runner', r: 4, c: 2, shown: true, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'major', r: 5, c: 0 }],
    [{ type: 'colonel', r: 1, c: 2 }, { type: 'banner', r: 0, c: 2 }, { type: 'mine', r: 0, c: 1 }, { type: 'mine', r: 0, c: 3 }, { type: 'runner', r: 0, c: 0 }, { type: 'major', r: 1, c: 0 }, { type: 'sapper', r: 1, c: 4 }]);
  const guard = at(s, 1, 2).id;
  for (const skill of [1, 2]) {
    // Leaving: a step off the column; a step down it still stands between the moth and the Volume.
    const left = picks(s, skill).filter(m => m.pieceId === guard && m.c !== 2).length;
    assert.ok(left <= 3, `skill ${skill}: the guard left ${left} of 60 times`);
  }
});

test('the probe gate and the moth\'s worth: a moth\'s worth grows with what is hidden and with being the last, and Run.enemyMove reports what it weighed', () => {
  // The classic rules (combat {}): one player move ends the turn. The combat rules' two actions a turn are below.
  const run = K.fightRun(11, { floor: 1, combat: {} });
  K.begin(run);
  const g = run.fight.game;
  if (g.turn === 'player') Run.playerMove(run, Engine.legalMoves(Engine.viewFor(g, 'player'), 'player').find(x => !x.attack));
  const ev = Run.enemyMove(run);
  assert.equal(ev.ai.skill, 0);
  assert.ok(['quiet', 'probe', 'hunt', 'kill'].includes(ev.ai.why));
  assert.ok(AI.MOTH.base > 1 && AI.VOLUME_WORTH === 30);
  // Under the combat rules (two actions a turn): once the player's turn is over, each horror move reports what it weighed.
  const rc = K.fightRun(11, { floor: 1 });
  K.begin(rc);
  const gc = rc.fight.game;
  assert.ok(gc.mods.player.coord && gc.mods.enemy.coord);
  for (let k = 0; k < 4 && gc.turn === 'player'; k++) {
    const m = Engine.legalMoves(Engine.viewFor(gc, 'player'), 'player').find(x => x.pieceId && !x.attack);
    if (m) Run.playerMove(rc, m); else Run.useAction(rc, 'endTurn', null);
  }
  assert.equal(gc.turn, 'enemy');
  let moves = 0;
  for (let k = 0; k < 2 && gc.turn === 'enemy' && gc.phase === 'battle'; k++) {
    const e = Run.enemyMove(rc);
    assert.ok(e);
    if (e.action) continue;
    moves++;
    assert.equal(e.ai.skill, 0);
    assert.ok(['quiet', 'probe', 'hunt', 'kill', 'capture'].includes(e.ai.why), e.ai.why);
  }
  assert.ok(moves > 0);
});
