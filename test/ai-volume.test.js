'use strict';
/* The horrors defend their Volume (docs/AI.md section 0, the Volume's shield and the Volume's defence; 8 Dec 2026).
 * The shield: under two actions a turn the horrors' setup leaves no raid on the first turn, legal, the Cleared Aisle's
 * traps kept off the front row, and the player's default setup (drawn by the same planner) left as it was. The defence:
 * a hidden piece of theirs that can reach a square striking the Volume is answered by a guard, from skill 1, and not
 * under the classic rules nor at skill 0. The keeper: the one piece that beats a shown raider comes home in time. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
require('../js/run.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');

const BOARDS = Object.keys(Engine.BOARDS).filter(b => /^f\d[abc]$/.test(b));
// A nine-piece army: on a 7×7 board its two rows keep five holes, where a raid can find a way.
const ARMY = { warlord: 1, captain: 1, sapper: 1, runner: 2, seer: 1, assassin: 1, mine: 1, banner: 1 };
const gameOn = (bid, combat) => Engine.createGame(Object.assign({}, Engine.BOARDS[bid], {
  armies: { player: Object.assign({}, ARMY), enemy: Object.assign({}, ARMY) }, combat: combat || {} }));
const raids = (s, side, layout) => AI.volumeRaids(s, side, layout, AI.SHIELD.moves).n;

test('the shield: with two actions a turn no first-turn raid takes the horrors\' Volume, the layouts legal, the player\'s default setup untouched', () => {
  let raw = 0, n = 0;
  for (const bid of BOARDS) {
    const floor = +bid[1], s = gameOn(bid, { coord: 1 });
    for (let i = 0; i < 20; i++) {
      const o = { layouts: C.HORROR_LAYOUTS, floor, skill: floor + 1 };
      const out = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i + 1), o);
      const t = gameOn(bid, { coord: 1 });
      Engine.placeArmy(t, 'enemy', out.layout);   // legal: throws on a square outside the zone or a wrong count
      assert.equal(raids(s, 'enemy', out.layout), 0, `${bid} seed ${i + 1}`);
      if (raids(s, 'enemy', AI.horrorSetup0(s, 'enemy', Engine.makeRng(i + 1), o).layout) > 0) raw++;
      assert.deepEqual(AI.chooseHorrorSetup(s, 'player', Engine.makeRng(i + 1), o), AI.horrorSetup0(s, 'player', Engine.makeRng(i + 1), o));
      n++;
    }
  }
  // The unshielded planner leaves a raid in about one setup in eleven (33 of 360 when measured).
  assert.ok(raw >= n / 20, `raids without the shield: ${raw} of ${n}`);
});

test('the shield keeps the Cleared Aisle: no trap of the horrors\' moved onto a front row the other side cleared', () => {
  for (const bid of BOARDS) {
    const floor = +bid[1], s = gameOn(bid, { coord: 1 }), front = Engine.frontRow(s, 'enemy');
    for (let i = 0; i < 10; i++) {
      const out = AI.chooseHorrorSetup(s, 'enemy', Engine.makeRng(i + 31), { layouts: C.HORROR_LAYOUTS, floor, skill: floor + 1, clearFront: true });
      assert.ok(!out.layout.some(x => x.type === 'mine' && x.r === front), `${bid} seed ${i + 31}`);
    }
  }
});

// A raider that ends your first turn where it strikes the horrors' Volume takes it on your second unless a piece of
// theirs strikes it first (9 Dec 2026). Board f2b, water at (2,2) and (3,2): your runner runs column 1 to (0,1), then
// beats their 1 at (0,2), beside their Volume at (0,3), its two moves spent (the first-turn raid alone never sees it).
// With a trap at (1,2) nothing of theirs strikes it there; with their 3 at (1,2), which beats a runner, it is answered.
test('the shield counts a raider left where it strikes the Volume that nothing of theirs strikes first', () => {
  const s = gameOn('f2b', { coord: 1 });
  const lay = (at12, at07) => [['banner', 0, 3], ['captain', 1, 3], ['warlord', 0, 4], ['assassin', 0, 2], [at12, 1, 2], ['seer', 0, 0],
    ['runner', 1, 6], ['runner', 1, 7], [at07, 0, 7]].map(([type, r, c]) => ({ type, r, c }));
  const open = AI.volumeRaids(s, 'enemy', lay('mine', 'sapper'), AI.SHIELD.moves);
  assert.ok(open.n > 0, 'unanswered');
  assert.deepEqual(open.entries, [0 * s.cols + 2]);
  assert.equal(raids(s, 'enemy', lay('sapper', 'mine')), 0, 'their 3 beside (0,2) answers it');
});

/* ---------- The defence in play ---------- */
const piece = (id, owner, type, r, c, x) => Object.assign({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false,
  movedFar: false, far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] }, x || {});
function setup(player, enemy, combat) {
  const P = Engine.PRESETS.skirmish;
  const s = Engine.createGame(Object.assign({}, P, { presetId: P.id, armies: { player: P.army, enemy: P.army }, combat: combat || {}, seed: 7 }));
  s.pieces = [];
  player.forEach(([type, r, c, x], i) => s.pieces.push(piece('p' + i, 'player', type, r, c, x)));
  enemy.forEach(([type, r, c, x], i) => s.pieces.push(piece('e' + i, 'enemy', type, r, c, x)));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.notes = Engine.startBattle(s);
  return s;
}
// The horrors' Volume in the corner (0,0), a trap at (0,1): its one open side is (1,0). A hidden piece of yours that has
// moved stands at (3,0), two squares below it (the lakes at (2,1) and (3,1) wall it from the middle).
const P = [['banner', 5, 5], ['mine', 5, 4], ['warlord', 5, 3], ['captain', 4, 3], ['assassin', 4, 5], ['runner', 3, 0], ['sapper', 5, 2]];
const E = [['banner', 0, 0], ['mine', 0, 1], ['sapper', 0, 3], ['captain', 1, 2], ['runner', 1, 5], ['warlord', 0, 5], ['assassin', 1, 4]];
function scored(combat, skill) {
  const s = setup(P, E, combat);
  s.turn = 'enemy';
  const raider = s.pieces.find(p => p.owner === 'player' && p.r === 3 && p.c === 0);
  raider.moved = true; raider.lastFrom = [4, 0];
  const v = Engine.viewFor(s, 'enemy');
  const sc = AI.scoreMoves(v, { profile: C.aiProfileOf(skill, 'fight'), noise: false }).sort((a, b) => b.s - a.s);
  return sc.map(x => ({ x, p: v.pieces.find(q => q.id === x.m.pieceId) }));
}

test('the defence: a hidden piece that can reach the Volume\'s open side is answered by a guard beside it, from skill 1', () => {
  for (const skill of [1, 3]) {
    const sc = scored({ coord: 1 }, skill);
    const best = sc[0];
    // The captain steps beside the open side, where it beats what arrives there.
    assert.equal(best.p.type, 'captain', `skill ${skill}: ${JSON.stringify(best.x.m)}`);
    assert.deepEqual([best.x.m.r, best.x.m.c], [1, 1]);
    assert.ok(best.x.info.lethal > 0, JSON.stringify(best.x.info));
    // Walking the captain away from it leaves the Volume to the raid: no move away is worth the guard.
    const away = sc.find(y => y.p.type === 'captain' && y.x.m.r === 2 && y.x.m.c === 2);
    assert.ok(!away || !(away.x.info.lethal > 0));
  }
});

test('the defence is a combat rule of the guard layer: none under the classic rules, none at skill 0', () => {
  for (const skill of [1, 3]) assert.ok(scored({}, skill).every(y => !y.x.info.lethal), `classic, skill ${skill}`);
  assert.ok(scored({ coord: 1 }, 0).every(y => !y.x.info.lethal), 'skill 0');
});

/* ---------- The keeper ---------- */
// The horrors' Volume in the corner (0,0), a trap at (0,1): the one way in is (1,0). Your 7, shown, at (3,2) walks there
// in four turns; their 1, the one piece that beats it, stands at (0,4), four turns from standing beside the way in: a
// turn late. With the keeper off (VGUARD.keep 0) the same scorer runs, so the difference is the keeper's alone.
const KP = x => [['banner', 5, 5], ['mine', 5, 4], ['warlord', 3, 2, x], ['captain', 4, 3], ['assassin', 4, 5], ['runner', 5, 0], ['sapper', 5, 2]];
const KE = [['banner', 0, 0], ['mine', 0, 1], ['assassin', 0, 4], ['captain', 1, 3], ['runner', 1, 5]];
const SHOWN = { revealed: true, seen: 'fight', moved: true, steps: 3 };
function keepScores(x, combat, skill, keep) {
  const was = AI.VGUARD.keep;
  AI.VGUARD.keep = keep;
  try {
    const s = setup(KP(x), KE, combat);
    s.turn = 'enemy';
    const v = Engine.viewFor(s, 'enemy');
    const sc = AI.scoreMoves(v, { profile: C.aiProfileOf(skill, 'fight'), noise: false });
    const at = (r, c) => sc.find(y => y.m.pieceId === 'e2' && y.m.r === r && y.m.c === c);
    return { home: at(0, 3).s, away: at(0, 5) && at(0, 5).s };
  } finally { AI.VGUARD.keep = was; }
}

test('the keeper: against your shown 7 walking to their Volume, their 1 comes home in time, and pays for walking away', () => {
  for (const skill of [1, 3]) {
    const on = keepScores(SHOWN, { coord: 1 }, skill, AI.VGUARD.keep), off = keepScores(SHOWN, { coord: 1 }, skill, 0);
    assert.ok(on.home > off.home + 0.05, `skill ${skill}, the step home: ${on.home} vs ${off.home}`);
    assert.ok(on.away < off.away - 0.05, `skill ${skill}, the step away: ${on.away} vs ${off.away}`);
  }
  // Your 7 hidden (a piece that has moved, its kind unknown): nothing for the keeper.
  const hid = { moved: true, steps: 3 };
  const a = keepScores(hid, { coord: 1 }, 1, AI.VGUARD.keep), b = keepScores(hid, { coord: 1 }, 1, 0);
  assert.ok(Math.abs(a.home - b.home) < 1e-9 && Math.abs(a.away - b.away) < 1e-9, JSON.stringify([a, b]));
  // Under the classic rules: none.
  const c = keepScores(SHOWN, {}, 1, AI.VGUARD.keep), d = keepScores(SHOWN, {}, 1, 0);
  assert.ok(Math.abs(c.home - d.home) < 1e-9 && Math.abs(c.away - d.away) < 1e-9, JSON.stringify([c, d]));
});

// The Volume in the corner (0,0) with both sides open, (1,0) and (0,1). Your 7, shown, at (2,2) reaches either in three
// turns. Their 1 at (0,3) answers (0,1) at once, (1,0) a turn late: a step to (0,2) or (1,3) answers both.
const WP = [['banner', 5, 5], ['mine', 5, 4], ['warlord', 2, 2, SHOWN], ['captain', 4, 3], ['runner', 5, 0], ['sapper', 5, 2]];
const WE = [['banner', 0, 0], ['assassin', 0, 3], ['runner', 1, 5], ['sapper', 0, 5]];
// Your 7, shown, already beside their Volume at (1,0); their 1 at (0,4), four turns from standing beside it.
const CP = [['banner', 5, 5], ['mine', 5, 4], ['warlord', 1, 0, SHOWN], ['captain', 4, 3], ['runner', 5, 0], ['sapper', 5, 2]];
const CE = [['banner', 0, 0], ['assassin', 0, 4], ['runner', 1, 5], ['sapper', 1, 3]];
function wayScores(P0, E0, keep, to) {
  const was = AI.VGUARD.keep;
  AI.VGUARD.keep = keep;
  try {
    const s = setup(P0, E0, { coord: 1 });
    s.turn = 'enemy';
    const v = Engine.viewFor(s, 'enemy');
    const sc = AI.scoreMoves(v, { profile: C.aiProfileOf(1, 'fight'), noise: false });
    const out = {};
    for (const [k, r, c] of to) { const y = sc.find(x => x.m.pieceId === 'e1' && x.m.r === r && x.m.c === c); out[k] = y && y.s; }
    return out;
  } finally { AI.VGUARD.keep = was; }
}

test('the keeper reads each way in: a raider takes the way answered latest, so a step that answers both counts', () => {
  const to = [['both', 0, 2], ['both2', 1, 3], ['away', 0, 4]];
  const on = wayScores(WP, WE, AI.VGUARD.keep, to), off = wayScores(WP, WE, 0, to);
  assert.ok(on.both > off.both + 0.05, `the step to (0,2): ${on.both} vs ${off.both}`);
  assert.ok(on.both2 > off.both2 + 0.05, `the step to (1,3): ${on.both2} vs ${off.both2}`);
  assert.ok(on.away < off.away - 0.05, `the step away: ${on.away} vs ${off.away}`);
});

test('the keeper chases a known raider already beside the Volume: their 1 walks to your 7', () => {
  const to = [['near', 0, 3], ['near2', 1, 4], ['away', 0, 5]];
  const on = wayScores(CP, CE, AI.VGUARD.keep, to), off = wayScores(CP, CE, 0, to);
  assert.ok(on.near - off.near > on.away - off.away + 0.05, JSON.stringify([on, off]));
  assert.ok(on.near2 - off.near2 > on.away - off.away + 0.05, JSON.stringify([on, off]));
});

// Their Volume in the corner (0,5), their trap at (1,4), water at (2,4) and (3,4): your 1, shown, stands beside it at
// (0,4). Their major at (1,5), beside the Volume too, is walled off from your 1 by its own Volume and trap (a long walk
// round the water); their 1 at (2,2) is three turns from it. Neither the Volume nor a trap is a square a defender can
// stand on, so their 1 is the answer that must come.
const LP = [['banner', 5, 0], ['assassin', 0, 4, SHOWN], ['runner', 5, 5], ['sapper', 5, 2]];
const LE = [['banner', 0, 5], ['mine', 1, 4], ['major', 1, 5], ['assassin', 2, 2]];
test('the keeper never counts a defender standing on its own Volume or trap: their 1 comes for your 1 behind the wall', () => {
  const was = AI.VGUARD.keep;
  const at = keep => {
    AI.VGUARD.keep = keep;
    try {
      const s = setup(LP, LE, { coord: 1 });
      s.turn = 'enemy';
      const v = Engine.viewFor(s, 'enemy');
      const sc = AI.scoreMoves(v, { profile: C.aiProfileOf(1, 'fight'), noise: false });
      const y = (r, c) => { const x = sc.find(z => z.m.pieceId === 'e3' && z.m.r === r && z.m.c === c && !z.m.attack); return x && x.s; };
      return { up: y(1, 2), right: y(2, 3), away: y(3, 2) };
    } finally { AI.VGUARD.keep = was; }
  };
  const on = at(was), off = at(0);
  assert.ok(on.up - off.up > on.away - off.away + 0.05, JSON.stringify([on, off]));
  assert.ok(on.right - off.right > on.away - off.away + 0.05, JSON.stringify([on, off]));
});

/* ---------- Two moves of one piece under two actions a turn ---------- */
// Their Volume in the corner (0,0), their trap at (0,1): the one way in is (1,0), where their 3 stands. Your 4, shown,
// stands two squares below at (3,0) (the lakes at (2,1) and (3,1) wall the column). With a Forward! left, a piece of
// yours steps first, your 4 makes the extra move to (2,0), then the turn's second action beats their 3 on (1,0), and
// the Volume falls next turn: their 6 at (1,2) must stand beside (1,0) now, at (1,1), to answer it there. With no
// Forward! left your 4 needs two turns, and their 6 is in time from where it stands.
const FP = [['banner', 5, 5], ['mine', 5, 4], ['major', 3, 0, SHOWN], ['captain', 4, 3], ['runner', 5, 0], ['sapper', 5, 2], ['assassin', 4, 5]];
const FE = [['banner', 0, 0], ['mine', 0, 1], ['sapper', 1, 0], ['captain', 1, 2], ['runner', 1, 5], ['warlord', 0, 5]];
function fwdScores(forward) {
  const s = setup(FP, FE, { coord: 1 });
  if (forward) { s.mods.player.forward = 1; s.uses.player.forward = 1; }
  s.turn = 'enemy';
  const v = Engine.viewFor(s, 'enemy');
  const sc = AI.scoreMoves(v, { profile: C.aiProfileOf(1, 'fight'), noise: false });
  const at = (r, c) => { const y = sc.find(x => x.m.pieceId === 'e3' && x.m.r === r && x.m.c === c && !x.m.attack); return y && y.s; };
  return { guard: at(1, 1), away: at(1, 3) };
}
test('a Forward! left lets one piece move twice under two actions a turn: their 6 stands beside the way in before your 4 strikes', () => {
  const fw = fwdScores(true), no = fwdScores(false);
  assert.ok(fw.guard - fw.away > no.guard - no.away + 0.5, JSON.stringify({ fw, no }));
  assert.ok(fw.guard > fw.away, JSON.stringify(fw));
});
