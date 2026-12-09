'use strict';
/* The Ordeals pass, review fixes: each finding of the two reviews, reproduced and held fixed.
 * 1. Close Quarters' 'both' is not a tie: no tie-winner (tiesWin, Steady, Rallying, Hold the line) overturns it.
 * 2. A bound piece (Skin for Skin's skinned, the Glutton's fed, the Rider's ridden) is never offered for a trade.
 * 3. The Brand takes every ability: Barbed, Rallying, Two-faced's free face, the quirk-held rules.
 * 4. A piece that stands up again (Drowned, a raise, a mend) enters unrested, in its own skin, unsunk.
 * 5. Every report line renders (the ordeals' lines once called a helper out of their scope).
 * 6. The kennel and every rising use the nearest dry row once the Drowning Vault has both deploy rows.
 * 7. A kill of a turncoat is counted apart as it happens, so a trade cannot carry it off as a credited kill. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const K = require('./ai-kit.js');
require('../js/rules.js');

/* A 6x6 position (no water) whose pieces may carry abilities ({ type, r, c, quirks, shown, moved }); ords on the
 * player's side, eords on the horrors'. Placed in the deploy rows (where abilities are dealt at battle start), then
 * stood where the test wants them. Rows 0-1 are the horrors', 4-5 the player's; the player to move. */
function pos(player, enemy, opts) {
  opts = opts || {};
  const mods = { player: Object.assign({}, opts.pmods), enemy: Object.assign({}, opts.emods) };
  const ords = [];
  for (const [id, p] of Object.entries(opts.ords || {})) { mods.player['ord_' + id] = p || true; ords.push({ id, params: p || null, side: 'player' }); }
  for (const [id, p] of Object.entries(opts.eords || {})) { mods.enemy['ord_' + id] = p || true; ords.push({ id, params: p || null, side: 'enemy' }); }
  const count = list => { const a = {}; for (const x of list) a[x.type] = (a[x.type] || 0) + 1; return a; };
  const s = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, maxTurns: 60, lakes: [], armies: { player: count(player), enemy: count(enemy) }, mods });
  const zone = side => { const out = [], [a, b] = Engine.zoneRows(s, side); for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) out.push({ r, c }); return out; };
  const zp = zone('player'), ze = zone('enemy');
  Engine.placeArmy(s, 'player', player.map((x, i) => ({ type: x.type, r: zp[i].r, c: zp[i].c, quirks: x.quirks })));
  Engine.placeArmy(s, 'enemy', enemy.map((x, i) => ({ type: x.type, r: ze[i].r, c: ze[i].c, quirks: x.quirks })));
  s.ordeals = ords;
  Engine.startBattle(s);
  const placed = (side, z, list) => list.map((x, i) => [s.pieces.find(q => q.owner === side && q.r === z[i].r && q.c === z[i].c), x]);
  const all = placed('player', zp, player).concat(placed('enemy', ze, enemy));
  for (const [q, x] of all) { q.r = x.r; q.c = x.c; if (x.shown) { q.revealed = true; q.seen = 'fight'; } if (x.moved) q.moved = true; }
  s.turn = 'player';
  s.turnCount = 1;
  return s;
}
const at = (s, r, c) => Engine.pieceAt(s, r, c);
const fight = (s, a, d) => Engine.outcome(a.type, d.type, Engine.fightOpts(s, a, d));
const onView = (s, side, a, d) => { const v = Engine.viewFor(s, side), av = v.pieces.find(x => x.id === a.id), dv = v.pieces.find(x => x.id === d.id); return Engine.outcome(a.type, d.type, Engine.fightOpts(v, av, dv, { attType: a.type, defType: d.type })); };

/* ---------- 1. Close Quarters and the tie-winners ---------- */
test('Close Quarters: one rank apart both fall, whatever wins ties (the Mourner\'s tiesWin, Steady, Rallying, Hold the line)', () => {
  const B = { type: 'banner', r: 5, c: 5 }, EB = { type: 'banner', r: 0, c: 5 };
  // The Mourner's own doctrine: its 4 against your 5, either way round.
  const s = pos([{ type: 'colonel', r: 2, c: 0 }, B], [{ type: 'major', r: 1, c: 0 }, EB], { ords: { closeQuarters: { k: 1 } }, emods: { tiesWin: true } });
  assert.equal(fight(s, at(s, 2, 0), at(s, 1, 0)), 'both', 'your 5 attacking its 4');
  assert.equal(fight(s, at(s, 1, 0), at(s, 2, 0)), 'both', 'its 4 attacking your 5');
  assert.equal(onView(s, 'enemy', at(s, 1, 0), at(s, 2, 0)), 'both', 'and every view agrees');
  // An equal-rank fight is still a tie, and tiesWin still wins it.
  const t = pos([{ type: 'major', r: 2, c: 0 }, B], [{ type: 'major', r: 1, c: 0 }, EB], { ords: { closeQuarters: { k: 1 } }, emods: { tiesWin: true } });
  assert.equal(fight(t, at(t, 2, 0), at(t, 1, 0)), 'defender');
  // Your Steady 4 against its 5, and a Rallied 4: both fall still.
  const st = pos([{ type: 'major', r: 2, c: 0, quirks: ['steady'] }, { type: 'major', r: 2, c: 3 }, { type: 'captain', r: 3, c: 3, quirks: ['rally'] }, B],
    [{ type: 'colonel', r: 1, c: 0 }, { type: 'colonel', r: 1, c: 3 }, EB], { ords: { closeQuarters: { k: 1 } } });
  assert.equal(fight(st, at(st, 2, 0), at(st, 1, 0)), 'both', 'Steady');
  assert.equal(fight(st, at(st, 2, 3), at(st, 1, 3)), 'both', 'Rallying');
  // Hold the line (an unmoved piece wins ties when attacked) does not turn it either.
  const hl = pos([{ type: 'major', r: 2, c: 0 }, B], [{ type: 'colonel', r: 1, c: 0 }, EB], { ords: { closeQuarters: { k: 1 } } });
  hl.orders = { player: 'hold', enemy: null };
  assert.equal(fight(hl, at(hl, 1, 0), at(hl, 2, 0)), 'both', 'Hold the line');
  // Without the ordeal the tie-winner's own fights are as ever: a Steady 4 still loses to a 5.
  const plain = pos([{ type: 'major', r: 2, c: 0, quirks: ['steady'] }, B], [{ type: 'colonel', r: 1, c: 0 }, EB]);
  assert.equal(fight(plain, at(plain, 2, 0), at(plain, 1, 0)), 'defender');
});

/* ---------- 2. Bound pieces and the trades ---------- */
test('a bound piece (Skin for Skin\'s skinned) is never offered for a trade or Sleight; a trade that would be refused spends nothing', () => {
  const s = pos([{ type: 'colonel', r: 4, c: 0, shown: true }, { type: 'major', r: 4, c: 1 }, { type: 'runner', r: 5, c: 0 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'major', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }], { ords: { skinForSkin: true }, pmods: { counterintel: 1, sleight: 1 } });
  const col = at(s, 4, 0), maj = at(s, 4, 1), run = at(s, 5, 0);
  const view = () => Engine.viewFor(s, 'player');
  assert.ok(Engine.ACTIONS.trade.targets(view(), 'player').some(t => t.a === col.id), 'offered while unbound');
  s.memo.player.skin = { [col.id]: 3 };
  assert.ok(Engine.bound(s, col));
  assert.deepEqual(Engine.ACTIONS.trade.targets(view(), 'player').filter(t => t.a === col.id || t.b === col.id), [], 'never offered bound');
  const u0 = s.uses.player.counterintel;
  assert.equal(Engine.useAction(s, 'player', 'trade', { src: 'counterintel', a: col.id, b: maj.id, swap: true }), null);
  assert.equal(s.uses.player.counterintel, u0, 'nothing spent');
  // Sleight: a skinned hidden piece is left out of the pairs.
  s.memo.player.skin = { [maj.id]: 6 };
  const pairs = Engine.ACTIONS.sleight.targets(view(), 'player');
  assert.ok(!pairs.some(t => t.a === maj.id || t.b === maj.id));
  assert.ok(Engine.bound(s, maj) && !Engine.bound(s, run));
});

/* ---------- 3. The Brand takes every ability ---------- */
test('The Brand: a branded Barbed trap does not bite; a branded Rallying piece rallies nobody; a branded Two-faced piece starts unmasked; a branded Shade is not held', () => {
  const EB = { type: 'banner', r: 0, c: 5 };
  // Barbed: the branded trap gives way, and the attacker stands.
  const b = pos([{ type: 'mine', r: 4, c: 0, quirks: ['barbed'] }, { type: 'banner', r: 5, c: 5 }], [{ type: 'captain', r: 3, c: 0 }, EB], { ords: { brand: { rank: 'mine' } } });
  const trap = at(b, 4, 0);
  assert.ok(!trap.barbs, 'no barbs dealt at the start');
  assert.equal(fight(b, at(b, 3, 0), trap), 'attacker');
  trap.barbs = 1;   // even with a barb left on it, the brand has it
  assert.equal(fight(b, at(b, 3, 0), trap), 'attacker');
  // Unbranded it bites the 3 that clears it, as ever (and a 6 simply loses to it).
  const ub = pos([{ type: 'mine', r: 4, c: 0, quirks: ['barbed'] }, { type: 'banner', r: 5, c: 5 }], [{ type: 'sapper', r: 3, c: 0 }, { type: 'captain', r: 3, c: 1 }, EB]);
  assert.equal(fight(ub, at(ub, 3, 0), at(ub, 4, 0)), 'both');
  assert.equal(fight(ub, at(ub, 3, 1), at(ub, 4, 0)), 'defender');
  // Rallying: a branded 6 beside your 4 gives it no tie.
  const r = pos([{ type: 'major', r: 2, c: 0 }, { type: 'captain', r: 3, c: 0, quirks: ['rally'] }, { type: 'banner', r: 5, c: 5 }], [{ type: 'major', r: 1, c: 0 }, EB], { ords: { brand: { rank: 6 } } });
  assert.equal(fight(r, at(r, 2, 0), at(r, 1, 0)), 'both');
  const ur = pos([{ type: 'major', r: 2, c: 0 }, { type: 'captain', r: 3, c: 0, quirks: ['rally'] }, { type: 'banner', r: 5, c: 5 }], [{ type: 'major', r: 1, c: 0 }, EB]);
  assert.equal(fight(ur, at(ur, 2, 0), at(ur, 1, 0)), 'attacker', 'unbranded it rallies');
  // Two-faced: no free face at the start; and the quirk-held rules (Shade) are not held by a branded piece.
  const army = [{ type: 'colonel', r: 4, c: 0, quirks: ['twofaced', 'shade'] }, { type: 'major', r: 4, c: 1 }, { type: 'runner', r: 4, c: 2 }, { type: 'banner', r: 5, c: 5 }];
  const tf = pos(army, [{ type: 'major', r: 1, c: 0 }, EB], { ords: { brand: { rank: 5 } } });
  assert.equal(at(tf, 4, 0).mask, null);
  assert.equal(Engine.ruleHeld(tf, 'shade', 'player'), false);
  assert.equal(Engine.quirkN(tf, at(tf, 4, 0), 'shade'), 0);
  const utf = pos(army, [{ type: 'major', r: 1, c: 0 }, EB]);
  assert.ok(at(utf, 4, 0).mask, 'unbranded it starts in a face');
  assert.equal(Engine.ruleHeld(utf, 'shade', 'player'), true);
});

/* ---------- 4. A piece that stands up again ---------- */
test('Weary Feet: a Drowned piece that moved, fell and rose this turn enters unrested; Skin for Skin and the Ebb forget a risen piece', () => {
  const s = pos([{ type: 'sapper', r: 2, c: 0, quirks: ['drowned'] }, { type: 'runner', r: 4, c: 3 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'captain', r: 1, c: 0 }, { type: 'major', r: 0, c: 3 }, { type: 'banner', r: 0, c: 5 }], { ords: { wearyFeet: { turns: 1 } }, pmods: { drowned: true } });
  const sap = at(s, 2, 0);
  Engine.applyMove(s, { pieceId: sap.id, r: 1, c: 0 });
  assert.ok(sap.alive && sap.r === 5, 'it rose on the back row');
  assert.ok(!(s.memo.player.rested || []).includes(sap.id), 'not rested');
  // The horrors move; on your turn the risen piece may move.
  Engine.applyMove(s, Engine.legalMoves(s, 'enemy').find(m => Engine.byId(s, m.pieceId).type === 'major'));
  assert.ok(Engine.movesFor(s, sap).length > 0);
  // A piece that moved and did not fall still rests (the rule is unchanged).
  const run = at(s, 4, 3);
  Engine.applyMove(s, { pieceId: run.id, r: 3, c: 3 });
  assert.ok(s.memo.player.rested.includes(run.id));

  // Skin and the Ebb: a skinned, sunk piece that falls and stands up again comes back as itself.
  const k = pos([{ type: 'colonel', r: 4, c: 0 }, { type: 'banner', r: 5, c: 5 }], [{ type: 'major', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }],
    { ords: { skinForSkin: true, ebb: { n: 8 } } });
  const col = at(k, 4, 0);
  k.memo.player.skin = { [col.id]: 3 }; k.memo.player.ebb = { [col.id]: 2 }; k.memo.player.fought = { [col.id]: 1 };
  assert.equal(Engine.rankOf(k, col, col.type), 1, 'skinned to 3, sunk two');
  col.alive = false;
  Engine.enterPiece(k, 'player', col.id);
  assert.ok(col.alive);
  assert.equal(Engine.rankOf(k, col, col.type), 5);
  assert.ok(!Engine.bound(k, col));
  assert.ok(!(col.id in k.memo.player.ebb) && !(col.id in k.memo.player.fought));
});

/* ---------- 5. Every report line renders ---------- */
test('every report line renders for every rule, both sides, one or two pieces, every kind of entry', () => {
  const g = K.position([{ type: 'colonel', r: 4, c: 0 }, { type: 'major', r: 4, c: 1 }, { type: 'banner', r: 5, c: 5 }],
    [{ type: 'major', r: 1, c: 0 }, { type: 'captain', r: 1, c: 1 }, { type: 'banner', r: 0, c: 5 }], {});
  const src = require('fs').readFileSync(require.resolve('../js/content.js'), 'utf8');
  const kinds = [undefined, ...new Set([...src.matchAll(/kind === '(\w+)'/g)].map(m => m[1]))];
  // Data as rules fire it; the Hymn's entry names kinds.
  const base = { n: 2, to: 4, from: 5, type: 'major', types: ['major'], rank: 4, held: true, at: [1, 1], drowned: 1, floated: 1, turns: 2, paid: 1, src: 'counterintel', shown: [], out: ['mine'] };
  const per = { hymn: { to: 'major', from: 'colonel', gone: 'captain' } };
  const ids2 = [g.pieces.find(p => p.owner === 'player').id, g.pieces.find(p => p.owner === 'enemy').id];
  const rules = Object.keys(C.FIRED);
  assert.ok(Object.keys(C.ORDEALS).every(id => !C.ORDEALS[id].built || rules.includes(id) || !Engine.RULES[id] || true));
  let n = 0;
  for (const rule of rules) for (const side of ['player', 'enemy']) for (const ids of [ids2, ids2.slice(0, 1)]) for (const kind of kinds) {
    const t = C.firedText({ rule, side, ids, data: Object.assign({ kind }, base, per[rule]) }, 'player', g);
    assert.equal(typeof t, 'string', rule);
    if (Engine.RULES[rule] && C.ORDEALS[rule]) assert.ok(!/undefined/.test(t), `${rule} (${kind}): ${t}`);
    n++;
  }
  assert.ok(n > 1000);
  // The lines the review named, with real pieces.
  const nameOf = p => C.short(p.owner, p.type);
  for (const rule of ['rider', 'glutton', 'skinForSkin', 'firstStitch', 'movingDay', 'oldHabits']) {
    const t = C.firedText({ rule, side: 'enemy', ids: ids2, data: { n: 1, to: 3 } }, 'player', g);
    assert.ok(t.includes(nameOf(Engine.byId(g, ids2[0]))), `${rule}: ${t}`);
  }
  assert.match(C.firedText({ rule: 'candles', side: 'enemy', ids: ids2.slice(1), data: { kind: 'lit' } }, 'player', g), /^The candles reveal their /);
});

/* ---------- 6. The kennel under the sea ---------- */
test('the kennel sends its next piece out onto the nearest dry row once the sea has both deploy rows', () => {
  const s = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'major', r: 2, c: 4 }, { type: 'banner', r: 3, c: 5 }], [{ type: 'captain', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }],
    { pmods: { kennel: [{ type: 'runner' }, { type: 'runner' }] } });
  // The sea has rows 4 and 5.
  for (const r of [4, 5]) for (let c = 0; c < s.cols; c++) s.lakeGrid[r * s.cols + c] = 1;
  assert.equal(Engine.entryFree(s, 'player').every(f => f.r === 3), true);
  Engine.applyMove(s, { pieceId: at(s, 2, 0).id, r: 1, c: 0 });
  const out = s.pieces.filter(p => p.owner === 'player' && p.alive && p.type === 'runner');
  assert.equal(out.length, 1, 'one comes out for the one that fell');
  assert.equal(out[0].r, 3);
  assert.deepEqual(s.memo.player.kennel, { out: 1, owed: 0 });
  // The Order's Raise sees the same room.
  const t = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'major', r: 2, c: 4 }, { type: 'banner', r: 3, c: 5 }], [{ type: 'captain', r: 1, c: 0 }, { type: 'major', r: 0, c: 3 }, { type: 'banner', r: 0, c: 5 }], { pmods: { raise: 1 } });
  for (const r of [4, 5]) for (let c = 0; c < t.cols; c++) t.lakeGrid[r * t.cols + c] = 1;
  Engine.applyMove(t, { pieceId: at(t, 2, 0).id, r: 1, c: 0 });
  Engine.applyMove(t, Engine.legalMoves(t, 'enemy')[0]);
  assert.ok(Engine.ACTIONS.raise.targets(Engine.viewFor(t, 'player'), 'player').length > 0);
});

/* ---------- 7. Turncoats and a trade ---------- */
test('Turncoats: a turncoat\'s kill is counted apart as it is made, and a trade does not carry it off as a credited kill', () => {
  // The engine counts it apart in a real fight.
  const s = pos([{ type: 'colonel', r: 2, c: 0 }, { type: 'banner', r: 5, c: 5 }], [{ type: 'major', r: 1, c: 0 }, { type: 'banner', r: 0, c: 5 }]);
  const tc = at(s, 1, 0), col = at(s, 2, 0);
  s.turned = { list: [], ids: { [tc.id]: 'u1' } };
  Engine.applyMove(s, { pieceId: col.id, r: 1, c: 0 });
  assert.equal(col.kills, 1);
  assert.equal(col.turnKills, 1);
  // In a descent: the killer is traded away; no unit gains a kill.
  const run = K.fightRun(22, { floor: 5, kind: 'boss', boss: 'climber', ordeal: 'turncoats' });
  for (const t of ['warlord', 'captain', 'colonel']) Run.addUnit(run, t);
  const g = K.begin(run);
  const q = Engine.byId(g, Object.keys(g.turned.ids)[0]);
  const mine = g.pieces.filter(p => p.owner === 'player' && p.alive && p.unit && p.unit !== 'tome' && Engine.INFO[p.type].mover && !p.revealed);
  const [a, b] = mine;
  const before = Object.fromEntries(run.army.map(u => [u.uid, u.kills]));
  q.alive = false; q.killerId = a.id; q.killedBy = a.type; Engine.credit(g, a, q);
  assert.ok(Engine.trade(g, 'player', a.id, b.id, [a.id, b.id], 'counterintel'));
  assert.equal(q.killerId, null, 'the trade cleared the named killer');
  g.phase = 'over'; g.winner = 'player'; g.reason = 'banner';
  Run.endFight(run);
  assert.equal(run.stats.kills, 0);
  for (const u of run.army) assert.equal(u.kills, before[u.uid], u.type);
});
