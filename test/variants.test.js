'use strict';
/* The expeditions' variants (docs/ACCESSIONS.md 4; docs/UNLOCKS_AUDIT.md 5.9): a second face of each expedition, sealed
 * until its Terror 3 seal, laid over the expedition by C.startOf. The fight's rules are js/accessions.js (the Hollow
 * Choir, Bedlam), js/rules.js (the Colour Party's order, the Foundry's steam) and js/engine.js (the Lamplighters'
 * strongroom); the run's are js/run.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const { INFO } = Engine;

const PARTIES = ['grandarmy', 'dig', 'burglars', 'order', 'kennel', 'asylum', 'works', 'watch'];
const open = (start, seed = 5) => Run.newRun({ seed, start, variant: true, unlocks: 'all' });
function fightOf(run) {
  run.newFloor = false;
  const node = Run.availableNodes(run).map(id => Run.nodeById(run, id)).find(n => n.kind === 'fight') || Run.nodeById(run, Run.availableNodes(run)[0]);
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  return run.fight;
}
function setup(player, enemy, mods = {}) {
  const P = Engine.PRESETS.skirmish;
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat: {} }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c, x] of player) s.pieces.push(Object.assign(piece('p' + i++, 'player', type, r, c), x || {}));
  i = 0;
  for (const [type, r, c, x] of enemy) s.pieces.push(Object.assign(piece('e' + i++, 'enemy', type, r, c), x || {}));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, mods.player || {});
  Object.assign(s.mods.enemy, mods.enemy || {});
  s.phase = 'battle'; s.turn = 'player';
  Engine.fillUses(s);
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] };
}
const byId = (s, id) => Engine.byId(s, id);
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });

test('every expedition has a variant: printed, sealed in the Register until its Terror 3 seal, chosen only where open', () => {
  for (const id of PARTIES) {
    const V = C.STARTS[id].variant;
    assert.ok(V && V.name && V.short && V.changes, id);
    assert.equal(V.unlock, 'variant:' + id, id + ' sealed in the register');
    assert.ok(C.ACCESSIONS['variant:' + id].done({ ['seal:' + id]: 3 }), 'its Terror 3 seal opens it');
    assert.ok(!C.ACCESSIONS['variant:' + id].done({ ['seal:' + id]: 2 }));
    const P = C.startOf(id, true);
    assert.equal(P.name, V.name);
    assert.equal(P.names, C.STARTS[id].names, 'its names are its expedition’s');
    // Sealed: asked for, the descent sets out as the expedition itself.
    const sealed = Run.newRun({ seed: 3, start: id, variant: true });
    assert.ok(!sealed.variant, id + ' sealed');
    assert.equal(sealed.startName, C.STARTS[id].name);
    const run = open(id);
    assert.ok(run.variant, id + ' open');
    assert.equal(run.startName, V.name);
    assert.deepEqual(run.army.map(u => u.type).sort(), P.units.slice().sort().map(t => (t)), id + ' sets out with its own units');
    assert.equal(run.silver, P.silver);
  }
  // A variant never changes the expedition itself.
  assert.equal(C.startOf('dig', false), C.STARTS.dig);
  assert.equal(C.STARTS.dig.mods.shaft, true);
});

test('each variant lays its rules over its expedition’s', () => {
  const fx = id => Run.effects(open(id));
  assert.equal(fx('dig').mods.shaft, false, 'the Excavation sinks no Shaft');
  assert.ok(fx('dig').mods.groundPick);
  assert.equal(fx('watch').mods.drawWire, false, 'the Lamplighters have no wire');
  assert.equal(fx('watch').run.cache, 3);
  assert.equal(fx('order').run.raise, 0, 'the Hollow Choir raises no one');
  assert.equal(fx('order').mods.offerings, false);
  assert.ok(fx('order').mods.hollowChoir);
  assert.equal(fx('asylum').mods.unreadable, false, 'Bedlam is read');
  assert.ok(fx('asylum').mods.bedlam);
  assert.deepEqual(fx('works').mods.engines, ['warlord', 'captain', 'colonel', 'runner', 'seer', 'assassin']);
  assert.equal(Run.startOf(open('works')).cap, 7);
  assert.equal(Run.startOf(open('kennel')).cap, 24);
  assert.equal(Run.startOf(open('dig')).signature, null);
  assert.equal(Run.startOf(open('grandarmy')).signature.id, 'steel', 'the Colour Party keeps Steel');
  // A save keeps the variant.
  const run = open('kennel'), back = JSON.parse(JSON.stringify(run));
  assert.ok(back.variant);
  assert.equal(Run.startOf(back).cap, 24);
});

test('the Colour Party: its order of the day is dealt on the fight’s seed, and it cannot change it', () => {
  const run = open('grandarmy', 9);
  const f = fightOf(run);
  Run.lockLineup(run);
  const g = f.game;
  assert.ok(Engine.ORDERS.includes(g.orders && g.orders.player), 'an order is dealt');
  assert.ok(g.mods.player.ordersDealt);
  const other = Engine.ORDERS.find(o => o !== g.orders.player);
  assert.equal(Engine.deployAction(g, 'player', 'orders', other), false, 'never chosen');
  // The plain Grand Army still chooses.
  const plain = Run.newRun({ seed: 9, start: 'grandarmy' });
  fightOf(plain); Run.lockLineup(plain);
  assert.ok(Engine.deployAction(plain.fight.game, 'player', 'orders', 'volley'));
});

test('the Excavation: until the fight begins, its ground is chosen from the floor’s layouts', () => {
  const run = open('dig', 4), f = fightOf(run);
  const grounds = Run.groundChoices(run);
  assert.ok(grounds.length >= 2, 'the floor has layouts to choose from');
  const first = f.board;
  assert.ok(Run.chooseGround(run));
  assert.notEqual(f.board, first);
  assert.ok(grounds.includes(f.board));
  Run.lockLineup(run);
  // On the arranged board: the lineup reopens, the ground changes, and the lineup locks again on it.
  f.setupRecord = f.setupRecord || {};
  assert.ok(Run.groundChoices(run).length >= 2, 'still open on the arranged board');
  assert.equal(Run.chooseGround(run), false, 'only with the lineup open');
  assert.ok(Run.editLineup(run));
  const second = f.board;
  assert.ok(Run.chooseGround(run));
  assert.notEqual(f.board, second);
  assert.ok(Run.lockLineup(run));
  assert.equal(f.game.board || f.board, f.board);
  Run.beginFight(run);
  assert.equal(Run.groundChoices(run).length, 0, 'never once the fight has begun');
  assert.equal(Run.chooseGround(run), false);
  // The plain Dig takes the ground it is dealt.
  const plain = Run.newRun({ seed: 4, start: 'dig' });
  fightOf(plain);
  assert.equal(Run.groundChoices(plain).length, 0);
});

test('the Long Firm: every recruit card is a purchase, and a horror bought costs half', () => {
  const run = open('burglars', 6);
  assert.equal(run.silver, 150);
  const cards = Run.recruitRoomOffers(run, Object.keys(C.RECRUIT_ROOMS)[0]);
  assert.ok(cards.length && cards.every(o => o.loyalty > 0 || o.parts || o.sanity), 'each card has a price');
  const o = cards.find(x => x.loyalty), before = run.silver, n = run.army.length;
  run.screen = 'recruit'; run.pending = { offers: cards };
  assert.ok(Run.recruitPick(run, cards.indexOf(o)));
  assert.equal(run.army.length, n + 1);
  assert.equal(run.silver, before - o.loyalty, 'paid');
  assert.equal(Run.buyoffPrice(run), 20);
  assert.equal(Run.buyoffPrice(Run.newRun({ seed: 6, start: 'burglars' })), 40);
});

test('the Rat Pit: no piece above a 4 is offered, promoted or joins', () => {
  const run = open('kennel', 8);
  assert.ok(run.army.every(u => !INFO[u.type].mover || INFO[u.type].rank <= 4));
  for (let i = 0; i < 6; i++) {
    for (const o of Run.recruitRoomOffers(run, Object.keys(C.RECRUIT_ROOMS)[i % Object.keys(C.RECRUIT_ROOMS).length])) assert.ok(Run.rankFits(run, o.type), o.type);
    for (const o of Run.shopOffers(run).units) assert.ok(Run.rankFits(run, o.type), 'trader: ' + o.type);
  }
  const four = run.army.find(u => u.type === 'major');
  assert.ok(Run.promoteWhy(four, run), 'a 4 goes no higher');
  const three = run.army.find(u => u.type === 'sapper');
  assert.ok(!Run.promoteWhy(three, run), 'a 3 still may');
  const u = Run.addUnit(run, 'captain');
  assert.equal(u.type, 'major', 'a 6 joins as a 4');
  // Nothing else lifts a piece past it: a track's promotion, or the Order Book's calling (a 3 to a 6).
  assert.equal(Run.promote(run, four.uid, true), null);
  assert.equal(four.type, 'major');
  run.pending = { id: 'orderbook', outcome: null }; run.screen = 'event';
  const calling = Run.eventOptions(run).find(o => /calling/.test(o.label));
  assert.ok(calling && !calling.ok, 'the Order Book’s calling is closed');
});

test('the Hollow Choir: a fallen piece rises, face up, on its back row as its side’s next turn ends; once a fight', () => {
  const s = setup([['sapper', 3, 0], ['major', 5, 1], ['banner', 5, 5]], [['captain', 2, 0], ['runner', 0, 4], ['runner', 0, 5], ['banner', 0, 0]],
    { player: { hollowChoir: 1 } });
  // It falls on your own turn: it waits for your next turn's end.
  go(s, 'p0', 2, 0);
  assert.ok(!byId(s, 'p0').alive);
  go(s, 'e1', 1, 4);
  assert.ok(!byId(s, 'p0').alive, 'not on their turn');
  go(s, 'p1', 4, 1);
  const p = byId(s, 'p0');
  assert.ok(p.alive, 'risen as your next turn ends');
  assert.ok(p.revealed, 'face up');
  assert.equal(p.r, 5, 'on your back row');
  // Once a fight: falling again, it stays down.
  p.alive = false;
  Engine.fire(s, 'killed', { side: 'enemy', piece: p });
  go(s, 'e2', 1, 5);
  go(s, 'p1', 4, 2);
  go(s, 'e1', 1, 3);
  go(s, 'p1', 4, 1);
  assert.ok(!byId(s, 'p0').alive, 'once a fight');
});

test('Bedlam: each hidden mover wears another kind’s face, never more faces of a kind than the army holds', () => {
  const s = setup([['major', 4, 0], ['sapper', 4, 2], ['runner', 4, 3], ['mine', 5, 0], ['banner', 5, 5]], [['runner', 0, 4], ['banner', 0, 0]],
    { player: { bedlam: 1, masksHold: 1 } });
  Engine.fire(s, 'fightStart', {});
  const movers = s.pieces.filter(p => p.owner === 'player' && INFO[p.type].mover);
  for (const p of movers) {
    assert.ok(p.mask && p.mask !== p.type, p.type + ' wears another face');
    assert.ok(INFO[p.mask].mover && s.armies.player[p.mask] > 0, 'a kind the army fields');
  }
  const faces = {};
  for (const p of movers) faces[p.mask] = (faces[p.mask] || 0) + 1;
  for (const t of Object.keys(faces)) assert.ok(faces[t] <= s.armies.player[t], 'no more ' + t + ' faces than the army holds');
  assert.ok(!byId(s, 'p3').mask, 'a trap wears none');
  // The horrors see the face; your own view sees the soldier.
  const v = Engine.viewFor(s, 'enemy'), mine = Engine.viewFor(s, 'player');
  assert.equal(v.pieces.find(p => p.id === 'p0').type, byId(s, 'p0').mask);
  assert.equal(mine.pieces.find(p => p.id === 'p0').type, 'major');
});

test('the Foundry: steam builds twice as fast', () => {
  const s = setup([['colonel', 5, 0], ['banner', 5, 5]], [['runner', 0, 4], ['banner', 0, 0]],
    { player: { steam: true, engines: ['colonel'] } });
  const t = setup([['colonel', 5, 0], ['banner', 5, 5]], [['runner', 0, 4], ['banner', 0, 0]],
    { player: { steam: true, engines: ['colonel'], foundry: true } });
  for (const g of [s, t]) { g.movedThisTurn = { player: [], enemy: [] }; Engine.fire(g, 'turnEnd', { side: 'player' }); }
  assert.equal(byId(t, 'p0').steam, 2 * byId(s, 'p0').steam);
});

test('the Lamplighters: the strongroom needs one shown trap', () => {
  const mk = one => setup([['banner', 5, 2], ['mine', 5, 1, { revealed: true, seen: 'fight' }], ['major', 5, 4]], [['captain', 4, 2], ['banner', 0, 0]],
    { player: Object.assign({ strongroom: true }, one ? { strongroomOne: true } : {}) });
  const s = mk(false), t = mk(true);
  assert.equal(Engine.strongroomed(s, byId(s, 'p0')), false);
  assert.equal(Engine.strongroomed(t, byId(t, 'p0')), true);
});
