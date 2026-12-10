'use strict';
/* Roguelike pass 2, the tools (docs/ROGUELIKE.md 5: Prodding Rod, Soft Shoes, the Netmender’s Pincers). Prodding Rod is a turn-using
 * action (Engine.ACTIONS.prod, Engine.prodOne); Soft Shoes a movement rule Deduce reads through opts.farTypes; the Netmender’s Pincers
 * (the relic audit's rework) a rank in the fight's growth, read from the squares beside the horror, so the odds, the AI
 * and the engine agree. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Players = require('../tools/playbot/players.js');
const { INFO, TYPES } = Engine;

const ARMY16 = { warlord: 1, captain: 1, colonel: 1, major: 2, sapper: 2, runner: 3, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 };
const TOOLS = { prod: true, softShoes: true, pincer: true };

/* A hand-set 8×8 fight (lakes at c4/c5 and f4/f5). army: each side's army list, defaulting to exactly what stands. */
function hand(player, enemy, mods, army) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, quirks]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: quirks || [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = (army === 'count' || !army) ? { player: count('player'), enemy: count('enemy') } : army;
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
const fired = (ev, rule) => ev.fired.filter(e => e.rule === rule);
const moveSet = (s, p) => Engine.movesFor(s, p).map(m => `${m.r},${m.c}${m.attack ? 'x' : ''}`).sort();

/* ---------- Prodding Rod ---------- */
test('Prodding Rod: your 3 prods a hidden trap beside it: the trap is revealed, the 3 is revealed, and the turn passes', () => {
  const s = hand([['sapper', 5, 3], ['banner', 7, 7], ['major', 7, 0]],
    [['mine', 4, 3], ['major', 5, 2], ['banner', 0, 0], ['runner', 0, 7]], { player: { prod: true } });
  assert.equal(s.uses.player.prod, undefined, 'no count of uses (no caps)');
  assert.equal(Engine.usesLeft(Engine.viewFor(s, 'enemy'), 'player', 'prod'), Infinity, 'held, as both sides see');
  const ts = Engine.ACTIONS.prod.targets(Engine.viewFor(s, 'player'), 'player');
  assert.deepEqual(ts, [{ by: 'p0', at: 'e0' }, { by: 'p0', at: 'e1' }]);
  const ev = Engine.prodOne(s, 'p0', 'e0');
  assert.ok(ev);
  const f = fired(ev, 'prod');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].ids, ['p0', 'e0']);
  assert.equal(f[0].data.trap, true); assert.equal(f[0].seen, 'all');
  assert.equal(Engine.byId(s, 'e0').revealed, true); assert.equal(Engine.byId(s, 'e0').seen, 'rule');
  assert.equal(Engine.byId(s, 'p0').revealed, true, 'the prodder shows itself');
  assert.equal(Engine.byId(s, 'e1').revealed, false, 'exactly one target');
  assert.equal(s.facts.player.e1, undefined);
  assert.equal(s.turn, 'enemy', 'the prod was the turn');
  assert.equal(s.moves.player, 1);
  assert.deepEqual(ev.revealCause, { p0: 'act:prod', e0: 'act:prod' });
  assert.equal(C.firedText(f[0], 'player', s), 'Prodding Rod: your Antiquarian prods the horror on d4: a trap, now revealed.');
  assert.equal(C.firedText(f[0], 'enemy', s), 'Prodding Rod: their Antiquarian prods your piece on d4: a trap, now revealed.');
  assert.equal(C.firedKind(f[0]), 'reveal');
  assert.equal(C.ruleIcon('prod', 'player', ['prodding_rod']), 'r_rod');
});

test('Prodding Rod: anything but a trap is marked "not a trap" and stays hidden; a piece with Forgery-sense may prod', () => {
  const s = hand([['major', 5, 3, ['sense']], ['banner', 7, 7], ['runner', 7, 0]],
    [['colonel', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { prod: true } }, { player: ARMY16, enemy: ARMY16 });
  const ev = Engine.prodOne(s, 'p0', 'e0');
  assert.ok(ev);
  assert.equal(Engine.byId(s, 'e0').revealed, false);
  assert.deepEqual(s.facts.player.e0, ['mine']);
  assert.deepEqual(s.factWhy.player.e0, [{ rule: 'prod', out: ['mine'] }]);
  assert.equal(C.factLine('enemy', s.factWhy.player.e0[0]), 'Prodding Rod: not a Counterfeit.');
  const f = fired(ev, 'prod')[0];
  assert.equal(f.data.sense, true);
  assert.equal(C.firedText(f, 'player', s), 'Prodding Rod: your Sexton (Forgery-sense) prods the horror on d4: not a trap.');
  assert.equal(ev.reveals.indexOf('e0'), -1);
  assert.equal(s.turn, 'enemy');
});

test('Prodding Rod: blocked without the relic, without a prodder, on a known piece, mid-turn and out of turn; never by a count', () => {
  // No relic: no uses, no action.
  let s = hand([['sapper', 5, 3], ['banner', 7, 7]], [['mine', 4, 3], ['banner', 0, 0], ['runner', 0, 7]]);
  assert.equal(Engine.canAction(s, 'player', 'prod'), false);
  assert.equal(Engine.prodOne(s, 'p0', 'e0'), null);
  // A 4 without Forgery-sense cannot prod; a known horror is not offered.
  s = hand([['major', 5, 3], ['sapper', 6, 6], ['banner', 7, 7]], [['mine', 4, 3], ['mine', 5, 6], ['banner', 0, 0], ['runner', 0, 7]], { player: { prod: true } });
  Engine.reveal(s, Engine.byId(s, 'e1'), 'fight');
  assert.deepEqual(Engine.ACTIONS.prod.targets(Engine.viewFor(s, 'player'), 'player'), []);
  assert.equal(Engine.prodOne(s, 'p0', 'e0'), null);
  assert.equal(Engine.canAction(s, 'player', 'prod'), false);
  // Not on the horrors' turn, and not after a move this turn (Forward!'s first move keeps the turn).
  s = hand([['sapper', 5, 3], ['runner', 7, 0], ['banner', 7, 7]], [['mine', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { prod: true, forward: 1 } });
  s.turn = 'enemy';
  assert.equal(Engine.prodOne(s, 'p0', 'e0'), null);
  s.turn = 'player';
  assert.ok(Engine.useAction(s, 'player', 'forward', null));
  Engine.applyMove(s, { pieceId: 'p1', r: 6, c: 0 });
  assert.equal(s.turn, 'player');
  assert.equal(Engine.canAction(s, 'player', 'prod'), false, 'a prod is a whole turn');
  // No count (no caps, 1 December 2026): a third prod in a fight, each one a turn.
  s = hand([['sapper', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['mine', 4, 3], ['mine', 5, 2], ['major', 5, 4], ['banner', 0, 0], ['runner', 0, 7]], { player: { prod: true } });
  for (const at of ['e0', 'e1', 'e2']) { assert.ok(Engine.prodOne(s, 'p0', at)); assert.equal(s.turn, 'enemy'); s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] }; }
  assert.equal(s.uses.player.prod, undefined);
  assert.equal(s.pieces.filter(p => p.owner === 'enemy' && p.revealed).length, 2, 'two traps shown; the 4 is marked not a trap');
  assert.deepEqual(s.facts.player.e2, ['mine']);
});

test('Prodding Rod runs mirrored: the horrors prod through the same action, and their AI picks a likely trap from its view', () => {
  // The horrors' 3 (known) at e5 beside two pieces of yours; your runner beside it is known, the trap is not.
  const s = hand([['mine', 3, 3], ['runner', 4, 4], ['banner', 7, 7], ['colonel', 7, 0]],
    [['sapper', 3, 4], ['banner', 0, 0], ['runner', 0, 7]], { enemy: { prod: true } });
  s.turn = 'enemy';
  Engine.reveal(s, Engine.byId(s, 'e0'), 'fight');   // its 3 already known: showing it costs nothing more
  assert.deepEqual(Engine.ACTIONS.prod.targets(Engine.viewFor(s, 'enemy'), 'enemy').map(t => t.at).sort(), ['p0', 'p1']);
  Engine.reveal(s, Engine.byId(s, 'p1'), 'fight');
  assert.deepEqual(Engine.ACTIONS.prod.targets(Engine.viewFor(s, 'enemy'), 'enemy').map(t => t.at), ['p0'], 'a known piece is not prodded');
  // To the AI, the piece at d5 is a trap one time in three and your 5 one time in three: it prods rather than gamble.
  const a = AI.chooseAction(Engine.viewFor(s, 'enemy'));
  assert.deepEqual(a, { id: 'prod', target: { by: 'e0', at: 'p0' } });
  const ev = Engine.useAction(s, 'enemy', a.id, a.target);
  assert.ok(ev);
  assert.equal(Engine.byId(s, 'p0').revealed, true);
  assert.equal(Engine.byId(s, 'e0').revealed, true);
  assert.equal(s.turn, 'player');
  assert.equal(C.firedText(fired(ev, 'prod')[0], 'player', s), 'Prodding Rod: their Hound prods your piece on d5: a trap, now revealed.');
  // The AI does not prod what cannot be a trap, nor without the relic.
  const t = hand([['runner', 3, 3], ['banner', 7, 7]], [['sapper', 3, 4], ['banner', 0, 0], ['runner', 0, 7]], { enemy: { prod: true } });
  t.turn = 'enemy'; Engine.byId(t, 'p0').moved = true;
  assert.equal(AI.chooseAction(Engine.viewFor(t, 'enemy')), null);
  const u = hand([['mine', 3, 3], ['banner', 7, 7], ['runner', 7, 0]], [['sapper', 3, 4], ['banner', 0, 0], ['runner', 0, 7]]);
  u.turn = 'enemy';
  assert.equal(AI.chooseAction(Engine.viewFor(u, 'enemy')), null);
});

test('Prodding Rod in a run: a prodded trap costs the sighting’s sanity and is tallied for the end card; the horrors move next', () => {
  // The classic rules (combat {}): a prod is the turn. The combat rules (the game's): it is the turn's tactical action.
  for (const combat of [{}, null]) {
    // A seed whose layout leaves a 3 of yours a free square beside it (pass 3: 13 fielded, so which 3 has room depends on
    // the layout; since the AI pass the setups draw on the fight's own seed, so the layout is searched for).
    let run, g, p, q, sq;
    for (let seed = 33; seed < 80 && !(p && q && sq); seed++) {
      run = Run.newRun(Object.assign({ seed, start: 'grandarmy' }, combat ? { combat } : {}));
      Run.giveRelic(run, 'prodding_rod');
      run.act = 5;
      const id = Run.availableNodes(run).find(x => /fight|elite/.test(Run.nodeById(run, x).kind));
      Run.enterNode(run, id); Run.lockLineup(run);
      Run.beginFight(run);
      g = run.fight.game;
      const room = x => Engine.DIRS.map(([dr, dc]) => [x.r + dr, x.c + dc]).find(([r, c]) => Engine.inBounds(g, r, c) && !Engine.isLake(g, r, c) && !Engine.pieceAt(g, r, c));
      p = g.pieces.find(x => x.owner === 'player' && x.alive && x.type === 'sapper' && room(x));
      q = g.pieces.find(x => x.owner === 'enemy' && x.alive && x.type === 'mine' && !x.revealed);
      sq = p && room(p);
    }
    assert.equal(Engine.usesLeft(g, 'player', 'prod'), Infinity);
    // Set a horror's trap down beside your 3, on a square that is free.
    assert.ok(p && q && sq, 'the fight has a 3, a trap and room');
    q.r = sq[0]; q.c = sq[1];
    const horrors = run.stats.horrors, sanity = run.sanity;
    const ev = Run.useAction(run, 'prod', { by: p.id, at: q.id });
    assert.ok(ev);
    assert.equal(run.stats.horrors, horrors + 1, 'seeing it counts as a sighting');
    assert.equal(run.sanity, sanity - ev.sanityLoss);
    assert.equal(C.revealCost('mine', 5) + 1 * (run.depth >= 4 ? 1 : 0), ev.sanityLoss);
    assert.equal(run.fight.fired['prod|player'], 1);
    if (!combat) {
      // Two actions a turn: the prod was the turn's tactical action, so the turn goes on to a maneuver by another piece
      // (the prodder has acted, and nothing attacks), and End turn ends it.
      const legal = Engine.legalMoves(g, 'player');
      assert.equal(g.turn, 'player');
      assert.ok(legal.length && !legal.some(m => m.pieceId === p.id) && !legal.some(m => m.attack));
      assert.ok(Run.useAction(run, 'endTurn', null));
    }
    assert.equal(g.turn, 'enemy');
    // The horrors' turn: one move (the classic rules), or up to two actions (the combat rules).
    let e2 = null;
    for (let k = 0; k < (combat ? 1 : 3) && g.phase === 'battle' && g.turn === 'enemy'; k++) e2 = Run.enemyMove(run);
    assert.ok(e2 && g.turn === 'player' || g.phase === 'over');
  }
});

/* ---------- Soft Shoes ---------- */
test('Soft Shoes: your 1s move as runners do, any distance in a line across empty squares, and attack at the end; nothing else changes', () => {
  const pieces = [['assassin', 6, 3], ['martyr', 6, 6], ['sapper', 6, 0], ['banner', 7, 7]];
  const foes = [['major', 4, 6], ['banner', 0, 0], ['runner', 0, 7]];
  let s = hand(pieces, foes, { player: { softShoes: true } });
  assert.deepEqual(moveSet(s, Engine.byId(s, 'p0')), ['0,3', '1,3', '2,3', '3,3', '4,3', '5,3', '6,1', '6,2', '6,4', '6,5', '7,3'], 'the whole open column, as a runner');
  assert.deepEqual(moveSet(s, Engine.byId(s, 'p1')), ['4,6x', '5,6', '6,4', '6,5', '6,7', '7,6'], 'the martyr strikes two squares off, over an empty square');
  assert.deepEqual(moveSet(s, Engine.byId(s, 'p2')), ['5,0', '6,1', '7,0'], 'a 3 still steps one square');
  // A piece in between stops it: no jumping.
  Engine.byId(s, 'p2').r = 6; Engine.byId(s, 'p2').c = 2;
  assert.ok(!moveSet(s, Engine.byId(s, 'p0')).includes('6,1'));
  // Without the shoes, one square.
  s = hand(pieces, foes);
  assert.deepEqual(moveSet(s, Engine.byId(s, 'p0')), ['5,3', '6,2', '6,4', '7,3']);
  // The view computes the same moves (the rule is public), for either side holding it.
  s = hand(pieces, foes, { player: { softShoes: true }, enemy: { softShoes: true } });
  for (const side of ['player', 'enemy']) assert.equal(Engine.legalMoves(Engine.viewFor(s, side), side).length, Engine.legalMoves(s, side).length);
  assert.equal(Engine.stepReach(s.mods.player, 'assassin'), 99);
  assert.equal(Engine.stepReach(s.mods.player, 'sapper'), 1);
  assert.deepEqual(Engine.farTypes(s.mods.player), { assassin: 99, martyr: 99 });
  assert.deepEqual(Engine.farTypes({}), {});
});

test('Soft Shoes: the pencil marks stay exact for both sides: a run of any length is "a runner or a 1"', () => {
  for (const [side, opp] of [['player', 'enemy'], ['enemy', 'player']]) {
    const mine = [['assassin', 6, 3], ['runner', 6, 0], ['major', 7, 0], ['banner', 7, 7]];
    const theirs = [['major', 1, 3], ['banner', 0, 0], ['runner', 0, 7]];
    const s = side === 'player' ? hand(mine, theirs, { player: { softShoes: true } }) : hand(theirs.map(([t, r, c]) => [t, 7 - r, c]), mine.map(([t, r, c]) => [t, 7 - r, c]), { enemy: { softShoes: true } });
    const one = s.pieces.find(p => p.owner === side && p.type === 'assassin'), run = s.pieces.find(p => p.owner === side && p.type === 'runner');
    s.turn = side;
    const dir = side === 'player' ? -1 : 1;
    Engine.applyMove(s, { pieceId: one.id, r: one.r + 3 * dir, c: one.c });
    assert.equal(one.far, 3); assert.equal(one.movedFar, true);
    let d = Deduce.ofView(Engine.viewFor(s, opp));
    assert.equal(d.relaxed, false, side);
    assert.deepEqual(d.pieces[one.id].cands.slice().sort(), ['assassin', 'runner'], 'a three-square run by the 1 is "a runner or a 1"');
    s.turn = side; s.movedThisTurn = { player: [], enemy: [] };
    Engine.applyMove(s, { pieceId: run.id, r: run.r + 3 * dir, c: run.c });
    d = Deduce.ofView(Engine.viewFor(s, opp));
    assert.equal(d.relaxed, false, side);
    assert.deepEqual(d.pieces[one.id].cands.slice().sort(), ['assassin', 'runner']);
    assert.deepEqual(d.pieces[run.id].cands.slice().sort(), ['assassin', 'runner'], 'the runner’s own run marks the same pair');
    // Once the runner is known, the other runner-or-1 is the 1.
    const v = Engine.viewFor(s, opp);
    Object.assign(v.pieces.find(p => p.id === run.id), { revealed: true, type: 'runner', seen: 'fight' });
    assert.deepEqual(Deduce.ofView(v).pieces[one.id].cands, ['assassin']);
  }
  // Without the rule the same move is a bluff that the marks must relax to explain.
  const t = hand([['assassin', 6, 3, ['quick']], ['major', 7, 0], ['banner', 7, 7]], [['major', 1, 3], ['banner', 0, 0], ['runner', 0, 7]]);
  Engine.applyMove(t, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(Deduce.ofView(Engine.viewFor(t, 'enemy')).relaxed, true);
});

test('Soft Shoes: a disguise as a 1 survives a two-square move; one as a 4 does not', () => {
  const s = hand([['runner', 6, 3], ['runner', 6, 6], ['assassin', 7, 0], ['major', 7, 1], ['banner', 7, 7]],
    [['major', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { softShoes: true, masks: 2 } });
  s.phase = 'deploy';
  assert.ok(Engine.setMask(s, 'p0', 'assassin'));
  assert.ok(Engine.setMask(s, 'p1', 'major'));
  s.phase = 'battle';
  let ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(Engine.byId(s, 'p0').mask, 'assassin');
  assert.ok(!ev.notes.some(n => n.kind === 'maskBroken'));
  s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] };
  ev = Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 6 });
  assert.equal(Engine.byId(s, 'p1').mask, null);
});

test('Soft Shoes: the horrors’ AI counts a 1 that can run up the column as a threat to its 7', () => {
  // Your revealed 1 at g4 (4,6); the AI's 7 at g7 (1,6), the squares between empty. With the shoes the 1 runs up the
  // column and strikes, so the 7 leaves the column; without them it is not in reach, and staying costs nothing.
  const make = shoes => {
    const s = hand([['assassin', 4, 6], ['major', 7, 0], ['banner', 7, 7]], [['warlord', 1, 6], ['banner', 0, 0], ['runner', 0, 7]], { player: { softShoes: shoes } });
    Engine.reveal(s, Engine.byId(s, 'p0'), 'fight');
    s.turn = 'enemy';
    const sc = AI.scoreMoves(Engine.viewFor(s, 'enemy'), { noise: false });
    const at = (r, c) => sc.find(x => x.m.pieceId === 'e0' && x.m.r === r && x.m.c === c).s;
    return at(1, 5) - at(2, 6);
  };
  assert.ok(make(true) > make(false) + 1, 'off the column beats staying on it, only with the shoes');
});

/* ---------- The Netmender’s Pincers ---------- */
test('The Netmender’s Pincers: a horror with two or more of your pieces beside it fights two ranks lower, two more a copy', () => {
  const E = [['banner', 0, 0], ['runner', 0, 7]];
  const fight = (mine, horror, mods, mv, turn) => {
    const s = hand(mine, [horror, ...E], mods);
    if (turn) s.turn = turn;
    return Engine.applyMove(s, mv).attack;
  };
  // Your 4 at d3 attacks the Sitter (4) at d4 with your runner beyond it: two of yours beside it, so it fights as a 2.
  let a = fight([['major', 5, 3], ['runner', 3, 3], ['banner', 7, 7]], ['major', 4, 3], { player: { pincer: true } }, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(a.result, 'attacker');
  assert.deepEqual(a.by, ['combatGrowth']);
  // Any square beside counts, not only the one beyond.
  assert.equal(fight([['major', 5, 3], ['runner', 4, 4], ['banner', 7, 7]], ['major', 4, 3], { player: { pincer: true } }, { pieceId: 'p0', r: 4, c: 3 }).result, 'attacker');
  // The attacker alone beside it is one: the tie stands.
  assert.equal(fight([['major', 5, 3], ['runner', 6, 6], ['banner', 7, 7]], ['major', 4, 3], { player: { pincer: true } }, { pieceId: 'p0', r: 4, c: 3 }).result, 'both');
  // Without the relic, the tie stands.
  assert.equal(fight([['major', 5, 3], ['runner', 3, 3], ['banner', 7, 7]], ['major', 4, 3], {}, { pieceId: 'p0', r: 4, c: 3 }).result, 'both');
  // A horror that attacks into two of yours fights lower too.
  assert.equal(fight([['major', 4, 3], ['runner', 2, 3], ['banner', 7, 7]], ['major', 3, 3], { player: { pincer: true } }, { pieceId: 'e0', r: 4, c: 3 }, 'enemy').result, 'defender');
  // A runner striking from far down the line is not beside the horror: it counts only where it stands.
  assert.equal(fight([['runner', 7, 3], ['runner', 2, 3], ['banner', 7, 7]], ['runner', 3, 3], { player: { pincer: true } }, { pieceId: 'p0', r: 3, c: 3 }).result, 'both');
  assert.equal(fight([['runner', 7, 3], ['runner', 2, 3], ['major', 3, 4], ['banner', 7, 7]], ['runner', 3, 3], { player: { pincer: true } }, { pieceId: 'p0', r: 3, c: 3 }).result, 'attacker');
  // Two ranks a copy: their 6 fights your 4 as a 4 (a tie), and as a 2 with two copies.
  assert.equal(fight([['major', 5, 3], ['runner', 3, 3], ['banner', 7, 7]], ['captain', 4, 3], { player: { pincer: true } }, { pieceId: 'p0', r: 4, c: 3 }).result, 'both');
  assert.equal(fight([['major', 5, 3], ['runner', 3, 3], ['banner', 7, 7]], ['captain', 4, 3], { player: { pincer: 2 } }, { pieceId: 'p0', r: 4, c: 3 }).result, 'attacker');
  // Only a mover: a trap is not pinned.
  assert.equal(fight([['major', 5, 3], ['runner', 3, 3], ['banner', 7, 7]], ['mine', 4, 3], { player: { pincer: true } }, { pieceId: 'p0', r: 4, c: 3 }).result, 'defender');
  // A rank lower is a rank lower, whatever wins ties: their 5 against your 4 is a 3.
  assert.equal(fight([['major', 5, 3], ['runner', 3, 3], ['banner', 7, 7]], ['colonel', 4, 3], { player: { pincer: true }, enemy: { tiesWin: true } }, { pieceId: 'p0', r: 4, c: 3 }).result, 'attacker');
});

test('The Netmender’s Pincers runs mirrored, and the odds on any view count it as the engine does', () => {
  const s = hand([['major', 4, 3], ['banner', 7, 7], ['runner', 7, 0]], [['major', 3, 3], ['runner', 5, 3], ['banner', 0, 0], ['seer', 0, 7]], { enemy: { pincer: true } });
  s.turn = 'enemy';
  // The AI's estimate for its own Sitter against your known 4 is a sure win; your odds on its attack agree.
  Engine.reveal(s, Engine.byId(s, 'p0'), 'fight'); Engine.reveal(s, Engine.byId(s, 'e0'), 'fight');
  assert.equal(Engine.pinnedBy(s, Engine.byId(s, 'p0')), 2);
  assert.equal(AI.estimate(Engine.viewFor(s, 'enemy'), 'e0', 'p0'), 1);
  const vp = Engine.viewFor(s, 'player');
  const fo = Engine.fightOpts(vp, 'e0', 'p0');
  assert.equal(fo.defGrowth, -2);
  assert.equal(Deduce.attackOdds('major', { major: 1 }, fo).win, 1);
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 3 });
  assert.equal(ev.attack.result, 'attacker');
  assert.deepEqual(ev.attack.by, ['combatGrowth']);
});

test('The Netmender’s Pincers, from the AI’s look ahead: a hypothetical square and a piece taken off the board are read right', () => {
  const s = hand([['major', 6, 3], ['runner', 3, 3], ['banner', 7, 7]], [['major', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { pincer: true } });
  const v = Engine.viewFor(s, 'enemy');
  // Where it stands, your 4 is not beside the Sitter: one of yours beside it.
  assert.equal(Engine.fightOpts(v, 'p0', 'e0').defGrowth, 0);
  // Your 4, if it stood on d3 (5,3), would be the second beside it.
  assert.equal(Engine.fightOpts(v, 'p0', 'e0', { attAt: [5, 3] }).defGrowth, -2);
  // The runner gone from the board: one beside, no Pincers.
  assert.equal(Engine.fightOpts(v, 'p0', 'e0', { attAt: [5, 3], gone: 'p1' }).defGrowth, 0);
  // From a square not beside it, the 4 does not count.
  assert.equal(Engine.fightOpts(v, 'p0', 'e0', { attAt: [5, 2] }).defGrowth, 0);
});

/* ---------- Content and art ---------- */
function sprites() {
  const ctx = { self: {} };
  ctx.self.self = ctx.self;
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'js')).filter(f => /^art-.*\.js$/.test(f))) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), { self: ctx.self });
  return ctx.self.FD.SpriteData;
}
test('the three relic records are whole: icon art, tags, works, against, How to play line, coach tip, rule name', () => {
  const S = sprites();
  for (const [id, key] of [['prodding_rod', 'prod'], ['soft_shoes', 'softShoes'], ['pincer', 'pincer']]) {
    const r = C.RELICS[id];
    assert.ok(r && r.mods[key], id);
    assert.ok(S[r.icon], id + ' has its icon ' + r.icon);
    assert.ok(r.tags.length && r.works && r.against && r.howto && r.text, id);
    assert.ok(C.RULE_TIPS[key], key + ' coach tip');
    assert.equal(C.RULE_NAMES[key], r.name);
    assert.ok(Engine.RULES[key] || Engine.ACTIONS[key], key + ' is in the registry');
  }
  // Every icon is its own: no two relics share art.
  const icons = Object.values(C.RELICS).map(r => r.icon);
  assert.equal(new Set(icons).size, icons.length);
  // The rules text speaks of them, for both sides.
  const both = { player: TOOLS, enemy: TOOLS };
  assert.ok(C.rules('player', 'assassin', both).some(l => /^Soft Shoes/.test(l)));
  assert.ok(C.rules('player', 'sapper', both).some(l => /^Prodding Rod/.test(l)));
  assert.ok(C.rules('enemy', 'major', both).some(l => /^The Netmender’s Pincers/.test(l)));
  const doc = C.doctrineLines(TOOLS).join(' ');
  for (const n of ['Prodding Rod:', 'Soft Shoes:', 'The Netmender’s Pincers:']) assert.ok(doc.includes(n), n);
});

test('every Prodding Rod sentence fits the one-line report, for every party and both observers', () => {
  const s = hand([['sapper', 5, 3, ['sense']], ['banner', 7, 7]], [['mine', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { prod: true } });
  for (const party of Object.keys(C.STARTS)) {
    C.setParty(party);
    for (const t of TYPES.filter(x => INFO[x].mover)) for (const trap of [true, false]) for (const sense of [true, false]) for (const side of ['player', 'enemy']) {
      const e = { rule: 'prod', side, ids: ['p0', 'e0'], data: { kind: 'prod', trap, by: t, sense }, seen: 'all' };
      for (const o of ['player', 'enemy']) {
        const txt = C.firedText(e, o, s);
        assert.ok(txt.length <= 100, `${party}: ${txt.length}: ${txt}`);
      }
    }
  }
  C.setParty('grandarmy');
});

/* ---------- Never misleading, no loops ---------- */
function toolsFight(seed) {
  const rng = Engine.makeRng(seed);
  const pm = Object.assign({ masks: rng() < 0.5 ? 2 : 0, formation: rng() < 0.3, forward: rng() < 0.3 ? 1 : 0 }, TOOLS);
  const em = Object.assign({ tiesWin: rng() < 0.15, pack: rng() < 0.2 ? ['runner', 'sapper'] : null }, TOOLS);
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f2b, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: pm, enemy: em }, seed: (rng() * 4e9) >>> 0 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
  for (const p of s.pieces.filter(q => q.owner === 'player')) {
    if (rng() < 0.25) p.quirks.push(['steady', 'sense', 'grudge', 'rally', 'sense'][Math.floor(rng() * 5)]);
    if (pm.masks && rng() < 0.25) { const faces = TYPES.filter(t => s.armies.player[t] && t !== p.type && t !== 'banner'); Engine.setMask(s, p.id, faces[Math.floor(rng() * faces.length)]); }
  }
  Engine.startBattle(s);
  return { s, rng };
}
function factsTrue(s) {
  for (const obs of ['player', 'enemy']) for (const id in s.facts[obs]) {
    const p = Engine.byId(s, id);
    if (s.facts[obs][id].includes(p.type)) return `${obs} rules out the true ${p.type} of ${id}`;
  }
  return null;
}
function playTools(seed, check) {
  const { s, rng } = toolsFight(seed);
  let prods = 0, twos = 0, pincers = 0, bad = null, plies = 0;
  while (s.phase === 'battle' && plies++ < 300 && !bad) {
    const side = s.turn;
    let ev = null;
    if (Engine.canAction(s, side, 'prod') && rng() < 0.4) {
      const ts = Engine.ACTIONS.prod.targets(Engine.viewFor(s, side), side);
      ev = Engine.useAction(s, side, 'prod', ts[Math.floor(rng() * ts.length)]);
      if (!ev) return { bad: 'a prod offered by the view was refused' };
      prods++;
    } else {
      const moves = Engine.legalMoves(s, side);
      if (!moves.length) break;
      const att = moves.filter(m => m.attack), pool = att.length && rng() < 0.6 ? att : moves;
      const m = plies % 6 === 0 ? AI.chooseMove(Engine.viewFor(s, side), { rng }) : pool[Math.floor(rng() * pool.length)];
      // A clash where the Pincers bite: the horror (whichever side attacks) has two or more of the holder's beside it.
      const mp = Engine.byId(s, m.pieceId), foe = m.attack && Engine.byId(s, m.attack);
      if (foe && s.mods[side].pincer && INFO[foe.type].mover && Engine.pinnedBy(s, foe) + (Math.abs(mp.r - foe.r) + Math.abs(mp.c - foe.c) === 1 ? 0 : 1) >= 2) pincers++;
      else if (foe && s.mods[foe.owner].pincer && INFO[mp.type].mover && Engine.pinnedBy(s, mp) >= 2) pincers++;
      ev = Engine.applyMove(s, m);
      if (ev.far && Math.abs(ev.to[0] - ev.from[0]) + Math.abs(ev.to[1] - ev.from[1]) >= 2 && INFO[ev.type].rank === 1) twos++;
    }
    if (ev.fired.some(e => e.data.tooDeep)) return { bad: 'chained too deep' };
    bad = check(s);
  }
  return { prods, twos, pincers, bad, over: s.phase === 'over' };
}

test('never misleading: over 300 seeded fights with the three tools on both sides, no fact lies and your marks never relax', () => {
  // 300 fights always, then up to 150 more only until enough clashes are pinned (the horrors' own choices, every sixth
  // ply, decide the stream).
  let prods = 0, twos = 0, pincers = 0;
  for (let g = 0; g < 450 && (g < 300 || pincers <= 5); g++) {
    const r = playTools(7300 + g, s => {
      const f = factsTrue(s);
      if (f) return f;
      const d = Deduce.ofView(Engine.viewFor(s, 'player'));
      if (d.relaxed) return 'the player’s marks relaxed';
      for (const p of s.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed && !(d.pieces[p.id] && d.pieces[p.id].probs[p.type] > 0)) return `${p.id} (${p.type}) given no weight`;
      return null;
    });
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    prods += r.prods; twos += r.twos; pincers += r.pincers;
  }
  assert.ok(prods > 100, 'prods ' + prods);
  assert.ok(twos > 50, 'runs by 1s ' + twos);
  assert.ok(pincers > 5, 'pinned clashes ' + pincers);
});

test('the view and the engine agree on legal moves and on the Netmender’s Pincers’ odds, every turn of 40 fights with the tools', () => {
  for (let g = 0; g < 40; g++) {
    const { s, rng } = toolsFight(8800 + g);
    let plies = 0;
    while (s.phase === 'battle' && plies++ < 200) {
      const side = s.turn, v = Engine.viewFor(s, side);
      const a = Engine.legalMoves(s, side).map(m => `${m.pieceId}>${m.r},${m.c}`).sort();
      const b = Engine.legalMoves(v, side).map(m => `${m.pieceId}>${m.r},${m.c}`).sort();
      assert.deepEqual(b, a);
      for (const m of Engine.legalMoves(s, side).filter(x => x.attack)) {
        const att = Engine.byId(s, m.pieceId), def = Engine.byId(s, m.attack);
        if (!v.pieces.find(p => p.id === def.id).revealed || def.mask) continue;
        const o = Deduce.attackOdds(att.type, { [def.type]: 1 }, Engine.fightOpts(v, att.id, def.id));
        const r = Engine.resolve(s, att, def);
        assert.equal(r === 'attacker' || r === 'capture' ? 1 : 0, o.win, `${att.type} on ${def.type}`);
      }
      const ms = Engine.legalMoves(s, side);
      if (!ms.length) break;
      Engine.applyMove(s, ms[Math.floor(rng() * ms.length)]);
    }
  }
});

test('100 fights with the tools on both sides never throw, never chain too deep', () => {
  let complete = 0;
  for (let g = 0; g < 100; g++) {
    const r = playTools(9600 + g, () => null);
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    if (r.over) complete++;
  }
  assert.ok(complete >= 50, `${complete} fights reached a natural conclusion`);
});

/* ---------- The bot ---------- */
test('the bot prods a likely trap beside its 3 rather than gamble the 3, and plays a forced-hold fight with the three relics', () => {
  const s = hand([['sapper', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['mine', 4, 3], ['banner', 0, 0], ['runner', 0, 7], ['colonel', 0, 3]], { player: { prod: true } });
  Engine.reveal(s, Engine.byId(s, 'p0'), 'fight');
  const run = { fight: { game: s } };
  const a = Players.makePlayer('smart', { samples: 1, depth: 1, width: 2 }).act(run, Engine.makeRng(1), []);
  assert.deepEqual(a.action, { id: 'prod', target: { by: 'p0', at: 'e0' } });
  assert.ok(Players.relicWorth('prodding_rod') > 0 && Players.RELIC_WORTH.pincer && Players.RELIC_WORTH.soft_shoes);
  const Sim = require('../tools/playbot/sim.js');
  for (let i = 0; i < 2; i++) {
    const t = Sim.playFloorFight(500 + i, 3, 'smart', { samples: 1, depth: 2, width: 3, relics: ['prodding_rod', 'soft_shoes', 'pincer'] });
    assert.ok(typeof t.won === 'boolean');
    for (const id of ['prod', 'softShoes', 'pincer']) assert.ok(t.held.includes(id + '|player'), id + ' held');
  }
});

/* ---------- Review fixes (pass 2) ---------- */
test('Soft Shoes with the Kennel: a runner in the Assassin’s face keeps it on a two-square step, as a true 1 in shoes may make it', () => {
  // The Kennel's pack makes any two-square step of the side read as a pack step; a face that may itself step two
  // by the side's public rules (a 1 in Soft Shoes, a runner) is not given away by it. A 4's face still breaks.
  const s = hand([['runner', 6, 3], ['runner', 6, 6], ['assassin', 7, 0], ['major', 7, 1], ['banner', 7, 7]],
    [['major', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { softShoes: true, masks: 2, pack: ['warlord', 'runner', 'martyr'] } });
  s.phase = 'deploy';
  assert.ok(Engine.setMask(s, 'p0', 'assassin'));
  assert.ok(Engine.setMask(s, 'p1', 'major'));
  s.phase = 'battle';
  let ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(ev.packStep, true, 'the step reads as the pack’s');
  assert.equal(Engine.byId(s, 'p0').mask, 'assassin', 'the disguise holds');
  assert.ok(!ev.notes.some(n => n.kind === 'maskBroken'));
  s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] };
  ev = Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 6 });
  assert.equal(Engine.byId(s, 'p1').mask, null, 'a 4 may not step two: its face breaks');
  // Without Soft Shoes a 1 may not step two either: the Assassin's face breaks on the same move.
  const t = hand([['runner', 6, 3], ['assassin', 7, 0], ['banner', 7, 7]], [['major', 1, 3], ['banner', 0, 0], ['runner', 0, 7]],
    { player: { masks: 1, pack: ['warlord', 'runner', 'martyr'] } });
  t.phase = 'deploy'; assert.ok(Engine.setMask(t, 'p0', 'assassin')); t.phase = 'battle';
  Engine.applyMove(t, { pieceId: 'p0', r: 4, c: 3 });
  assert.equal(Engine.byId(t, 'p0').mask, null);
});

test('The Netmender’s Pincers’ note on the attack card counts the pieces beside the horror as the engine does', () => {
  // Your 4 at e4 (4,3) attacks the Sitter at d4 (3,3); your other 4 stands beyond it at c4 (2,3); a second horror
  // stands beside the defender. Two of yours beside it: it fights as a 2, whatever its doctrine does with ties.
  const mk = enemyMods => hand([['major', 4, 3], ['major', 2, 3], ['banner', 7, 7]], [['major', 3, 3], ['runner', 3, 2], ['banner', 0, 0], ['seer', 0, 7]],
    { player: { pincer: true }, enemy: enemyMods });
  for (const em of [{ formation: true }, {}]) {
    const s = mk(em), v = Engine.viewFor(s, 'player');
    assert.equal(Engine.pinnedBy(v, Engine.byId(v, 'e0')), 2, 'the note: 2 of yours beside it');
    assert.equal(Engine.fightOpts(v, 'p0', 'e0').defGrowth, -2);
    assert.equal(Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 }).attack.result, 'attacker');
  }
  // With your other 4 gone, one beside it: no note, and the tie stands.
  const s = mk({}); Engine.byId(s, 'p1').alive = false;
  assert.equal(Engine.pinnedBy(Engine.viewFor(s, 'player'), Engine.byId(s, 'e0')), 1);
  assert.equal(Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 }).attack.result, 'both');
});
