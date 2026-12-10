'use strict';
/* Roguelike pass 7: The Gatling Crank, the Storming Ladder, the Signaller’s Flags, the Lowell Mill Bell, the Regulars’ Manual.
 * The pass 9 measurement gates (Standing Orders within 8 points, chained turns, median turns, timeouts) are not run. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish'); // 6×6; lakes at (2,1) (3,1) (2,4) (3,4)
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: true, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  s.turn = 'player';
  if (mods) {
    if (mods.player) Object.assign(s.mods.player, mods.player);
    if (mods.enemy) Object.assign(s.mods.enemy, mods.enemy);
  }
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });

test('reachOf counts an armed extra, Forward!, the Storming Ladder and Chain; the horrors keep three moves a turn, your turn has no cap', () => {
  const s = hand([['runner', 5, 1], ['banner', 5, 5]], [['runner', 1, 1], ['banner', 0, 0]]);
  s.uses.player.chain = 3;
  const q = Engine.byId(s, 'e0');
  assert.equal(Engine.reachOf(Engine.viewFor(s, 'enemy'), q), 3);
  s.extra.player = { armed: true, src: 'forward' };
  assert.equal(Engine.reachOf(Engine.viewFor(s, 'enemy'), q), 4);
  s.extra.player = null;
  s.uses.player.forward = 1;
  s.uses.player.breakthrough = 2;
  assert.equal(Engine.reachOf(Engine.viewFor(s, 'enemy'), q), 6);
  // The owner, 7 December 2026: the horrors' turn has a limit of moves, yours has none.
  assert.equal(Engine.maxMoves(s, 'player'), Infinity);
  assert.equal(Engine.maxMoves(s, 'enemy'), 3);
  s.mods.enemy.chain = 2;
  assert.equal(Engine.maxMoves(s, 'enemy'), 4);
  delete s.mods.enemy.chain;
  s.mods.enemy.forcedMarch = 1;
  s.uses.enemy.forward = 1;
  const dbl = Engine.doubleMovers(Engine.viewFor(s, 'player'), 'enemy');
  assert.equal(dbl.all, true);
  assert.equal(Engine.doubleMovers(Engine.viewFor(s, 'player'), 'player').all, false);
});

test('the horrors do not step a known piece into a two-move reach when another step is safer', () => {
  const bare = hand([['major', 5, 2], ['banner', 7, 7]], [['warlord', 2, 2], ['banner', 0, 7]]);
  const armed = hand([['major', 5, 2], ['banner', 7, 7]], [['warlord', 2, 2], ['banner', 0, 7]], { enemy: { forcedMarch: 1 } });
  armed.uses.enemy.forward = 1;
  const score = (s, r, c) => AI.scoreMoves(Engine.viewFor(s, 'player'), { noise: false }).find(x => x.m.r === r && x.m.c === c).s;
  const gap = s => score(s, 5, 1) - score(s, 4, 2);
  assert.ok(gap(armed) > gap(bare), 'The Hobnailed Boots makes the square two away from their 7 worse');
});

test('The Gatling Crank: opposite sides pin, a short side is spared, and two passes end the fight', () => {
  const s = hand(
    [['runner', 4, 2], ['runner', 4, 4], ['banner', 5, 5]],
    [['captain', 4, 3], ['runner', 1, 0], ['runner', 1, 5], ['banner', 0, 5]],
    { player: { pinningFire: 1 } });
  const pinned = Engine.movesFor(s, Engine.byId(s, 'e0'));
  assert.ok(pinned.length && pinned.every(m => m.pinned && (m.attack === 'p0' || m.attack === 'p1')));
  assert.equal(Engine.legalMoves(s, 'enemy').some(m => m.pass), false);
  s.mods.player.pinningFire = 0;
  const few = hand(
    [['runner', 4, 2], ['runner', 4, 4], ['banner', 5, 5]],
    [['captain', 4, 3], ['runner', 1, 0], ['banner', 0, 5]],
    { player: { pinningFire: 1 } });
  assert.equal(Engine.pinOf(few, Engine.byId(few, 'e0')), null);
  const both = hand(
    [['runner', 5, 3], ['mine', 4, 2], ['mine', 4, 4], ['banner', 5, 5]],
    [['runner', 4, 3], ['mine', 5, 2], ['mine', 5, 4], ['banner', 0, 5]],
    { player: { pinningFire: 3 }, enemy: { pinningFire: 3 } });
  assert.ok(Engine.legalMoves(both, 'player').some(m => m.pass));
  Engine.applyMove(both, { pass: true });
  assert.equal(both.phase, 'battle');
  assert.equal(both.turn, 'enemy');
  const end = Engine.applyMove(both, { pass: true });
  assert.equal(end.pass, true);
  assert.deepEqual(end.shares, { player: 1, enemy: 1 });
  assert.equal(both.phase, 'over');
  assert.equal(both.reason, 'turns');
  const diag = hand(
    [['runner', 3, 2], ['runner', 5, 4], ['banner', 5, 0]],
    [['captain', 4, 3], ['runner', 0, 1], ['runner', 0, 5], ['banner', 0, 0]],
    { player: { pinningFire: 1 } });
  assert.equal(Engine.pinOf(diag, Engine.byId(diag, 'e0')), null);
  diag.mods.player.pinningFire = 2;
  assert.ok(Engine.pinOf(diag, Engine.byId(diag, 'e0')));
  const freeze = hand(
    [['runner', 4, 2], ['runner', 4, 4], ['banner', 5, 5]],
    [['captain', 4, 3], ['runner', 1, 0], ['runner', 1, 5], ['banner', 0, 5]],
    { player: { pinningFire: 4 } });
  assert.deepEqual(Engine.movesFor(freeze, Engine.byId(freeze, 'e0')), []);
  assert.equal(Engine.viewFor(freeze, 'enemy').pieces.find(p => p.id === 'e0').pinned, true);
});

test('The Storming Ladder: a kill may step one square or stay, and the step stays face up', () => {
  const s = hand(
    [['captain', 4, 2], ['banner', 5, 5]],
    [['major', 3, 2], ['runner', 0, 1], ['banner', 0, 5]],
    { player: { breakthrough: 1 } });
  Engine.byId(s, 'p0').quirks = ['shade'];
  const ev = go(s, 'p0', 3, 2);
  assert.equal(ev.extraMove, undefined);
  assert.equal(s.extra.player.src, 'breakthrough');
  assert.equal(s.uses.player.breakthrough, 1);
  assert.equal(Engine.byId(s, 'p0').revealed, false);
  go(s, 'p0', 2, 2);
  assert.equal(Engine.byId(s, 'p0').r, 2);
  assert.equal(Engine.byId(s, 'p0').c, 2);
  assert.equal(Engine.byId(s, 'p0').revealed, true);
  const t = hand(
    [['captain', 4, 2], ['banner', 5, 5]],
    [['major', 3, 2], ['runner', 0, 1], ['banner', 0, 5]],
    { player: { breakthrough: 1 } });
  go(t, 'p0', 3, 2);
  assert.equal(Engine.ACTIONS.stay.canUse(Engine.viewFor(t, 'player'), 'player'), true);
  Engine.useAction(t, 'player', 'stay', null);
  assert.equal(t.extra.player, null);
  assert.equal(t.turn, 'enemy');
  assert.equal(Engine.byId(t, 'p0').r, 3);
});

test('The Signaller’s Flags: three links, a revealed target, never the Volume, and the chain ends on a move that kills nothing', () => {
  const s = hand(
    [['captain', 5, 1], ['captain', 5, 2], ['runner', 4, 0], ['banner', 5, 5]],
    [['major', 4, 1], ['major', 4, 2], ['runner', 0, 0], ['banner', 5, 3]],
    { player: { chain: 1 } });
  go(s, 'p0', 4, 1);
  assert.equal(s.extra.player.src, 'chain');
  assert.equal(s.uses.player.chain, 2);
  const chain = Engine.legalMoves(s, 'player');
  assert.ok(chain.some(m => m.pieceId === 'p1' && m.attack === 'e1'));
  assert.ok(!chain.some(m => m.pieceId === 'p0'));
  assert.ok(!chain.some(m => m.attack === 'e3'));
  Engine.byId(s, 'e1').revealed = false;
  assert.ok(!Engine.legalMoves(s, 'player').some(m => m.attack === 'e1'));
  Engine.byId(s, 'e1').revealed = true;
  go(s, 'p1', 4, 2);
  assert.equal(s.extra.player && s.extra.player.src, 'chain');
  go(s, 'p2', 5, 0);
  assert.equal(s.turn, 'enemy');
  assert.equal(s.uses.player.chain, 1);
  assert.ok(!s.extra.player);
});

test('The Storming Ladder resolves before Chain, and Stay still leaves the chain', () => {
  const s = hand(
    [['captain', 4, 2], ['runner', 5, 0], ['banner', 5, 5]],
    [['major', 3, 2], ['runner', 0, 2], ['banner', 0, 5]],
    { player: { breakthrough: 1, chain: 1 } });
  go(s, 'p0', 3, 2);
  assert.equal(s.extra.player.src, 'breakthrough');
  assert.equal(s.uses.player.chain, 3);
  go(s, 'p0', 2, 2);
  assert.equal(s.extra.player.src, 'chain');
  assert.equal(s.uses.player.chain, 2);
  const t = hand(
    [['captain', 4, 2], ['runner', 5, 0], ['banner', 5, 5]],
    [['major', 3, 2], ['runner', 0, 2], ['banner', 0, 5]],
    { player: { breakthrough: 1, chain: 1 } });
  go(t, 'p0', 3, 2);
  Engine.useAction(t, 'player', 'stay', null);
  assert.equal(t.extra.player.src, 'chain');
  assert.equal(t.turn, 'player');
});

test('The Lowell Mill Bell adds two places for the low ranks, and the Regulars’ Manual draws back only from a field of ten', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy' });
  assert.equal(Run.fieldCap(run), 13);
  Run.giveRelic(run, 'human_wave');
  assert.equal(Run.fieldCap(run), 15);
  run.act = 1; run.newFloor = false; run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  for (let i = 0; i < 13; i++) run.army.push({ uid: 'h' + i, type: 'major', quirks: [] });
  run.army.push({ uid: 'lite', type: 'runner', quirks: [] }, { uid: 'off', type: 'warlord', quirks: [] }, { uid: 'trap', type: 'mine', quirks: [] });
  run.fight.lineup = run.army.filter(u => u.uid.startsWith('h')).map(u => u.uid);
  assert.match(Run.benchAddWhy(run, 'off'), /Lowell Mill Bell/);
  assert.match(Run.benchAddWhy(run, 'trap'), /Lowell Mill Bell/);
  assert.equal(Run.benchAddWhy(run, 'lite'), null);
  assert.equal(Run.benchAdd(run, 'lite'), true);
  Run.giveRelic(run, 'professional_army');
  assert.ok(!run.relics.includes('human_wave'));
  assert.equal(Run.fieldCap(run), 13);
  const small = Run.newRun({ seed: 5, start: 'grandarmy' });
  Run.giveRelic(small, 'professional_army');
  small.act = 1; small.newFloor = false; small.map.rows[0][0].kind = 'fight';
  Run.enterNode(small, small.map.rows[0][0].id);
  small.fight.lineup = small.fight.lineup.slice(0, 10);
  assert.equal(Run.lockLineup(small), true);
  Run.beginFight(small);
  assert.equal(small.fight.game.mods.player.armyWithdraw, 3);
  const wide = Run.newRun({ seed: 6, start: 'grandarmy' });
  while (wide.army.length <= 10) Run.addUnit(wide, 'runner');
  Run.giveRelic(wide, 'professional_army');
  wide.act = 1; wide.newFloor = false; wide.map.rows[0][0].kind = 'fight';
  Run.enterNode(wide, wide.map.rows[0][0].id);
  Run.lockLineup(wide); Run.beginFight(wide);
  assert.equal(Engine.copies(wide.fight.game.mods.player, 'armyWithdraw'), 0);
  const lost = hand(
    [['major', 4, 2], ['banner', 5, 5]],
    [['captain', 3, 2], ['runner', 0, 1], ['banner', 0, 5]],
    { player: { armyWithdraw: 3 } });
  const ev = go(lost, 'p0', 3, 2);
  assert.equal(ev.attack.result, 'withdrew');
  assert.equal(lost.uses.player.armyWithdraw, 2);
  assert.equal(Engine.byId(lost, 'p0').alive, true);
  const trap = hand(
    [['major', 4, 2], ['banner', 5, 5]],
    [['mine', 3, 2], ['runner', 0, 1], ['banner', 0, 5]],
    { player: { armyWithdraw: 3 } });
  const tv = go(trap, 'p0', 3, 2);
  assert.equal(tv.attack.result, 'defender');
  assert.equal(trap.uses.player.armyWithdraw, 3);
  assert.equal(C.RELICS.pinning_fire.stack.line(2), 'The Gatling Crank x2: diagonal pairs pin too, and only a side\'s last mover is spared.');
  // The Storming Ladder and the Signaller’s Flags became tactics (docs/ENGINE_REWORK.md 9.1).
  assert.equal(C.TACTICS.breakthrough.stack.line(2), 'Breakthrough x2: four times a fight, a piece that destroys a horror by attacking gets a maneuver.');
  assert.equal(C.TACTICS.chain_of_command.stack.line(2), 'Chain of Command x2: six times a fight, a horror destroyed by attacking gives a piece a tactical action.');
  assert.match(C.RELICS.human_wave.stack.line(2), /two places beyond your usual line, open to your 1s, 2s and 3s/);
  assert.equal(C.RELICS.professional_army.stack.line(2), 'The Regulars’ Manual x2: field 10 or fewer, and six times a fight a losing attack draws back.');
  Run.giveRelic(small, 'professional_army');
  assert.equal(small.relics.filter(id => id === 'professional_army').length, 2);
});
