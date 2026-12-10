#!/usr/bin/env node
/* The reward pace of the playbot's descents (docs/ENGINE_REWORK.md 7.3): what a descent holds as each floor begins and
 * as it ends (its roster, relics and tactics), and what the ordinary screens' picks were (the relic, the piece, the two
 * tactics or the silver).
 *
 *   node tools/playbot/batch.js --mode descent --kind smart --runs 40 --out smart.json
 *   node tools/playbot/pace.js smart.json [more.json ...]
 *
 * Reads the records batch.js writes (floorStarts, offers, final); a record that errored is left out. */
'use strict';
const fs = require('fs');
const files = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!files.length) { console.error('usage: node tools/playbot/pace.js descents.json [...]'); process.exit(1); }
const recs = files.flatMap(f => JSON.parse(fs.readFileSync(f, 'utf8'))).filter(r => r && !r.error && r.final);
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const f1 = x => x.toFixed(1);

console.log(`${recs.length} descents (${files.join(', ')})\n`);
console.log('| As the floor begins | Descents | Roster | Relics | Tactics |\n| --- | ---: | ---: | ---: | ---: |');
for (let floor = 1; floor <= 6; floor++) {
  const at = recs.map(r => (r.floorStarts || []).find(s => s.floor === floor)).filter(Boolean);
  if (!at.length) continue;
  console.log(`| Floor ${ROMAN[floor - 1]} | ${at.length} | ${f1(mean(at.map(s => s.army)))} | ${f1(mean(at.map(s => (s.relics || []).length)))} | ${at[0].tactics ? f1(mean(at.map(s => s.tactics.length))) : '-'} |`);
}
const end = recs.map(r => r.final);
console.log(`| The end | ${end.length} | ${f1(mean(end.map(e => e.army.length)))} | ${f1(mean(end.map(e => e.relics.length)))} | ${f1(mean(end.map(e => (e.tactics || []).length)))} |`);
const won = recs.filter(r => r.won || (r.result && r.result.won) || (r.over && r.over.won));
if (won.length) console.log(`\nWon descents (${won.length}): roster ${f1(mean(won.map(r => r.final.army.length)))}, relics ${f1(mean(won.map(r => r.final.relics.length)))}, tactics ${f1(mean(won.map(r => (r.final.tactics || []).length)))}`);

// The ordinary screens: which card was taken (each card is the relic, the piece or the two tactics).
const picks = { relic: 0, piece: 0, tactics: 0, pass: 0 }, setOut = { relic: 0, piece: 0, tactic: 0, pass: 0 };
for (const r of recs) for (const o of r.offers || []) {
  const card = o.pick && o.pick.length ? o.cards[o.pick[0]] : null;
  const kind = !card ? 'pass' : card.kind === 'relic' ? 'relic' : card.kind === 'tactics' ? 'tactics' : card.kind === 'tactic' ? 'tactic' : 'piece';
  if (o.screen === 'set-out') setOut[kind] = (setOut[kind] || 0) + 1;
  else if (o.screen === 'reward' && o.cards.some(c => c.kind === 'tactics')) picks[kind] = (picks[kind] || 0) + 1;
}
const n = Object.values(picks).reduce((a, b) => a + b, 0);
if (n) console.log(`\nOrdinary screens (${n}): ${Object.entries(picks).map(([k, v]) => `${k} ${Math.round(100 * v / n)}%`).join(', ')}`);
const m = Object.values(setOut).reduce((a, b) => a + b, 0);
if (m) console.log(`Set-out choices (${m}): ${Object.entries(setOut).map(([k, v]) => `${k} ${Math.round(100 * v / m)}%`).join(', ')}`);

// By expedition: how deep its descents went and what they held at the end.
const deepest = r => Math.max(1, ...(r.floorStarts || []).map(s => s.floor));
const by = {};
for (const r of recs) (by[r.party || '?'] = by[r.party || '?'] || []).push(r);
console.log('\n| Expedition | Descents | Deepest floor | Roster | Relics | Tactics |\n| --- | ---: | ---: | ---: | ---: | ---: |');
for (const [party, rs] of Object.entries(by).sort()) {
  console.log(`| ${party} | ${rs.length} | ${f1(mean(rs.map(deepest)))} | ${f1(mean(rs.map(r => r.final.army.length)))} | ${f1(mean(rs.map(r => r.final.relics.length)))} | ${f1(mean(rs.map(r => (r.final.tactics || []).length)))} |`);
}
// A strong start (docs/ENGINE_REWORK.md 16): how often Floor I was cleared, by the set-out card taken.
const start = {};
for (const r of recs) {
  const o = (r.offers || []).find(x => x.screen === 'set-out');
  if (!o) continue;
  const card = o.pick && o.pick.length ? o.cards[o.pick[0]] : null;
  const kind = !card ? 'pass' : card.kind === 'unit' ? 'piece' : card.kind;
  (start[kind] = start[kind] || []).push(deepest(r) >= 2 || !!r.won ? 1 : 0);
}
if (Object.keys(start).length) console.log(`\nFloor I cleared, by the set-out card: ${Object.entries(start).map(([k, v]) => `${k} ${v.reduce((a, b) => a + b, 0)}/${v.length}`).join(', ')}`);
