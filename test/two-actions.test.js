'use strict';
/* The two actions (the owner, 9 Dec 2026; js/grants.js twoActions, docs/ACTION_ECONOMY.md section 15): every extra action a
 * relic, ability, rite or rule gives is a maneuver (a move that does not attack; a runner runs) or a tactical action (a
 * move, an attack, or an action), a kept step is a kept maneuver, relics have no once-a-turn limits and ask for no piece
 * that has not moved this turn, and only a loop is stopped. Built positions on the 6x6 skirmish board (lakes at (2,1)
 * (3,1) (2,4) (3,4)); the player's back row is row 5. The classic rules (no twoActions) still play as they did. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
require('../js/run.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  s.phase = 'battle';
  s.turn = 'player';
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces.filter(q => q.owner === side)) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, mods || {});
  Engine.fillUses(s);
  return s;
}
const TWO = { xf_grants: 1, xf_twoActions: 1 };
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const queue = s => ((s.memo.player && s.memo.player.xQueue) || {}).list || [];
const legalOf = (s, id) => Engine.legalMoves(s, 'player').filter(m => m.pieceId === id);

test('the rule is a flag of the core group, played in every descent, and the two kinds are in the registry', () => {
  assert.equal(Engine.XFLAGS.twoActions.group, 'core');
  assert.ok(Engine.standardFlags().includes('twoActions'));
  assert.ok(!Engine.XFLAGS.twoActions.standard, 'not one of the three that bank no action');
  assert.equal(Engine.GRANT_TYPES.maneuver.name, 'Maneuver');
  assert.equal(Engine.GRANT_TYPES.tactical.name, 'Tactical action');
  assert.equal(Engine.actionKind({ type: 'step', oneStep: true, noAttack: true }), 'maneuver');
  assert.equal(Engine.actionKind({ type: 'move', noAttack: true }), 'maneuver');
  assert.equal(Engine.actionKind({ type: 'strike', attackOnly: true }), 'tactical');
  assert.equal(Engine.actionKind({ type: 'act' }), 'tactical');
  assert.equal(Engine.actionKind({ type: 'command' }), 'tactical');
  assert.equal(Engine.actionKind({ type: 'move' }), 'tactical', 'a Move that may attack (the Deathless) is a tactical action');
  assert.equal(Engine.actionKind({ type: 'advance', then: { attackOnly: true } }), 'maneuver');
  assert.equal(Engine.actionKind({ type: 'recon' }), 'recon');
});

test('a Step is armed as a maneuver: a runner runs, nothing attacks; in the classic rules it is one square', () => {
  const pos = () => [[['runner', 5, 0], ['captain', 5, 3], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]]];
  const s = hand(...pos(), TWO);
  assert.ok(Engine.armExtra(s, 'player', { lock: { only: 'p0' }, oneStep: true, noAttack: true, src: 'officersGuard', type: 'step', optional: true }));
  assert.equal(armed(s).type, 'maneuver');
  assert.ok(!armed(s).oneStep);
  const ms = legalOf(s, 'p0');
  assert.ok(ms.some(m => m.r === 1 && m.c === 0), 'the runner may run four squares');
  assert.ok(!ms.some(m => m.attack), 'a maneuver never attacks');
  const k = hand(...pos(), { xf_grants: 1 });
  assert.ok(Engine.armExtra(k, 'player', { lock: { only: 'p0' }, oneStep: true, noAttack: true, src: 'officersGuard', type: 'step', optional: true }));
  assert.deepEqual(legalOf(k, 'p0').map(m => [m.r, m.c]).sort(), [[4, 0], [5, 1]].sort(), 'classic: one square');
});

test('a Strike is armed as a tactical action: the piece may move without attacking, or attack any horror it reaches', () => {
  const pos = () => [[['captain', 3, 2], ['banner', 5, 5]], [['major', 2, 2], ['sapper', 3, 3], ['banner', 0, 5]]];
  const s = hand(...pos(), TWO);
  assert.ok(Engine.armExtra(s, 'player', { lock: { only: 'p0' }, attackOnly: true, targetId: 'e0', src: 'secondsCard', type: 'strike', optional: true }));
  assert.equal(armed(s).type, 'tactical');
  const ms = legalOf(s, 'p0');
  assert.ok(ms.some(m => !m.attack), 'it may move');
  assert.ok(ms.some(m => m.attack && m.r === 3 && m.c === 3), 'and attack a horror it was not named for');
  const k = hand(...pos(), { xf_grants: 1 });
  assert.ok(Engine.armExtra(k, 'player', { lock: { only: 'p0' }, attackOnly: true, targetId: 'e0', src: 'secondsCard', type: 'strike', optional: true }));
  assert.deepEqual(legalOf(k, 'p0').map(m => [m.r, m.c]), [[2, 2]], 'classic: the named horror alone');
});

test('a kept step drawn (J) is a kept maneuver: a runner runs to any square of its run, and its run shows its reach', () => {
  const s = hand([['runner', 5, 0], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 5]], TWO);
  s.memo.player.bank = [{ src: 'commonMan', type: 'step', by: 'p0', free: true }];
  const ts = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player');
  assert.ok(ts.some(t => t.r === 1 && t.c === 0), 'the run to row 1 is offered');
  const ev = Engine.useAction(s, 'player', 'drawBanked', ts.find(t => t.r === 1 && t.c === 0));
  assert.ok(ev);
  const p = Engine.byId(s, 'p0');
  assert.deepEqual([p.r, p.c], [1, 0]);
  assert.ok(p.movedFar && p.far === 4, 'a run of four squares, seen as a run');
  // A trap keeps its one square.
  const t = hand([['mine', 4, 0], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 5]], TWO);
  t.memo.player.bank = [{ src: 'livingPerimeter', type: 'step', by: 'p0', free: true }];
  const tt = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(t, 'player'), 'player');
  assert.ok(tt.length && tt.every(x => Math.abs(x.r - 4) + Math.abs(x.c) === 1), 'a trap steps one square');
});

test('the Relay Baton has no once a turn: every 2, 3 or 4 that moves gives another piece a maneuver, one for each copy', () => {
  const s = hand([['sapper', 5, 0], ['runner', 5, 2], ['major', 5, 3], ['colonel', 4, 5], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]],
    Object.assign({ relayBaton: 2 }, TWO));
  go(s, 'p0', 4, 0);   // the 3 moves: two maneuvers, one armed and one waiting
  assert.equal(armed(s).src, 'relayBaton');
  assert.equal(armed(s).type, 'maneuver');
  assert.deepEqual(armed(s).lock, { not: ['p0'] });
  assert.equal(queue(s).length, 1);
  go(s, 'p2', 4, 3);   // a move under the Baton never sets the Baton off again
  assert.equal(armed(s).src, 'relayBaton', 'the second copy armed');
  assert.equal(queue(s).length, 0);
  // the runner that moved under the first copy may move again under the second: no "that has not moved this turn".
  assert.ok(legalOf(s, 'p2').length > 0, 'a piece that moved may act again');
});

test('the loop breaker: a source that would grant again from a board it already granted from this turn is refused', () => {
  const s = hand([['captain', 5, 0], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 5]], TWO);
  const x = () => ({ lock: { only: 'p0' }, src: 'rearguardFlask', type: 'act', optional: true });
  assert.equal(Engine.armRefusal(s, 'player', x()), null);
  assert.ok(Engine.armExtra(s, 'player', x()));
  // Copies given at once share their move: the second copy of the same firing is no loop.
  assert.ok(Engine.armExtra(s, 'player', x()), 'queued');
  assert.equal(queue(s).length, 1);
  s.extra.player = null;
  s.memo.player.xQueue.list = [];
  // A move later the board is as it was when the flask gave its action: nothing new has happened, so the turn would go round.
  s.movedThisTurn.player = ['p0'];
  assert.equal(Engine.armRefusal(s, 'player', x()), 'a loop');
  assert.equal(Engine.armExtra(s, 'player', x()), false);
  assert.equal(Engine.armRefusal(s, 'player', Object.assign(x(), { src: 'bugle' })), null, 'another source is no loop');
  // A new board: it may give again.
  Engine.byId(s, 'p0').r = 4;
  assert.equal(Engine.armRefusal(s, 'player', x()), null);
  // The classic rules have no loop breaker (their once-a-turn limits do the work).
  const k = hand([['captain', 5, 0], ['banner', 5, 5]], [['major', 0, 3], ['banner', 0, 5]], { xf_grants: 1 });
  assert.ok(Engine.armExtra(k, 'player', x()));
  k.extra.player = null;
  k.movedThisTurn.player = ['p0'];
  assert.equal(Engine.armRefusal(k, 'player', x()), null);
});

test('the Signaller’s Flags ask for no piece that has not moved this turn: the piece that destroyed may act again', () => {
  const pos = () => [[['captain', 4, 2], ['major', 5, 0], ['banner', 5, 5]], [['sapper', 3, 2], ['major', 0, 4], ['banner', 0, 0]]];
  const s = hand(...pos(), Object.assign({ chain: 1, xf_chainCommand: 1 }, TWO));
  Engine.fillUses(s);
  go(s, 'p0', 3, 2);           // the captain destroys the sapper
  const x = armed(s);
  assert.ok(x && x.src === 'chain', 'the Flags give an action');
  assert.equal(x.type, 'tactical');
  assert.ok(legalOf(s, 'p0').length > 0, 'the piece that moved this turn may take it');
  const k = hand(...pos(), { chain: 1, xf_chainCommand: 1, xf_grants: 1 });
  Engine.fillUses(k);
  go(k, 'p0', 3, 2);
  // Classic: a Strike by a piece that has not moved; the 5 has nothing to strike, so the Flags give nothing.
  assert.ok(!(armed(k) && legalOf(k, 'p0').length), 'classic: the piece that destroyed may not take it');
});

test('the cards say it: no relic offered prints "once a turn", "free step" or "has not moved" but the kept exceptions', () => {
  C.applyRevisions(Object.fromEntries(Engine.standardFlags().map(k => [k, 1])));
  const KEPT = new Set(['spirit_trumpet', 'mares_bridle', 'stalemate_bell', 'martyrs_testament', 'never_relent', 'rolling_advance',
    'counterintelligence', 'elastic_defense', 'curators_shelfmark']);
  const bad = [];
  for (const [id, r] of Object.entries(C.RELICS)) {
    if ((C.RETIRED_RELICS && C.RETIRED_RELICS[id]) || KEPT.has(id)) continue;
    const t = [r.text, r.stack && r.stack.line && r.stack.line(2), r.howto].filter(Boolean).join(' ');
    if (/once a turn|once a round|free step|has not moved|have not moved|times a turn/i.test(t)) bad.push(id + ': ' + t.slice(0, 120));
  }
  assert.deepEqual(bad, []);
});
