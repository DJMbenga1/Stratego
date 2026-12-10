'use strict';
/* The turn-using actions under coordinated turns (js/rules.js, "Combat rules (coord)"; js/combat.js): a turn's
 * tactical action may be Prod, Survey, Fortify, Pick and shovel, the Shaft, the Whistle or Burrow, first as in the
 * classic rules or after the maneuver, by a piece that has not acted this turn; never after the tactical action, and an
 * armed extra move still comes first. Forward! and the Curator’s Red Catalogue stay first-only. Without coord every canUse is what
 * it was. Engine.canAction, the targets the actions offer and Engine.useAction agree. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');

// A battle-phase game from a compact layout, with the given combat rules on (as combat.test.js builds them).
function setup(player, enemy, combat = {}, mods = {}, preset = 'skirmish') {
  const P = Engine.PRESETS[preset];
  const s = Engine.createGame(Object.assign({}, P, { armies: { player: P.army, enemy: P.army }, combat }));
  s.pieces = [];
  let i = 0;
  for (const [type, r, c, x] of player) s.pieces.push(Object.assign(piece('p' + i++, 'player', type, r, c), x || {}));
  i = 0;
  for (const [type, r, c, x] of enemy) s.pieces.push(Object.assign(piece('e' + i++, 'enemy', type, r, c), x || {}));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  Object.assign(s.mods.player, mods);
  s.phase = 'battle';
  Engine.fillUses(s);
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null };
}
const clone = s => JSON.parse(JSON.stringify(s));
const at = (s, id) => { const p = Engine.byId(s, id); return [p.r, p.c]; };
// The pieces a target names (an object's by/a/b/id, or Survey's bare id).
const names = t => (typeof t === 'string' ? [t] : t && typeof t === 'object' ? ['by', 'a', 'b', 'id'].map(k => t[k]).filter(x => typeof x === 'string') : []);
const targets = (s, id) => Engine.ACTIONS[id].targets(Engine.viewFor(s, 'player'), 'player');
// What the action's targets would be if the baseline did not hold any piece back: the same position read as a classic
// game (targets never ask whether a move was made, only canUse does).
const unfiltered = (s, id) => { const c = clone(s); delete c.mods.player.coord; return targets(c, id); };
const move = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });

/* The sapper's actions on one board (skirmish, 6x6, shelving at (2,1) (3,1) (2,4) (3,4)): the actor p0 is a 3 beside
 * the shelving at (3,1) and a hidden horror at (4,2); p1, a 5, makes the maneuver (5,3) to (5,4) or the attack on the
 * hidden 2 at (4,3). The actor's own maneuver is the variant where it starts on (5,1) and steps up to (4,1). */
const SAPPER = {
  prod: { mods: { prod: 1 } },
  survey: { mods: { survey: 1 } },
  fortify: { mods: { fortify: 1 } },
  demolish: { mods: { demolish: 1 } },
  burrow: { mods: { burrow: true } },
  shaft: { mods: { shaft: true } },
};
function sapperBoard(id, combat, actorAt = [4, 1]) {
  return setup([['sapper', actorAt[0], actorAt[1]], ['captain', 5, 3], ['banner', 5, 5]],
    [['runner', 4, 2], ['runner', 4, 3], ['banner', 0, 5], ['major', 0, 0]], combat, SAPPER[id].mods);
}
const COORD = { coord: true };

for (const id of Object.keys(SAPPER)) {
  test(`${id}: classic, it opens the turn and the turn passes; after a move there is no turn left for it`, () => {
    const s = sapperBoard(id, {});
    assert.ok(Engine.canAction(s, 'player', id));
    const t = targets(s, id).find(x => names(x).indexOf('p0') >= 0);
    assert.ok(t);
    assert.ok(Engine.useAction(s, 'player', id, t));
    assert.equal(s.turn, 'enemy');
    // A move made this turn with no extra move armed (as the Empty Cartridge Box's step leaves it): shut, as before.
    const g = sapperBoard(id, {});
    g.movedThisTurn.player.push('p1');
    assert.equal(Engine.canAction(g, 'player', id), false);
    assert.equal(Engine.ACTIONS[id].canUse(Engine.viewFor(g, 'player'), 'player'), false);
  });

  test(`${id}: coordinated turns, as the first action it is the tactical action and the maneuver follows by another piece`, () => {
    const s = sapperBoard(id, COORD);
    assert.ok(Engine.canAction(s, 'player', id));
    const t = targets(s, id).find(x => names(x).indexOf('p0') >= 0);
    const ev = Engine.useAction(s, 'player', id, t);
    assert.ok(ev && ev.coordNext, 'the turn goes on');
    assert.deepEqual(Engine.coordActs(s, 'player').map(a => a.ids), [['p0']]);
    assert.ok(Engine.coordActs(s, 'player')[0].tactical);
    for (const id2 of Object.keys(SAPPER)) assert.equal(Engine.canAction(s, 'player', id2), false, id2 + ' after the tactical action');
    const p1 = Engine.movesFor(s, Engine.byId(s, 'p1'));
    assert.ok(p1.length && p1.every(m => !m.attack), 'the other piece maneuvers, without attacking');
  });

  test(`${id}: coordinated turns, after another piece's maneuver it is the tactical action, and the turn passes`, () => {
    const s = sapperBoard(id, COORD);
    const ev0 = move(s, 'p1', 5, 4);
    assert.ok(ev0.coordNext);
    assert.ok(Engine.canAction(s, 'player', id), 'open after the maneuver');
    const ts = targets(s, id);
    assert.ok(ts.length && ts.every(t => names(t).indexOf('p1') < 0), 'never by the piece that moved');
    const t = ts.find(x => names(x).indexOf('p0') >= 0);
    const ev = Engine.useAction(s, 'player', id, t);
    assert.ok(ev, 'useAction takes what the targets offer');
    assert.deepEqual(Engine.coordActs(clone(s), 'enemy'), []);
    assert.equal(s.turn, 'enemy', 'both baseline actions are spent');
  });

  test(`${id}: coordinated turns, never by the piece that made the maneuver`, () => {
    const s = sapperBoard(id, COORD, [5, 1]);
    move(s, 'p0', 4, 1);
    assert.equal(s.turn, 'player');
    const raw = unfiltered(s, id).filter(t => names(t).indexOf('p0') >= 0);
    assert.ok(raw.length, 'the 3 stands where it could act');
    assert.equal(targets(s, id).filter(t => names(t).indexOf('p0') >= 0).length, 0, 'not offered');
    assert.equal(Engine.canAction(s, 'player', id), false, 'no other piece of the side can');
    const before = clone(s);
    for (const t of raw) assert.equal(Engine.useAction(s, 'player', id, t), null, JSON.stringify(t));
    assert.equal(JSON.stringify(s), JSON.stringify(before), 'refused without a trace');
  });

  test(`${id}: coordinated turns, not after the tactical action (an attack first)`, () => {
    const s = sapperBoard(id, COORD);
    const ev = move(s, 'p1', 4, 3);
    assert.equal(ev.attack && ev.attack.result, 'attacker');
    assert.equal(s.turn, 'player', 'the maneuver is left');
    assert.equal(Engine.canAction(s, 'player', id), false);
    assert.equal(Engine.ACTIONS[id].canUse(Engine.viewFor(s, 'player'), 'player'), false);
    for (const t of unfiltered(s, id)) assert.equal(Engine.useAction(s, 'player', id, t), null);
  });

  test(`${id}: coordinated turns, an armed extra move still comes first`, () => {
    const s = sapperBoard(id, COORD);
    move(s, 'p1', 5, 4);
    assert.ok(Engine.armExtra(s, 'player', { lock: { not: ['p1'] }, src: 'test' }));
    assert.equal(Engine.canAction(s, 'player', id), false);
    for (const t of targets(s, id)) assert.equal(Engine.useAction(s, 'player', id, t), null);
  });
}

test('the Whistle under coordinated turns: the dogs that step are its pieces; after a dog\'s maneuver that dog stays', () => {
  const board = combat => setup([['runner', 5, 0], ['runner', 5, 2], ['captain', 5, 3], ['banner', 5, 5]],
    [['runner', 4, 3], ['banner', 0, 5], ['major', 0, 0]], combat, { whistle: true, pack: ['runner'] });
  // Classic: it opens the turn, every dog steps, the turn passes.
  const c = board({});
  assert.ok(Engine.canAction(c, 'player', 'whistle'));
  assert.ok(Engine.useAction(c, 'player', 'whistle', { r: 3, c: 2 }));
  assert.equal(c.turn, 'enemy');
  // First: the tactical action; the dogs that stepped take no maneuver, the 5 may.
  const a = board(COORD);
  const ev = Engine.useAction(a, 'player', 'whistle', { r: 3, c: 2 });
  assert.ok(ev && ev.coordNext);
  assert.deepEqual(at(a, 'p0'), [4, 0]);
  assert.deepEqual(at(a, 'p1'), [4, 2]);
  assert.deepEqual(Engine.coordActs(a, 'player')[0].ids.slice().sort(), ['p0', 'p1']);
  assert.equal(Engine.movesFor(a, Engine.byId(a, 'p0')).length, 0);
  assert.equal(Engine.movesFor(a, Engine.byId(a, 'p1')).length, 0);
  assert.ok(Engine.movesFor(a, Engine.byId(a, 'p2')).length > 0);
  // After the 5's maneuver: every dog steps, and the turn passes.
  const b = board(COORD);
  move(b, 'p2', 5, 4);
  assert.ok(Engine.canAction(b, 'player', 'whistle'));
  assert.ok(Engine.useAction(b, 'player', 'whistle', { r: 3, c: 2 }));
  assert.deepEqual(at(b, 'p0'), [4, 0]);
  assert.deepEqual(at(b, 'p1'), [4, 2]);
  assert.equal(b.turn, 'enemy');
  // After a dog's maneuver: the other dog steps, the one that moved stays.
  const d = board(COORD);
  move(d, 'p0', 4, 0);
  assert.ok(Engine.canAction(d, 'player', 'whistle'));
  assert.ok(Engine.useAction(d, 'player', 'whistle', { r: 3, c: 2 }));
  assert.deepEqual(at(d, 'p0'), [4, 0], 'the dog that made the maneuver does not step again');
  assert.deepEqual(at(d, 'p1'), [4, 2]);
  assert.equal(d.turn, 'enemy');
  // After the 5's attack (the tactical action): shut.
  const e = board(COORD);
  move(e, 'p2', 4, 3);
  assert.equal(e.turn, 'player');
  assert.equal(Engine.canAction(e, 'player', 'whistle'), false);
  assert.equal(Engine.useAction(e, 'player', 'whistle', { r: 3, c: 2 }), null);
});

test('Forward! and the Curator’s Red Catalogue stay first-only under coordinated turns (each primes the next move\'s follow-up)', () => {
  for (const id of ['forward', 'redCatalogue']) {
    const mods = id === 'forward' ? { forward: 1 } : { redCatalogue: 1 };
    const board = combat => {
      const s = setup([['captain', 5, 0], ['major', 5, 2], ['runner', 5, 3], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]], combat, mods);
      if (id === 'redCatalogue') s.memo.player.redCatalogue = { seen: [], owed: 1 };
      return s;
    };
    for (const combat of [{}, COORD]) {
      const s = board(combat);
      assert.ok(Engine.canAction(s, 'player', id), id + ' opens the turn ' + JSON.stringify(combat));
    }
    const s = board(COORD);
    move(s, 'p0', 4, 0);
    assert.equal(s.turn, 'player');
    assert.equal(Engine.canAction(s, 'player', id), false, id + ' after the maneuver');
    assert.equal(Engine.useAction(s, 'player', id, null), null);
  }
});

test('the swap\'s two pieces count as having acted: no turn-using action by either, one by a third piece', () => {
  // p0 a 5 and p1 a 3 trade squares (the maneuver); p1 then stands beside a hidden horror at (4,0), as p2, another 3,
  // stands beside one at (3,2).
  const s = setup([['captain', 5, 0], ['sapper', 5, 1], ['sapper', 4, 2], ['banner', 5, 5]],
    [['runner', 4, 0], ['runner', 3, 2], ['banner', 0, 5], ['major', 0, 3]], { coord: true, swap: true }, { prod: 1, survey: 1 });
  assert.ok(Engine.useAction(s, 'player', 'swap', { a: 'p0', b: 'p1' }));
  assert.equal(s.turn, 'player');
  assert.deepEqual(at(s, 'p1'), [5, 0]);
  assert.deepEqual(Engine.coordActs(s, 'player').map(a => a.ids), [['p0', 'p1']]);
  assert.ok(unfiltered(s, 'prod').some(t => t.by === 'p1'), 'the swapped 3 stands beside a hidden horror');
  assert.deepEqual(targets(s, 'prod'), [{ by: 'p2', at: 'e1' }]);
  assert.deepEqual(targets(s, 'survey'), ['p2']);
  for (const t of [{ by: 'p1', at: 'e0' }]) assert.equal(Engine.useAction(clone(s), 'player', 'prod', t), null);
  assert.equal(Engine.useAction(clone(s), 'player', 'survey', 'p1'), null);
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).length, 0);
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p1')).length, 0);
  assert.ok(Engine.useAction(s, 'player', 'prod', { by: 'p2', at: 'e1' }));
  assert.equal(s.turn, 'enemy');
});

test('a trade between a turn\'s two baseline actions never touches the first action\'s piece (the Informer’s Letters after a Prod)', () => {
  const s = setup([['sapper', 4, 2], ['major', 5, 2], ['captain', 5, 0], ['banner', 5, 5]],
    [['runner', 3, 2], ['banner', 0, 5], ['major', 0, 0]], COORD, { prod: 1, counterintel: 1 });
  assert.ok(Engine.useAction(s, 'player', 'prod', { by: 'p0', at: 'e0' }));
  assert.ok(Engine.byId(s, 'p0').revealed);
  assert.equal(s.turn, 'player');
  const raw = clone(s);
  delete raw.memo.player.coord;
  assert.ok(targets(raw, 'trade').some(t => t.a === 'p0'), 'the revealed prodder could trade but for the baseline');
  assert.equal(targets(s, 'trade').filter(t => t.a === 'p0' || t.b === 'p0').length, 0);
});

/* Every turn-using action, in random fights under coordinated turns (and the swap, Exploitation and support): what
 * Engine.canAction says, what the action's targets offer and what Engine.useAction takes agree at every step; and in
 * the same fights played classic, every canUse is the classic test (no move made, no extra move armed or primed). */
const TURN = ['prod', 'survey', 'fortify', 'demolish', 'shaft', 'whistle', 'burrow'];
const PLAYER_MODS = { prod: 1, survey: 3, fortify: 3, demolish: 3, shaft: true, burrow: true, whistle: true, pack: ['runner'], counterintel: 1, forward: 2 };
const myTurn = (v, side) => v.phase === 'battle' && v.turn === side;
const CLASSIC = {
  prod: (v, side) => myTurn(v, side) && !v.extra[side] && !v.movedThisTurn[side].length && !!v.mods[side].prod,
  survey: (v, side) => myTurn(v, side) && !v.extra[side] && !v.movedThisTurn[side].length && (v.uses[side].survey || 0) > 0,
  // (no 3 in these fights holds Mason, so the Kit's uses alone decide)
  fortify: (v, side) => v.turn === side && !v.extra[side] && !v.movedThisTurn[side].length && (v.uses[side].fortify || 0) > 0,
  demolish: (v, side) => myTurn(v, side) && !v.extra[side] && !v.movedThisTurn[side].length && (v.uses[side].demolish || 0) > 0,
  shaft: (v, side) => myTurn(v, side) && !v.extra[side] && !v.movedThisTurn[side].length && (v.uses[side].shaft || 0) > 0,
  whistle: (v, side) => myTurn(v, side) && !v.extra[side] && !v.movedThisTurn[side].length && (v.uses[side].whistle || 0) > 0,
  burrow: (v, side) => myTurn(v, side) && !v.extra[side] && !v.movedThisTurn[side].length && (v.uses[side].burrow || 0) > 0 && (v.burrow || []).length < 2,
};
function randomFight(seed, combat) {
  const rng = Engine.makeRng(seed);
  const P = Engine.PRESETS.battle;
  const army = ['sapper', 'sapper', 'sapper', 'runner', 'runner', 'runner', 'captain', 'major', 'colonel', 'mine', 'banner'];
  const squares = side => {
    const rows = side === 'player' ? [5, 6, 7] : [0, 1, 2], out = [];
    for (const r of rows) for (let c = 0; c < P.cols; c++) out.push([r, c]);
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  const place = side => { const sq = squares(side); return army.map((t, i) => [t, sq[i][0], sq[i][1]]); };
  return { s: setup(place('player'), place('enemy'), combat, PLAYER_MODS, 'battle'), rng };
}
function checkAgreement(s, side, where) {
  let offered = 0;
  for (const id of TURN.concat(['trade', 'swap', 'forward', 'redCatalogue'])) {
    if (!Engine.ACTIONS[id]) continue;
    const can = Engine.canAction(s, side, id);
    const ts = Engine.ACTIONS[id].targets(Engine.viewFor(s, side), side);
    let took = 0;
    for (const t of ts) {
      const c = clone(s);
      const ev = Engine.useAction(c, side, id, t);
      if (ev) took++;
      else if (can) assert.fail(`${where}: ${id} offered ${JSON.stringify(t)} while open, and useAction refused it`);
    }
    if (can) offered++;
    assert.equal(can, took > 0, `${where}: canAction(${id}) is ${can}, useAction took ${took} of ${ts.length}`);
  }
  return offered;
}
function classicCheck(s, side, where) {
  const v = Engine.viewFor(s, side);
  for (const id of TURN) assert.equal(Engine.ACTIONS[id].canUse(v, side), CLASSIC[id](v, side), `${where}: classic ${id}`);
  // The same state with a move made and nothing armed (a free step that counts as a move): shut, as before.
  if (myTurn(v, side) && !v.movedThisTurn[side].length) {
    const c = clone(s);
    const p = c.pieces.find(q => q.owner === side && q.alive);
    c.movedThisTurn[side].push(p.id);
    const v2 = Engine.viewFor(c, side);
    for (const id of TURN) assert.equal(Engine.ACTIONS[id].canUse(v2, side), false, `${where}: classic ${id} after a move`);
  }
}

test('random fights: canAction, the targets offered and useAction agree for every turn-using action, coordinated or classic', () => {
  let opened = 0, second = 0, usedSecond = 0;
  for (const combat of [{ coord: true, swap: true, exploit: true, support: true }, {}]) {
    for (let i = 0; i < 4; i++) {
      const { s, rng } = randomFight(4100 + i, combat);
      for (let ply = 0; ply < 90 && s.phase === 'battle'; ply++) {
        const side = s.turn, where = `${JSON.stringify(combat)} fight ${i} ply ${ply}`;
        if (side === 'player') {
          const n = checkAgreement(s, side, where);
          if (!combat.coord) classicCheck(s, side, where);
          if (n) opened++;
          const open = TURN.filter(id => Engine.canAction(s, side, id));
          if (combat.coord && open.length && Engine.coordActs(s, side).length === 1) second++;
          if (open.length && rng() < 0.35) {
            const id = open[Math.floor(rng() * open.length)];
            const ts = Engine.ACTIONS[id].targets(Engine.viewFor(s, side), side);
            if (combat.coord && Engine.coordActs(s, side).length === 1) usedSecond++;
            assert.ok(Engine.useAction(s, side, id, ts[Math.floor(rng() * ts.length)]), where + ' ' + id);
            continue;
          }
        }
        if (Engine.canAction(s, side, 'endTurn') && rng() < 0.1) { assert.ok(Engine.useAction(s, side, 'endTurn', null)); continue; }
        const legal = Engine.legalMoves(Engine.viewFor(s, side), side);
        if (!legal.length) {
          const acts = ['endTurn', 'decline', 'standDown', 'stay'].filter(id => Engine.canAction(s, side, id));
          assert.ok(acts.length, where + ': a move, or a way to end the turn');
          assert.ok(Engine.useAction(s, side, acts[0], null));
          continue;
        }
        const m = legal[Math.floor(rng() * legal.length)];
        Engine.applyMove(s, m.pass ? { pass: true } : { pieceId: m.pieceId, r: m.r, c: m.c });
      }
    }
  }
  assert.ok(opened > 20, 'turn actions were open often: ' + opened);
  assert.ok(second > 3, 'and often as the turn\'s second action: ' + second);
  assert.ok(usedSecond > 0, 'and taken as the second action: ' + usedSecond);
  if (process.env.COORD_ACTIONS_COUNTS) console.log({ opened, second, usedSecond });
});

/* ---------- The words for the turn (review, 7 Dec 2026): they say the turn as it stands under two actions a turn ---------- */

test('the words: Forward!, Stand down, Stay, Fleet and the Shaft say the turn as it stands, under two actions a turn as under the classic rules', () => {
  const C = require('../js/content.js');
  const Run = require('../js/run.js');
  const { buildFight } = require('./combat-kit.js');
  // Forward!: one extra move this turn, by a different piece after the first: two moves in a classic turn, and the extra
  // beside the turn's two actions under two actions a turn.
  const counts = {};
  for (const combat of [{}, { coord: true }]) {
    const run = buildFight({ start: 'grandarmy', combat }, 3);
    Run.lockLineup(run); Run.beginFight(run);
    const g = run.fight.game;
    g.turn = 'player';
    // Forward!'s own count: the Grand Army's starting tactic (Close Order, docs/ENGINE_REWORK.md section 11) set aside.
    g.mods.player.closeOrder = 0;
    assert.ok(Engine.useAction(g, 'player', 'forward', null));
    let n = 0;
    const used = new Set();
    while (g.turn === 'player' && n < 6) {
      const m = Engine.legalMoves(g, 'player').find(x => x.pieceId && !x.attack && !used.has(x.pieceId));
      if (!m) break;
      used.add(m.pieceId);
      Engine.applyMove(g, { pieceId: m.pieceId, r: m.r, c: m.c });
      n++;
    }
    counts[combat.coord ? 'coord' : 'classic'] = n;
  }
  assert.deepEqual(counts, { classic: 2, coord: 3 }, 'one extra move each way');
  // The two actions (js/grants.js twoActions): the extra is a tactical action for a different piece.
  assert.match(C.RULE_TIPS.forward, /a different piece of yours gets a tactical action/);
  assert.ok(!/two different pieces move in the same turn/.test(C.RULE_TIPS.forward));
  const fwd = C.firedText({ rule: 'forward', side: 'player', ids: [], data: {} }, 'player', null);
  assert.match(fwd, /gets a tactical action/);
  assert.match(C.firedText({ rule: 'forward', side: 'enemy', ids: [], data: {} }, 'player', null), /one extra move for them/);
  // Stand down under two actions a turn: the piece holds and the turn goes on to its action left (the report says when it
  // ends); under the classic rules the turn passes.
  const s = setup([['captain', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], { coord: true });
  const sd = { rule: 'standDown', side: 'player', ids: [], data: {} };
  assert.equal(C.firedText(sd, 'player', s), 'Stand down: your piece holds.');
  const k = setup([['captain', 5, 0], ['sapper', 5, 2], ['banner', 5, 5]], [['major', 0, 0], ['banner', 0, 5]], {});
  assert.equal(C.firedText(sd, 'player', k), 'Stand down: your piece holds, and the turn passes.');
  for (const id of ['standDown', 'stay']) {
    assert.ok(!/The turn passes|and the turn passes\./.test(C.RULE_TIPS[id]), id + ': ' + C.RULE_TIPS[id]);
    assert.match(C.RULE_TIPS[id], /goes on to any action it has left, or passes/, id);
  }
  assert.ok(!/let the turn pass/.test(C.RULE_TIPS.fleet), C.RULE_TIPS.fleet);
  // The Dig's Shaft: one of the turn's actions, not the whole turn.
  const shaft = C.STARTS.dig.signature.text;
  assert.ok(!/Uses your turn/.test(shaft), shaft);
  assert.match(shaft, /One of your turn’s actions, once a fight\./);
});
