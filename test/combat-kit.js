'use strict';
/* Fights for the combat-rule tests (docs/COMBAT.md): any expedition, floor, kind, temperament and army stage, with
 * exactly the combat rules named (cfg.combat: { coord: true, ... }; none named: the classic rules), built the way a
 * descent builds its fights (Run.newRun, Run.setupFight). The army builds are the playtest bot's
 * (tools/playbot/battlefield.js). */
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const BUILDS = {
  grandarmy: { recruits: ['captain', 'colonel', 'major', 'sapper', 'seer', 'runner'], relics: ['professional_army', 'forced_march'] },
  dig: { recruits: ['sapper', 'sapper', 'sapper', 'runner', 'seer', 'major'], relics: ['engineers_union', 'engineers_kit', 'deep_recon'], ability: ['sapper', 'wary'] },
  burglars: { recruits: ['assassin', 'assassin', 'runner', 'runner', 'sapper', 'seer'], relics: ['soft_shoes', 'false_colors', 'scout_report'], ability: ['assassin', 'shade'] },
  order: { recruits: ['martyr', 'martyr', 'runner', 'seer', 'sapper', 'captain'], relics: ['conscription', 'captured_orders'], rites: ['quietMind', 'lateHour'] },
  kennel: { recruits: ['runner', 'runner', 'runner', 'runner', 'assassin', 'assassin', 'seer'], relics: ['conscription', 'human_wave'], ability: ['runner', 'fleet'] },
  asylum: { recruits: ['seer', 'seer', 'assassin', 'captain', 'sapper', 'runner'], relics: ['scout_report', 'deep_recon', 'last_dispatch'], ability: ['seer', 'wary'] },
  works: { recruits: ['colonel', 'colonel', 'colonel', 'sapper', 'captain', 'runner'], relics: ['engineers_kit', 'engineers_union', 'breakthrough'], ability: ['sapper', 'wary'] },
  watch: { recruits: ['mine', 'mine', 'mine', 'sapper', 'captain', 'runner'], relics: ['iron_foundry', 'surveyors_pegs', 'tripwire'], ability: ['mine', 'warden'] },
};
const STARTS = Object.keys(BUILDS).filter(id => C.STARTS[id]);
const ALL = { coord: true, exploit: true, probe: true, support: true, swap: true, forwardDeploy: true, pressure: true, manuscript: true, shelves: true, intent: true };

/* cfg: { start, act, kind ('fight' | 'elite' | 'boss'), boss, temper, army ('opening' | 'moderate' | 'full'), sanity,
 * terror, combat }. Returns the run at the fight's lineup step. */
function buildFight(cfg, seed) {
  cfg = Object.assign({ start: 'grandarmy', act: 1, kind: 'fight', army: 'opening', terror: 0 }, cfg || {});
  const combat = {};
  for (const [k, v] of Object.entries(cfg.combat || {})) if (v) combat[k] = 1;
  const run = Run.newRun({ seed: seed >>> 0 || 1, start: cfg.start, terror: cfg.terror, combat, flags: cfg.flags });
  run.act = cfg.act;
  if (cfg.temper) run.aiTemperForce = cfg.temper;
  const B = BUILDS[cfg.start] || BUILDS.grandarmy;
  if (cfg.army === 'moderate') {
    for (const t of B.recruits.slice(0, 3)) Run.addUnit(run, t);
    Run.giveRelic(run, B.relics[0]);
  } else if (cfg.army === 'full') {
    const count = cfg.start === 'kennel' ? 13 : Math.max(0, 14 - run.army.length);
    for (let n = 0; n < count; n++) Run.addUnit(run, B.recruits[n % B.recruits.length]);
    for (const id of B.relics) Run.giveRelic(run, id);
    Run.giveRelic(run, 'twin_glass');
    Run.giveRelic(run, 'copying_press');
    if (B.ability) for (const u of run.army.filter(u => u.type === B.ability[0])) u.quirks.push(B.ability[1], B.ability[1]);
    if (B.rites) run.ritebook.push(...B.rites);
  }
  if (cfg.sanity != null) { run.sanity = cfg.sanity; run.maxSanity = Math.max(run.maxSanity, cfg.sanity); }
  if (cfg.kind === 'boss' && cfg.boss) {
    run.bosses[cfg.act] = cfg.boss;
    run.ordeals = Run.dealOrdeals(run);
  }
  // The node id is only hashed for the encounter; 'lab' keeps the fights the recorded fixtures were made from.
  Run.setupFight(run, { id: 'lab', kind: cfg.kind });
  return run;
}
const posKey = g => g.pieces.filter(p => p.alive).map(p => p.id + ':' + p.r + ',' + p.c + (p.revealed ? '!' : '')).sort().join(' ');
/* Where a fight stands: phase, turn, round, result, every living piece's square and face, the fallen. */
function stateHash(g) {
  return Engine.hashOf(g.phase, g.turn, g.turnCount, g.winner || '', g.reason || '', posKey(g),
    g.pieces.filter(p => !p.alive).map(p => p.id).sort().join(','));
}

module.exports = { BUILDS, STARTS, ALL, buildFight, stateHash };
