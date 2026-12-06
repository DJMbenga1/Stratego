'use strict';
/* The combat rules against the classic rules, on matched seeds (docs/combat-results/REPORT.md).
 *
 * Every job is played twice, once under the game's own rules (the combat rules, Run.combatOf: the default) and once
 * under the classic rules (Run.newRun({ combat: {} })), from the same seed, expedition, floor, kind and army. The
 * records (tools/playbot/sim.js playFight, with its t.cmb block) are appended as JSON lines to --out, one per job and
 * arm, so a long batch can be stopped and resumed (jobs already in the file are skipped). Each job runs in a process of
 * its own pool (child_process), so the horrors' decision CPU time (process.cpuUsage) is that job's alone.
 *
 *   node tools/playbot/compare.js --plan descents --starts all --seeds 1-3 --out d.jsonl [--procs 3] [--bot smart]
 *   node tools/playbot/compare.js --plan fights --starts all --seeds 1-2 --floors 1-6 --kinds fight,elite,boss
 *        --stages auto --out f.jsonl [--bot smart|quick]
 *   node tools/playbot/compare-report.js d.jsonl f.jsonl   (the report and docs/combat-results/results.json)
 *
 * --skip a.jsonl,b.jsonl: leave out jobs those files hold; --order reverse: play the plan from its end.
 * --bot smart: the smart bot with its search (makePlayer('smart')); quick: the smart bot's choices, lineups and masks
 * but no search in the fights (cfg.search false), for wide samples. The horrors always play at the game's own search.
 * --stages auto: the stage a floor's army is usually at (opening on Floors I-II, partial on III-IV, full on V-VI);
 * otherwise a list of opening, partial, full. --arms classic,combat (the default) or one of them.
 * Bot numbers measure play, never enjoyment. */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { fork } = require('child_process');

const STARTS = ['grandarmy', 'dig', 'burglars', 'order', 'kennel', 'asylum', 'works', 'watch'];
// Army stages (the builds of tools/playbot/battlefield.js): opening, the expedition's starting party; partial, three of
// its recruits and its first relic; full, its whole build with the doublers and its abilities.
const BUILDS = {
  grandarmy: { recruits: 'captain colonel major sapper seer runner', relics: 'professional_army forced_march' },
  dig: { recruits: 'sapper sapper sapper runner seer major', relics: 'engineers_union engineers_kit deep_recon', ability: ['sapper', 'wary'] },
  burglars: { recruits: 'assassin assassin runner runner sapper seer', relics: 'soft_shoes false_colors scout_report', ability: ['assassin', 'shade'] },
  order: { recruits: 'martyr martyr runner seer sapper captain', relics: 'conscription captured_orders', rites: ['quietMind', 'lateHour'] },
  kennel: { recruits: 'runner runner runner runner assassin assassin seer', relics: 'conscription human_wave', ability: ['runner', 'fleet'] },
  asylum: { recruits: 'seer seer assassin captain sapper runner', relics: 'scout_report deep_recon last_dispatch', ability: ['seer', 'wary'] },
  works: { recruits: 'colonel colonel colonel sapper captain runner', relics: 'engineers_kit engineers_union breakthrough', ability: ['sapper', 'wary'] },
  watch: { recruits: 'mine mine mine sapper captain runner', relics: 'iron_foundry surveyors_pegs tripwire', ability: ['mine', 'warden'] },
};
const AUTO_STAGE = { 1: 'opening', 2: 'opening', 3: 'partial', 4: 'partial', 5: 'full', 6: 'full' };

function range(s) {
  const out = [];
  for (const part of String(s).split(',')) {
    const m = /^(\d+)-(\d+)$/.exec(part);
    if (m) for (let i = +m[1]; i <= +m[2]; i++) out.push(i);
    else if (part) out.push(+part);
  }
  return out;
}
const keyOf = j => [j.mode, j.arm, j.start, j.seed, j.floor || '', j.node || '', j.stage || ''].join('|');

/* ---------- One job (in a child process) ---------- */
function playJob(j) {
  const Engine = require('../../js/engine.js');
  const Run = require('../../js/run.js');
  const { playFight, playDescent } = require('./sim.js');
  const { makePlayer } = require('./players.js');
  const botCfg = j.bot === 'quick' ? { search: false } : {};
  const t0 = Date.now(), c0 = process.cpuUsage();
  let rec;
  if (j.mode === 'descent') {
    // The quick bot: the smart bot's choices without the search in its fights (cfg.search false; the horrors keep theirs).
    const cfg = Object.assign({ start: j.start }, j.arm === 'classic' ? { combat: {} } : {}, botCfg);
    rec = playDescent(j.seed, 'smart', cfg);
  } else {
    // A single fight: the expedition's party at the army stage, on the floor, against the kind of encounter.
    const run = Run.newRun(Object.assign({ seed: j.seed, start: j.start }, j.arm === 'classic' ? { combat: {} } : {}));
    run.act = j.floor; run.newFloor = false;
    const build = BUILDS[j.start], recruits = build.recruits.split(' ');
    if (j.stage === 'partial') for (const type of recruits.slice(0, 3)) Run.addUnit(run, type);
    if (j.stage === 'full') {
      const count = j.start === 'kennel' ? 13 : 14 - run.army.length;
      for (let n = 0; n < count; n++) Run.addUnit(run, recruits[n % recruits.length]);
    }
    if (j.stage !== 'opening') {
      const relics = build.relics.split(' ');
      for (const id of j.stage === 'partial' ? relics.slice(0, 1) : relics) Run.giveRelic(run, id);
      if (j.stage === 'full') {
        Run.giveRelic(run, 'twin_glass');
        Run.giveRelic(run, 'copying_press');
        if (build.ability) {
          const [type, ability] = build.ability;
          for (const u of run.army.filter(u => u.type === type)) u.quirks.push(ability, ability);
        }
        if (build.rites) run.ritebook.push(...build.rites);
      }
    }
    Run.setupFight(run, { id: run.map.rows[0][0].id, kind: j.node });
    const player = makePlayer('smart', botCfg);
    const board = run.fight.board || null;
    rec = playFight(run, player, Engine.makeRng(j.seed * 40503 >>> 0));
    rec.board = board;
  }
  const c1 = process.cpuUsage(c0);
  return { job: j, key: keyOf(j), wallMs: Date.now() - t0, cpuMs: Math.round((c1.user + c1.system) / 1000), rec };
}

if (require.main === module && process.argv[2] === '--child') {
  process.on('message', j => {
    if (j == null) return process.exit(0);
    let out;
    try { out = playJob(j); } catch (e) { out = { job: j, key: keyOf(j), error: String((e && e.stack) || e) }; }
    process.send(out);
  });
} else if (require.main === module) {
  const args = {};
  for (let i = 2; i < process.argv.length; i++) args[process.argv[i].replace(/^--/, '')] = process.argv[++i];
  const starts = !args.starts || args.starts === 'all' ? STARTS : args.starts.split(',');
  const seeds = range(args.seeds || '1-3');
  const arms = (args.arms || 'combat,classic').split(',');
  const bot = args.bot || 'smart';
  const jobs = [];
  if ((args.plan || 'descents') === 'descents') {
    for (const seed of seeds) for (const start of starts) for (const arm of arms) jobs.push({ mode: 'descent', arm, start, seed, bot });
  } else {
    const floors = range(args.floors || '1-6'), kinds = (args.kinds || 'fight,elite,boss').split(',');
    const stages = args.stages || 'auto';
    for (const seed of seeds) for (const floor of floors) for (const node of kinds) for (const start of starts) {
      for (const stage of stages === 'auto' ? [AUTO_STAGE[floor]] : stages.split(',')) for (const arm of arms) jobs.push({ mode: 'fight', arm, start, seed, floor, node, stage, bot });
    }
  }
  const out = args.out || 'compare.jsonl';
  // Jobs already played: in --out (a resumed batch) or in the files of --skip (another pool's).
  const done = new Set();
  for (const file of [out].concat(args.skip ? args.skip.split(',') : [])) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) { if (!line) continue; try { const r = JSON.parse(line); if (!r.error) done.add(r.key); } catch (e) { /* a torn last line */ } }
  }
  // --order reverse: the plan from its end (a second pool meeting the first in the middle).
  if (args.order === 'reverse') jobs.reverse();
  const todo = jobs.filter(j => !done.has(keyOf(j)));
  const procs = Math.min(+args.procs || Math.max(1, os.cpus().length - 1), todo.length);
  process.stderr.write(`${jobs.length} jobs, ${jobs.length - todo.length} done, ${todo.length} to play on ${procs} processes\n`);
  let next = 0, fin = 0;
  const t0 = Date.now();
  for (let w = 0; w < procs; w++) {
    const child = fork(__filename, ['--child'], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    const feed = () => child.send(next < todo.length ? todo[next++] : null);
    child.on('message', r => {
      fs.appendFileSync(out, JSON.stringify(r) + '\n');
      fin++;
      process.stderr.write(`${fin}/${todo.length} ${Math.round((Date.now() - t0) / 1000)}s ${r.key}${r.error ? ' ERROR' : ''}\n`);
      feed();
    });
    feed();
  }
}

module.exports = { BUILDS, STARTS, AUTO_STAGE, keyOf, playJob };
