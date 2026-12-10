'use strict';
/* Roguelike pass 6, the reveals stage (docs/ROGUELIKE.md 5, 2, 3 and 7): The Pilot’s Sounding Lead (Survey, key Y: a count
 * of traps over each of the other side's rows), the Runner’s Field Notes (picks at placement, key U: a rank-4 comparison as the
 * fight starts), the Missing Courier’s Dispatch (a runner that falls lets its side reveal a horror near it, key U, for sanity) and the Masonry
 * Lens (the Eyes watch the horrors, each seeing once, for sanity; the switch at placement, key E). Their rules and
 * actions, both sides through one path, the horrors' answers (spreadTraps, avoid, the positional costs), the run's
 * prices and the grief masters, the text and art, the bot, and the never-misleading check across whole fights. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Players = require('../tools/playbot/players.js');
const Sim = require('../tools/playbot/sim.js');
const { TYPES, INFO } = Engine;

const ARMY16 = { warlord: 1, captain: 1, colonel: 1, major: 2, sapper: 2, runner: 3, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 };

// An 8×8 game (two deployment rows: the horrors' front row is 1, their back row 0) with pieces set by hand.
function hand(player, enemy, mods, opts) {
  opts = opts || {};
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { lakes: [], eyes: opts.eyes || [], armies: { player: {}, enemy: {} } }));
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = opts.phase || 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
const fired = (ev, rule) => ev.fired.filter(e => e.rule === rule);
const view = (s, side) => Engine.viewFor(s, side);

/* ---------- The Pilot’s Sounding Lead ---------- */
test('The Prodding Rod’s survey: once a fight, instead of moving, a 3 counts the traps among the hidden horrors of each of their rows; it is revealed and the turn passes', () => {
  // Their front row: a trap, a 4, a disguised trap would be left out (no disguises on the horrors here) and a revealed
  // runner (not counted); their back row: the Volume, a trap, a 2.
  const s = hand([['sapper', 6, 3], ['sapper', 7, 4], ['banner', 7, 0], ['runner', 7, 7]],
    [['mine', 1, 3], ['major', 1, 4], ['runner', 1, 6], ['banner', 0, 0], ['mine', 0, 1], ['seer', 0, 7]], { player: { survey: true } });
  Engine.byId(s, 'e2').revealed = true; Engine.byId(s, 'e2').seen = 'fight';
  const A = Engine.ACTIONS.survey;
  assert.equal(A.key, 'Y'); assert.equal(A.kind, 'turn');
  assert.equal(s.uses.player.survey, 1);
  assert.deepEqual(A.targets(view(s, 'player'), 'player'), ['p0', 'p1'], 'any 3 of yours');
  const ev = Engine.useAction(s, 'player', 'survey', 'p1');
  assert.ok(ev);
  assert.ok(Engine.byId(s, 'p1').revealed, 'the surveyor is revealed');
  assert.equal(Engine.byId(s, 'p1').seen, 'rule');
  assert.equal(s.turn, 'enemy', 'it costs the turn');
  assert.equal(s.uses.player.survey, 0, 'once a fight');
  assert.deepEqual(s.zones.player.map(z => [z.ids.slice().sort(), z.type, z.n, z.why]),
    [[['e0', 'e1'], 'mine', 1, 'survey'], [['e3', 'e4', 'e5'], 'mine', 1, 'survey']]);
  const f = fired(ev, 'survey')[0];
  assert.deepEqual(f.data.front, { n: 1, of: 2 }); assert.deepEqual(f.data.back, { n: 1, of: 3 });
  assert.match(C.firedText(f, 'player', s), /^Prodding Rod: your Antiquarian surveys: one trap among 2 hidden in their front row, one trap among 3 hidden in their back row\.$/);
  assert.match(C.firedText(f, 'enemy', s), /their Antiquarian counts the traps in your two rows/);
  assert.equal(C.zoneLine('enemy', s.zones.player[0]), 'Prodding Rod: 1 of these 2 is a Counterfeit.');
  // The marks: of the two front-row horrors exactly one is a trap; the 4 is the other.
  const d = Deduce.ofView(view(s, 'player'));
  assert.ok(!d.relaxed);
  assert.equal(C.zoneLine('enemy', { ids: ['a', 'b'], type: 'mine', n: 0, why: 'survey' }), 'Prodding Rod: none of these 2 is a Counterfeit.');
  // Refused: a second time, off turn, after a move this turn.
  s.turn = 'player';
  assert.equal(Engine.useAction(s, 'player', 'survey', 'p0'), null);
  const t = hand([['sapper', 6, 3], ['banner', 7, 0], ['runner', 7, 7]], [['mine', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { survey: true, forward: 1 } });
  Engine.useAction(t, 'player', 'forward', null);
  Engine.applyMove(t, { pieceId: 'p2', r: 6, c: 7 });
  assert.equal(Engine.canAction(t, 'player', 'survey'), false, 'not between two moves');
  const u = hand([['major', 6, 3], ['banner', 7, 0]], [['mine', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { survey: true } });
  assert.equal(Engine.canAction(u, 'player', 'survey'), false, 'no 3, no survey');
});

test('The Prodding Rod’s survey: the horrors hold it through the same path, and a disguised piece of yours is left out of their count', () => {
  const s = hand([['mine', 6, 3], ['mine', 6, 4], ['major', 6, 5], ['banner', 7, 0], ['runner', 7, 7]], [['sapper', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { enemy: { survey: true } });
  Engine.byId(s, 'p1').mask = 'runner';   // a trap dressed as a runner: the horrors see a face, not a hidden piece
  s.turn = 'enemy';
  const a = AI.chooseAction(view(s, 'enemy'), { rng: () => 0.5, minDoubt: 0 });
  assert.deepEqual(a, { id: 'survey', target: 'e0' });
  const ev = Engine.useAction(s, 'enemy', 'survey', 'e0');
  assert.ok(ev);
  assert.deepEqual(s.zones.enemy.map(z => [z.ids.slice().sort(), z.n]), [[['p0', 'p2'], 1], [['p3', 'p4'], 0]]);
  assert.ok(!s.zones.enemy.some(z => z.ids.includes('p1')), 'the face is not counted: counting it would give the disguise away');
});

test('The Prodding Rod’s survey: the horrors spread their traps (spreadTraps), and chooseSetup draws nothing more when it changes nothing', () => {
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f2a, { armies: { player: ARMY16, enemy: ARMY16 } }));
  const beside = (opts) => {
    let n = 0, all = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const L = AI.chooseSetup(s, 'enemy', Engine.makeRng(seed), opts);
      const b = L.find(x => x.type === 'banner');
      for (const x of L) if (x.type === 'mine') { all++; if (Math.abs(x.r - b.r) + Math.abs(x.c - b.c) === 1) n++; }
    }
    return n / all;
  };
  const plain = beside({}), spread = beside({ spreadTraps: true });
  assert.ok(spread < plain - 0.1, `beside the Volume: ${plain.toFixed(2)} without, ${spread.toFixed(2)} spread`);
  // No option changes the layout dealt with no option.
  for (let seed = 1; seed <= 50; seed++) assert.deepEqual(AI.chooseSetup(s, 'enemy', Engine.makeRng(seed), { avoid: [], spreadTraps: false }), AI.chooseSetup(s, 'enemy', Engine.makeRng(seed)));
});

/* ---------- The Runner’s Field Notes ---------- */
test('The Runner’s Field Notes: at placement, one hidden horror of their front row per runner fielded (key U, toggled); the answers come as the fight starts, a rank-4 comparison', () => {
  const s = hand([['runner', 6, 0], ['runner', 6, 1], ['major', 6, 3], ['banner', 7, 0]],
    [['captain', 1, 2], ['runner', 1, 3], ['mine', 1, 4], ['major', 1, 5], ['banner', 0, 0], ['colonel', 0, 3]], { player: { scoutReport: true } }, { phase: 'deploy' });
  const A = Engine.ACTIONS.scout;
  assert.equal(A.key, 'U'); assert.equal(A.kind, 'deploy');
  assert.equal(Engine.scoutRoom(s, 'player'), 2);
  assert.deepEqual(A.targets(view(s, 'player'), 'player'), ['e0', 'e1', 'e2', 'e3'], 'their front row only');
  assert.equal(Engine.deployAction(s, 'player', 'scout', 'e5'), false, 'not their back row');
  assert.ok(Engine.deployAction(s, 'player', 'scout', 'e0'));
  assert.ok(Engine.deployAction(s, 'player', 'scout', 'e2'));
  assert.equal(Engine.deployAction(s, 'player', 'scout', 'e3'), false, 'one per runner');
  assert.ok(Engine.deployAction(s, 'player', 'scout', 'e2'), 'a second pick takes it back');
  assert.ok(Engine.deployAction(s, 'player', 'scout', 'e1'));
  assert.deepEqual(Engine.scoutPicks(s, 'player'), ['e0', 'e1']);
  assert.equal(Engine.useAction(s, 'player', 'scout', 'e3'), null, 'not an action of the fight');
  s.phase = 'deploy';
  const ev = { fired: [], reveals: [], notes: [] };
  Engine.startBattle(s, ev);
  assert.equal(Engine.deployAction(s, 'player', 'scout', 'e3'), false, 'placement is over');
  const f = fired(ev, 'scoutReport')[0];
  assert.ok(f);
  assert.deepEqual(f.ids, ['e0', 'e1']);
  assert.equal(f.data.hi, 1);
  assert.equal(C.firedText(f, 'player', s), 'The Runner’s Field Notes: of the two horrors you picked, one is rank 4 or higher.');
  assert.match(C.firedText(f, 'enemy', s), /they learn which of 2 pieces in your front row are rank 4 or higher/);
  assert.equal(C.factBadge(s.factWhy.player.e0), '≥4');
  assert.equal(C.factBadge(s.factWhy.player.e1), '≤3');
  assert.equal(C.factLine('enemy', s.factWhy.player.e0[0]), 'The Runner’s Field Notes: rank 4 or higher.');
  const d = Deduce.ofView(view(s, 'player'));
  assert.ok(d.pieces.e0.cands.every(t => INFO[t].mover && INFO[t].rank >= 4));
  assert.ok(!d.pieces.e1.cands.some(t => INFO[t].mover && INFO[t].rank >= 4));
});

test('The Runner’s Field Notes: no runner, no pick; the horrors pick through the same path (AI.chooseDeploy), as many as their runners', () => {
  const s = hand([['major', 6, 3], ['banner', 7, 0]], [['captain', 1, 2], ['banner', 0, 0]], { player: { scoutReport: true } }, { phase: 'deploy' });
  assert.equal(Engine.canAction(s, 'player', 'scout'), false);
  assert.equal(Engine.deployAction(s, 'player', 'scout', 'e0'), false);
  const t = hand([['major', 6, 3], ['sapper', 6, 4], ['seer', 6, 6], ['banner', 7, 0]], [['runner', 1, 2], ['runner', 1, 5], ['banner', 0, 0]], { enemy: { scoutReport: true } }, { phase: 'deploy' });
  const picks = AI.chooseDeploy(view(t, 'enemy'));
  assert.equal(picks.length, 2);
  for (const c of picks) assert.ok(Engine.deployAction(t, 'enemy', c.id, c.target));
  const ev = { fired: [], reveals: [], notes: [] };
  Engine.startBattle(t, ev);
  const f = fired(ev, 'scoutReport').find(e => e.side === 'enemy');
  assert.equal(f.ids.length, 2);
  for (const id of f.ids) { const p = Engine.byId(t, id); assert.ok(t.factWhy.enemy[id][0].cmp.high === (INFO[p.type].rank >= 4)); }
});

/* ---------- The Missing Courier’s Dispatch ---------- */
// Your runner (p0) stands forward on d4; their 6 (e0) takes it; a 5 and a seer of theirs stand within two squares, a
// runner of theirs on their back row.
const dispatchFight = mods => {
  const s = hand([['runner', 4, 3], ['banner', 7, 0], ['major', 7, 7], ['seer', 6, 6]],
    [['captain', 3, 3], ['colonel', 3, 4], ['seer', 2, 3], ['banner', 0, 0], ['runner', 0, 3], ['mine', 1, 5]], mods || { player: { lastDispatch: true } });
  s.turn = 'enemy';
  return s;
};
test('The Runner’s Field Notes’ dispatch: a runner that falls readies, for its side’s next turn, one reveal within two squares of where it fell (not the killer, never their back row)', () => {
  const s = dispatchFight();
  const A = Engine.ACTIONS.dispatch;
  assert.equal(A.key, 'U'); assert.equal(A.kind, 'free');
  assert.equal(Engine.usesLeft(s, 'player', 'dispatch'), Infinity, 'no count');
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 3 });
  assert.equal(ev.attack.result, 'attacker');
  const f = fired(ev, 'lastDispatch')[0];
  assert.equal(f.data.kind, 'ready');
  assert.match(C.firedText(f, 'player', s), /your Terrier falls; this turn its word may reveal a horror near where it fell \(U, 2 sanity\)/);
  assert.equal(C.firedKind(f), 'other');
  assert.deepEqual(A.targets(view(s, 'player'), 'player'), [{ k: 0, at: 'e1' }, { k: 0, at: 'e2' }], 'the 5 and the seer: not the killer, not the back row');
  const ev2 = Engine.useAction(s, 'player', 'dispatch', { k: 0, at: 'e1' });
  assert.ok(ev2);
  const p = Engine.byId(s, 'e1');
  assert.ok(p.revealed); assert.equal(p.seen, 'rule');
  assert.deepEqual(ev2.reveals, ['e1']);
  const g = fired(ev2, 'lastDispatch')[0];
  assert.equal(g.data.kind, 'dispatch');
  assert.equal(C.firedKind(g), 'reveal');
  assert.equal(C.firedText(g, 'player', s), 'The Runner’s Field Notes: your fallen Terrier’s word reveals the Hive on e5.');
  assert.equal(s.turn, 'player', 'free of the turn');
  assert.equal(s.memo.player.lastDispatch, undefined, 'spent');
  assert.equal(Engine.canAction(s, 'player', 'dispatch'), false);
});

test('The Runner’s Field Notes’ dispatch: the chance lapses when the turn ends; a runner lost in its own turn readies the next; two falls, two reveals', () => {
  const s = dispatchFight();
  Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 3 });
  Engine.applyMove(s, { pieceId: 'p2', r: 7, c: 6 });
  assert.equal(Engine.canAction(s, 'player', 'dispatch'), false);
  Engine.applyMove(s, { pieceId: 'e2', r: 2, c: 2 });
  assert.equal(Engine.canAction(s, 'player', 'dispatch'), false, 'lapsed');
  // Your runner attacks their 5 and falls in your own turn: the chance is for your next turn.
  const t = hand([['runner', 4, 3], ['banner', 7, 0], ['major', 7, 7]], [['colonel', 3, 3], ['seer', 4, 5], ['banner', 0, 0], ['runner', 0, 7]], { player: { lastDispatch: true } });
  Engine.applyMove(t, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(Engine.canAction(t, 'player', 'dispatch'), false, 'not in the horrors’ turn');
  Engine.applyMove(t, { pieceId: 'e3', r: 0, c: 6 });
  assert.deepEqual(Engine.ACTIONS.dispatch.targets(view(t, 'player'), 'player'), [{ k: 0, at: 'e1' }]);
  // Two runners fall before your turn: two reveals.
  const u = hand([['runner', 4, 3], ['runner', 4, 5], ['banner', 7, 0], ['major', 7, 7]], [['colonel', 3, 3], ['captain', 3, 5], ['seer', 3, 4], ['major', 4, 1], ['banner', 0, 0], ['runner', 0, 7]], { player: { lastDispatch: true } });
  u.turn = 'enemy'; u.extra.enemy = null;
  Engine.applyMove(u, { pieceId: 'e0', r: 4, c: 3 });
  u.turn = 'enemy';
  Engine.applyMove(u, { pieceId: 'e1', r: 4, c: 5 });
  assert.equal(u.memo.player.lastDispatch.list.length, 2);
  assert.ok(Engine.useAction(u, 'player', 'dispatch', { k: 0, at: 'e3' }));
  assert.ok(Engine.useAction(u, 'player', 'dispatch', Engine.ACTIONS.dispatch.targets(view(u, 'player'), 'player')[0]));
  assert.equal(Engine.canAction(u, 'player', 'dispatch'), false);
});

test('The Runner’s Field Notes’ dispatch: the horrors hold it through the same path, and a reveal of yours readies your Thimblerigger’s Cups', () => {
  const s = hand([['captain', 3, 3], ['colonel', 3, 4], ['seer', 2, 3], ['banner', 7, 0], ['runner', 7, 3]],
    [['runner', 4, 3], ['banner', 0, 0], ['major', 0, 7]], { enemy: { lastDispatch: true }, player: { shellGame: true } });
  // Mirror of dispatchFight: their runner on d4 (row 4), your 6 takes it.
  s.pieces.find(p => p.id === 'e0').r = 2; s.pieces.find(p => p.id === 'e0').c = 4;
  Engine.byId(s, 'p2').r = 1; Engine.byId(s, 'p2').c = 5;
  Engine.byId(s, 'p0').r = 2; Engine.byId(s, 'p0').c = 3;
  Engine.byId(s, 'p1').r = 3; Engine.byId(s, 'p1').c = 4;
  Engine.applyMove(s, { pieceId: 'p0', r: 2, c: 4 });
  const a = AI.chooseAction(view(s, 'enemy'), { rng: () => 0.5 });
  assert.equal(a.id, 'dispatch');
  const ev = Engine.useAction(s, 'enemy', a.id, a.target);
  assert.ok(ev);
  const shown = Engine.byId(s, a.target.at);
  assert.ok(shown.revealed && shown.owner === 'player');
  assert.ok(s.memo.player.shellGame && s.memo.player.shellGame.ids.includes(shown.id), 'The Thimblerigger’s Cups: revealed without a fight');
});

/* ---------- The Masonry Lens ---------- */
test('The Masonry Lens: switched on at placement (key E), each Eye shows the first hidden horror beside it after any move, then closes; the Eyes no longer see you', () => {
  const s = hand([['runner', 7, 3], ['major', 4, 2], ['banner', 7, 0]], [['captain', 2, 3], ['colonel', 1, 4], ['banner', 0, 0], ['runner', 0, 7]],
    { player: { turnedEye: true } }, { phase: 'deploy', eyes: [[3, 3]] });
  s.lakeGrid[3 * 8 + 3] = 1;
  const A = Engine.ACTIONS.eyes;
  assert.equal(A.key, 'E'); assert.equal(A.kind, 'deploy');
  assert.ok(Engine.deployAction(s, 'player', 'eyes', true));
  assert.equal(s.mods.player.eyesTurned, true);
  Engine.startBattle(s);
  assert.equal(Engine.eyesTurner(s), 'player');
  assert.ok(!Engine.byId(s, 'e0').revealed, 'nothing is seen before the first move');
  // Your 4 steps beside the Eye: the Eye watches the horrors, not you.
  const ev = Engine.applyMove(s, { pieceId: 'p1', r: 3, c: 2 });
  assert.deepEqual(ev.eyeSeen, []);
  assert.ok(!Engine.byId(s, 'p1').revealed);
  const f = fired(ev, 'turnedEye')[0];
  assert.ok(f, 'the Curator beside the Eye is seen');
  assert.equal(C.firedText(f, 'player', s), 'The Masonry Lens: the Eye on d5 sees the Curator beside it, and closes.');
  assert.equal(Engine.byId(s, 'e0').seen, 'rule');
  assert.deepEqual(s.memo.player.turnedEye, { seen: { '3,3': 1 } }, 'what each Eye has seen (save version 6)');
  assert.deepEqual(Engine.openEyes(s), []);
  // Closed: the 5 that steps beside it is not seen.
  Engine.applyMove(s, { pieceId: 'e1', r: 2, c: 4 });
  Engine.applyMove(s, { pieceId: 'p0', r: 7, c: 4 });
  Engine.applyMove(s, { pieceId: 'e1', r: 3, c: 4 });
  assert.ok(!Engine.byId(s, 'e1').revealed);
  assert.match(C.RULE_TIPS.turnedEye, /\(E\)/);
});

test('The Masonry Lens switched off: the Eyes watch you as before (or the Hand Mirror shuts them); turned by the horrors, they watch you once each', () => {
  const s = hand([['major', 4, 2], ['banner', 7, 0]], [['captain', 2, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { turnedEye: true, eyesTurned: false } }, { eyes: [[3, 3]] });
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 2 });
  assert.deepEqual(ev.eyeSeen, ['p0']);
  assert.ok(!Engine.byId(s, 'e0').revealed);
  const m = hand([['major', 4, 2], ['banner', 7, 0]], [['captain', 2, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { turnedEye: true, eyesTurned: false, mirror: true } }, { eyes: [[3, 3]] });
  assert.deepEqual(Engine.applyMove(m, { pieceId: 'p0', r: 3, c: 2 }).eyeSeen, []);
  const e = hand([['major', 4, 2], ['seer', 4, 3], ['banner', 7, 0]], [['captain', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { enemy: { turnedEye: true, eyesTurned: true } }, { eyes: [[3, 3]] });
  const ev2 = Engine.applyMove(e, { pieceId: 'p0', r: 3, c: 2 });
  assert.deepEqual(ev2.eyeSeen, [], 'the plain look is off');
  const f = fired(ev2, 'turnedEye')[0];
  assert.deepEqual(f.ids, ['p0'], 'the piece that has just moved first');
  assert.ok(!Engine.byId(e, 'p1').revealed, 'one sight an Eye');
  assert.match(C.firedText(f, 'player', e), /sees your Sexton beside it, and closes/);
});

test('The Masonry Lens: the horrors know it: no officer starts beside an Eye (avoid), and a hidden horror keeps off an open Eye', () => {
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f6c, { armies: { player: ARMY16, enemy: ARMY16 } }));
  const avoid = AI.eyeAvoid(s, 'enemy');
  assert.deepEqual(avoid, [[1, 0]], 'f6c’s Eye on a6 stands beside their front row');
  for (let seed = 1; seed <= 200; seed++) {
    const L = AI.chooseSetup(s, 'enemy', Engine.makeRng(seed), { avoid });
    const x = L.find(it => it.r === 1 && it.c === 0);
    assert.ok(!x || !(INFO[x.type].mover && INFO[x.type].rank >= 4), `seed ${seed}: ${x && x.type} beside the Eye`);
  }
  // eyeWatched reads the turned, open Eyes: watched for the horrors, and no longer once it has closed.
  const t = hand([['major', 7, 2], ['banner', 7, 0]], [['captain', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { turnedEye: true, eyesTurned: true } }, { eyes: [[3, 3]] });
  assert.equal(AI.eyeWatched(view(t, 'enemy'), 'enemy', 2, 3), true);
  assert.equal(AI.eyeWatched(view(t, 'enemy'), 'player', 3, 2), false);
  t.memo.player.turnedEye = { closed: [[3, 3]] };
  assert.equal(AI.eyeWatched(view(t, 'enemy'), 'enemy', 2, 3), false);
  // The horrors' 6 hidden on c7 (row 1): a step to d6 beside the open Eye costs it its cover in their scores.
  t.memo.player = {};
  t.turn = 'enemy';
  const sc = AI.scoreMoves(view(t, 'enemy'), { noise: false });
  const into = sc.find(x => x.m.pieceId === 'e0' && x.m.r === 2 && x.m.c === 3).s;
  const u = hand([['major', 7, 2], ['banner', 7, 0]], [['captain', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { turnedEye: true, eyesTurned: false } }, { eyes: [[3, 3]] });
  u.turn = 'enemy';
  const plain = AI.scoreMoves(view(u, 'enemy'), { noise: false }).find(x => x.m.pieceId === 'e0' && x.m.r === 2 && x.m.c === 3).s;
  assert.ok(into < plain - 0.5, `into the Eye ${into.toFixed(2)}, without it ${plain.toFixed(2)}`);
});

test('The Runner’s Field Notes’ dispatch held by the player: the horrors keep their hidden officers back from your runners (a positional cost), kill values unchanged', () => {
  const mk = ld => {
    const s = hand([['runner', 5, 3], ['banner', 7, 0], ['major', 7, 7]], [['captain', 2, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { lastDispatch: ld } });
    s.turn = 'enemy';
    return AI.scoreMoves(view(s, 'enemy'), { noise: false }).find(x => x.m.pieceId === 'e0' && x.m.r === 3 && x.m.c === 3).s;
  };
  assert.ok(mk(true) < mk(false), 'a step towards your runner costs more');
});

/* ---------- The run: prices, the switch's default, the grief masters ---------- */
function fightRun(relics, opts) {
  opts = opts || {};
  const run = Run.newRun({ seed: opts.seed || 11, start: 'grandarmy' });
  run.act = opts.act || 4; run.newFloor = false;
  for (const id of relics) Run.giveRelic(run, id);
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run);
  return run;
}
test('The run: the Runner’s Field Notes’ dispatch costs 2 sanity a reveal (not waived by the Leaf), needs more than it costs, and the grief masters learn from it', () => {
  const run = fightRun(['last_dispatch', 'torn_page']);
  Run.beginFight(run);
  const g = run.fight.game;
  // The fall set up by hand, under the run's own rules for the fight.
  const s = dispatchFight({ player: Object.assign({}, g.mods.player) });
  run.fight.game = s;
  Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 3 });
  run.sanity = 20; run.fight.grief = true;
  const ev = Run.useAction(run, 'dispatch', { k: 0, at: 'e1' });
  assert.ok(ev);
  assert.equal(ev.dispatchSanity, 2);
  assert.equal(run.sanity, 18, 'the Leaf waives the sighting, never the price');
  assert.ok(ev.grief, 'the master feels it and learns one of your pieces');
  assert.ok(Engine.byId(s, ev.grief).revealed);
  assert.equal(run.fight.dispatches, 1);
  const t = dispatchFight({ player: Object.assign({}, g.mods.player) });
  run.fight.game = t;
  Engine.applyMove(t, { pieceId: 'e0', r: 4, c: 3 });
  run.sanity = 2;
  assert.equal(Run.dispatchWhy(run), 'It takes more than 2 sanity.');
  assert.equal(Run.useAction(run, 'dispatch', { k: 0, at: 'e1' }), null);
  assert.equal(run.sanity, 2);
});

test('The run: The Masonry Lens starts switched on, off against the Mourner and the Mare; each sight costs 2 sanity and teaches a grief master a piece', () => {
  const run = fightRun(['turned_eye'], { act: 4 });
  assert.equal(run.fight.game.mods.player.eyesTurned, true);
  for (const boss of ['mourner', 'mare']) {
    const r = Run.newRun({ seed: 5, start: 'grandarmy' });
    Run.giveRelic(r, 'turned_eye');
    r.act = C.BOSSES[boss].act; r.newFloor = false; r.bosses = Object.assign({}, r.bosses, { [r.act]: boss });
    r.map.rows[0][0].kind = 'boss';
    r.pos = r.map.rows[2][0].id; Run.enterNode(r, r.map.rows[3][0].id);
    assert.ok(r.fight.grief, boss);
    Run.lockLineup(r);
    assert.equal(r.fight.game.mods.player.eyesTurned, false, `${boss}: switched off by default`);
    assert.ok(Engine.deployAction(r.fight.game, 'player', 'eyes', true), 'the switch still works');
  }
  Run.beginFight(run);
  const s = hand([['runner', 7, 3], ['major', 4, 2], ['seer', 6, 6], ['banner', 7, 0]], [['captain', 2, 3], ['colonel', 1, 4], ['banner', 0, 0], ['runner', 0, 7]],
    { player: Object.assign({}, run.fight.game.mods.player) }, { eyes: [[3, 3]] });
  s.lakeGrid[3 * 8 + 3] = 1;
  run.fight.game = s;
  run.sanity = 30; run.fight.grief = true;
  const before = run.sanity;
  const ev = Run.playerMove(run, { pieceId: 'p0', r: 7, c: 4 });
  assert.equal(ev.eyeSanity, 2);
  const ordinary = C.revealCost('captain', run.act) + (run.depth >= 4 ? 1 : 0);
  assert.equal(before - run.sanity, 2 + ordinary, 'the price and the sighting');
  assert.ok(ev.grief, 'the grief master learns a piece');
  assert.equal(run.fight.sights, 1);
});

test('Rules in force: the switch and the Eyes still open, the picks made; the masters’ lines for each rule held by the horrors', () => {
  // The audit merged the Missing Courier’s Dispatch into the Runner’s Field Notes and the Sounding Lead into the Prodding Rod.
  const run = fightRun(['turned_eye', 'scout_report', 'prodding_rod'], { act: 6 });
  const g = run.fight.game;
  const R = C.rulesInForce({ g, startId: run.startId, relics: run.relics, act: run.act });
  const line = n => R.yours.find(x => x.name === n).text;
  assert.match(line('The Masonry Lens'), /Switched on: 3 of 3 Eyes still open\./);
  assert.match(line('The Runner’s Field Notes'), /\(0 of \d+ picked\.\)/);
  Engine.deployAction(g, 'player', 'eyes', false);
  assert.match(C.rulesInForce({ g, startId: run.startId, relics: run.relics, act: run.act }).yours.find(x => x.name === 'The Masonry Lens').text, /Switched off this fight/);
  const lines = C.doctrineLines({ survey: true, scoutReport: true, lastDispatch: true, turnedEye: true, eyesTurned: true });
  assert.equal(lines.length, 4);
  // A piece's rules: the 3 that surveys, the runner that reports and sends word.
  const mods = { player: { survey: true, scoutReport: true, lastDispatch: true }, enemy: {} };
  assert.ok(C.rules('player', 'sapper', mods).some(x => /^Prodding Rod: .*survey/.test(x)));
  assert.ok(C.rules('player', 'runner', mods).some(x => /^The Runner’s Field Notes/.test(x)));
  assert.ok(C.rules('player', 'runner', mods).some(x => /^The Runner’s Field Notes: when it falls.*for 2 sanity/.test(x)));
});

/* ---------- Content, art, pool ---------- */
test('The two relics: records, rarity, icons ported from Wrenhaven, FIRED, coach tips, How to play; the Masonry Lens works against the grief masters and Case files', () => {
  // The relic audit merged the Missing Courier’s Dispatch into the Runner’s Field Notes and the Pilot’s Sounding Lead
  // into the Prodding Rod: their rules ship with those relics.
  const spec = [['scout_report', 'r_report', 'uncommon', 'scoutReport'], ['turned_eye', 'r_eye', 'uncommon', 'turnedEye']];
  const art = fs.readFileSync(path.join(__dirname, '..', 'js', 'art-wrenhaven.js'), 'utf8');
  const port = fs.readFileSync(path.join(__dirname, '..', 'tools', 'port-wrenhaven.js'), 'utf8');
  const icons = new Set();
  for (const [id, icon, rarity, rule] of spec) {
    const R = C.RELICS[id];
    assert.ok(R, id);
    assert.equal(R.icon, icon); assert.equal(R.rarity, rarity);
    assert.ok(art.includes(`"${icon}"`), icon + ' in the art');
    assert.ok(new RegExp(`\\b${icon}: \\['`).test(port), icon + ' ported by MAP');
    icons.add(icon);
    assert.ok(R.works && R.against && R.howto && R.tags.length, id);
    assert.ok(C.RULE_TIPS[rule], rule + ' coach tip');
    assert.ok(C.FIRED[rule], rule + ' FIRED');
    assert.equal(C.RULE_ICON[rule], icon);
    assert.ok(Run.relicPool(Object.assign(Run.newRun({ seed: 3 }), { act: 6 }), rarity).includes(id), id + ' in the pool');
  }
  assert.equal(icons.size, 2);
  assert.match(C.RELICS.turned_eye.against, /Mourner and the Mare/);
  assert.match(C.RELICS.turned_eye.against, /Case files/);
  assert.ok(C.RELICS.turned_eye.nerve);
  for (const id of ['scout_report', 'turned_eye']) {
    assert.match(C.RELICS[id].text, /2 sanity/);
    assert.doesNotMatch(C.RELICS[id].text, /(once|twice|three times) (a|per) fight|at most/i, 'no count: a price per use');
  }
  assert.ok(C.RELICS.scout_report.mods.lastDispatch, 'the Field Notes carry the Dispatch');
  for (const rule of ['lastDispatch', 'survey']) assert.ok(C.RULE_TIPS[rule] && C.FIRED[rule], rule);
  assert.equal(C.RELICS.turned_eye.floorMin, 3);
  assert.ok(C.RELICS.prodding_rod.mods.survey);
  assert.match(C.RELICS.prodding_rod.text, /Once a fight, it may instead count the traps/);
  assert.doesNotMatch(C.RELICS.scout_report.text, /up to three/i, 'one pick per runner fielded, no other count');
  // The Masonry Lens is never offered before the Eyes (Floor III).
  const early = Object.assign(Run.newRun({ seed: 3 }), { act: 2 });
  assert.ok(!Run.relicPool(early, 'uncommon').includes('turned_eye'));
  // The UI's How to play names them.
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  for (const n of ['The Runner’s Field Notes', 'The Masonry Lens']) assert.ok(ui.includes(n), n);
});

/* ---------- Never misleading ---------- */
function revealFight(seed) {
  const rng = Engine.makeRng(seed);
  const all = { survey: true, scoutReport: true, lastDispatch: true, turnedEye: true, transmission: true, tripwire: true };
  const pm = Object.assign({}, all, { shellGame: rng() < 0.5 }), em = Object.assign({}, all, { shellGame: rng() < 0.3 });
  const board = [Engine.BOARDS.f3a, Engine.BOARDS.f4b, Engine.BOARDS.f5c, Engine.BOARDS.f6c][Math.floor(rng() * 4)];
  const s = Engine.createGame(Object.assign({}, board, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: pm, enemy: em }, seed: (rng() * 4e9) >>> 0 }));
  Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng, { spreadTraps: true, avoid: AI.eyeAvoid(s, 'enemy') }));
  Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng, { spreadTraps: true, avoid: AI.eyeAvoid(s, 'player') }));
  const turner = rng() < 0.5 ? 'player' : 'enemy';
  for (const side of ['player', 'enemy']) for (const c of AI.chooseDeploy(Engine.viewFor(s, side), { eyes: side === turner })) Engine.deployAction(s, side, c.id, c.target);
  if (rng() < 0.3) s.twists = [{ kind: 'vigil', every: 3 }];
  Engine.startBattle(s);
  return { s, rng };
}
function notesTrue(s) {
  for (const obs of ['player', 'enemy']) {
    for (const id in s.facts[obs]) {
      const p = Engine.byId(s, id);
      if (s.facts[obs][id].includes(p.type)) return `${obs} rules out the true ${p.type} of ${id}`;
    }
    for (const z of s.zones[obs]) {
      const n = z.ids.filter(id => { const p = Engine.byId(s, id); return p.alive && p.type === z.type; }).length;
      if (z.atLeast ? n < z.n : n !== z.n) return `${obs}'s zone ${JSON.stringify(z)} holds ${n}`;
    }
  }
  return null;
}
function marksTrue(s) {
  for (const obs of ['player', 'enemy']) {
    const d = Deduce.ofView(Engine.viewFor(s, obs));
    if (d.relaxed) return `${obs}'s marks relaxed (${d.dropped})`;
    for (const p of s.pieces) if (p.owner !== obs && p.alive && !p.revealed && !(d.pieces[p.id] && d.pieces[p.id].probs[p.type] > 0)) return `${obs} gives ${p.id} (${p.type}) no weight`;
  }
  return null;
}
function playReveals(seed) {
  const { s, rng } = revealFight(seed);
  const count = { survey: 0, dispatch: 0, sights: 0, scout: 0, zones: 0 };
  let bad = null, plies = 0;
  const shownBooks = ev => ev.fired.filter(e => (e.rule === 'lastDispatch' && e.data.kind === 'dispatch') || e.rule === 'turnedEye').filter(e => Engine.byId(s, e.ids[0]).type === 'banner');
  const look = ev => {
    if (ev.fired.some(e => e.data.tooDeep)) return 'chained too deep';
    if (shownBooks(ev).length) return 'a power-up showed the Volume';
    count.sights += ev.fired.filter(e => e.rule === 'turnedEye').length;
    return notesTrue(s) || marksTrue(s);
  };
  count.scout = s.pieces.filter(p => s.factWhy.player[p.id] && s.factWhy.player[p.id].some(w => w.rule === 'scoutReport')).length;
  while (s.phase === 'battle' && plies++ < 300 && !bad) {
    const side = s.turn;
    if (Engine.canAction(s, side, 'dispatch') && rng() < 0.8) {
      const ts = Engine.ACTIONS.dispatch.targets(Engine.viewFor(s, side), side);
      const ev = Engine.useAction(s, side, 'dispatch', ts[Math.floor(rng() * ts.length)]);
      if (!ev) return { bad: 'a dispatch offered by the view was refused' };
      count.dispatch++;
      bad = look(ev);
      if (bad || s.phase !== 'battle') continue;
    }
    if (Engine.canAction(s, side, 'survey') && rng() < 0.15) {
      const ts = Engine.ACTIONS.survey.targets(Engine.viewFor(s, side), side);
      const ev = Engine.useAction(s, side, 'survey', ts[Math.floor(rng() * ts.length)]);
      count.survey++; count.zones += s.zones[side].filter(z => z.why === 'survey').length;
      bad = look(ev);
      continue;
    }
    const moves = Engine.legalMoves(s, side);
    if (!moves.length) break;
    const att = moves.filter(m => m.attack), pool = att.length && rng() < 0.6 ? att : moves;
    const m = plies % 6 === 0 ? AI.chooseMove(Engine.viewFor(s, side), { rng }) : pool[Math.floor(rng() * pool.length)];
    bad = look(Engine.applyMove(s, m));
  }
  return Object.assign(count, { bad });
}
test('never misleading with the four on both sides: 150 seeded fights; every count, comparison and mark stays true, and no power-up shows a Volume', () => {
  const tot = { survey: 0, dispatch: 0, sights: 0, scout: 0, zones: 0 };
  for (let g = 0; g < 150; g++) {
    const r = playReveals(7300 + g);
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    for (const k in tot) tot[k] += r[k];
  }
  assert.ok(tot.survey > 50 && tot.dispatch > 25 && tot.sights > 50 && tot.scout > 100, JSON.stringify(tot));
});

test('the never-misleading check catches a wrong count (a survey zone one off)', () => {
  let caught = 0;
  for (let g = 0; g < 40 && !caught; g++) {
    const { s } = revealFight(7300 + g);
    s.turn = 'player';
    const t = Engine.ACTIONS.survey.targets(Engine.viewFor(s, 'player'), 'player')[0];
    if (!t || !Engine.useAction(s, 'player', 'survey', t)) continue;
    const z = s.zones.player.find(x => x.why === 'survey');
    if (!z) continue;
    z.n += 1;
    if (notesTrue(s)) caught++;
  }
  assert.ok(caught > 0);
});

test('Deduce stays quick with the survey zones: under 50 ms a call on a full board', () => {
  const { s } = revealFight(7301);
  s.turn = 'player';
  const t = Engine.ACTIONS.survey.targets(Engine.viewFor(s, 'player'), 'player')[0];
  Engine.useAction(s, 'player', 'survey', t);
  const v = Engine.viewFor(s, 'player');
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) Deduce.ofView(v);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 20;
  assert.ok(ms < 50, `${ms.toFixed(1)} ms`);
});

/* ---------- The bot ---------- */
test('the bot uses them: picks at placement, surveys, sends the Missing Courier’s Dispatch’s word, and its worth reads the kinds each needs', () => {
  for (const id of ['prodding_rod', 'scout_report', 'turned_eye']) assert.ok(Players.relicWorth(id) > 0, id);
  assert.deepEqual(Players.RELIC_NEEDS.scout_report, ['runner']);
  let survey = 0, scout = 0, fights = 0;
  for (let i = 0; i < 3; i++) {
    const r = Sim.playFloorFight(940 + i, 4, 'smart', { samples: 1, depth: 2, width: 3, relics: ['prodding_rod', 'scout_report', 'turned_eye'] });
    fights++;
    assert.equal(r.illegal, 0);
    survey += (r.actions && r.actions.survey) || 0;
    scout += r.scoutPicks;
    assert.ok(r.weighs.includes('survey'));
    assert.equal(r.eyesTurned, true);
  }
  assert.ok(survey >= 2 && scout >= 3, `survey ${survey}, scout picks ${scout} in ${fights}`);
});

test('the grief masters’ box names the reveal power-ups you hold that feed them', () => {
  for (const boss of ['mourner', 'mare']) {
    const lines = C.twistRules(C.BOSSES[boss], [], 60, {}, null, ['scout_report', 'turned_eye']);
    assert.ok(lines.some(l => /^A fallen runner’s dispatch and a turned Eye’s sight cost you sanity, so each use teaches it one of your pieces/.test(l)), boss);
    assert.ok(!C.twistRules(C.BOSSES[boss], [], 60, {}, null, []).some(l => /dispatch/.test(l)));
  }
  assert.ok(!C.twistRules(C.BOSSES.vigil, [], 60, {}, null, ['scout_report']).some(l => /dispatch/.test(l)), 'only a master that feels grief');
});

test('the bot sends the Missing Courier’s Dispatch’s word, but not to a master that feels grief, and switches the Masonry Lens on', () => {
  const run = fightRun(['last_dispatch']);
  Run.beginFight(run);
  const s = dispatchFight({ player: Object.assign({}, run.fight.game.mods.player) });
  run.fight.game = s;
  Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 3 });
  run.sanity = 30;
  const bot = Players.makePlayer('naive');
  run.fight.grief = false;
  assert.equal((bot.act(run, Engine.makeRng(1)).action || {}).id, 'dispatch');
  run.fight.grief = true;
  assert.ok(!bot.act(run, Engine.makeRng(1)).action, 'not against the Mourner or the Mare');
  run.fight.grief = false; run.sanity = Math.floor(run.maxSanity * 0.2) + 1;
  assert.ok(!bot.act(run, Engine.makeRng(1)).action, 'it keeps a fifth of its sanity');
  // The Masonry Lens: on at placement, even where the run's default is off.
  const r = fightRun(['turned_eye']);
  run.fight.grief = true;
  r.fight.game.mods.player.eyesTurned = false;
  Players.makePlayer('naive').deploy(r, Engine.makeRng(2));
  assert.equal(r.fight.game.mods.player.eyesTurned, true);
  r.fight.game.mods.player.eyesTurned = false;
  Players.makePlayer('naive', { eyes: false }).deploy(r, Engine.makeRng(2));
  assert.equal(r.fight.game.mods.player.eyesTurned, false);
});
