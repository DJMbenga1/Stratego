'use strict';
/* Roguelike pass 2, tempo (docs/ROGUELIKE.md 5: The Hobnailed Boots, the Draft Wheel, Take Up the Sword), and the pass's relic pool:
 * the Service Revolver and the Salt Line retired, all nine new relics whole (icon, rarity, pool, Rules in force).
 * The Hobnailed Boots extends Forward! through s.extra (freeAfterStep: the lock lifts after a step that was not an attack);
 * the Draft Wheel stands a fallen 1 or 2 up again through fx.enter; Take Up the Sword arms one avenger through fx.arm and the
 * arm guard, keeping its chance in s.memo, which both views hold. */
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
C.setParty('grandarmy');
const TEMPO = { forward: 2, forcedMarch: true, conscription: true, vengeance: true };

/* A hand-set 8×8 fight (lakes at c4/c5 and f4/f5, rows 3 and 4). army: each side's army list, by default what stands. */
function hand(player, enemy, mods, army) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c, quirks]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: quirks || [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = army === 'count' || !army ? { player: count('player'), enemy: count('enemy') } : army;
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
const fired = (ev, rule) => ev.fired.filter(e => e.rule === rule);
const mv = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
function sprites() {
  const ctx = { self: {} };
  ctx.self.self = ctx.self;
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'js')).filter(f => /^art-.*\.js$/.test(f))) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), { self: ctx.self });
  return ctx.self.FD.SpriteData;
}

/* ---------- The Hobnailed Boots ---------- */
test('The Hobnailed Boots: a Forward! whose first move is a step lets the same piece move again, and attack', () => {
  const s = hand([['colonel', 6, 3], ['runner', 7, 0], ['banner', 7, 7]], [['major', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { forward: 2, forcedMarch: true } });
  assert.equal(s.uses.player.forward, 2);
  const ev0 = Engine.useAction(s, 'player', 'forward', null);
  assert.ok(ev0);
  assert.equal(fired(ev0, 'forward')[0].data.march, true);
  assert.equal(fired(ev0, 'forward')[0].data.bonus, false, 'the first of two is the doctrine’s own');
  const ev1 = mv(s, 'p0', 5, 3);
  assert.ok(ev1.free, 'the turn is still yours');
  assert.equal(s.extra.player.lock, null, 'after a step the lock is lifted');
  assert.equal(fired(ev1, 'forcedMarch').length, 0, 'nothing yet: the second move has not been made');
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p0')).some(m => m.attack === 'e0'), 'the same piece may strike');
  const ev2 = mv(s, 'p0', 4, 3);
  assert.equal(ev2.attack.result, 'attacker');
  const f = fired(ev2, 'forcedMarch');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].data, { kind: 'march', same: true, bonus: false, type: 'colonel' });
  assert.equal(s.turn, 'enemy');
  // Each step was one square: nothing marks the piece as a runner, and the horrors' marks stay exact.
  const p = Engine.byId(s, 'p0');
  assert.equal(p.movedFar, false); assert.equal(p.far, 1); assert.equal(p.steps, 2);
  assert.equal(C.firedText(f[0], 'player', s), 'The Hobnailed Boots: your Drum Major makes both moves of the Forward!.');
  assert.equal(C.firedText(f[0], 'enemy', s), 'The Hobnailed Boots: their Drum Major makes both moves of the Forward!.');
});

test('The Hobnailed Boots: after an attack the second move is a different piece’s; without the relic the same piece never moves twice', () => {
  let s = hand([['colonel', 5, 3], ['runner', 7, 0], ['banner', 7, 7]], [['major', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { forward: 2, forcedMarch: true } });
  Engine.useAction(s, 'player', 'forward', null);
  mv(s, 'p0', 4, 3);
  assert.deepEqual(s.extra.player.lock, { not: ['p0'] });
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).length, 0);
  // Grand Army without the Hobnailed Boots: always a different piece.
  s = hand([['colonel', 6, 3], ['runner', 7, 0], ['banner', 7, 7]], [['major', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { forward: 1 } });
  Engine.useAction(s, 'player', 'forward', null);
  mv(s, 'p0', 5, 3);
  assert.deepEqual(s.extra.player.lock, { not: ['p0'] });
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).length, 0);
});

test('The Hobnailed Boots: one piece that can move is enough to call Forward!, and the second Forward! is its own firing', () => {
  // Only the Drum Major can move (the runner is boxed in by the book and the edge... and its own trap).
  const box = [['colonel', 5, 3], ['runner', 7, 0], ['mine', 6, 0], ['banner', 7, 1]];
  let s = hand(box, [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { forward: 1 } });
  assert.equal(Engine.canAction(s, 'player', 'forward'), false, 'Forward! needs two pieces that can move');
  s = hand(box, [['major', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { forward: 2, forcedMarch: true } });
  assert.equal(Engine.canAction(s, 'player', 'forward'), true, 'with the Hobnailed Boots one is enough');
  Engine.useAction(s, 'player', 'forward', null);
  mv(s, 'p0', 5, 2); mv(s, 'p0', 5, 1);
  assert.equal(s.turn, 'enemy');
  s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] };
  assert.equal(s.uses.player.forward, 1);
  const ev = Engine.useAction(s, 'player', 'forward', null);
  assert.equal(fired(ev, 'forward')[0].data.bonus, true, 'the last of two is the one Hobnailed Boots gave');
  const e1 = mv(s, 'p0', 4, 1);
  assert.equal(fired(e1, 'forcedMarch').length, 0);
  const e2 = mv(s, 'p0', 3, 1);
  const f = fired(e2, 'forcedMarch')[0];
  assert.deepEqual(f.data, { kind: 'march', same: true, bonus: true, type: 'colonel' });
  assert.equal(C.firedText(f, 'player', s), 'The Hobnailed Boots: a second Forward!, and your Drum Major makes both moves.');
  assert.equal(Engine.canAction(s, 'player', 'forward'), false);
});

test('The Hobnailed Boots is the Grand Army’s alone: the pool offers it to no other expedition, and its Forward! adds to the doctrine’s', () => {
  const R = C.RELICS.forced_march;
  assert.equal(R.party, 'grandarmy');
  assert.deepEqual(C.relicEffects(['forced_march'], 'grandarmy').mods.forward, 2);
  for (const start of Object.keys(C.STARTS).filter(k => k !== 'library')) {
    const run = Run.newRun({ seed: 3, start });
    assert.equal(Run.relicPool(run).includes('forced_march'), start === 'grandarmy', start);
  }
  C.setParty('grandarmy');
});

test('The Hobnailed Boots: the horrors count a step-and-strike from two squares off as a threat while a Forward! is left', () => {
  const s = hand([['colonel', 6, 3], ['runner', 7, 0], ['banner', 7, 7]], [['major', 3, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { forward: 2, forcedMarch: true } });
  Engine.reveal(s, Engine.byId(s, 'p0'), 'fight');
  s.turn = 'enemy';
  let v = Engine.viewFor(s, 'enemy');
  assert.deepEqual(Engine.doubleMovers(v, 'player'), { all: true, ids: [] });
  // The Sitter stepping to d4, two squares above a known Drum Major with d3 empty between: a threat while a
  // Forward! is left, none once it is spent.
  const down = view => AI.scoreMoves(view, { noise: false }).find(x => x.m.pieceId === 'e0' && x.m.r === 4 && x.m.c === 3).s;
  const risky = down(v);
  s.uses.player.forward = 0;
  v = Engine.viewFor(s, 'enemy');
  assert.deepEqual(Engine.doubleMovers(v, 'player'), { all: false, ids: [] });
  assert.ok(down(v) > risky + 0.5, `the step scores ${risky} with a Forward! left, ${down(v)} without`);
});

/* ---------- The Draft Wheel ---------- */
// Three of yours walk into horrors that beat them; the third fall stands the lowest 1 or 2 up.
function threeFalls(extra) {
  const s = hand([['assassin', 5, 0], ['runner', 5, 1], ['seer', 5, 3], ['major', 7, 3], ['banner', 7, 7]].concat(extra || []),
    [['colonel', 4, 0], ['colonel', 4, 1], ['captain', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { conscription: true } }, 'count');
  return s;
}
test('The Draft Wheel: at the second fall your lowest-ranked fallen 1 or 2 stands up, face up, on the back-row square nearest where it fell', () => {
  const s = threeFalls();
  assert.equal(s.uses.player.conscription, undefined, 'no count of uses (no caps): two falls pay for each rising');
  const att = (id, r, c) => { s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] }; return mv(s, id, r, c); };
  assert.equal(fired(att('p0', 4, 0), 'conscription').length, 0, 'a 1 attacking a 5 falls; one down');
  for (const p of s.pieces) p.withdraws = 0;
  const ev = att('p1', 4, 1);
  const f = fired(ev, 'conscription');
  assert.equal(f.length, 1, 'the runner falls: the second fall');
  assert.deepEqual(f[0].data, { kind: 'conscript', type: 'assassin', at: [7, 0], falls: 2 }, 'the 1 before the 2s; the empty back square nearest a1');
  const p = Engine.byId(s, 'p0');
  assert.equal(p.alive, true); assert.equal(p.r, 7); assert.equal(p.c, 0);
  assert.equal(p.revealed, true); assert.equal(p.seen, 'rule');
  assert.equal(ev.reveals.indexOf('p0'), -1, 'nothing new is learned: both sides saw it fall');
  assert.deepEqual(s.memo.player.conscription, { falls: 2, owed: 0 });
  assert.equal(C.firedText(f[0], 'player', s), 'The Draft Wheel: your fallen Sharpshooter stands up again, revealed, on a1.');
  assert.equal(C.firedText(f[0], 'enemy', s), 'The Draft Wheel: their fallen Sharpshooter stands up again, revealed, on a1.');
  // The next rising waits for the fourth fall.
  s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] };
  const again = mv(s, 'p0', 6, 0);
  assert.ok(again);
  // The horrors' marks: a face both sides saw, so the Deduce of the horrors' view stays consistent.
  const d = Deduce.ofView(Engine.viewFor(s, 'enemy'));
  assert.equal(d.relaxed, false);
});

test('The Draft Wheel owes its rising when the back row is full or no 1 or 2 has fallen, and pays it at a later fall', () => {
  // The back row full (eight pieces on row 7): the second fall does nothing; the rising is owed.
  const full = [0, 1, 2, 4, 5, 6].map(c => ['major', 7, c]);
  let s = hand([['assassin', 5, 0], ['runner', 5, 1], ['seer', 5, 3], ['runner', 6, 5], ['banner', 7, 7], ['major', 7, 3]].concat(full),
    [['colonel', 4, 0], ['colonel', 4, 1], ['captain', 4, 3], ['captain', 5, 5], ['banner', 0, 0], ['runner', 0, 7]], { player: { conscription: true } }, { player: ARMY16, enemy: ARMY16 });
  const att = (id, r, c) => { s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] }; return mv(s, id, r, c); };
  for (const p of s.pieces) p.withdraws = 0;
  att('p0', 4, 0);
  assert.equal(fired(att('p1', 4, 1), 'conscription').length, 0, 'no room on the back row');
  assert.deepEqual(s.memo.player.conscription, { falls: 2, owed: 1 }, 'the rising is owed');
  // A square frees on the back row: the third fall brings the 1 back.
  Engine.byId(s, 'p6').alive = false;
  const ev = att('p2', 4, 3);
  assert.equal(fired(ev, 'conscription').length, 1);
  assert.equal(Engine.byId(s, 'p0').alive, true);
  // Nothing of rank 1 or 2 among the fallen: two officers fall, nobody stands up.
  s = hand([['major', 5, 0], ['major', 5, 1], ['sapper', 5, 3], ['runner', 6, 6], ['banner', 7, 7]],
    [['colonel', 4, 0], ['colonel', 4, 1], ['captain', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { conscription: true } }, { player: ARMY16, enemy: ARMY16 });
  att('p0', 4, 0);
  assert.equal(fired(att('p1', 4, 1), 'conscription').length, 0);
  assert.deepEqual(s.memo.player.conscription, { falls: 2, owed: 1 });
});

test('The Draft Wheel has no count: every second fall stands one up (the second, the fourth), and the falls between bring nobody', () => {
  // Six of yours walk into horrors that beat them; a 1 and a runner fall first, so a 1 or 2 is always there to rise.
  const s = hand([['assassin', 5, 0], ['runner', 5, 1], ['seer', 5, 3], ['major', 5, 4], ['major', 5, 6], ['major', 5, 7], ['banner', 7, 7]],
    [['colonel', 4, 0], ['colonel', 4, 1], ['captain', 4, 3], ['captain', 4, 4], ['captain', 4, 6], ['captain', 4, 7], ['banner', 0, 0], ['runner', 0, 7]],
    { player: { conscription: true } }, { player: ARMY16, enemy: ARMY16 });
  for (const p of s.pieces) p.withdraws = 0;
  const att = (id, r, c) => { s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] }; return fired(mv(s, id, r, c), 'conscription').length; };
  assert.deepEqual([att('p0', 4, 0), att('p1', 4, 1)], [0, 1], 'the second fall: the 1 stands up');
  assert.equal(att('p2', 4, 3), 0, 'the third brings nobody');
  assert.equal(att('p3', 4, 4), 1, 'the fourth stands another up');
  assert.equal(Engine.byId(s, 'p1').alive, true, 'the runner, the lowest fallen after the 1 rose');
  assert.deepEqual(s.memo.player.conscription, { falls: 4, owed: 0 });
});

test('The Draft Wheel runs mirrored: a horror stands up on their back row, face up, with no new sighting', () => {
  const s = hand([['colonel', 5, 0], ['colonel', 5, 1], ['captain', 5, 3], ['banner', 7, 7], ['runner', 7, 0]],
    [['martyr', 4, 0], ['runner', 4, 1], ['seer', 4, 3], ['banner', 0, 7], ['major', 0, 0]], { enemy: { conscription: true } }, { player: ARMY16, enemy: ARMY16 });
  for (const p of s.pieces) p.withdraws = 0;
  const hit = (id, r, c) => { s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] }; return mv(s, id, r, c); };
  hit('p0', 4, 0);   // the Drowned takes the colonel with it
  const ev = hit('p1', 4, 1);
  const f = fired(ev, 'conscription');
  assert.equal(f.length, 1);
  assert.equal(f[0].side, 'enemy');
  assert.deepEqual(f[0].data.at, [0, 1], 'the empty back-row square nearest a5 (column 0 holds their 4)');
  assert.equal(Engine.byId(s, 'e0').alive, true, 'the martyr, rank 1, before the 2s');
  assert.equal(ev.reveals.indexOf('e0'), -1);
  assert.match(C.firedText(f[0], 'player', s), /^The Draft Wheel: their fallen .+ stands up again, revealed, on b8\.$/);
});

/* ---------- Take Up the Sword ---------- */
test('Take Up the Sword: your officer falls; on your next turn a piece that stood beside it moves twice, then the turn passes', () => {
  // The Hive's... your Drum Major (5) at d3 with a runner and a Sergeant beside it; a Curator (6) takes it.
  const s = hand([['colonel', 5, 3], ['runner', 5, 2], ['major', 6, 3], ['banner', 7, 7], ['runner', 7, 0]],
    [['captain', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { vengeance: true } });
  s.turn = 'enemy';
  const ev = mv(s, 'e0', 5, 3);
  const f = fired(ev, 'vengeance');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].ids, ['p0', 'p1', 'p2']);
  assert.deepEqual(s.memo.player.vengeance, { among: ['p1', 'p2'], on: 0, fell: 'colonel' });
  assert.equal(C.firedText(f[0], 'player', s), 'Take Up the Sword: your Drum Major falls; one of the two beside it may move twice next turn.');
  assert.equal(C.firedText(f[0], 'enemy', s), 'Take Up the Sword: their Drum Major falls; one of the two beside it may move twice on their turn.');
  // Public: the horrors' view holds the chance, and their threat count reads it.
  assert.deepEqual(Engine.viewFor(s, 'enemy').memo.player.vengeance.among, ['p1', 'p2']);
  assert.deepEqual(Engine.doubleMovers(Engine.viewFor(s, 'enemy'), 'player').ids, ['p1', 'p2']);
  assert.equal(s.turn, 'player');
  const a1 = mv(s, 'p2', 6, 4);
  const av = fired(a1, 'vengeance');
  assert.equal(av.length, 1); assert.equal(av[0].data.kind, 'avenge');
  assert.ok(a1.free);
  assert.deepEqual(s.extra.player.lock, { only: 'p2' });
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p1')).length, 0, 'only the avenger moves again');
  assert.equal(s.memo.player.vengeance, undefined, 'one avenger');
  assert.equal(C.firedText(av[0], 'player', s), 'Take Up the Sword: your Orderly Sergeant gets another tactical action.');
  assert.equal(C.firedText(av[0], 'enemy', s), 'Take Up the Sword: their piece moves again this turn.', 'a hidden avenger is not named');
  mv(s, 'p2', 5, 4);
  assert.equal(s.turn, 'enemy');
});

test('Take Up the Sword lapses when a piece that was not beside the officer moves first, and waits a turn when the officer fell on yours', () => {
  let s = hand([['colonel', 5, 3], ['runner', 5, 2], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { vengeance: true } });
  s.turn = 'enemy';
  mv(s, 'e0', 5, 3);
  const ev = mv(s, 'p3', 7, 1);
  assert.equal(fired(ev, 'vengeance').length, 0);
  assert.equal(s.turn, 'enemy');
  assert.equal(s.memo.player.vengeance, undefined, 'the chance lapsed with the turn');
  // Your officer attacks and falls on your own turn: the chance is for your next turn, not this one.
  s = hand([['colonel', 5, 3], ['runner', 5, 2], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { vengeance: true } });
  mv(s, 'p0', 4, 3);
  assert.equal(s.turn, 'enemy');
  assert.deepEqual(s.memo.player.vengeance, { among: ['p1'], on: 1, fell: 'colonel' });
  mv(s, 'e2', 1, 7);
  assert.equal(s.turn, 'player');
  const a = mv(s, 'p1', 5, 3);
  assert.equal(fired(a, 'vengeance').length, 1);
  assert.equal(s.turn, 'player');
});

test('Take Up the Sword does not stack, and runs mirrored for the horrors', () => {
  // (The arm guard grants the second move only with a legal one: an avenger that has stepped can always step
  // back, and one that attacked and fell is gone, so the guard's refusal never shows here.)
  let s;
  // Does not stack: two officers fall before your turn; one chance, over both sets of neighbours.
  s = hand([['colonel', 5, 1], ['captain', 5, 6], ['runner', 6, 1], ['runner', 6, 6], ['banner', 7, 7], ['runner', 7, 0]],
    [['warlord', 4, 1], ['warlord', 4, 6], ['banner', 0, 0], ['runner', 0, 7]], { player: { vengeance: true } }, { player: ARMY16, enemy: ARMY16 });
  s.turn = 'enemy';
  mv(s, 'e0', 5, 1);
  s.turn = 'enemy'; s.movedThisTurn = { player: [], enemy: [] };
  const second = mv(s, 'e1', 5, 6);
  assert.equal(fired(second, 'vengeance')[0].data.stacked, true);
  assert.deepEqual(s.memo.player.vengeance.among, ['p2', 'p3']);
  mv(s, 'p2', 6, 2);
  assert.ok(s.extra.player && s.extra.player.armed);
  mv(s, 'p2', 6, 3);
  assert.equal(s.turn, 'enemy', 'one double move, not two');
  // Mirrored: their officer falls to yours, and their avenger moves twice through the same rule.
  s = hand([['warlord', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['colonel', 4, 3], ['major', 3, 3], ['banner', 0, 0], ['runner', 0, 7]], { enemy: { vengeance: true } });
  mv(s, 'p0', 4, 3);
  assert.deepEqual(s.memo.enemy.vengeance.among, ['e1']);
  assert.deepEqual(Engine.doubleMovers(Engine.viewFor(s, 'player'), 'enemy').ids, ['e1'], 'your view counts their avenger');
  const ev1 = mv(s, 'e1', 3, 4);
  assert.equal(fired(ev1, 'vengeance').length, 1);
  assert.equal(s.turn, 'enemy');
  for (let k = 0; k < 5; k++) {
    const m2 = AI.chooseMove(Engine.viewFor(s, 'enemy'), { rng: Engine.makeRng(5 + k) });
    assert.equal(m2.pieceId, 'e1', 'the AI moves only the avenger');
  }
});

test('Take Up the Sword is not set off by a 4 or below, nor by an officer with nobody beside it', () => {
  let s = hand([['major', 5, 3], ['runner', 5, 2], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { vengeance: true } });
  s.turn = 'enemy';
  assert.equal(fired(mv(s, 'e0', 5, 3), 'vengeance').length, 0);
  s = hand([['colonel', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { vengeance: true } });
  s.turn = 'enemy';
  assert.equal(fired(mv(s, 'e0', 5, 3), 'vengeance').length, 0);
  assert.equal(s.memo.player.vengeance, undefined);
});

/* ---------- The pass's relics ---------- */
// Take Up the Sword (vengeance) was the ninth; it became a tactic in phase 4 (docs/ENGINE_REWORK.md section 4) and is checked as one below.
// The pass's relics as the relic audit left them (docs/RELIC_AUDIT.md): the Last Telegram merged into Captured Orders, and
// four commons became uncommons (the Soft Shoes and the Pincers become uncommons with their new rules).
const NINE = { tripwire: 'uncommon', prodding_rod: 'uncommon', soft_shoes: 'common', forced_march: 'uncommon', pincer: 'common', conscription: 'uncommon', captured_orders: 'uncommon' };
test('all nine relics of the pass: their own icon, the plan’s rarity, a rule in the registry, a coach tip, a How to play line, a FIRED sentence', () => {
  const S = sprites();
  for (const [id, rarity] of Object.entries(NINE)) {
    const r = C.RELICS[id];
    assert.ok(r, id);
    assert.equal(r.rarity, rarity, id + ' rarity');
    assert.match(r.icon, /^r_/);
    assert.ok(S[r.icon], id + ' has its icon ' + r.icon);
    assert.ok(r.tags.length && r.works && r.against && r.howto && r.text, id);
    const key = Object.keys(r.mods).find(k => (Engine.RULES[k] && !Engine.RULES[k].always) || (Engine.ACTIONS[k] && k !== 'forward')) || Object.keys(r.mods).find(k => Engine.RULES[k]);
    assert.ok(key, id + ' carries a rule');
    assert.ok(C.RULE_TIPS[key], key + ' coach tip');
    assert.equal(C.RULE_NAMES[key], r.name);
    assert.ok(C.FIRED[key] || key === 'softShoes' || key === 'pincer', key + ' FIRED sentence');
    assert.equal(C.RULE_ICON[key], r.icon);
  }
  // Take Up the Sword, the ninth, is a tactic now: its rule, its tip, its name, its report line and its icon as before.
  const T = C.TACTICS.vengeance;
  assert.ok(T && T.rarity === 'uncommon' && S[T.icon], 'vengeance, a tactic');
  assert.ok(C.RULE_TIPS.vengeance && C.FIRED.vengeance);
  assert.equal(C.RULE_NAMES.vengeance, T.name);
  assert.equal(C.RULE_ICON.vengeance, T.icon);
  const icons = Object.values(C.RELICS).map(r => r.icon);
  assert.equal(new Set(icons).size, icons.length, 'no two relics share art');
  // The tempo relics in the rules text, for both sides.
  const both = { player: TEMPO, enemy: TEMPO };
  assert.ok(C.rules('player', 'runner', both).some(l => /^The Draft Wheel/.test(l)));
  assert.ok(C.rules('enemy', 'captain', both).some(l => /^Take Up the Sword/.test(l)));
  const doc = C.doctrineLines(TEMPO).join(' ');
  for (const n of ['The Hobnailed Boots:', 'The Draft Wheel:', 'Take Up the Sword:']) assert.ok(doc.includes(n), n);
});

test('the nine relics are in the reward and trader pools (the Hobnailed Boots for the Grand Army), and Rules in force lists each one held', () => {
  const run = Run.newRun({ seed: 11, start: 'grandarmy' });
  const pool = Run.relicPool(run);
  for (const id of Object.keys(NINE)) assert.ok(pool.includes(id), id + ' in the pool');
  assert.ok(Run.tacticOpen(run, C.TACTICS.vengeance), 'Take Up the Sword is open to the tactic draw');
  // Dealt by the reward and the trader: over many draws every one turns up.
  const seen = new Set();
  for (let k = 0; k < 300; k++) {
    const r = Run.newRun({ seed: 100 + k, start: 'grandarmy' });
    for (const o of Run.victorySpoils(r, 'elite')) if (o.kind === 'relic') seen.add(o.id);
    Run.openShop(r);
    for (const o of r.pending.relics) seen.add(o.id);
  }
  for (const id of Object.keys(NINE)) assert.ok(seen.has(id), id + ' dealt');
  // Held, every one appears on the card, with its uses left once the fight is on.
  const g = Run.newRun({ seed: 12, start: 'grandarmy' });
  for (const id of Object.keys(NINE)) Run.giveRelic(g, id);
  const rif = C.rulesInForce({ g: null, startId: 'grandarmy', relics: g.relics, act: 1 });
  for (const id of Object.keys(NINE)) assert.ok(rif.yours.some(x => x.name === C.RELICS[id].name), C.RELICS[id].name + ' on Rules in force');
});

test('the Service Revolver and the Salt Line are retired: out of every pool, paid back in silver on load, their rules kept for the masters', () => {
  assert.equal(C.RELICS.revolver, undefined);
  assert.equal(C.RELICS.salt, undefined);
  for (let k = 0; k < 50; k++) {
    const r = Run.newRun({ seed: 900 + k });
    assert.ok(!Run.relicPool(r).some(id => id === 'revolver' || id === 'salt'));
  }
  const run = Run.newRun({ seed: 5 });
  run.relics.push('revolver', 'salt');
  run.pending = { options: [{ kind: 'relic', id: 'salt' }, { kind: 'relic', id: 'pincer' }] };
  const before = run.silver;
  Run.sanitize(run);
  assert.deepEqual(run.relics, ['pallid_mask']);
  assert.equal(run.silver, before + 60 + 50);
  assert.deepEqual(run.pending.options.map(o => o.id), ['pincer']);
  Run.sanitize(run);
  assert.equal(run.silver, before + 110, 'paid once');
  // The Unpicker and the Mare still win ties with their 7 (warlordTies); a Whisperer at a warded book still stops.
  assert.equal(C.bossDoctrine('unpicker', 'grandarmy').warlordTies, true);
  assert.equal(Engine.outcome('assassin', 'banner', { defMods: Object.assign({}, Engine.MOD_DEFAULTS, { tomeWarded: true }) }), 'defender');
});

/* ---------- Never misleading, no loops ---------- */
function tempoFight(seed) {
  const rng = Engine.makeRng(seed);
  const pm = Object.assign({ masks: rng() < 0.5 ? 2 : 0, formation: rng() < 0.3 }, TEMPO);
  const em = Object.assign({ tiesWin: rng() < 0.15, pack: rng() < 0.2 ? ['runner', 'sapper'] : null }, TEMPO);
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f2b, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: pm, enemy: em }, seed: (rng() * 4e9) >>> 0 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
  for (const p of s.pieces.filter(q => q.owner === 'player')) {
    if (pm.masks && rng() < 0.25) { const faces = TYPES.filter(t => s.armies.player[t] && t !== p.type && t !== 'banner'); Engine.setMask(s, p.id, faces[Math.floor(rng() * faces.length)]); }
  }
  Engine.startBattle(s);
  return { s, rng };
}
function playTempo(seed, check) {
  const { s, rng } = tempoFight(seed);
  const n = { forcedMarch: 0, conscription: 0, vengeance: 0, avenge: 0 };
  let bad = null, plies = 0;
  while (s.phase === 'battle' && plies++ < 400 && !bad) {
    const side = s.turn;
    if (Engine.canAction(s, side, 'forward') && rng() < 0.3) {
      const ev = Engine.useAction(s, side, 'forward', null);
      if (!ev) return { bad: 'a Forward! offered by the view was refused' };
    }
    const moves = Engine.legalMoves(s, side);
    if (!moves.length) break;
    const att = moves.filter(m => m.attack), pool = att.length && rng() < 0.6 ? att : moves;
    const m = plies % 5 === 0 ? AI.chooseMove(Engine.viewFor(s, side), { rng }) : pool[Math.floor(rng() * pool.length)];
    const ev = Engine.applyMove(s, m);
    for (const e of ev.fired) {
      if (e.data.tooDeep) return { bad: 'chained too deep' };
      if (e.rule === 'forcedMarch') n.forcedMarch++;
      if (e.rule === 'conscription') n.conscription++;
      if (e.rule === 'vengeance') n[e.data.kind === 'avenge' ? 'avenge' : 'vengeance']++;
    }
    // The horrors' turn holds three moves at most; yours has no cap (the owner, 7 December 2026).
    if (s.phase === 'battle' && s.turn === 'enemy' && (s.movedThisTurn.enemy || []).length > 3) return { bad: 'the horrors made more than three moves in a turn' };
    bad = check(s);
  }
  return Object.assign(n, { bad, over: s.phase === 'over' });
}

test('never misleading: over 300 seeded fights with the three tempo rules on both sides, no fact lies and your marks never relax', () => {
  const tot = { forcedMarch: 0, conscription: 0, vengeance: 0, avenge: 0 };
  for (let g = 0; g < 300; g++) {
    const r = playTempo(4100 + g, s => {
      for (const obs of ['player', 'enemy']) for (const id in s.facts[obs]) if (s.facts[obs][id].includes(Engine.byId(s, id).type)) return `${obs} rules out the true type of ${id}`;
      for (const obs of ['player', 'enemy']) {
        const v = Engine.viewFor(s, obs), d = Deduce.ofView(v);
        if (obs === 'player' && d.relaxed) return 'the player’s marks relaxed';
        if (obs === 'player') for (const p of s.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed && !(d.pieces[p.id] && d.pieces[p.id].probs[p.type] > 0)) return `${p.id} (${p.type}) given no weight`;
        const a = Engine.legalMoves(s, s.turn).map(m => `${m.pieceId}>${m.r},${m.c}`).sort().join(' ');
        const b = Engine.legalMoves(Engine.viewFor(s, s.turn), s.turn).map(m => `${m.pieceId}>${m.r},${m.c}`).sort().join(' ');
        if (a !== b) return 'the view and the engine disagree on legal moves';
      }
      return null;
    });
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    for (const k in tot) tot[k] += r[k];
  }
  assert.ok(tot.forcedMarch > 30, 'The Hobnailed Boots fired ' + tot.forcedMarch);
  assert.ok(tot.conscription > 100, 'The Draft Wheel fired ' + tot.conscription);
  assert.ok(tot.vengeance > 50 && tot.avenge > 10, `Take Up the Sword ${tot.vengeance}, avengers ${tot.avenge}`);
});

test('100 fights with the tempo rules on both sides never throw, never chain too deep', () => {
  let complete = 0;
  for (let g = 0; g < 100; g++) {
    const r = playTempo(6200 + g, () => null);
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    if (r.over) complete++;
  }
  assert.ok(complete >= 50, `${complete} fights reached a natural conclusion`);
});

test('every tempo sentence fits the one-line report, for every party and both observers', () => {
  const s = hand([['colonel', 5, 3], ['runner', 7, 0], ['banner', 7, 7]], [['captain', 4, 3], ['banner', 0, 0], ['runner', 0, 7]]);
  for (const party of Object.keys(C.STARTS)) {
    C.setParty(party);
    const es = [];
    for (const side of ['player', 'enemy']) {
      for (const t of TYPES.filter(x => INFO[x].mover)) {
        for (const same of [true, false]) for (const bonus of [true, false]) es.push({ rule: 'forcedMarch', side, ids: [side === 'player' ? 'p0' : 'e0'], data: { kind: 'march', same, bonus, type: t } });
        if (INFO[t].rank <= 2) es.push({ rule: 'conscription', side, ids: [side === 'player' ? 'p0' : 'e0'], data: { kind: 'conscript', type: t, at: [7, 0] } });
        if (INFO[t].rank >= 5) for (const nn of [1, 2, 3]) es.push({ rule: 'vengeance', side, ids: ['p0'], data: { kind: 'vengeance', fell: t, n: nn } });
        es.push({ rule: 'vengeance', side, ids: [side === 'player' ? 'p1' : 'e1'], data: { kind: 'avenge', type: t } });
      }
      es.push({ rule: 'forward', side, ids: [], data: { kind: 'forward', march: true } });
    }
    for (const e of es) for (const o of ['player', 'enemy']) {
      const txt = C.firedText(e, o, s);
      assert.ok(txt.length <= 100, `${party}: ${txt.length}: ${txt}`);
    }
  }
  C.setParty('grandarmy');
});

/* ---------- The bot ---------- */
test('the bot calls Forward! when a step and a strike win what one move cannot, and plays forced-hold fights with the tempo relics', () => {
  // Your known Drum Major two squares below a known Sitter: step, then strike, with no reply between.
  const s = hand([['colonel', 6, 3], ['sapper', 7, 0], ['banner', 7, 7], ['major', 7, 2]], [['major', 4, 3], ['banner', 0, 6], ['runner', 0, 0], ['sapper', 0, 4]], { player: { forward: 2, forcedMarch: true } });
  Engine.reveal(s, Engine.byId(s, 'e0'), 'fight');
  const run = { fight: { game: s } };
  const a = Players.makePlayer('smart', { samples: 2, depth: 2, width: 4 }).act(run, Engine.makeRng(1), []);
  assert.deepEqual(a.action, { id: 'forward', target: null });
  for (const id of ['forced_march', 'conscription']) assert.ok(Players.relicWorth(id) > 0, id);
  assert.ok(Players.tacticWorth('vengeance') > 0, 'vengeance, a tactic');
  const Sim = require('../tools/playbot/sim.js');
  let forwards = 0;
  for (let i = 0; i < 2; i++) {
    const t = Sim.playFloorFight(700 + i, 3, 'smart', { samples: 1, depth: 2, width: 3, relics: ['forced_march', 'conscription', 'vengeance'] });
    assert.ok(typeof t.won === 'boolean');
    for (const id of ['forcedMarch', 'conscription', 'vengeance']) assert.ok(t.held.includes(id + '|player'), id + ' held');
    forwards += (t.actions && t.actions.forward) || 0;
  }
  assert.ok(forwards >= 1, 'the bot called Forward! in a forced-hold fight');
});

/* ---------- Review fixes (pass 2) ---------- */
test('Take Up the Sword lists every piece beside the fallen officer, traps and the Volume too, so its public list tells no kind', () => {
  // Your Drum Major at f3 (5,2) has a trap at g3 (6,2), the Volume at f2 (5,1) and a runner at f4 (5,3) beside it.
  const s = hand([['colonel', 5, 2], ['mine', 6, 2], ['banner', 5, 1], ['runner', 5, 3], ['runner', 7, 7]],
    [['captain', 4, 2], ['banner', 0, 0], ['runner', 0, 7]], { player: { vengeance: true } }, { player: ARMY16, enemy: ARMY16 });
  s.turn = 'enemy';
  const ev = mv(s, 'e0', 5, 2);
  const f = fired(ev, 'vengeance')[0];
  assert.equal(f.data.n, 3, 'the count is of every piece beside it');
  assert.deepEqual(f.ids, ['p0', 'p1', 'p2', 'p3']);
  const v = Engine.viewFor(s, 'enemy');
  assert.deepEqual(v.memo.player.vengeance.among, ['p1', 'p2', 'p3']);
  assert.deepEqual(Engine.doubleMovers(v, 'player').ids, ['p1', 'p2', 'p3']);
  assert.equal(C.firedText(f, 'enemy', s), 'Take Up the Sword: their Drum Major falls; one of the three beside it may move twice on their turn.');
  // Only the runner can move; it is the avenger.
  const a = mv(s, 'p3', 6, 3);
  assert.equal(fired(a, 'vengeance').length, 1);
  assert.equal(s.turn, 'player');
});

test('The Draft Wheel counts falls, not the dead now lying: a piece raised in between does not undo one of the two', () => {
  const s = threeFalls();
  s.mods.player.raise = 1; Engine.fillUses(s);
  assert.equal(s.uses.player.raise, 1);
  const att = (id, r, c) => { s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] }; return mv(s, id, r, c); };
  att('p1', 4, 1);
  for (const p of s.pieces) p.withdraws = 0;
  // Raise the runner (a free action), then the second falls.
  s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] };
  assert.ok(Engine.useAction(s, 'player', 'raise', 'p1'));
  assert.equal(Engine.byId(s, 'p1').alive, true);
  assert.equal(s.pieces.filter(q => q.owner === 'player' && !q.alive).length, 0);
  const ev = mv(s, 'p0', 4, 0);
  const f = fired(ev, 'conscription');
  assert.equal(f.length, 1, 'the second fall still fires it');
  assert.equal(f[0].data.type, 'assassin');
  assert.deepEqual(s.memo.player.conscription, { falls: 2, owed: 0 });
});
