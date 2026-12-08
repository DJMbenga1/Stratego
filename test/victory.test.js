'use strict';
/* The victory conditions (Engine.defineVictory, js/engine.js; the objectives in js/combat.js; their dealing in
 * js/run.js objectiveOf): the classic wins carried into the registry unchanged, the Breach, the Rout, how an ordinary
 * or elite fight is dealt one, that nothing hidden is read and every word is public, and saves. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const M = require('./fixtures/mk-victory.js');
const { INFO } = Engine;

function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false, far: 0, steps: 0,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] };
}
/* A game from a compact layout with the given rules (createGame's cfg.combat), begun as a fight begins (startBattle:
 * the fight's start fires, so each objective says its line) unless begin is false. mods: extra side mods. */
function setup(player, enemy, combat, opts) {
  opts = opts || {};
  const P = Engine.PRESETS[opts.preset || 'skirmish'];
  const s = Engine.createGame(Object.assign({}, P, { presetId: P.id, armies: { player: P.army, enemy: P.army }, combat: combat || {}, mods: opts.mods, seed: opts.seed || 7 }));
  s.pieces = [];
  player.forEach(([type, r, c, x], i) => s.pieces.push(Object.assign(piece('p' + i, 'player', type, r, c), x || {})));
  enemy.forEach(([type, r, c, x], i) => s.pieces.push(Object.assign(piece('e' + i, 'enemy', type, r, c), x || {})));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  if (opts.begin === false) { s.phase = 'battle'; Engine.fillUses(s); s.notes = []; }
  else s.notes = Engine.startBattle(s);
  if (opts.turn) s.turn = opts.turn;
  return s;
}
const mv = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c });
const firedOf = (ev, rule, kind) => ((ev && ev.fired) || []).filter(e => e.rule === rule && (!kind || (e.data && e.data.kind === kind)));
const kill = (s, id) => { const p = Engine.byId(s, id); p.alive = false; s.falls[p.owner][p.type] = (s.falls[p.owner][p.type] || 0) + 1; return p; };
const trueMovers = (s, side) => Engine.moverCount(s, side) + Engine.kennelWaiting(s, side);

/* ---------- The classic wins, through the registry ---------- */

test('the registry holds the classic wins in their order: the Volume, no movers; then two passes, no legal move', () => {
  const at = a => Engine.VICTORIES.filter(v => v.at === a && !v.mod).map(v => v.id);
  assert.deepEqual(at('move'), ['banner', 'movers']);
  // A board cut in two ('apart', review 7 Dec 2026) is asked last, once the turn has passed.
  assert.deepEqual(at('turnEnd'), ['turns', 'stuck', 'apart']);
  // The objectives, and the Headless Host (a rite: held while the side reads rites, js/rites.js).
  assert.deepEqual(Engine.VICTORIES.filter(v => v.mod).map(v => v.id).sort(), ['breach', 'headlessHost', 'rout']);
  assert.throws(() => Engine.defineVictory({ id: 'banner', at: 'move', check: () => null }), /repeated/);
  assert.throws(() => Engine.defineVictory({ id: '__x', at: 'sometime', check: () => null }), /Bad/);
});

test('classic wins identical through the registry: seeded whole fights and built positions end exactly as recorded before it', () => {
  const F = require('./fixtures/victory-classic.json');
  const keys = ['winner', 'reason', 'phase', 'turnCount', 'plies', 'chain', 'final'];
  const reasons = new Set();
  for (const f of F.fights) {
    const r = M.play(Engine, f.spec);
    for (const k of keys) assert.equal(r[k], f[k], `${JSON.stringify(f.spec)}: ${k}`);
    reasons.add(r.reason);
  }
  for (const f of F.positions) {
    const r = M.playPosition(Engine, f.id, f.combat);
    for (const k of keys) assert.equal(r[k], f[k], `${f.id} ${JSON.stringify(f.combat)}: ${k}`);
    reasons.add(r.reason);
  }
  for (const why of ['banner', 'movers', 'stuck', 'turns']) assert.ok(reasons.has(why), 'the fixtures end by ' + why);
  assert.ok(F.positions.some(f => f.reason === 'movers' && f.winner === 'draw'), 'the draw with no movers on either side');
});

test('classic wins: each reason and winner as the rules have it (the Volume, no movers, the draw, stuck, two passes)', () => {
  const want = { banner: ['banner', 'player'], movers: ['movers', 'player'], draw: ['movers', 'draw'], stuck: ['stuck', 'player'], turns: ['turns', 'draw'] };
  for (const id of Object.keys(want)) for (const combat of [{}, { coord: 1 }]) {
    const r = M.playPosition(Engine, id, combat);
    assert.deepEqual([r.reason, r.winner], want[id], id + ' ' + JSON.stringify(combat));
  }
});

test('a game without the objectives: no objective state, no objective word, whatever the other combat rules', () => {
  for (const combat of [{}, M.CORE, M.ALL]) for (const board of ['skirmish', 'd3b']) {
    const s = M.makeFight(Engine, { board, seed: 31, combat });
    const rng = Engine.makeRng(5);
    for (let i = 0; i < 80 && s.phase === 'battle'; i++) {
      const ev = M.step(Engine, s, rng);
      if (!ev) break;
      assert.equal(firedOf(ev, 'breach').length + firedOf(ev, 'rout').length, 0);
    }
    assert.equal(s.memo.enemy.breach, undefined);
    assert.equal(s.memo.enemy.rout, undefined);
    assert.ok(s.reason == null || ['banner', 'movers', 'stuck', 'turns'].indexOf(s.reason) >= 0);
  }
});

/* ---------- The Breach ---------- */

// Skirmish: the horrors' back row is row 0, yours row 5.
const BREACH = {
  player: [['captain', 1, 2], ['runner', 5, 0], ['banner', 5, 5]],
  enemy: [['major', 2, 5], ['sapper', 1, 0], ['banner', 0, 5]],
};

test('the Breach: an arrival is said to both sides; it wins once it has stood through their whole turn', () => {
  const s = setup(BREACH.player, BREACH.enemy, { breach: 1 });
  assert.ok(s.notes.some(n => n.rule === 'breach' && n.kind === 'breachLine'), 'the line is said as the fight starts');
  const ev = mv(s, 'p0', 0, 2);
  const a = firedOf(ev, 'breach', 'breach');
  assert.equal(a.length, 1);
  assert.deepEqual([a[0].side, a[0].ids, a[0].seen, a[0].data.r, a[0].data.c], ['player', ['p0'], 'all', 0, 2]);
  assert.match(C.firedText(a[0], 'player'), /your soldier stands on their back row/);
  assert.match(C.firedText(a[0], 'enemy'), /stands on your back row/);
  assert.equal(s.turn, 'enemy');
  assert.equal(s.phase, 'battle', 'arriving is not winning');
  const ev2 = mv(s, 'e0', 3, 5);
  assert.equal(s.phase, 'over');
  assert.deepEqual([s.winner, s.reason], ['player', 'breach']);
  const w = firedOf(ev2, 'breach', 'breachWin');
  assert.equal(w.length, 1);
  assert.deepEqual(w[0].ids, ['p0']);
  assert.match(C.endReason('breach', 'player'), /held their back row/);
});

test('the Breach: no win when the piece is beaten there, when it leaves the row, or when it changes sides', () => {
  // Beaten: their 7 beside it takes it on their turn.
  let s = setup(BREACH.player, BREACH.enemy.concat([['warlord', 0, 3]]), { breach: 1 });
  mv(s, 'p0', 0, 2);
  mv(s, 'e3', 0, 2);
  assert.equal(Engine.byId(s, 'p0').alive, false);
  assert.equal(s.phase, 'battle');
  assert.equal(s.turn, 'player');
  // Leaves: a free step after the arrival (the Hobnailed Boots’: the same piece may follow a step) takes it off the row.
  s = setup(BREACH.player, BREACH.enemy, { breach: 1 });
  assert.ok(Engine.armExtra(s, 'player', { primed: true, src: 'forcedMarch', freeAfterStep: true }));
  const ev = mv(s, 'p0', 0, 2);
  assert.equal(firedOf(ev, 'breach', 'breach').length, 1, 'the arrival is said');
  assert.equal(s.turn, 'player');
  mv(s, 'p0', 1, 2);
  assert.equal(s.turn, 'enemy');
  mv(s, 'e0', 3, 5);
  assert.equal(s.phase, 'battle', 'gone from the row as its turn ended: no win');
  assert.deepEqual(s.memo.enemy.breach.on.player, []);
  // Changes sides (as Committal turns a piece): it is no longer the side's.
  s = setup(BREACH.player, BREACH.enemy, { breach: 1 });
  mv(s, 'p0', 0, 2);
  Engine.byId(s, 'p0').owner = 'enemy';
  mv(s, 'e0', 3, 5);
  assert.equal(s.phase, 'battle');
});

test('the Breach: both sides alike (a horror on your back row wins for them the same way)', () => {
  const s = setup([['runner', 5, 0], ['sapper', 4, 0], ['banner', 5, 5]], [['captain', 4, 2], ['major', 0, 0], ['banner', 0, 5]], { breach: 1 });
  mv(s, 'p1', 3, 0);
  const ev = mv(s, 'e0', 5, 2);
  const a = firedOf(ev, 'breach', 'breach');
  assert.deepEqual([a.length, a[0].side, a[0].ids[0]], [1, 'enemy', 'e0']);
  assert.match(C.firedText(a[0], 'player'), /Beat it this turn, or they win/);
  mv(s, 'p1', 2, 0);
  assert.deepEqual([s.phase, s.winner, s.reason], ['over', 'enemy', 'breach']);
  assert.match(C.endReason('breach', 'enemy'), /held your back row/);
});

test('the Breach: a trap\'s square is reached only by beating the trap; a mover it destroys never arrives', () => {
  let s = setup([['sapper', 1, 2], ['runner', 5, 0], ['banner', 5, 5]], [['mine', 0, 2], ['major', 2, 5], ['banner', 0, 5]], { breach: 1 });
  let ev = mv(s, 'p0', 0, 2);
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(firedOf(ev, 'breach', 'breach').length, 1);
  s = setup([['captain', 1, 2], ['runner', 5, 0], ['banner', 5, 5]], [['mine', 0, 2], ['major', 2, 5], ['banner', 0, 5]], { breach: 1 });
  ev = mv(s, 'p0', 0, 2);
  assert.equal(ev.attack.result, 'defender');
  assert.equal(firedOf(ev, 'breach').length, 0);
  assert.deepEqual(s.memo.enemy.breach.on.player, []);
});

test('the Breach: when two passes in a row end the fight as a turn ends, a piece that stood through that turn wins first', () => {
  // Every mover frozen between two of the other side's pieces (the Gatling Crank at four): each side may only pass.
  const s = setup([['runner', 0, 3], ['captain', 6, 0], ['mine', 0, 7], ['mine', 2, 7], ['banner', 7, 7]],
    [['major', 1, 7], ['mine', 5, 0], ['mine', 7, 0], ['mine', 0, 2], ['mine', 0, 4], ['banner', 0, 0]],
    { breach: 1 }, { preset: 'battle', mods: { player: { pinningFire: 4 }, enemy: { pinningFire: 4 } } });
  assert.ok(Engine.legalMoves(s, 'player').every(m => m.pass));
  Engine.applyMove(s, { pass: true });
  assert.equal(s.phase, 'battle');
  Engine.applyMove(s, { pass: true });
  assert.deepEqual([s.winner, s.reason], ['player', 'breach']);
  // Without the Breach the same passes are scored by strength.
  const t = setup([['runner', 0, 3], ['captain', 6, 0], ['mine', 0, 7], ['mine', 2, 7], ['banner', 7, 7]],
    [['major', 1, 7], ['mine', 5, 0], ['mine', 7, 0], ['mine', 0, 2], ['mine', 0, 4], ['banner', 0, 0]],
    {}, { preset: 'battle', mods: { player: { pinningFire: 4 }, enemy: { pinningFire: 4 } } });
  Engine.applyMove(t, { pass: true });
  Engine.applyMove(t, { pass: true });
  assert.equal(t.reason, 'turns');
});

test('the Breach reads squares and owners, never a kind: the same words and the same win whatever the piece is', () => {
  const words = [];
  for (const kind of ['captain', 'runner', 'assassin']) for (const shown of [false, true]) {
    const s = setup([[kind, 1, 2, { revealed: shown, seen: shown ? 'fight' : null }], ['runner', 5, 0], ['banner', 5, 5]], BREACH.enemy, { breach: 1 });
    const a = firedOf(mv(s, 'p0', 0, 2), 'breach');
    const b = firedOf(mv(s, 'e0', 3, 5), 'breach');
    words.push(JSON.stringify([a, b, s.winner, s.reason]));
  }
  assert.equal(new Set(words).size, 1);
  // Every word the Breach says is said to both sides.
  for (const e of JSON.parse(words[0]).slice(0, 2).flat()) assert.equal(e.seen, 'all');
});

/* ---------- The Rout ---------- */

// Skirmish: your 5 movers (line 1), their 3 (line 1).
const ROUT = {
  player: [['warlord', 3, 0], ['captain', 3, 5], ['runner', 5, 0], ['runner', 5, 1], ['sapper', 5, 2], ['banner', 5, 5]],
  enemy: [['major', 2, 0], ['runner', 2, 5], ['sapper', 0, 2], ['banner', 0, 5]],
};

test('the Rout: each side\'s line is said at the start, from the movers it set up; one fall from it is said; at it, the other side wins', () => {
  const s = setup(ROUT.player, ROUT.enemy, { rout: 1 });
  const line = s.notes.find(n => n.rule === 'rout' && n.kind === 'routLine');
  assert.ok(line, 'the lines are said as the fight starts');
  assert.deepEqual([line.data.n, line.data.t], [{ player: 5, enemy: 3 }, { player: 1, enemy: 1 }]);
  assert.equal(line.seen, 'all');
  assert.match(C.firedText(line, 'player'), /Yours breaks at 1 left, theirs at 1/);
  let ev = mv(s, 'p0', 2, 0);
  const near = firedOf(ev, 'rout', 'routNear');
  assert.deepEqual([near.length, near[0].data.side, near[0].data.n], [1, 'enemy', 2]);
  assert.match(C.firedText(near[0], 'player'), /one more fall and their army breaks/);
  mv(s, 'e2', 0, 3);
  ev = mv(s, 'p1', 2, 5);
  assert.deepEqual([s.phase, s.winner, s.reason], ['over', 'player', 'rout']);
  const w = firedOf(ev, 'rout', 'routWin');
  assert.deepEqual([w.length, w[0].data.side, w[0].data.left.enemy], [1, 'enemy', 1]);
  assert.match(C.firedText(w[0], 'player'), /their army breaks/);
  assert.deepEqual(s.memo.enemy.rout.n, { player: 5, enemy: 3 }, 'the set-up count never moves');
});

test('the Rout: the line is a third of the movers set up, rounded down, at least 1; it never breaks a side before a fall', () => {
  assert.deepEqual([0, 1, 2, 3, 5, 6, 8, 9, 13, 20].map(Engine.routLine), [1, 1, 1, 1, 1, 2, 2, 3, 4, 6]);
  // One mover set up: its line is 1, and it stands at 1 without breaking.
  const s = setup([['captain', 3, 0], ['runner', 5, 0], ['banner', 5, 5]], [['major', 1, 3], ['banner', 0, 5]], { rout: 1 });
  assert.deepEqual([s.memo.enemy.rout.n.enemy, s.memo.enemy.rout.t.enemy], [1, 1]);
  mv(s, 'p1', 4, 0);
  assert.equal(s.phase, 'battle');
  mv(s, 'e0', 1, 2);
  assert.equal(s.phase, 'battle');
});

test('the Rout: no movers left is still the classic win (asked first)', () => {
  const s = setup([['captain', 3, 0], ['runner', 5, 0], ['banner', 5, 5]], [['major', 2, 0], ['banner', 0, 5]], { rout: 1 });
  mv(s, 'p0', 2, 0);
  assert.deepEqual([s.winner, s.reason], ['player', 'movers']);
});

test('the Rout: a raising counts again but never moves the line (the Order cannot loop it)', () => {
  const s = setup(ROUT.player, ROUT.enemy, { rout: 1 });
  mv(s, 'p0', 2, 0);                       // their major falls: 2 left, one from the line
  assert.equal(Engine.routCount(s, 'enemy'), 2);
  assert.equal(s.memo.enemy.rout.near.enemy, true);
  // It stands up again (as the Order raises a fallen piece), beside your 7.
  assert.ok(Engine.enterPiece(s, 'enemy', 'e0', { at: [1, 0] }));
  assert.equal(Engine.routCount(s, 'enemy'), 3, 'the raised piece counts again');
  assert.equal(Engine.routCount(s, 'enemy'), trueMovers(s, 'enemy'));
  let ev = mv(s, 'e2', 0, 3);
  assert.equal(s.memo.enemy.rout.near.enemy, false, 'back past one-from: it may be said again');
  assert.equal(firedOf(ev, 'rout', 'routLine').length, 0, 'the line is not said again');
  ev = mv(s, 'p1', 2, 5);                  // their runner falls: one from the line again, said again
  assert.equal(firedOf(ev, 'rout', 'routNear').length, 1);
  mv(s, 'e2', 0, 4);
  mv(s, 'p0', 1, 0);                       // the raised major falls again: 1 of the 3 they set up
  assert.deepEqual([s.winner, s.reason], ['player', 'rout']);
  assert.deepEqual(s.memo.enemy.rout.n, { player: 5, enemy: 3 }, 'the set-up count never moved');
  // A plain raising (Engine.raiseOne) counts the same way.
  const t = setup(ROUT.player, ROUT.enemy, { rout: 1 });
  mv(t, 'p0', 2, 0);
  assert.ok(Engine.raiseOne(t, 'enemy', 'e0'));
  assert.equal(Engine.routCount(t, 'enemy'), 3);
});

test('the Rout: the pieces waiting in a kennel count until they come out (a trap among them stops counting as it comes)', () => {
  const s = setup(ROUT.player, ROUT.enemy, { rout: 1 }, { mods: { enemy: { kennel: [{ type: 'runner' }, { type: 'mine' }] } } });
  assert.deepEqual(s.memo.enemy.rout.n, { player: 5, enemy: 5 }, '3 on the board and 2 waiting');
  assert.equal(s.memo.enemy.rout.t.enemy, 1);
  // The horrors' kennel is public by number: your view counts it the same.
  assert.equal(Engine.routCount(Engine.viewFor(s, 'player'), 'enemy'), 5);
  mv(s, 'p0', 2, 0);                       // a fall: the runner comes out
  assert.ok(Engine.byId(s, 'ek0') && Engine.byId(s, 'ek0').alive);
  assert.equal(Engine.routCount(s, 'enemy'), 4);
  assert.equal(Engine.routCount(s, 'enemy'), trueMovers(s, 'enemy'));
  mv(s, 'e2', 1, 2);
  const ev = mv(s, 'p1', 2, 5);            // a fall: the trap comes out, and stops counting
  assert.equal(Engine.routCount(s, 'enemy'), 2);
  assert.equal(firedOf(ev, 'rout', 'routNear').length, 1);
  assert.equal(s.phase, 'battle');
});

test('the Rout: both sides alike (your army breaks the same way)', () => {
  // The mirror of the first Rout fight: the horrors move first.
  const flip = list => list.map(([t, r, c]) => [t, 5 - r, c]);
  const s = setup(flip(ROUT.enemy), flip(ROUT.player), { rout: 1 }, { turn: 'enemy' });
  mv(s, 'e0', 3, 0);
  mv(s, 'p2', 5, 3);
  mv(s, 'e1', 3, 5);
  assert.deepEqual([s.winner, s.reason], ['enemy', 'rout']);
  assert.match(C.endReason('rout', 'enemy'), /Your army/);
});

test('the Rout: one stroke that breaks both: the side whose move struck wins; a rule\'s doing with no side acting is a draw', () => {
  const both = () => {
    const s = setup([['captain', 3, 0], ['runner', 5, 0], ['runner', 5, 1], ['banner', 5, 5]], [['captain', 2, 0], ['runner', 0, 0], ['runner', 0, 1], ['banner', 0, 5]], { rout: 1 });
    kill(s, 'p1'); kill(s, 'e1');          // each at 2 of 3: one from its line
    return s;
  };
  let s = both();
  let ev = mv(s, 'p0', 2, 0);              // the two captains meet: both fall, both break
  assert.equal(ev.attack.result, 'both');
  assert.deepEqual([s.winner, s.reason], ['player', 'rout']);
  const w = firedOf(ev, 'rout', 'routWin')[0];
  assert.deepEqual([w.data.side, w.data.winner], ['both', 'player']);
  assert.match(C.firedText(w, 'player'), /Your stroke broke them/);
  s = both();
  s.turn = 'enemy';
  mv(s, 'e0', 3, 0);
  assert.deepEqual([s.winner, s.reason], ['enemy', 'rout']);
  s = both();
  kill(s, 'p0'); kill(s, 'e0');
  assert.equal(Engine.endChecks(s, null, 'player'), true);
  assert.deepEqual([s.winner, s.reason], ['draw', 'rout']);
  assert.match(C.endReason('rout', 'draw'), /Both armies/);
});

/* ---------- Honesty ---------- */

test('honesty: the Rout\'s count is the public count, the same on the state and on both views, and the true count of movers', () => {
  let plies = 0;
  for (const board of ['skirmish', 'd2b', 'd5a']) for (const seed of [3, 9]) {
    const s = M.makeFight(Engine, { board, seed, combat: { rout: 1, breach: 1, coord: 1, exploit: 1, support: 1 } });
    const rng = Engine.makeRng(seed);
    while (s.phase === 'battle' && plies++ < 4000) {
      for (const side of ['player', 'enemy']) {
        const n = Engine.routCount(s, side);
        assert.equal(n, trueMovers(s, side));
        assert.equal(Engine.routCount(Engine.viewFor(s, 'player'), side), n);
        assert.equal(Engine.routCount(Engine.viewFor(s, 'enemy'), side), n);
      }
      if (!M.step(Engine, s, rng)) break;
    }
  }
});

test('honesty: every word of the objectives is said to both sides, names only pieces on public squares, and carries no kind', () => {
  const KEYS = { breachLine: [], breach: ['side', 'r', 'c'], breachWin: ['side'], routLine: ['n', 't'], routNear: ['side', 'n', 't'], routWin: ['side', 'winner', 'left', 't'] };
  const seen = new Set();
  for (const board of ['skirmish', 'battle', 'd1a', 'd4c']) for (const seed of [2, 5, 8, 13]) {
    const s = M.makeFight(Engine, { board, seed, combat: { breach: 1, rout: 1, coord: 1, support: 1 } });
    const rng = Engine.makeRng(seed + 1);
    for (let i = 0; i < 600 && s.phase === 'battle'; i++) {
      const ev = M.step(Engine, s, rng);
      if (!ev) break;
      for (const e of ev.fired.filter(x => x.rule === 'breach' || x.rule === 'rout')) {
        assert.equal(e.seen, 'all');
        const k = e.data.kind;
        assert.ok(KEYS[k], 'a known word: ' + k);
        assert.deepEqual(Object.keys(e.data).filter(x => x !== 'kind').sort(), KEYS[k].slice().sort(), k);
        assert.ok(!JSON.stringify(e.data).match(/warlord|captain|colonel|major|sapper|runner|seer|assassin|martyr|mine|banner/), 'no kind in ' + JSON.stringify(e));
        for (const id of e.ids) { const p = Engine.byId(s, id); assert.ok(p && p.r === Engine.backRow(s, Engine.opponent(p.owner)), 'a piece on the back row'); }
        seen.add(k);
      }
    }
  }
  for (const k of ['breach', 'routNear']) assert.ok(seen.has(k), 'the seeded fights say ' + k);
});

test('honesty: the objectives\' state is public: both views carry it as the state has it, and it names no kind', () => {
  const s = setup(BREACH.player, BREACH.enemy, { breach: 1, rout: 1 });
  mv(s, 'p0', 0, 2);
  for (const side of ['player', 'enemy']) {
    const v = Engine.viewFor(s, side);
    assert.deepEqual(v.memo.enemy.breach, s.memo.enemy.breach);
    assert.deepEqual(v.memo.enemy.rout, s.memo.enemy.rout);
    assert.equal(v.mods.player.breach && v.mods.enemy.breach && v.mods.player.rout && v.mods.enemy.rout, 1, 'both sides hold both, in both views');
  }
  assert.ok(!JSON.stringify(s.memo.enemy).match(/warlord|captain|major|sapper|runner|banner/));
  // The back rows the Breach is about are each side's last deployment row: public geometry.
  assert.deepEqual([Engine.breachRow(s, 'player'), Engine.breachRow(s, 'enemy')], [0, s.rows - 1]);
});

/* ---------- Seeded fights with the objectives ---------- */

test('seeded whole fights with the objectives on end, some by the Breach or the Rout, with every reason a known one', () => {
  const reasons = {};
  for (const board of ['skirmish', 'battle', 'd1a', 'd3b', 'd6c']) for (const seed of [4, 6, 10, 12]) for (const combat of [{ breach: 1 }, { rout: 1 }, { breach: 1, rout: 1, coord: 1, exploit: 1, support: 1, pressure: 1 }]) {
    const r = M.play(Engine, { board, seed, combat });
    reasons[r.reason || r.phase] = (reasons[r.reason || r.phase] || 0) + 1;
  }
  for (const k of Object.keys(reasons)) assert.ok(['banner', 'movers', 'stuck', 'turns', 'breach', 'rout', 'battle'].indexOf(k) >= 0, k);
  assert.ok(reasons.breach > 0, JSON.stringify(reasons));
  assert.ok(reasons.rout > 0, JSON.stringify(reasons));
});

/* ---------- Saves ---------- */

test('saves: a game with the objectives reloaded from JSON at any point plays on identically, their state included', () => {
  for (const [board, seed] of [['skirmish', 21], ['d3b', 22]]) {
    const g = M.makeFight(Engine, { board, seed, combat: { breach: 1, rout: 1, coord: 1, exploit: 1, support: 1, pressure: 1 } });
    const rng = Engine.makeRng(seed);
    for (let ply = 0; ply < 200 && g.phase === 'battle'; ply++) {
      const copy = JSON.parse(JSON.stringify(g));
      const moves = Engine.legalMoves(g, g.turn);
      const side = g.turn;
      if (!moves.length) {
        if (!Engine.canAction(g, side, 'endTurn')) break;
        Engine.useAction(g, side, 'endTurn', null);
        Engine.useAction(copy, side, 'endTurn', null);
      } else {
        const att = moves.filter(m => m.attack), pool = att.length && rng() < 0.6 ? att : moves;
        const m = pool[Math.floor(rng() * pool.length)];
        const move = m.pass ? { pass: true } : m;
        Engine.applyMove(g, move);
        Engine.applyMove(copy, JSON.parse(JSON.stringify(move)));
      }
      assert.equal(JSON.stringify(copy), JSON.stringify(g), `${board} ply ${ply}`);
    }
  }
});

/* ---------- Dealing (js/run.js objectiveOf) ---------- */

test('dealing: never for a master; about two fights in three have none, the rest the Breach or the Rout evenly; the same seed, the same objective', () => {
  const N = 6000, count = { fight: {}, elite: {} };
  for (let i = 0; i < N; i++) {
    const seed = Engine.hashOf(i, 'victory test');
    assert.equal(Run.objectiveOf('boss', seed), null);
    for (const k of ['fight', 'elite']) {
      const o = Run.objectiveOf(k, seed);
      assert.equal(Run.objectiveOf(k, seed), o, 'deterministic');
      count[k][o] = (count[k][o] || 0) + 1;
    }
  }
  for (const k of ['fight', 'elite']) {
    const none = count[k].null / N, breach = count[k].breach / N, rout = count[k].rout / N;
    assert.ok(none > 0.63 && none < 0.70, k + ' none ' + none);
    assert.ok(breach > 0.14 && breach < 0.19, k + ' breach ' + breach);
    assert.ok(rout > 0.14 && rout < 0.19, k + ' rout ' + rout);
  }
  assert.deepEqual(Run.OBJECTIVES, ['breach', 'rout']);
});

test('dealing: setupFight stores the encounter\'s objective (never a master\'s) and draws no die of the run\'s for it', () => {
  const kinds = { fight: new Set(), elite: new Set(), boss: new Set() };
  for (let seed = 1; seed <= 40; seed++) for (const kind of ['fight', 'elite', 'boss']) {
    const run = Run.newRun({ seed, start: 'grandarmy' });
    const k = kind;
    const enc = Engine.hashOf(run.rngState0 ?? run.rngState, 'encounter', run.act, 'n1', k);
    const before = JSON.stringify(run);
    // The same fight set up three times: as dealt, and with the objective forced to none and to each one (the hash
    // under the objective's label alone changed). The run's dice end the same every time.
    const outs = [];
    for (const force of [null, 0, 4, 5]) {
      const r = JSON.parse(before);
      const orig = Engine.hashOf;
      if (force != null) Engine.hashOf = function () { return arguments[1] === 'objective' ? force : orig.apply(this, arguments); };
      try { Run.setupFight(r, { id: 'n1', kind }); } finally { Engine.hashOf = orig; }
      const f = r.fight;
      outs.push({ rng: r.rngState, objective: f.objective, rest: JSON.stringify(Object.assign({}, f, { objective: null })) });
    }
    assert.equal(outs[0].objective, Run.objectiveOf(k, enc), 'the encounter\'s own hash');
    kinds[kind].add(outs[0].objective);
    for (const o of outs) {
      assert.equal(o.rng, outs[0].rng, 'no die of the run\'s drawn for it');
      assert.equal(o.rest, outs[0].rest, 'nothing else about the fight changes');
    }
    if (kind === 'boss') for (const o of outs) assert.equal(o.objective, null, 'never a master\'s');
    else assert.deepEqual(outs.slice(1).map(o => o.objective), [null, 'breach', 'rout']);
  }
  assert.deepEqual([...kinds.boss], [null]);
  assert.ok(kinds.fight.size >= 2 && kinds.elite.size >= 2);
});

test('dealing: the fight\'s game holds its objective on both sides (only when run.combat is not set), and a saved run keeps it', () => {
  let run = null;
  for (let seed = 1; seed < 200 && !run; seed++) {
    const r = Run.newRun({ seed, start: 'grandarmy' });
    Run.setupFight(r, { id: 'lab', kind: 'fight' });
    if (r.fight.objective) run = r;
  }
  assert.ok(run, 'a fight with an objective');
  const id = run.fight.objective;
  const combat = Run.combatOf(run, run.fight);
  assert.equal(combat[id], 1);
  for (const k of Run.COMBAT_RULES) assert.equal(combat[k], 1);
  // run.combat (tests and bots) names the rules exactly: no objective unless named.
  assert.equal(Run.combatOf(Object.assign({}, run, { combat: {} }), run.fight)[id], undefined);
  assert.equal(Run.combatOf(Object.assign({}, run, { combat: { rout: 1 } }), run.fight).rout, 1);
  // A saved run keeps its objective.
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.equal(back.fight.objective, id);
  assert.ok(Run.lockLineup(run), Run.lockWhy(run) || '');
  const g = run.fight.game;
  assert.equal(g.mods.player[id], 1);
  assert.equal(g.mods.enemy[id], 1);
  const other = id === 'breach' ? 'rout' : 'breach';
  assert.ok(!g.mods.player[other] && !g.mods.enemy[other]);
});

test('content: the objectives have names, rules-first tips, an icon, and words for every kind they say and every end', () => {
  for (const id of ['breach', 'rout']) {
    assert.ok(C.RULE_NAMES[id] && C.RULE_TIPS[id] && C.RULE_ICON[id], id);
    assert.ok(C.RULE_TIPS[id].startsWith(C.RULE_NAMES[id] + ': an objective.'), id);
  }
  const say = (rule, data) => [C.firedText({ rule, side: 'enemy', ids: [], data, seen: 'all' }, 'player'), C.firedText({ rule, side: 'player', ids: [], data, seen: 'all' }, 'enemy')];
  const lines = [].concat(
    say('breach', { kind: 'breachLine' }), say('breach', { kind: 'breach', side: 'player', r: 0, c: 1 }), say('breach', { kind: 'breachWin', side: 'enemy' }),
    say('rout', { kind: 'routLine', n: { player: 9, enemy: 6 }, t: { player: 3, enemy: 2 } }), say('rout', { kind: 'routNear', side: 'enemy', n: 3, t: 2 }),
    say('rout', { kind: 'routWin', side: 'player', winner: 'enemy' }), say('rout', { kind: 'routWin', side: 'both', winner: 'draw' }));
  for (const l of lines) assert.ok(typeof l === 'string' && l.length > 10 && !/undefined|NaN/.test(l), l);
  assert.match(lines[6], /Yours breaks at 3 left, theirs at 2/);
  assert.match(lines[7], /Yours breaks at 2 left, theirs at 3/);
  for (const w of ['player', 'enemy']) for (const r of ['breach', 'rout']) assert.ok(C.endReason(r, w));
  assert.equal(C.endReason('banner', 'player'), null, 'the classic reasons stay the screen\'s own');
});

/* ---------- A board cut in two ---------- */

// The Floor VI board d6a with the Drowning Vault's two floods (rows 0, 1, 5 and 6 water): its own water then cuts the
// middle rows into two pockets, left (cols 0-2) and right (cols 4-6). Pieces as [type, r, c, extra] for each side.
function splitBoard(player, enemy, combat) {
  const B = Engine.BOARDS.d6a;
  const s = Engine.createGame(Object.assign({ presetId: null }, B, { armies: { player: {}, enemy: {} }, combat: combat || {}, seed: 5 }));
  s.pieces = [];
  player.forEach(([type, r, c, x], i) => s.pieces.push(Object.assign(piece('p' + i, 'player', type, r, c), x || {})));
  enemy.forEach(([type, r, c, x], i) => s.pieces.push(Object.assign(piece('e' + i, 'enemy', type, r, c), x || {})));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.notes = Engine.startBattle(s);
  for (const r of [0, 1, 5, 6]) for (let c = 0; c < s.cols; c++) s.lakeGrid[r * s.cols + c] = 1;
  return s;
}
// Plays seeded legal moves (End turn when the turn's second action has none) until the fight ends or `plies` run out.
function playOn(s, seed, plies) {
  const rng = Engine.makeRng(seed);
  for (let n = 0; n < plies && s.phase === 'battle'; n++) {
    const moves = Engine.legalMoves(s, s.turn).filter(m => !m.pass);
    if (!moves.length) { if (Engine.canAction(s, s.turn, 'endTurn')) Engine.useAction(s, s.turn, 'endTurn', null); else Engine.applyMove(s, { pass: true }); continue; }
    Engine.applyMove(s, moves[Math.floor(rng() * moves.length)]);
  }
}

test('apart: a board the water has cut in two, each army in its own pocket, ends after twelve rounds, scored as two passes are', () => {
  for (const combat of [{}, { coord: 1, exploit: 1, support: 1, pressure: 1 }]) {
    // Your 4 and 2 with your Volume in the left pocket; their 4 with theirs in the right. They are stronger by share.
    const s = splitBoard([['major', 2, 0], ['sapper', 3, 1], ['banner', 4, 0]], [['major', 2, 6], ['banner', 4, 6]], combat);
    Engine.byId(s, 'p1').alive = false;   // your 2 fell before the floods: your share is the smaller
    assert.equal(Engine.apartNow(s), true, 'no piece of either side can reach the other');
    playOn(s, 3, 200);
    assert.equal(s.phase, 'over', JSON.stringify(combat) + ': the fight ends');
    assert.equal(s.reason, 'apart');
    assert.equal(s.winner, 'enemy', 'the larger share of strength still standing wins');
    assert.ok(s.turnCount >= Engine.APART_ROUNDS && s.turnCount <= Engine.APART_ROUNDS + 2, 'after twelve rounds: ' + s.turnCount);
  }
  // Equal shares: a draw, as two passes give.
  const d = splitBoard([['major', 2, 0], ['banner', 4, 0]], [['major', 2, 6], ['banner', 4, 6]]);
  playOn(d, 4, 200);
  assert.deepEqual([d.reason, d.winner], ['apart', 'draw']);
  // The words: the end card says why.
  assert.ok(C.RULE_TIPS && Engine.APART_ROUNDS === 12);
});

test('apart: never while any mover can still meet the other side, by any way it moves; a change that lets them meet starts the count over', () => {
  // Both armies in one pocket: they can meet.
  assert.equal(Engine.apartNow(splitBoard([['major', 2, 0], ['banner', 4, 0]], [['major', 2, 2], ['banner', 4, 6]])), false);
  // A piece with Gills walks through the water; a side whose pieces tunnel passes under one square of it.
  assert.equal(Engine.apartNow(splitBoard([['major', 2, 0, { quirks: ['gills'] }], ['banner', 4, 0]], [['major', 2, 6], ['banner', 4, 6]])), false, 'gills');
  // (On d6a every square of water between the pockets is an Eye or two deep, which no tunnel passes: with the Eye at
  // (2,3) gone, a tunnel goes under it.)
  const t = splitBoard([['major', 2, 2], ['banner', 4, 0]], [['major', 2, 6], ['banner', 4, 6]]);
  t.mods.player.tunnel = true;
  assert.equal(Engine.apartNow(t), true, 'no tunnel under an Eye');
  t.eyes = t.eyes.filter(([r, c]) => !(r === 2 && c === 3));
  assert.equal(Engine.apartNow(t), false, 'a tunnel under (2,3)');
  // Only traps and the Volume on one side: nothing of theirs can meet them, and their mover cannot cross: apart.
  assert.equal(Engine.apartNow(splitBoard([['mine', 2, 0], ['banner', 4, 0]], [['major', 2, 6], ['banner', 4, 6]])), true);
  // A whole board (no floods) is never apart.
  const B = Engine.BOARDS.d6a;
  const whole = Engine.createGame(Object.assign({ presetId: null }, B, { armies: { player: { major: 1, banner: 1 }, enemy: { major: 1, banner: 1 } }, seed: 5 }));
  whole.pieces = [piece('p0', 'player', 'major', 5, 0), piece('p1', 'player', 'banner', 6, 0), piece('e0', 'enemy', 'major', 1, 6), piece('e1', 'enemy', 'banner', 0, 6)];
  Engine.startBattle(whole);
  assert.equal(Engine.apartNow(whole), false);
  // The count starts when the sides are cut off, and starts over when the ground lets them meet.
  const s = splitBoard([['major', 2, 0], ['banner', 4, 0]], [['major', 2, 6], ['banner', 4, 6]]);
  playOn(s, 9, 6);
  assert.ok(s.apartAt != null, 'counting');
  s.lakeGrid[2 * s.cols + 3] = 0;   // (2,3) opens: the pockets join
  playOn(s, 9, 2);
  assert.equal(s.apartAt, undefined, 'the count is gone while they can meet');
  s.lakeGrid[2 * s.cols + 3] = 1;
  const t0 = s.turnCount;
  playOn(s, 9, 200);
  assert.equal(s.reason, 'apart');
  assert.ok(s.turnCount - t0 >= Engine.APART_ROUNDS, 'twelve rounds from the start over');
});
