'use strict';
/* The horrors defend their Volume (docs/AI.md section 0, the Volume's shield and the Volume's defence; 8 Dec 2026).
 * The shield: under two actions a turn the horrors' setup leaves no raid on the first turn, legal, the Cleared Aisle's
 * traps kept off the front row, and the player's default setup (drawn by the same planner) left as it was. The defence:
 * a hidden piece of theirs that can reach a square striking the Volume is answered by a guard, from skill 1, and not
 * under the classic rules nor at skill 0. */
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

/* ---------- The defence in play ---------- */
const piece = (id, owner, type, r, c) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false,
  movedFar: false, far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
function setup(player, enemy, combat) {
  const P = Engine.PRESETS.skirmish;
  const s = Engine.createGame(Object.assign({}, P, { presetId: P.id, armies: { player: P.army, enemy: P.army }, combat: combat || {}, seed: 7 }));
  s.pieces = [];
  player.forEach(([type, r, c], i) => s.pieces.push(piece('p' + i, 'player', type, r, c)));
  enemy.forEach(([type, r, c], i) => s.pieces.push(piece('e' + i, 'enemy', type, r, c)));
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
