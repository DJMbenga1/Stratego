'use strict';
/* Roguelike pass 5, the relics stage (docs/ROGUELIKE.md 5, 2 and 3.6): The Coal-Hole Cover (a trap that kills slips aside),
 * the False-Bottomed Valise (the Burglars: the one Volume relocation a fight) and the Thimblerigger’s Cups (legendary: a piece revealed without
 * a fight trades away on its side's next turn). Their triggers and targets, the partner rules, the public sets the other
 * side's notes are rewritten over, the AI and the bot, the text, and the never-misleading and depth checks across whole
 * fights with every trade on both sides, the reveal twists, the Leaf and the tide. */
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
const T = (src, a, b, swap) => Engine.tradeTarget(src, a, b, swap);
const pairs = ts => ts.filter(t => t.swap).map(t => t.src + ':' + t.a + '-' + t.b).sort();

/* ---------- The Coal-Hole Cover ---------- */
// Your trap (p0) on c4 of row 6 with an unmoved 4 beside it, the Volume and another trap beside it too; a Sitter of
// theirs walks into it.
// Their Sitter (e0) stands above the trap; their Hound (e3) is a 3.
const pitFight = (mods) => {
  const s = hand([['mine', 6, 3], ['major', 6, 4], ['banner', 7, 3], ['mine', 6, 2], ['runner', 4, 0], ['seer', 7, 0]],
    [['major', 5, 3], ['banner', 0, 0], ['runner', 0, 7], ['sapper', 0, 5]], Object.assign({ player: { coveredPit: true } }, mods || {}));
  Engine.byId(s, 'p4').moved = true;
  s.turn = 'enemy';
  return s;
};
test('The Coal-Hole Cover: a trap that destroys an attacker may trade, on its holder’s next turn only, with an unmoved hidden undisguised piece beside it', () => {
  const s = pitFight();
  assert.equal(s.uses.player.coveredPit, 1);
  s.turn = 'player';
  assert.deepEqual(targets(s, 'player'), [], 'nothing before a kill');
  // Their 4 walks onto your trap.
  const t = pitFight();
  const ev = Engine.applyMove(t, { pieceId: 'e0', r: 6, c: 3 });
  assert.equal(ev.attack.result, 'defender');
  assert.equal(t.turn, 'player');
  assert.deepEqual(t.memo.player.coveredPit, { ids: ['p0'], on: 0 }, 'a list of ready traps since save version 6 (stacking)');
  assert.deepEqual(fired(ev, 'coveredPit'), [], 'the chance is not announced: the memo is public, and the line comes with the trade');
  // The 4 beside it, not the other trap, not the Volume; feints too.
  assert.deepEqual(pairs(targets(t, 'player')), ['coveredPit:p0-p1']);
  assert.equal(targets(t, 'player').length, 2);
  // A disguised partner is never offered.
  Engine.byId(t, 'p1').mask = 'seer';
  assert.deepEqual(targets(t, 'player'), []);
  Engine.byId(t, 'p1').mask = null;
  // The chance lapses when the holder's turn ends unused.
  Engine.applyMove(t, { pieceId: 'p5', r: 6, c: 0 });
  assert.equal(t.memo.player.coveredPit, undefined);
  assert.deepEqual(targets(t, 'player'), []);
  assert.equal(t.uses.player.coveredPit, 1, 'unspent: a later kill readies it again');
});

test('The Coal-Hole Cover: the trade, its notes for the horrors (a trap still among the pieces round it), feint equal to trade, once a fight', () => {
  const mk = () => {
    const s = pitFight();
    Engine.learn(s, 'enemy', 'p1', ['warlord', 'captain'], 'transmission');
    Engine.applyMove(s, { pieceId: 'e0', r: 6, c: 3 });
    return s;
  };
  const a = mk(), b = mk();
  const ea = Engine.useAction(a, 'player', 'trade', T('coveredPit', 'p0', 'p1', true));
  const eb = Engine.useAction(b, 'player', 'trade', T('coveredPit', 'p0', 'p1', false));
  assert.ok(ea && eb);
  assert.deepEqual(Engine.viewFor(a, 'enemy'), Engine.viewFor(b, 'enemy'), 'the horrors cannot tell a trade from a feint');
  assert.deepEqual(fired(ea, 'coveredPit'), fired(eb, 'coveredPit'));
  assert.equal(Engine.byId(a, 'p1').type, 'mine'); assert.equal(Engine.byId(a, 'p0').type, 'major');
  assert.equal(Engine.byId(b, 'p0').type, 'mine');
  for (const s of [a, b]) {
    assert.equal(Engine.byId(s, 'p0').revealed, false);
    // The public set: the trap and every piece beside it the horrors see as unmoved and hidden (the other trap and
    // the Volume among them: the partner rule is the holder's own).
    const f = fired(s === a ? ea : eb, 'coveredPit')[0];
    assert.deepEqual(f.ids.slice().sort(), ['p0', 'p1', 'p2', 'p3']);
    assert.deepEqual(s.zones.enemy, [{ ids: ['p0', 'p1', 'p2', 'p3'], type: 'mine', n: 1, why: 'coveredPit', atLeast: true }]);
    // What was true of all of them: nothing (the trap was a trap, the 4 was not a 6 or 7, the others unknown).
    for (const id of ['p0', 'p1', 'p2', 'p3']) assert.equal(s.facts.enemy[id], undefined);
    assert.equal(s.uses.player.coveredPit, 0);
    assert.equal(s.turn, 'player', 'free of the turn');
    assert.equal(s.memo.player.coveredPit, undefined, 'used up');
  }
  // A 3 that clears the trap readies nothing.
  const c = pitFight();
  Engine.byId(c, 'e0').r = 4; Engine.byId(c, 'e0').c = 4; Engine.byId(c, 'e3').r = 5; Engine.byId(c, 'e3').c = 3;
  Engine.applyMove(c, { pieceId: 'e3', r: 6, c: 3 });
  assert.equal(c.memo.player.coveredPit, undefined);
  // Without uses left, a kill readies nothing.
  const d = pitFight();
  d.uses.player.coveredPit = 0;
  Engine.applyMove(d, { pieceId: 'e0', r: 6, c: 3 });
  assert.equal(d.memo.player.coveredPit, undefined);
  // The Gamekeeper’s Tripwire fires on the kill first, and still tells only the truth after the trap slips aside.
  const w = pitFight({ player: { coveredPit: true, tripwire: true } });
  Engine.byId(w, 'e2').r = 4; Engine.byId(w, 'e2').c = 3;   // a hidden horror beside the attacker's square
  const ew = Engine.applyMove(w, { pieceId: 'e0', r: 6, c: 3 });
  assert.equal(fired(ew, 'tripwire').length, 1);
  assert.ok(Engine.useAction(w, 'player', 'trade', T('coveredPit', 'p0', 'p1', true)));
});

/* ---------- The False-Bottomed Valise ---------- */
const elasticFight = () => hand([['banner', 7, 3], ['major', 6, 3], ['runner', 7, 1], ['seer', 5, 3], ['mine', 7, 4], ['sapper', 7, 6], ['colonel', 6, 4], ['assassin', 6, 2]],
  [['warlord', 3, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { elasticDefense: true, masks: 1 } });
test('The False-Bottomed Valise: the hidden Volume and an unmoved hidden undisguised piece within two squares (never a trap); once a fight; not once revealed', () => {
  const s = elasticFight();
  Engine.byId(s, 'p6').moved = true;   // the 5 beside it has moved
  Engine.byId(s, 'p7').mask = 'runner';   // the 1 on its left wears a face
  assert.equal(s.uses.player.elasticDefense, 1);
  // Within two steps: the 4 (one), the runner (two), the seer (two); not the trap, the 3 (three away), the moved
  // 5 or the disguised 1.
  assert.deepEqual(pairs(targets(s, 'player')), ['elasticDefense:p0-p1', 'elasticDefense:p0-p2', 'elasticDefense:p0-p3']);
  const ev = Engine.useAction(s, 'player', 'trade', T('elasticDefense', 'p0', 'p2', true));
  assert.ok(ev);
  assert.equal(Engine.byId(s, 'p2').type, 'banner', 'the Volume stands where the runner stood');
  assert.equal(Engine.byId(s, 'p0').type, 'runner');
  assert.equal(s.uses.player.elasticDefense, 0);
  assert.equal(Engine.canAction(s, 'player', 'trade'), false, 'once a fight');
  // Revealed by the tide, it stays where it is.
  const t = elasticFight();
  Engine.reveal(t, Engine.byId(t, 'p0'), 'tide');
  assert.deepEqual(targets(t, 'player'), []);
});

test('The False-Bottomed Valise tells the horrors nothing of where the Volume stood: every pair, and a feint, leave them the same notes and the same line', () => {
  const views = [], entries = [];
  for (const [b, swap] of [['p1', true], ['p2', true], ['p3', true], ['p1', false]]) {
    const s = elasticFight();
    Engine.byId(s, 'p7').mask = 'runner';
    Engine.learn(s, 'enemy', 'p1', ['warlord', 'captain', 'banner'], 'transmission');   // the 4 is known not the Volume
    Engine.learn(s, 'enemy', 'p5', ['banner'], 'tripwire');
    const ev = Engine.useAction(s, 'player', 'trade', T('elasticDefense', 'p0', b, swap));
    assert.ok(ev);
    views.push(Engine.viewFor(s, 'enemy')); entries.push(fired(ev, 'elasticDefense'));
    // The public set is every piece the horrors see as unmoved and hidden (the disguised 1 and the trap among them).
    assert.deepEqual(entries[entries.length - 1][0].ids.slice().sort(), ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
    // What was true of all of them: nothing, so "not the Volume" is gone from the 4 and the 3.
    assert.equal(s.facts.enemy.p1, undefined); assert.equal(s.facts.enemy.p5, undefined);
    assert.equal(s.zones.enemy.length, 0);
  }
  for (let i = 1; i < views.length; i++) { assert.deepEqual(views[i], views[0]); assert.deepEqual(entries[i], entries[0]); }
  assert.ok(!('a' in entries[0][0].data) && !('b' in entries[0][0].data));
});

test('one Volume relocation a fight, from every source together: Engine.trade refuses a second, never a feint', () => {
  const s = elasticFight();
  assert.equal(Engine.trade(s, 'player', 'p0', 'p1', null, 'test', { volume: true }), true);
  assert.equal(Engine.trade(s, 'player', 'p1', 'p2', null, 'test', { volume: true }), false, 'a second relocation');
  assert.equal(Engine.byId(s, 'p1').type, 'banner');
  assert.equal(Engine.trade(s, 'player', 'p1', 'p2', null, 'test', { volume: true, swap: false }), true, 'a feint moves nothing');
  assert.equal(Engine.trade(s, 'enemy', 'e1', 'e2', null, 'test', { volume: true }), true, 'the other side keeps its own');
  // Hidden: the count is not in either view.
  assert.ok(!('volumeMoves' in Engine.viewFor(s, 'enemy')));
});

test('The False-Bottomed Valise is offered only to the Burglars (the party that holds Sleight)', () => {
  const R = C.RELICS.elastic_defense;
  assert.equal(R.party, 'burglars'); assert.equal(R.rarity, 'rare');
  let got = 0;
  for (let s = 1; s <= 1200; s++) {
    const g = Run.newRun({ seed: s, start: 'grandarmy' }); g.act = 4; g.newFloor = false;
    assert.notEqual(Run.relicDraw(g, 'master3', { rarity: 'rare' }), 'elastic_defense');
    const b = Run.newRun({ seed: s, start: 'burglars' }); b.act = 4; b.newFloor = false;
    if (Run.relicDraw(b, 'master3', { rarity: 'rare' }) === 'elastic_defense') got++;
  }
  assert.ok(got > 5, `the Burglars are offered it (${got} of 1200)`);
});

/* ---------- The Thimblerigger’s Cups ---------- */
test('The Thimblerigger’s Cups: a piece revealed without a fight (the start, an Eye, a twist, a rule) may trade on its holder’s next turn; never by a fight, the tide, a trap or the Volume', () => {
  // The Leaf shows a piece as the fight starts: ready on the first turn.
  const s = hand([['captain', 6, 3], ['major', 6, 4], ['runner', 7, 1], ['banner', 7, 7], ['mine', 7, 3], ['seer', 4, 3]],
    [['warlord', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { shellGame: true } });
  // (startBattle's own path is checked in the fights below; here the reveal is made by hand, in an event's scope.)
  const show = (g, id, cause) => Engine.withEvent(g, {}, () => Engine.reveal(g, Engine.byId(g, id), cause));
  show(s, 'p0', 'start');
  assert.deepEqual(s.memo.player.shellGame, { ids: ['p0'], on: 0 });
  assert.equal(Engine.usesLeft(s, 'player', 'shellGame'), Infinity, 'no count');
  // Within two steps: the 4 (one away), the runner (three away: no), the seer (two away); not the trap.
  assert.deepEqual(pairs(targets(s, 'player')), ['shellGame:p0-p1', 'shellGame:p0-p5']);
  const ev = Engine.useAction(s, 'player', 'trade', T('shellGame', 'p0', 'p5', true));
  assert.ok(ev);
  assert.equal(Engine.byId(s, 'p5').type, 'captain');
  // The horrors keep: the 6 is among the revealed square and every unmoved hidden piece within two of it.
  const f = fired(ev, 'shellGame')[0];
  assert.deepEqual(f.ids.slice().sort(), ['p0', 'p1', 'p4', 'p5']);
  assert.deepEqual(s.zones.enemy, [{ ids: f.ids.slice(), type: 'captain', n: 1, why: 'shellGame', atLeast: true }]);
  assert.deepEqual(targets(s, 'player'), [], 'hidden again: nothing left to trade');
  // The turn passes unused: the chance lapses.
  const t = hand([['captain', 6, 3], ['major', 6, 4], ['banner', 7, 7], ['runner', 7, 0]], [['warlord', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { shellGame: true } });
  show(t, 'p0', 'rule');
  assert.equal(t.memo.player.shellGame.on, 1, 'shown in its own turn: ready on the next');
  Engine.applyMove(t, { pieceId: 'p3', r: 6, c: 0 });
  assert.deepEqual(targets(t, 'enemy'), []);
  Engine.applyMove(t, { pieceId: 'e2', r: 1, c: 7 });
  assert.equal(pairs(targets(t, 'player')).length, 1, 'its next turn');
  Engine.applyMove(t, { pieceId: 'p3', r: 5, c: 0 });
  Engine.applyMove(t, { pieceId: 'e2', r: 0, c: 7 });
  assert.deepEqual(targets(t, 'player'), [], 'lapsed');
  // Not by a fight, not by the tide, not a trap.
  const u = hand([['captain', 6, 3], ['major', 6, 4], ['banner', 7, 4], ['mine', 7, 3], ['runner', 7, 0]], [['warlord', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { shellGame: true } });
  show(u, 'p0', 'fight'); show(u, 'p2', 'tide'); show(u, 'p3', 'rule');
  assert.equal(u.memo.player.shellGame, undefined);
});

test('The Thimblerigger’s Cups with the masters: the Vigil’s twist, the wake’s two at once (each readied), the Eyes; the horrors’ own mirrored', () => {
  // The Vigil reveals one of your pieces at the end of its turn: ready on yours.
  const s = hand([['captain', 6, 3], ['major', 6, 4], ['seer', 6, 2], ['banner', 7, 7], ['runner', 7, 0]], [['warlord', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { shellGame: true } });
  s.twists = [{ kind: 'vigil', every: 1 }];
  s.openingArmy = { enemy: Engine.openingCount(s, 'enemy') + 1 };
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e2', r: 1, c: 7 });
  assert.ok(ev.called, 'the Vigil shows a piece');
  assert.deepEqual(s.memo.player.shellGame.ids, [ev.called]);
  assert.equal(s.memo.player.shellGame.on, 0);
  // Two revealed in one event: both are readied (the rule fires once for each piece, each: 'piece').
  const w = hand([['captain', 6, 3], ['major', 6, 4], ['seer', 6, 2], ['colonel', 5, 3], ['banner', 7, 7], ['runner', 7, 0]], [['warlord', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { shellGame: true } });
  w.turn = 'enemy';
  Engine.withEvent(w, {}, () => { Engine.reveal(w, Engine.byId(w, 'p0'), 'twist'); Engine.reveal(w, Engine.byId(w, 'p3'), 'twist'); });
  assert.deepEqual(w.memo.player.shellGame.ids, ['p0', 'p3']);
  assert.equal(Engine.RULES.shellGame.each, 'piece');
  // An Eye's sighting readies it too ('eye'); the Hand Mirror, which shuts the Eyes, gives it nothing (its card says so).
  const e = hand([['captain', 6, 3], ['major', 6, 4], ['banner', 7, 7], ['runner', 7, 0]], [['warlord', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { shellGame: true } });
  Engine.withEvent(e, {}, () => Engine.reveal(e, Engine.byId(e, 'p0'), 'eye'));
  assert.ok(e.memo.player.shellGame);
  assert.match(C.RELICS.shell_game.against, /Hand Mirror/);
  assert.ok(C.RELICS.shell_game.links.against.includes('psalm'));
  // The horrors' side, the same rule: a horror the Leaf shows trades on their turn.
  const m = hand([['warlord', 6, 3], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 1, 3], ['major', 1, 4], ['banner', 0, 0], ['runner', 0, 7]], { enemy: { shellGame: true } });
  Engine.withEvent(m, {}, () => Engine.reveal(m, Engine.byId(m, 'e0'), 'start'));
  m.turn = 'enemy';
  assert.deepEqual(pairs(targets(m, 'enemy')), ['shellGame:e0-e1'], 'the 4 beside it; never the Volume');
  const a = AI.chooseAction(Engine.viewFor(m, 'enemy'), { rng: () => 0.9 });
  assert.equal(a.id, 'trade'); assert.equal(a.target.src, 'shellGame'); assert.equal(a.target.a, 'e0');
  assert.ok(Engine.useAction(m, 'enemy', a.id, a.target));
  assert.equal(Engine.byId(m, 'e0').revealed, false);
});

test('The Thimblerigger’s Cups as a fight starts: the Leaf’s and Shaken’s pieces are both readied for the first turn, on either side', () => {
  for (const side of ['player', 'enemy']) {
    const mods = { player: {}, enemy: {} };
    mods[side] = { shellGame: true, exposeOne: true, shaken: true };
    const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f3a, { armies: { player: ARMY16, enemy: ARMY16 }, mods, seed: 5 }));
    const rng = Engine.makeRng(3);
    for (const sd of ['enemy', 'player']) Engine.placeArmy(s, sd, AI.chooseSetup(s, sd, rng));
    const notes = Engine.startBattle(s);
    assert.deepEqual(notes.map(n => n.kind).sort(), ['exposed', 'shaken']);
    const m = s.memo[side].shellGame;
    assert.equal(m.ids.length, 2, 'both pieces shown as the fight starts');
    assert.equal(m.on, 0, 'its side’s first turn');
    for (const id of m.ids) assert.equal(Engine.byId(s, id).seen, 'start');
  }
});

test('a pair two sources offer goes to the one with no count: The Thimblerigger’s Cups before the Informer’s Letters', () => {
  const s = hand([['captain', 6, 3], ['major', 6, 4], ['banner', 7, 7], ['runner', 7, 0]], [['warlord', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { shellGame: true, counterintel: true } });
  Engine.withEvent(s, {}, () => Engine.reveal(s, Engine.byId(s, 'p0'), 'start'));
  const v = Engine.viewFor(s, 'player');
  assert.ok(targets(s, 'player').some(t => t.src === 'counterintel' && t.b === 'p1'));
  assert.deepEqual(Engine.tradePick(v, 'player', 'p0', 'p1', true), T('shellGame', 'p0', 'p1', true));
  assert.ok(Engine.useAction(s, 'player', 'trade', Engine.tradePick(v, 'player', 'p0', 'p1', true)));
  assert.equal(s.uses.player.counterintel, 1, 'The Informer’s Letters kept');
});

test('a trade that would leave its holder no legal move is never offered', () => {
  // Your only mover, a 4, stands free; the Volume boxed in behind it by your traps and the wall: trading them would
  // put the 4 in the box and leave you nothing to move.
  const s = hand([['banner', 7, 0], ['major', 5, 0], ['mine', 6, 0], ['mine', 7, 1], ['mine', 6, 1]], [['warlord', 1, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { elasticDefense: true } });
  assert.deepEqual(pairs(targets(s, 'player')), [], 'the 4 is the only piece that can move');
  assert.equal(targets(s, 'player').length, 1, 'a feint changes no face, so it stays offered');
});

/* ---------- Text, art, run ---------- */
test('the three relics: cards, rules lines, doctrine lines, FIRED within 100 characters for every party, tips, How to play, icons', () => {
  for (const [id, rule, icon, rar] of [['covered_pit', 'coveredPit', 'r_pit', 'uncommon'], ['elastic_defense', 'elasticDefense', 'r_elastic', 'rare'], ['shell_game', 'shellGame', 'r_shell', 'legendary']]) {
    const R = C.RELICS[id];
    assert.equal(R.rarity, rar, id); assert.equal(R.icon, icon);
    assert.ok(R.works && R.against && R.howto && R.tags.includes('deceive'), id);
    assert.ok(R.howto.indexOf('(I)') >= 0 || R.howto.indexOf('; I)') >= 0, id + ': the key on its How to play line');
    assert.ok(C.RULE_TIPS[rule] && C.RULE_NAMES[rule] && C.FIRED[rule], rule);
    assert.equal(C.RULE_ICON[rule], icon);
    assert.equal(C.ruleIcon(rule, 'player', [id]), icon);
    assert.equal(C.firedKind({ rule, data: {} }), 'fact');
    assert.ok(C.TRADE_HINT[rule].a && C.TRADE_HINT[rule].b);
    assert.ok(C.doctrineLines(R.mods).some(l => l.startsWith(R.name + ':')), id + ': the horrors’ doctrine line');
  }
  assert.match(C.RELICS.covered_pit.text, /^Once a fight/); assert.match(C.RELICS.elastic_defense.text, /^Once a fight/);
  assert.doesNotMatch(C.RELICS.shell_game.text, /(once|twice) a fight/i, 'no count (the owner’s no-caps rule)');
  const art = fs.readFileSync(path.join(__dirname, '..', 'js', 'art-wrenhaven.js'), 'utf8');
  for (const n of ['r_pit', 'r_elastic', 'r_shell']) assert.ok(art.includes(`"${n}"`), n);
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  assert.match(ui, /Coal-Hole Cover, the False-Bottomed Valise and the Thimblerigger’s Cups on I/);
  // The piece's own rules lines.
  const MP = { player: { coveredPit: true, elasticDefense: true, shellGame: true }, enemy: {} };
  assert.ok(C.rules('player', 'mine', MP).some(l => l.startsWith('The Coal-Hole Cover:')));
  assert.ok(C.rules('player', 'banner', MP).some(l => l.startsWith('The False-Bottomed Valise:')));
  assert.ok(C.rules('player', 'major', MP).some(l => l.startsWith('The Thimblerigger’s Cups:')));
  // Every party's names, every rank, both observers: one line of the report.
  for (const party of Object.keys(C.STARTS)) {
    C.setParty(party);
    for (const rule of ['coveredPit', 'elasticDefense', 'shellGame']) for (const t of TYPES.filter(x => INFO[x].mover)) for (const side of ['player', 'enemy']) for (const o of ['player', 'enemy']) {
      const text = C.firedText({ rule, side, ids: ['a', 'b'], data: { kind: 'trade', src: rule, shown: rule === 'shellGame' ? [t] : rule === 'coveredPit' ? ['mine'] : [], n: 2 }, seen: 'all' }, o, null);
      assert.ok(text.length <= 100, `${party} ${rule} ${t}: ${text.length}: ${text}`);
      assert.doesNotMatch(text, /untraded|trade places/, 'never whether they traded');
    }
    for (const src of ['counterintel', 'coveredPit', 'elasticDefense', 'shellGame']) for (const swap of [true, false]) assert.ok(C.tradeReport(src, 'captain', 'major', swap).startsWith(C.RULE_NAMES[src] + ':'));
  }
  C.setParty('grandarmy');
});

test('in a run: each relic gives its rule, Rules in force counts the once-a-fight two, and the trade is tallied for the end card', () => {
  const run = Run.newRun({ seed: 41, start: 'burglars' });
  Run.addUnit(run, 'mine');
  for (const id of ['covered_pit', 'elastic_defense', 'shell_game']) Run.giveRelic(run, id);
  const id = Run.availableNodes(run).find(x => /fight|elite/.test(Run.nodeById(run, x).kind));
  Run.enterNode(run, id); Run.lockLineup(run);
  Run.beginFight(run);
  const g = run.fight.game;
  assert.equal(g.uses.player.coveredPit, 1); assert.equal(g.uses.player.elasticDefense, 1);
  assert.ok(g.mods.player.shellGame);
  const RI = C.rulesInForce({ g, startId: 'burglars', relics: run.relics, act: 1 });
  assert.ok(RI.yours.some(x => x.name === 'The False-Bottomed Valise' && /\(1 left\)/.test(x.text)));
  assert.ok(RI.yours.some(x => x.name === 'The Coal-Hole Cover' && /\(1 left\)/.test(x.text)));
  assert.ok(RI.yours.some(x => x.name === 'The Thimblerigger’s Cups' && !/left\)/.test(x.text)));
  const t = Engine.ACTIONS.trade.targets(Engine.viewFor(g, 'player'), 'player').find(x => x.src === 'elasticDefense' && x.swap);
  assert.ok(t, 'the Volume has a partner at the start of a fight');
  assert.ok(Run.useAction(run, 'trade', t));
  assert.equal(run.fight.fired['elasticDefense|player'], 1);
  assert.equal(g.turn, 'player');
});

/* ---------- Never misleading, and the depth guard, across whole fights ---------- */
/* A random 8×8 fight: both sides hold the Coal-Hole Cover, the False-Bottomed Valise, the Thimblerigger’s Cups, the Informer’s Letters and the
 * comparisons, the Leaf now and then; the player in the Wreckers’ False Light with its traps dressed now and then; the horrors'
 * twists reveal the player's pieces (the Vigil, the Follower, the lamp) now and then, and the tide comes early now and
 * then. Neither side carries abilities. */
function relicFight(seed) {
  const rng = Engine.makeRng(seed);
  const all = { coveredPit: true, elasticDefense: true, shellGame: true, counterintel: true };
  const pm = Object.assign({}, all, INTEL, { falseColors: rng() < 0.5, masks: 1, sleight: rng() < 0.3 ? 1 : 0, exposeOne: rng() < 0.5 });
  const em = Object.assign({}, all, INTEL, { exposeOne: rng() < 0.5 });
  const board = [Engine.BOARDS.f2a, Engine.BOARDS.f3a, Engine.BOARDS.f4b, Engine.BOARDS.f5a][Math.floor(rng() * 4)];
  const s = Engine.createGame(Object.assign({}, board, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: pm, enemy: em }, seed: (rng() * 4e9) >>> 0 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
  if (pm.falseColors) for (const p of s.pieces.filter(q => q.owner === 'player' && q.type === 'mine')) {
    const faces = TYPES.filter(t => t !== 'mine' && Engine.canMask(s, p, t));
    if (faces.length && rng() < 0.7) Engine.setMask(s, p.id, faces[Math.floor(rng() * faces.length)]);
  }
  const tw = rng();
  if (tw < 0.7) s.twists = [{ kind: ['vigil', 'follow', 'lamp'][Math.floor(rng() * 3)], every: 2 + Math.floor(rng() * 3) }];
  if (rng() < 0.3) s.tide = 6 + Math.floor(rng() * 10);
  Engine.startBattle(s);
  return { s, rng };
}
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
function marksTrue(s) {
  for (const obs of ['player', 'enemy']) {
    const d = Deduce.ofView(Engine.viewFor(s, obs));
    if (d.relaxed) return `${obs}'s marks relaxed (${d.dropped})`;
    for (const p of s.pieces) if (p.owner !== obs && p.alive && !p.revealed && !(d.pieces[p.id] && d.pieces[p.id].probs[p.type] > 0)) return `${obs} gives ${p.id} (${p.type}) no weight`;
  }
  return null;
}
function playRelics(seed) {
  const { s, rng } = relicFight(seed);
  const where = () => s.pieces.filter(p => p.type === 'banner' || p.type === 'mine').map(p => p.type + ':' + p.id).sort().join(' ');
  let book = where();
  const count = { trades: 0, swaps: 0, bySrc: {}, volume: { player: 0, enemy: 0 } };
  let bad = null, plies = 0;
  const check = () => notesTrue(s) || marksTrue(s);
  while (s.phase === 'battle' && plies++ < 300 && !bad) {
    const side = s.turn;
    for (let k = 0; k < 3 && !bad && s.phase === 'battle' && s.turn === side && Engine.canAction(s, side, 'trade') && rng() < 0.7; k++) {
      const ts = targets(s, side), t = ts[Math.floor(rng() * ts.length)];
      const vol = t.swap && Engine.byId(s, t.a).type === 'banner';
      const trapsBefore = where();
      const ev = Engine.useAction(s, side, 'trade', t);
      if (!ev) return { bad: 'a trade offered by the view was refused: ' + JSON.stringify(t) };
      if (ev.fired.some(e => e.data.tooDeep)) return { bad: 'chained too deep' };
      count.trades++; if (t.swap) count.swaps++;
      count.bySrc[t.src] = (count.bySrc[t.src] || 0) + 1;
      if (vol) count.volume[side]++;
      if (count.volume[side] > 1) bad = 'the Volume moved twice';
      // A trap moves only by the Coal-Hole Cover’s trade, the Volume only by the False-Bottomed Valise’s.
      if (!bad && where() !== trapsBefore && !(t.swap && (t.src === 'coveredPit' || t.src === 'elasticDefense'))) bad = `${t.src} moved a trap or the Volume`;
      book = where();
      bad = bad || check();
    }
    if (bad || s.phase !== 'battle' || s.turn !== side) continue;
    const moves = Engine.legalMoves(s, side);
    if (!moves.length) break;
    const att = moves.filter(m => m.attack), pool = att.length && rng() < 0.6 ? att : moves;
    const m = plies % 8 === 0 ? AI.chooseMove(Engine.viewFor(s, side), { rng }) : pool[Math.floor(rng() * pool.length)];
    const ev = Engine.applyMove(s, m);
    if (ev.fired.some(e => e.data.tooDeep)) return { bad: 'chained too deep' };
    bad = check();
    // Outside a trade, no trap and no Volume changes piece (a trap that falls leaves the list the same way).
    const now = where();
    if (!bad && now.split(' ').some(x => x && book.split(' ').indexOf(x) < 0)) bad = 'a trap or the Volume moved outside a trade';
    book = now;
  }
  return Object.assign(count, { bad });
}

test('never misleading with the Coal-Hole Cover, the False-Bottomed Valise and the Thimblerigger’s Cups on both sides: 300 seeded fights, every fact, zone and mark stays true', () => {
  const tot = { trades: 0, swaps: 0, bySrc: {} };
  for (let g = 0; g < 300; g++) {
    const r = playRelics(9100 + g);
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    tot.trades += r.trades; tot.swaps += r.swaps;
    for (const k in r.bySrc) tot.bySrc[k] = (tot.bySrc[k] || 0) + r.bySrc[k];
  }
  assert.ok(tot.bySrc.coveredPit > 20 && tot.bySrc.elasticDefense > 100 && tot.bySrc.shellGame > 100, JSON.stringify(tot));
});

test('the note checker catches old rank exclusions deliberately restored after the Thimblerigger’s Cups swap', () => {
  const g = hand([['captain', 6, 3], ['major', 6, 4], ['banner', 7, 7]],
    [['warlord', 1, 3], ['banner', 0, 0]], { player: { shellGame: true } });
  Engine.withEvent(g, {}, () => Engine.reveal(g, Engine.byId(g, 'p0'), 'start'));
  const stale = TYPES.filter(type => type !== 'captain');
  assert.ok(Engine.useAction(g, 'player', 'trade', T('shellGame', 'p0', 'p1', true)));
  assert.equal(notesTrue(g), null);
  g.facts.enemy.p0 = stale;
  assert.match(notesTrue(g), /rules out the true major of p0/);
});

test('the depth guard is never cut with the shipped rules: 100 AI fights with every deception relic on both sides, the masters’ wakes and twists', () => {
  const wakes = Object.values(C.BOSSES).filter(b => b.wake).map(b => b.wake);
  for (let g = 0; g < 100; g++) {
    const { s, rng } = relicFight(13300 + g);
    // A master's wake now and then: its burst (two pieces called at once, a shuffle, a mend, a lamp) on its trigger.
    if (g % 2 === 0) { const w = wakes[g % wakes.length]; s.wake = { side: 'enemy', when: { kind: 'armyHalf' }, burst: w.burst, twists: w.twists.map(t => Object.assign({}, t)) }; }
    let plies = 0;
    while (s.phase === 'battle' && plies++ < 400) {
      const side = s.turn;
      const a = AI.chooseAction(Engine.viewFor(s, side), { rng });
      if (a) { const ev = Engine.useAction(s, side, a.id, a.target); assert.ok(ev, 'the AI’s action is allowed'); assert.ok(!ev.fired.some(e => e.data.tooDeep)); if (s.turn !== side || s.phase !== 'battle') continue; continue; }
      const m = AI.chooseMove(Engine.viewFor(s, side), { rng });
      if (!m) break;
      const ev = Engine.applyMove(s, m);
      assert.ok(!ev.fired.some(e => e.data.tooDeep), 'chained too deep');
    }
    if (s.phase === 'over') assert.ok(s.winner, `fight ${g} has a result`);
  }
  for (const id of ['coveredPit', 'elasticDefense', 'shellGame']) assert.equal(Engine.RULES[id].depth, 0, id);
});

/* ---------- The AI and the bot ---------- */
test('the AI, from its view alone: the trap slips aside, the threatened Volume moves away, a revealed piece is hidden', () => {
  // The horrors' Coal-Hole Cover after their trap took your piece.
  const s = hand([['major', 2, 3], ['banner', 7, 7], ['runner', 7, 0]], [['mine', 1, 3], ['runner', 1, 4], ['captain', 0, 3], ['banner', 0, 0], ['seer', 0, 7]], { enemy: { coveredPit: true } });
  Engine.applyMove(s, { pieceId: 'p0', r: 1, c: 3 });
  assert.equal(s.turn, 'enemy');
  const a = AI.chooseAction(Engine.viewFor(s, 'enemy'), { rng: () => 0.9 });
  assert.equal(a.target.src, 'coveredPit');
  assert.equal(a.target.b, 'e1', 'the cheaper partner takes the known square');
  // The horrors' Volume with your 7 two squares off: it moves to the partner farthest from your pieces.
  const v = hand([['warlord', 2, 1], ['banner', 7, 7], ['runner', 7, 0]], [['banner', 0, 1], ['runner', 0, 0], ['seer', 0, 3], ['major', 1, 2], ['captain', 0, 6]], { enemy: { elasticDefense: true } });
  v.turn = 'enemy';
  const b = AI.chooseAction(Engine.viewFor(v, 'enemy'), { rng: () => 0.1 });
  assert.deepEqual(b, { id: 'trade', target: T('elasticDefense', 'e0', 'e2', true) }, 'away from the 7, never a feint');
  // Nobody near: it stays.
  Engine.byId(v, 'p0').r = 6;
  assert.equal(AI.chooseAction(Engine.viewFor(v, 'enemy'), { rng: () => 0.9 }), null);
  // The choice reads only the view: the same with your hidden pieces of other kinds.
  Engine.byId(v, 'p0').r = 2;
  Engine.byId(v, 'p2').type = 'seer';
  assert.deepEqual(AI.chooseAction(Engine.viewFor(v, 'enemy'), { rng: () => 0.1 }), b);
});

test('the bot plays the three: its worth and needs, and forced-hold fights with them run with nothing illegal; the Thimblerigger’s Cups is used against the Vigil', () => {
  for (const id of ['covered_pit', 'elastic_defense', 'shell_game']) assert.ok(Players.relicWorth(id) > 0, id);
  assert.deepEqual(Players.RELIC_NEEDS.covered_pit, ['mine']);
  for (let i = 0; i < 3; i++) {
    const r = Sim.playFloorFight(820 + i, 3, 'smart', { search: 0, start: 'burglars', boss: 'vigil', extra: ['mine'], relics: ['covered_pit', 'elastic_defense', 'shell_game'] });
    assert.equal(r.illegal, 0);
    for (const k of ['coveredPit|player', 'elasticDefense|player', 'trade|player']) assert.ok(r.held.includes(k), k);
  }
  // Force a real half-army wake with adjacent hidden partners, so the bot has an actual
  // chance at the Thimblerigger’s Cups regardless of what the seeded fights happen to expose.
  const g = hand([['captain', 6, 3], ['major', 6, 4], ['seer', 6, 2], ['colonel', 5, 4], ['banner', 7, 7]],
    [['runner', 5, 3], ['runner', 0, 7], ['banner', 0, 0]], { player: { shellGame: true } });
  g.wake = { ...C.BOSSES.vigil.wake, side: 'enemy' };
  g.turn = 'enemy';
  const wake = Engine.applyMove(g, { pieceId: 'e0', r: 6, c: 3 });
  assert.ok(wake.woke);
  const bot = Players.makePlayer('smart', { search: 0 });
  const a = bot.act({ fight: { game: g }, startId: 'burglars' }, Engine.makeRng(8));
  assert.equal(a.action?.target?.src, 'shellGame');
  assert.ok(Engine.useAction(g, 'player', a.action.id, a.action.target));
});
