'use strict';
/* The Volume moves (docs/AI.md 3.5 and 7, tests 7, 15-17 and 22; TERRORS.md 10, P4; the owner, 1 Dec 2026: "their 'flag'
 * is always in the same spot"). The library of named layouts, its spread on every floor board, the horrors' memory
 * within a descent, the classic layout kept for the first fight of the first descent, the plan kept out of every view,
 * the roles' stay and the saves. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');
const { INFO } = Engine;

const BOARDS = Object.keys(Engine.BOARDS).filter(b => /^f\d[abc]$/.test(b));
// A horror army of a middle floor's size, two traps (a wall master's: two traps, every officer).
const ARMY = { warlord: 1, captain: 1, colonel: 1, major: 1, sapper: 2, runner: 2, seer: 1, assassin: 1, mine: 2, banner: 1 };
const gameOn = (bid, army) => Engine.createGame(Object.assign({}, Engine.BOARDS[bid], { armies: { player: Object.assign({}, ARMY), enemy: Object.assign({}, army || ARMY) } }));
const beside = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
const opts = (floor, skill, extra) => Object.assign({ layouts: C.HORROR_LAYOUTS, floor, skill }, extra || {});

test('15: 2,000 setups on every floor board: legal, lanes covered, the Volume spread (back row 55-80%, corners, no column above 25%, no square above 15%, a trap beside it 35-60%), every layout where its board allows it', () => {
  const N = 2000;
  for (const bid of BOARDS) {
    const floor = +bid[1], s = gameOn(bid);
    const lanes = AI.laneColumns(s), front = Engine.frontRow(s, 'enemy');
    const col = {}, sq = {}, tpls = {};
    let back = 0, corner = 0, trap = 0;
    for (let i = 0; i < N; i++) {
      const skill = Math.min(9, floor - 1 + (i % 3));
      const out = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i * 7 + 1), opts(floor, skill));
      const t = Engine.createGame(Object.assign({}, Engine.BOARDS[bid], { armies: { player: ARMY, enemy: ARMY } }));
      Engine.placeArmy(t, 'enemy', out.layout);   // legal: throws on a square outside the zone or a wrong count
      for (const c of lanes) assert.ok(out.layout.some(x => x.r === front && x.c === c), `${bid}: lane ${c} covered`);
      const v = out.layout.find(x => x.type === 'banner');
      if (v.r === 0) back++;
      if (v.r === 0 && (v.c === 0 || v.c === s.cols - 1)) corner++;
      col[v.c] = (col[v.c] || 0) + 1; sq[v.r + ',' + v.c] = (sq[v.r + ',' + v.c] || 0) + 1;
      if (out.layout.some(x => x.type === 'mine' && beside(x, v))) trap++;
      tpls[out.tpl] = (tpls[out.tpl] || 0) + 1;
      if (out.tpl === 'buried') assert.ok(floor >= 4, `${bid}: Buried only from Floor IV`);
      if (skill === 0) assert.ok(['keep', 'corner', 'lake'].indexOf(out.tpl) >= 0, `${bid}: skill 0 draws only Keep, Corner and Lake shadow`);
      if (out.tpl === 'open') assert.ok(!out.layout.some(x => x.type === 'mine' && beside(x, v)), `${bid}: Open guard has no trap beside its Volume`);
      if (out.tpl === 'lake') assert.equal(v.r, front, `${bid}: a Lake shadow Volume stands in the front row`);
    }
    const pct = x => x / N;
    assert.ok(pct(back) >= 0.55 && pct(back) <= 0.80, `${bid}: back row ${pct(back)}`);
    assert.ok(pct(corner) >= 0.10, `${bid}: corners ${pct(corner)}`);
    assert.ok(Math.max(...Object.values(col)) / N <= 0.25, `${bid}: largest column ${Math.max(...Object.values(col)) / N}`);
    assert.ok(Math.max(...Object.values(sq)) / N <= 0.15, `${bid}: largest square ${Math.max(...Object.values(sq)) / N}`);
    assert.ok(pct(trap) >= 0.35 && pct(trap) <= 0.60, `${bid}: a trap beside the Volume ${pct(trap)}`);
    for (const tpl of Object.keys(C.HORROR_LAYOUTS)) {
      if (tpl === 'buried' && floor < 4) continue;
      assert.ok(tpls[tpl] > 0, `${bid}: ${tpl} appears`);
    }
  }
});

test('15b: wall masters wall (Buried, a Corner with both neighbours trapped, a Lake shadow with its trap), legally; the same stream gives the same layout', () => {
  for (const bid of BOARDS) {
    const floor = +bid[1], s = gameOn(bid);
    for (let i = 0; i < 300; i++) {
      const o = opts(floor, floor + 1, { wall: true });
      const out = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i + 5), o);
      assert.ok(['buried', 'corner', 'lake'].indexOf(out.tpl) >= 0, `${bid}: a wall layout (${out.tpl})`);
      Engine.placeArmy(gameOn(bid), 'enemy', out.layout);
      const v = out.layout.find(x => x.type === 'banner');
      const traps = out.layout.filter(x => x.type === 'mine' && beside(x, v)).length;
      const room = Engine.DIRS.filter(([dr, dc]) => Engine.inZone(s, 'enemy', v.r + dr, v.c + dc)).length;
      if (out.tpl === 'corner') assert.equal(traps, Math.min(2, room), `${bid}: both of the corner's neighbours trapped`);
      else assert.ok(traps >= 1, `${bid}: ${out.tpl} has its trap`);
      assert.deepEqual(AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i + 5), o), out, 'the same stream, the same layout');
    }
  }
  // Three traps: one goes to a decoy nest.
  const s = gameOn('f4a', Object.assign({}, ARMY, { mine: 3 }));
  let nested = 0;
  for (let i = 0; i < 100; i++) {
    const out = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i + 9), opts(4, 6, { wall: true }));
    if (out.plan.nests.length) nested++;
  }
  assert.ok(nested >= 90, `a wall master's third trap goes to a decoy nest (${nested} of 100)`);
});

test('15c: the roles: one Volume, sentinels beside it or a nest by skill (never the 7, never a trap), a still decoy in every nest, one kept moth from skill 1', () => {
  for (const bid of BOARDS) {
    const floor = +bid[1], s = gameOn(bid);
    for (let i = 0; i < 200; i++) {
      const skill = i % 6;
      const out = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i * 3 + 2), opts(floor, skill));
      const g = gameOn(bid);
      Engine.placeArmy(g, 'enemy', out.layout);
      const plan = AI.planOf(g, 'enemy', out);
      const byId = id => g.pieces.find(p => p.id === id);
      assert.equal(byId(plan.volume).type, 'banner');
      const ids = Object.keys(plan.roles);
      const sent = ids.filter(id => plan.roles[id] === 'sentinel').map(byId);
      assert.ok(sent.length <= (skill >= 4 ? 3 : skill >= 1 ? 2 : 1), `${bid}: no more sentinels than the skill's (${sent.length})`);
      const centres = [byId(plan.volume)].concat(plan.nests);
      const could = g.pieces.some(p => p.owner === 'enemy' && INFO[p.type].mover && p.type !== 'warlord' && !plan.roles[p.id] && centres.some(c => beside(c, p)));
      if (could || sent.length) assert.ok(sent.length >= 1, `${bid}: at least one sentinel where a piece stands beside the Volume or a nest`);
      for (const p of sent) {
        assert.ok(INFO[p.type].mover && p.type !== 'warlord', `${bid}: a sentinel is a mover and not the 7 (${p.type})`);
        assert.ok(centres.some(c => beside(c, p)), `${bid}: a sentinel stands beside the Volume or a nest`);
      }
      for (const id of ids.filter(id => plan.roles[id] === 'decoy')) {
        const p = byId(id);
        assert.ok(['assassin', 'martyr', 'runner', 'seer', 'sapper'].indexOf(p.type) >= 0, 'a decoy is a 1, a 2 or a 3');
        assert.ok(plan.nests.some(n => n.r === p.r && n.c === p.c), 'a decoy stands in its nest');
      }
      const kept = ids.filter(id => plan.roles[id] === 'reserve');
      const free2 = g.pieces.some(p => p.owner === 'enemy' && p.type === 'runner' && !plan.roles[p.id]);
      assert.equal(kept.length, skill >= 1 && (free2 || kept.length) ? 1 : 0, 'one kept moth from skill 1, where a moth has no other role');
      if (kept.length) assert.equal(byId(kept[0]).type, 'runner');
      for (const id of ids) assert.equal(byId(id).owner, 'enemy');
    }
  }
});

test('16: memory: over 200 two-fight sequences the second Volume shares the first\'s column at most 15% of the time, and the layout repeats less', () => {
  let same = 0, sameTpl = 0, sameTplFree = 0;
  for (let i = 0; i < 200; i++) {
    const bid = BOARDS[i % BOARDS.length], floor = +bid[1], s = gameOn(bid);
    const skill = Math.min(9, floor - 1 + (i % 3));
    const a = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i * 11 + 3), opts(floor, skill));
    const memo = { v: 1, vols: [{ floor, board: bid, tpl: a.tpl, r: a.plan.vol.r, c: a.plan.vol.c }], lull: [] };
    const bid2 = BOARDS[(i * 7 + 1) % BOARDS.length], s2 = gameOn(bid2);
    const b = AI.chooseHorrorSetup(s2, 'enemy', Engine.makeRng(i * 13 + 5), opts(+bid2[1], skill, { memo }));
    const c = AI.chooseHorrorSetup(s2, 'enemy', Engine.makeRng(i * 13 + 5), opts(+bid2[1], skill));
    if (b.plan.vol.c === a.plan.vol.c) same++;
    if (b.tpl === a.tpl) sameTpl++;
    if (c.tpl === a.tpl) sameTplFree++;
  }
  assert.ok(same / 200 <= 0.15, `same column in consecutive fights: ${same / 200}`);
  assert.ok(sameTpl < sameTplFree, `the last layout is drawn less often (${sameTpl} against ${sameTplFree} without memory)`);
});

test('16b: through a descent: each fight\'s Volume is remembered (layout and square, the last four), and the memory is kept in a save', () => {
  const run = K.fightRun(41, { floor: 2 });
  Run.lockLineup(run);
  const g = run.fight.game, vol = g.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
  assert.equal(run.aiMemo.v, 1);
  assert.deepEqual(run.aiMemo.vols.map(v => [v.r, v.c, v.board, v.floor]), [[vol.r, vol.c, run.fight.board, 2]]);
  assert.ok(C.HORROR_LAYOUTS[run.aiMemo.vols[0].tpl]);
  assert.equal(g.aiPlan.volume, vol.id);
  for (let i = 0; i < 6; i++) run.aiMemo.vols.push({ floor: 2, board: 'f2a', tpl: 'keep', r: 0, c: i });
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(back.aiMemo.vols.length, 4, 'the last four');
  assert.deepEqual(back.fight.game.aiPlan, g.aiPlan, 'the plan survives a save');
});

test('17: { classic: true } (and the bot\'s --horrors legacy) reproduces chooseSetup exactly', () => {
  for (const bid of BOARDS.concat(['large'])) {
    const s = gameOn(bid);
    for (let i = 0; i < 40; i++) {
      const o = { spreadTraps: i % 2 === 0, avoid: i % 3 === 0 ? AI.eyeAvoid(s, 'enemy') : null, wall: i % 5 === 0 };
      const want = AI.chooseSetup(s, 'enemy', Engine.makeRng(i + 1), o);
      const got = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i + 1), Object.assign({ classic: true, layouts: C.HORROR_LAYOUTS, floor: 3, skill: 2 }, o));
      assert.deepEqual(got.layout, want);
      assert.equal(got.plan, null);
    }
  }
  const run = K.fightRun(77, { floor: 3 });
  run.aiLegacy = true;
  Run.lockLineup(run);
  assert.equal(run.fight.game.aiPlan, undefined, 'the legacy horrors keep no plan');
});

test('7: the plan is the horrors\' own: only their ids, in no view, and a fight\'s setup cannot read your layout', () => {
  for (let k = 0; k < 30; k++) {
    const run = K.fightRun(600 + k, { floor: 1 + (k % 6), start: K.STARTS[k % K.STARTS.length], kind: k % 4 === 3 ? 'boss' : 'fight' });
    K.begin(run);
    const g = run.fight.game, plan = g.aiPlan;
    assert.ok(plan && plan.roles, 'a plan');
    for (const id of Object.keys(plan.roles).concat([plan.volume])) assert.equal(g.pieces.find(p => p.id === id).owner, 'enemy', 'only the horrors\' ids');
    for (const side of ['player', 'enemy']) {
      const v = Engine.viewFor(g, side);
      assert.equal(v.aiPlan, undefined, side + '\'s view has no plan');
      assert.ok(JSON.stringify(v).indexOf('sentinel') < 0 && JSON.stringify(v).indexOf('"decoy"') < 0, side + '\'s view names no role');
    }
  }
  // The horrors are placed before your pieces: a different army of yours of the same public counts gives the same setup.
  const s1 = gameOn('f3a'), s2 = gameOn('f3a');
  Engine.placeArmy(s2, 'player', AI.chooseSetup(s2, 'player', Engine.makeRng(9)));
  for (let i = 0; i < 50; i++) {
    const o = opts(3, 3, { opp: Object.assign({}, ARMY) });
    assert.deepEqual(AI.chooseHorrorSetup(s2, 'enemy', Engine.makeRng(i), o), AI.chooseHorrorSetup(s1, 'enemy', Engine.makeRng(i), o));
  }
});

test('the player\'s default lineup and Shuffle use the library, except the very first fight of the first descent (classic)', () => {
  // The first fight of the first descent: the Volume on the back row with a trap beside it, as chooseSetup lays it.
  const classicLike = run => {
    const g = run.fight.game, f = run.fight;
    const units = Run.unitsOf ? null : null;
    void units;
    const v = g.pieces.find(p => p.owner === 'player' && p.type === 'banner');
    return { v, f };
  };
  let firstBack = 0, laterOff = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const run = Run.newRun({ seed, start: 'grandarmy', first: true });
    assert.equal(run.firstDescent, true);
    run.map.rows[0][0].kind = 'fight';
    Run.enterNode(run, run.map.rows[0][0].id);
    Run.lockLineup(run);
    const { v } = classicLike(run);
    if (v.r === Engine.backRow(run.fight.game, 'player')) firstBack++;
    // Shuffle in that first fight stays classic.
    for (let n = 0; n < 3; n++) { Run.reshuffle(run); const w = run.fight.game.pieces.find(p => p.owner === 'player' && p.type === 'banner'); assert.equal(w.r, Engine.backRow(run.fight.game, 'player'), 'Shuffle keeps the classic Volume on the back row'); }
    const later = Run.newRun({ seed, start: 'grandarmy', first: true });
    later.stats.fights = 1;
    later.map.rows[0][0].kind = 'fight';
    Run.enterNode(later, later.map.rows[0][0].id);
    Run.lockLineup(later);
    for (let n = 0; n < 4; n++) { const w = later.fight.game.pieces.find(p => p.owner === 'player' && p.type === 'banner'); if (w.r !== Engine.backRow(later.fight.game, 'player')) laterOff++; Run.reshuffle(later); }
  }
  assert.equal(firstBack, 40, 'the first fight keeps the Volume on the back row');
  assert.ok(laterOff > 0, `after it, the library may set your Volume off the back row (${laterOff} of 160)`);
  // A descent that is not the first uses the library from its first fight.
  const g = gameOn('d1c');
  const run = { mode: 'run', act: 1, firstDescent: false, stats: { fights: 0 } };
  const tpls = new Set();
  for (let i = 0; i < 200; i++) { const L = Run.playerSetup(run, g, Engine.makeRng(i + 1)); const v = L.find(x => x.type === 'banner'); tpls.add(v.r === g.rows - 1 ? (v.c === 0 || v.c === g.cols - 1 ? 'corner' : 'back') : 'front'); }
  assert.deepEqual([...tpls].sort(), ['back', 'corner', 'front']);
});

test('the stay: a sentinel or a decoy that has not moved pays for moving while nothing of yours is near, and not once a mover of yours is within two squares', () => {
  let checked = 0, quiet = 0, near = 0;
  for (let k = 0; k < 40 && checked < 30; k++) {
    const run = K.fightRun(900 + k, { floor: 2 + (k % 4) });
    K.begin(run);
    const g = run.fight.game, plan = g.aiPlan;
    const view = Engine.viewFor(g, 'enemy');
    const P = Run.aiProfile(run);
    const scored = AI.scoreMoves(view, { rng: Engine.makeRng(1), profile: P, plan, noise: false });
    const phase = AI.situation(view, AI.beliefs(view), P);
    for (const x of scored) {
      const role = plan.roles[x.m.pieceId];
      if (role !== 'sentinel' && role !== 'decoy') continue;
      const p = view.pieces.find(q => q.id === x.m.pieceId);
      const threat = view.pieces.some(q => q.owner === 'player' && q.alive && Math.abs(q.r - p.r) + Math.abs(q.c - p.c) <= AI.STAY.near);
      if (phase.phase === 'hunting') assert.ok(!x.info.stay, 'hunting releases the sentinel even before contact');
      else if (threat) { near++; assert.ok(!x.info.stay, 'no stay with a piece of yours near'); }
      else { quiet++; assert.equal(x.info.stay, -(role === 'decoy' ? AI.STAY.decoy : AI.STAY.sentinel)); }
      checked++;
    }
    // Without a plan, no move carries a stay.
    for (const x of AI.scoreMoves(view, { rng: Engine.makeRng(1), profile: P, noise: false })) assert.ok(!x.info || !x.info.stay);
  }
  assert.ok(quiet > 0, 'some role moves were priced');
  void near;
});

test('22: saves: a mid-fight save without a plan resumes and plays; a garbage memory or plan is dropped; a plan keeps only the horrors\' own pieces', () => {
  const run = K.fightRun(1234, { floor: 3 });
  K.begin(run);
  for (let i = 0; i < 6 && run.fight.game.phase === 'battle'; i++) {
    if (run.fight.game.turn === 'player') { const m = K.REF.chooseMove(Engine.viewFor(run.fight.game, 'player'), { rng: Engine.makeRng(i + 1) }); Run.playerMove(run, m); }
    else Run.enemyMove(run);
  }
  const noPlan = JSON.parse(JSON.stringify(run));
  delete noPlan.fight.game.aiPlan;
  Run.sanitize(noPlan);
  for (let i = 0; i < 10 && noPlan.fight.game.phase === 'battle'; i++) {
    if (noPlan.fight.game.turn === 'player') { const m = K.REF.chooseMove(Engine.viewFor(noPlan.fight.game, 'player'), { rng: Engine.makeRng(i + 7) }); Run.playerMove(noPlan, m); }
    else assert.ok(Run.enemyMove(noPlan), 'the horrors move with no plan');
  }
  for (const bad of [null, 5, 'x', { v: 2, vols: [], lull: [] }, { v: 1, vols: 'no', lull: [] }, { v: 1 }]) {
    const r = JSON.parse(JSON.stringify(run)); r.aiMemo = bad;
    Run.sanitize(r);
    assert.equal(r.aiMemo, undefined, 'a garbage memory is dropped: ' + JSON.stringify(bad));
  }
  const r = JSON.parse(JSON.stringify(run));
  r.aiMemo.vols.push({ floor: 1, board: 'f1a', tpl: 'nonsense', r: 0, c: 1 }, { r: 'a' });
  Run.sanitize(r);
  assert.ok(r.aiMemo.vols.every(v => C.HORROR_LAYOUTS[v.tpl]), 'a remembered Volume of an unknown layout goes');
  for (const bad of [null, 7, { roles: [] }, { roles: 'x' }]) {
    const q = JSON.parse(JSON.stringify(run)); q.fight.game.aiPlan = bad;
    Run.sanitize(q);
    assert.equal(q.fight.game.aiPlan, undefined, 'a garbage plan is dropped');
  }
  const q = JSON.parse(JSON.stringify(run));
  const pid = q.fight.game.pieces.find(p => p.owner === 'player').id;
  q.fight.game.aiPlan.roles[pid] = 'sentinel';
  q.fight.game.aiPlan.roles.e99 = 'decoy';
  Run.sanitize(q);
  assert.equal(q.fight.game.aiPlan.roles[pid], undefined, 'never a player id');
  assert.equal(q.fight.game.aiPlan.roles.e99, undefined);
  assert.deepEqual(q.fight.game.aiPlan.roles, run.fight.game.aiPlan.roles);
});

test('the horrors remember where your Volume was seen by their view only', () => {
  for (let seed = 1; seed < 40; seed++) {
    const run = K.fightRun(seed, { floor: 1 });
    K.begin(run);
    const g = run.fight.game;
    K.playRef(run, 400, null, seed);
    if (g.phase === 'battle') continue;
    const v = Engine.viewFor(g, 'enemy');
    const shown = v.pieces.find(p => p.owner === 'player' && p.type === 'banner' && (p.revealed || !p.alive));
    Run.endFight(run);
    const lull = (run.aiMemo && run.aiMemo.lull) || [];
    if (shown) assert.deepEqual(lull[lull.length - 1], { board: run.fight ? run.fight.board : lull[lull.length - 1].board, r: shown.r, c: shown.c });
    else assert.equal(lull.length, 0, 'nothing remembered that their view did not show');
  }
});

test('the public answers: your moths raise Buried and Corner, no 3s raise Twin nests, the Dig\'s tunnels lower the Lake shadow', () => {
  const s = gameOn('f4b');
  const count = (o, tpl) => { let n = 0; for (let i = 0; i < 1500; i++) if (AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i + 1), opts(4, 4, o)).tpl === tpl) n++; return n; };
  const base = Object.assign({}, ARMY, { runner: 1, sapper: 1 });
  assert.ok(count({ opp: Object.assign({}, base, { runner: 4 }) }, 'corner') > count({ opp: base }, 'corner'), 'moths raise Corner');
  assert.ok(count({ opp: Object.assign({}, base, { sapper: 0 }) }, 'twin') > count({ opp: base }, 'twin'), 'no 3s raise Twin nests');
  assert.ok(count({ opp: base, oppMods: { tunnel: true } }, 'lake') < count({ opp: base }, 'lake'), 'the Dig lowers the Lake shadow');
});
