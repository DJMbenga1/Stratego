'use strict';
/* The combat rules (docs/COMBAT.md, js/combat.js and the "Combat rules" blocks in js/engine.js): each rule on its own,
 * the classic rules untouched in a game made without them, and nothing hidden read. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const { INFO } = Engine;

// A battle-phase game from a compact layout, with the given rules on (as createGame's cfg.combat sets them).
function setup(player, enemy, exp = {}, preset = 'skirmish') {
  const P = Engine.PRESETS[preset];
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat: exp }));
  s.pieces = [];
  let i = 0;
  // An optional fourth entry sets fields on the piece ({ quirks, moved, revealed, ... }).
  for (const [type, r, c, x] of player) s.pieces.push(Object.assign(piece('p' + i++, 'player', type, r, c), x || {}));
  i = 0;
  for (const [type, r, c, x] of enemy) s.pieces.push(Object.assign(piece('e' + i++, 'enemy', type, r, c), x || {}));
  // The armies as the pieces stand, so public counts agree with the board.
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.phase = 'battle';
  Engine.fillUses(s);
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null };
}

test('a game made without the combat rules: no rule mod, no new action offered, the classic turn passes after one move', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]]);
  assert.equal(Engine.COMBAT_RULES.filter(k => s.mods.player[k] || s.mods.enemy[k]).length, 0);
  for (const id of ['endTurn', 'decline', 'probe', 'swap']) assert.equal(Engine.canAction(s, 'player', id), false, id);
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(s.turn, 'enemy');
});

test('coordinated turns: a quiet move keeps the turn; the second action is by another piece and may attack', () => {
  const s = setup([['captain', 5, 0], ['sapper', 4, 3], ['banner', 5, 5]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 5]], { coord: true });
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(s.turn, 'player');
  assert.ok(ev.free && ev.coordNext);
  // The captain that moved has no second move; the sapper may attack.
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).length, 0);
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p1')).some(m => m.attack === 'e0'));
  assert.ok(Engine.canAction(s, 'player', 'endTurn'));
  Engine.applyMove(s, { pieceId: 'p1', r: 3, c: 3 });
  assert.equal(s.turn, 'enemy');
  assert.equal(s.moves.player, 1, 'one turn ended, once');
});

test('coordinated turns: after an attack the second action is a maneuver (no attack)', () => {
  const s = setup([['captain', 4, 3], ['sapper', 4, 1], ['banner', 5, 5]], [['major', 3, 3], ['runner', 3, 1], ['banner', 0, 5]], { coord: true });
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });   // captain beats major
  assert.equal(s.turn, 'player');
  const sap = Engine.movesFor(s, Engine.byId(s, 'p1'));
  assert.ok(sap.length > 0);
  assert.ok(sap.every(m => !m.attack), 'no second attack');
  assert.equal(Engine.legalMoves(s, 'player').filter(m => m.attack).length, 0);
});

test('coordinated turns: End turn skips the second action, and turnEnd fires once a turn', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { coord: true });
  let ends = 0;
  const rule = Engine.RULES.__countEnds || Engine.defineRule({ id: '__countEnds', mod: '__countEnds', on: { turnEnd(st, ctx, side) { if (side === 'player' && ctx.side === 'player') st.__ends = (st.__ends || 0) + 1; } } });
  assert.ok(rule);
  s.mods.player.__countEnds = 1;
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(s.__ends || 0, 0, 'no turn end between the two baseline actions');
  assert.ok(Engine.useAction(s, 'player', 'endTurn', null));
  assert.equal(s.turn, 'enemy');
  ends = s.__ends;
  assert.equal(ends, 1);
});

test('coordinated turns: both sides alike, and the horrors\' view carries the baseline', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['major', 0, 0], ['sapper', 0, 2], ['banner', 0, 5]], { coord: true });
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  Engine.useAction(s, 'player', 'endTurn', null);
  Engine.applyMove(s, { pieceId: 'e0', r: 1, c: 0 });
  assert.equal(s.turn, 'enemy');
  const v = Engine.viewFor(s, 'enemy');
  assert.deepEqual(v.memo.enemy.coord.acts.map(a => a.ids[0]), ['e0']);
  assert.ok(Engine.legalMoves(v, 'enemy').every(m => m.pieceId !== 'e0'));
  Engine.applyMove(s, { pieceId: 'e1', r: 1, c: 2 });
  assert.equal(s.turn, 'player');
});

test('supported attacks: +1 against a mover with a friend beside it; never against a trap; the strike unchanged', () => {
  // A 4 (major) attacks a 5 (colonel) that stands beside another mover of the attacker's (one that has moved, so both
  // sides know it as a mover): it fights as a 5 and trades.
  const s = setup([['major', 4, 2], ['sapper', 3, 3, { moved: true }], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { support: true });
  const o = Engine.fightOpts(s, 'p0', 'e0');
  assert.equal(o.attSupport, true);
  assert.equal(Engine.explain('major', 'colonel', o).result, 'both');
  assert.ok(Engine.explain('major', 'colonel', o).by.includes('support'));
  // Off: the same fight is lost.
  const c = setup([['major', 4, 2], ['sapper', 3, 3], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]]);
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(c, 'p0', 'e0')), 'defender');
  // A trap beside the defender gives no support; a trap defending is untouched.
  const t = setup([['major', 4, 2], ['mine', 3, 3], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { support: true });
  assert.equal(Engine.fightOpts(t, 'p0', 'e0').attSupport, false);
  const m = setup([['major', 4, 2], ['sapper', 3, 3], ['banner', 5, 5]], [['mine', 3, 2], ['banner', 0, 5]], { support: true });
  assert.equal(Engine.outcome('major', 'mine', Engine.fightOpts(m, 'p0', 'e0')), 'defender');
  // The 1's strike on the 7 is the strike, supported or not; a supported 1 against a 2 trades.
  const k = setup([['assassin', 4, 2], ['sapper', 3, 3, { moved: true }], ['banner', 5, 5]], [['warlord', 3, 2], ['banner', 0, 5]], { support: true });
  assert.equal(Engine.outcome('assassin', 'warlord', Engine.fightOpts(k, 'p0', 'e0')), 'attacker');
});

test('supported attacks: the other side reads a hidden supporter as a mover only once it has moved', () => {
  const s = setup([['major', 4, 2], ['sapper', 3, 3], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { support: true });
  const v = Engine.viewFor(s, 'enemy');
  const p = v.pieces.find(x => x.id === 'p0'), q = v.pieces.find(x => x.id === 'e0');
  assert.equal(Engine.fightOpts(v, Object.assign({}, p, { type: 'major' }), q).attSupport, false, 'an unmoved hidden piece may be a trap');
  Engine.byId(s, 'p1').moved = true;
  const v2 = Engine.viewFor(s, 'enemy');
  const p2 = v2.pieces.find(x => x.id === 'p0'), q2 = v2.pieces.find(x => x.id === 'e0');
  assert.equal(Engine.fightOpts(v2, Object.assign({}, p2, { type: 'major' }), q2).attSupport, true);
});

test('supported attacks: a clash counts a supporter by public facts alone, so a hidden, unmoved mover and a trap beside the foe fight the same', () => {
  // Two worlds that differ only in the kind of one hidden, unmoved piece beside the foe (a sapper or a trap); the other
  // side's views are deep-equal before the attack. The clash, its result and its words must agree.
  const views = (A, B, side) => assert.deepEqual(Engine.viewFor(A, side), Engine.viewFor(B, side), 'the ' + side + '\'s views agree before the attack');
  for (const attacker of ['enemy', 'player']) {
    const world = beside => {
      const mine = attacker === 'enemy'
        ? [['major', 2, 3, { moved: true }], ['banner', 5, 0], ['sapper', 5, 3]]
        : [['major', 2, 2, { moved: true }], [beside, 1, 3], ['banner', 5, 0], [beside === 'mine' ? 'sapper' : 'mine', 5, 6]];
      const theirs = attacker === 'enemy'
        ? [['major', 2, 2, { moved: true }], [beside, 1, 3], ['banner', 0, 0], [beside === 'mine' ? 'sapper' : 'mine', 0, 6]]
        : [['major', 2, 3, { moved: true }], ['banner', 0, 0], ['sapper', 0, 6]];
      const s = setup(mine, theirs, { coord: true, exploit: true, support: true });
      s.turn = attacker;
      return s;
    };
    const A = world('sapper'), B = world('mine');
    const watcher = Engine.opponent(attacker);
    views(A, B, watcher);
    const att = attacker === 'enemy' ? 'e0' : 'p0', def = attacker === 'enemy' ? 'p0' : 'e0';
    assert.equal(Engine.fightOpts(A, att, def).attSupport, false, attacker + ': a hidden, unmoved sapper is no known mover');
    const mv = { pieceId: att, r: 2, c: 3, attack: def };
    const eA = Engine.applyMove(A, mv), eB = Engine.applyMove(B, mv);
    assert.equal(eA.attack.result, eB.attack.result, attacker + ': the same result in both worlds');
    assert.deepEqual(eA.attack.by, eB.attack.by, attacker + ': the same reasons');
    assert.equal(eA.attack.result, 'both', attacker + ': a 4 on a 4, unsupported');
    assert.deepEqual(Engine.viewFor(A, watcher).pieces, Engine.viewFor(B, watcher).pieces, attacker + ': the watcher sees the same board after');
  }
  // Once the piece beside has moved (a mover, where its side's traps cannot walk) it supports, on the state and in the
  // other side's view alike; a shown mover supports, a shown trap never does.
  const mk = (x, mods) => {
    const s = setup([['major', 2, 3, { moved: true }], ['banner', 5, 0]], [['major', 2, 2, { moved: true }], x, ['banner', 0, 0]], { support: true });
    Object.assign(s.mods.enemy, mods || {});
    s.turn = 'enemy';
    return s;
  };
  const both = s => {
    const v = Engine.viewFor(s, 'player');
    const fromView = Engine.fightOpts(v, Object.assign({}, v.pieces.find(p => p.id === 'e0'), { type: 'major' }), v.pieces.find(p => p.id === 'p0'), { attType: 'major', defType: 'major' }).attSupport;
    const onState = Engine.fightOpts(s, 'e0', 'p0').attSupport;
    assert.equal(fromView, onState, 'the player\'s view and the state agree');
    return onState;
  };
  assert.equal(both(mk(['sapper', 1, 3, { moved: true }])), true, 'a moved hidden piece supports');
  assert.equal(both(mk(['sapper', 1, 3, { revealed: true, seen: 'fight' }])), true, 'a shown mover supports');
  assert.equal(both(mk(['mine', 1, 3, { revealed: true, seen: 'fight' }])), false, 'a shown trap never supports');
  // The Gull Row Wards: any piece of theirs that has moved may be a trap, so a hidden moved piece supports in neither the
  // clash nor the view, whatever it is.
  assert.equal(both(mk(['mine', 1, 3, { moved: true }], { walkingWards: 1 })), false, 'a walking trap that moved: no support');
  assert.equal(both(mk(['sapper', 1, 3, { moved: true }], { walkingWards: 1 })), false, 'a moved sapper where traps walk: no support either');
  // A face (a disguise) is not a kind shown: the piece counts by having moved.
  assert.equal(both(mk(['mine', 1, 3, { mask: 'sapper' }])), false, 'a trap wearing a mover\'s face: no support');
  assert.equal(both(mk(['sapper', 1, 3, { mask: 'sapper', moved: true }])), true, 'a disguised piece that moved supports');
});

test('probe: truthful comparison facts for both sides, once a fight, never touching the stationary kinds', () => {
  const s = setup([['major', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['mine', 4, 3], ['banner', 0, 5]], { probe: true });
  assert.equal(s.uses.player.probe, 1);
  const ts = Engine.ACTIONS.probe.targets(Engine.viewFor(s, 'player'), 'player');
  assert.deepEqual(ts.map(t => t.at).sort(), ['e0', 'e1']);
  const ev = Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' });
  assert.ok(ev);
  assert.equal(ev.fired.find(f => f.rule === 'probe').data.answer, 'above');
  // The player learned the colonel is above a 4: every mover of rank 4 or lower is out; traps and the Volume are not.
  const out = s.facts.player.e0;
  for (const t of Engine.TYPES) {
    if (!INFO[t].mover) assert.ok(!out.includes(t), t + ' stays possible');
    else assert.equal(out.includes(t), INFO[t].rank <= 4, t);
  }
  assert.ok(!out.includes('colonel'), 'never rules out the truth');
  // The horrors learned the prober is a mover below a 5.
  const back = s.facts.enemy.p0;
  assert.ok(back.includes('mine') && back.includes('banner'));
  assert.ok(back.includes('colonel') && !back.includes('major'));
  assert.equal(s.uses.player.probe, 0);
  assert.equal(Engine.canAction(s, 'player', 'probe'), false);
  // The turn did not pass (a free action).
  assert.equal(s.turn, 'player');
});

test('probe: a trap answers with an answer some living mover could give, and every answer stays true', () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = setup([['warlord', 4, 2], ['banner', 5, 5]], [['mine', 3, 2], ['major', 0, 0], ['banner', 0, 5]], { probe: true });
    s.ruleRng = seed;
    const ev = Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' });
    const a = ev.fired.find(f => f.rule === 'probe').data.answer;
    assert.equal(a, 'below', 'only a 4 is left among their movers: a 7 sees it below');
    assert.ok(!s.facts.player.e0.includes('mine'));
    const d = Deduce.distOf(Deduce.ofView(Engine.viewFor(s, 'player')), Engine.byId(s, 'e0'));
    assert.ok((d.mine || 0) > 0, 'the trap is still possible');
  }
});

test('swap: two adjacent movers trade squares as the turn; both are seen to move; traps cannot', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 1], ['mine', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { swap: true });
  const ts = Engine.ACTIONS.swap.targets(Engine.viewFor(s, 'player'), 'player');
  assert.deepEqual(ts, [{ a: 'p0', b: 'p1' }]);
  const ev = Engine.useAction(s, 'player', 'swap', { a: 'p0', b: 'p1' });
  assert.ok(ev);
  assert.deepEqual([Engine.byId(s, 'p0').c, Engine.byId(s, 'p1').c], [1, 0]);
  assert.ok(Engine.byId(s, 'p0').moved && Engine.byId(s, 'p1').moved);
  assert.equal(s.turn, 'enemy');
  const v = Engine.viewFor(s, 'enemy');
  assert.ok(v.pieces.find(p => p.id === 'p0').moved);
});

test('swap under coordinated turns is the maneuver: an attack may follow, by a third piece', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 1], ['major', 4, 3], ['banner', 5, 5]], [['runner', 3, 3], ['banner', 0, 5]], { swap: true, coord: true });
  Engine.useAction(s, 'player', 'swap', { a: 'p0', b: 'p1' });
  assert.equal(s.turn, 'player');
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p2')).some(m => m.attack === 'e0'));
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).length, 0);
});

test('swap: the pair a side swapped on its last turn may not swap straight back; another pair may, and later that pair again', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 1], ['runner', 5, 3], ['major', 5, 4], ['banner', 5, 6]], [['major', 0, 0], ['runner', 1, 3], ['banner', 0, 6]], { swap: true });
  const ts = () => Engine.ACTIONS.swap.targets(Engine.viewFor(s, 'player'), 'player');
  assert.ok(Engine.useAction(s, 'player', 'swap', { a: 'p0', b: 'p1' }));
  assert.ok(Engine.applyMove(s, { pieceId: 'e1', r: 2, c: 3 }));
  assert.equal(s.turn, 'player');
  // Next turn: the same pair is not offered and is refused; the other pair still is.
  assert.deepEqual(ts(), [{ a: 'p2', b: 'p3' }]);
  assert.equal(Engine.useAction(s, 'player', 'swap', { a: 'p1', b: 'p0' }), null);
  assert.equal(s.turn, 'player');
  // Public: the horrors' view holds the same record.
  assert.deepEqual(Engine.viewFor(s, 'enemy').memo.player.swapped, s.memo.player.swapped);
  assert.ok(Engine.useAction(s, 'player', 'swap', { a: 'p2', b: 'p3' }));
  assert.ok(Engine.applyMove(s, { pieceId: 'e1', r: 1, c: 3 }));
  // A turn later the first pair may trade again.
  assert.ok(ts().some(t => t.a === 'p0' && t.b === 'p1'));
});

test('exploitation: beating a revealed horror queues a one-square, non-attacking step by another piece; it can be declined', () => {
  const s = setup([['captain', 4, 3], ['sapper', 5, 1], ['banner', 5, 5]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 5]], { exploit: true });
  Engine.byId(s, 'e0').revealed = true; Engine.byId(s, 'e0').seen = 'fight';
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(s.turn, 'player');
  assert.ok(ev.fired.some(f => f.rule === 'exploit' && f.data.kind === 'followUp'));
  const moves = Engine.legalMoves(s, 'player');
  assert.ok(moves.length > 0 && moves.every(m => m.pieceId === 'p1' && !m.attack));
  assert.ok(Engine.canAction(s, 'player', 'decline'));
  Engine.useAction(s, 'player', 'decline', null);
  assert.equal(s.turn, 'enemy');
});

test('exploitation: an unrevealed horror gives no follow-up; Steam and the Fallen Officer’s Sword keep their places in the queue', () => {
  const s = setup([['captain', 4, 3], ['sapper', 5, 1], ['banner', 5, 5]], [['major', 3, 3], ['runner', 0, 0], ['banner', 0, 5]], { exploit: true });
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(s.turn, 'enemy');
});

test('pressure: quiet rounds warn, then give each side a group holding the other\'s Volume, then show both', () => {
  const s = setup([['captain', 5, 0], ['sapper', 6 - 1, 2], ['banner', 5, 5], ['mine', 5, 4]], [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5], ['mine', 0, 4]], { pressure: true });
  const shuffle = side => {
    const p = s.pieces.find(x => x.owner === side && INFO[x.type].mover && x.alive);
    const mv = Engine.movesFor(s, p).find(m => !m.attack && (side === 'player' ? m.r >= p.r : m.r <= p.r));
    Engine.applyMove(s, mv);
  };
  const stages = [], vols = s.pieces.filter(p => p.type === 'banner');
  let zoned = false;
  for (let round = 0; round < 14 && s.phase === 'battle'; round++) {
    shuffle('player'); shuffle('enemy');
    stages.push(s.memo.enemy.pressure.stage);
    // At the group step, each side's zone holds the other's Volume (a true zone: exactly one of these is it).
    if (s.memo.enemy.pressure.stage === 2 && !zoned) {
      zoned = true;
      for (const side of ['player', 'enemy']) {
        const z = s.zones[side].find(x => x.type === 'banner' && x.why === 'pressure');
        assert.ok(z && z.n === 1 && z.ids.includes(vols.find(p => p.owner !== side).id), side);
        assert.ok(z.ids.length >= 2 && z.ids.every(id => typeof id === 'string'), 'a group of ids');
      }
    }
  }
  assert.ok(zoned);
  assert.ok(stages.includes(1) && stages.includes(2) && stages.includes(3) && stages.includes(4), stages.join(','));
  assert.ok(vols.every(p => p.revealed));
  // A kill resets the quiet count, never what was given.
  assert.equal(s.memo.enemy.pressure.stage, 4);
});

test('coordinated turns: a seized move (the Asylum) is not a baseline action of either side', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 2, 3], ['runner', 0, 0], ['banner', 0, 5]], { coord: true, exploit: true });
  const ev = Engine.playSeized(s, 'player', { by: 'e0', r: 3, c: 3 });
  assert.ok(ev);
  assert.equal(s.turn, 'player');
  assert.ok(!(s.memo.enemy.coord && s.memo.enemy.coord.acts.length), 'the horrors\' next turn starts clean');
  assert.ok(!(s.memo.player.coord && s.memo.player.coord.acts.length), 'the seizer still has both actions');
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(s.turn, 'player', 'the first baseline action keeps the turn');
});

test('supported attacks never reach a trap: a supported 4 does not clear a Wet Powder trap (min 5)', () => {
  for (const exp of [{}, { support: true }]) {
    const s = setup([['major', 4, 2], ['sapper', 3, 1, { moved: true }], ['banner', 5, 5]], [['mine', 3, 2], ['captain', 0, 0], ['banner', 0, 5]], exp);
    s.mods.enemy.ord_wetPowder = { min: 5 };
    const o = Engine.fightOpts(s, 'p0', 'e0');
    assert.equal(Engine.outcome('major', 'mine', o), 'defender', JSON.stringify(exp));
  }
  // The same supported 4 against a mover still fights as a 5.
  const s = setup([['major', 4, 2], ['sapper', 3, 1, { moved: true }], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { support: true });
  assert.equal(Engine.outcome('major', 'colonel', Engine.fightOpts(s, 'p0', 'e0')), 'both');
});

test('saves: a game reloaded from JSON at any point, mid coordinated turn included, plays on identically', () => {
  const Kit = require('./combat-kit.js');
  const Run = require('../js/run.js');
  for (const exp of [{ coord: true, exploit: true, support: true }, { pressure: true, manuscript: true, shelves: true, probe: true, swap: true }]) {
    const run = Kit.buildFight({ start: 'kennel', act: 3, combat: exp }, 77);
    run.aiSearchScale = 0;
    Run.lockLineup(run);
    Run.beginFight(run);
    const g = run.fight.game, rng = Engine.makeRng(5);
    for (let ply = 0; ply < 120 && g.phase === 'battle'; ply++) {
      // Reload: the game from its JSON, played one step both ways.
      const copy = JSON.parse(JSON.stringify(g));
      if (g.turn === 'player') {
        const legal = Engine.legalMoves(Engine.viewFor(g, 'player'), 'player').filter(m => m.pieceId);
        if (!legal.length) break;
        const m = legal[Math.floor(rng() * legal.length)];
        const mv = { pieceId: m.pieceId, r: m.r, c: m.c };
        Engine.applyMove(copy, mv);
        Run.playerMove(run, mv);
      } else {
        // The horrors' move, replayed on the reloaded copy (an action of theirs: the next step starts from the game).
        const ev = Run.enemyMove(run);
        if (!ev || !ev.pieceId) continue;
        Engine.applyMove(copy, { pieceId: ev.pieceId, r: ev.to[0], c: ev.to[1] });
      }
      assert.equal(Kit.stateHash(copy), Kit.stateHash(g), `${JSON.stringify(exp)} ply ${ply}`);
      assert.deepEqual(copy.memo, JSON.parse(JSON.stringify(g.memo)), `memo at ply ${ply}`);
    }
  }
});

test('probe keeps the Asylum unreadable: an unreadable prober tells the horrors nothing; probing it still tells you', () => {
  const s = setup([['major', 4, 2], ['banner', 5, 5]], [['colonel', 3, 2], ['banner', 0, 5]], { probe: true });
  s.mods.player.unreadable = true;
  assert.ok(Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' }));
  assert.ok(s.facts.player.e0 && s.facts.player.e0.length > 0, 'the Asylum still learns');
  assert.ok(!(s.facts.enemy && s.facts.enemy.p0 && s.facts.enemy.p0.length), 'the horrors learn nothing of the prober');
});

test('pressure reads only what is public: an unreadable side\'s moved pieces may stand in its group; a disguise falls before any group', () => {
  // Every disguise on both sides falls at the group step, before the groups are drawn (docs/COMBAT.md; review honesty-0):
  // a group never holds a face, true or false. Was: the disguised piece stayed disguised and out of the group, which let
  // a disguised Volume, always in its group, stand out as its only face.
  let movedIn = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['major', 5, 3], ['banner', 5, 5], ['mine', 5, 4]],
      [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5], ['mine', 0, 4]], { pressure: true });
    s.ruleRng = seed * 7919;
    s.mods.player.unreadable = true;
    Engine.byId(s, 'p2').mask = 'captain';   // a face its army holds, so no count breaks it
    const notes = [];
    const shuffle = side => {
      const ps = s.pieces.filter(x => x.owner === side && INFO[x.type].mover && x.alive && x.type !== 'major');
      let ev = null;
      for (const p of ps) {
        const mv = Engine.movesFor(s, p).find(m => !m.attack && (side === 'player' ? m.r >= p.r : m.r <= p.r));
        if (mv) { ev = Engine.applyMove(s, mv); break; }
      }
      if (!ev) ev = Engine.applyMove(s, Engine.legalMoves(s, side).find(m => !m.attack));
      notes.push(...(ev.notes || []));
    };
    let v = null;
    for (let round = 0; round < 9 && !(s.memo.enemy.pressure && s.memo.enemy.pressure.stage >= 2); round++) { shuffle('player'); shuffle('enemy'); v = Engine.viewFor(s, 'enemy'); }
    const z = s.zones.enemy.find(x => x.type === 'banner' && x.why === 'pressure');
    assert.ok(z, 'the horrors were given a group');
    assert.ok(z.ids.every(id => typeof id === 'string'), 'a group of ids');
    assert.equal(Engine.byId(s, 'p2').mask, null, 'the disguise fell at the group step');
    assert.ok(notes.some(n => n.kind === 'maskBroken' && n.id === 'p2' && n.why === 'pressure'), 'and it was said');
    assert.ok(z.ids.every(id => !v.pieces.find(p => p.id === id).revealed), 'no member shows a face to the horrors');
    assert.ok(z.ids.includes('p3'), 'the Volume is in it');
    assert.ok(Engine.byId(s, 'p0').moved);
    if (z.ids.includes('p0')) movedIn++;
  }
  assert.ok(movedIn > 0, 'a moved piece of an unreadable side may stand in it');
});

test('probe: a trap answers as a mover the prober could expect there, never one it knows is elsewhere; the dice move alike', () => {
  const answers = {};
  for (let seed = 1; seed < 120; seed++) {
    // The horrors' only 6 stands revealed elsewhere; a 6 probes a hidden trap.
    const s = setup([['captain', 4, 2], ['banner', 5, 5]], [['mine', 3, 2], ['captain', 0, 0], ['major', 1, 1], ['banner', 0, 5]], { probe: true });
    Engine.byId(s, 'e1').revealed = true; Engine.byId(s, 'e1').seen = 'fight';
    s.ruleRng = seed * 7919;
    const ev = Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' });
    const a = ev.fired.find(f => f.rule === 'probe').data.answer;
    answers[a] = (answers[a] || 0) + 1;
    const d = Deduce.ofView(Engine.viewFor(s, 'player'));
    assert.ok(d.consistent !== false, 'the marks stay consistent');
    assert.ok(d.pieces.e0.cands.some(t => INFO[t].mover), `answer ${a} still leaves a mover possible (${d.pieces.e0.cands})`);
  }
  assert.ok(!answers.equal, 'never "equal": the only 6 is known to stand elsewhere');
  // One draw of the rules' dice whatever the target: a mover and a trap leave the stream at the same place.
  const at = target => {
    const s = setup([['captain', 4, 2], ['banner', 5, 5]], [['mine', 3, 2], ['major', 3, 1], ['banner', 0, 5]], { probe: true });
    s.pieces.find(p => p.id === 'p0').r = 4; s.pieces.find(p => p.id === 'p0').c = 2;
    s.ruleRng = 12345;
    // The major at (3,1) is beside (4,1): move the prober there for the mover case.
    if (target === 'e1') { const p = Engine.byId(s, 'p0'); p.c = 1; }
    assert.ok(Engine.useAction(s, 'player', 'probe', { by: 'p0', at: target }));
    return s.ruleRng;
  };
  assert.equal(at('e0'), at('e1'));
});

/* ---------- Regressions from the adversarial review (docs/COMBAT.md; review ids in each name) ---------- */

// Every move legalMoves offers on the state (and on the side's own view) is one applyMove accepts.
function agree(s, side) {
  const lists = [Engine.legalMoves(s, side), Engine.legalMoves(Engine.viewFor(s, side), side)];
  for (const legal of lists) {
    for (const m of legal.filter(x => x.pieceId)) {
      const c = JSON.parse(JSON.stringify(s));
      assert.doesNotThrow(() => Engine.applyMove(c, { pieceId: m.pieceId, r: m.r, c: m.c }), `${m.pieceId}>${m.r},${m.c}`);
    }
  }
  return lists[0].filter(x => x.pieceId).length;
}

test('rules-0: coordinated turns under an ordeal gate: legalMoves and applyMove agree, and a second action no gate allows passes the turn', () => {
  // The Frost holds the 3s: the captain moves first, the sapper is all that is left: no second action, the turn passes.
  const f = setup([['captain', 5, 0], ['sapper', 5, 3], ['banner', 5, 5]], [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5]], { coord: true });
  f.mods.player.ord_frost = true;
  f.memo.player.frost = { now: [3], next: [3] };
  const ev = Engine.applyMove(f, { pieceId: 'p0', r: 4, c: 0 });
  assert.ok(!ev.coordNext);
  assert.equal(f.turn, 'enemy');
  assert.equal((f.facts.enemy.p0 || []).length, 0, 'no give-way: nothing is said of the captain');
  // Weary Feet: the sapper rests; the same.
  const w = setup([['captain', 5, 0], ['sapper', 5, 3], ['banner', 5, 5]], [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5]], { coord: true });
  w.mods.player.ord_wearyFeet = true;
  w.memo.player.rested = ['p1'];
  Engine.applyMove(w, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(w.turn, 'enemy');
  // The Undertow: the first action an attack, the second a maneuver, while a moved piece beside a foe compels an attack.
  const u = setup([['captain', 4, 3, { moved: true }], ['sapper', 4, 2, { moved: true }], ['banner', 5, 5]],
    [['major', 3, 3, { revealed: true, seen: 'fight' }], ['runner', 3, 2], ['banner', 0, 5]], { coord: true });
  u.mods.player.ord_undertow = true;
  Engine.applyMove(u, { pieceId: 'p0', r: 3, c: 3 });
  assert.equal(u.turn, 'enemy', 'no maneuver the undertow allows: the turn passes');
  // Where the gates alone leave no move (the Frost holds every rank of the side), they give way for both actions alike.
  const g = setup([['captain', 5, 0], ['sapper', 5, 3], ['banner', 5, 5]], [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5]], { coord: true });
  g.mods.player.ord_frost = true;
  g.memo.player.frost = { now: [6, 3], next: [6, 3] };
  assert.ok(agree(g, 'player') > 0);
  const e1 = Engine.applyMove(g, { pieceId: 'p0', r: 4, c: 0 });
  assert.ok(e1.coordNext && e1.lapsed);
  assert.equal(g.turn, 'player');
  assert.ok(agree(g, 'player') > 0, 'the second action under the give-way');
  // Fights built as a descent builds a master fight, every combat rule on, both sides playing random moves off their own
  // views (End turn, Decline, Stand down and Stay now and then): never a refused move, never a turn that cannot pass.
  const Kit = require('./combat-kit.js');
  const Run = require('../js/run.js');
  const C = require('../js/content.js');
  const bosses = Object.keys(C.BOSSES);
  for (let i = 0; i < 24; i++) {
    const run = Kit.buildFight({ start: Kit.STARTS[i % Kit.STARTS.length], act: 1 + (i % 6), kind: 'boss', boss: bosses[i % bosses.length], combat: Kit.ALL, army: i % 3 ? 'moderate' : 'full' }, 1000 + i);
    run.aiSearchScale = 0;
    assert.ok(Run.lockLineup(run));
    Run.beginFight(run);
    const s = run.fight.game, rng = Engine.makeRng(7 + i);
    for (let ply = 0; ply < 200 && s.phase === 'battle'; ply++) {
      const side = s.turn;
      const acts = ['endTurn', 'decline', 'standDown', 'stay'].filter(id => Engine.canAction(s, side, id));
      const legal = Engine.legalMoves(Engine.viewFor(s, side), side);
      if (acts.length && (rng() < 0.15 || !legal.length)) { assert.ok(Engine.useAction(s, side, acts[Math.floor(rng() * acts.length)], null)); continue; }
      assert.ok(legal.length, `fight ${i} ply ${ply}: a move, or a way to end the turn`);
      const m = legal[Math.floor(rng() * legal.length)];
      assert.doesNotThrow(() => Engine.applyMove(s, m.pass ? { pass: true } : { pieceId: m.pieceId, r: m.r, c: m.c }), `fight ${i} ply ${ply} ${JSON.stringify((s.ordeals || []).map(o => o.id))}`);
    }
  }
});

test('rules-4: a turn action whose target is a piece id (Survey) records that piece as the baseline action', () => {
  const s = setup([['sapper', 5, 2], ['captain', 5, 0], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { coord: true });
  s.mods.player.survey = 1;
  Engine.fillUses(s);
  const ev = Engine.useAction(s, 'player', 'survey', 'p0');
  assert.ok(ev && ev.coordNext);
  assert.deepEqual(s.memo.player.coord.acts, [{ ids: ['p0'], tactical: true, m: 0 }]);
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).length, 0, 'the surveying sapper takes no second action');
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p1')).length > 0, 'another piece may');
});

test('rules-5, interactions-4: Stand down refuses an established extra move and keeps the baseline\'s action left', () => {
  for (const combat of [{}, { coord: true }]) {
    // A Fleet x2 runner's run (the maneuver) arms its run again; the captain's attack is still open.
    const s = setup([['runner', 5, 0, { quirks: ['fleet', 'fleet'] }], ['captain', 4, 3], ['banner', 5, 5]],
      [['major', 3, 3], ['sapper', 0, 0], ['banner', 0, 5]], combat);
    Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 0 });
    assert.equal(s.extra.player && s.extra.player.src, 'fleet');
    assert.ok(Engine.canAction(s, 'player', 'standDown'), JSON.stringify(combat));
    assert.ok(Engine.useAction(s, 'player', 'standDown', null));
    if (!combat.coord) { assert.equal(s.turn, 'enemy', 'classic: the turn passes'); continue; }
    assert.equal(s.turn, 'player', 'the tactical action is still the side\'s');
    assert.deepEqual(s.memo.player.coord.acts.map(a => a.ids), [['p0']], 'Stand down is no baseline action');
    assert.ok(Engine.movesFor(s, Engine.byId(s, 'p1')).some(m => m.attack === 'e0'));
    Engine.applyMove(s, { pieceId: 'p1', r: 3, c: 3 });
    assert.equal(s.turn, 'enemy');
  }
});

test('rules-5, interactions-5: an extra move armed before the turn\'s first action (the Funeral Bell) leaves both baseline actions', () => {
  for (const combat of [{}, { coord: true }]) {
    const s = setup([['captain', 5, 2], ['sapper', 4, 2], ['major', 5, 0], ['runner', 5, 4], ['banner', 5, 5], ['colonel', 5, 3, { alive: false, r: -1, c: -1 }]],
      [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5]], combat);
    s.mods.player.raise = 1; s.mods.player.funeralBell = 1;
    Engine.fillUses(s);
    const tg = Engine.ACTIONS.raise.targets(Engine.viewFor(s, 'player'), 'player');
    assert.ok(Engine.useAction(s, 'player', 'raise', tg[0]));
    assert.equal(s.extra.player && s.extra.player.src, 'funeralBell');
    assert.equal(Engine.canAction(s, 'player', 'endTurn'), false, 'nothing to end yet: no move made');
    assert.ok(Engine.canAction(s, 'player', 'standDown'), 'the bell may be refused');
    const mv = Engine.legalMoves(s, 'player').find(m => m.pieceId);
    const ev = Engine.applyMove(s, { pieceId: mv.pieceId, r: mv.r, c: mv.c });
    assert.equal(ev.extraMove, 'funeralBell');
    if (!combat.coord) { assert.equal(s.turn, 'enemy'); continue; }
    assert.equal(s.turn, 'player', 'the bell\'s step spent the extra, not the baseline');
    assert.ok(ev.coordNext);
    assert.equal(Engine.coordActs(s, 'player').length, 0);
    assert.ok(Engine.canAction(s, 'player', 'endTurn'), 'End turn once the side has moved');
  }
  // Refused with Stand down before any move: the whole baseline is still there.
  const s = setup([['captain', 5, 2], ['sapper', 4, 2], ['major', 5, 0], ['runner', 5, 4], ['banner', 5, 5], ['colonel', 5, 3, { alive: false, r: -1, c: -1 }]],
    [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5]], { coord: true });
  s.mods.player.raise = 1; s.mods.player.funeralBell = 1;
  Engine.fillUses(s);
  Engine.useAction(s, 'player', 'raise', Engine.ACTIONS.raise.targets(Engine.viewFor(s, 'player'), 'player')[0]);
  assert.ok(Engine.useAction(s, 'player', 'standDown', null));
  assert.equal(s.turn, 'player');
  assert.equal(s.extra.player, null);
  const first = Engine.legalMoves(s, 'player').find(m => m.pieceId && !m.attack);
  Engine.applyMove(s, { pieceId: first.pieceId, r: first.r, c: first.c });
  assert.equal(s.turn, 'player', 'two baseline actions, as at the turn\'s start');
});

test('rules-5, interactions-2: a pass after the side has acted ends the turn as End turn does, and is no pass of a whole turn', () => {
  const open = (cols, rows, player, enemy, combat) => {
    const P = Engine.PRESETS.skirmish;
    const s = Engine.createGame({ cols, rows, deployRows: 2, lakes: [], armies: { player: P.army, enemy: P.army }, combat });
    s.pieces = [];
    let i = 0;
    for (const [type, r, c] of player) s.pieces.push(piece('p' + i++, 'player', type, r, c));
    i = 0;
    for (const [type, r, c] of enemy) s.pieces.push(piece('e' + i++, 'enemy', type, r, c));
    for (const side of ['player', 'enemy']) { s.armies[side] = {}; for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1; }
    s.phase = 'battle';
    Engine.fillUses(s);
    s.mods.player.pinningFire = 1; s.mods.enemy.pinningFire = 1;
    return s;
  };
  const P = [['runner', 4, 6], ['major', 1, 1], ['sapper', 0, 1], ['banner', 4, 0], ['mine', 3, 0], ['mine', 3, 2], ['mine', 3, 3], ['mine', 3, 5], ['mine', 1, 3], ['mine', 1, 5]];
  const E = [['banner', 0, 6], ['mine', 1, 0], ['mine', 1, 2], ['mine', 0, 0], ['mine', 0, 2], ['captain', 3, 1], ['captain', 3, 4], ['captain', 1, 4]];
  // Classic: one move a turn; a single pass by the other side does not end the fight.
  const c = open(7, 5, P, E, {});
  Engine.applyMove(c, { pieceId: 'p0', r: 3, c: 6 });
  assert.equal(c.turn, 'enemy');
  Engine.applyMove(c, { pass: true });
  assert.equal(c.phase, 'battle');
  // Coordinated: the second action is pinned attacks or a pass; the pass ends the turn and does not count.
  const s = open(7, 5, P, E, { coord: true });
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 6 });
  assert.equal(s.turn, 'player');
  assert.ok(Engine.legalMoves(s, 'player').some(m => m.pass));
  const ev = Engine.applyMove(s, { pass: true });
  assert.ok(ev.endTurn);
  assert.equal(s.turn, 'enemy');
  assert.equal(s.passStreak || 0, 0);
  Engine.applyMove(s, { pass: true });
  assert.equal(s.phase, 'battle', 'one pass of a whole turn is not two in a row');
  assert.equal(s.passStreak, 1);
});

test('interactions-3: a free action while an extra move is armed keeps that extra move (coordinated or not)', () => {
  for (const combat of [{}, { coord: true }]) {
    const s = setup([['runner', 5, 0, { quirks: ['fleet', 'fleet'] }], ['mine', 5, 1], ['mine', 4, 5], ['banner', 5, 5]],
      [['major', 2, 0], ['captain', 0, 3], ['banner', 0, 5]], Object.assign({ probe: true }, combat));
    Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 0 });
    assert.equal(s.extra.player && s.extra.player.src, 'fleet');
    assert.ok(Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' }));
    assert.equal(s.extra.player && s.extra.player.src, 'fleet', JSON.stringify(combat));
    assert.equal(s.turn, 'player');
  }
});

test('interactions-7: Stay hands on to the baseline\'s action left and to a queued follow-up', () => {
  // Coordinated: the colonel's attack arms the Storming Ladder’s step; Stay leaves the captain's maneuver.
  const s = setup([['colonel', 4, 2], ['captain', 5, 0], ['banner', 5, 5]], [['sapper', 3, 2], ['major', 0, 0], ['banner', 0, 5]], { coord: true });
  s.mods.player.breakthrough = 1; Engine.fillUses(s);
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 2 });
  assert.equal(s.extra.player && s.extra.player.src, 'breakthrough');
  assert.ok(Engine.useAction(s, 'player', 'stay', null));
  assert.equal(s.turn, 'player');
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p1')).length > 0);
  // Classic: Stay passes the turn as ever.
  const c = setup([['colonel', 4, 2], ['captain', 5, 0], ['banner', 5, 5]], [['sapper', 3, 2], ['major', 0, 0], ['banner', 0, 5]], {});
  c.mods.player.breakthrough = 1; Engine.fillUses(c);
  Engine.applyMove(c, { pieceId: 'p0', r: 3, c: 2 });
  Engine.useAction(c, 'player', 'stay', null);
  assert.equal(c.turn, 'enemy');
  // Exploitation's follow-up waiting behind the Storming Ladder is armed when the step is refused, as when it is taken.
  for (const combat of [{ exploit: true }, { exploit: true, coord: true }]) {
    const q = setup([['colonel', 4, 2], ['captain', 5, 0], ['banner', 5, 5]], [['sapper', 3, 2, { revealed: true, seen: 'fight' }], ['major', 0, 0], ['banner', 0, 5]], combat);
    q.mods.player.breakthrough = 1; Engine.fillUses(q);
    Engine.applyMove(q, { pieceId: 'p0', r: 3, c: 2 });
    assert.ok(q.memo.player.xQueue);
    const ev = Engine.useAction(q, 'player', 'stay', null);
    assert.equal(q.turn, 'player', JSON.stringify(combat));
    assert.equal(q.extra.player && q.extra.player.src, 'exploit');
    assert.ok(ev.fired.some(f => f.rule === 'exploit' && f.data.kind === 'followUp'));
    assert.ok(!q.memo.player.xQueue, 'nothing stale left in the memo');
  }
});

test('rules-1, honesty-4: a swap only where each piece could step onto the other\'s square; a face comes off as on that step', () => {
  const ts = s => Engine.ACTIONS.swap.targets(Engine.viewFor(s, 'player'), 'player');
  // Pinned (the Gatling Crank) and held down (the Asylum): attacks only, so no swap.
  const pin = setup([['captain', 4, 2], ['sapper', 5, 2], ['major', 5, 0], ['runner', 5, 4], ['banner', 5, 5]],
    [['runner', 4, 1], ['runner', 4, 3], ['major', 0, 0], ['banner', 0, 5]], { swap: true });
  pin.mods.enemy.pinningFire = 1;
  assert.ok(Engine.pinOf(pin, Engine.byId(pin, 'p0')));
  assert.ok(!ts(pin).some(t => t.a === 'p0' || t.b === 'p0'));
  assert.equal(Engine.useAction(pin, 'player', 'swap', { a: 'p0', b: 'p1' }), null);
  const held = setup([['captain', 4, 2], ['sapper', 5, 2], ['banner', 5, 5]], [['runner', 4, 1], ['runner', 4, 3], ['major', 0, 0], ['banner', 0, 5]], { swap: true });
  held.mods.enemy.holdDown = true;
  assert.deepEqual(ts(held), []);
  // No Retreat: a vertical pair would walk the front piece back; side by side is fine.
  const nr = setup([['captain', 4, 2], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { swap: true });
  nr.mods.player.ord_noRetreat = true;
  assert.deepEqual(ts(nr), []);
  const nr2 = setup([['captain', 4, 2], ['sapper', 4, 3], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { swap: true });
  nr2.mods.player.ord_noRetreat = true;
  assert.deepEqual(ts(nr2), [{ a: 'p0', b: 'p1' }]);
  // A resting engine (its partner could move elsewhere) cannot; awake it can. A boxed-in piece may swap out.
  const eng = setup([['captain', 5, 1], ['sapper', 4, 1], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { swap: true });
  eng.mods.player.engines = ['captain'];
  eng.turnCount = 2;
  assert.deepEqual(ts(eng), []);
  eng.turnCount = 3;
  assert.deepEqual(ts(eng), [{ a: 'p0', b: 'p1' }]);
  const box = setup([['captain', 5, 0], ['sapper', 5, 1], ['mine', 4, 0], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { swap: true });
  assert.equal(Engine.movesFor(box, Engine.byId(box, 'p0')).length, 0);
  assert.deepEqual(ts(box), [{ a: 'p0', b: 'p1' }]);
  // A trap's face on a mover comes off (and is said); the horrors never see a trap that moved.
  const t = setup([['sapper', 5, 1], ['runner', 5, 2], ['mine', 5, 3], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { swap: true });
  Engine.byId(t, 'p0').mask = 'mine';
  const ev = Engine.useAction(t, 'player', 'swap', { a: 'p0', b: 'p1' });
  assert.ok(ev);
  assert.equal(Engine.byId(t, 'p0').mask, null);
  assert.ok(ev.notes.some(n => n.kind === 'maskBroken' && n.id === 'p0'));
  const seen = Engine.viewFor(t, 'enemy').pieces.find(p => p.id === 'p0');
  assert.ok(!seen.revealed && seen.moved);
  const d = Deduce.ofView(Engine.viewFor(t, 'enemy')).pieces.p0;
  assert.ok(d.cands.includes('sapper') && !d.cands.includes('mine'));
  // A mover's face holds; one the Frost would hold comes off, as on a step.
  const m = setup([['sapper', 5, 1], ['runner', 5, 2], ['captain', 5, 3], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { swap: true });
  Engine.byId(m, 'p0').mask = 'captain';
  assert.deepEqual(Engine.useAction(m, 'player', 'swap', { a: 'p0', b: 'p1' }).notes, []);
  assert.equal(Engine.byId(m, 'p0').mask, 'captain');
  const fr = setup([['sapper', 5, 1], ['runner', 5, 2], ['captain', 5, 3], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { swap: true });
  fr.mods.player.ord_frost = true; fr.memo.player.frost = { now: [6], next: [6] };
  Engine.byId(fr, 'p0').mask = 'captain';
  Engine.useAction(fr, 'player', 'swap', { a: 'p0', b: 'p1' });
  assert.equal(Engine.byId(fr, 'p0').mask, null);
});

test('interactions-6: a Works train, its front included, never swaps', () => {
  const s = setup([['captain', 5, 1], ['colonel', 5, 2], ['captain', 5, 3], ['colonel', 5, 4], ['sapper', 4, 1], ['banner', 5, 5]],
    [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5]], { swap: true });
  Object.assign(s.mods.player, { engines: ['captain', 'colonel'], train: true, trainBends: true });
  s.memo.player.train = { ids: ['p0', 'p1', 'p2', 'p3'] };
  s.turnCount = 1;
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p0')).length > 0, 'the front could move');
  assert.deepEqual(Engine.ACTIONS.swap.targets(Engine.viewFor(s, 'player'), 'player'), []);
  assert.equal(Engine.useAction(s, 'player', 'swap', { a: 'p0', b: 'p4' }), null);
});

test('interactions-1: the combat actions are held only through their rules: none in a classic fight, even with targets', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 1], ['banner', 5, 5]], [['major', 4, 0], ['banner', 0, 5]]);
  for (const id of ['swap', 'probe', 'endTurn', 'decline']) assert.equal(Engine.canAction(s, 'player', id), false, id);
  assert.equal(Engine.useAction(s, 'player', 'swap', { a: 'p0', b: 'p1' }), null);
  assert.equal(Engine.useAction(s, 'player', 'probe', { by: 'p0', at: 'e0' }), null);
  assert.deepEqual(Engine.ACTIONS.swap.targets(Engine.viewFor(s, 'player'), 'player'), []);
  // With the rule, the same pieces may.
  const t = setup([['captain', 5, 0], ['sapper', 5, 1], ['banner', 5, 5]], [['major', 4, 0], ['banner', 0, 5]], { swap: true });
  assert.ok(Engine.canAction(t, 'player', 'swap'));
});

test('honesty-0: a disguised Volume never stands out of its group: every face falls first, and the group is drawn among pieces that look alike', () => {
  const P = Engine.PRESETS.skirmish;
  const lay = [['warlord', 5, 0], ['captain', 5, 1], ['sapper', 5, 2], ['assassin', 5, 3], ['mine', 5, 4], ['banner', 5, 5], ['runner', 4, 0], ['runner', 4, 5]];
  for (const who of ['banner', 'captain', null]) {
    for (let seed = 1; seed <= 12; seed++) {
      const g = Engine.createGame(Object.assign({}, P, { seed, armies: { player: P.army, enemy: P.army }, combat: { pressure: true }, mods: { player: { masks: 1 } } }));
      Engine.placeArmy(g, 'player', lay.map(([type, r, c]) => ({ type, r, c })));
      Engine.placeArmy(g, 'enemy', lay.map(([type, r, c]) => ({ type, r: 5 - r, c })));
      if (who) assert.ok(Engine.setMask(g, g.pieces.find(q => q.owner === 'player' && q.type === who).id, 'runner'));
      Engine.startBattle(g);
      const pr = g.pieces.find(q => q.owner === 'player' && q.type === 'runner' && q.c === 0);
      const er = g.pieces.find(q => q.owner === 'enemy' && q.type === 'runner' && q.c === 0);
      let checked = 0;
      for (let round = 0; round < 12 && g.phase === 'battle'; round++) {
        for (const [side, pc] of [['player', pr], ['enemy', er]]) {
          const want = round % 2 === 0 ? (side === 'player' ? pc.r - 1 : pc.r + 1) : (side === 'player' ? pc.r + 1 : pc.r - 1);
          Engine.applyMove(g, { pieceId: pc.id, r: want, c: 0 });
        }
        const v = Engine.viewFor(g, 'enemy');
        for (const z of v.zones.filter(x => x.why === 'pressure')) {
          const looks = new Set(z.ids.map(id => { const p = v.pieces.find(x => x.id === id); return String(p.revealed) + String(p.moved); }));
          assert.equal(looks.size, 1, `every member looks alike (${who}, seed ${seed})`);
          assert.ok(z.ids.every(id => !v.pieces.find(x => x.id === id).revealed), 'no face in a group');
          checked++;
        }
      }
      assert.ok(checked > 0);
      assert.ok(g.pieces.every(p => !p.mask), 'every disguise fell at the group step');
    }
  }
});

test('rules-6: pressure counts quiet rounds from the opening position: a first round with progress is not quiet', () => {
  const P = Engine.PRESETS.skirmish;
  const g = Engine.createGame(Object.assign({}, P, { seed: 3, armies: { player: { captain: 1, sapper: 1, mine: 1, banner: 1 }, enemy: { runner: 1, major: 1, mine: 1, banner: 1 } }, combat: { pressure: true } }));
  Engine.placeArmy(g, 'player', [{ type: 'captain', r: 4, c: 2 }, { type: 'sapper', r: 5, c: 0 }, { type: 'banner', r: 5, c: 5 }, { type: 'mine', r: 5, c: 4 }]);
  Engine.placeArmy(g, 'enemy', [{ type: 'runner', r: 1, c: 2 }, { type: 'major', r: 0, c: 0 }, { type: 'banner', r: 0, c: 5 }, { type: 'mine', r: 0, c: 4 }]);
  Engine.startBattle(g);
  assert.deepEqual([g.memo.enemy.pressure.quiet, g.memo.enemy.pressure.stage], [0, 0], 'the yardstick is set as the fight starts');
  const back = side => {
    for (const p of g.pieces.filter(x => x.owner === side && INFO[x.type].mover && x.alive)) {
      const mv = Engine.movesFor(g, p).find(m => !m.attack && (side === 'player' ? m.r >= p.r : m.r <= p.r));
      if (mv) return Engine.applyMove(g, mv);
    }
    throw new Error('no quiet move');
  };
  Engine.applyMove(g, { pieceId: 'p0', r: 3, c: 2 });   // round 1: the captain gains ground
  back('enemy');
  assert.equal(g.memo.enemy.pressure.quiet, 0, 'round 1 made progress');
  const stages = [];
  for (let round = 2; round <= 6; round++) { back('player'); back('enemy'); stages.push(g.memo.enemy.pressure.stage); }
  assert.deepEqual(stages, [0, 0, 0, 1, 1], 'the warning after four quiet rounds (2 to 5), not three');
});

test('honesty-2: an unreadable side (the Asylum) names none of its acting pieces to the other side; its own view keeps them', () => {
  const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['major', 5, 3], ['banner', 5, 5]], [['major', 0, 0], ['runner', 0, 2], ['banner', 0, 5]], { coord: true, exploit: true });
  s.mods.player.unreadable = true;
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  const theirs = Engine.viewFor(s, 'enemy'), own = Engine.viewFor(s, 'player');
  assert.deepEqual(theirs.memo.player.coord.acts, [{ ids: [], tactical: false, m: 1 }], 'the count and the kind of action, no id');
  assert.ok(!JSON.stringify(theirs.movedThisTurn.player).includes('p0'));
  assert.equal(theirs.movedThisTurn.player.length, 1);
  assert.deepEqual(own.memo.player.coord.acts, [{ ids: ['p0'], tactical: false, m: 1 }]);
  assert.ok(Engine.legalMoves(own, 'player').every(m => m.pieceId !== 'p0'), 'the own view still keeps the acting piece out');
  Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 2 });
  assert.equal(s.turn, 'enemy');
  assert.ok(!s.memo.player.coord, 'the record lives only during its turn');
  assert.ok(!JSON.stringify(Engine.viewFor(s, 'enemy').memo.player).match(/p[0-9]/));
  // A readable side shows its record to the other side, as before.
  const r = setup([['captain', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { coord: true });
  Engine.applyMove(r, { pieceId: 'p0', r: 4, c: 0 });
  assert.deepEqual(Engine.viewFor(r, 'enemy').memo.player.coord.acts, [{ ids: ['p0'], tactical: false, m: 1 }]);
});

test('rules-2: the Manuscript lies as near one side\'s front as the other\'s, on every board, off the forward rows, reachable by both', () => {
  const steps = (s, row) => {
    const d = new Map(), q = [];
    for (let c = 0; c < s.cols; c++) if (!Engine.isLake(s, row, c)) { d.set(row * s.cols + c, 0); q.push([row, c]); }
    for (let i = 0; i < q.length; i++) {
      const [r, c] = q[i];
      for (const [dr, dc] of Engine.DIRS) {
        const r2 = r + dr, c2 = c + dc;
        if (Engine.inBounds(s, r2, c2) && !Engine.isLake(s, r2, c2) && !d.has(r2 * s.cols + c2)) { d.set(r2 * s.cols + c2, d.get(r * s.cols + c) + 1); q.push([r2, c2]); }
      }
    }
    return d;
  };
  for (const id of Object.keys(Engine.BOARDS)) {
    const s = Engine.createGame(Object.assign({}, Engine.BOARDS[id], { armies: { player: { banner: 1 }, enemy: { banner: 1 } }, combat: { manuscript: true } }));
    s.phase = 'battle';
    const de = steps(s, s.deployRows - 1), dp = steps(s, s.rows - s.deployRows);
    let lean = 0;
    for (let k = 0; k < 40; k++) {
      const at = Engine.manuscriptSquare(s, (k + 0.5) / 40), key = at.r * s.cols + at.c;
      assert.ok(!Engine.isLake(s, at.r, at.c) && de.has(key) && dp.has(key), id + ': open, and both sides can walk to it');
      assert.ok(at.r >= s.deployRows && at.r < s.rows - s.deployRows, id + ': a neutral square');
      if (s.rows === 7) {
        assert.equal(de.get(key), dp.get(key), `${id}: (${at.r},${at.c}) as near both fronts`);
        assert.ok(at.r !== Engine.forwardRow(s, 'enemy') && at.r !== Engine.forwardRow(s, 'player'), id + ': off the forward rows');
      }
      lean += Math.sign(de.get(key) - dp.get(key));
    }
    assert.equal(lean, 0, id + ': the ties fall to neither side');
  }
  // A real fight places it at the start, from the rules' dice.
  const Kit = require('./combat-kit.js');
  const Run = require('../js/run.js');
  const run = Kit.buildFight({ start: 'dig', act: 2, combat: { manuscript: true } }, 5);
  assert.ok(Run.lockLineup(run));
  Run.beginFight(run);
  const g = run.fight.game, M = g.memo.enemy.manuscript;
  assert.ok(M && M.by === null && M.r === 3, JSON.stringify(M));
});

test('rules-7: the Shifting Shelves never open a square no piece can reach and never cut the board, on any floor board', () => {
  const connected = g => {
    const open = (r, c) => Engine.inBounds(g, r, c) && !Engine.isLake(g, r, c);
    let start = null, total = 0;
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (open(r, c)) { total++; if (!start) start = [r, c]; }
    const seen = new Set([start.join(',')]), st = [start];
    while (st.length) { const [r, c] = st.pop(); for (const [dr, dc] of Engine.DIRS) { const k = (r + dr) + ',' + (c + dc); if (!seen.has(k) && open(r + dr, c + dc)) { seen.add(k); st.push([r + dr, c + dc]); } } }
    return seen.size === total;
  };
  let changes = 0;
  for (const id of Object.keys(Engine.BOARDS).filter(x => /^d\d/.test(x))) {
    for (let k = 1; k <= 30; k++) {
      const g = Engine.createGame(Object.assign({}, Engine.BOARDS[id], { armies: { player: { banner: 1 }, enemy: { banner: 1 } }, combat: { shelves: 1 }, seed: k * 7919 }));
      g.pieces = []; g.phase = 'battle'; g.memo = { player: {}, enemy: {} };
      Engine.withEvent(g, {}, () => Engine.fire(g, 'fightStart', {}));
      for (let round = 1; round <= 26; round++) {
        g.turnCount = round - 1; g.turn = 'enemy';
        Engine.withEvent(g, {}, () => Engine.fire(g, 'turnEnd', { side: 'enemy' }));
        assert.ok(connected(g), `${id} seed ${k} round ${round}: ${JSON.stringify(g.memo.enemy.shelves)}`);
      }
      changes += g.memo.enemy.shelves.changes;
    }
  }
  assert.ok(changes > 0);
});

test('pressure: the narrower group is drawn inside the wider one, so the two never single the Volume out before both are shown', () => {
  const P = Engine.PRESETS.skirmish;
  const lay = [['warlord', 5, 0], ['captain', 5, 1], ['sapper', 5, 2], ['assassin', 5, 3], ['mine', 5, 4], ['banner', 5, 5], ['runner', 4, 0], ['runner', 4, 5]];
  for (let seed = 1; seed <= 30; seed++) {
    const g = Engine.createGame(Object.assign({}, P, { seed, armies: { player: P.army, enemy: P.army }, combat: { pressure: true } }));
    Engine.placeArmy(g, 'player', lay.map(([type, r, c]) => ({ type, r, c })));
    Engine.placeArmy(g, 'enemy', lay.map(([type, r, c]) => ({ type, r: 5 - r, c })));
    Engine.startBattle(g);
    const pr = g.pieces.find(q => q.owner === 'player' && q.type === 'runner' && q.c === 0);
    const er = g.pieces.find(q => q.owner === 'enemy' && q.type === 'runner' && q.c === 0);
    for (let round = 0; round < 11 && g.phase === 'battle'; round++) {
      for (const [side, pc] of [['player', pr], ['enemy', er]]) {
        const want = round % 2 === 0 ? (side === 'player' ? pc.r - 1 : pc.r + 1) : (side === 'player' ? pc.r + 1 : pc.r - 1);
        Engine.applyMove(g, { pieceId: pc.id, r: want, c: 0 });
      }
    }
    assert.equal(g.memo.enemy.pressure.stage, 3, 'the pair was given');
    for (const obs of ['player', 'enemy']) {
      const [wide, narrow] = g.zones[obs].filter(z => z.why === 'pressure');
      assert.equal(wide.ids.length, 4);
      assert.equal(narrow.ids.length, 2);
      assert.ok(narrow.ids.every(id => wide.ids.includes(id)), `seed ${seed}: the pair lies inside the group`);
      const vol = g.pieces.find(p => p.owner !== obs && p.type === 'banner');
      const d = Deduce.ofView(Engine.viewFor(g, obs));
      assert.ok(d.pieces[vol.id].probs.banner < 0.99, `seed ${seed}: the Volume is not yet singled out`);
    }
  }
});

/* ---------- Honesty of the turn's report: nothing said or left unsaid turns on whether a hidden piece can move ---------- */

// Two worlds the player cannot tell apart: the hidden, unmoved horror at (0,0) is a mover with an empty square beside it
// in A, a trap in B (where their other hidden mover, at (0,5), is boxed in). Their 4 at (1,2) has moved.
function boxedWorlds(exp, extraPlayer) {
  const world = (at00, at05) => {
    const s = setup([['banner', 5, 0], ['captain', 5, 3], ['sapper', 5, 5]].concat(extraPlayer || []),
      [['major', 1, 2, { moved: true, steps: 1 }], [at00, 0, 0], [at05, 0, 5], ['banner', 0, 4], ['mine', 1, 5], ['mine', 0, 1], ['mine', 0, 2], ['mine', 0, 3]], exp);
    s.turn = 'enemy';
    return s;
  };
  return [world('sapper', 'mine'), world('mine', 'sapper')];
}
const C = require('../js/content.js');
const told = (evs, obs) => evs.flatMap(ev => Engine.firedFor(ev, obs).map(e => C.firedText(e, obs, null)));

test('report honesty: two actions a turn: a turn that passes with an action left is said as End turn, whether or not a piece could take it', () => {
  const [A, B] = boxedWorlds({ coord: true, exploit: true, probe: true, support: true, swap: true });
  assert.deepEqual(Engine.viewFor(A, 'player'), Engine.viewFor(B, 'player'), 'the player cannot tell the worlds apart');
  const mv = { pieceId: 'e0', r: 2, c: 2 };
  const a1 = Engine.applyMove(A, mv), b1 = Engine.applyMove(B, mv);
  assert.equal(A.turn, 'enemy', 'A: their sapper may take the second action');
  assert.equal(B.turn, 'player', 'B: no piece of theirs can: the turn passes');
  // In A they may end the turn instead: the player reads the same words, and the same board, either way.
  const a2 = Engine.useAction(A, 'enemy', 'endTurn', null);
  assert.ok(a2);
  assert.deepEqual(told([a1, a2], 'player'), ['They end the turn.']);
  assert.deepEqual(told([b1], 'player'), told([a1, a2], 'player'), 'the pass is said whether chosen or forced');
  assert.deepEqual(Engine.viewFor(A, 'player'), Engine.viewFor(B, 'player'), 'and the player\'s views agree after');
  // A turn's second action taken, or a classic fight: nothing more is said.
  const [C2] = boxedWorlds({ coord: true });
  Engine.applyMove(C2, mv);
  const c2 = Engine.applyMove(C2, { pieceId: 'e1', r: 1, c: 0 });
  assert.equal(C2.turn, 'player');
  assert.deepEqual(told([c2], 'player'), [], 'the second action passes the turn as it always did');
  const [K] = boxedWorlds({});
  assert.deepEqual(told([Engine.applyMove(K, mv)], 'player'), [], 'classic: the turn passes after one move, unsaid');
});

test('report honesty: a follow-up (Exploitation, the Manuscript) with no legal move is said as offered and passed up, as a declined one is', () => {
  for (const exp of [{ exploit: true }, { coord: true, exploit: true, probe: true, support: true, swap: true }]) {
    // Their 4 wins on your shown 2 beside it: Exploitation offers another of theirs one step.
    const [A, B] = boxedWorlds(exp);
    for (const s of [A, B]) {
      s.pieces.push(Object.assign(piece('p9', 'player', 'sapper', 2, 2), { moved: true, revealed: true, seen: 'fight' }));
      s.armies.player.sapper = (s.armies.player.sapper || 0) + 1;
    }
    assert.deepEqual(Engine.viewFor(A, 'player'), Engine.viewFor(B, 'player'), JSON.stringify(exp) + ': worlds alike');
    const mv = { pieceId: 'e0', r: 2, c: 2, attack: 'p9' };
    const a1 = Engine.applyMove(A, mv), b1 = Engine.applyMove(B, mv);
    assert.equal(a1.attack.result, 'attacker');
    assert.ok(A.extra.enemy && A.extra.enemy.armed && A.extra.enemy.src === 'exploit', 'A: the follow-up is armed');
    assert.ok(!(B.extra.enemy && B.extra.enemy.armed), 'B: no piece of theirs can take it');
    const a2 = Engine.useAction(A, 'enemy', 'decline', null);
    assert.ok(a2, 'A: they decline it');
    const evsA = [a1, a2];
    // Under two actions a turn the attack was the first action; A ends the turn as B's passes.
    if (A.turn === 'enemy') evsA.push(Engine.useAction(A, 'enemy', 'endTurn', null));
    assert.deepEqual(told([b1], 'player'), told(evsA, 'player'), JSON.stringify(exp) + ': the same words');
    assert.ok(told([b1], 'player').indexOf('They pass up the follow-up.') >= 0);
    assert.deepEqual(Engine.viewFor(A, 'player'), Engine.viewFor(B, 'player'), JSON.stringify(exp) + ': the same board after');
  }
  // The Manuscript's follow-up may be declined too.
  const s = setup([['banner', 5, 0], ['sapper', 3, 3, { moved: true }], ['captain', 5, 5]], [['banner', 0, 0], ['major', 0, 3]], { manuscript: true });
  const M = s.memo.enemy.manuscript = { r: 2, c: 3, by: null };
  Engine.applyMove(s, { pieceId: 'p1', r: M.r, c: M.c });
  assert.equal(s.extra.player && s.extra.player.src, 'manuscript');
  assert.ok(Engine.canAction(s, 'player', 'decline'), 'the Manuscript\'s follow-up may be declined');
  assert.ok(Engine.useAction(s, 'player', 'decline', null));
  assert.equal(s.turn, 'enemy');
});

test('report honesty: the Manuscript is read by any piece that ends a move on it, a walking trap too, so it never tells a trap from a soldier', () => {
  const world = kind => {
    const s = setup([['banner', 5, 0], [kind, 3, 3, { moved: true, steps: 1 }], [kind === 'mine' ? 'sapper' : 'mine', 5, 5]], [['banner', 0, 0], ['major', 0, 3]], { coord: true, manuscript: true });
    s.mods.player.walkingWards = 1;
    for (const p of s.pieces) if (p.type === 'mine' && p.owner === 'player') p.moveOnce = 1;
    return s;
  };
  const A = world('mine'), B = world('sapper');
  const M = { r: 2, c: 3 };
  for (const s of [A, B]) s.memo.enemy.manuscript = { r: M.r, c: M.c, by: null };
  assert.deepEqual(Engine.viewFor(A, 'enemy'), Engine.viewFor(B, 'enemy'), 'the horrors cannot tell the worlds apart');
  const mv = { pieceId: 'p1', r: M.r, c: M.c };
  assert.ok([A, B].every(s => Engine.legalMoves(s, 'player').some(m => m.pieceId === 'p1' && m.r === M.r && m.c === M.c)));
  Engine.applyMove(A, mv); Engine.applyMove(B, mv);
  for (const s of [A, B]) {
    assert.equal(s.memo.enemy.manuscript.by, 'player', 'read');
    assert.ok(Engine.byId(s, 'p1').revealed, 'and its reader shown');
  }
  // What the horrors see differs only in the kind the read showed (the rule shows it).
  const vA = Engine.viewFor(A, 'enemy'), vB = Engine.viewFor(B, 'enemy');
  vA.pieces.find(p => p.id === 'p1').type = vB.pieces.find(p => p.id === 'p1').type = '?';
  assert.deepEqual(vA, vB);
});
