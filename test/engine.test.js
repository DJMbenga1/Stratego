'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Deduce = require('../js/deduce.js');
const AI = require('../js/ai.js');

// Build a battle-phase game from a compact layout description.
function setup(player, enemy, preset = 'skirmish') {
  const s = Engine.createGame(preset);
  s.pieces = [];
  let i = 0;
  for (const [type, r, c] of player) s.pieces.push(piece('p' + i++, 'player', type, r, c));
  i = 0;
  for (const [type, r, c] of enemy) s.pieces.push(piece('e' + i++, 'enemy', type, r, c));
  s.phase = 'battle';
  return s;
}
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, moved: false, movedFar: false, lastFrom: null };
}

test('combat rules', () => {
  const C = Engine.combat;
  assert.equal(C('captain', 'sapper'), 'attacker');
  assert.equal(C('sapper', 'captain'), 'defender');
  assert.equal(C('runner', 'runner'), 'both');
  assert.equal(C('assassin', 'warlord'), 'attacker');
  assert.equal(C('warlord', 'assassin'), 'attacker');
  assert.equal(C('captain', 'mine'), 'defender');
  assert.equal(C('warlord', 'mine'), 'defender');
  assert.equal(C('sapper', 'mine'), 'attacker');
  assert.equal(C('assassin', 'banner'), 'capture');
});

test('runners move in lines, stop at pieces and lakes; others step once', () => {
  const s = setup([['runner', 5, 1], ['captain', 5, 0], ['banner', 5, 5]], [['sapper', 0, 1], ['banner', 0, 5]]);
  const r = Engine.movesFor(s, s.pieces[0]);
  // Column 1 is blocked by the lake at row 3; up the column it can reach row 4 only.
  assert.deepEqual(r.filter(m => m.c === 1).map(m => m.r).sort(), [4]);
  // Along row 5 to the right it can go to c=2,3,4 then hits its own banner.
  assert.deepEqual(r.filter(m => m.r === 5).map(m => m.c).sort(), [2, 3, 4]);
  const cap = Engine.movesFor(s, s.pieces[1]);
  assert.deepEqual(cap.map(m => [m.r, m.c]), [[4, 0]]);
  // Statics never move.
  assert.equal(Engine.movesFor(s, s.pieces[2]).length, 0);
});

test('runner can attack at the end of a run and is marked movedFar', () => {
  const s = setup([['runner', 5, 0], ['banner', 5, 5]], [['captain', 1, 0], ['banner', 0, 5], ['sapper', 0, 3]]);
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 1, c: 0 });
  assert.equal(ev.far, true);
  assert.equal(ev.attack.result, 'defender');
  const runner = Engine.byId(s, 'p0'), cap = Engine.byId(s, 'e0');
  assert.equal(runner.alive, false);
  assert.equal(cap.revealed, true);
  assert.equal(runner.movedFar, true);
});

test('sapper clears a mine, others die on it', () => {
  const s = setup([['captain', 2, 0], ['sapper', 2, 2], ['banner', 5, 5]],
    [['mine', 1, 0], ['mine', 1, 2], ['banner', 0, 5], ['runner', 0, 0]]);
  Engine.applyMove(s, { pieceId: 'p0', r: 1, c: 0 });
  assert.equal(Engine.byId(s, 'p0').alive, false);
  assert.equal(Engine.byId(s, 'e0').alive, true);
  s.turn = 'player';
  Engine.applyMove(s, { pieceId: 'p1', r: 1, c: 2 });
  assert.equal(Engine.byId(s, 'e1').alive, false);
  assert.deepEqual([Engine.byId(s, 'p1').r, Engine.byId(s, 'p1').c], [1, 2]);
});

test('capturing the banner wins', () => {
  const s = setup([['assassin', 1, 5], ['banner', 5, 5]], [['banner', 0, 5], ['runner', 0, 0]]);
  Engine.applyMove(s, { pieceId: 'p0', r: 0, c: 5 });
  assert.equal(s.winner, 'player');
  assert.equal(s.reason, 'banner');
});

test('wiping out the enemy movers wins', () => {
  const s = setup([['captain', 1, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5], ['mine', 0, 4]]);
  Engine.applyMove(s, { pieceId: 'p0', r: 0, c: 0 });
  assert.equal(s.winner, 'player');
  assert.equal(s.reason, 'movers');
});

test('illegal moves are rejected', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  assert.throws(() => Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 0 }));
  assert.throws(() => Engine.applyMove(s, { pieceId: 'e0', r: 1, c: 0 }));
});

test('views hide unrevealed opponent types', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  Engine.byId(s, 'p0').revealed = true;
  const v = Engine.viewFor(s, 'enemy');
  assert.equal(v.pieces.find(p => p.id === 'p0').type, 'captain');
  assert.equal(v.pieces.find(p => p.id === 'p1').type, null);
  assert.equal(v.pieces.find(p => p.id === 'e0').type, 'sapper');
  // The view is a copy: changing it can't touch the real state.
  v.pieces[0].r = 3;
  assert.equal(Engine.byId(s, 'p0').r, 5);
});

test('deduction: unmoved pieces share the composition evenly', () => {
  const army = Engine.PRESETS.skirmish.army;
  const pieces = Object.entries(army).flatMap(([t, n]) => Array.from({ length: n }, () => t))
    .map((t, i) => ({ id: 'x' + i, alive: true, revealed: false, type: null, moved: false, movedFar: false }));
  const d = Deduce.deduce(pieces, army);
  assert.equal(d.pieces.x0.cands.length, 7);
  assert.ok(Math.abs(d.pieces.x0.probs.runner - 2 / 8) < 1e-9);
  assert.ok(Math.abs(d.pieces.x0.probs.banner - 1 / 8) < 1e-9);
});

test('deduction: movement and reveals cross off types', () => {
  const army = Engine.PRESETS.skirmish.army; // 8 pieces: 6 movers + mine + banner
  const ids = [0, 1, 2, 3, 4, 5, 6, 7];
  const pieces = ids.map(i => ({ id: 'x' + i, alive: true, revealed: false, type: null, moved: false, movedFar: false }));
  pieces[0].moved = true; pieces[0].movedFar = true;          // a runner
  pieces[1].moved = true;                                     // a mover
  pieces[2].revealed = true; pieces[2].type = 'warlord';      // known warlord
  let d = Deduce.deduce(pieces, army);
  assert.deepEqual(d.pieces.x0.cands, ['runner']);
  assert.ok(!d.pieces.x1.cands.includes('mine') && !d.pieces.x1.cands.includes('banner'));
  assert.ok(!d.pieces.x1.cands.includes('warlord'));
  assert.ok(!d.pieces.x3.cands.includes('warlord'));
  // Probabilities in each piece sum to 1.
  for (const id of ['x1', 'x3']) {
    const sum = Object.values(d.pieces[id].probs).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
  }
  // Once six pieces have moved, the two that never moved must be the Mine and the Banner.
  for (const i of [3, 4, 5]) pieces[i].moved = true;
  d = Deduce.deduce(pieces, army);
  assert.deepEqual(d.pieces.x6.cands.sort(), ['banner', 'mine']);
  assert.ok(Math.abs(d.pieces.x6.probs.banner - 0.5) < 1e-9);
  assert.ok(d.pieces.x5.cands.every(t => Engine.INFO[t].mover));
});

test('deduction matches brute-force enumeration', () => {
  const army = Engine.PRESETS.battle.army; // 12 pieces
  const rng = Engine.makeRng(7);
  const bag = Object.entries(army).flatMap(([t, n]) => Array.from({ length: n }, () => t));
  for (let trial = 0; trial < 20; trial++) {
    // Shuffle a true assignment, then expose random facts consistent with it.
    const truth = bag.slice().sort(() => rng() - 0.5);
    const pieces = truth.map((t, i) => {
      const mover = Engine.INFO[t].mover;
      const p = { id: 'x' + i, alive: true, revealed: false, type: null, moved: false, movedFar: false };
      if (rng() < 0.2) { p.revealed = true; p.type = t; if (rng() < 0.5) p.alive = false; }
      else if (mover && rng() < 0.4) { p.moved = true; if (t === 'runner' && rng() < 0.5) p.movedFar = true; }
      return p;
    });
    const fast = Deduce.deduce(pieces, army);
    const slow = bruteForce(pieces, army);
    for (const id in slow) {
      for (const t of Engine.TYPES) {
        const a = fast.pieces[id].probs[t] || 0, b = slow[id][t] || 0;
        assert.ok(Math.abs(a - b) < 1e-9, `trial ${trial} ${id} ${t}: ${a} vs ${b}`);
      }
    }
  }
});

function bruteForce(pieces, army) {
  const remaining = Object.assign({}, army);
  for (const p of pieces) if (p.revealed) remaining[p.type]--;
  const hidden = pieces.filter(p => p.alive && !p.revealed);
  const counts = {}; let total = 0;
  for (const p of hidden) counts[p.id] = {};
  (function rec(i) {
    if (i === hidden.length) {
      total++;
      for (const p of hidden) counts[p.id][p._t] = (counts[p.id][p._t] || 0) + 1;
      return;
    }
    const p = hidden[i];
    for (const t of Engine.TYPES) {
      if (!remaining[t]) continue;
      if (p.moved && !Engine.INFO[t].mover) continue;
      if (p.movedFar && t !== 'runner') continue;
      remaining[t]--; p._t = t; rec(i + 1); remaining[t]++;
    }
  })(0);
  const out = {};
  for (const p of hidden) { out[p.id] = {}; for (const t in counts[p.id]) out[p.id][t] = counts[p.id][t] / total; delete p._t; }
  return out;
}

test('AI setups are always legal', () => {
  const rng = Engine.makeRng(3);
  for (const preset of Object.keys(Engine.PRESETS)) {
    for (let i = 0; i < 50; i++) {
      const s = Engine.createGame(preset);
      Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
      Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng));
      const banner = s.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
      assert.equal(banner.r, 0);
      assert.equal(AI.bannerExposed(s, 'enemy'), false);
      assert.equal(AI.bannerExposed(s, 'player'), false);
      assert.deepEqual(AI.openLanes(s, 'enemy'), []);
      assert.deepEqual(AI.openLanes(s, 'player'), []);
    }
  }
});

test('AI takes a free banner and avoids a known mine', () => {
  const s = setup([['captain', 2, 0], ['banner', 5, 5], ['runner', 5, 0]],
    [['banner', 1, 0], ['sapper', 0, 3], ['mine', 0, 0]]);
  s.turn = 'enemy';
  // Enemy can't capture its own banner; flip roles: player to move, AI plays the player side.
  const v = Engine.viewFor(s, 'player');
  s.turn = 'player';
  v.turn = 'player';
  for (let i = 0; i < 20; i++) {
    const m = AI.chooseMove(v, { rng: Engine.makeRng(i + 1) });
    assert.deepEqual([m.pieceId, m.r, m.c], ['p0', 1, 0]);
  }

  const s2 = setup([['captain', 1, 0], ['banner', 5, 5]], [['mine', 0, 0], ['banner', 0, 5], ['sapper', 0, 3]]);
  Engine.byId(s2, 'e0').revealed = true;
  const v2 = Engine.viewFor(s2, 'player');
  for (let i = 0; i < 20; i++) {
    const m = AI.chooseMove(v2, { rng: Engine.makeRng(i + 1) });
    assert.ok(!(m.r === 0 && m.c === 0), 'walked into a known mine');
  }
});

test('AI vs AI fights always finish', () => {
  for (const preset of Object.keys(Engine.PRESETS)) {
    for (let g = 0; g < 30; g++) {
      const rng = Engine.makeRng(1000 + g);
      const s = Engine.createGame(preset);
      Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
      Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng));
      Engine.startBattle(s);
      let plies = 0;
      while (!s.winner) {
        const m = AI.chooseMove(Engine.viewFor(s, s.turn), { rng });
        Engine.applyMove(s, m);
        assert.ok(++plies <= s.maxTurns * 2 + 2, 'too many plies');
      }
      assert.ok(['player', 'enemy', 'draw'].includes(s.winner));
    }
  }
});
