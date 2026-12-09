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
  return { id, owner, type, r, c, alive: true, revealed: false, mask: null, moved: false, movedFar: false,
    lastFrom: null, quirks: [], gazes: 0, moveOnce: 0, kills: 0, unit: null };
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

test('AI vs AI keeps producing legal moves without a turn limit', () => {
  for (const preset of Object.keys(Engine.PRESETS)) {
    for (let g = 0; g < 30; g++) {
      const rng = Engine.makeRng(1000 + g);
      const s = Engine.createGame(preset);
      Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
      Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng));
      Engine.startBattle(s);
      let plies = 0;
      while (!s.winner && plies++ < 180) {
        const m = AI.chooseMove(Engine.viewFor(s, s.turn), { rng });
        assert.ok(Engine.legalMoves(s, s.turn).some(x => x.pass === m.pass && x.pieceId === m.pieceId && x.r === m.r && x.c === m.c));
        Engine.applyMove(s, m);
      }
      if (s.winner) assert.ok(['player', 'enemy', 'draw'].includes(s.winner));
    }
  }
});

/* ---------- Run-era mechanics ---------- */

test('martyrs take their killer with them', () => {
  const O = Engine.outcome;
  assert.equal(O('martyr', 'captain'), 'both');
  assert.equal(O('captain', 'martyr'), 'both');
  assert.equal(O('martyr', 'mine'), 'both');
  assert.equal(O('martyr', 'assassin'), 'both');      // equal rank
  assert.equal(O('martyr', 'banner'), 'capture');
});

test('relic and quirk combat rules', () => {
  const O = Engine.outcome, M = Engine.MOD_DEFAULTS;
  const mod = o => Object.assign({}, M, o);
  assert.equal(O('runner', 'runner', { attMods: mod({ tiesWin: true }) }), 'attacker');
  assert.equal(O('runner', 'runner', { defMods: mod({ tiesWin: true }) }), 'defender');
  assert.equal(O('runner', 'runner', { attMods: mod({ tiesWin: true }), defMods: mod({ tiesWin: true }) }), 'both');
  assert.equal(O('captain', 'captain', { attMods: mod({ captainTies: true }) }), 'attacker');
  assert.equal(O('assassin', 'captain', { attMods: mod({ assassinKillsCaptain: true }) }), 'attacker');
  assert.equal(O('sapper', 'mine', { defMods: mod({ wardsHold: true }) }), 'defender');
  assert.equal(O('assassin', 'banner', { defMods: mod({ tomeWarded: true }) }), 'defender');
  assert.equal(O('sapper', 'sapper', { attQuirks: ['steady'] }), 'attacker');
});

function deployGame(playerArmy, enemyArmy, mods) {
  const s = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, maxTurns: 40, lakes: Engine.BOARDS.small.lakes,
    armies: { player: playerArmy, enemy: enemyArmy }, mods });
  return s;
}

test('disguises: shown to the enemy as a false rank, broken by the truth', () => {
  const army = { warlord: 1, captain: 1, runner: 2, mine: 1, banner: 1 };
  const s = deployGame(army, army, { player: { masks: 1 } });
  const rng = Engine.makeRng(9);
  Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng));
  Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
  const runner = s.pieces.find(p => p.owner === 'player' && p.type === 'runner');
  const cap = s.pieces.find(p => p.owner === 'player' && p.type === 'captain');
  assert.equal(Engine.setMask(s, runner.id, 'dragon'), false);   // not in the army
  assert.equal(Engine.setMask(s, runner.id, 'runner'), false);   // its own type
  assert.equal(Engine.setMask(s, runner.id, 'warlord'), true);
  assert.equal(Engine.setMask(s, cap.id, 'mine'), false);        // only one mask
  let v = Engine.viewFor(s, 'enemy');
  const seen = v.pieces.find(p => p.id === runner.id);
  assert.equal(seen.type, 'warlord');
  assert.equal(seen.revealed, true);
  assert.equal('mask' in seen, false);
  // The pencil marks (Deduce) now believe the real Warlord is something else.
  const realW = s.pieces.find(p => p.owner === 'player' && p.type === 'warlord');
  const b = Deduce.ofView(v);
  assert.ok(!b.pieces[realW.id].cands.includes('warlord'));
  // The horrors' own marks doubt the face, as your free disguise allows (AI.faceDoubt): the real Warlord may be it.
  const hb = AI.beliefs(v);
  assert.ok(hb.pieces[runner.id].doubted && hb.pieces[realW.id].cands.includes('warlord'));
  // Revealing the real Warlord exposes the fake one by count.
  realW.revealed = true;
  Engine.startBattle(s);
  assert.equal(runner.mask, null);
});

test('disguises break when the piece does something its false rank cannot', () => {
  const army = { warlord: 1, captain: 1, runner: 2, mine: 1, banner: 1 };
  const s = deployGame(army, army, { player: { masks: 1 } });
  s.pieces = [];
  Engine.placeArmy(s, 'player', [
    { type: 'runner', r: 4, c: 0 }, { type: 'runner', r: 4, c: 2 }, { type: 'warlord', r: 4, c: 3 },
    { type: 'captain', r: 4, c: 5 }, { type: 'mine', r: 5, c: 0 }, { type: 'banner', r: 5, c: 3 }]);
  Engine.placeArmy(s, 'enemy', [
    { type: 'runner', r: 1, c: 0 }, { type: 'runner', r: 1, c: 2 }, { type: 'warlord', r: 1, c: 3 },
    { type: 'captain', r: 1, c: 5 }, { type: 'mine', r: 0, c: 0 }, { type: 'banner', r: 0, c: 3 }]);
  // Ids are shuffled (an id never names a piece), so find the runner on c2 by its square.
  const id = Engine.pieceAt(s, 4, 2).id;
  Engine.setMask(s, id, 'captain');      // runner on c2 dressed as a captain
  Engine.startBattle(s);
  const ev = Engine.applyMove(s, { pieceId: id, r: 2, c: 2 });   // runs two squares: no captain can
  assert.equal(Engine.byId(s, id).mask, null);
  assert.ok(ev.notes.some(n => n.kind === 'maskBroken' && n.id === id));
  assert.equal(Engine.byId(s, id).revealed, false);
});

test('quick quirk moves two squares; the enemy reads it as a Runner', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  s.armies.player = { captain: 1, banner: 1 };
  Engine.byId(s, 'p0').quirks = ['quick'];
  const m = Engine.movesFor(s, Engine.byId(s, 'p0'));
  assert.ok(m.some(x => x.r === 3 && x.c === 0));
  assert.ok(!m.some(x => x.r === 2 && x.c === 0));
  Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 0 });
  const b = AI.beliefs(Engine.viewFor(s, 'enemy'));
  // Contradiction (no Runners in this army): deduction relaxes instead of failing.
  assert.ok(b.consistent);
  assert.equal(b.relaxed, true);
  assert.deepEqual(b.pieces.p0.cands, ['captain']);
});

test('shuffle twist swaps hidden identities and wipes movement facts', () => {
  const army = { warlord: 1, captain: 1, sapper: 1, runner: 2, mine: 1, banner: 1 };
  const s = deployGame(army, army);
  s.twists = [{ kind: 'shuffle', every: 2 }];
  const rng = Engine.makeRng(4);
  Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng));
  Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
  Engine.startBattle(s);
  let shuffled = false;
  for (let i = 0; i < 8 && !s.winner && !shuffled; i++) {
    const ev = Engine.applyMove(s, AI.chooseMove(Engine.viewFor(s, s.turn), { rng }));
    if (ev.shuffled) shuffled = true;
  }
  if (!s.winner) assert.ok(shuffled);
  const counts = {};
  for (const p of s.pieces.filter(p => p.owner === 'enemy')) counts[p.type] = (counts[p.type] || 0) + 1;
  assert.deepEqual(counts, Object.fromEntries(Object.entries(army)));
  for (const p of s.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed)) assert.equal(p.moved, false);
});

test('AI estimate: what the enemy thinks the odds are', () => {
  const s = setup([['captain', 2, 0], ['banner', 5, 5]], [['sapper', 1, 0], ['banner', 0, 5], ['warlord', 0, 3]]);
  const v = Engine.viewFor(s, 'enemy');
  const p = AI.estimate(v, 'e0', 'p0');
  assert.ok(p > 0 && p < 1);
});

test('disguises: no more faces of a rank than the army holds', () => {
  const army = { warlord: 1, captain: 1, runner: 2, assassin: 1, mine: 1, banner: 1 };
  const s = deployGame(army, army, { player: { masks: 2 } });
  const rng = Engine.makeRng(11);
  Engine.placeArmy(s, 'player', AI.chooseSetup(s, 'player', rng));
  Engine.placeArmy(s, 'enemy', AI.chooseSetup(s, 'enemy', rng));
  const [r1, r2] = s.pieces.filter(p => p.owner === 'player' && p.type === 'runner');
  const as = s.pieces.find(p => p.owner === 'player' && p.type === 'assassin');
  assert.equal(Engine.setMask(s, r1.id, 'warlord'), true);
  assert.equal(Engine.maskRoom(s, r2, 'warlord'), 0);
  assert.equal(Engine.setMask(s, r2.id, 'warlord'), false);     // a second Veteran would give both away
  assert.equal(Engine.setMask(s, as.id, 'captain'), true);
  assert.equal(Engine.setMask(s, r1.id, 'warlord'), true);      // re-setting your own mask is fine
  const notes = Engine.startBattle(s);
  assert.ok(!notes.some(n => n.kind === 'maskBroken'));
  assert.equal(r1.mask, 'warlord');
  assert.equal(as.mask, 'captain');
});

test('master twists: the lamp sweeps the most hidden 3x3, the Follower learns the last mover', () => {
  const s = setup([['captain', 4, 0], ['runner', 4, 1], ['sapper', 5, 1], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5], ['runner', 1, 3]]);
  const ids = Engine.lampSweep(s, 'player');
  assert.deepEqual(ids.sort(), ['p0', 'p1', 'p2']);
  const t = setup([['captain', 4, 0], ['runner', 5, 3], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5], ['runner', 1, 3]]);
  t.twists = [{ kind: 'follow', every: 1 }];
  Engine.applyMove(t, { pieceId: 'p1', r: 4, c: 3 });
  t.openingArmy = { enemy: 3 }; // One net horror loss before the enemy moves.
  const ev = Engine.applyMove(t, { pieceId: 'e2', r: 2, c: 3 });
  assert.equal(ev.followed, 'p1');
  assert.equal(Engine.byId(t, 'p1').revealed, true);
});

test('the tide turns on the deep floors and both books are found out', () => {
  const s = setup([['captain', 6, 0], ['banner', 7, 7]], [['sapper', 0, 0], ['banner', 0, 7]], 'skirmish');
  s.tide = true;
  s.openingArmy = { player: 2 };
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 0 });
  assert.deepEqual(ev.tide.sort(), ['e1', 'p1']);
  assert.ok(Engine.byId(s, 'e1').revealed && Engine.byId(s, 'p1').revealed);
  assert.ok(Engine.BOARDS.f5a.tide && Engine.BOARDS.f6c.tide);
});


test('a seer draws back from one attack that goes wrong, and both pieces are revealed', () => {
  const s = setup([['seer', 2, 0], ['seer', 4, 4], ['banner', 5, 5]], [['captain', 1, 0], ['mine', 3, 4], ['banner', 0, 5], ['runner', 0, 0]]);
  Engine.byId(s, 'p0').withdraws = 1; Engine.byId(s, 'p1').withdraws = 1;
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 1, c: 0 });
  assert.equal(ev.attack.result, 'withdrew');
  assert.equal(ev.attack.would, 'defender');
  const me = Engine.byId(s, 'p0'), foe = Engine.byId(s, 'e0');
  assert.ok(me.alive && foe.alive && me.revealed && foe.revealed);
  assert.deepEqual([me.r, me.c], [2, 0]);
  assert.equal(me.withdraws, 0);
  assert.equal(s.turn, 'enemy');
  // The next attack that goes wrong is not withdrawn.
  Engine.applyMove(s, { pieceId: 'e3', r: 0, c: 1 });
  const ev2 = Engine.applyMove(s, { pieceId: 'p0', r: 1, c: 0 });
  assert.equal(ev2.attack.result, 'defender');
  assert.equal(me.alive, false);
});

test('the Lantern lets any piece draw back once a fight; Forgery-sense wins against a Counterfeit', () => {
  const s = setup([['captain', 2, 0], ['runner', 4, 4], ['banner', 5, 5]], [['warlord', 1, 0], ['mine', 3, 4], ['banner', 0, 5]]);
  s.mods.player.anyWithdraw = 1; Engine.fillUses(s);   // uses are filled as a fight starts (no lazy counters)
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 1, c: 0 });
  assert.equal(ev.attack.result, 'withdrew');
  assert.ok(ev.attack.byLantern);
  assert.equal(Engine.outcome('runner', 'mine', { attQuirks: ['sense'] }), 'attacker');
  assert.equal(Engine.outcome('runner', 'mine', {}), 'defender');
});

test('doctrines: formation and the pack win ties; the Walking Engine; disguises that hold', () => {
  const s = setup([['captain', 4, 2], ['runner', 4, 3], ['banner', 5, 5]], [['captain', 3, 2], ['banner', 0, 5], ['runner', 0, 0]]);
  s.mods.player.formation = true;
  assert.equal(Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 2 }).attack.result, 'attacker');   // a friend beside it
  const t = setup([['runner', 4, 2], ['runner', 4, 3], ['warlord', 5, 0], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 5], ['assassin', 4, 0]]);
  t.mods.player.pack = ['runner', 'warlord'];
  assert.ok(Engine.movesFor(t, Engine.byId(t, 'p2')).some(m => m.r === 3 && m.c === 0) === false);
  t.mods.player.engineFive = true;
  assert.equal(Engine.outcome('assassin', 'warlord', { defMods: t.mods.player }), 'defender');
  t.turnCount = 2;
  assert.equal(Engine.movesFor(t, Engine.byId(t, 'p2')).length, 0);   // the engine rests on even turns
  t.turnCount = 3;
  assert.ok(Engine.movesFor(t, Engine.byId(t, 'p2')).length > 0);
  // A dog of the pack goes two squares; the runner itself already runs far, so try a pack warlord.
  t.mods.player.engineFive = false; t.turnCount = 1;
  Engine.byId(t, 'e2').r = 0; Engine.byId(t, 'e2').c = 1;   // clear the way
  assert.ok(Engine.movesFor(t, Engine.byId(t, 'p2')).some(m => m.r === 3 && m.c === 0 && !m.attack));
  // masksHold: a disguise survives a move its false rank couldn't make
  const u = setup([['captain', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  Engine.byId(u, 'p0').mask = 'mine'; u.mods.player.masksHold = true;
  Engine.applyMove(u, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(Engine.byId(u, 'p0').mask, 'mine');
});

test('doctrines: Forward! moves two different pieces in one turn', () => {
  const s = setup([['captain', 5, 0], ['runner', 5, 3], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5], ['runner', 0, 3]]);
  s.mods.player.forward = 1; Engine.fillUses(s);   // uses are filled as a fight starts (no lazy counters)
  assert.ok(Engine.useForward(s, 'player'));
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  assert.ok(ev.forward);
  assert.equal(s.turn, 'player');
  assert.throws(() => Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 0 }));
  Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 3 });
  assert.equal(s.turn, 'enemy');
  assert.equal(Engine.canForward(s, 'player'), false);
});

test('doctrines: tunnels go under shelving without looking like a run; sleight trades two unmoved pieces', () => {
  const s = setup([['captain', 4, 1], ['sapper', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]], 'small');
  // small board lakes include (3,1): the captain at (4,1) tunnels to (2,1)? (2,1) is a lake too, so try (4,4)->(1,4)
  s.mods.player.tunnel = true;
  const p = Engine.byId(s, 'p0'); p.r = 4; p.c = 4;   // (3,4) and (2,4) are lakes on 'small'; nothing to tunnel to
  const lakes = Engine.BOARDS.small.lakes;
  const L = (r, c) => lakes.some(([a, b]) => a === r && b === c);
  // find a square beside a single lake with open ground beyond
  let found = null;
  for (let r = 0; r < 6 && !found; r++) for (let c = 0; c < 6 && !found; c++) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!L(r, c) && L(r + dr, c + dc) && r + 2 * dr >= 0 && r + 2 * dr < 6 && c + 2 * dc >= 0 && c + 2 * dc < 6 && !L(r + 2 * dr, c + 2 * dc) && !Engine.pieceAt(s, r, c) && !Engine.pieceAt(s, r + 2 * dr, c + 2 * dc)) { found = { r, c, to: [r + 2 * dr, c + 2 * dc] }; break; }
  }
  p.r = found.r; p.c = found.c;
  const mv = Engine.movesFor(s, p).find(m => m.tunnel);
  assert.ok(mv);
  Engine.applyMove(s, mv);
  assert.equal(p.movedFar, false);
  const t = setup([['captain', 5, 0], ['runner', 5, 3], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  t.mods.player.sleight = 1; Engine.fillUses(t);
  assert.ok(Engine.sleight(t, 'player', 'p0', 'p1'));
  assert.equal(Engine.byId(t, 'p0').type, 'runner');
  assert.equal(Engine.byId(t, 'p1').type, 'captain');
  assert.equal(Engine.canSleight(t, 'player'), false);
});

test('doctrines: the horrors learn nothing from an unreadable side’s movement', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  s.mods.player.unreadable = true;
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  const seen = Engine.viewFor(s, 'enemy').pieces.find(p => p.id === 'p0');
  assert.equal(seen.moved, false);
  assert.equal(Engine.byId(s, 'p0').moved, true);
});

test('review fixes: Forward! never locks a fight; the resting engine never loses by being stuck', () => {
  // The first piece's move takes the only square the other could use: the turn ends as usual.
  const s = setup([['captain', 5, 0], ['sapper', 3, 0], ['banner', 5, 1], ['mine', 4, 1]], [['runner', 0, 5], ['banner', 0, 4]]);
  s.mods.player.forward = 1; Engine.fillUses(s);   // uses are filled as a fight starts (no lazy counters)
  assert.ok(Engine.useForward(s, 'player'));
  Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 0 });   // the captain is now boxed in
  assert.equal(s.turn, 'enemy');
  assert.equal(s.phase, 'battle');
  // After a free first move, the same piece offers no moves.
  const t = setup([['captain', 5, 0], ['runner', 5, 3], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  t.mods.player.forward = 1; Engine.fillUses(t); Engine.useForward(t, 'player');
  Engine.applyMove(t, { pieceId: 'p0', r: 4, c: 0 });
  assert.equal(Engine.movesFor(t, Engine.byId(t, 'p0')).length, 0);
  // The engine moves on an even turn when it is the last piece that can move.
  const u = setup([['warlord', 5, 0], ['mine', 5, 4], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]]);
  u.mods.player.engineFive = true; u.turnCount = 2;
  assert.ok(Engine.movesFor(u, Engine.byId(u, 'p0')).length > 0);
  // A Drowned does not take the engine with it.
  assert.equal(Engine.outcome('martyr', 'warlord', { defMods: { engineFive: true } }), 'defender');
  assert.equal(Engine.outcome('warlord', 'martyr', { attMods: { engineFive: true } }), 'attacker');
});

test('review fixes: shuffles carry withdrawals; sleight leaves disguises where they were; the pack', () => {
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['seer', 0, 0], ['captain', 0, 1], ['runner', 0, 2], ['banner', 0, 5]]);
  Engine.byId(s, 'e0').withdraws = 1;
  for (let k = 0; k < 6; k++) {
    s.rngState = 1000 + k;
    Engine.shuffleHidden ? Engine.shuffleHidden(s, 'enemy') : null;
  }
  for (const p of s.pieces.filter(p => p.owner === 'enemy' && p.type !== 'banner')) assert.equal(p.withdraws || 0, p.type === 'seer' ? 1 : 0);
  const t = setup([['seer', 5, 0], ['captain', 5, 1], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  t.mods.player.sleight = 1; Engine.fillUses(t); Engine.byId(t, 'p0').mask = 'captain';
  const before = JSON.stringify(Engine.viewFor(t, 'enemy').pieces.map(p => [p.id, p.type]));
  Engine.sleight(t, 'player', 'p0', 'p1');
  assert.equal(JSON.stringify(Engine.viewFor(t, 'enemy').pieces.map(p => [p.id, p.type])), before);
  // A dog of the pack wins ties attacking, not defending; its two-square step doesn't read as a run.
  const u = setup([['seer', 4, 3], ['runner', 4, 4], ['banner', 5, 5]], [['seer', 3, 3], ['banner', 0, 5]]);
  u.mods.player.pack = ['seer', 'runner'];
  u.turn = 'enemy';
  assert.equal(Engine.applyMove(u, { pieceId: 'e0', r: 4, c: 3 }).attack.result, 'both');
  const v = setup([['seer', 5, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5]]);
  v.mods.player.pack = ['seer'];
  Engine.applyMove(v, { pieceId: 'p0', r: 3, c: 0 });
  assert.equal(Engine.byId(v, 'p0').movedFar, false);
});

test('master doctrines: every tie and draw-back rule works on the horror side', () => {
  const R = (s, id, r, c) => Engine.applyMove(s, { pieceId: id, r, c }).attack.result;
  // formation: a horror with another beside it wins ties, attacking or defending
  let s = setup([['captain', 3, 2], ['banner', 5, 5]], [['captain', 2, 2], ['runner', 2, 3], ['banner', 0, 5]]);
  s.mods.enemy.formation = true;
  assert.equal(R(s, 'p0', 2, 2), 'defender');
  s = setup([['captain', 3, 2], ['banner', 5, 5]], [['captain', 2, 2], ['runner', 2, 3], ['banner', 0, 5]]);
  s.mods.enemy.formation = true; s.turn = 'enemy';
  assert.equal(R(s, 'e0', 3, 2), 'attacker');
  // ... but alone it ties as usual
  s = setup([['captain', 3, 2], ['banner', 5, 5]], [['captain', 2, 2], ['banner', 0, 5]]);
  s.mods.enemy.formation = true;
  assert.equal(R(s, 'p0', 2, 2), 'both');
  // anyWithdraw 2: twice a fight a losing horror attack draws back; the third falls
  s = setup([['captain', 3, 2], ['banner', 5, 5]], [['runner', 2, 2], ['seer', 0, 0], ['banner', 0, 5]]);
  s.mods.enemy.anyWithdraw = 2; Engine.fillUses(s);
  for (const want of ['withdrew', 'withdrew', 'defender']) { s.turn = 'enemy'; assert.equal(R(s, 'e0', 3, 2), want); }
  assert.equal(Engine.byId(s, 'e0').alive, false);
  // captainTies, warlordTies, tiesWin
  assert.equal(Engine.outcome('captain', 'captain', { defMods: { captainTies: true } }), 'defender');
  assert.equal(Engine.outcome('warlord', 'warlord', { attMods: { warlordTies: true } }), 'attacker');
  assert.equal(Engine.outcome('runner', 'runner', { attMods: { tiesWin: true } }), 'attacker');
  assert.equal(Engine.outcome('seer', 'seer', { defMods: { tiesWin: true } }), 'defender');
  // assassinKillsCaptain: its Whisperer destroys your 4 when it attacks first
  s = setup([['captain', 3, 2], ['banner', 5, 5]], [['assassin', 2, 2], ['banner', 0, 5]]);
  s.mods.enemy.assassinKillsCaptain = true; s.turn = 'enemy';
  assert.equal(R(s, 'e0', 3, 2), 'attacker');
  // extraWithdraw and sapperWithdraw count from the start of the battle
  s = setup([['seer', 5, 0], ['banner', 5, 5]], [['seer', 0, 0], ['sapper', 0, 2], ['banner', 0, 5]]);
  s.mods.enemy.extraWithdraw = 1; s.mods.enemy.sapperWithdraw = true;
  Engine.startBattle(s);
  assert.equal(Engine.byId(s, 'e0').withdraws, 2);
  assert.equal(Engine.byId(s, 'e1').withdraws, 1);
  assert.equal(Engine.byId(s, 'p0').withdraws, 1);
  // engineFive: no 1 of yours destroys its 5, and its 5 rests on even turns
  s = setup([['assassin', 3, 2], ['martyr', 2, 3], ['banner', 5, 5]], [['warlord', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  s.mods.enemy.engineFive = true;
  assert.equal(R(s, 'p0', 2, 2), 'defender');
  s.turn = 'enemy'; s.turnCount = 2;
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'e0')).length, 0);
  s.turnCount = 3;
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'e0')).length > 0);
  assert.equal(R(s, 'e0', 2, 3), 'attacker');   // the Drowned takes nothing with it
  // pack ['runner']: a Lamp-Moth attacking beside another wins the tie; defending, or alone, it doesn't
  s = setup([['runner', 3, 2], ['banner', 5, 5]], [['runner', 2, 2], ['runner', 2, 3], ['banner', 0, 5]]);
  s.mods.enemy.pack = ['runner']; s.turn = 'enemy';
  assert.equal(R(s, 'e0', 3, 2), 'attacker');
  s = setup([['runner', 3, 2], ['banner', 5, 5]], [['runner', 2, 2], ['runner', 2, 3], ['banner', 0, 5]]);
  s.mods.enemy.pack = ['runner'];
  assert.equal(R(s, 'p0', 2, 2), 'both');
  s = setup([['runner', 3, 2], ['banner', 5, 5]], [['runner', 2, 2], ['banner', 0, 5]]);
  s.mods.enemy.pack = ['runner']; s.turn = 'enemy';
  assert.equal(R(s, 'e0', 3, 2), 'both');
});

test('master doctrines: the horrors’ AI counts its own formation and pack ties', () => {
  const s = setup([['captain', 3, 2], ['banner', 5, 5]], [['captain', 2, 2], ['runner', 2, 3], ['banner', 0, 5]]);
  Engine.byId(s, 'p0').revealed = true;
  s.turn = 'enemy';
  assert.equal(AI.estimate(Engine.viewFor(s, 'enemy'), 'e0', 'p0'), 0);   // a tie is not a win
  s.mods.enemy.formation = true;
  assert.equal(AI.estimate(Engine.viewFor(s, 'enemy'), 'e0', 'p0'), 1);
  // and its move scoring prefers the attack it now wins
  const sc = AI.scoreMoves(Engine.viewFor(s, 'enemy'), { noise: false });
  const best = sc.reduce((a, b) => (b.s > a.s ? b : a));
  assert.equal(best.m.attack, 'p0');
  // a Lamp-Moth with another beside it
  const t = setup([['runner', 3, 2], ['banner', 5, 5]], [['runner', 2, 2], ['runner', 2, 3], ['banner', 0, 5]]);
  Engine.byId(t, 'p0').revealed = true; t.turn = 'enemy'; t.mods.enemy.pack = ['runner'];
  assert.equal(AI.estimate(Engine.viewFor(t, 'enemy'), 'e0', 'p0'), 1);
});

test('two Walking Engines on one side rest together, and move when nothing else can', () => {
  const s = setup([['warlord', 5, 0], ['warlord', 5, 2], ['runner', 4, 3], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]]);
  s.mods.player.engineFive = true; s.turnCount = 2;
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).length, 0);
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p1')).length, 0);
  Engine.byId(s, 'p2').alive = false;
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p0')).length > 0);
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p1')).length > 0);
});

test('review fixes: a runner going exactly two squares beside a walking pack is not given away; the AI never leans on a piece it is about to take', () => {
  // Horror side (the Sleeper copying the Kennel): a Lamp-Moth going two squares reads as a pack step; three is a flight.
  const s = setup([['captain', 5, 0], ['banner', 5, 5]], [['runner', 0, 0], ['runner', 0, 2], ['banner', 0, 5]]);
  s.mods.enemy.pack = ['warlord', 'runner', 'seer', 'martyr']; s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e0', r: 2, c: 0 });
  assert.equal(Engine.byId(s, 'e0').movedFar, false);
  s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e1', r: 3, c: 2 });
  assert.equal(Engine.byId(s, 'e1').movedFar, true);
  // A pack of runners only (the Moth-Mother) walks nowhere new, so two squares is still a flight.
  const t = setup([['captain', 5, 0], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]]);
  t.mods.enemy.pack = ['runner']; t.turn = 'enemy';
  Engine.applyMove(t, { pieceId: 'e0', r: 2, c: 0 });
  assert.equal(Engine.byId(t, 'e0').movedFar, true);
  // The AI: taking p0 leaves p1 with no friend beside it, so p1's counter-attack is a plain tie.
  const u = setup([['seer', 3, 2], ['captain', 4, 2], ['banner', 5, 5]], [['captain', 2, 2], ['banner', 0, 5]]);
  for (const p of u.pieces) p.revealed = true;
  u.turn = 'enemy';
  const score = () => AI.scoreMoves(Engine.viewFor(u, 'enemy'), { noise: false }).find(x => x.m.attack === 'p0').s;
  const plain = score();
  u.mods.player.formation = true;
  assert.ok(Math.abs(score() - plain) < 0.5, `formation of a piece about to fall changed the score: ${plain} -> ${score()}`);
});

test('abilities: each piece ability does what its line says', () => {
  const O = (a, d, aq, dq, am, dm) => Engine.outcome(a, d, { attQuirks: aq || [], defQuirks: dq || [], attMods: am, defMods: dm });
  // Giant-killer: a 3 striking the 7 first destroys it; Ironclad stops it, and stops a 1 too.
  assert.equal(O('sapper', 'warlord', ['slayer']), 'attacker');
  assert.equal(O('warlord', 'sapper', [], ['slayer']), 'attacker');               // only when it attacks
  assert.equal(O('sapper', 'warlord', ['slayer'], ['iron']), 'defender');
  assert.equal(O('assassin', 'warlord', [], ['iron']), 'defender');
  assert.equal(O('captain', 'warlord', [], ['iron']), 'defender');                // rank still decides
  assert.equal(O('warlord', 'captain', [], ['iron']), 'attacker');                // a higher rank destroys it
  // Grudge: whatever destroys it is destroyed too, unless the killer is Ironclad.
  assert.equal(O('captain', 'major', [], ['grudge']), 'both');
  assert.equal(O('major', 'captain', ['grudge']), 'both');
  assert.equal(O('captain', 'major', ['iron'], ['grudge']), 'attacker');
  assert.equal(O('warlord', 'martyr', ['iron']), 'attacker');                       // a martyr cannot take an Ironclad piece
  // Barbed trap: the 3 that clears it falls too.
  assert.equal(O('sapper', 'mine', [], ['barbed']), 'both');
  assert.equal(O('captain', 'mine', [], ['barbed']), 'defender');
  // Fleet runs like a runner, and reads as one.
  const s = setup([['major', 5, 0], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]]);
  Engine.byId(s, 'p0').quirks = ['fleet'];
  assert.ok(Engine.movesFor(s, Engine.byId(s, 'p0')).some(m => m.r === 1 && m.c === 0));
  Engine.applyMove(s, { pieceId: 'p0', r: 1, c: 0 });
  assert.equal(Engine.byId(s, 'p0').movedFar, true);
  // Wary draws back once; Creeping traps step once; Two-faced starts disguised; all from the start of the battle.
  const t = setup([['major', 5, 0], ['mine', 5, 2], ['runner', 5, 3], ['captain', 4, 4], ['banner', 5, 5]], [['runner', 0, 0], ['banner', 0, 5]]);
  Engine.byId(t, 'p0').quirks = ['wary']; Engine.byId(t, 'p1').quirks = ['creeping']; Engine.byId(t, 'p2').quirks = ['twofaced'];
  t.armies.player = { major: 1, mine: 1, runner: 1, captain: 1, banner: 1 };
  t.phase = 'deploy';
  Engine.startBattle(t);
  assert.equal(Engine.byId(t, 'p0').withdraws, 1);
  assert.equal(Engine.byId(t, 'p1').moveOnce, 1);
  const face = Engine.byId(t, 'p2').mask;
  assert.ok(face && face !== 'runner' && face !== 'banner', 'two-faced wears another rank: ' + face);
  assert.equal(Engine.viewFor(t, 'enemy').pieces.find(p => p.id === 'p2').type, face);
  // Rallying: a piece beside it wins ties.
  const u = setup([['major', 3, 2], ['seer', 4, 2], ['banner', 5, 5]], [['major', 2, 2], ['banner', 0, 5]]);
  assert.equal(Engine.resolve(u, Engine.byId(u, 'p0'), Engine.byId(u, 'e0')), 'both');
  Engine.byId(u, 'p1').quirks = ['rally'];
  assert.equal(Engine.resolve(u, Engine.byId(u, 'p0'), Engine.byId(u, 'e0')), 'attacker');
  // Shade: after a kill it is hidden again, and the horrors forget it.
  const v = setup([['captain', 3, 2], ['banner', 5, 5]], [['major', 2, 2], ['runner', 0, 0], ['banner', 0, 5]]);
  Engine.byId(v, 'p0').quirks = ['shade'];
  const ev = Engine.applyMove(v, { pieceId: 'p0', r: 2, c: 2 });
  assert.equal(ev.attack.result, 'attacker');
  assert.equal(Engine.byId(v, 'p0').revealed, false);
  assert.equal(Engine.viewFor(v, 'enemy').pieces.find(p => p.id === 'p0').type, null);
});

test('seven ranks: the ladder, the 1 against the 7, and the officers', () => {
  assert.equal(Engine.TOP_RANK, 7);
  assert.deepEqual(['warlord', 'captain', 'colonel', 'major', 'sapper'].map(t => Engine.INFO[t].rank), [7, 6, 5, 4, 3]);
  assert.equal(Engine.combat('assassin', 'warlord'), 'attacker');
  assert.equal(Engine.combat('assassin', 'captain'), 'defender');
  assert.equal(Engine.combat('colonel', 'major'), 'attacker');
  assert.equal(Engine.combat('major', 'sapper'), 'attacker');
  assert.equal(Engine.combat('colonel', 'colonel'), 'both');
});
