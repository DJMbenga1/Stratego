'use strict';
/* The sanity sweep (docs/SANITY.md section 23.3): matched-seed descents and fixed floor fights across the eight
 * expeditions, in arms of flags, and the tables the section prints. Read only: it plays the bot and reads its telemetry.
 *
 *   node tools/playbot/sanity-sweep.js run --out sweep.jsonl [--arms all,ship] [--seeds 30] [--floorSeeds 10]
 *     [--workers 4] [--starts order,kennel]
 *   node tools/playbot/sanity-sweep.js report sweep.jsonl [before.jsonl ...]
 *
 * Arms: all (every flag, the game players get, and the default) and ship (the standard rules only). The occult
 * overhaul's rules are rules of the game with no flag, so a change is measured build against build: sweep before and
 * after it, and report both files (each file's arms are named by the file). */
const path = require('path');
const fs = require('fs');
const { fork } = require('child_process');

const STARTS = ['grandarmy', 'dig', 'burglars', 'order', 'kennel', 'asylum', 'works', 'watch'];   // 'library' is the Grand Army's old id
const ARMS = { all: ['all'], ship: [] };

function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[++i]; else o._.push(argv[i]);
  return o;
}

/* One job in a child: a mode, an arm, an expedition and its seeds; one JSON line a descent or a fight. */
function job({ mode, arm, start, from, to }) {
  const sim = require('./sim.js');
  const flags = ARMS[arm], lines = [];
  const kindsOf = a => Object.fromEntries(Object.entries((a && a.kinds) || {}).map(([k, v]) => [k, v.got]));
  const fight = t => ({ floor: t.floor, kind: t.kind, won: !!t.won, routed: !!t.routed, mind: t.mind || null, field: t.mine,
    counted: t.casualties ? t.casualties.counted : null, repeats: t.casualties ? t.casualties.repeats : 0,
    fearHeld: t.casualties ? t.casualties.fearHeld : 0, sightRepeats: t.casualties ? t.casualties.sightRepeats : 0,
    rollCall: t.cmb ? t.cmb.rollCall || 0 : 0, kinds: kindsOf(t.accounts) });
  for (let seed = from; seed <= to; seed++) {
    if (mode === 'descent') {
      const out = sim.playDescent(seed, 'smart', { start, flags, search: false });
      lines.push({ mode, arm, start, seed, floor: out.result.floor, won: !!out.result.won, final: out.final.sanity, haunts: out.sanity.haunts,
        floorStarts: out.floorStarts.map(x => ({ floor: x.floor, share: x.sanity / x.max, mind: x.mind })), fights: out.fights.map(fight), occult: out.occult || null });
    } else {
      for (let floor = 1; floor <= 6; floor++) lines.push(Object.assign({ mode, arm, start, seed }, fight(sim.playFloorFight(seed, floor, 'smart', { start, flags, search: false }, 'fight')), { floor }));
    }
  }
  return lines;
}

async function run(o) {
  const arms = (o.arms || 'all').split(','), seeds = +(o.seeds || 30), floorSeeds = +(o.floorSeeds || 10);
  const starts = o.starts ? o.starts.split(',') : STARTS, jobs = [];
  for (const arm of arms) for (const start of starts) jobs.push({ mode: 'descent', arm, start, from: 1, to: seeds });
  for (const arm of arms) for (const start of starts) if (floorSeeds) jobs.push({ mode: 'floor', arm, start, from: 101, to: 100 + floorSeeds });
  const out = fs.createWriteStream(o.out || 'sanity-sweep.jsonl');
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: +(o.workers || 4) }, async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      const lines = await new Promise((ok, fail) => {
        const child = fork(__filename, ['job', JSON.stringify(j)], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
        child.on('message', ok); child.on('error', fail);
        child.on('exit', c => c && fail(new Error('job failed: ' + JSON.stringify(j))));
      });
      for (const l of lines) out.write(JSON.stringify(l) + '\n');
      console.error(`${++done}/${jobs.length} ${j.mode} ${j.arm} ${j.start}`);
    }
  }));
  out.end();
}

function report(files) {
  const read = f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => r.start !== 'library');
  const rows = files.length > 1 ? files.flatMap(f => read(f).map(r => Object.assign(r, { arm: path.basename(f, '.jsonl') + ':' + r.arm }))) : read(files[0]);
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
  const f1 = x => isNaN(x) ? '-' : x.toFixed(1), pct = x => isNaN(x) ? '-' : Math.round(100 * x) + '%';
  const arms = [...new Set(rows.map(r => r.arm))];
  const D = a => rows.filter(r => r.mode === 'descent' && r.arm === a);
  const out = ['## Descents', '| | ' + arms.join(' | ') + ' |', '|---|' + arms.map(() => '---').join('|') + '|'];
  const line = (name, fn) => out.push(`| ${name} | ${arms.map(a => D(a).length ? fn(D(a)) : '-').join(' | ')} |`);
  line('descents', d => d.length);
  line('reached Floor IV / V / VI', d => [4, 5, 6].map(f => d.filter(r => r.floor >= f).length).join(' / '));
  line('descents won', d => d.filter(r => r.won).length);
  for (let fl = 2; fl <= 6; fl++) line(`start sanity, Floor ${fl}`, d => { const s = d.flatMap(r => r.floorStarts.filter(x => x.floor === fl)); return s.length ? `${pct(mean(s.map(x => x.share)))} [${s.length}]` : '-'; });
  line('floor starts Shaken or Broken', d => pct(mean(d.flatMap(r => r.floorStarts).map(x => x.mind === 'shaken' || x.mind === 'broken' ? 1 : 0))));
  line('descents ending at zero', d => pct(mean(d.map(r => r.final === 0 ? 1 : 0))));
  line('Haunts a descent', d => f1(mean(d.map(r => r.haunts))));
  line('fear held back / sightings not paid twice / repeated falls', d => ['fearHeld', 'sightRepeats', 'repeats'].map(k => d.flatMap(r => r.fights).reduce((n, x) => n + (x[k] || 0), 0)).join(' / '));
  const bands = [[1, 2], [3, 4], [5, 6]];
  out.push('', '## A fight by floor band (from the descents)', '| | ' + bands.flatMap(b => arms.map(a => `${a} ${b.join('-')}`)).join(' | ') + ' |', '|---|' + bands.flatMap(() => arms.map(() => '---')).join('|') + '|');
  const band = (name, fn, fmt) => out.push(`| ${name} | ${bands.flatMap(([lo, hi]) => arms.map(a => { const v = D(a).flatMap(r => r.fights).filter(x => x.floor >= lo && x.floor <= hi).map(fn).filter(v => v != null); return v.length ? fmt(mean(v)) : '-'; })).join(' | ')} |`);
  band('won', x => x.won ? 1 : 0, pct);
  band('soldiers fallen', x => x.counted, f1);
  for (const k of ['toll', 'due', 'rout', 'listener', 'sight', 'house', 'recovery']) band(k, x => x.kinds[k] || 0, f1);
  band('net change', x => Object.values(x.kinds).reduce((t, v) => t + v, 0), f1);
  const F = a => rows.filter(r => r.mode === 'floor' && r.arm === a), farms = arms.filter(a => F(a).length);
  if (farms.length) {
    out.push('', '## Fixed fights, one a floor', '| floor | ' + farms.flatMap(a => [`${a} won`, `${a} rout`, `${a} listener`, `${a} recovery`]).join(' | ') + ' |', '|---|' + farms.flatMap(() => ['---', '---', '---', '---']).join('|') + '|');
    for (let fl = 1; fl <= 6; fl++) out.push(`| ${fl} | ${farms.flatMap(a => { const v = F(a).filter(r => r.floor === fl); return [pct(mean(v.map(x => x.won ? 1 : 0))), f1(mean(v.map(x => -(x.kinds.rout || 0)))), f1(mean(v.map(x => -(x.kinds.listener || 0)))), f1(mean(v.map(x => x.kinds.recovery || 0)))]; }).join(' | ')} |`);
  }
  console.log(out.join('\n'));
}

if (require.main === module) {
  const o = args(process.argv.slice(2));
  if (o._[0] === 'job') process.send(job(JSON.parse(o._[1])), () => process.exit(0));
  else if (o._[0] === 'run') run(o).catch(e => { console.error(e); process.exit(1); });
  else if (o._[0] === 'report') report(o._.slice(1));
  else console.error('usage: sanity-sweep.js run --out f.jsonl [--arms all,ship] [--seeds 30] [--floorSeeds 10] [--workers 4] | report f.jsonl [g.jsonl ...]');
}
module.exports = { job, report, ARMS, STARTS };
