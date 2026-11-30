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

test('seers study an adjacent hidden piece without using the turn', () => {
  const s = setup([['seer', 2, 0], ['banner', 5, 5], ['runner', 5, 0]], [['captain', 1, 0], ['banner', 0, 5], ['sapper', 0, 3]]);
  Engine.byId(s, 'p0').gazes = 1;
  const gaze = Engine.movesFor(s, Engine.byId(s, 'p0')).find(m => m.gaze);
  assert.equal(gaze.gaze, 'e0');
  const ev = Engine.applyMove(s, gaze);
  assert.equal(ev.gaze.type, 'captain');
  assert.equal(Engine.byId(s, 'e0').revealed, true);
  assert.deepEqual([Engine.byId(s, 'p0').r, Engine.byId(s, 'p0').c], [2, 0]);
  assert.equal(s.turn, 'player');
  assert.equal(ev.free, true);
  assert.equal(Engine.movesFor(s, Engine.byId(s, 'p0')).some(m => m.gaze), false);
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
  // The enemy's deduction now believes the real Warlord is something else.
  const realW = s.pieces.find(p => p.owner === 'player' && p.type === 'warlord');
  const b = AI.beliefs(v);
  assert.ok(!b.pieces[realW.id].cands.includes('warlord'));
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
  Engine.setMask(s, 'p1', 'captain');      // runner on c2 dressed as a captain
  Engine.startBattle(s);
  const ev = Engine.applyMove(s, { pieceId: 'p1', r: 2, c: 2 });   // runs two squares: no captain can
  assert.equal(Engine.byId(s, 'p1').mask, null);
  assert.ok(ev.notes.some(n => n.kind === 'maskBroken' && n.id === 'p1'));
  assert.equal(Engine.byId(s, 'p1').revealed, false);
});

test('lantern reveals a 3x3 area once', () => {
  const s = setup([['captain', 4, 0], ['banner', 5, 5]], [['sapper', 0, 0], ['runner', 1, 1], ['banner', 0, 5], ['mine', 0, 3]]);
  s.lanternLeft.player = 1;
  const res = Engine.useLantern(s, 'player', 0, 0);
  assert.deepEqual(res.ids.sort(), ['e0', 'e1']);
  assert.equal(Engine.useLantern(s, 'player', 0, 4), null);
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

test('ward-sense quirk reveals adjacent Mines and rules them out elsewhere', () => {
  const s = setup([['captain', 1, 1], ['banner', 5, 5]], [['mine', 0, 1], ['sapper', 1, 0], ['banner', 0, 5]]);
  Engine.byId(s, 'p0').quirks = ['sense'];
  s.phase = 'deploy';
  Engine.startBattle(s);
  assert.equal(Engine.byId(s, 'e0').revealed, true);
  assert.deepEqual(s.facts.player.e1, ['mine']);
  assert.equal(Engine.viewFor(s, 'player').facts.e1[0], 'mine');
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

test('stare: any piece, an adjacent hidden horror, once a turn, only when allowed', () => {
  const s = setup([['captain', 2, 0], ['runner', 4, 4], ['banner', 5, 5]], [['sapper', 1, 0], ['runner', 3, 4], ['banner', 0, 5]]);
  assert.deepEqual(Engine.stareTargets(s, 'player'), []);             // not without the mod
  s.mods.player.stare = true;
  const t = Engine.stareTargets(s, 'player').map(x => x.targetId).sort();
  assert.deepEqual(t, ['e0', 'e1']);
  const ev = Engine.stare(s, 'player', 'e1');
  assert.equal(ev.type, 'runner');
  assert.equal(Engine.byId(s, 'e1').revealed, true);
  assert.equal(s.turn, 'player');                                     // free of the turn
  assert.equal(Engine.stare(s, 'player', 'e0'), null);                // once a turn
  Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 3 });
  Engine.applyMove(s, AI.chooseMove(Engine.viewFor(s, 'enemy'), { rng: Engine.makeRng(3) }));
  if (s.phase === 'battle' && !Engine.byId(s, 'e0').revealed && Engine.byId(s, 'e0').alive &&
      Engine.stareTargets(s, 'player').some(x => x.targetId === 'e0')) assert.ok(Engine.stare(s, 'player', 'e0'));
});

test('master twists: the lamp sweeps the most hidden 3x3, the Follower learns the last mover', () => {
  const s = setup([['captain', 4, 0], ['runner', 4, 1], ['sapper', 5, 1], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5], ['runner', 1, 3]]);
  const ids = Engine.lampSweep(s, 'player');
  assert.deepEqual(ids.sort(), ['p0', 'p1', 'p2']);
  const t = setup([['captain', 4, 0], ['runner', 5, 3], ['banner', 5, 5]], [['sapper', 0, 0], ['banner', 0, 5], ['runner', 1, 3]]);
  t.twists = [{ kind: 'follow', every: 1 }];
  Engine.applyMove(t, { pieceId: 'p1', r: 4, c: 3 });
  const ev = Engine.applyMove(t, { pieceId: 'e2', r: 2, c: 3 });
  assert.equal(ev.followed, 'p1');
  assert.equal(Engine.byId(t, 'p1').revealed, true);
});

test('the tide turns on the deep floors and both books are found out', () => {
  const s = setup([['captain', 6, 0], ['banner', 7, 7]], [['sapper', 0, 0], ['banner', 0, 7]], 'skirmish');
  s.tide = 3; s.turnCount = 2;
  Engine.applyMove(s, { pieceId: 'p0', r: 5, c: 0 });
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 1, c: 0 });
  assert.equal(s.turnCount, 3);
  assert.deepEqual(ev.tide.sort(), ['e1', 'p1']);
  assert.ok(Engine.byId(s, 'e1').revealed && Engine.byId(s, 'p1').revealed);
  assert.ok(Engine.BOARDS.f5.tide && Engine.BOARDS.f6.tide);
});

test('Lit Corners: a horror that comes up beside your Chalk Sign is seen', () => {
  const s = setup([['mine', 3, 2], ['captain', 5, 0], ['banner', 5, 5]], [['sapper', 1, 2], ['banner', 0, 5], ['runner', 0, 0]]);
  s.mods.player.litCorners = true;
  Engine.applyMove(s, { pieceId: 'p1', r: 4, c: 0 });
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 2, c: 2 });
  assert.equal(ev.litCorner, 'e0');
  assert.equal(Engine.byId(s, 'e0').revealed, true);
});
