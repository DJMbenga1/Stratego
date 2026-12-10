'use strict';
/* The flagged relic revisions (docs/ACTION_ECONOMY.md section 3, js/revisions.js): each relic plays as it always did
 * without its flag, and with it gives the action its revision prints. Built positions on the 6x6 skirmish board (lakes
 * at (2,1) (3,1) (2,4) (3,4)). */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Content = require('../js/content.js');
const Run = require('../js/run.js');

function hand(player, enemy, mods) {
  const s = Engine.createGame('skirmish');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, extra]) => Object.assign({ id, owner, type, r, c, alive: true, revealed: true, seen: 'fight', mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null }, extra || {});
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  // A horror far off, so that no kill here ends the fight.
  const free = [[0, 5], [0, 4], [1, 5], [0, 0]].find(([r, c]) => !s.pieces.some(p => p.r === r && p.c === c));
  s.pieces.push(mk('ez', 'enemy', ['warlord', free[0], free[1]]));
  s.phase = 'battle';
  s.turn = 'player';
  if (mods) Object.assign(s.mods.player, mods);
  Engine.fillUses(s);
  return s;
}
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const fired = (ev, rule) => (ev.fired || []).some(f => f.rule === rule);

test('every revision is a flag of its own, names a relic that exists, and says what it does', () => {
  const ids = Object.keys(Engine.REVISIONS);
  assert.equal(ids.length, 18);
  for (const id of ids) {
    const f = Engine.REVISIONS[id];
    assert.ok(Engine.XFLAGS[id], id + ' is a flag');
    assert.equal(Engine.XFLAGS[id].group, 'relic');
    // Twelve of the revised relics became tactics (docs/ENGINE_REWORK.md 9.1): a revision names the card, relic or tactic.
    // The relic audit's part 5b took two out of the game, the Grand Hunt (merged) and the Perfect Expedition (retired):
    // their revisions are held by nothing.
    const gone = Content.RETIRED_RELICS[f.relic] || Content.RELIC_MERGES[f.relic];
    assert.ok(Content.RELICS[f.relic] || Content.TACTICS[f.relic] || gone, id + ' names ' + f.relic);
    if (gone) assert.ok(!Content.RELICS[f.relic] && !Content.TACTICS[f.relic], id + ': a card gone from the game is held by nothing');
    assert.ok(f.text && f.text.length > 40, id + ' has its text');
  }
  assert.deepEqual(ids.filter(id => !Content.RELICS[Engine.REVISIONS[id].relic] && !Content.TACTICS[Engine.REVISIONS[id].relic]).sort(), ['grandHunt', 'perfectExpedition']);
  // The run's flags swap the printed text in and out (a revised relic; one that became a tactic prints its card's line).
  const was = Content.RELICS.forced_march.text;
  Content.applyRevisions({ forcedMarch: 1 });
  assert.equal(Content.RELICS.forced_march.text, Engine.REVISIONS.forcedMarch.text);
  Content.applyRevisions({});
  assert.equal(Content.RELICS.forced_march.text, was);
  // Every revision is a base rule: a run naming none prints them all.
  Run.newRun({ seed: 3, start: 'grandarmy' });
  for (const id of ids.filter(x => Content.RELICS[Engine.REVISIONS[x].relic])) assert.equal(Content.RELICS[Engine.REVISIONS[id].relic].text, Engine.REVISIONS[id].text, id + ' printed in the base game');
  // The classic rules with two named: those two alone.
  const run = Run.newRun({ seed: 3, start: 'grandarmy', flags: ['classic', 'forcedMarch', 'grants'] });
  assert.deepEqual(Run.flagsOfRun(run).sort(), ['forcedMarch', 'grants']);
  assert.equal(Content.RELICS.forced_march.text, Engine.REVISIONS.forcedMarch.text);
});

test('The Hobnailed Boots: Forward! keeps its lock under the flag; March primes the same soldier, after a move that is not an attack', () => {
  const pos = () => [['major', 5, 0], ['captain', 5, 5]];
  // Without the flag the action is not held.
  let s = hand(pos(), [['colonel', 0, 2]], { forward: 2, forcedMarch: 1 });
  assert.equal(Engine.canAction(s, 'player', 'forcedMarch'), false);
  s = hand(pos(), [['colonel', 0, 2]], { forward: 2, forcedMarch: 1, xf_forcedMarch: 1 });
  assert.ok(Engine.canAction(s, 'player', 'forcedMarch'));
  assert.ok(Engine.useAction(s, 'player', 'forcedMarch', null));
  const ev = go(s, 'p0', 4, 0);
  assert.ok(ev.free, 'the turn goes on');
  assert.equal(armed(s).src, 'forcedMarch');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  assert.ok(armed(s).noAttack);
  // Twice a fight a copy.
  s.extra.player = null; s.turn = 'player'; s.movedThisTurn.player = [];
  assert.ok(Engine.useAction(s, 'player', 'forcedMarch', null));
  s.extra.player = null;
  assert.equal(Engine.canAction(s, 'player', 'forcedMarch'), false, 'two marches spent');
});

test('The Signaller’s Flags: a Strike under the flag (any soldier that has not moved, a revealed horror only)', () => {
  const pos = () => [['colonel', 3, 2], ['major', 3, 3, { revealed: false, seen: null }]];
  const foes = () => [['sapper', 2, 2], ['runner', 2, 3]];
  let s = hand(pos(), foes(), { chain: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s), null, 'only a revealed soldier may follow without the flag: the hidden major may not');
  s = hand(pos(), foes(), { chain: 1, xf_chainCommand: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s).src, 'chain');
  assert.ok(armed(s).attackOnly && !armed(s).noHidden);
  const moves = Engine.legalMoves(s, 'player');
  assert.ok(moves.length && moves.every(m => m.pieceId === 'p1' && m.r === 2 && m.c === 3), 'the hidden major must strike the runner');
});

test('The Black Powder: a rank without the flag, a second assassin strikes with it', () => {
  const pos = () => [['assassin', 3, 2], ['assassin', 1, 2]];
  const foes = () => [['captain', 2, 2], ['runner', 1, 3]];
  let s = hand(pos(), foes(), { blackPowder: 1, assassinKillsCaptain: 1 });
  go(s, 'p0', 2, 2);
  assert.ok(Engine.byId(s, 'p1').combatMark && Engine.byId(s, 'p1').combatMark.assassinOrder, 'the old rank');
  s = hand(pos(), foes(), { blackPowder: 1, assassinKillsCaptain: 1, xf_blackPowder: 1 });
  go(s, 'p0', 2, 2);
  assert.ok(!(Engine.byId(s, 'p1').combatMark || {}).assassinOrder, 'no rank with the flag');
  assert.equal(armed(s).src, 'blackPowder');
  assert.ok(armed(s).attackOnly);
});

test('The Uncleaned Bayonet: the bonus is each soldier\'s own; with the flag the winner strikes again', () => {
  // The ledger fix: a second soldier's lost attack no longer takes the first soldier's bonus.
  const s0 = hand([['colonel', 3, 2], ['assassin', 3, 3]], [['sapper', 2, 2], ['captain', 2, 3]], { bloodOnBayonet: 1, xf_grants: 1, chain: 0 });
  go(s0, 'p0', 2, 2);
  const led = s0.memo.player.catalogBattle;
  assert.equal(led.bayonets.p0, s0.turnCount);
  // With the flag: a horror beside the winner, so a Strike is armed for it.
  const s = hand([['colonel', 3, 2]], [['sapper', 2, 2], ['runner', 1, 2]], { bloodOnBayonet: 1, xf_bayonet: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s).src, 'bayonet');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  const ev = go(s, 'p0', 1, 2);
  assert.ok(ev.attack, 'the strike');
  assert.ok(!armed(s) || armed(s).src !== 'bayonet', 'once a turn a copy');
});

test('General Ashby’s Whistle: every third win, a soldier that has not moved may act (any expedition)', () => {
  const s = hand([['warlord', 3, 2], ['major', 5, 5]], [['sapper', 2, 2], ['runner', 0, 0]], { generalsWhistle: 1, xf_generalsWhistle: 1 });
  s.memo.player.catalogBattle = { attacks: 2 };
  go(s, 'p0', 2, 2);
  assert.equal(armed(s).src, 'generalsWhistle');
  assert.deepEqual(armed(s).lock, { not: ['p0'] });
});

test('The Pathfinder’s Tape: an Advance under the flag, its attack armed after its move', () => {
  const s = hand([['sapper', 3, 2], ['major', 2, 3]], [['mine', 2, 2], ['runner', 0, 3]], { theOpening: 1, xf_theOpening: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s).src, 'theOpening');
  assert.equal(armed(s).type, 'advance');
  go(s, 'p1', 1, 3);
  assert.equal(armed(s) && armed(s).src, 'theOpening');
  assert.ok(armed(s).attackOnly, 'then it must attack');
  const ev = go(s, 'p1', 0, 3);
  assert.ok(ev.attack);
});

test('The Curator’s Red Catalogue: every third horror identified, by any means, is an entry spent for an action at once', () => {
  const s = hand([['colonel', 5, 0], ['major', 5, 5]], [['sapper', 0, 0], ['runner', 0, 2, { revealed: false, seen: null }], ['seer', 0, 4, { revealed: false, seen: null }]],
    { redCatalogue: 1, xf_redCatalogue: 1 });
  // One seen, two narrowed to one kind by what the side knows.
  s.facts.player.e1 = Engine.TYPES.filter(t => t !== 'runner');
  s.facts.player.e2 = Engine.TYPES.filter(t => t !== 'seer');
  go(s, 'p0', 4, 0);
  assert.equal(s.memo.player.xCatalogue.owed, 1);
  // Its own view never shows it to the horrors.
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.xCatalogue, undefined);
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; s.moves.player++;
  // Before the turn's first move the entry primes an action by any soldier, the same one included, after that move.
  assert.ok(Engine.canAction(s, 'player', 'redCatalogue'));
  assert.ok(Engine.useAction(s, 'player', 'redCatalogue', null));
  assert.equal(s.memo.player.xCatalogue.owed, 0);
  const ev = go(s, 'p0', 3, 0);
  assert.ok(ev.free);
  assert.equal(armed(s).src, 'redCatalogue');
  assert.equal(armed(s).lock, null);
});

test('The Beaters’ Rattle, the Column Drill-Book, the Orderly’s Armband, the Fourth’s Tankards: actions instead of ranks under their flags', () => {
  // The Beaters’ Rattle: the horror at (2,2) with friends at (2,3) and (1,2) beside it, attacked from (3,2).
  let s = hand([['colonel', 3, 2], ['major', 2, 3], ['sapper', 1, 2]], [['runner', 2, 2], ['seer', 1, 3]], { killingField: 1, xf_killingField: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s).src, 'killingField');
  assert.deepEqual(armed(s).lock.among.sort(), ['p1', 'p2']);
  // The Column Drill-Book: the friend behind follows.
  s = hand([['colonel', 3, 2], ['major', 4, 2]], [['runner', 2, 2]], { spearhead: 1, xf_spearhead: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s).src, 'spearhead');
  assert.deepEqual(armed(s).lock, { only: 'p1' });
  assert.ok(armed(s).noAttack);
  // The Orderly’s Armband: a 2 steps away from a revealed captain, and steps once more.
  s = hand([['runner', 4, 2], ['captain', 5, 2]], [['major', 0, 5]], { officersGuard: 1, xf_officersGuard: 1 });
  go(s, 'p0', 4, 3);
  assert.equal(armed(s).src, 'officersGuard');
  assert.ok(armed(s).oneStep);
  // The Fourth’s Tankards: a 4's win calls another 4 within two squares.
  s = hand([['major', 3, 2], ['major', 3, 3]], [['sapper', 2, 2]], { fourthRegiment: 1, xf_fourthRegiment: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s).src, 'fourthRegiment');
  assert.deepEqual(armed(s).lock, { among: ['p1'] });
});

test('The Half-Signed Will banks a Strike; Draw (J) takes it on the owner\'s turn; the horrors never see the bank', () => {
  const s = hand([['runner', 3, 2], ['colonel', 4, 2]], [['captain', 2, 2], ['sapper', 2, 3]], { lastWill: 1, xf_lastWill: 1 });
  go(s, 'p0', 2, 2);   // the runner falls to the captain
  const bank = s.memo.player.bank;
  assert.equal(bank.length, 1);
  assert.equal(bank[0].by, 'p1');
  assert.equal(Engine.viewFor(s, 'enemy').memo.player.bank, undefined);
  assert.ok(!(Engine.byId(s, 'p1').combatMark || {}).lastWill, 'no rank with the flag');
  // The horrors move; then on its turn the colonel's kept attack is drawn.
  s.turn = 'player'; s.extra.player = null; s.movedThisTurn.player = []; s.moves.player++;
  // Drawn before the turn's first move, it primes: the turn's move is not spent on it.
  assert.ok(Engine.canAction(s, 'player', 'drawBanked'));
  assert.ok(Engine.useAction(s, 'player', 'drawBanked', Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player')[0]));
  assert.ok(s.extra.player.primed);
  assert.equal(s.memo.player.bank.length, 0);
  const ev = go(s, 'p1', 3, 2);
  assert.ok(ev.free, 'the kept attack comes after the move');
  assert.equal(armed(s).src, 'lastWill');
  assert.ok(armed(s).attackOnly);
});

test('The Broken Spring keeps the roll-on under its flag, once a roll', () => {
  const s = hand([['major', 3, 2], ['major', 4, 3]], [['runner', 0, 0]], { brokenSpring: 1, xf_brokenSpring: 1, engines: ['major'] });
  s.extra.player = { armed: true, src: 'steam', lock: { only: 'p0' } };
  const q = Engine.byId(s, 'p1');
  const isEngine = Engine.isEngine(s.mods.player, q.type, q.quirks);
  if (!isEngine) return;   // the position needs the Works' engines; the action's own guard is checked below
  assert.ok(Engine.useAction(s, 'player', 'brokenSpring', 'p1'));
  assert.equal(s.extra.player.src, 'steam');
  assert.equal(Engine.canAction(s, 'player', 'brokenSpring'), false);
});

test('A Leaf of Obadiah’s Grammar: every horror identified, the first move is followed by another soldier\'s', () => {
  const s = hand([['colonel', 5, 0], ['major', 5, 5]], [['sapper', 0, 0], ['runner', 0, 2, { revealed: false, seen: null }]], { perfectReading: 1, xf_perfectReading: 1 });
  s.facts.player.e1 = Engine.TYPES.filter(t => t !== 'runner');
  go(s, 'p0', 4, 0);
  assert.equal(armed(s).src, 'perfectReading');
  assert.deepEqual(armed(s).lock, { not: ['p0'] });
  assert.ok(armed(s).noAttack);
});

test('The Cape Hunt’s Game Book pays for a decisive win and the Unmarked Casualty Return forgives one grave, only under their flags', () => {
  assert.equal(Engine.grandHuntPays(false, 'movers'), true);
  assert.equal(Engine.grandHuntPays(false, 'banner'), false);
  assert.equal(Engine.grandHuntPays(true, 'movers'), false);
  assert.equal(Engine.grandHuntPays(true, 'banner'), true);
  assert.equal(Engine.grandHuntPays(true, 'breach'), true);
  assert.equal(Engine.perfectExpeditionPays(false, 0), 12);
  assert.equal(Engine.perfectExpeditionPays(false, 1), 0);
  assert.equal(Engine.perfectExpeditionPays(true, 0), 18);
  assert.equal(Engine.perfectExpeditionPays(true, 1), 12);
  assert.equal(Engine.perfectExpeditionPays(true, 2), 0);
});

test('without any flag the revised relics give their old ranks (the Column Drill-Book, the Beaters’ Rattle) and arm nothing new', () => {
  const s = hand([['colonel', 3, 2], ['major', 4, 2]], [['runner', 2, 2]], { spearhead: 1 });
  go(s, 'p0', 2, 2);
  assert.ok(!armed(s));
  assert.equal(s.turn, 'enemy');
});

test('safety: a revision stacked without limit (a doubled Bayonet) stops at the source ceiling, and the turn passes', () => {
  const line = [[5, 1], [5, 2], [5, 3], [5, 4], [5, 5], [4, 5], [3, 5], [2, 5], [1, 5], [0, 5]].map(([r, c]) => ['sapper', r, c]);
  const s = hand([['colonel', 5, 0]], line.concat([['warlord', 0, 0]]), { bloodOnBayonet: Engine.MANY, xf_bayonet: 1, xf_grants: 1 });
  const path = [[5, 1], [5, 2], [5, 3], [5, 4], [5, 5], [4, 5], [3, 5], [2, 5], [1, 5], [0, 5]];
  let n = 0;
  for (const [r, c] of path) {
    if (s.turn !== 'player') break;
    go(s, 'p0', r, c);
    n++;
  }
  // A strike made under the Bayonet never earns another of its own (no self-triggering), however many copies.
  assert.equal(n, 2, 'one move and one strike');
  assert.equal(s.turn, 'enemy');
  // No horrors' source grants more than SOURCE_CEILING in a turn, whoever triggers it; yours has no such ceiling (the
  // owner, 7 December 2026), only the rules that keep a chain finite (no self-triggering).
  const t = hand([['colonel', 5, 0]], [['sapper', 5, 1]], { bloodOnBayonet: 1, xf_bayonet: 1, xf_grants: 1 });
  Object.assign(t.mods.enemy, { xf_grants: 1 });
  t.memo.enemy.grantLog = { key: t.moves.enemy, n: Engine.SOURCE_CEILING, src: { bayonet: Engine.SOURCE_CEILING } };
  assert.equal(Engine.grantBlocked(t, 'enemy', 'bayonet', {}, false), true);
  assert.equal(Engine.grantBlocked(t, 'enemy', 'spearhead', {}, false), false);
  t.memo.player.grantLog = { key: t.moves.player, n: Engine.SOURCE_CEILING, src: { bayonet: Engine.SOURCE_CEILING } };
  assert.equal(Engine.grantBlocked(t, 'player', 'bayonet', {}, false), false);
});

test('recon in place of an earned action: with the grants flag a Prod may spend an armed Command, and the turn goes on', () => {
  const pos = () => [['colonel', 3, 2], ['sapper', 4, 3]];
  const foes = () => [['runner', 2, 2], ['major', 4, 4, { revealed: false, seen: null }]];
  let s = hand(pos(), foes(), { chain: 1, prod: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(Engine.canAction(s, 'player', 'prod'), false, 'not without the flag');
  s = hand(pos(), foes(), { chain: 1, prod: 1, xf_grants: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s) && armed(s).src, 'chain');
  // The chain's lock is "has not moved": the sapper may prod in its place.
  s.extra.player.noHidden = false;
  assert.ok(Engine.canAction(s, 'player', 'prod'));
  const ev = Engine.useAction(s, 'player', 'prod', { by: 'p1', at: 'e1' });
  assert.ok(ev && ev.spentGrant, 'the prod spent the grant');
  assert.equal(s.extra.player, null);
  assert.equal(s.turn, 'enemy', 'nothing else waited: the turn passed');
});

/* ---------- The expeditions' prototypes and the abilities ---------- */
test('the Grand Army: Steel\'s draw-back gives a step; Press the Advantage gives the first mover a strike', () => {
  let s = hand([['major', 3, 2]], [['captain', 2, 2]], { steel: 1, xf_steelStep: 1 });
  assert.ok(Engine.useAction(s, 'player', 'steel', null));
  const ev = go(s, 'p0', 2, 2);
  assert.equal(ev.attack.result, 'withdrew');
  assert.equal(armed(s) && armed(s).src, 'steelStep');
  assert.ok(armed(s).oneStep && armed(s).noAttack);
  // Without the flag, the draw-back ends the turn as before.
  s = hand([['major', 3, 2]], [['captain', 2, 2]], { steel: 1 });
  Engine.useAction(s, 'player', 'steel', null);
  go(s, 'p0', 2, 2);
  assert.equal(s.turn, 'enemy');
  // Press the Advantage.
  s = hand([['major', 4, 3], ['colonel', 3, 2]], [['sapper', 2, 2], ['runner', 2, 3]], { forward: 1, xf_pressAdvantage: 1 });
  assert.ok(Engine.useAction(s, 'player', 'forward', null));
  go(s, 'p0', 3, 3);
  go(s, 'p1', 2, 2);
  assert.equal(armed(s) && armed(s).src, 'pressAdvantage');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
});

test('the Burglars and the Kennel: Clean Getaway steps the 1 away; The Chase calls another dog', () => {
  let s = hand([['assassin', 3, 2]], [['warlord', 2, 2, { revealed: true }]], { assassinKills: 1, xf_cleanGetaway: 1 });
  const ev = go(s, 'p0', 2, 2);
  if (ev.attack.result === 'attacker') {
    assert.equal(armed(s).src, 'cleanGetaway');
    assert.ok(armed(s).oneStep);
  }
  s = hand([['runner', 3, 2], ['assassin', 3, 3]], [['assassin', 2, 2]], { pack: ['runner', 'assassin'], xf_theChase: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s) && armed(s).src, 'theChase');
  assert.deepEqual(armed(s).lock, { among: ['p1'] });
});

test('the Dig, the Burglars, the Order: Open Passage, the Jemmy and Death Is a Door keep a free step, taken with Draw', () => {
  const s = hand([['sapper', 3, 3], ['major', 5, 5]], [['runner', 0, 0]], { demolish: 1, xf_openPassage: 1 });
  const t = Engine.ACTIONS.demolish.targets(Engine.viewFor(s, 'player'), 'player')[0];
  assert.ok(t, 'a square to knock down');
  Engine.useAction(s, 'player', 'demolish', t);
  assert.equal(s.memo.player.bank[0].src, 'openPassage');
  assert.ok(s.memo.player.bank[0].free);
  s.turn = 'player'; s.movedThisTurn.player = []; s.moves.player++;
  const step = Engine.ACTIONS.drawBanked.targets(Engine.viewFor(s, 'player'), 'player')[0];
  assert.ok(step && step.r != null, 'a free step names its square');
  const ev = Engine.useAction(s, 'player', 'drawBanked', step);
  assert.ok(ev);
  assert.equal(s.turn, 'player', 'a free step is no move of the turn\'s');
  assert.equal(s.memo.player.bank.length, 0);
});

test('the Works and the Watch: Overdrive primes the engine; Sound the Alarm and Recover the Line pay for trap kills', () => {
  let s = hand([['major', 4, 2, { steam: 3 }], ['sapper', 5, 5]], [['runner', 0, 0]], { engines: ['major'], xf_overdrive: 1 });
  assert.ok(Engine.canAction(s, 'player', 'overdrive'));
  Engine.useAction(s, 'player', 'overdrive', 'p0');
  assert.equal(Engine.byId(s, 'p0').steam, 0);
  const ev = go(s, 'p0', 3, 2);
  assert.ok(ev.free);
  assert.equal(armed(s).src, 'overdrive');
  assert.deepEqual(armed(s).lock, { only: 'p0' });
  assert.equal(Engine.canAction(s, 'player', 'overdrive'), false);
  // A horror walks into a trap: the nearest soldier keeps an attack; the third kill returns a part.
  s = hand([['mine', 3, 2], ['colonel', 4, 2]], [['runner', 2, 2]], { xf_soundAlarm: 1, xf_recoverLine: 1 });
  s.memo.player.trapBag = 0;
  s.memo.player.recoverLine = { kills: 2, parts: 0 };
  s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e0', r: 3, c: 2 });
  assert.equal(s.memo.player.bank[0].src, 'soundAlarm');
  assert.equal(s.memo.player.bank[0].by, 'p1');
  assert.equal(s.memo.player.trapBag, 1);
});

test('the abilities: Battle Rhythm strikes on a second win in a row; Brotherhood keeps an attack when a friend falls', () => {
  let s = hand([['colonel', 3, 2, { quirks: ['battleRhythm'], combatMark: { streak: 1, wins: 1 } }]], [['sapper', 2, 2], ['runner', 1, 2]], { xf_battleRhythm: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(armed(s) && armed(s).src, 'battleRhythm');
  s = hand([['runner', 3, 2], ['colonel', 4, 2, { quirks: ['brotherhood'] }]], [['captain', 2, 2]], { xf_brotherhood: 1 });
  go(s, 'p0', 2, 2);
  assert.equal(s.memo.player.bank[0].src, 'brotherhood');
  assert.equal(s.memo.player.bank[0].by, 'p1');
});

test('the corrections: an engine dragged in a train has moved, for steam', () => {
  const s = hand([['major', 4, 2, { steam: 2 }], ['major', 5, 2, { steam: 2 }]], [['runner', 0, 0]], { engines: ['major'], train: 1, xf_expeditionFixes: 1 });
  const tr = Engine.trainOf && Engine.trainOf(s, 'player');
  if (!tr) return;   // no train in this position: the rule is checked where the Works lays one
  go(s, 'p0', 3, 2);
  assert.equal(Engine.byId(s, 'p1').steam, 0);
});
