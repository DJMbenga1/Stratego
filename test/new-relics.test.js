'use strict';
/* The audit's new relics (docs/RELIC_AUDIT.md, docs/ENGINE_REWORK.md 9.4, phase 5c): seven rules to build a descent
 * around, for the builds the audit left thin. The Field Service Pocket Book (a tactic's maneuver is a tactical action),
 * the Third Bell (a go again gives two pairs), the Brevet Ribbon (a tactic that names a rank takes the ranks beside it),
 * the Echoing Order-Book (a tactic's own action may set it off again), the Champion's Spurs (the highest rank takes both
 * actions), the Steel Gorget (no 1 striking first destroys the 7) and the Iron Shutters (an attacking horror is revealed
 * first and fights a rank lower). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
require('../js/run.js');

const NEW = ['field_service_book', 'third_bell', 'brevet_ribbon', 'echoing_order_book', 'champions_spurs', 'steel_gorget', 'iron_shutters'];

function hand(player, enemy, mods, extraMods) {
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
  Object.assign(s.mods.enemy, extraMods || {});
  Engine.fillUses(s);
  return s;
}
const TWO = { xf_grants: 1, xf_twoActions: 1 };
const go = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const armed = s => (s.extra.player && s.extra.player.armed) ? s.extra.player : null;
const legalOf = (s, id) => Engine.legalMoves(s, 'player').filter(m => m.pieceId === id);

test('the seven: a record each, an icon drawn, a stack line, a mod default, and a price by rarity', () => {
  const art = fs.readFileSync(path.join(__dirname, '../js/art-icons.js'), 'utf8');
  const PRICE = { uncommon: 85, rare: 120, legendary: 190 };
  for (const id of NEW) {
    const R = C.RELICS[id];
    assert.ok(R, id);
    assert.ok(!C.TACTICS[id], id + ' is a relic');
    assert.equal(R.price, PRICE[R.rarity], id);
    assert.ok(art.indexOf(`${R.icon}: [`) >= 0, id + ' icon');
    assert.ok(R.stack && R.stack.line(1) && R.stack.line(2), id + ' stack');
    for (const k of Object.keys(R.mods)) assert.equal(typeof Engine.MOD_DEFAULTS[k], 'number', id + ' ' + k);
    assert.ok(R.text && R.howto && R.lore, id);
    assert.ok(!R.action, id + ' gives no action of its own');
  }
  assert.equal(C.RELICS.third_bell.rarity, 'legendary');
  assert.equal(C.RELICS.echoing_order_book.rarity, 'legendary');
  assert.equal(C.RELICS.steel_gorget.rarity, 'uncommon');
});

test('the Steel Gorget: a 1 striking first does not destroy your 7; more copies guard the ranks below', () => {
  const s = hand([['warlord', 3, 3]], [['assassin', 2, 3], ['banner', 0, 0]], { steelGorget: 1 });
  s.turn = 'enemy';
  const ev = go(s, 'e0', 3, 3);
  assert.equal(ev.attack.result, 'defender');
  assert.ok(ev.attack.by.includes('steelGorget'));
  assert.ok(Engine.byId(s, 'p0').alive);
  const bare = hand([['warlord', 3, 3]], [['assassin', 2, 3], ['banner', 0, 0]], {});
  bare.turn = 'enemy';
  assert.equal(go(bare, 'e0', 3, 3).attack.result, 'attacker');
  // Their Dynamite (a 1 striking first takes the 6): one copy leaves the 6 to it, two guard it.
  for (const [n, want] of [[1, 'attacker'], [2, 'defender']]) {
    const t = hand([['captain', 3, 3]], [['assassin', 2, 3], ['banner', 0, 0]], { steelGorget: n }, { assassinKillsCaptain: 1 });
    t.turn = 'enemy';
    assert.equal(go(t, 'e0', 3, 3).attack.result, want, n + ' copies');
  }
  // A plain higher rank still destroys the 7's lessers as ever; the Gorget is no armour against it.
  const r = hand([['major', 3, 3]], [['colonel', 2, 3], ['banner', 0, 0]], { steelGorget: 6 });
  r.turn = 'enemy';
  assert.equal(go(r, 'e0', 3, 3).attack.result, 'attacker');
  // The rules card says it, on your 7 and on their 1.
  assert.ok(C.rules('player', 'warlord', s.mods).some(l => /^The Steel Gorget/.test(l)));
  assert.ok(C.rules('enemy', 'assassin', s.mods).some(l => /^The Steel Gorget: it cannot destroy your/.test(l)));
});

test('the Iron Shutters: an attacking horror is revealed before the clash and fights a rank lower', () => {
  const s = hand([['major', 3, 3], ['banner', 6, 6]], [['major', 2, 3, { revealed: false, seen: null }], ['banner', 0, 0]], { ironShutters: 1 });
  s.turn = 'enemy';
  const ev = go(s, 'e0', 3, 3);
  assert.equal(ev.attack.result, 'defender', 'an even 4 against 4 falls to the shutters');
  assert.equal(ev.fired.filter(e => e.rule === 'ironShutters').length, 1);
  // A 5 against a 4 ties with one copy, falls with two.
  for (const [n, want] of [[0, 'attacker'], [1, 'both'], [2, 'defender']]) {
    const t = hand([['major', 3, 3], ['banner', 6, 6]], [['colonel', 2, 3], ['banner', 0, 0]], { ironShutters: n });
    t.turn = 'enemy';
    assert.equal(go(t, 'e0', 3, 3).attack.result, want, n + ' copies');
  }
  // Your attacks are as ever.
  const u = hand([['major', 3, 3], ['banner', 6, 6]], [['major', 2, 3], ['banner', 0, 0]], { ironShutters: 1 });
  assert.equal(go(u, 'p0', 2, 3).attack.result, 'both');
});

test('the Iron Shutters and Inspector Hale’s Reward: the horror revealed before the clash pays as a revealed one', () => {
  const s = hand([['captain', 3, 3], ['banner', 6, 6]], [['major', 2, 3, { revealed: false, seen: null }], ['banner', 0, 0]], { ironShutters: 1, investigatorsReward: 1 });
  s.turn = 'enemy';
  const ev = go(s, 'e0', 3, 3);
  const pay = ev.fired.filter(e => e.rule === 'investigatorsReward');
  assert.equal(pay.length, 1);
  assert.equal(pay[0].data.silver, 10);
});

test('the Champion’s Spurs: your highest rank may take both actions of a pair; each copy takes the next rank down', () => {
  const army = mods => hand([['warlord', 5, 3], ['captain', 5, 1], ['runner', 6, 0], ['banner', 6, 6]], [['major', 0, 3], ['banner', 0, 0]], Object.assign({ coord: 1 }, mods));
  const s = army({ championsSpurs: 1 });
  go(s, 'p0', 4, 3);
  assert.ok(legalOf(s, 'p0').length > 0, 'the 7 takes the second action too');
  const bare = army({});
  go(bare, 'p0', 4, 3);
  assert.equal(legalOf(bare, 'p0').length, 0);
  // The 6 is not the highest rank: its second action is another piece's.
  const t = army({ championsSpurs: 1 });
  go(t, 'p1', 4, 1);
  assert.equal(legalOf(t, 'p1').length, 0);
  const two = army({ championsSpurs: 2 });
  go(two, 'p1', 4, 1);
  assert.ok(legalOf(two, 'p1').length > 0, 'two copies: the 6 too');
  // With the 7 gone, the 6 is the highest rank.
  const u = army({ championsSpurs: 1 });
  Engine.byId(u, 'p0').alive = false; Engine.byId(u, 'p0').r = -1;
  go(u, 'p1', 4, 1);
  assert.ok(legalOf(u, 'p1').length > 0);
});

test('the Third Bell: each go again gives two pairs, the second its own source (no price paid twice)', () => {
  const s = hand([['captain', 5, 0], ['major', 5, 2], ['banner', 5, 5]], [['runner', 0, 0], ['major', 0, 2], ['banner', 0, 5]], { coord: 1, thirdBell: 1 });
  const fx = { memo: (side, k, v) => { s.memo[side][k] = v; } };
  Engine.goAgain(s, 'player', 'hourWithoutEnd', fx);
  assert.equal(Engine.coordAllowance(s, 'player'), 6);
  assert.deepEqual(s.memo.player.again.srcs, ['hourWithoutEnd', 'thirdBell']);
  const two = hand([['captain', 5, 0], ['major', 5, 2], ['banner', 5, 5]], [['runner', 0, 0], ['major', 0, 2], ['banner', 0, 5]], { coord: 1, thirdBell: 2 });
  Engine.goAgain(two, 'player', 'hourWithoutEnd', { memo: (side, k, v) => { two.memo[side][k] = v; } });
  assert.equal(Engine.coordAllowance(two, 'player'), 8);
  const bare = hand([['captain', 5, 0], ['major', 5, 2], ['banner', 5, 5]], [['runner', 0, 0], ['major', 0, 2], ['banner', 0, 5]], { coord: 1 });
  Engine.goAgain(bare, 'player', 'hourWithoutEnd', { memo: (side, k, v) => { bare.memo[side][k] = v; } });
  assert.equal(Engine.coordAllowance(bare, 'player'), 4);
});

test('the Brevet Ribbon: a tactic that names a rank takes the ranks either side of it', () => {
  assert.ok(!Engine.ranksNamed({}, 5, 2, 4));
  assert.ok(Engine.ranksNamed({ brevetRibbon: 1 }, 5, 2, 4));
  assert.ok(Engine.ranksNamed({ brevetRibbon: 1 }, 1, 2, 4));
  assert.ok(!Engine.ranksNamed({ brevetRibbon: 1 }, 6, 2, 4));
  assert.ok(Engine.ranksNamed({ brevetRibbon: 2 }, 6, 2, 4));
  assert.ok(!Engine.ranksNamed({ brevetRibbon: 9 }, 0, 1), 'never below a 1');
  // Relay names a 2, 3 or 4: with the ribbon a 5 that moves sets it off.
  const army = mods => hand([['colonel', 5, 0], ['runner', 5, 2], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], Object.assign({ xf_grants: 1, relayBaton: 1 }, mods));
  const bare = army({});
  assert.equal(go(bare, 'p0', 4, 0).fired.filter(e => e.rule === 'relayBaton').length, 0);
  const s = army({ brevetRibbon: 1 });
  assert.equal(go(s, 'p0', 4, 0).fired.filter(e => e.rule === 'relayBaton').length, 1);
  assert.equal(armed(s).src, 'relayBaton');
});

test('the Field Service Pocket Book: a tactic’s maneuver is a tactical action, armed or kept', () => {
  const army = mods => hand([['sapper', 5, 0], ['runner', 5, 2], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], Object.assign({ relayBaton: 1 }, TWO, mods));
  const bare = army({});
  go(bare, 'p0', 4, 0);
  assert.equal(armed(bare).type, 'maneuver');
  assert.ok(armed(bare).noAttack);
  const s = army({ fieldServiceBook: 1 });
  go(s, 'p0', 4, 0);
  assert.equal(armed(s).type, 'tactical');
  assert.ok(!armed(s).noAttack, 'the piece may attack');
  // A relic's or an ability's maneuver is as it was.
  assert.ok(Engine.bookTurns(s, 'player', { src: 'officersGuard', type: 'step' }), 'a tactic: the book turns it');
  assert.ok(!Engine.bookTurns(s, 'player', { src: 'flywheel', type: 'step' }), 'an ability: kept as it is');
  // A kept maneuver of a tactic's (the Common Man's) is read as a kept tactical action, drawn as an armed move.
  const k = hand([['assassin', 5, 0], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], Object.assign({ fieldServiceBook: 1 }, TWO));
  k.memo.player.bank = [{ src: 'commonMan', type: 'step', by: 'p0', free: true }];
  const kept = Engine.bankOf(k, 'player');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].type, 'move');
  assert.ok(!kept[0].free);
  const plain = hand([['assassin', 5, 0], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], Object.assign({}, TWO));
  plain.memo.player.bank = [{ src: 'commonMan', type: 'step', by: 'p0', free: true }];
  assert.ok(Engine.bankOf(plain, 'player')[0].free);
});

test('the Echoing Order-Book: a tactic’s own action may set it off again', () => {
  const s = hand([['sapper', 5, 0], ['runner', 5, 2], ['banner', 5, 5]], [['warlord', 0, 5], ['banner', 0, 0]], Object.assign({ relayBaton: 1 }, TWO));
  const ctx = { extra: { src: 'relayBaton' } };
  assert.ok(Engine.grantBlocked(s, 'player', 'relayBaton', ctx), 'without the book its own action does not');
  s.mods.player.echoingOrderBook = 1;
  assert.ok(!Engine.grantBlocked(s, 'player', 'relayBaton', ctx));
  // A relic's own action is as it was (the book is for tactics).
  assert.ok(Engine.grantBlocked(s, 'player', 'forcedMarch', { extra: { src: 'forcedMarch' } }));
  // On the board: the 2 that Relay moved sets Relay off again with the book, not without it.
  for (const [book, want] of [[0, 0], [1, 1]]) {
    const t = hand([['sapper', 5, 0], ['runner', 5, 2], ['major', 5, 4], ['banner', 6, 6]], [['warlord', 0, 5], ['banner', 0, 0]], Object.assign({ relayBaton: 1, echoingOrderBook: book }, TWO));
    go(t, 'p0', 4, 0);
    assert.equal(armed(t).src, 'relayBaton');
    assert.equal(go(t, 'p1', 4, 2).fired.filter(e => e.rule === 'relayBaton').length, want, 'book ' + book);
  }
});
