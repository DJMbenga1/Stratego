'use strict';
/* The masters' ordeals, stages 2 and 3 (docs/ORDEALS.md 4.9): the fight's arithmetic (Out of Place, The Brand, The
 * First Stitch and its 'held', Skin for Skin, The Glutton, Close Quarters, The Pretender, The Heavy Coat, The Lesser
 * Hand, Wet Powder, The Ebb, the host priced at the rank pieces fight at) and moves and sight (Weary Feet, No Retreat,
 * The Undertow, The Rider, Moving Day, Seen Is Spent, Old Habits, Family Likeness, Candles for the Dead), each as its
 * entry says, both sides where it says, with the horrors' choosers reading their own view. The never-misleading fights
 * are in test/ordeals-honest.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');
const { INFO } = Engine;

/* A 6x6 position (ai-kit's, no water) with ordeals held: ords { id: params } on the player's side unless named in
 * enemyOrds; the player to move. Rows 0-1 are the horrors' deploy rows, 4-5 the player's. */
function pos(player, enemy, opts) {
  opts = opts || {};
  const mods = { player: Object.assign({}, opts.pmods), enemy: Object.assign({}, opts.emods) };
  const ords = [];
  for (const [id, p] of Object.entries(opts.ords || {})) { mods.player['ord_' + id] = p || true; ords.push({ id, params: p || null, side: 'player' }); }
  for (const [id, p] of Object.entries(opts.eords || {})) { mods.enemy['ord_' + id] = p || true; ords.push({ id, params: p || null, side: 'enemy' }); }
  const s = K.position(player, enemy, { mods, turn: opts.turn || 1 });
  s.ordeals = ords;
  s.turn = opts.side || 'player';
  return s;
}
const at = (s, r, c) => Engine.pieceAt(s, r, c);
const fight = (s, a, d, hyp) => Engine.outcome(a.type, d.type, Engine.fightOpts(s, a, d, hyp));
const move = (s, p, r, c) => Engine.applyMove(s, { pieceId: p.id, r, c });
// The outcome as a view sees it (the defender's kind asked of a hidden one): the engine's own path, so the odds agree.
const onView = (s, side, a, d) => { const v = Engine.viewFor(s, side), av = v.pieces.find(x => x.id === a.id), dv = v.pieces.find(x => x.id === d.id); return Engine.outcome(a.type, d.type, Engine.fightOpts(v, av, dv, { attType: a.type, defType: d.type })); };

/* ---------- Stage 2: the fight's arithmetic ---------- */
test('Out of Place: your pieces fight one rank lower where the fight is fought on its two back rows; the strike holds; every view agrees', () => {
  const s = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'colonel', r: 3, c: 3 }, { type: 'assassin', r: 2, c: 5 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'major', r: 1, c: 0 }, { type: 'major', r: 2, c: 3 }, { type: 'warlord', r: 1, c: 5 }, { type: 'banner', r: 0, c: 2 }], { ords: { outOfPlace: { k: 1 } } });
  const [inRows, open, strike] = [[2, 0], [3, 3], [2, 5]].map(([r, c]) => at(s, r, c));
  // Your 5 attacking its 4 on its back rows fights as 4: a tie, both fall.
  assert.equal(fight(s, inRows, at(s, 1, 0)), 'both');
  // On open ground (row 2), at full rank.
  assert.equal(fight(s, open, at(s, 2, 3)), 'attacker');
  // Its 4 that comes out and attacks yours on open ground meets you at full rank.
  assert.equal(fight(s, at(s, 2, 3), open), 'defender');
  // A 1 still strikes the 7 in its rows (the strike is the 1's work).
  assert.equal(fight(s, strike, at(s, 1, 5)), 'attacker');
  // The horrors' view gives the same number (the squares are public), and the AI builds such fights whole.
  assert.equal(onView(s, 'enemy', inRows, at(s, 1, 0)), 'both');
  assert.ok(Engine.posRulesHeld(Engine.viewFor(s, 'enemy')));
  assert.equal(Engine.rankOf(s, inRows, 'colonel', null, [1, 0]), 4);
  assert.equal(Engine.rankOf(s, inRows, 'colonel', null, [2, 0]), 5);
});

test('The Brand: the branded rank fights as 1 and loses its work and abilities (no clearing, no flight, no draw-back, no strike, no revenge); a branded trap gives way', () => {
  const s3 = pos([{ type: 'sapper', r: 2, c: 0 }, { type: 'banner', r: 5, c: 5 }], [{ type: 'mine', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { brand: { rank: 3 } } });
  assert.equal(fight(s3, at(s3, 2, 0), at(s3, 1, 0)), 'defender', 'a branded 3 clears no trap');
  const s2 = pos([{ type: 'runner', r: 4, c: 0 }, { type: 'seer', r: 4, c: 2 }, { type: 'banner', r: 5, c: 5 }], [{ type: 'major', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { brand: { rank: 2 } } });
  assert.deepEqual(Engine.movesFor(s2, at(s2, 4, 0)).map(m => m.r + ',' + m.c).sort(), ['3,0', '4,1', '5,0'], 'a branded runner steps one square');
  assert.equal(at(s2, 4, 2).withdraws, 0, 'a branded seer has no draw-back');
  assert.equal(Engine.stepReach(s2.mods.player, 'runner'), 1);
  assert.equal(Engine.farTypes(s2.mods.player).runner, -1, 'Deduce reads a long move as no runner of theirs');
  const s1 = pos([{ type: 'assassin', r: 2, c: 0 }, { type: 'martyr', r: 2, c: 2 }, { type: 'banner', r: 5, c: 5 }], [{ type: 'warlord', r: 1, c: 0 }, { type: 'major', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }], { ords: { brand: { rank: 1 } } });
  assert.equal(fight(s1, at(s1, 2, 0), at(s1, 1, 0)), 'defender', 'a branded 1 has no strike');
  assert.equal(fight(s1, at(s1, 2, 2), at(s1, 1, 2)), 'defender', 'a branded martyr drags nothing down');
  const s6 = pos([{ type: 'captain', r: 2, c: 0 }, { type: 'banner', r: 5, c: 5 }], [{ type: 'colonel', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { brand: { rank: 6 } } });
  const cap = at(s6, 2, 0);
  cap.quirks = ['steady'];
  assert.equal(fight(s6, cap, at(s6, 1, 0)), 'defender', 'a branded 6 fights as 1');
  assert.deepEqual(Engine.fightQuirks(s6, cap, at(s6, 1, 0), true), [], 'its abilities sleep');
  const sm = pos([{ type: 'mine', r: 2, c: 0 }, { type: 'banner', r: 5, c: 5 }], [{ type: 'runner', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { brand: { rank: 'mine' } }, side: 'enemy' });
  assert.equal(fight(sm, at(sm, 1, 0), at(sm, 2, 0)), 'attacker', 'anything clears a branded trap');
  assert.match(C.ordealLine({ id: 'brand', params: { rank: 6 } }), /^Your .+ \(6\) are misfiled: they fight as 1s/);
  assert.equal(C.ordealLine({ id: 'brand', params: { rank: 'mine' } }), 'Your traps are misfiled: a piece that attacks one clears it.');
  // The rank is dealt with the descent, on its own stream, and is the same every time it is asked.
  const run = Run.newRun({ seed: 9 });
  run.bosses[1] = 'watchman'; run.ordeals[1] = { id: 'brand', second: null, boss: 'watchman' };
  const a = Run.ordealsFor(run, 1)[0].params, b = Run.ordealsFor(run, 1)[0].params;
  assert.deepEqual(a, b);
  assert.ok([7, 6, 5, 4, 3, 2, 1, 'mine'].includes(a.rank));
  assert.ok(Run.ordealsFor(run, 1, { harsh: true })[0].params.also != null, 'its harsh form brands a second rank');
});

test('The First Stitch: its 5s to 7s are stitched once ("held" where it alone would fall, its foe alone where both would), struck for good; the odds agree', () => {
  const mk = () => pos([{ type: 'warlord', r: 2, c: 0 }, { type: 'captain', r: 2, c: 2 }, { type: 'martyr', r: 2, c: 4 }, { type: 'mine', r: 3, c: 1 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'captain', r: 1, c: 0 }, { type: 'captain', r: 1, c: 2 }, { type: 'captain', r: 1, c: 4 }, { type: 'major', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }],
    { eords: { firstStitch: { min: 5 } } });
  let s = mk();
  const w = at(s, 2, 0), e = at(s, 1, 0);
  assert.equal(fight(s, w, e), 'held');
  assert.equal(onView(s, 'player', w, e), 'held', 'the odds on screen see the stitch');
  const ev = move(s, w, 1, 0);
  assert.equal(ev.attack.result, 'held');
  assert.ok(w.alive && e.alive && w.r === 2 && e.r === 1, 'nothing falls, nobody moves');
  assert.ok(w.revealed && e.revealed);
  assert.equal(s.memo.enemy.struck[e.id], 1);
  assert.ok(ev.fired.some(x => x.rule === 'firstStitch' && x.data.held));
  assert.equal(fight(s, w, e), 'attacker', 'the next blow finishes it');
  // A tie: yours falls, its officer stands; a martyr falls alone.
  s = mk();
  assert.equal(fight(s, at(s, 2, 2), at(s, 1, 2)), 'defender');
  assert.equal(fight(s, at(s, 2, 4), at(s, 1, 4)), 'defender', 'the martyr falls, the officer stands');
  // It attacks and would fall to your trap: held. Its 4s are never stitched.
  s = mk(); s.turn = 'enemy';
  assert.equal(fight(s, at(s, 1, 0), at(s, 2, 0)), 'held');
  const q = at(s, 1, 2); q.r = 2; q.c = 1;
  assert.equal(fight(s, q, at(s, 3, 1)), 'held');
  assert.equal(fight(s, at(s, 2, 0), at(s, 0, 0)), 'attacker', 'a 4 is not stitched');
  // The AI codes 'held' apart from a tie.
  assert.doesNotThrow(() => AI.scoreMoves(Engine.viewFor(s, 'player'), { noise: false }));
});

test('Skin for Skin: a mover of yours that destroys one of its movers takes the rank it fought at, and is bound from trades', () => {
  const s = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'major', r: 2, c: 2 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 1, c: 0 }, { type: 'runner', r: 0, c: 3 }, { type: 'banner', r: 0, c: 5 }], { ords: { skinForSkin: true } });
  const k = at(s, 2, 0);
  const ev = move(s, k, 1, 0);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(s.memo.player.skin[k.id], 3);
  assert.equal(Engine.rankOf(s, k), 3);
  assert.ok(ev.fired.some(x => x.rule === 'skinForSkin' && x.data.to === 3));
  assert.ok(Engine.bound(s, k));
  assert.equal(Engine.trade(s, 'player', k.id, at(s, 2, 2).id), false, 'a skinned piece is never traded');
  // The horrors read the same rank on their view (the kill showed both).
  const v = Engine.viewFor(s, 'enemy');
  assert.equal(Engine.rankOf(v, v.pieces.find(x => x.id === k.id), 'colonel'), 3);
});

test('The Glutton: each of its movers that destroys a piece of yours fights one rank higher; a fallen one loses its meals', () => {
  const s = pos([{ type: 'sapper', r: 2, c: 0 }, { type: 'colonel', r: 3, c: 0 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'major', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }], { eords: { glutton: { k: 1 } }, side: 'enemy' });
  const e = at(s, 1, 0);
  move(s, e, 2, 0);
  assert.equal(s.memo.enemy.fed[e.id], 1);
  assert.equal(Engine.rankOf(s, e), 5);
  assert.equal(fight(s, at(s, 3, 0), e), 'both', 'your 5 now meets a 5');
  assert.ok(Engine.bound(s, e), 'a fed horror is never shuffled or traded');
  s.turn = 'player';
  move(s, at(s, 3, 0), 2, 0);
  assert.ok(!e.alive);
  assert.ok(!s.memo.enemy.fed[e.id], 'a horror that falls loses its meals');
});

test('Close Quarters: one rank apart, both fall, both sides alike; a strike holds, and so does Ironclad on the higher', () => {
  const s = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'colonel', r: 2, c: 2 }, { type: 'assassin', r: 2, c: 4 }, { type: 'major', r: 3, c: 1 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'major', r: 1, c: 0 }, { type: 'sapper', r: 1, c: 2 }, { type: 'warlord', r: 1, c: 4 }, { type: 'colonel', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { closeQuarters: { k: 1 } } });
  assert.equal(fight(s, at(s, 2, 0), at(s, 1, 0)), 'both');
  assert.equal(fight(s, at(s, 2, 2), at(s, 1, 2)), 'attacker', 'two apart wins as ever');
  assert.equal(fight(s, at(s, 2, 4), at(s, 1, 4)), 'attacker', 'the strike holds');
  assert.equal(fight(s, at(s, 1, 0), at(s, 2, 0)), 'both', 'the horrors alike');
  at(s, 1, 0).quirks = ['iron'];
  assert.equal(fight(s, at(s, 3, 1), at(s, 1, 0)), 'both', 'an Ironclad 4 attacked by a 4 ties as ever');
  at(s, 2, 0).quirks = ['iron'];
  assert.equal(fight(s, at(s, 1, 0), at(s, 2, 0)), 'defender', 'an Ironclad 5 attacked by a 4 keeps its fight');
  at(s, 2, 0).quirks = []; at(s, 1, 0).quirks = ['iron'];
  assert.equal(fight(s, at(s, 2, 0), at(s, 1, 0)), 'both', 'an Ironclad 4 attacked by a 5 trades');
});

test('The Lesser Hand: attacking one four or more ranks above wins, both sides; Ironclad and an engine refuse it', () => {
  const s = pos([{ type: 'sapper', r: 2, c: 0 }, { type: 'sapper', r: 2, c: 2 }, { type: 'martyr', r: 2, c: 4 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'warlord', r: 1, c: 0 }, { type: 'captain', r: 1, c: 2 }, { type: 'colonel', r: 1, c: 4 }, { type: 'banner', r: 0, c: 5 }], { ords: { lesserHand: { k: 4 } } });
  assert.equal(fight(s, at(s, 2, 0), at(s, 1, 0)), 'attacker', 'a 3 takes a 7');
  assert.equal(fight(s, at(s, 2, 2), at(s, 1, 2)), 'defender', 'a 3 does not take a 6');
  assert.equal(fight(s, at(s, 2, 4), at(s, 1, 4)), 'attacker', 'a martyr attacking up wins outright');
  at(s, 1, 0).quirks = ['iron'];
  assert.equal(fight(s, at(s, 2, 0), at(s, 1, 0)), 'defender', 'Ironclad refuses it');
  at(s, 1, 0).quirks = [];
  s.mods.enemy.engineFive = true;
  assert.equal(fight(s, at(s, 2, 0), at(s, 1, 0)), 'defender', 'a Walking Engine refuses it');
});

test('Wet Powder: your traps stop only its 4s and lower; a 5 or more clears one; Barbed still bites; its own traps are untouched', () => {
  const s = pos([{ type: 'mine', r: 2, c: 0 }, { type: 'mine', r: 2, c: 2 }, { type: 'colonel', r: 3, c: 4 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'colonel', r: 1, c: 0 }, { type: 'major', r: 1, c: 2 }, { type: 'mine', r: 2, c: 4 }, { type: 'banner', r: 0, c: 5 }], { ords: { wetPowder: { min: 5 } }, side: 'enemy' });
  assert.equal(fight(s, at(s, 1, 0), at(s, 2, 0)), 'attacker');
  assert.equal(fight(s, at(s, 1, 2), at(s, 2, 2)), 'defender');
  at(s, 2, 0).quirks = ['barbed']; at(s, 2, 0).barbs = 1;
  assert.equal(fight(s, at(s, 1, 0), at(s, 2, 0)), 'both', 'Barbed takes the clearer down');
  assert.equal(fight(s, at(s, 3, 4), at(s, 2, 4)), 'defender', 'its own traps stop your 5');
});

test('The Pretender: your highest rank fights as 1, by the public counts; when the last of it falls the crown passes, told to both', () => {
  const s = pos([{ type: 'warlord', r: 2, c: 0 }, { type: 'captain', r: 2, c: 2 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'major', r: 1, c: 0 }, { type: 'sapper', r: 1, c: 2 }, { type: 'banner', r: 0, c: 5 }], { ords: { pretender: { crowns: 1 } } });
  assert.equal(Engine.rankOf(s, at(s, 2, 0)), 1);
  assert.equal(Engine.rankOf(s, at(s, 2, 2)), 6);
  // On the horrors' view, where your pieces are hidden: the same (the crowned rank is a public count).
  const v = Engine.viewFor(s, 'enemy');
  assert.equal(Engine.rankOf(v, v.pieces.find(x => x.r === 2 && x.c === 0), 'warlord'), 1);
  const ev = move(s, at(s, 2, 0), 1, 0);
  assert.equal(ev.attack.result, 'defender', 'a crowned 7 loses to a 4');
  assert.ok(ev.fired.some(x => x.rule === 'pretender' && x.data.to === 6));
  assert.equal(Engine.rankOf(s, at(s, 2, 2)), 1, 'the 6s wear the crown now');
  assert.match(C.ordealState({ id: 'pretender' }, s), /^Crowned: your .+ \(6\)\.$/);
});

test('The Heavy Coat: one rank lower for each ability by its count (curses aside); the horrors read a hidden piece as plain', () => {
  const s = pos([{ type: 'captain', r: 2, c: 0 }, { type: 'captain', r: 2, c: 2 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'colonel', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { heavyCoat: { k: 1 } } });
  const a = at(s, 2, 0), b = at(s, 2, 2);
  a.quirks = ['steady', 'wary', 'wary'];
  b.quirks = ['marked'];
  assert.equal(Engine.rankOf(s, a), 3, 'three copies, three ranks');
  assert.equal(Engine.rankOf(s, b), 6, 'a curse weighs nothing');
  s.mods.player.abilityMult = 2;
  assert.equal(Engine.rankOf(s, a), 1, 'the Copying Press counts as it says, never below 1');
  s.mods.player.abilityMult = 1;
  const v = Engine.viewFor(s, 'enemy');
  assert.equal(Engine.rankOf(v, v.pieces.find(x => x.id === a.id), 'captain'), 6, 'hidden: read as plain');
});

test('The Ebb: at the end of every 8 losses your movers that have not fought sink one rank; one fight keeps a piece safe', () => {
  const s = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'colonel', r: 4, c: 3 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 1, c: 0 }, { type: 'runner', r: 0, c: 3 }, { type: 'banner', r: 0, c: 5 }], { ords: { ebb: { n: 8 } }, turn: 8 });
  s.openingArmy.player += 8;
  const f = at(s, 2, 0), idle = at(s, 4, 3);
  move(s, f, 1, 0);
  assert.equal(s.memo.player.fought[f.id], 1);
  const ev = move(s, at(s, 0, 3), 0, 2);
  assert.ok(ev.fired.some(x => x.rule === 'ebb' && x.ids.includes(idle.id) && !x.ids.includes(f.id)));
  assert.equal(Engine.rankOf(s, idle), 4);
  assert.equal(Engine.rankOf(s, f), 5);
  assert.match(C.ordealLine({ id: 'ebb', params: { n: 7 } }), /^After every 7 losses/);
});

test('the host is priced at the rank your pieces fight at (the Brand, the Pretender, the Heavy Coat)', () => {
  const ords = p => [{ id: p[0], params: p[1] }];
  const cap = { type: 'captain', quirks: [] }, seven = { type: 'warlord', quirks: [] };
  assert.equal(Run.unitStrength(cap, ords(['brand', { rank: 6 }])), Engine.STRENGTH.assassin, 'a branded 6 weighs as a 1');
  assert.equal(Run.unitStrength(cap, ords(['brand', { rank: 5 }])), Engine.STRENGTH.captain);
  const army = { warlord: 1, captain: 1, banner: 1 };
  assert.equal(Run.unitStrength(seven, ords(['pretender', { crowns: 1 }]), army), Engine.STRENGTH.assassin, 'the crowned 7 weighs as a 1');
  assert.equal(Run.unitStrength(cap, ords(['pretender', { crowns: 1 }]), army), Engine.STRENGTH.captain);
  assert.equal(Run.unitStrength({ type: 'captain', quirks: ['wary'] }, ords(['heavyCoat', { k: 1 }])), Engine.STRENGTH.colonel, 'a coated 6 weighs as a 5');
});

/* ---------- Stage 3: moves and sight ---------- */
test('Weary Feet: a piece that moved rests your next turn (public, by token); the gate gives way when nothing else can move', () => {
  const s = pos([{ type: 'colonel', r: 3, c: 0 }, { type: 'mine', r: 4, c: 5 }, { type: 'colonel', r: 3, c: 3 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { wearyFeet: { turns: 1 } } });
  const a = at(s, 3, 0), b = at(s, 3, 3);
  move(s, a, 2, 0);
  move(s, at(s, 0, 0), 0, 1);
  assert.deepEqual(s.memo.player.rested, [a.id]);
  assert.equal(Engine.movesFor(s, a).length, 0, 'it rests');
  assert.ok(Engine.movesFor(s, b).length > 0);
  // The horrors' view agrees (the rested ids are public).
  assert.deepEqual(Engine.legalMoves(Engine.viewFor(s, 'player'), 'player'), Engine.legalMoves(s, 'player'));
  // With every other piece unable to move, it gives way.
  b.alive = false;
  assert.ok(Engine.gatesLapse(s, 'player'));
  assert.ok(Engine.movesFor(s, a).length > 0);
  const ev = move(s, a, 1, 0);
  assert.ok(ev.lapsed && ev.lapsed.includes('wearyFeet'));
});

test('No Retreat: forward and sideways only; a runner flies forward or sideways; the harsh form only forward but along the back row', () => {
  const s = pos([{ type: 'colonel', r: 3, c: 2 }, { type: 'runner', r: 4, c: 0 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { noRetreat: {} } });
  const back = m => m.r > 3;
  assert.ok(!Engine.movesFor(s, at(s, 3, 2)).some(back));
  assert.ok(Engine.movesFor(s, at(s, 3, 2)).some(m => m.r === 3));
  assert.ok(Engine.movesFor(s, at(s, 4, 0)).every(m => m.r <= 4));
  s.mods.player.ord_noRetreat = { forward: true };
  assert.ok(Engine.movesFor(s, at(s, 3, 2)).every(m => m.r < 3));
});

test('The Undertow: a moved piece beside a horror compels an attack by any piece (a walking trap too); with no attack it gives way and tells only what is true', () => {
  const s = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'major', r: 3, c: 4 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 1, c: 0 }, { type: 'runner', r: 1, c: 4 }, { type: 'banner', r: 0, c: 5 }], { ords: { undertow: {} } });
  assert.ok(Engine.legalMoves(s, 'player').some(m => !m.attack), 'an unmoved piece beside a horror does not compel');
  at(s, 2, 0).moved = true;
  const lm = Engine.legalMoves(s, 'player');
  assert.ok(lm.length && lm.every(m => m.attack), 'compelled: attacks only');
  assert.equal(C.ordealState({ id: 'undertow' }, s), 'The undertow: you must attack.');
  // A turn's move taken by an action (the Prodding Rod) is shut while it compels.
  const pr = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'sapper', r: 2, c: 4 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 1, c: 0 }, { type: 'runner', r: 1, c: 4 }, { type: 'banner', r: 0, c: 5 }], { ords: { undertow: {} }, pmods: { prod: true } });
  Engine.fillUses(pr);
  assert.ok(Engine.canAction(pr, 'player', 'prod'), 'not compelled: the rod may prod');
  at(pr, 2, 0).moved = true;
  assert.ok(!Engine.canAction(pr, 'player', 'prod') && !Engine.useAction(pr, 'player', 'prod', { by: at(pr, 2, 4).id, at: at(pr, 1, 4).id }), 'compelled: no prod');
  // A walking trap marked moved compels as any piece does (the public facts only).
  const t = pos([{ type: 'mine', r: 2, c: 0 }, { type: 'major', r: 4, c: 3 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { undertow: {} }, turn: 3 });
  at(t, 2, 0).moved = true;
  assert.ok(Engine.gatesLapse(t, 'player'), 'no attack anywhere: it gives way');
  const ev = move(t, at(t, 4, 3), 3, 3);
  assert.ok(ev.lapsed.includes('undertow'));
  const out = t.ruled.enemy[at(t, 2, 0).id] || [];
  assert.ok(out.length && !out.includes('mine'), 'the trap beside a horror is known to be no mover, which is true');
});

test('The Rider: every 3 losses the horrors choose a moved piece of yours, from their view; it must make the first move; if it cannot, it is shown', () => {
  const s = pos([{ type: 'colonel', r: 3, c: 0 }, { type: 'major', r: 3, c: 3 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 0, c: 0 }, { type: 'runner', r: 0, c: 3 }, { type: 'banner', r: 0, c: 5 }], { ords: { rider: { n: 3 } }, turn: 2, side: 'enemy' });
  s.openingArmy.player += 3;
  at(s, 3, 0).moved = true;
  const ev = move(s, at(s, 0, 3), 0, 2);
  const R = s.memo.player.rider;
  assert.deepEqual(R, { id: at(s, 3, 0).id, turn: 3 });
  assert.ok(ev.fired.some(x => x.rule === 'rider' && x.data.kind === 'ridden'));
  assert.ok(Engine.legalMoves(s, 'player').every(m => m.pieceId === R.id), 'only the ridden piece moves first');
  assert.ok(Engine.bound(s, at(s, 3, 0)));
  // The horrors choose from their own view: the chooser is given nothing else.
  const v = Engine.viewFor(s, 'enemy');
  assert.ok(Engine.puppets(v, 'player').some(q => q.id === R.id));
  assert.equal(typeof AI.pickPuppet(v, 'player'), 'string');
  // A ridden piece with no move: the turn is free, and it is shown.
  const t = pos([{ type: 'mine', r: 4, c: 0 }, { type: 'colonel', r: 3, c: 3 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { rider: { n: 3 } }, turn: 3 });
  const trap = at(t, 4, 0);
  trap.moved = true;
  t.memo.player.rider = { id: trap.id, turn: 3 };
  assert.ok(Engine.gatesLapse(t, 'player'));
  const e2 = move(t, at(t, 3, 3), 2, 3);
  assert.ok(e2.lapsed.includes('rider') && trap.revealed, 'the ridden piece is shown for both');
});

test('Moving Day: every 4 losses, before your move, the horrors swap two of your pieces side by side; not a move: no marks change', () => {
  const s = pos([{ type: 'mine', r: 4, c: 0 }, { type: 'banner', r: 5, c: 0 }, { type: 'colonel', r: 3, c: 3 }],
    [{ type: 'sapper', r: 0, c: 0 }, { type: 'runner', r: 0, c: 3 }, { type: 'banner', r: 0, c: 5 }], { ords: { movingDay: { n: 4 } }, turn: 3, side: 'enemy' });
  s.openingArmy.player += 4;
  const a = at(s, 4, 0), b = at(s, 5, 0);
  const ev = move(s, at(s, 0, 3), 0, 2);
  assert.ok(ev.fired.some(x => x.rule === 'movingDay' && x.data.kind === 'swap'));
  assert.deepEqual([a.r, a.c, b.r, b.c], [5, 0, 4, 0], 'the Volume pulled a square toward them');
  assert.ok(!a.moved && !b.moved, 'neither is marked moved');
  assert.deepEqual(s.memo.player.swapped.ids.slice().sort(), [a.id, b.id].sort());
  assert.deepEqual(AI.pickSwap(Engine.viewFor(s, 'enemy'), 'player').slice().sort(), [a.id, b.id].sort());
});

test('Seen Is Spent: every 6 losses your highest face-up piece of rank 5 or more falls, with no killer; a hidden or masked one is safe', () => {
  const s = pos([{ type: 'captain', r: 3, c: 0, shown: true }, { type: 'captain', r: 2, c: 3, shown: true }, { type: 'warlord', r: 4, c: 2 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 0, c: 0 }, { type: 'runner', r: 0, c: 3 }, { type: 'banner', r: 0, c: 5 }], { ords: { seenIsSpent: { n: 6, min: 5 } }, turn: 6, side: 'enemy' });
  s.openingArmy.enemy += 6;
  assert.equal(Engine.spentNext(s, 'player').id, at(s, 2, 3).id, 'among equals, the one farthest forward');
  const q = at(s, 2, 3);
  const ev = move(s, at(s, 0, 3), 0, 2);
  assert.ok(!q.alive && !q.killerId);
  assert.ok(ev.fired.some(x => x.rule === 'seenIsSpent'));
  assert.ok(at(s, 4, 2).alive, 'a hidden 7 is safe');
});

test('Old Habits: a piece set where its rank stood last fight starts face up, wears no face, and the horrors are never given the old layout', () => {
  const run = K.fightRun(13, { floor: 1, kind: 'boss', boss: 'watchman', ordeal: 'oldHabits', start: 'burglars' });
  run.lastSetups = [[]];
  Run.lockLineup(run);
  const g0 = run.fight.game;
  const mine = g0.pieces.filter(p => p.owner === 'player');
  // Remember this layout as the last fight's, and lay it again.
  g0.oldSetup = mine.slice(0, 3).map(p => ({ r: p.r, c: p.c, k: INFO[p.type].mover ? 'r' + INFO[p.type].rank : p.type }));
  assert.ok(Engine.habitOf(g0, mine[0]));
  assert.equal(Engine.canMask(g0, mine[0], mine[0].type === 'colonel' ? 'major' : 'colonel'), false, 'no face on a remembered square');
  const v = Engine.viewFor(g0, 'enemy');
  assert.ok(!('oldSetup' in v), 'the old layout is in no view');
  const res = Run.beginFight(run);
  for (const p of mine.slice(0, 3)) assert.ok(p.revealed && p.seen === 'start', 'it starts face up');
  assert.ok(res.fired.some(x => x.rule === 'oldHabits'));
  // The fight leaves its own setup for the next.
  assert.equal(run.lastSetups[0].length, mine.filter(p => p.alive).length);
  // The auto-place avoids the remembered squares.
  const g1 = Engine.createGame(Object.assign({}, Engine.BOARDS[run.fight.board], { armies: { player: { colonel: 1, major: 1, banner: 1 }, enemy: { major: 1, banner: 1 } }, oldSetup: [{ r: 7, c: 0, k: 'r5' }] }));
  assert.deepEqual(g1.oldSetup, [{ r: 7, c: 0, k: 'r5' }]);
});

test('Family Likeness: a piece of yours shown shows every hidden piece of its rank with it, as one volley; traps never', () => {
  const s = pos([{ type: 'captain', r: 3, c: 0 }, { type: 'captain', r: 4, c: 2 }, { type: 'runner', r: 4, c: 3 }, { type: 'seer', r: 4, c: 4 }, { type: 'mine', r: 4, c: 1 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 2, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { familyLikeness: {} }, side: 'enemy' });
  const ev = move(s, at(s, 2, 0), 3, 0);
  assert.ok(at(s, 4, 2).revealed, 'its kin are shown');
  assert.ok(!at(s, 4, 3).revealed && !at(s, 4, 1).revealed);
  assert.ok(ev.fired.some(x => x.rule === 'familyLikeness' && x.data.rank === 6));
  assert.ok(!ev.fired.some(x => x.data && x.data.tooDeep), 'nothing chains too deep');
  // Both 2s share a rank.
  Engine.withEvent(s, {}, () => Engine.reveal(s, at(s, 4, 3), 'eye'));
  assert.ok(at(s, 4, 4).revealed);
});

test('Candles for the Dead: a candle where a horror falls; after every move your hidden pieces on or beside one are shown; the Hand Mirror shuts them', () => {
  const s = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'major', r: 1, c: 1 }, { type: 'major', r: 2, c: 2 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'sapper', r: 1, c: 0 }, { type: 'runner', r: 0, c: 3 }, { type: 'banner', r: 0, c: 5 }], { ords: { candles: { radius: 1 } } });
  const ev = move(s, at(s, 2, 0), 1, 0);
  assert.deepEqual(s.memo.player.candles, [[1, 0]]);
  assert.ok(ev.fired.some(x => x.rule === 'candles' && x.data.kind === 'candle'));
  assert.ok(ev.fired.some(x => x.rule === 'candles' && x.data.kind === 'lit' && x.ids.includes(at(s, 1, 1).id)), 'the piece beside the candle is shown');
  assert.ok(!at(s, 2, 2).revealed, 'one two squares off is not');
  // The Hand Mirror shuts them: a piece that steps beside the candle stays hidden.
  s.mods.player.mirror = 1;
  move(s, at(s, 0, 3), 0, 2);
  move(s, at(s, 2, 2), 2, 1);
  move(s, at(s, 0, 2), 0, 3);
  move(s, at(s, 2, 1), 2, 0);
  assert.ok(!at(s, 2, 0).revealed);
  const v = Engine.viewFor(s, 'enemy');
  assert.deepEqual(v.memo.player.candles, [[1, 0]], 'the candles are public');
});

test('the horrors\' choosers read only their view: the same view, the same choice; nothing hidden reaches them', () => {
  const s = pos([{ type: 'colonel', r: 3, c: 0 }, { type: 'major', r: 3, c: 1 }, { type: 'mine', r: 4, c: 0 }, { type: 'banner', r: 5, c: 0 }],
    [{ type: 'sapper', r: 2, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { rider: { n: 3 }, movingDay: { n: 4 } } });
  at(s, 3, 0).moved = true; at(s, 3, 1).moved = true;
  const v = Engine.viewFor(s, 'enemy');
  assert.equal(AI.pickPuppet(v, 'player'), AI.pickPuppet(JSON.parse(JSON.stringify(v)), 'player'));
  assert.deepEqual(AI.pickSwap(v, 'player'), AI.pickSwap(JSON.parse(JSON.stringify(v)), 'player'));
  // Swapping the hidden kinds of two of your pieces changes nothing they choose.
  const t = JSON.parse(JSON.stringify(s));
  const x = t.pieces.find(p => p.r === 3 && p.c === 0), y = t.pieces.find(p => p.r === 3 && p.c === 1);
  [x.type, y.type] = [y.type, x.type];
  assert.equal(AI.pickPuppet(Engine.viewFor(t, 'enemy'), 'player'), AI.pickPuppet(v, 'player'));
});

test('every built ordeal of stages 2 and 3 has its line, its plaque, its How to play text and its live state', () => {
  global.self = global;
  require('../js/art-icons.js');
  const ids = ['outOfPlace', 'wearyFeet', 'oldHabits', 'brand', 'firstStitch', 'skinForSkin', 'glutton', 'movingDay', 'wetPowder', 'noRetreat', 'closeQuarters', 'pretender', 'heavyCoat', 'undertow', 'ebb', 'lesserHand', 'candles', 'familyLikeness', 'seenIsSpent', 'rider'];
  const run = K.fightRun(3, { floor: 2, kind: 'boss' });
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  for (const id of ids) {
    const O = C.ORDEALS[id];
    assert.ok(O.built && Engine.RULES[id], id);
    assert.ok(global.FD.SpriteData[O.icon], id + ' plaque');
    assert.ok(O.howto && O.howto.length > 40, id + ' how to play');
    assert.ok(O.line(O.params || null).length > 20 && (!O.harsh || O.line(Object.assign({}, O.params, O.harsh)).length > 20), id + ' line');
    assert.equal(typeof O.state(g, { id, params: O.params }), 'string', id + ' state');
    assert.equal(C.RULE_NAMES[id], O.name);
  }
  for (const k of ['mk_rest', 'mk_ridden', 'mk_swap', 'mk_struck', 'mk_candle']) assert.ok(global.FD.SpriteData[k], k);
});
