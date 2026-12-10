'use strict';
/* Roguelike pass 3, the bot stage (docs/ROGUELIKE.md 4.3, 4.6 and 8): the playtest bot chooses who takes the field from
 * what the lineup step shows (its roster, its relics, the floor and the horrors' army each lineup meets), records
 * what it fielded and met, and the fixed-lineup harness plays each style of section 4.6. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const Players = require('../tools/playbot/players.js');
const Sim = require('../tools/playbot/sim.js');
const { INFO } = Engine;

const EXTRA = ['seer', 'runner', 'martyr', 'captain', 'mine', 'sapper', 'warlord', 'colonel', 'runner', 'assassin', 'major', 'mine'];
function atLineup(seed, floor, extra, kind, start) {
  const run = Run.newRun({ seed, start: start || 'grandarmy' });
  run.act = floor; run.newFloor = false;
  for (const t of extra || []) Run.addUnit(run, t);
  run.map.rows[0][0].kind = kind || 'fight';
  if (kind === 'boss') { run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); }
  else Run.enterNode(run, run.map.rows[0][0].id);
  return run;
}
const types = run => run.fight.lineup.map(uid => run.army.find(u => u.uid === uid).type);

test('the bot fields from its roster, within the cap, with a mover and a 3, the same way twice, reading no weight', () => {
  // The weights and the budget are hidden: the bot's choice may not touch them (Run's own scaling calls its internal
  // functions, so the exported ones can be made to throw).
  const us = Run.unitStrength, hb = Run.hostBudget;
  Run.unitStrength = () => { throw new Error('the bot read a weight'); };
  Run.hostBudget = () => { throw new Error('the bot read the budget'); };
  try {
    for (const floor of [1, 3, 5]) {
      const run = atLineup(40 + floor, floor, EXTRA);
      const twin = JSON.parse(JSON.stringify(run));
      const host0 = JSON.stringify(run.fight.host), rng0 = run.rngState;
      const chosen = Players.fieldLineup(run, {});
      assert.ok(chosen.length >= 1 && chosen.length <= C.CAP, String(chosen.length));
      assert.ok(chosen.every(uid => run.army.some(u => u.uid === uid)), 'only roster pieces');
      assert.equal(new Set(chosen).size, chosen.length, 'no piece twice');
      assert.ok(types(run).some(t => INFO[t].mover), 'a piece that moves');
      assert.ok(types(run).indexOf('sapper') >= 0, 'a 3 to clear their traps');
      assert.equal(Run.lockWhy(run), null);
      // Choosing draws nothing and changes nothing but the lineup.
      assert.equal(JSON.stringify(run.fight.host), host0);
      assert.equal(run.rngState, rng0);
      assert.deepEqual(Players.fieldLineup(twin, {}).slice().sort(), chosen.slice().sort(), 'deterministic');
    }
  } finally { Run.unitStrength = us; Run.hostBudget = hb; }
});

test('the bot answers the host it would meet: a lineup is worth its pieces less the horrors it brings', () => {
  const run = atLineup(7, 3, EXTRA);
  const units = run.fight.lineup.map(uid => run.army.find(u => u.uid === uid));
  const host = Run.hostFor(run, run.fight.lineup);
  const v = Players.lineupScore(run, units, host, {});
  // More horrors, or a stronger one, is worth less.
  assert.ok(Players.lineupScore(run, units, Object.assign({}, host, { major: (host.major || 0) + 1 }), {}) < v);
  assert.ok(Players.lineupScore(run, units, Object.assign({}, host, { runner: (host.runner || 0) + 1 }), {}) < v);
  // A 3 is worth more while the other side has traps, but only as many 3s as there are traps.
  const three = { banner: 1, sapper: 1 }, seven = { banner: 1, sapper: 7 };
  const noTrap = Players.lineupScore(run, units.filter(u => u.type !== 'mine'), three, {}) - Players.lineupScore(run, units.filter(u => u.type !== 'mine'), seven, {});
  const oneTrap = Players.lineupScore(run, units, three, {}) - Players.lineupScore(run, units, seven, {});
  assert.ok(Math.abs(oneTrap - noTrap) < 1.2, `a trap does not make every horror 3 dearer (${noTrap} vs ${oneTrap})`);
  // Without a 3 the lineup cannot clear the traps round their Volume.
  const no3 = units.filter(u => u.type !== 'sapper');
  assert.ok(Players.lineupScore(run, no3, host, {}) < Players.lineupScore(run, units, host, {}));
});

test('across floors and rosters the bot fields a trap in at least half its lineups, and sometimes leaves places empty', () => {
  let owned = 0, withTrap = 0, short = 0, full = 0;
  for (let seed = 1; seed <= 12; seed++) for (const floor of [1, 2, 3, 4, 5]) {
    const run = atLineup(seed * 7, floor, EXTRA.slice(0, 2 + (seed % 10)), seed % 4 === 0 ? 'elite' : 'fight', ['grandarmy', 'dig', 'kennel', 'works'][seed % 4]);
    Players.fieldLineup(run, {});
    if (run.army.some(u => u.type === 'mine')) { owned++; if (types(run).indexOf('mine') >= 0) withTrap++; }
    if (run.fight.lineup.length < C.CAP) short++; else full++;
  }
  assert.ok(withTrap >= owned / 2, `a trap in ${withTrap} of ${owned}`);
  assert.ok(short > 0 && full > 0, `short ${short}, full ${full}`);
});

test('the Floor VI copy and a master grow with the lineup the bot chooses, and the fight locks and starts', () => {
  for (const [floor, seed] of [[2, 3], [6, 4]]) {
    const run = atLineup(seed, floor, EXTRA, 'boss');
    Players.makePlayer('smart', { mask: 'none' }).lineup(run);
    const host = Run.hostFor(run, run.fight.lineup);
    assert.ok(Run.lockLineup(run));
    assert.deepEqual(run.fight.game.armies.enemy, host, 'the fight meets the host the bot priced');
    assert.ok(Run.beginFight(run));
  }
});

test('telemetry records pieces fielded, places empty, traps, the strength fielded and met, what bound it, and the style', () => {
  const t = Sim.playFloorFight(77, 3, 'smart', { start: 'grandarmy', samples: 1, depth: 2, width: 3 });
  for (const k of ['fielded', 'empty', 'traps', 'rosterTraps', 'roster', 'S', 'H', 'met', 'bound', 'style']) assert.ok(k in t, k);
  assert.equal(t.fielded + t.empty, C.CAP);
  assert.equal(t.fielded, t.mine - 1, 'the lineup is the army on the board, less the Volume');
  assert.ok(t.S > 0 && t.met > 0 && t.H === null);
  assert.equal(t.bound, 'preset');
  assert.ok(['fortress', 'elite', 'swarm', 'liars', 'raiders', 'scouts', 'line'].indexOf(t.style) >= 0, t.style);
  // The naive bot keeps the run's default lineup.
  const n = Sim.playFloorFight(77, 1, 'naive', { start: 'grandarmy' });
  assert.equal(n.fielded, C.STARTS.grandarmy.units.length);
});

test('a lineup’s style follows what fills its places', () => {
  const u = (...ts) => ts.map(t => ({ type: t, quirks: [] }));
  const base = ['warlord', 'captain', 'colonel', 'major', 'sapper', 'sapper', 'runner', 'runner', 'runner', 'seer', 'assassin', 'martyr', 'mine'];
  assert.equal(Players.styleOf(u(...base), [], 0), 'line');
  assert.equal(Players.styleOf(u(...base.slice(0, 10), 'mine', 'mine', 'mine'), [], 0), 'fortress');
  assert.equal(Players.styleOf(u(...base.slice(0, 10)), [], 0), 'elite');
  assert.equal(Players.styleOf(u('colonel', 'major', 'sapper', 'sapper', 'sapper', 'runner', 'runner', 'runner', 'runner', 'seer', 'seer', 'assassin', 'martyr'), [], 0), 'swarm');
  assert.equal(Players.styleOf(u(...base), ['many_faces'], 0), 'liars');
  assert.equal(Players.styleOf(u(...base), [], 3), 'liars');
  assert.equal(Players.styleOf(u(...base), ['pallid_mask'], 1), 'line', 'the start\u2019s one disguise is not a style');
  assert.equal(Players.styleOf(u(...base), ['pincer', 'vengeance'], 0), 'raiders');
  assert.equal(Players.styleOf(u(...base), ['scout_report', 'captured_orders'], 0), 'scouts');
});

test('analyze prints fielding per floor and flags a style that stalls', () => {
  const { fielding } = require('../tools/playbot/analyze.js');
  const out = [], log = console.log;
  console.log = (...a) => out.push(a.join(' '));
  const f = (style, timeout) => ({ floor: 2, kind: 'fight', won: true, timeout, fielded: 12, empty: 1, traps: 1, rosterTraps: 1, roster: 15, S: 24, H: 21, met: 20.5, bound: 'scale', style });
  try { fielding(null, Array.from({ length: 10 }, (_, i) => f('elite', i < 2)).concat(Array.from({ length: 10 }, () => f('line', false)))); } finally { console.log = log; }
  const s = out.join('\n');
  assert.match(s, /F2 \(20\): 12\.0 \| 1\.0/);
  assert.match(s, /elite 10 won 100% timeouts 20% STALL/);
  assert.doesNotMatch(s, /line 10 won 100% timeouts 0% STALL/);
});

test('the fixed-lineup harness plays each style of section 4.6 whole', () => {
  const { STYLES, fixedFight } = require('../tools/playbot/lineups.js');
  for (const st of Object.keys(STYLES)) {
    const t = fixedFight(st, 2, 5);
    const n = STYLES[st].units ? STYLES[st].units.length : C.STARTS.grandarmy.units.length;
    assert.equal(t.fielded, n, st);
    assert.ok(typeof t.won === 'boolean');
  }
});

test('with cfg.hunt, late in a fight the search also looks at the moves that go for the likeliest Volume, and not before', () => {
  const run = atLineup(9, 2, []);
  Run.lockLineup(run); Run.beginFight(run);
  const g = run.fight.game;
  const AI = require('../js/ai.js');
  const opening = g.openingArmy.enemy;
  const at = fraction => {
    g.openingArmy.enemy = Math.ceil(opening / (1 - fraction));
    const view = Engine.viewFor(g, 'player'), belief = Players.playerBelief(g);
    const scored = AI.scoreMoves(view, { rng: Engine.makeRng(1), noise: false });
    return { view, belief, list: Players.huntApproach(view, belief, scored, { hunt: 8 }) };
  };
  assert.deepEqual(at(0).list, [], 'not early');
  { const x = at(0.4); assert.deepEqual(Players.huntApproach(x.view, x.belief, AI.scoreMoves(x.view, { rng: Engine.makeRng(1), noise: false }), {}), [], 'off by default'); }
  const { view, belief, list } = at(0.4);
  assert.ok(list.length >= 1, 'a hunting move late on');
  // Its step brings a piece nearer the hidden horror most likely to be the Volume (read from the player's belief).
  let target = null, tp = 0;
  for (const q of view.pieces) if (q.owner === 'enemy' && q.alive && !q.revealed) { const p = (belief.pieces[q.id].probs || {}).banner || 0; if (p > tp) { tp = p; target = q; } }
  const step = list.find(x => !x.m.attack);
  const me = view.pieces.find(p => p.id === step.m.pieceId);
  const d = (r, c) => Math.abs(target.r - r) + Math.abs(target.c - c);
  assert.ok(d(step.m.r, step.m.c) < d(me.r, me.c));
});

// The relic audit's part 5b: the Engineers’ Union Token merged into the Engineer’s Kit (a Fortify use for each 3 fielded,
// a copy) and Surveyor’s Pegs into the Key-Shaped Casting Die (one forward trap for every two traps fielded, a copy).
test('composition relics read the actual deployment, stack through Twin Glass, and survive reload', () => {
  const run = Run.newRun({ seed: 114, start: 'grandarmy' });
  assert.ok(!Run.relicPool(run, 'rare').includes('iron_foundry'));
  run.act = 4;
  assert.ok(Run.relicPool(run, 'rare').includes('iron_foundry'));
  for (const type of ['sapper', 'sapper', 'mine', 'mine', 'mine']) Run.addUnit(run, type);
  for (const id of ['engineers_kit', 'engineers_kit', 'iron_foundry', 'twin_glass', 'copying_press']) Run.giveRelic(run, id);
  Run.setupFight(run, { id: 'payoff', kind: 'fight' });
  const host = Run.hostFor(run);
  const start = Run.armyProgress(run);
  assert.equal(start.starting, 6);
  assert.equal(start.owned, 11);
  const preview = Run.previewGame(run);
  assert.equal(preview.mods.player.abilityMult, 4);
  // Two Kits doubled by the Glass: four copies, so 4 a 3 fielded (three 3s) and the Kit's own 4.
  assert.equal(preview.mods.player.unionFortify, 12);
  assert.equal(preview.mods.player.fortify, 16);
  // One Die doubled: two forward for every two of the four traps fielded.
  assert.equal(preview.mods.player.forwardTraps, 4);
  assert.equal(preview.mods.player.foundryTraps, 4);
  const saved = Run.sanitize(JSON.parse(JSON.stringify(run)));
  const remove = saved.army.filter(u => u.type === 'sapper' || u.type === 'mine').slice(0, 3);
  for (const u of remove) assert.ok(Run.benchRemove(saved, u.uid));
  assert.deepEqual(Run.hostFor(saved), host);
  const changed = Run.previewGame(saved);
  assert.ok(changed.mods.player.unionFortify < preview.mods.player.unionFortify);
  assert.ok(changed.mods.player.forwardTraps < preview.mods.player.forwardTraps);
  // Two 3s and a trap left the field: one 3 (4 uses) and three traps (one pair: two forward).
  assert.equal(changed.mods.player.unionFortify, 4);
  assert.equal(changed.mods.player.forwardTraps, 2);
  assert.ok(Run.lockLineup(run));
  const game = run.fight.game;
  const trap = game.pieces.find(p => p.owner === 'player' && p.type === 'mine');
  const from = { r: trap.r, c: trap.c };
  const destinations = Array.from({ length: game.rows * game.cols }, (_, i) => ({ r: Math.floor(i / game.cols), c: i % game.cols }));
  const to = destinations.find(sq => Engine.middleDeploy(game, sq.r, sq.c) && Engine.canSwapInZone(game, 'player', from, sq));
  assert.ok(to && Engine.swapInZone(game, 'player', from, to));
  Run.beginFight(run);
  assert.equal(trap.revealed, true);
  assert.equal(game.uses.player.fortify, 16);
  const view = Engine.viewFor(game, 'enemy');
  assert.equal(Engine.byId(view, trap.id).type, 'mine');
});

test('waiting Kennel pieces never supply opening composition bonuses', () => {
  const run = Run.newRun({ seed: 16, start: 'kennel' });
  run.act = 4;
  while (run.army.length < Run.boardRoom(run.act)) Run.addUnit(run, 'runner');
  Run.giveRelic(run, 'engineers_union');
  Run.giveRelic(run, 'iron_foundry');
  Run.setupFight(run, { id: 'waiting', kind: 'fight' });
  const opening = Run.previewGame(run).mods.player;
  for (const t of ['sapper', 'mine', 'mine']) assert.ok(Run.benchAdd(run, Run.addUnit(run, t).uid));
  const expanded = Run.previewGame(run).mods.player;
  assert.equal(expanded.kennel.length, 3);
  assert.equal(expanded.unionFortify, opening.unionFortify);
  assert.equal(expanded.foundryTraps, opening.foundryTraps);
});
