/* Writes test/fixtures/victory-classic.json: whole fights played to their end by seeded random players (the engine
 * alone: no AI, no run), on the classic rules and on the combat rules without the objectives, and a few positions
 * built to end each classic way (the Volume taken, no movers, the draw with no movers on either side, no legal move,
 * two passes in a row). Taken once with the engine as it stood before the victory conditions moved into a registry
 * (Engine.defineVictory), so test/victory.test.js can show every one ends exactly as it did.
 * Taken again for the occult overhaul (Milestone 3, 8 Dec 2026): two mods were added to every side's defaults
 * (blackAnatomy, perfectSpecimen), which the hashes read; with them taken out of the hashed state every fight and
 * position matched the record before exactly.
 * Taken again for its Milestone 5 (8 Dec 2026): four mods joined the defaults (orderedMind, brokenSeal, unquietChampion,
 * hollowThrone); with them taken out of the defaults every fight and position matched the record before exactly.
 * Taken again for the expedition audit (8 Dec 2026): seven mods joined the defaults (diagSupport, morale, strongroom,
 * scent, smokedMirror, minersLamp, curseTablet); with them taken out of the defaults every fight and position matched the
 * record before exactly.
 * Taken again for the engine rework's phase 1 (9 Dec 2026): the state keeps the chain's count (memo.links,
 * memo.chainBest, the last event's chain) and each baseline action's count of moves (memo.coord.acts[].m); with them
 * taken out of the hashed state every fight and position matched the record before exactly.
 * Taken again for the relic audit's part 5c (10 Dec 2026): seven mods joined the defaults (fieldServiceBook, thirdBell,
 * brevetRibbon, echoingOrderBook, championsSpurs, steelGorget, ironShutters); with them taken out of the defaults every
 * fight and position matched the record before exactly.
 * Run it again only to take a new baseline on purpose:  node test/fixtures/mk-victory.js [path/to/js]  */
'use strict';
const fs = require('fs'), path = require('path');

// A 7x7 army of 13 (the descent boards' two rows hold 14).
const ARMY7 = { warlord: 1, captain: 1, colonel: 1, major: 2, sapper: 2, runner: 2, seer: 1, assassin: 1, mine: 1, banner: 1 };
const CORE = { coord: 1, exploit: 1, probe: 1, support: 1, swap: 1, pressure: 1 };
const ALL = Object.assign({}, CORE, { forwardDeploy: 1, manuscript: 1, shelves: 1, intent: 1 });
const SETS = [{}, CORE, { coord: 1, manuscript: 1 }, { shelves: 1, pressure: 1 }, ALL];
const BOARDS = ['skirmish', 'battle', 'd1a', 'd3b', 'd6c'];

/* The fights: every board with every rule set, a few seeds each, some with the Gatling Crank on both sides (passes). */
function fights() {
  const out = [];
  let seed = 11;
  for (const board of BOARDS) for (let k = 0; k < SETS.length; k++) for (let i = 0; i < 2; i++) {
    seed = (seed * 7 + 13) % 100003;
    const pin = (i + k) % 3 === 0 ? 1 + ((seed >> 3) % 4) : 0;
    out.push({ board, seed, combat: SETS[k], mods: pin ? { player: { pinningFire: pin }, enemy: { pinningFire: pin } } : null });
  }
  return out;
}

function makeFight(Engine, spec) {
  const preset = Engine.PRESETS[spec.board];
  const B = preset ? Object.assign({}, preset, { presetId: preset.id }) : Object.assign({ presetId: null }, Engine.BOARDS[spec.board]);
  const army = preset ? preset.army : ARMY7;
  const s = Engine.createGame(Object.assign({}, B, { armies: { player: army, enemy: army }, mods: spec.mods || undefined, seed: spec.seed, combat: spec.combat }));
  const rng = Engine.makeRng(Engine.hashOf(spec.seed, 'layout'));
  for (const side of ['player', 'enemy']) {
    const [a, b] = Engine.zoneRows(s, side), squares = [];
    for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) if (!Engine.isLake(s, r, c)) squares.push({ r, c });
    for (let i = squares.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [squares[i], squares[j]] = [squares[j], squares[i]]; }
    const types = [];
    for (const t of Engine.TYPES) for (let n = 0; n < (army[t] || 0); n++) types.push(t);
    Engine.placeArmy(s, side, types.map((type, i) => ({ type, r: squares[i].r, c: squares[i].c })));
  }
  Engine.startBattle(s);
  return s;
}

/* One step of a seeded random player (moves only, so the fights stand on movement and the end checks, not on any
 * action's targets): End turn now and then (and when the turn's second action has no move), a pass half the time it
 * is offered, an attack more often than not. */
function step(Engine, s, rng) {
  const side = s.turn;
  const moves = Engine.legalMoves(s, side);
  const canEnd = Engine.canAction(s, side, 'endTurn');
  if (!moves.length) return canEnd ? Engine.useAction(s, side, 'endTurn', null) : null;
  if (canEnd && rng() < 0.08) return Engine.useAction(s, side, 'endTurn', null);
  const pass = moves.find(m => m.pass), real = moves.filter(m => !m.pass);
  if (pass && (!real.length || rng() < 0.5)) return Engine.applyMove(s, { pass: true });
  const att = real.filter(m => m.attack);
  const pool = att.length && rng() < 0.6 ? att : real;
  return Engine.applyMove(s, pool[Math.floor(rng() * pool.length)]);
}

const record = (Engine, s, plies, chain) => ({ winner: s.winner, reason: s.reason, phase: s.phase, turnCount: s.turnCount, plies, chain: chain >>> 0, final: Engine.hashOf(JSON.stringify(s)) >>> 0 });

function play(Engine, spec, maxPlies) {
  const s = makeFight(Engine, spec), rng = Engine.makeRng(Engine.hashOf(spec.seed, 'play'));
  let chain = Engine.hashOf(JSON.stringify(s)), plies = 0;
  while (s.phase === 'battle' && plies < (maxPlies || 500)) {
    if (!step(Engine, s, rng)) break;
    plies++;
    chain = Engine.hashOf(chain, JSON.stringify(s));
  }
  return record(Engine, s, plies, chain);
}

/* Positions built to end each classic way, with the moves that end them. */
function piece(id, owner, type, r, c) {
  return { id, owner, type, r, c, alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false, far: 0, steps: 0,
    lastFrom: null, quirks: [], moveOnce: 0, kills: 0, unit: null, withdraws: 0, withdrawFrom: [] };
}
function position(Engine, preset, player, enemy, combat, mods) {
  const P = Engine.PRESETS[preset];
  const s = Engine.createGame(Object.assign({}, P, { presetId: P.id, armies: { player: P.army, enemy: P.army }, combat, mods }));
  s.pieces = [];
  player.forEach(([type, r, c], i) => s.pieces.push(piece('p' + i, 'player', type, r, c)));
  enemy.forEach(([type, r, c], i) => s.pieces.push(piece('e' + i, 'enemy', type, r, c)));
  for (const side of ['player', 'enemy']) {
    s.armies[side] = {};
    for (const p of s.pieces) if (p.owner === side) s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
  }
  s.phase = 'battle';
  Engine.fillUses(s);
  return s;
}
const POSITIONS = {
  // The Volume taken: a runner runs onto it.
  banner: { preset: 'skirmish', player: [['runner', 5, 0], ['captain', 5, 2], ['banner', 5, 5]], enemy: [['major', 0, 3], ['banner', 1, 0]], moves: [{ pieceId: 'p0', r: 1, c: 0 }] },
  // No movers on their side: the captain beats their last.
  movers: { preset: 'skirmish', player: [['captain', 3, 0], ['banner', 5, 5]], enemy: [['major', 2, 0], ['banner', 0, 5]], moves: [{ pieceId: 'p0', r: 2, c: 0 }] },
  // Neither side has a mover: two equals meet.
  draw: { preset: 'skirmish', player: [['captain', 3, 0], ['banner', 5, 5]], enemy: [['captain', 2, 0], ['banner', 0, 5]], moves: [{ pieceId: 'p0', r: 2, c: 0 }] },
  // No legal move for the side to move: their major is walled in by their own trap and Volume.
  stuck: { preset: 'skirmish', player: [['captain', 5, 0], ['banner', 5, 5]], enemy: [['major', 0, 0], ['mine', 1, 0], ['banner', 0, 1]], moves: [{ pieceId: 'p0', r: 4, c: 0 }] },
  // Two passes in a row: each side's one mover frozen between two of the other's pieces (the Gatling Crank at four).
  turns: { preset: 'battle', mods: { player: { pinningFire: 4 }, enemy: { pinningFire: 4 } },
    player: [['captain', 6, 0], ['mine', 0, 7], ['mine', 2, 7], ['banner', 7, 7]],
    enemy: [['major', 1, 7], ['mine', 5, 0], ['mine', 7, 0], ['banner', 0, 0]], moves: [{ pass: true }, { pass: true }] },
};
function playPosition(Engine, id, combat) {
  const P = POSITIONS[id], s = position(Engine, P.preset, P.player, P.enemy, combat || {}, P.mods);
  let chain = Engine.hashOf(JSON.stringify(s)), plies = 0;
  for (const mv of P.moves) {
    if (s.phase !== 'battle') break;
    Engine.applyMove(s, mv);
    // Under coordinated turns a quiet first move keeps the turn: the turn's end is asked for.
    if (s.phase === 'battle' && s.turn === (plies % 2 ? 'enemy' : 'player') && Engine.canAction(s, s.turn, 'endTurn')) Engine.useAction(s, s.turn, 'endTurn', null);
    plies++;
    chain = Engine.hashOf(chain, JSON.stringify(s));
  }
  return record(Engine, s, plies, chain);
}

module.exports = { fights, makeFight, step, play, POSITIONS, position, playPosition, ARMY7, CORE, ALL, SETS };

if (require.main === module) {
  const dir = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'js'));
  const Engine = require(path.join(dir, 'engine.js'));
  const out = { taken: 'before the victory registry (6 Dec 2026)', fights: [], positions: [] };
  for (const spec of fights()) out.fights.push(Object.assign({ spec }, play(Engine, spec)));
  for (const id of Object.keys(POSITIONS)) for (const combat of [{}, { coord: 1 }]) out.positions.push(Object.assign({ id, combat }, playPosition(Engine, id, combat)));
  fs.writeFileSync(path.join(__dirname, 'victory-classic.json'), JSON.stringify(out, null, 0) + '\n');
  const reasons = {};
  for (const f of out.fights.concat(out.positions)) reasons[f.reason || f.phase] = (reasons[f.reason || f.phase] || 0) + 1;
  console.log(out.fights.length, 'fights,', out.positions.length, 'positions', JSON.stringify(reasons));
}
