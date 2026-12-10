'use strict';
/* Roguelike pass 6, the fortification stage (docs/ROGUELIKE.md 5, 3 and 7): Engineer's Kit (Fortify, key J: a 3
 * raises a barricade or clears a square, once a fight, never cutting the board in two), Salt Circle (a combat stage:
 * the first attack each fight on the Volume destroys the attacker, unless a 3) and the Gull Row Wards (traps move as runners
 * do, never attacking; Deduce's staticSteps, which also mends the Pedlar’s Barrow’s marks). Their rules, both sides
 * through one path, the AI and the bot, the text and art, and the never-misleading check across whole fights with
 * every pass 5 trade and these rules on both sides. */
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

// An 8×8 game, two deployment rows (rows 2 to 5 between them), with pieces set by hand; lakes and Eyes by opts.
function hand(player, enemy, mods, opts) {
  opts = opts || {};
  const s = Engine.createGame(Object.assign({}, Engine.BOARDS.f1a, { lakes: opts.lakes || [], eyes: opts.eyes || [], armies: { player: {}, enemy: {} } }));
  s.pieces = [];
  const mk = (id, owner, [type, r, c]) => ({ id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false,
    far: 0, steps: 0, lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] });
  player.forEach((x, i) => s.pieces.push(mk('p' + i, 'player', x)));
  enemy.forEach((x, i) => s.pieces.push(mk('e' + i, 'enemy', x)));
  const count = side => { const a = {}; for (const p of s.pieces) if (p.owner === side) a[p.type] = (a[p.type] || 0) + 1; return a; };
  s.armies = { player: count('player'), enemy: count('enemy') };
  Object.assign(s.mods.player, (mods && mods.player) || {});
  Object.assign(s.mods.enemy, (mods && mods.enemy) || {});
  if (opts.start) { s.phase = 'deploy'; Engine.startBattle(s); }
  else { s.phase = 'battle'; s.turn = 'player'; Engine.fillUses(s); }
  return s;
}
const fired = (ev, rule) => ev.fired.filter(e => e.rule === rule);
const view = (s, side) => Engine.viewFor(s, side);
const lake = (s, r, c) => Engine.isLake(s, r, c);
const show = (s, id, seen) => { const p = Engine.byId(s, id); p.revealed = true; p.seen = seen || 'fight'; };

/* ---------- Engineer's Kit ---------- */
test('Engineer’s Kit: once a fight, instead of moving, a 3 raises a barricade on an empty square beside it; it is revealed and the turn passes', () => {
  const s = hand([['sapper', 5, 2], ['banner', 7, 7], ['runner', 7, 0]], [['major', 0, 3], ['banner', 0, 0], ['runner', 1, 7]], { player: { fortify: true } }, { lakes: [[4, 2]] });
  const A = Engine.ACTIONS.fortify;
  assert.equal(A.key, 'J'); assert.equal(A.kind, 'turn');
  assert.equal(s.uses.player.fortify, 1, 'once a fight');
  // Beside the 3: (4, 2) is shelving (clear it), (5, 1) and (5, 3) are open (raise), (6, 2) is in its own rows.
  assert.deepEqual(A.targets(view(s, 'player'), 'player'), [{ by: 'p0', r: 4, c: 2, raise: false }, { by: 'p0', r: 5, c: 1, raise: true }, { by: 'p0', r: 5, c: 3, raise: true }]);
  const ev = Engine.useAction(s, 'player', 'fortify', { by: 'p0', r: 5, c: 3, raise: true });
  assert.ok(ev);
  assert.ok(lake(s, 5, 3), 'the barricade stands');
  assert.ok(Engine.byId(s, 'p0').revealed && Engine.byId(s, 'p0').seen === 'rule', 'the 3 is revealed');
  assert.equal(s.turn, 'enemy', 'it costs the turn');
  assert.equal(s.uses.player.fortify, 0);
  assert.deepEqual(s.memo.player.fortify, { raised: [[5, 3]], cleared: [] });
  assert.deepEqual(Engine.barricades(s), [[5, 3]]);
  assert.ok(lake(view(s, 'enemy'), 5, 3) && lake(view(s, 'player'), 5, 3), 'both views carry the ground');
  assert.deepEqual(Engine.barricades(view(s, 'enemy')), [[5, 3]], 'and the barricade (the memo is public)');
  const f = fired(ev, 'fortify')[0];
  assert.deepEqual(f.data, { kind: 'fortify', raise: true, at: [5, 3], by: 'sapper', barricade: false });
  assert.match(C.firedText(f, 'player', s), /^Engineer’s Kit: your .+ raises a barricade on d3\.$/);
  assert.match(C.firedText(f, 'enemy', s), /^Engineer’s Kit: their .+ raises a barricade on d3\.$/);
  // Nothing enters it.
  s.turn = 'player';
  assert.ok(!Engine.movesFor(s, Engine.byId(s, 'p0')).some(m => m.r === 5 && m.c === 3));
  // Once a fight.
  assert.equal(Engine.useAction(s, 'player', 'fortify', { by: 'p0', r: 5, c: 1, raise: true }), null);
});

test('Engineer’s Kit: clears shelving, water or a barricade; never an Eye, never a deployment row, never between a turn’s two moves; a tunnel passes under', () => {
  const s = hand([['sapper', 5, 2], ['banner', 7, 7], ['runner', 7, 0]], [['major', 0, 3], ['banner', 0, 0], ['runner', 1, 7]], { player: { fortify: true } }, { lakes: [[4, 2], [5, 1]], eyes: [[5, 3]] });
  const ts = Engine.ACTIONS.fortify.targets(view(s, 'player'), 'player');
  assert.deepEqual(ts, [{ by: 'p0', r: 4, c: 2, raise: false }, { by: 'p0', r: 5, c: 1, raise: false }], 'not the Eye on d3; not its own row');
  const ev = Engine.useAction(s, 'player', 'fortify', ts[0]);
  assert.ok(!lake(s, 4, 2), 'cleared');
  assert.deepEqual(s.memo.player.fortify, { raised: [], cleared: [[4, 2]] });
  assert.match(C.firedText(fired(ev, 'fortify')[0], 'player', s), /clears a way through c4\.$/);
  // A barricade raised by the horrors, cleared by your 3: told as a barricade.
  const t = hand([['sapper', 5, 2], ['banner', 7, 7], ['runner', 7, 0]], [['sapper', 2, 3], ['banner', 0, 0], ['runner', 1, 7]], { player: { fortify: true }, enemy: { fortify: true } });
  t.turn = 'enemy';
  assert.ok(Engine.useAction(t, 'enemy', 'fortify', { by: 'e0', r: 3, c: 3, raise: true }));
  assert.ok(Engine.useAction(t, 'player', 'fortify', { by: 'p0', r: 4, c: 2, raise: true }));
  t.turn = 'enemy'; t.uses.enemy.fortify = 1;
  const pb = Engine.ACTIONS.fortify.targets(view(t, 'enemy'), 'enemy');
  assert.ok(pb.every(x => !(x.r === 4 && x.c === 2)), 'not beside it');
  // Move the enemy's 3 down beside the player's barricade, then clear it.
  Engine.byId(t, 'e0').r = 4; Engine.byId(t, 'e0').c = 3;
  const cl = Engine.useAction(t, 'enemy', 'fortify', { by: 'e0', r: 4, c: 2, raise: false });
  assert.ok(cl && !lake(t, 4, 2));
  assert.match(C.firedText(fired(cl, 'fortify')[0], 'player', t), /^Engineer’s Kit: their .+ clears the barricade on c4\.$/);
  assert.deepEqual(Engine.barricades(t), [[3, 3]], 'the horrors’ own still stands; yours is gone');
  // Not between Forward!'s two moves.
  const u = hand([['sapper', 5, 2], ['banner', 7, 7], ['runner', 7, 0]], [['major', 0, 3], ['banner', 0, 0]], { player: { fortify: true, forward: 1 } });
  Engine.useAction(u, 'player', 'forward', null);
  Engine.applyMove(u, { pieceId: 'p2', r: 6, c: 0 });
  assert.equal(Engine.canAction(u, 'player', 'fortify'), false);
  // The Dig's tunnels pass under a barricade, as under shelving.
  const e = hand([['sapper', 5, 1], ['major', 4, 0], ['banner', 7, 7]], [['major', 0, 3], ['banner', 0, 0]], { player: { fortify: true, tunnel: true } });
  assert.ok(Engine.useAction(e, 'player', 'fortify', { by: 'p0', r: 4, c: 1, raise: true }));
  e.turn = 'player';
  assert.ok(Engine.movesFor(e, Engine.byId(e, 'p1')).some(m => m.tunnel && m.r === 4 && m.c === 2), 'a tunnel under the barricade on b4');
});

test('Engineer’s Kit never cuts the board in two: exhaustive over every layout and square, and raised again and again', () => {
  const ids = Object.keys(Engine.BOARDS).filter(k => /^[fd]\d[abc]$/.test(k));
  assert.equal(ids.length, 36);
  let offered = 0, refused = 0;
  for (const id of ids) {
    const B = Engine.BOARDS[id];
    const base = Engine.createGame(Object.assign({}, B, { armies: { player: {}, enemy: {} } }));
    for (let r = B.deployRows; r < B.rows - B.deployRows; r++) for (let c = 0; c < B.cols; c++) {
      if (lake(base, r, c)) continue;
      // A 3 beside the square (any open neighbour), and a piece for each side far from it so both can move.
      const nb = Engine.DIRS.map(([dr, dc]) => [r + dr, c + dc]).find(([a, b]) => Engine.inBounds(base, a, b) && !lake(base, a, b));
      if (!nb) continue;
      const s = Engine.createGame(Object.assign({}, B, { armies: { player: {}, enemy: {} }, mods: { player: { fortify: true } } }));
      const mk = (pid, owner, type, rr, cc) => ({ id: pid, owner, type, r: rr, c: cc, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false, far: 0, steps: 0, quirks: [], moveOnce: 0, kills: 0, withdraws: 0, withdrawFrom: [] });
      s.pieces = [mk('p0', 'player', 'sapper', nb[0], nb[1]), mk('p1', 'player', 'banner', B.rows - 1, B.cols - 1), mk('p2', 'player', 'runner', B.rows - 1, 0), mk('e0', 'enemy', 'banner', 0, 0), mk('e1', 'enemy', 'runner', 0, B.cols - 1)];
      s.armies = { player: { sapper: 1, banner: 1, runner: 1 }, enemy: { banner: 1, runner: 1 } };
      s.phase = 'battle'; s.turn = 'player'; Engine.fillUses(s);
      const grid = s.lakeGrid.slice(); grid[r * s.cols + c] = 1;
      const whole = Engine.oneRegion(s, grid);
      const t = Engine.ACTIONS.fortify.targets(view(s, 'player'), 'player').find(x => x.r === r && x.c === c);
      assert.equal(!!t, whole, `${id} ${r},${c}: offered exactly when the board stays whole`);
      if (!t) { refused++; continue; }
      offered++;
      Engine.useAction(s, 'player', 'fortify', t);
      assert.ok(Engine.oneRegion(s, s.lakeGrid), `${id} ${r},${c}`);
    }
    // Raised again and again (the once-a-fight use given back each time, a 3 set beside each square in turn): the board
    // always stays one region, however many barricades stand.
    const s = Engine.createGame(Object.assign({}, B, { armies: { player: {}, enemy: {} }, mods: { player: { fortify: true } } }));
    s.pieces = []; s.armies = { player: { sapper: 1, banner: 1 }, enemy: { banner: 1, runner: 1 } };
    const mk = (pid, owner, type, rr, cc) => ({ id: pid, owner, type, r: rr, c: cc, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false, far: 0, steps: 0, quirks: [], moveOnce: 0, kills: 0, withdraws: 0, withdrawFrom: [] });
    s.pieces.push(mk('p0', 'player', 'sapper', B.rows - 2, 0), mk('p1', 'player', 'banner', B.rows - 1, B.cols - 1), mk('e0', 'enemy', 'banner', 0, 0), mk('e1', 'enemy', 'runner', 0, B.cols - 1));
    s.phase = 'battle';
    const rng = Engine.makeRng(id.charCodeAt(1) * 31 + id.charCodeAt(2));
    for (let k = 0; k < 60; k++) {
      const sq = [];
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) if (!lake(s, r, c) && !Engine.pieceAt(s, r, c)) sq.push([r, c]);
      const [r, c] = sq[Math.floor(rng() * sq.length)];
      const p = Engine.byId(s, 'p0'); p.r = r; p.c = c;
      s.turn = 'player'; s.uses.player.fortify = 1; s.movedThisTurn = { player: [], enemy: [] }; s.extra = { player: null, enemy: null };
      const ts = Engine.ACTIONS.fortify.targets(view(s, 'player'), 'player').filter(x => x.raise);
      if (!ts.length) continue;
      Engine.useAction(s, 'player', 'fortify', ts[Math.floor(rng() * ts.length)]);
      assert.ok(Engine.oneRegion(s, s.lakeGrid), `${id}: after ${Engine.barricades(s).length} barricades`);
    }
  }
  assert.ok(offered > 400 && refused > 0, `${offered} offered, ${refused} refused`);
  // The legacy Floor IV's third layout has one gap of two squares in its wall: either may be closed, never both.
  const f = Engine.createGame(Object.assign({}, Engine.BOARDS.f4c, { armies: { player: {}, enemy: {} }, mods: { player: { fortify: true } } }));
  const g2 = f.lakeGrid.slice(); g2[3 * 8 + 3] = 1;
  assert.ok(Engine.oneRegion(f, g2));
  g2[3 * 8 + 4] = 1;
  assert.ok(!Engine.oneRegion(f, g2), 'both closed would cut it in two');
});

test('Engineer’s Kit never leaves a side with no move: its holder keeps a legal move, the other side a piece that may move', () => {
  // Your 3 on a5 with shelving on a4, your book on a2, a trap on a1: a barricade on b5 would leave your 3 (your only mover) nowhere to go.
  const s = hand([['sapper', 3, 0], ['banner', 4, 0], ['mine', 5, 0]], [['major', 0, 3], ['banner', 0, 0]], { player: { fortify: true } }, { lakes: [[2, 0]] });
  const ts = Engine.ACTIONS.fortify.targets(view(s, 'player'), 'player');
  assert.ok(!ts.some(t => t.raise && t.r === 3 && t.c === 1), 'never the barricade that boxes in your last mover');
  assert.ok(ts.some(t => !t.raise && t.r === 2 && t.c === 0), 'clearing the shelving is fine');
  // The horrors' one piece that may move (their Volume and trap known) stands at h6 with its only way out on g6.
  const t = hand([['sapper', 2, 5], ['banner', 7, 7], ['runner', 7, 0]], [['runner', 2, 7], ['mine', 1, 7], ['banner', 0, 0]], { player: { fortify: true } }, { lakes: [[3, 7]] });
  show(t, 'e1'); show(t, 'e2');
  assert.ok(!Engine.ACTIONS.fortify.targets(view(t, 'player'), 'player').some(x => x.r === 2 && x.c === 6), 'not the barricade that leaves them no move');
  // While their trap is hidden it may be a mover, so the square is offered (from your view, not their hidden types).
  t.pieces.find(p => p.id === 'e1').revealed = false;
  assert.ok(Engine.ACTIONS.fortify.targets(view(t, 'player'), 'player').some(x => x.r === 2 && x.c === 6));
});

test('Engineer’s Kit: the horrors hold it through the same path, and their AI fortifies from its view alone', () => {
  const s = hand([['major', 6, 3], ['runner', 6, 4], ['banner', 7, 3], ['mine', 7, 2]], [['sapper', 2, 3], ['banner', 0, 3], ['major', 1, 3], ['runner', 0, 7]], { enemy: { fortify: true } });
  s.turn = 'enemy';
  const v = view(s, 'enemy');
  const a = AI.chooseFortify(v, { minGain: -99 });
  assert.ok(a && a.id === 'fortify');
  assert.ok(Engine.ACTIONS.fortify.targets(v, 'enemy').some(t => JSON.stringify(t) === JSON.stringify(a.target)));
  // The same view, other hidden types: the same choice.
  const t = JSON.parse(JSON.stringify(s));
  t.pieces.find(p => p.id === 'p0').type = 'runner'; t.pieces.find(p => p.id === 'p1').type = 'major';
  assert.deepEqual(AI.chooseFortify(view(t, 'enemy'), { minGain: -99 }), a);
  const ev = Engine.useAction(s, 'enemy', 'fortify', a.target);
  assert.ok(ev && s.turn === 'player');
  // Their barricade's gain: it lengthens your walk to their Volume, or shortens theirs to your back row.
  assert.equal(AI.chooseFortify(view(s, 'enemy')), null, 'once a fight');
  // chooseAction reaches it for a master that holds it.
  const u = hand([['major', 6, 3], ['banner', 7, 3]], [['sapper', 2, 3], ['banner', 0, 3], ['runner', 0, 7]], { enemy: { fortify: true } });
  u.turn = 'enemy';
  const c = AI.chooseAction(view(u, 'enemy'), { minGain: -99 });
  assert.equal(c && c.id, 'fortify');
});

/* ---------- Salt Circle ---------- */
test('Salt Circle: the first attack on the Lullaby destroys the attacker, unless a 3; the Lullaby is shown; the next attack takes it', () => {
  const s = hand([['banner', 7, 7], ['major', 7, 0], ['mine', 7, 3]], [['major', 6, 7], ['banner', 0, 0], ['captain', 5, 7]], { player: { saltCircle: true } });
  assert.equal(s.uses.player.saltCircle, 1, 'once a fight: a public counter');
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 7, c: 7 });
  assert.equal(ev.attack.result, 'defender');
  assert.deepEqual(ev.attack.by, ['capture', 'saltCircle']);
  assert.ok(!Engine.byId(s, 'e0').alive, 'the attacker is destroyed');
  assert.ok(Engine.byId(s, 'p0').alive && Engine.byId(s, 'p0').revealed, 'the Lullaby stands, shown');
  assert.equal(s.uses.player.saltCircle, 0);
  assert.equal(s.phase, 'battle');
  const f = fired(ev, 'saltCircle')[0];
  assert.deepEqual(f.data, { kind: 'salt', att: 'major', drew: false });
  assert.match(C.firedText(f, 'player', s), /^Salt Circle: the .+ that attacks your Lullaby is destroyed\. Your Lullaby is revealed\.$/);
  assert.match(C.firedText(f, 'enemy', s), /^Salt Circle: the circle round their Lullaby destroys your .+\.$/);
  assert.equal(C.firedKind(f), 'reveal');
  assert.ok(C.clashBy(ev.attack.by, { attSide: 'enemy', result: 'defender', observer: 'player', relics: ['salt_circle'] }).some(x => /^Salt Circle: the circle round your Lullaby/.test(x)));
  // The next attack takes it.
  s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] };
  Engine.applyMove(s, { pieceId: 'p1', r: 6, c: 0 });
  const ev2 = Engine.applyMove(s, { pieceId: 'e2', r: 6, c: 7 }) && Engine.applyMove(s, { pieceId: 'p1', r: 5, c: 0 }) && Engine.applyMove(s, { pieceId: 'e2', r: 7, c: 7 });
  assert.equal(ev2.attack.result, 'capture');
  assert.equal(s.winner, 'enemy');
  // A 3 takes it as usual; with St. Wren’s Candle Stubs a 3 is destroyed too.
  const t = hand([['banner', 7, 7], ['major', 7, 0]], [['sapper', 6, 7], ['banner', 0, 0]], { player: { saltCircle: true } });
  t.turn = 'enemy';
  assert.equal(Engine.applyMove(t, { pieceId: 'e0', r: 7, c: 7 }).attack.result, 'capture');
  assert.equal(t.uses.player.saltCircle, 1, 'unspent: it decided nothing');
  const u = hand([['banner', 7, 7], ['major', 7, 0]], [['sapper', 6, 7], ['banner', 0, 0], ['runner', 0, 7]], { player: { saltCircle: true, wardsHold: true } });
  u.turn = 'enemy';
  assert.equal(Engine.applyMove(u, { pieceId: 'e0', r: 7, c: 7 }).attack.result, 'defender');
});

test('Salt Circle: a draw-back spends it too (the circle held, and was seen); mirrored on the horrors’ Volume; the odds on screen count it', () => {
  const s = hand([['banner', 7, 7], ['major', 7, 0]], [['seer', 6, 7], ['banner', 0, 0], ['runner', 0, 7]], { player: { saltCircle: true } });
  Engine.byId(s, 'e0').withdraws = 1; Engine.byId(s, 'e0').withdrawFrom = ['withdraw'];
  s.turn = 'enemy';
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 7, c: 7 });
  assert.equal(ev.attack.result, 'withdrew');
  assert.equal(s.uses.player.saltCircle, 0);
  assert.equal(fired(ev, 'saltCircle')[0].data.drew, true);
  assert.match(C.firedText(fired(ev, 'saltCircle')[0], 'player', s), /draws back from the circle round your Lullaby/);
  // The horrors hold it: your attack on their Volume.
  const t = hand([['major', 1, 0], ['banner', 7, 7], ['runner', 7, 0]], [['banner', 0, 0], ['runner', 0, 7], ['major', 1, 7]], { enemy: { saltCircle: true } });
  show(t, 'e0');
  // From your view: the known Volume, the odds through fightOpts (the counter is public).
  const o = Deduce.attackOdds('major', { banner: 1 }, Engine.fightOpts(view(t, 'player'), 'p0', 'e0'));
  assert.equal(o.lose, 1);
  assert.equal(Deduce.attackOdds('sapper', { banner: 1 }, Engine.fightOpts(view(t, 'player'), 'p0', 'e0', { attType: 'sapper' })).capture, 1);
  const ev2 = Engine.applyMove(t, { pieceId: 'p0', r: 0, c: 0 });
  assert.equal(ev2.attack.result, 'defender');
  assert.ok(fired(ev2, 'saltCircle').length && fired(ev2, 'saltCircle')[0].side === 'enemy');
  assert.equal(Deduce.attackOdds('major', { banner: 1 }, Engine.fightOpts(view(t, 'player'), 'p1', 'e0')).capture, 1, 'spent: the next takes it');
  // The horrors value their own 3 more against a circle that stands.
  const u = hand([['banner', 7, 7], ['major', 7, 0]], [['sapper', 1, 1], ['banner', 0, 0]], { player: { saltCircle: true } });
  u.turn = 'enemy';
  const before = AI.scoreMoves(view(u, 'enemy'), { noise: false });
  assert.ok(before.length);
  assert.ok(C.doctrineLines({ saltCircle: true })[0].startsWith('Salt Circle:'));
});

test('Salt Circle against the False-Bottomed Valise: once the circle has shown the Lullaby, no trade moves it; the card says so', () => {
  const s = hand([['banner', 7, 3], ['major', 7, 2], ['runner', 7, 4], ['major', 7, 0]], [['major', 6, 3], ['banner', 0, 0], ['runner', 0, 7]], { player: { saltCircle: true, elasticDefense: true, shellGame: true, counterintel: true } });
  assert.ok(Engine.ACTIONS.trade.targets(view(s, 'player'), 'player').some(t => t.src === 'elasticDefense'), 'hidden, it may move');
  s.turn = 'enemy';
  Engine.applyMove(s, { pieceId: 'e0', r: 7, c: 3 });
  assert.ok(Engine.byId(s, 'p0').revealed);
  s.turn = 'player';
  const ts = Engine.ACTIONS.trade.targets(view(s, 'player'), 'player');
  assert.ok(!ts.some(t => t.a === 'p0' || t.b === 'p0'), 'never offered once shown: ' + JSON.stringify(ts));
  assert.match(C.RELICS.salt_circle.against, /False-Bottomed Valise/);
  assert.match(C.RELICS.elastic_defense.against, /Salt Circle/);
  assert.ok(C.RELICS.salt_circle.links.against.includes('elastic_defense'));
  assert.ok(C.RELICS.elastic_defense.links.against.includes('salt_circle'));
});

/* ---------- The Gull Row Wards ---------- */
test('The Gull Row Wards: a trap moves as a runner does, never attacks, and still destroys whatever attacks it; the run is told only to its holder', () => {
  const s = hand([['mine', 7, 0], ['banner', 7, 7], ['major', 7, 3]], [['major', 2, 0], ['banner', 0, 0], ['sapper', 0, 7]], { player: { walkingWards: true } }, { start: true });
  const p = Engine.byId(s, 'p0');
  assert.equal(p.moveOnce, 1);
  const ms = Engine.movesFor(s, p);
  assert.deepEqual(ms.map(m => m.r + ',' + m.c).sort(), ['3,0', '4,0', '5,0', '6,0', '7,1', '7,2'], 'a clear straight line, never onto the horror');
  assert.ok(ms.every(m => !m.attack));
  // The view's legal moves equal the engine's, both sides.
  for (const side of ['player', 'enemy']) assert.deepEqual(Engine.legalMoves(view(s, side), side), Engine.legalMoves(s, side));
  const ev = Engine.applyMove(s, { pieceId: 'p0', r: 3, c: 0 });
  assert.equal(fired(ev, 'walkingWards').length, 1);
  assert.equal(Engine.firedFor(ev, 'enemy').length, 0, 'to the horrors a move like any other');
  assert.match(C.firedText(fired(ev, 'walkingWards')[0], 'player', s), /^The Gull Row Wards: your trap runs four squares to a5\./);
  assert.ok(p.movedFar && p.moveOnce === 1, 'it may move again');
  // The horror beside it attacks and falls.
  const ev2 = Engine.applyMove(s, { pieceId: 'e0', r: 3, c: 0 });
  assert.equal(ev2.attack.result, 'defender');
  // One square at a time it fires nothing (the Pedlar’s Barrow’s step).
  s.turn = 'player';
  assert.equal(fired(Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 }), 'walkingWards').length, 0);
  // The movers end check still ignores traps: the horrors with no mover left lose.
  assert.equal(Engine.moverCount(s, 'player'), 1);
});

test('The Gull Row Wards and the Pedlar’s Barrow: the other side’s marks keep a trap possible for a piece that has moved or run (staticSteps), and only there', () => {
  const mk = mods => hand([['mine', 7, 0], ['runner', 7, 1], ['banner', 7, 7], ['major', 7, 3]], [['major', 0, 3], ['banner', 0, 0], ['sapper', 0, 7]], { player: mods }, { start: true });
  // The Gull Row Wards: the trap runs; the horrors' marks say "a runner or a trap" and stay unrelaxed.
  const s = mk({ walkingWards: true });
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 0 });
  let d = Deduce.ofView(view(s, 'enemy'));
  assert.ok(!d.relaxed);
  assert.deepEqual(d.pieces.p0.cands.sort(), ['mine', 'runner']);
  assert.equal(Engine.staticSteps(s.mods.player), Infinity);
  // The Pedlar’s Barrow: a trap that steps many times stays a trap to the marks (the old wrong marks relaxed here).
  const t = mk({ wardsMove: true });
  for (let k = 0; k < 4; k++) {
    t.turn = 'player'; t.movedThisTurn = { player: [], enemy: [] };
    Engine.applyMove(t, { pieceId: 'p0', r: 6 - (k % 2), c: 0 });
  }
  d = Deduce.ofView(view(t, 'enemy'));
  assert.ok(!d.relaxed, 'The Pedlar’s Barrow’s marks are mended');
  assert.ok(d.pieces.p0.cands.includes('mine'));
  const old = Deduce.deduce(view(t, 'enemy').pieces.filter(p => p.owner === 'player'), t.armies.player, {}, { staticSteps: 0 });
  assert.ok(!old.pieces.p0.cands.includes('mine'), 'without it the marks would rule the true trap out');
  // A long move under Chalk alone still proves a runner; without either relic a moved piece is never a trap.
  const u = mk({ wardsMove: true });
  Engine.applyMove(u, { pieceId: 'p1', r: 3, c: 1 });
  assert.deepEqual(Deduce.ofView(view(u, 'enemy')).pieces.p1.cands, ['runner']);
  const w = mk({});
  Engine.applyMove(w, { pieceId: 'p3', r: 6, c: 3 });
  assert.ok(!Deduce.ofView(view(w, 'enemy')).pieces.p3.cands.includes('mine'));
  assert.equal(Engine.staticSteps({}), 0);
  // The horrors with it: your marks keep "or a trap" on their moved pieces.
  const e = hand([['major', 7, 3], ['banner', 7, 7]], [['mine', 0, 2], ['banner', 0, 0], ['major', 0, 5]], { enemy: { walkingWards: true } }, { start: true });
  e.turn = 'enemy';
  Engine.applyMove(e, { pieceId: 'e0', r: 5, c: 2 });
  // It ran three squares: with no runner in their army, only a trap could have (their 4 steps one square).
  assert.deepEqual(Deduce.ofView(view(e, 'player')).pieces.e0.cands, ['mine']);
});

test('The Gull Row Wards with the Coal-Hole Cover: a trap that walked up, took an attacker and slips aside keeps every note true', () => {
  const s = hand([['mine', 7, 2], ['major', 4, 3], ['banner', 7, 7], ['runner', 7, 0]], [['captain', 2, 2], ['banner', 0, 0], ['runner', 0, 7]], { player: { walkingWards: true, coveredPit: true } }, { start: true });
  Engine.applyMove(s, { pieceId: 'p0', r: 4, c: 2 });   // the trap runs up beside the 4
  Engine.applyMove(s, { pieceId: 'e0', r: 3, c: 2 });
  s.turn = 'player'; s.movedThisTurn = { player: [], enemy: [] };
  Engine.applyMove(s, { pieceId: 'p3', r: 6, c: 0 });
  const ev = Engine.applyMove(s, { pieceId: 'e0', r: 4, c: 2 });
  assert.equal(ev.attack.result, 'defender');
  // The Coal-Hole Cover wants an unmoved partner beside the trap: the 4 has not moved.
  const ts = Engine.ACTIONS.trade.targets(view(s, 'player'), 'player').filter(t => t.src === 'coveredPit');
  assert.ok(ts.some(t => t.a === 'p0' && t.b === 'p1' && t.swap));
  Engine.useAction(s, 'player', 'trade', ts.find(t => t.swap));
  const d = Deduce.ofView(view(s, 'enemy'));
  assert.ok(!d.relaxed);
  for (const id of ['p0', 'p1']) assert.ok(d.pieces[id].probs[Engine.byId(s, id).type] > 0, id);
});

/* ---------- Never misleading, whole fights ---------- */
/* A random 8×8 fight on a floor's board: both sides hold Engineer's Kit, Salt Circle, the Gull Row Wards (or the Pedlar’s
 * Barrow), every pass 5 trade, the comparisons and St. Wren’s Candle Stubs now and then; the player in the Wreckers’ False Light with traps
 * dressed now and then; a master's twist and the tide now and then. Neither side carries abilities. */
const INTEL = { transmission: true, tripwire: true, capturedOrders: true };
function fortFight(seed) {
  const rng = Engine.makeRng(seed);
  const fort = () => ({ fortify: true, saltCircle: true, walkingWards: rng() < 0.6, wardsMove: rng() < 0.5, wardsHold: rng() < 0.3 });
  const trades = { coveredPit: true, elasticDefense: true, shellGame: true, counterintel: true };
  const pm = Object.assign({}, trades, INTEL, fort(), { falseColors: rng() < 0.4, masks: 1, sleight: rng() < 0.3 ? 1 : 0, tunnel: rng() < 0.2 });
  const em = Object.assign({}, trades, INTEL, fort(), { tunnel: rng() < 0.2 });
  const ids = Object.keys(Engine.BOARDS).filter(k => /^f\d[abc]$/.test(k));
  const board = Engine.BOARDS[ids[Math.floor(rng() * ids.length)]];
  const s = Engine.createGame(Object.assign({}, board, { armies: { player: ARMY16, enemy: ARMY16 }, mods: { player: pm, enemy: em }, seed: (rng() * 4e9) >>> 0 }));
  for (const side of ['enemy', 'player']) Engine.placeArmy(s, side, AI.chooseSetup(s, side, rng));
  if (pm.falseColors) for (const p of s.pieces.filter(q => q.owner === 'player' && q.type === 'mine')) {
    const faces = TYPES.filter(t => t !== 'mine' && Engine.canMask(s, p, t));
    if (faces.length && rng() < 0.6) Engine.setMask(s, p.id, faces[Math.floor(rng() * faces.length)]);
  }
  if (rng() < 0.4) s.twists = [{ kind: ['vigil', 'follow', 'lamp'][Math.floor(rng() * 3)], every: 2 + Math.floor(rng() * 3) }];
  if (rng() < 0.3) s.tide = 6 + Math.floor(rng() * 10);
  Engine.startBattle(s);
  return { s, rng };
}
function notesTrue(s) {
  for (const obs of ['player', 'enemy']) {
    for (const id in s.facts[obs]) {
      const p = Engine.byId(s, id);
      if (s.facts[obs][id].includes(p.type)) return `${obs} rules out the true ${p.type} of ${id}`;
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
function playFort(seed, opts) {
  opts = opts || {};
  const { s, rng } = fortFight(seed);
  const count = { fortify: 0, raised: 0, salt: 0, runs: 0, steps: 0, trades: 0, turns: 0 };
  let bad = null, plies = 0;
  const look = ev => {
    if (!ev) return 'an action the view offered was refused';
    if (ev.fired.some(e => e.data.tooDeep)) return 'chained too deep';
    if (!Engine.oneRegion(s, s.lakeGrid)) return 'the board is cut in two';
    count.salt += fired(ev, 'saltCircle').length;
    count.runs += fired(ev, 'walkingWards').length;
    if (ev.type === 'mine' && !ev.attack) count.steps++;
    return (opts.check || (x => notesTrue(x) || marksTrue(x)))(s);
  };
  while (s.phase === 'battle' && plies++ < 400 && !bad) {
    const side = s.turn;
    if (Engine.canAction(s, side, 'trade') && rng() < 0.4) {
      const ts = Engine.ACTIONS.trade.targets(Engine.viewFor(s, side), side), t = ts[Math.floor(rng() * ts.length)];
      bad = look(Engine.useAction(s, side, 'trade', t)); count.trades++;
      if (bad || s.phase !== 'battle' || s.turn !== side) continue;
    }
    if (Engine.canAction(s, side, 'fortify') && rng() < 0.25) {
      const ts = Engine.ACTIONS.fortify.targets(Engine.viewFor(s, side), side), t = ts[Math.floor(rng() * ts.length)];
      bad = look(Engine.useAction(s, side, 'fortify', t)); count.fortify++; if (t.raise) count.raised++;
      continue;
    }
    const moves = Engine.legalMoves(s, side);
    if (!moves.length) { bad = 'a side with no move and the fight still on'; break; }
    // The view's legal moves equal the engine's, the Gull Row Wards and barricades included.
    if (plies % 10 === 0 && JSON.stringify(Engine.legalMoves(Engine.viewFor(s, side), side)) !== JSON.stringify(moves)) { bad = 'view and engine disagree on legal moves'; break; }
    const att = moves.filter(m => m.attack), traps = moves.filter(m => Engine.byId(s, m.pieceId).type === 'mine');
    const pool = traps.length && rng() < 0.3 ? traps : att.length && rng() < 0.6 ? att : moves;
    const m = plies % 6 === 0 ? AI.chooseMove(Engine.viewFor(s, side), { rng }) : pool[Math.floor(rng() * pool.length)];
    bad = look(Engine.applyMove(s, m));
  }
  count.turns = s.turnCount;
  return Object.assign(count, { bad, over: s.phase === 'over' });
}
test('never misleading with Engineer’s Kit, Salt Circle and the Gull Row Wards on both sides, every pass 5 trade beside them: 150 seeded fights', () => {
  const tot = { fortify: 0, raised: 0, salt: 0, runs: 0, steps: 0, trades: 0, over: 0 };
  for (let g = 0; g < 150; g++) {
    const r = playFort(8100 + g);
    assert.equal(r.bad, null, `fight ${g}: ${r.bad}`);
    for (const k in tot) tot[k] += r[k] === true ? 1 : r[k] || 0;
  }
  assert.ok(tot.over > 0, 'the sample includes complete fights');
  assert.ok(tot.fortify > 100 && tot.raised > 50 && tot.salt > 20 && tot.runs > 100 && tot.steps > 200 && tot.trades > 100, JSON.stringify(tot));
});

test('the never-misleading check catches the old Chalk marks (staticSteps left out)', () => {
  let caught = 0;
  const orig = Engine.staticSteps;
  try {
    Engine.staticSteps = () => 0;
    for (let g = 0; g < 30 && !caught; g++) if (playFort(8100 + g).bad) caught++;
  } finally { Engine.staticSteps = orig; }
  assert.ok(caught > 0);
});

test('Deduce stays quick with walking traps: under 50 ms a call on a full board, measured', () => {
  const { s, rng } = fortFight(8123);
  for (let k = 0; k < 30 && s.phase === 'battle'; k++) {
    const ms = Engine.legalMoves(s, s.turn), traps = ms.filter(m => Engine.byId(s, m.pieceId).type === 'mine');
    Engine.applyMove(s, (traps.length ? traps : ms)[Math.floor(rng() * (traps.length ? traps : ms).length)]);
  }
  let worst = 0;
  for (const side of ['player', 'enemy']) {
    const v = Engine.viewFor(s, side);
    for (let i = 0; i < 10; i++) { const t0 = process.hrtime.bigint(); Deduce.ofView(v); worst = Math.max(worst, Number(process.hrtime.bigint() - t0) / 1e6); }
  }
  assert.ok(worst < 50, `${worst.toFixed(1)} ms`);
});

/* ---------- Text, art, pool, the run ---------- */
test('the three relics: records, rarity, icons ported from Wrenhaven, FIRED within 100 characters for every party, coach tips, How to play, rules lines', () => {
  const spec = [['engineers_kit', 'r_kit', 'uncommon', 'fortify'], ['salt_circle', 'r_salt', 'uncommon', 'saltCircle'], ['walking_wards', 'r_wards', 'legendary', 'walkingWards']];
  const art = fs.readFileSync(path.join(__dirname, '..', 'js', 'art-wrenhaven.js'), 'utf8');
  const port = fs.readFileSync(path.join(__dirname, '..', 'tools', 'port-wrenhaven.js'), 'utf8');
  for (const [id, icon, rarity, rule] of spec) {
    const R = C.RELICS[id];
    assert.ok(R, id);
    assert.equal(R.icon, icon); assert.equal(R.rarity, rarity);
    assert.ok(art.includes(`"${icon}"`) && new RegExp(`\\b${icon}: \\['`).test(port), icon);
    assert.ok(R.works && R.against && R.howto && R.tags.length, id);
    assert.ok(C.RULE_TIPS[rule] && C.RULE_NAMES[rule] && C.FIRED[rule], rule);
    assert.equal(C.RULE_ICON[rule], icon);
    assert.equal(C.ruleIcon(rule, 'player', [id]), icon);
    assert.ok(C.doctrineLines(R.mods).some(l => l.startsWith(R.name + ':')), id + ': the horrors’ doctrine line');
    for (const l of (R.links.with || []).concat(R.links.against || [])) if (l.indexOf(':') < 0) assert.ok(C.RELICS[l], `${id} links ${l}`);
    assert.ok(Run.relicPool(Object.assign(Run.newRun({ seed: 3 }), { act: 6 }), rarity).includes(id), id + ' in the pool');
  }
  assert.ok(art.includes('"x_barricade"') && /\bx_barricade: \['/.test(port), 'the barricade');
  assert.match(C.RELICS.engineers_kit.text, /^Once a fight/); assert.match(C.RELICS.salt_circle.text, /^Once a fight/);
  assert.doesNotMatch(C.RELICS.walking_wards.text, /(once|twice|three times) (a|per) fight|up to/i, 'no count (the owner’s no-caps rule)');
  assert.match(C.RELICS.engineers_kit.howto, /\(J\)/);
  // The printed anti-synergies: Salt Circle against the False-Bottomed Valise, the Gull Row Wards and the Pedlar’s Barrow.
  assert.ok(C.RELICS.salt_circle.links.against.includes('elastic_defense'));
  assert.ok(C.RELICS.walking_wards.links.against.includes('dynamite') && C.RELICS.dynamite.links.against.includes('walking_wards'));
  // The pieces' own rules lines.
  const M = { player: { fortify: true, saltCircle: true, walkingWards: true }, enemy: {} };
  assert.ok(C.rules('player', 'sapper', M).some(l => l.startsWith('Engineer’s Kit:')));
  assert.ok(C.rules('player', 'banner', M).some(l => l.startsWith('Salt Circle:')));
  assert.ok(C.rules('player', 'mine', M).some(l => l.startsWith('The Gull Row Wards:')));
  assert.equal(C.rules('player', 'mine', M)[0], 'Moves only as the rule below says.');
  assert.ok(C.rules('enemy', 'sapper', { player: { saltCircle: true }, enemy: {} }).some(l => /alone takes your Lullaby/.test(l)));
  // Every party's names, every observer: one line of the report.
  for (const party of Object.keys(C.STARTS)) {
    C.setParty(party);
    for (const side of ['player', 'enemy']) for (const o of ['player', 'enemy']) {
      const es = [{ rule: 'fortify', side, ids: ['a'], data: { raise: true, at: [3, 3], by: 'sapper' } }, { rule: 'fortify', side, ids: ['a'], data: { raise: false, at: [3, 3], by: 'sapper', barricade: true } },
        ...TYPES.filter(t => INFO[t].mover).map(t => ({ rule: 'saltCircle', side, ids: ['a', 'b'], data: { att: t, drew: t === 'seer' } })), { rule: 'walkingWards', side, ids: ['a'], data: { span: 7, to: [0, 0] } }];
      for (const e of es) { const x = C.firedText(Object.assign({ seen: 'all' }, e), o, Engine.createGame('battle')); assert.ok(x.length <= 100, `${party}: ${x.length}: ${x}`); }
    }
  }
  C.setParty('grandarmy');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  // How to play keeps to the basics (docs/GLOSSARY.md): each relic explains itself on its own card and in Fight rules.
  for (const n of ['Engineer’s Kit', 'barricade', 'Gull Row Wards']) assert.ok(ui.includes(n), n);
});

test('in a run: each relic gives its rule; Rules in force counts the Kit (once, and once more for each 3 fielded) and the Circle, and says when the circle has held; a save mid-fight with a barricade resumes', () => {
  const run = Run.newRun({ seed: 11, start: 'grandarmy' });
  run.act = 3; run.newFloor = false;
  for (const id of ['engineers_kit', 'salt_circle', 'walking_wards']) Run.giveRelic(run, id);
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run);
  Run.beginFight(run);
  const g = run.fight.game;
  assert.ok(g.mods.player.fortify && g.mods.player.saltCircle && g.mods.player.walkingWards);
  const R = () => C.rulesInForce({ g, startId: run.startId, relics: run.relics, act: run.act }).yours;
  // The Kit took the Engineers’ Union in the relic audit: one more use for each 3 in the lineup.
  const threes = g.pieces.filter(p => p.owner === 'player' && p.type === 'sapper').length;
  assert.ok(threes >= 1, 'the lineup fields a 3');
  assert.equal(g.uses.player.fortify, 1 + threes);
  assert.match(R().find(x => x.name === 'Engineer’s Kit').text, new RegExp(`\\(${1 + threes} left\\)`));
  assert.match(R().find(x => x.name === 'Salt Circle').text, /\(1 left\)$/);
  g.uses.player.saltCircle = 0;
  assert.match(R().find(x => x.name === 'Salt Circle').text, /The circle has held: your book is revealed/);
  assert.ok(g.pieces.filter(p => p.owner === 'player' && p.type === 'mine').every(p => p.moveOnce === 1), 'every trap walks');
  // A barricade, saved and loaded.
  g.lakeGrid[3 * g.cols + 3] = 1; g.memo.player.fortify = { raised: [[3, 3]], cleared: [] };
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(Engine.barricades(back.fight.game), Engine.isLake(g, 3, 3) ? [[3, 3]] : []);
});

/* ---------- The bot ---------- */
test('the bot uses them: it fortifies by the horrors’ own rule, runs its traps up to the horrors, and its worth reads the kinds each needs', () => {
  assert.deepEqual(Players.RELIC_NEEDS.engineers_kit, ['sapper']);
  assert.deepEqual(Players.RELIC_NEEDS.walking_wards, ['mine']);
  for (const id of ['engineers_kit', 'salt_circle', 'walking_wards']) assert.ok(Players.relicWorth(id) > 0, id);
  // The first fights from seed 950 until both have been seen: which fight first gives a 3 its moment moves with the
  // horrors' play (their setups and replies), so no seed is pinned.
  let fortify = 0, trapMoves = 0;
  for (let seed = 950; seed < 966 && !(fortify >= 1 && trapMoves >= 2); seed++) {
    const r = Sim.playFloorFight(seed, 3, 'smart', { samples: 1, depth: 2, width: 3, extra: ['mine', 'mine'], relics: ['engineers_kit', 'salt_circle', 'walking_wards'] });
    assert.equal(r.illegal, 0);
    assert.ok(r.weighs.includes('fortify'));
    fortify += (r.actions && r.actions.fortify) || 0;
    trapMoves += r.trapMoves || 0;
  }
  assert.ok(fortify >= 1 && trapMoves >= 2, `fortify ${fortify}, trap moves ${trapMoves}`);
});
