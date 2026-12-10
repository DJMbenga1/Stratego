'use strict';
/* Shared helpers for the AI pass's tests (docs/AI.md 7): seeded fights played by the frozen reference AI, from which
 * real views are taken, and a stress set of views with many public rules. Nothing here is a test by itself. */
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const REF = require('./fixtures/ai-ref.js');

const EXTRA = { 1: [], 2: ['seer', 'runner'], 3: ['seer', 'runner', 'martyr', 'captain'], 4: ['seer', 'runner', 'martyr', 'captain', 'sapper'],
  5: ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner'], 6: ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner', 'mine', 'captain'] };

/* A run standing in a fight's lineup on `floor` (kind 'fight', 'elite' or 'boss'), with the playbot's standard extras.
 * opts.combat: the combat rules the fight plays instead of the game's (Run.combatOf), {} for the classic rules. */
function fightRun(seed, opts) {
  opts = opts || {};
  const floor = opts.floor || 1, kind = opts.kind || 'fight';
  const run = Run.newRun(Object.assign({ seed, start: opts.start || 'grandarmy' }, opts.combat ? { combat: opts.combat } : {}));
  run.act = floor; run.newFloor = false;
  // The kit's fights test the horrors, the ordeals and the rules, and its views and fixtures predate the starting
  // tactics (docs/ENGINE_REWORK.md section 11): they set out with none unless asked (opts.kit: the expedition's own;
  // opts.tactics: these). test/starting-tactics.test.js plays the tactics themselves.
  run.tactics = opts.tactics ? opts.tactics.slice() : opts.kit ? run.tactics : [];
  for (const id of opts.relics || []) Run.giveRelic(run, id);
  for (const t of EXTRA[floor]) Run.addUnit(run, t);
  if (opts.boss) run.bosses = Object.assign({}, run.bosses, { [floor]: opts.boss });
  // A master's ordeal set by hand (the ordeals' tests): { [floor]: { id } } on its master.
  if (opts.ordeal && run.ordeals) run.ordeals[floor] = { id: opts.ordeal, second: null, boss: run.bosses[floor] };
  run.map.rows[0][0].kind = kind === 'boss' ? 'fight' : kind;
  if (kind === 'boss') { run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); }
  else Run.enterNode(run, run.map.rows[0][0].id);
  return run;
}

/* Lock the lineup and begin the battle. */
function begin(run) {
  if (Run.inLineup(run)) Run.lockLineup(run);
  Run.beginFight(run);
  return run.fight.game;
}

/* Plays a fight with the reference AI on both sides for at most `plies`, calling each(g) before every horror move
 * (return false to stop). The player's moves and the horrors' come from their own seeded streams. */
function playRef(run, plies, each, seed) {
  const g = run.fight.game, rp = Engine.makeRng((seed || 1) * 7919 >>> 0), re = Engine.makeRng((seed || 1) * 104729 >>> 0);
  for (let i = 0; i < plies && g.phase === 'battle'; i++) {
    if (g.turn === 'player') {
      const m = REF.chooseMove(Engine.viewFor(g, 'player'), { rng: rp });
      if (!m) break;
      Engine.applyMove(g, m);
    } else {
      if (each && each(g) === false) break;
      const m = REF.chooseMove(Engine.viewFor(g, 'enemy'), { rng: re });
      if (!m) break;
      Engine.applyMove(g, m);
    }
  }
  return g;
}

const STARTS = ['grandarmy', 'dig', 'burglars', 'order', 'kennel', 'asylum', 'works'];
/* n horror views from seeded fights over every expedition and floor, taken every `every` horror moves (combat: as
 * fightRun's opts.combat). */
function recordedViews(n, every, combat) {
  const out = [];
  every = every || 5;
  for (let k = 0; out.length < n && k < 400; k++) {
    const start = STARTS[k % STARTS.length], floor = 1 + (k % 6), kind = k % 5 === 4 ? 'boss' : k % 5 === 3 ? 'elite' : 'fight';
    let run;
    try { run = fightRun(1000 + k, { start, floor, kind, combat }); begin(run); } catch (e) { continue; }
    let j = 0;
    playRef(run, 60, g => { if (j++ % every === 0 && out.length < n) out.push({ g: JSON.parse(JSON.stringify(g)), view: Engine.viewFor(g, 'enemy') }); }, k + 1);
  }
  return out;
}

/* Stress views: positions from fights where the player holds many public rules at once (relics that bend fights). */
const STRESS_RELICS = [['pincer', 'iron_resolve'], ['soft_shoes', 'forced_march'], ['false_colors', 'shell_game'], ['last_dispatch', 'turned_eye'],
  ['vengeance', 'conscription'], ['elastic_defense', 'covered_pit'], ['counterintelligence', 'tripwire'], ['salt_circle', 'engineers_kit', 'walking_wards'],
  ['pincer', 'pincer', 'twin_glass', 'lantern'], ['prodding_rod', 'deep_recon', 'scout_report']];
function stressViews(n, combat) {
  const out = [];
  const ids = new Set(Object.keys(C.RELICS || {}));
  for (let k = 0; out.length < n && k < 400; k++) {
    const set = STRESS_RELICS[k % STRESS_RELICS.length].filter(id => ids.has(id));
    let run;
    try { run = fightRun(5000 + k, { start: STARTS[(k * 3) % STARTS.length], floor: 1 + ((k * 5) % 6), relics: set, combat }); begin(run); } catch (e) { continue; }
    // Underdogs is an engine rule no expedition holds now (the Kennel's Scent took its place, docs/EXPEDITION_AUDIT.md);
    // the fast port still branches on it, so the Kennel's fights here hold it, to keep that path compared.
    if (run.startId === 'kennel') run.fight.game.mods.player.underdogs = true;
    let j = 0;
    playRef(run, 80, g => { if (j++ % 7 === 3 && out.length < n) out.push({ g: JSON.parse(JSON.stringify(g)), view: Engine.viewFor(g, 'enemy') }); }, k + 11);
  }
  return out;
}

/* A 6x6 board with no water: both lists of { type, r, c, shown }, the horrors to move. */
function position(player, enemy, opts) {
  opts = opts || {};
  const count = list => { const a = {}; for (const x of list) a[x.type] = (a[x.type] || 0) + 1; return a; };
  const s = Engine.createGame({ cols: 6, rows: 6, deployRows: 2, maxTurns: 60, lakes: opts.lakes || [], armies: { player: count(player), enemy: count(enemy) }, mods: opts.mods || {} });
  // Placed in each side's rows first (placement allows nothing else), then stood where the position wants them.
  const zone = side => { const out = [], [a, b] = Engine.zoneRows(s, side); for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) out.push({ r, c }); return out; };
  const zp = zone('player'), ze = zone('enemy');
  Engine.placeArmy(s, 'player', player.map((x, i) => ({ type: x.type, r: zp[i].r, c: zp[i].c })));
  Engine.placeArmy(s, 'enemy', enemy.map((x, i) => ({ type: x.type, r: ze[i].r, c: ze[i].c })));
  Engine.startBattle(s);
  const placed = (side, z, list) => list.map((x, i) => [s.pieces.find(q => q.owner === side && q.r === z[i].r && q.c === z[i].c), x]);
  for (const [q, x] of placed('player', zp, player).concat(placed('enemy', ze, enemy))) { q.r = x.r; q.c = x.c; }
  for (const x of player.concat(enemy)) {
    const p = s.pieces.find(q => q.r === x.r && q.c === x.c);
    if (x.shown) { p.revealed = true; p.seen = 'fight'; }
    if (x.moved) p.moved = true;
  }
  s.turn = 'enemy';
  s.turnCount = opts.turn || 1;
  return s;
}

module.exports = { position, fightRun, begin, playRef, recordedViews, stressViews, STARTS, REF };
