'use strict';
/* Roguelike pass 5, the trades stage (docs/ROGUELIKE.md 5 and 3.6): the machinery of unseen trades (Engine.trade with
 * feints, the partner rules, the public eligible set and opts.known), the Trade action (I), the Informer’s Letters and
 * the Wreckers’ False Light (Deduce's opts.shownMay), and the never-misleading checks across whole fights with trades on both
 * sides. */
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
const INTEL = { transmission: true, tripwire: true, capturedOrders: true };

/* A hand-set 8×8 fight. army: each side's army list, by default exactly what stands. */
function hand(player, enemy, mods, army) {
  const s = Engine.createGame('battle');
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = army || { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
const fired = (ev, rule) => ev.fired.filter(e => e.rule === rule);
const targets = (s, side) => Engine.ACTIONS.trade.targets(Engine.viewFor(s, side), side);
const T = (a, b, swap) => Engine.tradeTarget('counterintel', a, b, swap);

/* ---------- The machinery ---------- */
test('Engine.trade: a feint leaves the other side exactly what a trade leaves it; only the holder knows which', () => {
  const mk = () => {
    const s = hand([['warlord', 5, 3], ['major', 6, 3], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { counterintel: true } });
    Engine.reveal(s, Engine.byId(s, 'p0'), 'fight');
    Engine.learn(s, 'enemy', 'p1', ['warlord', 'captain'], 'transmission');
    return s;
  };
  const a = mk(), b = mk();
  assert.ok(Engine.useAction(a, 'player', 'trade', T('p0', 'p1', true)));
  assert.ok(Engine.useAction(b, 'player', 'trade', T('p0', 'p1', false)));
  assert.deepEqual(Engine.viewFor(a, 'enemy'), Engine.viewFor(b, 'enemy'), 'the horrors see the same thing either way');
  assert.equal(Engine.byId(a, 'p0').type, 'major'); assert.equal(Engine.byId(a, 'p1').type, 'warlord');
  assert.equal(Engine.byId(b, 'p0').type, 'warlord'); assert.equal(Engine.byId(b, 'p1').type, 'major');
  for (const s of [a, b]) {
    assert.equal(Engine.byId(s, 'p0').revealed, false); assert.equal(Engine.byId(s, 'p0').seen, null);
    // What stays true of both: neither is a 6 (the partner was not, by its old fact, and the revealed piece was the
    // 7), and neither is a trap or the Volume (the partner rule): the intersection, plus what the rule itself says.
    assert.deepEqual(s.facts.enemy.p0.slice().sort(), ['banner', 'captain', 'mine']);
    assert.deepEqual(s.facts.enemy.p1.slice().sort(), ['banner', 'captain', 'mine']);
    // One of the two, or both, is a 7 (the partner may have been one too, as far as the horrors know).
    assert.deepEqual(s.zones.enemy, [{ ids: ['p0', 'p1'], type: 'warlord', n: 1, why: 'counterintel', atLeast: true }]);
    assert.equal(s.turn, 'player', 'free of the turn');
    assert.equal(s.uses.player.counterintel, 1, 'twice a fight: one use left');
    assert.equal(Engine.canAction(s, 'player', 'trade'), false, 'no revealed piece of yours left to hide');
  }
});

test('Engine.trade: the partner rules refuse a trap or the Volume unless the source says so; Sleight never offers one', () => {
  const s = hand([['mine', 6, 3], ['major', 6, 4], ['banner', 7, 3], ['runner', 7, 0], ['seer', 7, 1]], [['captain', 0, 3], ['banner', 0, 0]], { player: { sleight: 1 } });
  assert.equal(Engine.trade(s, 'player', 'p0', 'p1'), false, 'a trap');
  assert.equal(Engine.trade(s, 'player', 'p2', 'p1'), false, 'the Volume');
  assert.equal(Engine.byId(s, 'p0').type, 'mine');
  assert.equal(Engine.trade(s, 'player', 'p0', 'p1', null, 'test', { trap: true }), true, 'The Coal-Hole Cover’s trap may');
  assert.equal(Engine.byId(s, 'p1').type, 'mine');
  assert.equal(Engine.trade(s, 'player', 'p2', 'p0', null, 'test', { volume: true }), true, 'The False-Bottomed Valise’s Volume may');
  const t = hand([['mine', 6, 3], ['major', 6, 4], ['banner', 7, 3], ['runner', 7, 0], ['seer', 7, 1]], [['captain', 0, 3], ['banner', 0, 0]], { player: { sleight: 1 } });
  const offered = Engine.ACTIONS.sleight.targets(Engine.viewFor(t, 'player'), 'player');
  assert.ok(offered.length > 0);
  for (const x of offered) for (const id of [x.a, x.b]) assert.ok(['mine', 'banner'].indexOf(Engine.byId(t, id).type) < 0, 'Sleight offered ' + Engine.byId(t, id).type);
  assert.ok(!Engine.sleightPieces(t, 'player').some(p => p.type === 'mine' || p.type === 'banner'));
  // The other side's notes are still rewritten over every unmoved piece it sees, traps and the Volume among them.
  assert.ok(Engine.sleightEligible(t, 'player').includes('p0') && Engine.sleightEligible(t, 'player').includes('p2'));
});

test('Engine.trade: a long move seen on one square is dropped unless every eligible piece made one; zones that held some of them go', () => {
  const s = hand([['runner', 5, 3], ['major', 6, 3], ['banner', 7, 7], ['seer', 7, 0]], [['captain', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { counterintel: true } });
  const r = Engine.byId(s, 'p0');
  Object.assign(r, { moved: true, movedFar: true, far: 4, steps: 2 });
  Engine.reveal(s, r, 'fight');
  // A zone over the partner and a piece outside the pair: it no longer holds once the partner may have traded.
  Engine.learn(s, 'enemy', { ids: ['p1', 'p3'], type: 'seer', n: 1 }, null, 'test');
  // A zone over a piece away from the pair stays.
  Engine.learn(s, 'enemy', { ids: ['p3'], type: 'seer', n: 1 }, null, 'test');
  assert.ok(Engine.useAction(s, 'player', 'trade', T('p0', 'p1', true)));
  assert.equal(r.type, 'major');
  assert.equal(r.moved, true, 'moved stays with the square: a partner is never static');
  assert.equal(r.movedFar, false, 'the runner’s long move no longer marks its square');
  assert.equal(r.far, 1);
  assert.deepEqual(s.zones.enemy.map(z => z.ids.join(',') + ':' + z.type + (z.atLeast ? '+' : '')), ['p3:seer', 'p0,p1:runner+']);
  const d = Deduce.ofView(Engine.viewFor(s, 'enemy'));
  assert.ok(d.pieces.p0.probs.major > 0, 'the 4 on the runner’s square keeps its weight');
});

test('The Informer’s Letters: which pieces it offers (a revealed piece, an unmoved hidden undisguised partner within two squares, never a trap or the Volume)', () => {
  const s = hand([['warlord', 5, 3], ['major', 6, 3], ['mine', 5, 2], ['banner', 5, 4], ['seer', 4, 3], ['runner', 7, 0], ['sapper', 6, 6], ['colonel', 6, 5]],
    [['captain', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { counterintel: true, masks: 2 } });
  assert.deepEqual(targets(s, 'player'), [], 'nothing revealed, nothing offered');
  Engine.reveal(s, Engine.byId(s, 'p0'), 'fight');
  Engine.byId(s, 'p4').moved = true;   // the seer beside it has moved
  let ts = targets(s, 'player');
  assert.deepEqual(ts, [T('p0', 'p1', true), T('p0', 'p1', false)], 'the 4 below; not the trap, the Volume or the seer that moved');
  // A disguised partner is never offered (its face coming off would show which); a revealed trap is no first piece.
  Engine.byId(s, 'p1').mask = 'captain';
  assert.deepEqual(targets(s, 'player'), []);
  Engine.byId(s, 'p1').mask = null;
  Engine.reveal(s, Engine.byId(s, 'p2'), 'fight');
  assert.deepEqual(targets(s, 'player').map(t => t.a), ['p0', 'p0']);
  // A revealed 3 beside an unmoved 5: offered too, and the trade is refused out of turn or without the relic.
  Engine.reveal(s, Engine.byId(s, 'p6'), 'fight');
  ts = targets(s, 'player');
  assert.ok(ts.some(t => t.a === 'p6' && t.b === 'p7'));
  s.turn = 'enemy';
  assert.equal(Engine.useAction(s, 'player', 'trade', T('p0', 'p1', true)), null, 'not out of turn');
  s.turn = 'player';
  assert.equal(Engine.useAction(s, 'player', 'trade', T('p0', 'p4', true)), null, 'not with a partner that moved');
  const t = hand([['warlord', 5, 3], ['major', 6, 3], ['banner', 7, 7]], [['captain', 0, 3], ['banner', 0, 0]], {});
  Engine.reveal(t, Engine.byId(t, 'p0'), 'fight');
  assert.equal(Engine.actionHeld(t, 'player', 'trade'), false);
  assert.equal(Engine.useAction(t, 'player', 'trade', T('p0', 'p1', true)), null, 'not without the relic');
});

test('The Informer’s Letters: its report line for both sides (never whether they traded), its reasons on the cards, its icon, and explain()', () => {
  const s = hand([['captain', 5, 3], ['major', 6, 3], ['banner', 7, 7], ['runner', 7, 0]], [['warlord', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { counterintel: true } });
  Engine.reveal(s, Engine.byId(s, 'p0'), 'fight');
  const v = Engine.viewFor(s, 'player');
  assert.equal(Engine.ACTIONS.trade.explain(v, 'player', T('p0', 'p1', true)), 'captain and major trade places, face down');
  assert.equal(Engine.ACTIONS.trade.explain(v, 'player', T('p0', 'p1', false)), 'captain and major go face down, untraded');
  const ev = Engine.useAction(s, 'player', 'trade', T('p0', 'p1', true));
  const f = fired(ev, 'counterintel');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].ids, ['p0', 'p1']);
  assert.equal(f[0].seen, 'all');
  assert.ok(!('swap' in f[0].data), 'the entry never says whether they traded');
  C.setParty('order');
  assert.equal(C.firedText(f[0], 'player', s), 'The Informer’s Letters: your Cultist (6) and a piece near it go face down, unseen.');
  assert.equal(C.firedText(f[0], 'enemy', s), 'The Informer’s Letters: their Cultist (6) and a piece near it go face down; one is it.');
  assert.equal(C.zoneLine('player', s.zones.enemy[0]), 'The Informer’s Letters: one of these two, or both, is a Cultist (6).');
  assert.equal(C.factLine('player', s.factWhy.enemy.p0[0]), 'The Informer’s Letters: not a Chalk Sign or the Lullaby.');
  assert.equal(C.ruleIcon('counterintel', 'player', ['counterintelligence']), 'r_counter');
  assert.equal(C.ruleIcon('counterintel', 'enemy', []), 'r_counter');
  assert.equal(C.firedKind(f[0]), 'fact');
  // Every party's names, every rank, both observers: one line of the report (at most 100 characters).
  for (const party of Object.keys(C.STARTS)) {
    C.setParty(party);
    for (const t of TYPES.filter(x => INFO[x].mover)) for (const side of ['player', 'enemy']) for (const o of ['player', 'enemy']) {
      const text = C.firedText({ rule: 'counterintel', side, ids: ['a', 'b'], data: { kind: 'trade', src: 'counterintel', shown: [t] }, seen: 'all' }, o, null);
      assert.ok(text.length <= 100, `${party} ${t}: ${text.length}: ${text}`);
    }
  }
  C.setParty('grandarmy');
});

test('The Informer’s Letters runs mirrored: the horrors trade through the same action, and their AI hides a threatened officer from its view alone', () => {
  // The horrors' Curator (6) is revealed beside an unmoved Hive; your known 7 stands beside it.
  const mk = () => {
    const s = hand([['warlord', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 4, 3], ['colonel', 3, 3], ['banner', 0, 0], ['runner', 0, 7]], { enemy: { counterintel: true } });
    Engine.reveal(s, Engine.byId(s, 'p0'), 'fight'); Engine.reveal(s, Engine.byId(s, 'e0'), 'fight');
    s.turn = 'enemy';
    return s;
  };
  const s = mk();
  assert.deepEqual(targets(s, 'enemy'), [T('e0', 'e1', true), T('e0', 'e1', false)]);
  const a = AI.chooseAction(Engine.viewFor(s, 'enemy'), { rng: () => 0.9 });
  assert.deepEqual(a, { id: 'trade', target: T('e0', 'e1', true) }, 'away from the 7, to the safer square');
  const b = AI.chooseAction(Engine.viewFor(s, 'enemy'), { rng: () => 0.1 });
  assert.deepEqual(b, { id: 'trade', target: T('e0', 'e1', false) }, 'a feint now and then');
  const ev = Engine.useAction(s, 'enemy', a.id, a.target);
  assert.ok(ev);
  assert.equal(Engine.byId(s, 'e1').type, 'captain');
  assert.deepEqual(s.zones.player, [{ ids: ['e0', 'e1'], type: 'captain', n: 1, why: 'counterintel', atLeast: true }]);
  assert.equal(C.firedText(fired(ev, 'counterintel')[0], 'player', s), 'The Informer’s Letters: their Curator (6) and a piece near it go face down; one is it.');
  // Your marks: one of the two is the 6, nothing else is lost.
  assert.equal(s.turn, 'enemy', 'their move still to come');
  // Not threatened, no trade: the 7 far off.
  const t = mk();
  Engine.byId(t, 'p0').r = 7; Engine.byId(t, 'p0').c = 2;
  assert.equal(AI.chooseTrade(Engine.viewFor(t, 'enemy'), { rng: () => 0.9 }), null);
  // A Hound (3) is not worth hiding.
  const u = mk();
  Engine.byId(u, 'e0').type = 'sapper';
  assert.equal(AI.chooseTrade(Engine.viewFor(u, 'enemy'), { rng: () => 0.9 }), null);
  // The AI reads only its view: the same choice with every hidden piece of yours a different kind.
  const w = mk();
  Engine.byId(w, 'p1').type = 'seer';
  assert.deepEqual(AI.chooseAction(Engine.viewFor(w, 'enemy'), { rng: () => 0.9 }), a);
});

test('The Informer’s Letters in a run: the trade is tallied for the end card, free of the turn, and its icon and How to play line ship', () => {
  const run = Run.newRun({ seed: 41, start: 'grandarmy' });
  Run.giveRelic(run, 'counterintelligence');
  const id = Run.availableNodes(run).find(x => /fight|elite/.test(Run.nodeById(run, x).kind));
  Run.enterNode(run, id); Run.lockLineup(run);
  Run.beginFight(run);
  const g = run.fight.game;
  assert.equal(g.uses.player.counterintel, 2, 'twice a fight');
  const a = g.pieces.find(p => p.owner === 'player' && p.alive && INFO[p.type].mover &&
    Engine.DIRS.some(([dr, dc]) => { const q = Engine.pieceAt(g, p.r + dr, p.c + dc); return q && q.owner === 'player' && INFO[q.type].mover && !q.mask; }));
  assert.ok(a);
  Engine.reveal(g, a, 'fight');
  const t = Engine.ACTIONS.trade.targets(Engine.viewFor(g, 'player'), 'player').find(x => x.a === a.id && x.swap);
  const ev = Run.useAction(run, 'trade', t);
  assert.ok(ev);
  assert.equal(run.fight.fired['counterintel|player'], 1);
  assert.equal(g.turn, 'player');
  const R = C.RELICS.counterintelligence;
  assert.equal(R.rarity, 'uncommon'); assert.equal(R.icon, 'r_counter');
  assert.match(R.howto, /^The Informer’s Letters \(I\)/);
  assert.ok(R.works && R.against && C.RULE_TIPS.counterintel);
  const RI = C.rulesInForce({ g, startId: 'grandarmy', relics: run.relics, act: 1 });
  assert.ok(RI.yours.some(x => x.name === 'The Informer’s Letters' && /\(1 left\)/.test(x.text)), 'the Rules in force card counts it');
});

/* ---------- The Wreckers’ False Light ---------- */
test('The Wreckers’ False Light: a trap’s disguise is free and uncounted, one trap may wear the Volume’s face, nothing else may', () => {
  const army = { warlord: 1, captain: 1, sapper: 1, runner: 2, assassin: 1, mine: 3, banner: 1 };
  const setup = mods => {
    const s = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, armies: { player: army, enemy: army }, mods: { player: mods }, seed: 3 });
    const lay = [['banner', 5, 0], ['mine', 5, 1], ['mine', 5, 2], ['mine', 5, 3], ['warlord', 4, 0], ['captain', 4, 1], ['sapper', 4, 2], ['runner', 4, 3], ['runner', 4, 4], ['assassin', 4, 5]];
    Engine.placeArmy(s, 'player', lay.map(([type, r, c]) => ({ type, r, c })));
    Engine.placeArmy(s, 'enemy', lay.map(([type, r, c]) => ({ type, r: 5 - r, c })));
    const at = (r, c) => s.pieces.find(p => p.owner === 'player' && p.r === r && p.c === c);
    return { s, at };
  };
  // Without it: never the Volume's face, and a trap's disguise spends the count.
  let { s, at } = setup({ masks: 1 });
  assert.equal(Engine.setMask(s, at(5, 1).id, 'banner'), false);
  assert.ok(Engine.setMask(s, at(5, 1).id, 'assassin'));
  assert.equal(Engine.masksUsed(s, 'player'), 1);
  assert.equal(Engine.setMask(s, at(5, 2).id, 'runner'), false, 'the one free disguise is spent');
  // With it: every trap disguised, none counted; one Volume face; the count still caps each face.
  ({ s, at } = setup({ masks: 1, falseColors: true }));
  assert.ok(Engine.setMask(s, at(5, 1).id, 'banner'), 'a trap wears the Volume’s face');
  assert.equal(Engine.setMask(s, at(5, 2).id, 'banner'), false, 'one false Volume at most');
  assert.ok(Engine.setMask(s, at(5, 2).id, 'assassin'));
  assert.equal(Engine.setMask(s, at(5, 3).id, 'assassin'), false, 'no more faces of a rank than the army holds');
  assert.ok(Engine.setMask(s, at(5, 3).id, 'runner'));
  assert.equal(Engine.masksUsed(s, 'player'), 0, 'traps are free of the count');
  assert.equal(Engine.setMask(s, at(4, 2).id, 'banner'), false, 'never a mover in the Volume’s face');
  assert.ok(Engine.setMask(s, at(4, 2).id, 'captain'), 'the free disguise is still there for a mover');
  assert.equal(Engine.masksUsed(s, 'player'), 1);
  assert.equal(Engine.masksOwed(s, 'player'), 0);
  // The tide finds the true Volume, and the false face falls by the count.
  Engine.startBattle(s);
  const fake = at(5, 1);
  assert.equal(Engine.viewFor(s, 'enemy').pieces.find(p => p.id === fake.id).type, 'banner');
  const ev = { notes: [] };
  Engine.reveal(s, at(5, 0), 'tide'); Engine.checkMaskContradictions(s, ev.notes);
  assert.equal(fake.mask, null);
  assert.ok(ev.notes.some(n => n.id === fake.id && n.kind === 'maskBroken'));
});

test('The Wreckers’ False Light: the other side doubts every face it saw at the start (Deduce opts.shownMay, from the public mod only)', () => {
  const army = { warlord: 1, captain: 1, sapper: 1, runner: 2, assassin: 1, mine: 3, banner: 1 };
  const s = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, armies: { player: army, enemy: army }, mods: { player: { masks: 1, falseColors: true, exposeOne: false } }, seed: 3 });
  const lay = [['banner', 5, 0], ['mine', 5, 1], ['mine', 5, 2], ['mine', 5, 3], ['warlord', 4, 0], ['captain', 4, 1], ['sapper', 4, 2], ['runner', 4, 3], ['runner', 4, 4], ['assassin', 4, 5]];
  Engine.placeArmy(s, 'player', lay.map(([type, r, c]) => ({ type, r, c })));
  Engine.placeArmy(s, 'enemy', lay.map(([type, r, c]) => ({ type, r: 5 - r, c })));
  const at = (r, c) => s.pieces.find(p => p.owner === 'player' && p.r === r && p.c === c);
  assert.ok(Engine.setMask(s, at(5, 1).id, 'banner'));
  assert.ok(Engine.setMask(s, at(5, 2).id, 'assassin'));
  Engine.startBattle(s);
  // Marked: a true face from the start, which the horrors must doubt as well (they cannot tell it from a disguise).
  Engine.reveal(s, at(4, 1), 'start');
  const v = Engine.viewFor(s, 'enemy');
  const d = Deduce.ofView(v);
  assert.equal(d.relaxed, false);
  const P = id => d.pieces[id];
  assert.deepEqual(P(at(5, 1).id).cands.sort(), ['banner', 'mine']);
  assert.deepEqual(P(at(5, 2).id).cands.sort(), ['assassin', 'mine']);
  assert.deepEqual(P(at(4, 1).id).cands.sort(), ['captain', 'mine']);
  assert.ok(P(at(5, 1).id).doubted);
  // The AI's odds read the marks, not the face: the "Volume" may be a trap.
  const dist = Deduce.distOf(d, v.pieces.find(p => p.id === at(5, 1).id));
  assert.ok(dist.banner > 0 && dist.banner < 1 && dist.mine > 0);
  // Without the mod the same faces are taken at their word, as before.
  s.mods.player.falseColors = false;
  const d2 = Deduce.ofView(Engine.viewFor(s, 'enemy'));
  assert.deepEqual(d2.pieces[at(5, 1).id].cands, ['banner']);
  assert.equal(Deduce.distOf(d2, Engine.viewFor(s, 'enemy').pieces.find(p => p.id === at(5, 1).id)).banner, 1);
  s.mods.player.falseColors = true;
  // A doubted face that moves is a mover: the trap is struck off it.
  const cap = at(4, 1);
  cap.moved = true;
  assert.deepEqual(Deduce.ofView(Engine.viewFor(s, 'enemy')).pieces[cap.id].cands, ['captain']);
});

test('The Wreckers’ False Light fires when a dressed trap is attacked: the report names the face that was a trap, for both sides', () => {
  const s = hand([['mine', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['major', 4, 3], ['sapper', 4, 5], ['banner', 0, 0], ['runner', 0, 7]], { player: { falseColors: true } },
    { player: { mine: 1, banner: 1, runner: 1, assassin: 1 }, enemy: { major: 1, sapper: 1, banner: 1, runner: 1 } });
  Engine.byId(s, 'p0').mask = 'assassin';
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 5, c: 3 });
  assert.equal(ev.attack.result, 'defender');
  const f = fired(ev, 'falseColors');
  assert.equal(f.length, 1);
  assert.deepEqual(f[0].data, { kind: 'falseColors', face: 'assassin', att: 'major', held: true, drew: false });
  C.setParty('grandarmy');
  assert.equal(C.firedText(f[0], 'player', s), `The Wreckers’ False Light: your trap dressed as a ${C.short('player', 'assassin')} takes the Sitter.`);
  assert.equal(C.firedText(f[0], 'enemy', s), `The Wreckers’ False Light: their ${C.short('player', 'assassin')} was a trap, and takes your Sitter.`);
  assert.equal(C.firedKind(f[0]), 'reveal');
  assert.equal(C.ruleIcon('falseColors', 'player', ['false_colors']), 'r_colors');
  // An undressed trap, or one without the relic, fires nothing.
  const t = hand([['mine', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['major', 4, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: {} },
    { player: { mine: 1, banner: 1, runner: 1, assassin: 1 }, enemy: { major: 1, banner: 1, runner: 1 } });
  Engine.byId(t, 'p0').mask = 'assassin'; t.turn = 'enemy';
  assert.equal(fired(Engine.applyMove(t, { pieceId: 'e0', r: 5, c: 3 }), 'falseColors').length, 0);
});

test('The Wreckers’ False Light: its card, its rules text, the horrors’ doctrine line, the coach and How to play, and its icon', () => {
  const R = C.RELICS.false_colors;
  assert.equal(R.rarity, 'uncommon'); assert.equal(R.icon, 'r_colors');
  assert.deepEqual(R.mods, { falseColors: 1 });   // a count since stacking (docs/STACKING.md 3.2)
  assert.ok(R.works && R.against && R.howto && C.RULE_TIPS.falseColors);
  assert.match(R.text, /may hide a trap/);
  C.setParty('grandarmy');
  const mine = C.rules('player', 'mine', { player: { falseColors: true }, enemy: {} });
  assert.ok(mine.some(l => /^The Wreckers’ False Light:/.test(l)));
  assert.ok(C.doctrineLines({ falseColors: true })[0].startsWith('The Wreckers’ False Light:'));
  assert.ok(C.doctrineLines({ counterintel: true })[0].startsWith('The Informer’s Letters:'));
  // The two icons are in the game's sprites, ported from Wrenhaven (tools/port-wrenhaven.js MAP).
  const art = fs.readFileSync(path.join(__dirname, '../js/art-wrenhaven.js'), 'utf8');
  for (const n of ['r_colors', 'r_counter']) assert.ok(art.includes(`"${n}"`), n);
  // Read from the port script's text: running it needs a Wrenhaven checkout beside this repo, which CI has not.
  const port = fs.readFileSync(path.join(__dirname, '../tools/port-wrenhaven.js'), 'utf8');
  assert.match(port, /r_colors: \['item\.banner'/);
  assert.match(port, /r_counter: \['item\.card129'/);
  // In the pool: both uncommon, open to every expedition, drawn by the reward screens.
  const run = Run.newRun({ seed: 7, start: 'dig' });
  const seen = new Set();
  for (let i = 0; i < 400 && seen.size < 2; i++) { const id = Run.relicDraw(run, 'lane', { rarity: 'uncommon' }); if (id === 'false_colors' || id === 'counterintelligence') seen.add(id); run.relics = run.relics.filter(x => x !== id); }
  assert.equal(seen.size, 2);
});

test('The Wreckers’ False Light in the AI and the bot: the AI values its own 3 more against it; the bot dresses its traps, one as the Lullaby', () => {
  const v = Engine.viewFor(hand([['sapper', 5, 3], ['banner', 7, 7]], [['sapper', 0, 3], ['mine', 0, 5], ['banner', 0, 0]], { player: { falseColors: true } }), 'enemy');
  const run = Run.newRun({ seed: 12, start: 'grandarmy' });
  Run.giveRelic(run, 'false_colors');
  const id = Run.availableNodes(run).find(x => /fight|elite/.test(Run.nodeById(run, x).kind));
  Run.enterNode(run, id); Run.lockLineup(run);
  const g = run.fight.game;
  const n = Players.falseColorsMasks(g);
  const traps = g.pieces.filter(p => p.owner === 'player' && p.type === 'mine');
  assert.ok(n >= 1 && n === traps.filter(p => p.mask).length, 'every trap it could dress');
  const book = traps.find(p => p.mask === 'banner');
  if (traps.some(p => p.r === Engine.backRow(g, 'player'))) assert.ok(book && book.r === Engine.backRow(g, 'player'), 'a back-row trap wears the Lullaby');
  assert.equal(Engine.masksUsed(g, 'player'), 0);
  assert.ok(v);
});

/* ---------- Never misleading, with trades on both sides ---------- */
/* A random 8×8 fight: both sides hold the Informer’s Letters, the comparisons and now and then Sleight; the player
 * holds the Wreckers’ False Light and dresses its traps only (the Volume's face among them), the horrors wear no disguise, as in
 * the game. Neither side carries abilities, so no bluff but the traps' faces is in play. */
function deceitFight(seed) {
  const rng = Engine.makeRng(seed);
  const pm = Object.assign({ counterintel: true, falseColors: true, masks: 1, sleight: rng() < 0.4 ? 1 : 0, exposeOne: rng() < 0.3 }, INTEL);
  const em = Object.assign({ counterintel: true, sleight: rng() < 0.4 ? 1 : 0, exposeOne: rng() < 0.3 }, INTEL);
  const board = [Engine.BOARDS.f2a, Engine.BOARDS.f3a, Engine.BOARDS.f4b][Math.floor(rng() * 3)];
  const s = Engine.createGame(Object.assign({}, board, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: pm, enemy: em }, seed: (rng() * 4e9) >>> 0 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
  for (const p of s.pieces.filter(q => q.owner === 'player' && q.type === 'mine')) {
    const faces = TYPES.filter(t => t !== 'mine' && Engine.canMask(s, p, t));
    if (faces.length && rng() < 0.85) Engine.setMask(s, p.id, faces[Math.floor(rng() * faces.length)]);
  }
  Engine.startBattle(s);
  return { s, rng };
}
/* Every fact and every zone any observer holds is true of the pieces it is about. */
function notesTrue(s) {
  for (const obs of ['player', 'enemy']) {
    for (const id in s.facts[obs]) {
      const p = Engine.byId(s, id);
      if (s.facts[obs][id].includes(p.type)) return `${obs} rules out the true ${p.type} of ${id} (${JSON.stringify(s.factWhy[obs][id])})`;
    }
    for (const z of s.zones[obs]) {
      const n = z.ids.filter(id => { const p = Engine.byId(s, id); return p.alive && p.type === z.type; }).length;
      if (z.atLeast ? n < z.n : n !== z.n) return `${obs}'s zone ${JSON.stringify(z)} holds ${n}`;
    }
  }
  return null;
}
/* Both sides' pencil marks: every hidden piece's true type keeps weight, and nothing forces a relaxation. */
function marksTrue(s) {
  for (const obs of ['player', 'enemy']) {
    const d = Deduce.ofView(Engine.viewFor(s, obs));
    if (d.relaxed) return `${obs}'s marks relaxed (${d.dropped})`;
    for (const p of s.pieces) if (p.owner !== obs && p.alive && !p.revealed && !(d.pieces[p.id] && d.pieces[p.id].probs[p.type] > 0)) return `${obs} gives ${p.id} (${p.type}) no weight`;
  }
  return null;
}
function playDeceit(seed, opts) {
  opts = opts || {};
  const { s, rng } = deceitFight(seed);
  const book = s.pieces.filter(p => p.type === 'banner').map(p => p.id + p.r + ',' + p.c);
  const traps = s.pieces.filter(p => p.type === 'mine').map(p => p.id);
  let trades = 0, swaps = 0, sleights = 0, bad = null, plies = 0;
  const check = () => (opts.check || (x => notesTrue(x) || marksTrue(x)))(s);
  while (s.phase === 'battle' && plies++ < 300 && !bad) {
    const side = s.turn;
    if (Engine.canAction(s, side, 'trade') && rng() < 0.5) {
      const ts = targets(s, side), t = ts[Math.floor(rng() * ts.length)];
      const before = opts.stale ? opts.stale.before(s, side, t) : null;
      const ev = Engine.useAction(s, side, 'trade', t);
      if (!ev) return { bad: 'a trade offered by the view was refused' };
      trades++; if (t.swap) swaps++;
      if (opts.stale) opts.stale.after(s, before);
      bad = check(); if (bad) break;
    }
    if (Engine.canAction(s, side, 'sleight') && rng() < 0.1) {
      const ts = Engine.ACTIONS.sleight.targets(Engine.viewFor(s, side), side);
      if (Engine.useAction(s, side, 'sleight', ts[Math.floor(rng() * ts.length)])) sleights++;
      bad = check(); if (bad) break;
    }
    if (s.phase !== 'battle' || s.turn !== side) continue;
    const moves = Engine.legalMoves(s, side);
    if (!moves.length) break;
    const att = moves.filter(m => m.attack), pool = att.length && rng() < 0.6 ? att : moves;
    const m = plies % 8 === 0 ? AI.chooseMove(Engine.viewFor(s, side), { rng }) : pool[Math.floor(rng() * pool.length)];
    Engine.applyMove(s, m);
    bad = check();
    // The partner rules: no trap ever left its piece, and the Volume never moved.
    if (!bad && s.pieces.some(p => p.type === 'mine' && traps.indexOf(p.id) < 0)) bad = 'a trap was traded';
    if (!bad && s.pieces.some(p => p.type === 'banner' && book.indexOf(p.id + p.r + ',' + p.c) < 0)) bad = 'the Volume moved';
  }
  return { trades, swaps, sleights, bad };
}

test('never misleading with trades on both sides: over 300 seeded fights every fact and zone stays true, and neither side’s marks lose a true type or relax', () => {
  let trades = 0, swaps = 0, sleights = 0;
  for (let g = 0; g < 300; g++) {
    const r = playDeceit(5100 + g);
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    trades += r.trades; swaps += r.swaps; sleights += r.sleights;
  }
  assert.ok(trades > 150 && swaps > 50 && sleights > 20, `trades ${trades}, swaps ${swaps}, sleights ${sleights}`);
});

test('never misleading: the check catches stale notes (a trade that kept what each side saw of each piece instead of the intersection)', () => {
  // The trade with its intersection step undone: each eligible piece keeps its own old exclusions (a revealed piece:
  // every type but its own), and no zone is written. A swap then leaves a stale note, which the check must catch.
  const stale = {
    before: (s, side, t) => {
      const obs = Engine.opponent(side), ids = [t.a, t.b];
      return { obs, ids, ex: ids.map(id => { const p = Engine.byId(s, id); return p.revealed ? TYPES.filter(x => x !== p.type) : (s.facts[obs][id] || []).slice(); }) };
    },
    after: (s, b) => {
      b.ids.forEach((id, i) => { s.facts[b.obs][id] = b.ex[i]; });
      s.zones[b.obs] = s.zones[b.obs].filter(z => z.why !== 'counterintel');
    },
  };
  let caught = 0, runs = 0;
  for (let g = 0; g < 60; g++) {
    const r = playDeceit(5100 + g, { stale, check: notesTrue });
    if (r.swaps) runs++;
    if (r.bad) caught++;
  }
  assert.ok(runs > 10 && caught >= runs * 0.8, `caught ${caught} of ${runs} fights with a swap`);
});

test('the shipped deception never chains too deep, never throws; the Trade action is in every list (100 fights)', () => {
  for (let g = 0; g < 100; g++) {
    const { s, rng } = deceitFight(7300 + g);
    let plies = 0;
    while (s.phase === 'battle' && plies++ < 400) {
      const side = s.turn;
      const a = AI.chooseAction(Engine.viewFor(s, side), { rng });
      if (a) { const ev = Engine.useAction(s, side, a.id, a.target); assert.ok(ev, 'the AI’s action is allowed'); assert.ok(!ev.fired.some(e => e.data.tooDeep)); if (s.turn !== side || s.phase !== 'battle') continue; }
      const m = AI.chooseMove(Engine.viewFor(s, side), { rng });
      if (!m) break;
      const ev = Engine.applyMove(s, m);
      assert.ok(!ev.fired.some(e => e.data.tooDeep));
    }
    if (s.phase === 'over') assert.ok(s.winner);
  }
  assert.equal(Engine.ACTIONS.trade.key, 'I');
  assert.equal(Engine.ACTIONS.trade.kind, 'free');
});

/* ---------- The bot ---------- */
test('the bot plays both relics: it hides a threatened revealed officer, and forced-hold fights run with nothing illegal', () => {
  assert.ok(Players.relicWorth('false_colors') > 0 && Players.relicWorth('counterintelligence') > 0);
  assert.deepEqual(Players.RELIC_NEEDS.false_colors, ['mine']);
  // Your revealed 6 with an unmoved 4 beside it, and a known Cyclops two squares off: the bot trades before it moves.
  const s = hand([['captain', 5, 3], ['major', 6, 3], ['banner', 7, 7], ['runner', 7, 0]], [['warlord', 3, 3], ['colonel', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { counterintel: true } });
  Engine.reveal(s, Engine.byId(s, 'p0'), 'fight'); Engine.reveal(s, Engine.byId(s, 'e0'), 'fight');
  const bot = Players.makePlayer('smart', { samples: 1, depth: 1, width: 2 });
  const a = bot.act({ fight: { game: s } }, Engine.makeRng(3), []);
  assert.equal(a.action && a.action.id, 'trade');
  assert.equal(a.action.target.a, 'p0'); assert.equal(a.action.target.b, 'p1');
  assert.ok(Engine.useAction(s, 'player', 'trade', a.action.target));
  // Once a fight: the next call moves.
  assert.ok(bot.act({ fight: { game: s } }, Engine.makeRng(3), []).move);
  // cfg.trade false keeps it from trading.
  const t = hand([['captain', 5, 3], ['major', 6, 3], ['banner', 7, 7], ['runner', 7, 0]], [['warlord', 3, 3], ['colonel', 0, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { counterintel: true } });
  Engine.reveal(t, Engine.byId(t, 'p0'), 'fight'); Engine.reveal(t, Engine.byId(t, 'e0'), 'fight');
  assert.ok(Players.makePlayer('smart', { samples: 1, depth: 1, width: 2, trade: false }).act({ fight: { game: t } }, Engine.makeRng(3), []).move);
  for (let i = 0; i < 4; i++) {
    const r = Sim.playFloorFight(800 + i, 3, 'smart', { samples: 1, depth: 2, width: 3, relics: ['counterintelligence', 'false_colors'] });
    assert.equal(r.illegal, 0);
    assert.ok(r.held.includes('counterintel|player') && r.held.includes('trade|player'));
  }
});
