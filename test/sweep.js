'use strict';
/* The full stacking sweep (docs/STACKING.md 12, item 4), before a release: npm run sweep. Every relic that reaches a
 * fight, and every ability on every piece it fits, at n = 1, 2, 5 and 20, held by the player or by the horrors, on
 * every floor's first layout, with the doublers off and on (one Twin Glass and one Copying Press). Each fight ends
 * within its turns, throws nothing, keeps every fact and zone true after every move and action, and takes under 5 s
 * (or four times its twin with nothing held). Some thirteen thousand fights, a few hours: SHARE=k/m runs the k-th of
 * m shares (SHARE=1/4 ... SHARE=4/4), so it may be run in several processes at once. Prints a line for each failure,
 * a count every hundred fights, and exits 1 if anything failed. */
const K = require('./sweep-kit.js');

const [k, m] = (process.env.SHARE || '1/1').split('/').map(Number);
const jobs = [];
for (const n of [1, 2, 5, 20]) for (const side of ['player', 'enemy']) for (const dbl of [0, 1]) {
  K.FLOORS.forEach((floor, fi) => {
    for (const id of K.RELIC_IDS) jobs.push({ label: `${id} x${n} ${side} ${floor}${dbl ? ' doubled' : ''}`, floor, side, spec: { relics: [id], n, glass: dbl, press: dbl } });
    for (const q of K.ABILITY_IDS) for (const t of K.fitting(q)) jobs.push({ label: `${q} x${n} on the ${t} ${side} ${floor}${dbl ? ' doubled' : ''}`, floor, side, spec: { abilities: [[q, t]], n, glass: dbl, press: dbl } });
  });
}
const mine = jobs.filter((_, i) => i % m === k - 1);
let fails = 0, done = 0, slow = 0;
const t0 = Date.now();
mine.forEach((j, i) => {
  const seed = 10000 + jobs.indexOf(j);
  const r = K.sweepFight({ seed, floor: j.floor, sides: { [j.side]: j.spec } });
  let bad = r.bad;
  if (!bad && r.ms > 5000) {
    const base = K.sweepFight({ seed, floor: j.floor, sides: {} });
    if (r.ms >= 4 * base.ms) bad = `${r.ms} ms against ${base.ms} ms with nothing held`;
    slow++;
  }
  if (bad) { fails++; console.log(`FAIL ${j.label} (seed ${seed}): ${bad}`); }
  if (++done % 100 === 0) console.log(`${done}/${mine.length} fights, ${fails} failed, ${Math.round((Date.now() - t0) / 1000)} s`);
});
console.log(`share ${k}/${m}: ${done} fights, ${fails} failed, ${slow} over 5 s, ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(fails ? 1 : 0);
