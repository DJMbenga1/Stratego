'use strict';
/* Runs many descents or fights across worker threads and writes the records as JSON.
 * node tools/playbot/batch.js --mode descent --kind smart --runs 40 --seed 1 --out results.json [--cfg '{"mask":"none"}']
 * node tools/playbot/batch.js --mode fight --floor 3 --node fight --kind smart --runs 60 --out f3.json
 * node tools/playbot/batch.js ... --horrors legacy   (the horrors on the reference scorer; --skill N forces their skill;
 *   --search X scales their look-ahead's playouts, 0 for none)
 * node tools/playbot/batch.js ... --classic (or --combat classic)   (the classic combat rules; or --cfg '{"combat":{"coord":1}}' for named
 *   rules; by default every fight plays the game's combat rules, Run.combatOf)
 * node tools/playbot/batch.js ... --flags classic   (the rules' flags, Run.setFlags, a comma list: every flag is a base rule, so
 *   by default a descent plays them all; 'classic' plays none, '-rewardEconomy' names one off, 'classic,grants' only that one)
 * node tools/playbot/batch.js ... --variant   (the expedition sets out as its variant, where the accessions open it)
 * node tools/playbot/batch.js ... --unlocks none   (deal only what a new player is dealt; by default every accession of the
 *   register is dealt, as the owner plays: docs/ACCESSIONS.md)
 */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');
const fs = require('fs');

if (isMainThread) {
  const args = {};
  // --classic and --variant stand alone (no value); every other flag takes one.
  for (let i = 2; i < process.argv.length; i++) {
    const k = process.argv[i].replace(/^--/, '');
    if (k === 'classic' || k === 'variant') { args[k] = true; continue; }
    args[k] = process.argv[++i];
  }
  const runs = +args.runs || 20, seed0 = +args.seed || 1, threads = Math.min(+args.threads || os.cpus().length, runs);
  const cfg = args.cfg ? JSON.parse(args.cfg) : {};
  // The horrors' flags (docs/AI.md 8): --horrors legacy|new (legacy: the reference scorer, for a matched A/B), --skill N.
  if (args.horrors) cfg.horrors = args.horrors;
  if (args.skill != null) cfg.skill = +args.skill;
  if (args.search != null) cfg.search = +args.search;   // --search 0: the horrors play one ply (a quick batch)
  if (args.temper) cfg.temper = args.temper;
  if (args.style) cfg.style = args.style;   // --style heavy|swarm: the player's bot pushes its 6s and 7s, or its 1s to 3s (players.js STYLE)   // --temper hungry|patient|searching|cunning: every fight's temperament, masters' too (P8)
  if (args.terror != null) cfg.terror = +args.terror;   // --terror n: the descent sets out at Terror n
  if (args['terror-only'] != null) cfg.terrorSet = [+args['terror-only']];   // --terror-only n: that rule alone
  if (args.combat === 'classic' || args.classic) cfg.combat = {};   // --combat classic (or --classic): the fights play the classic combat rules
  // --unlocks none: only what a new player is dealt (docs/ACCESSIONS.md); the default deals every accession, as the owner plays.
  if (cfg.unlocks == null) cfg.unlocks = args.unlocks === 'none' ? null : 'all';
  if (args.variant) cfg.variant = true;   // --variant: the expedition sets out as its variant (the Colour Party, the Excavation...)
  if (args.flags) cfg.flags = String(args.flags).split(',').filter(Boolean);   // --flags classic: the classic rules' flags (none)
  const jobs = Array.from({ length: runs }, (_, i) => seed0 + i);
  const results = [];
  let next = 0, done = 0;
  const t0 = Date.now();
  for (let w = 0; w < threads; w++) {
    const worker = new Worker(__filename, { workerData: { mode: args.mode || 'descent', kind: args.kind || 'smart', cfg, floor: +args.floor || 1, node: args.node || 'fight' } });
    const feed = () => { if (next < jobs.length) worker.postMessage(jobs[next++]); else worker.postMessage(null); };
    worker.on('message', r => {
      results.push(r); done++;
      if (done % Math.max(1, Math.floor(runs / 10)) === 0) process.stderr.write(`${done}/${runs} ${Math.round((Date.now() - t0) / 1000)}s\n`);
      feed();
    });
    worker.on('error', e => { console.error(e); process.exitCode = 1; });
    worker.on('exit', () => { if (done === runs) { fs.writeFileSync(args.out || 'results.json', JSON.stringify(results)); } });
    feed();
  }
} else {
  const { playDescent, playFloorFight } = require('./sim.js');
  parentPort.on('message', seed => {
    if (seed == null) return process.exit(0);
    try {
      const r = workerData.mode === 'fight'
        ? Object.assign(playFloorFight(seed, workerData.floor, workerData.kind, workerData.cfg, workerData.node), { seed })
        : playDescent(seed, workerData.kind, workerData.cfg);
      parentPort.postMessage(r);
    } catch (e) {
      parentPort.postMessage({ seed, error: String(e && e.stack || e) });
    }
  });
}
