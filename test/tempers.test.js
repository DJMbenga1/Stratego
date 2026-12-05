'use strict';
/* Temperaments and the planner (docs/AI.md 3.9-3.10 and 7, tests 14, 24 and 25; TERRORS.md 10, P8). A temperament is a
 * weight set drawn once a fight (masters keep their own; the Sleeper and the Mare mirror your expedition), the planner
 * answers the rules of yours the one-ply scorer cannot see, and the words and glyphs say both off the board. Constructed
 * positions, each with its stream set. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');

const at = (s, r, c) => s.pieces.find(p => p.alive && p.r === r && p.c === c);
const P = k => C.aiProfileOf(k, 'fight');
const scoresOf = (s, skill, plan) => AI.scoreMoves(Engine.viewFor(s, 'enemy'), { profile: P(skill), noise: false, plan: plan || null });
const scoreOf = (list, s, from, to) => {
  const id = at(s, ...from).id;
  const x = list.find(y => y.m.pieceId === id && y.m.r === to[0] && y.m.c === to[1]);
  assert.ok(x, `a move ${from} → ${to}`);
  return x.s;
};
const plan = extra => Object.assign({ roles: {}, nests: [] }, extra || {});
const STARTS = Object.keys(C.STARTS).filter(k => k !== 'library');

test('the temperaments as data: each has its name, weights by floor, words and weights in play; every master has its own; the mirror answers every expedition', () => {
  for (const [id, T] of Object.entries(C.TEMPERS)) {
    assert.ok(T.name && T.say && T.line, id);
    assert.equal(T.w.length, 6, id);
    assert.ok(AI.TEMPER[id], `ai.js weighs ${id}`);
    assert.ok(!/\d/.test(T.say + T.line), `${id}: the words name no number`);
  }
  assert.equal(C.TEMPERS.hungry.minSkill, 0); assert.equal(C.TEMPERS.patient.minSkill, 0);
  for (const [id, B] of Object.entries(C.BOSSES)) assert.ok(C.TEMPERS[B.temper] || B.temper === 'mirror', `${id}: ${B.temper}`);
  assert.equal(C.BOSSES.sleeper.temper, 'mirror'); assert.equal(C.BOSSES.mare.temper, 'mirror');
  assert.equal(C.BOSSES.curator.temper, 'patient'); assert.equal(C.BOSSES.follower.temper, 'hungry');
  for (const st of STARTS) assert.ok(C.TEMPERS[C.TEMPER_MIRROR[st]], `the mirror of ${st}`);
  // The layers: temper from skill 0, answers from skill 2 (docs/AI.md 2.1).
  assert.ok(C.AI_SKILL[0].layers.includes('temper') && !C.AI_SKILL[1].layers.includes('answers') && C.AI_SKILL[2].layers.includes('answers'));
  for (const t of Object.keys(C.TEMPERS)) assert.ok(C.temperSay(t).startsWith(C.TEMPERS[t].name + '.'));
  assert.ok(C.temperSay('hungry', true).startsWith(C.MIRROR.name + '.'));
});

test('ordinary fights draw their temperament by the floor and the skill, on the fight\'s own seed; the two used last are drawn less often', () => {
  const draw = (floor, kind, n, memo, start) => {
    const out = {};
    for (let seed = 1; seed <= n; seed++) {
      const run = K.fightRun(seed, { floor, kind, start });
      if (memo) run.aiMemo = { v: 1, vols: [], lull: [], tempers: memo.slice() };
      const t = Run.aiTemper(run);
      assert.deepEqual(Run.aiTemper(run), t, 'kept once drawn');
      assert.equal(run.fight.temper, t.temper);
      out[t.temper] = (out[t.temper] || 0) + 1;
    }
    return out;
  };
  const f1 = draw(1, 'fight', 80);
  assert.deepEqual(Object.keys(f1).sort(), ['hungry', 'patient'], `Floor I fights (skill 0): ${JSON.stringify(f1)}`);
  const e1 = draw(1, 'elite', 80);
  assert.ok(!e1.cunning && e1.searching > 0, `Floor I elites (skill 1): ${JSON.stringify(e1)}`);
  const f4 = draw(4, 'fight', 300);
  for (const t of Object.keys(C.TEMPERS)) assert.ok(f4[t] >= 10, `Floor IV fights: ${JSON.stringify(f4)}`);
  // The memo: the two used last are drawn ×TEMPER_MEMO.
  const m4 = draw(4, 'fight', 300, ['hungry', 'patient']);
  assert.ok(m4.hungry + m4.patient < (f4.hungry + f4.patient) * 0.8, `with the last two remembered: ${JSON.stringify(m4)} against ${JSON.stringify(f4)}`);
  // The Asylum's moves tell nothing: a searching host more often.
  const a4 = draw(4, 'fight', 300, null, 'asylum');
  assert.ok(a4.searching > f4.searching, `against the Asylum: ${JSON.stringify(a4)} against ${JSON.stringify(f4)}`);
  // The fight's own seed: the run's stream is not drawn on.
  const run = K.fightRun(5, { floor: 3 });
  const before = run.rngState;
  Run.aiTemper(run);
  assert.equal(run.rngState, before);
});

test('masters keep their own temperament, the Sleeper and the Mare mirror your expedition; the lineup locks it into the plan and the memo', () => {
  for (const [id, B] of Object.entries(C.BOSSES)) {
    if (B.temper === 'mirror') continue;
    const run = K.fightRun(11, { floor: B.act, kind: 'boss', boss: id });
    assert.equal(run.fight.boss, id);
    Run.lockLineup(run);
    assert.equal(run.fight.game.aiPlan.temper, B.temper, id);
    assert.ok(!run.fight.game.aiPlan.mirror);
  }
  for (const id of ['sleeper', 'mare']) for (const start of STARTS) {
    const run = K.fightRun(13, { floor: 6, kind: 'boss', boss: id, start });
    Run.lockLineup(run);
    const pl = run.fight.game.aiPlan;
    assert.equal(pl.temper, C.TEMPER_MIRROR[start], `${id} against ${start}`);
    assert.equal(pl.mirror, true);
    assert.deepEqual(run.aiMemo.tempers.slice(-1), [pl.temper]);
  }
  // The bot's --horrors legacy plays no temperament.
  const leg = K.fightRun(3, { floor: 2 });
  leg.aiLegacy = true;
  assert.equal(Run.aiTemper(leg), null);
});

test('the temperament\'s setup changes only its own squares: hungry puts an officer at the head of its lane, cunning a 4 or 5 in front of a 6 or 7; patient and searching set up as with none', () => {
  const ARMY = { warlord: 1, captain: 1, colonel: 1, major: 1, sapper: 2, runner: 2, seer: 1, assassin: 1, mine: 2, banner: 1 };
  const boards = Object.keys(Engine.BOARDS).filter(b => /^f\d[abc]$/.test(b));
  let headed = 0, hungry = 0, baited = 0, backed = 0, cunning = 0;
  for (const bid of boards) {
    const s = Engine.createGame(Object.assign({}, Engine.BOARDS[bid], { armies: { player: ARMY, enemy: ARMY } }));
    const front = Engine.frontRow(s, 'enemy'), floor = +bid[1];
    for (let i = 0; i < 40; i++) {
      const o = t => ({ layouts: C.HORROR_LAYOUTS, floor, skill: 2 + (i % 3), temper: t });
      const base = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i * 13 + 5), o(null));
      for (const t of ['patient', 'searching']) {
        const x = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i * 13 + 5), o(t));
        assert.deepEqual(x.layout, base.layout, `${bid} ${t}`);
      }
      const roleTypes = (out) => out.plan.roles.map(r => out.layout.find(it => it.r === r.r && it.c === r.c).type);
      const h = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i * 13 + 5), o('hungry'));
      assert.deepEqual(roleTypes(h), roleTypes(base), 'the roles keep their pieces');
      assert.ok(AI.laneColumns(s).includes(h.plan.lane), 'the lane is a lane');
      hungry++;
      const head = h.layout.find(it => it.r === front && it.c === h.plan.lane);
      if (head && ['captain', 'colonel', 'major'].includes(head.type)) headed++;
      const c = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i * 13 + 5), o('cunning'));
      assert.deepEqual(roleTypes(c), roleTypes(base), 'the roles keep their pieces');
      cunning++;
      if (c.plan.bait) {
        const b = c.layout.find(it => it.r === c.plan.bait.r && it.c === c.plan.bait.c);
        assert.ok(['colonel', 'major'].includes(b.type), 'the bait is a 4 or a 5');
        baited++;
        const behind = c.layout.find(it => it.r === b.r - 1 && it.c === b.c);
        if (behind && ['captain', 'warlord'].includes(behind.type)) backed++;
      }
      // Legal on the board.
      for (const out of [h, c]) Engine.placeArmy(Engine.createGame(Object.assign({}, Engine.BOARDS[bid], { armies: { player: ARMY, enemy: ARMY } })), 'enemy', out.layout);
    }
  }
  assert.ok(headed / hungry >= 0.85, `an officer heads the lane in ${headed} of ${hungry}`);
  assert.ok(baited / cunning >= 0.95, `bait left out in ${baited} of ${cunning}`);
  assert.ok(backed / baited >= 0.5, `a 6 or 7 behind the bait in ${backed} of ${baited}`);
  // planOf turns the bait's square into the horrors' own id.
  const run = K.fightRun(9, { floor: 4 });
  run.aiTemperForce = 'cunning';
  Run.lockLineup(run);
  const g = run.fight.game, pl = g.aiPlan;
  assert.equal(pl.temper, 'cunning');
  if (pl.bait != null) assert.equal(g.pieces.find(p => p.id === pl.bait).owner, 'enemy');
});

test('hungry pushes its lane and its officers down it; patient keeps to its half until the turns run short and punishes what crosses', () => {
  const pos = turn => K.position(
    [{ type: 'major', r: 4, c: 0, moved: true }, { type: 'runner', r: 5, c: 1 }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }, { type: 'sapper', r: 2, c: 5, moved: true }],
    [{ type: 'colonel', r: 1, c: 2 }, { type: 'major', r: 3, c: 3 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 0, c: 0 }, { type: 'captain', r: 1, c: 5 }],
    { turn });
  const s = pos(5);
  const none = scoresOf(s, 2, plan()), hun = scoresOf(s, 2, plan({ temper: 'hungry', lane: 2 }));
  // The 5 steps down its lane: +0.3 a row for an officer, and the lane's AGGRESSION ×1.4.
  const d = scoreOf(hun, s, [1, 2], [2, 2]) - scoreOf(none, s, [1, 2], [2, 2]);
  assert.ok(d >= AI.TEMPER.hungry.officer - 1e-9, `down the lane: +${d.toFixed(3)}`);
  const off = scoreOf(hun, s, [1, 2], [1, 1]) - scoreOf(none, s, [1, 2], [1, 1]);
  assert.ok(off < 0, `leaving the lane costs: ${off.toFixed(3)}`);
  // Patient: the 4 at row 3 stepping to row 4 (more than three rows from home) pays; late in the fight it does not.
  const pat = scoresOf(s, 2, plan({ temper: 'patient' }));
  const far = scoreOf(pat, s, [3, 3], [4, 3]) - scoreOf(none, s, [3, 3], [4, 3]);
  assert.ok(Math.abs(far + AI.TEMPER.patient.far) < 1e-9, `crossing out: ${far.toFixed(3)}`);
  const late = pos(40);
  const farLate = scoreOf(scoresOf(late, 2, plan({ temper: 'patient' })), late, [3, 3], [4, 3]) - scoreOf(scoresOf(late, 2, plan()), late, [3, 3], [4, 3]);
  assert.ok(Math.abs(farLate) < 1e-9, `late: ${farLate.toFixed(3)}`);
  // A piece of yours that has crossed to their half (the 3 at row 2) is struck for more by a patient host.
  const strike = scoreOf(pat, s, [1, 5], [2, 5]) - scoreOf(none, s, [1, 5], [2, 5]);
  assert.ok(strike > 0.2, `the crossed piece: +${strike.toFixed(3)}`);
});

test('searching probes with cheap pieces and sends its officers only at what it knows; cunning\'s bait stands before a hidden 6 or 7, which strikes where the bait fell', () => {
  const s = K.position(
    [{ type: 'major', r: 2, c: 1 }, { type: 'runner', r: 2, c: 3 }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }, { type: 'sapper', r: 4, c: 0 }],
    [{ type: 'colonel', r: 1, c: 1 }, { type: 'seer', r: 1, c: 3 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'captain', r: 0, c: 2 }, { type: 'major', r: 1, c: 2 }],
    { turn: 5 });
  const none = scoresOf(s, 3, plan()), sea = scoresOf(s, 3, plan({ temper: 'searching' }));
  const offProbe = scoreOf(sea, s, [1, 1], [2, 1]) - scoreOf(none, s, [1, 1], [2, 1]);
  assert.ok(Math.abs(offProbe + AI.TEMPER.searching.wait) < 1e-9, `the 5 at a hidden piece: ${offProbe.toFixed(3)}`);
  const cheap = scoreOf(sea, s, [1, 3], [2, 3]) - scoreOf(none, s, [1, 3], [2, 3]);
  assert.ok(cheap > 0, `the 2's fight teaches more: +${cheap.toFixed(3)}`);
  // Cunning: the 4 at (1,2) is the bait; it steps to stand in front of the hidden 6 at (0,2)? It stands there already:
  // stepping away from it costs, and a 5 that stepped there would not be the bait.
  const bait = at(s, 1, 2).id;
  const cun = scoresOf(s, 3, plan({ temper: 'cunning', bait }));
  const away = scoreOf(cun, s, [1, 2], [2, 2]) - scoreOf(none, s, [1, 2], [2, 2]);
  assert.ok(Math.abs(away + AI.TEMPER.cunning.bait) < 1e-9, `the bait leaving its post: ${away.toFixed(3)}`);
  // The bait has fallen at (1,2) and your 5 stands there, shown: the 6 behind strikes it for +2 × its chance not to lose.
  const t = K.position(
    [{ type: 'colonel', r: 1, c: 2, shown: true, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }, { type: 'sapper', r: 4, c: 0 }],
    [{ type: 'major', r: 2, c: 4 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'captain', r: 0, c: 2 }, { type: 'runner', r: 1, c: 0 }],
    { turn: 9 });
  const dead = at(t, 2, 4);
  dead.alive = false; dead.r = 1; dead.c = 2; dead.revealed = true;
  const k = scoreOf(scoresOf(t, 3, plan({ temper: 'cunning', bait: dead.id })), t, [0, 2], [1, 2]) - scoreOf(scoresOf(t, 3, plan()), t, [0, 2], [1, 2]);
  assert.ok(Math.abs(k - AI.TEMPER.cunning.strike) < 1e-9, `the strike where the bait fell: +${k.toFixed(3)}`);
  // The Lantern's free probes take the bait off (the planner, skill 2+).
  t.mods.player.lanternBack = 1;
  const kl = scoreOf(scoresOf(t, 3, plan({ temper: 'cunning', bait: dead.id })), t, [0, 2], [1, 2]) - scoreOf(scoresOf(t, 3, plan()), t, [0, 2], [1, 2]);
  assert.ok(Math.abs(kl) < 1e-9, `no bait against the Lantern: ${kl.toFixed(3)}`);
});

test('14: answers: with Shell Game a shown weaker piece is struck that turn; with False Colors an officer leaves a start face to a moth that could probe it', () => {
  const make = mods => K.position(
    [{ type: 'major', r: 2, c: 2, shown: true, moved: true }, { type: 'runner', r: 4, c: 0, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }, { type: 'sapper', r: 4, c: 3, moved: true }],
    [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 0, c: 0 }, { type: 'colonel', r: 1, c: 4 }],
    { turn: 8, mods: { player: mods } });
  const plain = make({}), shell = make({ shellGame: 1 });
  const strike = s => scoreOf(scoresOf(s, 2), s, [1, 2], [2, 2]);
  assert.ok(Math.abs(strike(shell) - strike(plain) - AI.ANSWERS.shellGame.strike) < 1e-9, 'the strike is worth +1 more against Shell Game');
  // Skill 1 has no planner.
  assert.ok(Math.abs(scoreOf(scoresOf(shell, 1), shell, [1, 2], [2, 2]) - scoreOf(scoresOf(plain, 1), plain, [1, 2], [2, 2])) < 1e-9);
  let n = 0;
  for (let k = 0; k < 100; k++) if (AI.chooseMove(Engine.viewFor(shell, 'enemy'), { rng: Engine.makeRng(k + 1), profile: P(2) }).attack === at(shell, 2, 2).id) n++;
  assert.ok(n >= 90, `struck that turn in ${n} of 100`);
  // False Colors: a face from the start (shown as the fight starts) may be a trap; the 6 leaves it to the moth nearby.
  const fc = K.position(
    [{ type: 'major', r: 2, c: 2 }, { type: 'runner', r: 4, c: 0, moved: true }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }, { type: 'sapper', r: 4, c: 3, moved: true }],
    [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }, { type: 'runner', r: 1, c: 0 }, { type: 'colonel', r: 1, c: 4 }],
    { turn: 8, mods: { player: { falseColors: 1 } } });
  const face = at(fc, 2, 2);
  face.revealed = true; face.seen = 'start';
  const v = Engine.viewFor(fc, 'enemy');
  const doubted = AI.beliefs(v).pieces[face.id] && AI.beliefs(v).pieces[face.id].doubted;
  assert.ok(doubted, 'the marks doubt a face shown at the start under False Colors');
  const fcScore = scoreOf(scoresOf(fc, 2), fc, [1, 2], [2, 2]);
  fc.mods.player.falseColors = 0;
  const fcPlain = (() => { const w = AI.scoreMoves(Engine.viewFor(fc, 'enemy'), { profile: P(2), noise: false }); return w; })();
  fc.mods.player.falseColors = 1;
  // Without the rule the face is trusted; the answer is the charge on top of the doubt, so compare at skill 2 with the
  // charge taken out by a profile without the planner.
  const noPlanner = Object.assign({}, P(2), { layers: P(2).layers.filter(x => x !== 'answers') });
  const fcNo = AI.scoreMoves(Engine.viewFor(fc, 'enemy'), { profile: noPlanner, noise: false });
  const d = fcScore - scoreOf(fcNo, fc, [1, 2], [2, 2]);
  assert.ok(Math.abs(d + AI.ANSWERS.falseColors.face) < 1e-9, `the officer's charge: ${d.toFixed(3)}`);
  assert.ok(fcPlain.length > 0);
});

test('the planner reads only the other side\'s public rules, with their copies: every answer is a mod of the engine, each has its words, and copies answer harder', () => {
  for (const id of Object.keys(AI.ANSWERS)) {
    assert.ok(id in Engine.MOD_DEFAULTS, `${id} is a mod of js/engine.js`);
    assert.ok(Engine.RULES[id] || Engine.ACTIONS[id] || ['masks', 'unreadable', 'overhaul'].includes(id), `${id} is a rule or an action (or a doctrine's mod)`);
    if (Engine.RULES[id]) assert.notEqual(Engine.RULES[id].seen, 'owner', `${id} is seen by both sides`);
    assert.ok(C.ANSWER_LINES[id], `${id} has its words`);
  }
  assert.deepEqual(Object.keys(C.ANSWER_LINES).sort(), Object.keys(AI.ANSWERS).sort());
  const s = K.position([{ type: 'major', r: 2, c: 2 }, { type: 'banner', r: 5, c: 5 }], [{ type: 'captain', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }], { mods: { player: { shellGame: 1 } } });
  const one = AI.answersOf(Engine.viewFor(s, 'enemy'), 'player');
  s.mods.player.shellGame = 2;
  const two = AI.answersOf(Engine.viewFor(s, 'enemy'), 'player');
  assert.ok(Math.abs(one.voi - 0.6) < 1e-9 && Math.abs(two.voi - 0.36) < 1e-9, 'Shell Game held twice: what a fight teaches ×0.6²');
  s.mods.player = Object.assign({}, Engine.MOD_DEFAULTS, { conscription: 3 });
  const con = AI.answersOf(Engine.viewFor(s, 'enemy'), 'player');
  assert.ok(con.low < AI.ANSWERS.conscription.kill && con.low > 0, 'Conscription held three times answers harder');
  // Counted rules are answered only while a use is left (Steel, the Shaft, Overhaul, Counterintelligence, Elastic Defense).
  const run = K.fightRun(21, { floor: 3 });
  K.begin(run);
  const g = run.fight.game;
  assert.ok(AI.answersHeld(Engine.viewFor(g, 'enemy'), 'player').includes('steel'), 'the Grand Army\'s Steel, unspent');
  g.uses.player.steel = 0;
  assert.ok(!AI.answersHeld(Engine.viewFor(g, 'enemy'), 'player').includes('steel'), 'spent');
});

test('honesty: a temperament reads nothing hidden: two games the horrors cannot tell apart give the same move with every temperament and the planner', () => {
  const views = K.recordedViews(24, 6);
  let checked = 0;
  for (const { g } of views) {
    // Two of your hidden pieces of different kinds that have never moved: their kinds traded.
    const hid = g.pieces.filter(p => p.owner === 'player' && p.alive && !p.revealed && !p.moved && !p.mask && p.type !== 'banner' && p.type !== 'mine');
    const a = hid[0], b = hid.find(p => p.type !== a.type && JSON.stringify(p.quirks || []) === JSON.stringify(a.quirks || []));
    if (!a || !b) continue;
    const h = JSON.parse(JSON.stringify(g));
    const ha = h.pieces.find(p => p.id === a.id), hb = h.pieces.find(p => p.id === b.id);
    [ha.type, hb.type] = [hb.type, ha.type];
    [ha.unit, hb.unit] = [hb.unit, ha.unit];
    const v1 = Engine.viewFor(g, 'enemy'), v2 = Engine.viewFor(h, 'enemy');
    if (JSON.stringify(v1) !== JSON.stringify(v2)) continue;
    const ids = g.pieces.filter(p => p.owner === 'enemy' && p.alive && INFO_mover(p.type)).map(p => p.id);
    for (const temper of Object.keys(C.TEMPERS)) for (const skill of [0, 2, 4]) {
      const pl = plan({ temper, lane: 2, bait: ids[1] });
      const m1 = AI.chooseMove(v1, { rng: Engine.makeRng(skill * 31 + 7), profile: P(skill), plan: pl });
      const m2 = AI.chooseMove(v2, { rng: Engine.makeRng(skill * 31 + 7), profile: P(skill), plan: pl });
      assert.deepEqual(m1, m2, `${temper} at skill ${skill}`);
    }
    checked++;
  }
  assert.ok(checked >= 8, `positions checked: ${checked}`);
});
function INFO_mover(t) { return Engine.INFO[t] && Engine.INFO[t].mover; }

test('a fight with a temperament: the phase lines are said once each, the plan names no piece of yours, the end card has the temperament and what was answered; a save keeps it all and drops garbage', () => {
  let phased = 0;
  for (const seed of [3, 4, 5, 6, 7, 8]) {
    const run = K.fightRun(seed, { floor: 4, start: 'burglars', relics: ['shell_game'] });
    K.begin(run);
    const g = run.fight.game;
    const told = {};
    for (let i = 0; i < 140 && g.phase === 'battle'; i++) {
      if (g.turn === 'player') Run.playerMove(run, K.REF.chooseMove(Engine.viewFor(g, 'player'), { rng: Engine.makeRng(seed * 100 + i) }));
      else {
        const ev = Run.enemyMove(run);
        if (ev && ev.phaseLine) {
          assert.ok(Object.values(C.TEMPER_PHASE).includes(ev.phaseLine));
          assert.ok(!told[ev.phaseLine], 'said once a fight');
          told[ev.phaseLine] = 1; phased++;
        }
        if (ev && ev.ai) assert.equal(ev.ai.temper, g.aiPlan.temper);
      }
    }
    const pl = g.aiPlan;
    assert.ok(C.TEMPERS[pl.temper]);
    for (const id of [pl.bait].filter(x => x != null)) assert.equal(g.pieces.find(p => p.id === id).owner, 'enemy');
    assert.equal(Engine.viewFor(g, 'player').aiPlan, undefined);
    assert.ok((pl.answered || []).includes('shellGame'), 'Shell Game answered');
    const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
    const sp = saved.fight.game.aiPlan;
    assert.equal(sp.temper, pl.temper); assert.deepEqual(sp.answered, pl.answered); assert.equal(sp.lane, pl.lane); assert.equal(sp.bait, pl.bait);
    if (g.phase === 'over') {
      const sum = Run.endFight(run);
      assert.equal(sum.temper, pl.temper);
      assert.ok(sum.answered.includes('shellGame'));
    }
  }
  assert.ok(phased >= 1, `a phase line in ${phased} fights`);
  // Garbage is dropped: a temperament that does not exist, a bait not theirs, answers with no words; the memo's tempers.
  const run = K.fightRun(31, { floor: 2 });
  K.begin(run);
  const g = run.fight.game;
  const mine = g.pieces.find(p => p.owner === 'player').id;
  Object.assign(g.aiPlan, { temper: 'furious', bait: mine, lane: -4, answered: ['nonsense', 'shellGame'], told: { hunting: 1, sulking: 1 } });
  run.aiMemo = { v: 1, vols: [], lull: [], tempers: ['hungry', 'raging', 3, 'patient', 'searching'] };
  const s2 = Run.sanitize(JSON.parse(JSON.stringify(run)));
  const p2 = s2.fight.game.aiPlan;
  assert.equal(p2.temper, undefined); assert.equal(p2.bait, undefined); assert.equal(p2.lane, undefined);
  assert.deepEqual(p2.answered, ['shellGame']); assert.deepEqual(p2.told, { hunting: 1 });
  assert.deepEqual(s2.aiMemo.tempers, ['patient', 'searching']);
});

test('24 and 25: How to play has the horrors\' section and their four tips; the five temperament glyphs are drawn in skin.js and shown in the skin preview', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  assert.ok(ui.includes('<h3>How the horrors play</h3>'));
  for (const id of ['volume_moves', 'temper', 'think', 'hunting']) {
    assert.ok(new RegExp(`\\n    ${id}: \\(\\) =>`).test(ui), `the tip ${id} in TIPS`);
    assert.ok(ui.includes(`['${id}', '`), `the tip ${id} on the Tips page`);
  }
  const skin = fs.readFileSync(path.join(__dirname, '..', 'js', 'skin.js'), 'utf8');
  const preview = fs.readFileSync(path.join(__dirname, '..', 'tools', 'skin-preview.html'), 'utf8');
  for (const t of ['hungry', 'patient', 'cunning', 'searching', 'mirror']) {
    assert.ok(skin.includes(`I['temper-${t}'] =`), `--sk-temper-${t} drawn`);
    assert.ok(ui.includes('--sk-temper-'), 'the UI uses the glyphs');
  }
  assert.ok(preview.includes('Object.entries(K.I)'), 'the preview shows every image of skin.js');
  assert.ok(skin.includes("I['think'] ="), 'the hourglass (P7) is still there');
});

test('the temperaments in the browser: Fight rules names the temperament with its glyph, How to play\'s Tips page has the horrors\' tips (1400x1000 and 390x844)', async t => {
  let chromium = null, browser = null;
  try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) { t.skip('Playwright or Chromium not installed'); return; }
  try {
    for (const vp of [{ width: 1400, height: 1000 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport: vp });
      const errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
      const run = K.fightRun(17, { floor: 3 });
      run.aiTemperForce = null;
      Run.lockLineup(run);
      const tp = Run.aiTemper(run);
      await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
      await page.reload();
      await page.click('[data-act="continue"]');
      await page.keyboard.press('t');
      await page.waitForSelector('.rif-temper', { timeout: 5000 });
      assert.equal((await page.textContent('.rif-temper')).trim(), C.temperSay(tp.temper, tp.mirror));
      const bg = await page.$eval('.rif-temper .temper-glyph', el => getComputedStyle(el).backgroundImage);
      assert.ok(/^url\(/.test(bg), `the glyph is drawn: ${bg.slice(0, 30)}`);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(wide <= 1, `horizontal overflow ${wide}`);
      assert.deepEqual(errs, []);
      await page.close();
    }
  } finally { await browser.close(); }
});


test('named encounters have valid tactical preferences without changing their core hosts', () => {
  const names = new Set();
  for (const enc of C.ENCOUNTERS.concat(C.ELITES)) {
    assert.ok(!names.has(enc.name), enc.name);
    names.add(enc.name);
    assert.ok(C.TEMPERS[C.encounterTemper(enc.name)], enc.name);
    for (const x of [0, 0.4, 0.99]) {
      const host = C.enemyArmy(enc.act, C.ELITES.includes(enc) ? 'elite' : 'fight', enc, () => x, 16);
      assert.equal(host.banner, 1);
      const core = {};
      for (const role of enc.core.split(' ')) core[role] = (core[role] || 0) + 1;
      for (const [role, n] of Object.entries(core)) assert.ok(host[role] >= n, enc.name + ': ' + role);
    }
  }
  assert.equal(C.encounterTemper('unrecognized room'), null);
});

test('rare Unknown rooms are gated independently and cannot repeat or enter the ordinary fallback', () => {
  const run = Run.newRun({ seed: 31, start: 'kennel' });
  run.act = 4;
  run.pos = 'test-room';
  const ids = C.EVENTS.filter(e => e.rare).map(e => e.id);
  assert.equal(ids.length, 2);
  assert.ok(run.army.filter(u => u.type === 'runner' || u.type === 'seer').length >= 2);
  let hits = 0;
  for (let seed = 1; seed <= 3000; seed++) {
    run.rngState0 = seed;
    const before = run.rngState;
    const pool = Run.eventPool(run);
    assert.ok(pool.length);
    assert.equal(run.rngState, before);
    assert.deepEqual(Run.eventPool(run), pool);
    if (pool.some(e => e.rare)) { hits++; assert.ok(pool.every(e => e.rare)); }
  }
  assert.ok(hits >= 30 && hits <= 180, 'rare gate count: ' + hits);
  run.act = 2;
  assert.ok(Run.eventPool(run).every(e => !e.rare));
  run.act = 4;
  run.seenEvents = C.EVENTS.map(e => e.id);
  for (let seed = 1; seed <= 100; seed++) {
    run.rngState0 = seed;
    assert.ok(Run.eventPool(run).every(e => !e.rare));
  }
});

test('rare offers show their prices, charge once and award the advertised existing relic', () => {
  for (const [event, relic, silver, sanity] of [
    ['unclaimedDispatch', 'red_catalogue', 35, 8],
    ['commissionLedger', 'officers_wager', 50, 6],
  ]) {
    const run = Run.newRun({ seed: 5, start: 'kennel' });
    run.act = 4; run.screen = 'event'; run.pending = { id: event, outcome: null };
    run.silver = 100; run.sanity = 20;
    assert.ok(Run.eventOptions(run)[0].ok);
    assert.ok(Run.eventChoose(run, 0));
    assert.equal(run.silver, 100 - silver);
    assert.equal(run.sanity, 20 - sanity);
    assert.ok(run.relics.includes(relic));
    assert.equal(Run.eventChoose(run, 0), null);
    const other = Run.newRun({ seed: 5, start: 'kennel' });
    other.act = 4; other.pending = { id: event, outcome: null }; other.silver = 0; other.sanity = 3;
    assert.equal(Run.eventOptions(other)[0].ok, false);
    assert.equal(Run.eventChoose(other, 0), null);
    assert.ok(Run.eventChoose(other, 1));
    assert.equal(other.sanity, 7);
  }
});
