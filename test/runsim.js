'use strict';
/* Full-run simulation: random choices, AI on both sides. Usage: node test/runsim.js [runs] */
const { autoplay } = require('./autoplay.js');
const n = +process.argv[2] || 60;
const reasons = {}, acts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }, fights = [], losses = [];
let horrors = 0, ambush = 0;
for (let i = 1; i <= n; i++) {
  const { run } = autoplay(i * 104729, { deathRule: process.argv[3], smart: process.argv[4] !== 'random' });
  reasons[run.over.reason] = (reasons[run.over.reason] || 0) + 1;
  acts[run.over.act]++;
  fights.push(run.stats.fights); losses.push(run.stats.losses);
  horrors += run.stats.horrors; ambush += run.stats.ambushes;
}
const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log('ended by', reasons);
console.log('act reached', acts);
console.log('fights per run', avg(fights), 'losses per run', avg(losses), 'ambushes per run', (ambush / n).toFixed(1), 'horrors seen', (horrors / n).toFixed(1));
