'use strict';
/* Fixed-lineup fights (docs/ROGUELIKE.md 4.6, pass 3's first style check): each style's lineup, fielded whole,
 * against the host it meets on a floor's ordinary fights, with the game's one-ply AI on both sides (the naive
 * player) and the turn limit scored by strength share, as docs/AUDIT-ARMY-LIMIT.md ran them.
 *   node tools/playbot/lineups.js --floor 2 --runs 40 [--styles start,swarm,...] [--seed 1] [--party grandarmy] [--tune JSON] [--out f2.json]
 * Prints, per style: pieces, strength fielded (S) and of the horror movers met, fights won, timeouts.
 * Targets: every style within 15 points of the starting party, at most 25 points between the best and the worst. */
const Engine = require('../../js/engine.js');
const C = require('../../js/content.js');
const Run = require('../../js/run.js');
const { makePlayer } = require('./players.js');
const { playFight } = require('./sim.js');

// Each style as a lineup of 13 (the elite 10), as section 4.6 describes it; [type, ability] pairs for abilities.
const STYLES = {
  start: { party: true },                                       // the party's own starting 13
  swarm: { units: ['colonel', 'major', 'sapper', 'sapper', 'sapper', 'runner', 'runner', 'runner', 'runner', 'seer', 'seer', 'assassin', 'martyr'] },
  elite: { units: ['warlord', 'captain', 'captain', 'colonel', 'colonel', 'major', 'sapper', 'sapper', 'assassin', 'runner'] },
  fortress: { units: ['warlord', 'captain', 'colonel', 'major', 'sapper', 'sapper', 'runner', 'runner', 'assassin', 'mine', 'mine', 'mine', 'mine'], quirks: [['mine', 'barbed']] },
  raiders: { units: ['captain', 'colonel', 'major', 'major', 'sapper', 'sapper', 'runner', 'runner', 'runner', 'runner', 'runner', 'assassin', 'mine'],
    quirks: [['colonel', 'quick'], ['major', 'quick'], ['runner', 'fleet'], ['runner', 'fleet']], relics: ['soft_shoes'] },
  scouts: { units: ['captain', 'colonel', 'major', 'sapper', 'sapper', 'sapper', 'seer', 'seer', 'seer', 'runner', 'runner', 'runner', 'mine'], relics: ['prodding_rod', 'transmission'] },
  liars: { party: true, relics: ['many_faces'], mask: 'combo' },
  officers: { units: ['warlord', 'captain', 'captain', 'captain', 'colonel', 'colonel', 'colonel', 'colonel', 'major', 'major', 'major', 'sapper', 'sapper'] },
};

function fixedFight(style, floor, seed, party) {
  const S = STYLES[style];
  const run = Run.newRun({ seed, start: party || 'grandarmy' });
  run.act = floor; run.newFloor = false;
  if (!S.party) {
    run.army = [];
    for (const t of S.units) Run.addUnit(run, t);
  }
  for (const [t, q] of S.quirks || []) { const u = run.army.find(x => x.type === t && !x.quirks.length); if (u) u.quirks.push(q); }
  for (const id of S.relics || []) Run.giveRelic(run, id);
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  // Every piece takes the field (the roster is the lineup).
  for (const u of run.army) if (run.fight.lineup.indexOf(u.uid) < 0) Run.benchAdd(run, u.uid);
  const player = makePlayer('naive', { mask: S.mask || 'none', bait: false });
  return playFight(run, player, Engine.makeRng(seed * 40503 >>> 0));
}

if (require.main === module) {
  const args = {};
  for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
  const floor = +args.floor || 2, runs = +args.runs || 40, seed0 = +args.seed || 1;
  const styles = (args.styles || Object.keys(STYLES).join(',')).split(',');
  // --tune '{"EMPTY_S":2,"SCALE_S":{...}}' tries other numbers for this run only (the run reads them from Content).
  if (args.tune) Object.assign(C, JSON.parse(args.tune));
  const out = {};
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  for (const st of styles) {
    const F = [];
    for (let i = 0; i < runs; i++) F.push(fixedFight(st, floor, seed0 + i, args.party));
    out[st] = F.map(f => ({ won: f.won, timeout: f.timeout, S: f.S, met: f.met, bound: f.bound, fielded: f.fielded, theirs: f.theirs, turns: f.turns }));
    console.log(`F${floor} ${st.padEnd(9)} pieces ${F[0].fielded} S ${avg(F.map(f => f.S)).toFixed(1)} met ${avg(F.map(f => f.met)).toFixed(1)} horrors ${avg(F.map(f => f.theirs - 1)).toFixed(1)} won ${pct(F.filter(f => f.won).length, F.length)}% timeouts ${pct(F.filter(f => f.timeout).length, F.length)}% floor minimum binds ${pct(F.filter(f => f.bound === 'min').length, F.length)}%`);
  }
  if (args.out) require('fs').writeFileSync(args.out, JSON.stringify(out));
}

module.exports = { STYLES, fixedFight };
