'use strict';
/* Summarises tools/playbot/compare.js batches: the combat rules against the classic rules on matched seeds.
 *   node tools/playbot/compare-report.js --descents d.jsonl --fights f.jsonl[,g.jsonl] [--smart s.jsonl]
 *        [--stages f.jsonl,g.jsonl --stage-floors 2,5 --stage-seeds 1,2] [--latest l.jsonl] [--descents-quick q.jsonl] [--meta m.json]
 *        [--json docs/combat-results/results.json] [--md tables.md]
 * Means by arm, paired deltas (combat less classic) with bootstrap 95% intervals over matched pairs, flags for small
 * samples, by expedition, floor, kind and army stage; the combat rules' firings; the horrors' decision times; descents
 * (floor reached, wins, the sanity curve); sanity spent by cause; each expedition's own rules beside the new ones.
 * Bot numbers measure play, never enjoyment. */
const fs = require('fs');

const args = {};
for (let i = 2; i < process.argv.length; i++) args[process.argv[i].replace(/^--/, '')] = process.argv[++i];
const read = list => (list ? list.split(',') : []).flatMap(f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean));
const errors = [];
// Errors are listed, not counted; a job played twice (two pools met in the middle) is counted once: the same seed
// plays the same game, so its last record stands.
const keep = rows => {
  const by = new Map(), errs = [];
  for (const r of rows) { if (r.error) { errs.push({ key: r.key, error: r.error.split('\n')[0] }); continue; } by.set(r.key, r); }
  // An error a later replay of the same job got past is listed as retried.
  for (const e of errs) errors.push(by.has(e.key) ? Object.assign(e, { retried: true }) : e);
  return Array.from(by.values());
};
const fightRows = keep(read(args.fights));
const smartRows = keep(read(args.smart));
const descentRows = keep(read(args.descents));
// --latest: the same single fights played on a later state of the code (a check that the findings still hold).
const latestRows = keep(read(args.latest));

/* ---------- Statistics ---------- */
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
function boot(xs, B = 2000, seed = 7) {
  if (xs.length < 2) return [null, null];
  const R = rng(seed), ms = [];
  for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < xs.length; i++) s += xs[Math.floor(R() * xs.length)]; ms.push(s / xs.length); }
  ms.sort((a, b) => a - b);
  return [ms[Math.floor(0.025 * B)], ms[Math.floor(0.975 * B)]];
}
// Unpaired: the difference of means, each arm resampled by its clusters (a descent's fights move together).
function bootDiff(ca, cb, f, B = 2000, seed = 11) {
  if (ca.length < 2 || cb.length < 2) return [null, null];
  const R = rng(seed), ds = [];
  const draw = cs => { const all = []; for (let i = 0; i < cs.length; i++) all.push(...cs[Math.floor(R() * cs.length)]); return all; };
  for (let b = 0; b < B; b++) { const a = draw(ca).map(f), c = draw(cb).map(f); ds.push(mean(c) - mean(a)); }
  ds.sort((a, b) => a - b);
  return [ds[Math.floor(0.025 * B)], ds[Math.floor(0.975 * B)]];
}
const flag = n => (n < 10 ? 'SMALL' : n < 30 ? 'few' : '');
const pct = (xs, p) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r2 = x => (x == null || Number.isNaN(x) ? null : Math.round(x * 100) / 100);

/* ---------- Per-fight metrics ---------- */
const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
const won = r => (r.won ? 1 : 0);
const M = {
  win: r => won(r),
  timeout: r => (r.timeout ? 1 : 0),
  rounds: r => r.cmb.rounds,
  plies: r => r.cmb.plies,
  attacksP: r => r.cmb.side.player.attacks,
  attacksE: r => r.cmb.side.enemy.attacks,
  quietP: r => r.cmb.side.player.quiet,
  quietE: r => r.cmb.side.enemy.quiet,
  attackShareP: r => (r.cmb.side.player.attacks + r.cmb.side.player.quiet ? r.cmb.side.player.attacks / (r.cmb.side.player.attacks + r.cmb.side.player.quiet) : 0),
  revealsP: r => r.cmb.side.player.revealed,
  revealsE: r => r.cmb.side.enemy.revealed,
  deduced: r => r.deduced || 0,
  firstContact: r => r.cmb.firstContact,
  afterLast: r => r.cmb.afterLastContact,
  lostP: r => (r.myDead || []).length,
  lostE: r => r.enemyDead || 0,
  sanityBefore: r => r.cmb.sanityBefore,
  sanityAfter: r => r.cmb.sanityAfter,
  sanityNet: r => r.cmb.sanityAfter - r.cmb.sanityBefore,
  spent: r => r.cmb.spent.reveal + r.cmb.spent.toll + r.cmb.spent.stare + r.cmb.spent.other + sum(r.cmb.spent.actions),
  spentReveal: r => r.cmb.spent.reveal,
  spentToll: r => r.cmb.spent.toll,
  spentStare: r => r.cmb.spent.stare,
  spentActions: r => sum(r.cmb.spent.actions),
  rollCall: r => r.cmb.rollCall || 0,
  illegal: r => r.illegal || 0,
  besideP: r => r.cmb.side.player.beside,
  besideE: r => r.cmb.side.enemy.beside,
  horrorMsMean: r => mean(r.cmb.hms),
  horrorCpuMean: r => mean(r.cmb.hcpu),
  horrorCpuFight: r => r.cmb.hcpu.reduce((a, b) => a + b, 0),
};
const MAIN = ['win', 'timeout', 'rounds', 'plies', 'attacksP', 'attacksE', 'quietP', 'quietE', 'revealsP', 'revealsE', 'deduced', 'firstContact', 'afterLast',
  'lostP', 'lostE', 'sanityNet', 'spent', 'spentReveal', 'spentToll', 'illegal', 'horrorCpuMean'];
const LABEL = {
  win: 'player wins (share)', timeout: 'timeouts (share)', rounds: 'rounds', plies: 'plies (decisions)', attacksP: 'attacks, player', attacksE: 'attacks, horrors',
  quietP: 'quiet moves, player', quietE: 'quiet moves, horrors', attackShareP: 'player moves that attack (share)', revealsP: 'player pieces shown', revealsE: 'horrors shown',
  deduced: 'horrors named by deduction', firstContact: 'round of first contact', afterLast: 'rounds after the last attack', lostP: 'casualties, player',
  lostE: 'casualties, horrors', sanityBefore: 'sanity before', sanityAfter: 'sanity after', sanityNet: 'sanity, after less before', spent: 'sanity spent in the fight',
  spentReveal: 'sanity spent on sightings', spentToll: 'sanity spent on the toll', spentStare: 'sanity spent to stares', spentActions: 'sanity spent on actions',
  rollCall: 'roll call returned', illegal: 'illegal moves', besideP: 'player attacks with a mover beside the target', besideE: 'horror attacks with a mover beside the target',
  horrorMsMean: 'horror decision, wall ms (mean)', horrorCpuMean: 'horror decision, CPU ms (mean)', horrorCpuFight: 'horror CPU ms a fight',
};

/* ---------- Pairs ---------- */
const pairKey = r => r.key.replace(/^(\w+)\|(combat|classic)\|/, '$1|');
function pairsOf(rows) {
  const by = new Map();
  for (const r of rows) { const k = pairKey(r); if (!by.has(k)) by.set(k, {}); by.get(k)[r.job.arm] = r; }
  return Array.from(by.values()).filter(p => p.combat && p.classic);
}
function compare(pairs, metrics, pick = x => x.rec) {
  const out = {};
  for (const m of metrics) {
    const f = M[m], d = [], a = [], b = [];
    for (const p of pairs) {
      const x = f(pick(p.classic)), y = f(pick(p.combat));
      if (x == null || y == null || Number.isNaN(x) || Number.isNaN(y)) continue;
      a.push(x); b.push(y); d.push(y - x);
    }
    const ci = boot(d);
    out[m] = { n: d.length, classic: r2(mean(a)), combat: r2(mean(b)), delta: r2(mean(d)), lo: r2(ci[0]), hi: r2(ci[1]), flag: flag(d.length) };
  }
  return out;
}
const groupBy = (pairs, f) => { const g = {}; for (const p of pairs) { const k = f(p); (g[k] = g[k] || []).push(p); } return g; };

/* ---------- The combat rules' firings (both arms; per fight) ---------- */
function firings(rows) {
  const n = rows.length, F = {};
  const add = (k, v) => { F[k] = (F[k] || 0) + v; };
  let turnsP = 0, turnsE = 0, hms = [], hcpu = [];
  const pressureReached = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const objectives = {}, reasons = {};
  for (const r of rows) {
    const c = r.cmb;
    for (const sd of ['player', 'enemy']) {
      const S = c.side[sd], t = sd === 'player' ? 'P' : 'E';
      add('second' + t, S.second); add('turns' + t, S.turns);
      for (const a of ['endTurn', 'decline', 'probe', 'swap']) add(a + t, (S.actions && S.actions[a]) || 0);
      add('supported' + t, S.supported); add('supportedWon' + t, S.supportedWon); add('supportDecided' + t, S.supportDecided);
      add('beside' + t, S.beside); add('attacks' + t, S.attacks);
      add('exploitOffered' + t, S.exploitOffered); add('exploitTaken' + t, S.exploitTaken); add('exploitDeclined' + t, S.exploitDeclined);
      add('manuscript' + t, S.manuscript);
      for (const [k, v] of Object.entries(S.movesPerTurn || {})) add('mpt' + t + k, v);
    }
    turnsP += c.side.player.turns; turnsE += c.side.enemy.turns;
    for (let s = 1; s <= 4; s++) if (c.pressure.max >= s) pressureReached[s]++;
    add('volumesShown', c.pressure.volumesShown); add('facesOff', c.pressure.faces);
    add('shelvesShifts', c.shelves.shifts); add('shelvesFights', c.condition === 'shelves' ? 1 : 0);
    add('manuscriptFights', c.condition === 'manuscript' ? 1 : 0);
    add('forward', c.forward); add('forwardFights', c.forward > 0 ? 1 : 0);
    for (const [k, v] of Object.entries(c.objectives || {})) objectives[k] = (objectives[k] || 0) + v;
    if (c.objective) objectives['fights:' + c.objective] = (objectives['fights:' + c.objective] || 0) + 1;
    reasons[r.reason] = (reasons[r.reason] || 0) + 1;
    hms.push(...c.hms); hcpu.push(...c.hcpu);
  }
  return {
    fights: n, per: Object.fromEntries(Object.entries(F).map(([k, v]) => [k, r2(v / Math.max(1, n))])), totals: F,
    secondShareP: r2(F.secondP / Math.max(1, turnsP)), secondShareE: r2(F.secondE / Math.max(1, turnsE)),
    pressureReached: Object.fromEntries(Object.entries(pressureReached).map(([k, v]) => [k, r2(v / Math.max(1, n))])),
    objectives, reasons,
    horrorMs: { decisions: hms.length, wallMedian: pct(hms, 0.5), wallP95: pct(hms, 0.95), wallMax: pct(hms, 1), cpuMedian: pct(hcpu, 0.5), cpuP95: pct(hcpu, 0.95), cpuMax: pct(hcpu, 1), cpuMean: r2(mean(hcpu)) },
  };
}

/* ---------- Each expedition's own rules, beside the new ones ---------- */
const OWN = {
  grandarmy: ['formation', 'forward', 'steel', 'orders', 'memory', 'veterans', 'pincer'],
  dig: ['tunnel', 'demolish', 'shaft', 'layWalls', 'burrow', 'finds'],
  burglars: ['masks', 'masksHold', 'sleight', 'lightFeet', 'jemmy', 'backstab', 'softShoes'],
  order: ['raise', 'hymn', 'offerings', 'drowned', 'tidepool', 'rite'],
  kennel: ['pack', 'underdogs', 'whistle', 'mob', 'litter'],
  asylum: ['unreadable', 'holdDown', 'restraint', 'treatment', 'committal', 'seize'],
  works: ['engines', 'engineFive', 'overhaul', 'steam', 'train'],
  watch: ['layLine', 'drawWire', 'bellSnare', 'dropGrate', 'vault', 'warden', 'tripwire'],
};
function ownRules(rows, start) {
  const out = {};
  for (const r of rows) {
    for (const [k, v] of Object.entries(r.fired || {})) {
      const [rule, side] = k.split('|');
      if (side !== 'player') continue;
      (out[rule] = out[rule] || 0); out[rule] += v;
    }
    for (const [a, v] of Object.entries(r.cmb.side.player.actions || {})) { const k = 'act:' + a; out[k] = (out[k] || 0) + v; }
    out['masks worn'] = (out['masks worn'] || 0) + (r.masks || 0);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, r2(v / Math.max(1, rows.length))]));
}

/* ---------- Build ---------- */
const results = { generated: new Date().toISOString(), note: 'Bot numbers measure play, never enjoyment.', errors };
// --meta file.json: what was measured (the code's state, the samples), kept at the head of results.json.
if (args.meta) results.meta = JSON.parse(fs.readFileSync(args.meta, 'utf8'));
const tables = [];
const fmt = x => (x == null ? '-' : typeof x === 'number' ? String(r2(x)) : String(x));
function table(title, cmp, metrics) {
  tables.push(`\n#### ${title}\n\n| measure | n pairs | classic | combat | delta | 95% interval | flag |\n|---|---|---|---|---|---|---|`);
  for (const m of metrics) { const x = cmp[m]; if (!x) continue; tables.push(`| ${LABEL[m] || m} | ${x.n} | ${fmt(x.classic)} | ${fmt(x.combat)} | ${fmt(x.delta)} | ${x.lo == null ? '-' : fmt(x.lo) + ' to ' + fmt(x.hi)} | ${x.flag} |`); }
}
function compact(title, groups, metrics) {
  tables.push(`\n#### ${title}\n\n| group | n | ` + metrics.map(m => `${LABEL[m] || m}: classic / combat (delta, 95%)`).join(' | ') + ' |\n|---|---|' + metrics.map(() => '---').join('|') + '|');
  const out = {};
  for (const [k, ps] of Object.entries(groups).sort()) {
    const c = out[k] = compare(ps, metrics);
    tables.push(`| ${k} | ${ps.length}${flag(ps.length) ? ' ' + flag(ps.length) : ''} | ` + metrics.map(m => { const x = c[m]; return x && x.n ? `${fmt(x.classic)} / ${fmt(x.combat)} (${fmt(x.delta)}, ${x.lo == null ? '-' : fmt(x.lo) + '..' + fmt(x.hi)})` : '-'; }).join(' | ') + ' |');
  }
  return out;
}

const TITLE = { fights: 'Single fights', smartFights: 'Single fights, smart bot with search', latestFights: 'Single fights on the later code (--latest)' };
for (const [name, rows] of [['fights', fightRows], ['smartFights', smartRows], ['latestFights', latestRows]]) {
  if (!rows.length) continue;
  const pairs = pairsOf(rows);
  const R = results[name] = { rows: rows.length, pairs: pairs.length };
  tables.push(`\n### ${TITLE[name]} (${pairs.length} matched pairs)`);
  R.overall = compare(pairs, Object.keys(M));
  table('All fights', R.overall, MAIN.concat(['attackShareP', 'besideP', 'besideE', 'spentStare', 'spentActions', 'rollCall', 'horrorMsMean', 'horrorCpuFight']));
  const SHORT = ['win', 'rounds', 'lostP', 'lostE', 'revealsE', 'spent'];
  R.byStart = compact('By expedition', groupBy(pairs, p => p.combat.job.start), SHORT);
  R.byFloor = compact('By floor', groupBy(pairs, p => 'Floor ' + p.combat.job.floor), SHORT);
  R.byKind = compact('By kind', groupBy(pairs, p => p.combat.job.node), SHORT);
  R.byStage = compact('By army stage', groupBy(pairs, p => p.combat.job.stage), SHORT);
  R.firings = { classic: firings(rows.filter(r => r.job.arm === 'classic').map(r => r.rec)), combat: firings(rows.filter(r => r.job.arm === 'combat').map(r => r.rec)) };
  R.firingsByStart = {};
  for (const s of Object.keys(OWN)) {
    const sub = rows.filter(r => r.job.start === s && r.job.arm === 'combat').map(r => r.rec);
    if (sub.length) R.firingsByStart[s] = firings(sub);
  }
  R.own = {};
  for (const s of Object.keys(OWN)) R.own[s] = { classic: ownRules(rows.filter(r => r.job.start === s && r.job.arm === 'classic').map(r => r.rec), s), combat: ownRules(rows.filter(r => r.job.start === s && r.job.arm === 'combat').map(r => r.rec), s) };
}

/* ---------- Army stages (a factorial on some floors: --stages files, --stage-floors 2,5, --stage-seeds 1,2) ---------- */
if (args.stages) {
  const floors = (args['stage-floors'] || '2,5').split(',').map(Number), seeds = (args['stage-seeds'] || '1,2').split(',').map(Number);
  const rows = keep(read(args.stages)).filter(r => r.job.mode === 'fight' && floors.indexOf(r.job.floor) >= 0 && seeds.indexOf(r.job.seed) >= 0);
  const pairs = pairsOf(rows);
  const R = results.stages = { rows: rows.length, pairs: pairs.length, floors, seeds };
  tables.push(`\n### Army stages on Floors ${floors.join(' and ')} (${pairs.length} matched pairs, seeds ${seeds.join(', ')})`);
  const SHORT = ['win', 'rounds', 'lostP', 'lostE', 'revealsE', 'spent', 'deduced'];
  R.byFloorStage = compact('By floor and stage', groupBy(pairs, p => 'Floor ' + p.combat.job.floor + ', ' + p.combat.job.stage), SHORT);
  R.byStage = compact('By stage', groupBy(pairs, p => p.combat.job.stage), SHORT);
}

/* ---------- Descents ---------- */
function descentSection(descentRows, key, title) {
  if (!descentRows.length) return;
  const pairs = pairsOf(descentRows);
  const D = results[key] = { rows: descentRows.length, pairs: pairs.length };
  const dm = {
    floor: d => d.result.floor, win: d => (d.result.won ? 1 : 0), fights: d => d.fights.length,
    spent: d => d.fights.reduce((a, f) => a + M.spent(f), 0), finalSanity: d => d.final.sanity,
    rounds: d => mean(d.fights.map(f => f.cmb.rounds)), lostP: d => d.fights.reduce((a, f) => a + (f.myDead || []).length, 0),
    reading: d => (d.sanity && d.sanity.reading) || 0, ms: d => d.ms,
  };
  const cmpD = (ps) => {
    const out = {};
    for (const [m, f] of Object.entries(dm)) {
      const a = [], b = [], d = [];
      for (const p of ps) { const x = f(p.classic.rec), y = f(p.combat.rec); if (x == null || y == null) continue; a.push(x); b.push(y); d.push(y - x); }
      const ci = boot(d);
      out[m] = { n: d.length, classic: r2(mean(a)), combat: r2(mean(b)), delta: r2(mean(d)), lo: r2(ci[0]), hi: r2(ci[1]), flag: flag(d.length) };
    }
    return out;
  };
  D.overall = cmpD(pairs);
  D.byStart = {};
  for (const [k, ps] of Object.entries(groupBy(pairs, p => p.combat.job.start))) D.byStart[k] = cmpD(ps);
  // The sanity curve: sanity and its limit as each floor begins, by arm (descents that reached the floor).
  D.curve = {};
  for (const arm of ['classic', 'combat']) {
    const C = D.curve[arm] = {};
    for (const r of descentRows.filter(r => r.job.arm === arm)) for (const fs0 of r.rec.floorStarts) { const x = C[fs0.floor] = C[fs0.floor] || { n: 0, sanity: 0, max: 0 }; x.n++; x.sanity += fs0.sanity; x.max += fs0.max; }
    for (const k of Object.keys(C)) { C[k].sanity = r2(C[k].sanity / C[k].n); C[k].max = r2(C[k].max / C[k].n); }
  }
  // Their fights, unpaired (after the first fight the two arms' descents part ways): means by arm, the difference with a
  // bootstrap over descents.
  const clusters = arm => descentRows.filter(r => r.job.arm === arm).map(r => r.rec.fights).filter(f => f.length);
  D.fights = {};
  for (const m of ['win', 'timeout', 'rounds', 'plies', 'attacksP', 'attacksE', 'revealsP', 'revealsE', 'deduced', 'firstContact', 'afterLast', 'lostP', 'lostE', 'sanityNet', 'spent', 'spentReveal', 'spentToll', 'spentStare', 'spentActions', 'rollCall', 'illegal', 'horrorCpuMean']) {
    const f = r => { const v = M[m](r); return v == null ? NaN : v; };
    const ca = clusters('classic'), cb = clusters('combat');
    const fa = ca.flat().map(f).filter(x => !Number.isNaN(x)), fb = cb.flat().map(f).filter(x => !Number.isNaN(x));
    const ci = bootDiff(ca.map(c => c.filter(r => !Number.isNaN(f(r)))), cb.map(c => c.filter(r => !Number.isNaN(f(r)))), f);
    D.fights[m] = { nClassic: fa.length, nCombat: fb.length, classic: r2(mean(fa)), combat: r2(mean(fb)), delta: r2(mean(fb) - mean(fa)), lo: r2(ci[0]), hi: r2(ci[1]) };
  }
  // The first fight of each descent is the same encounter in both arms when the bot takes the same first room.
  const firsts = pairs.filter(p => p.classic.rec.fights[0] && p.combat.rec.fights[0] && p.classic.rec.fights[0].name === p.combat.rec.fights[0].name);
  D.firstFight = compare(firsts.map(p => ({ classic: { rec: p.classic.rec.fights[0] }, combat: { rec: p.combat.rec.fights[0] } })), MAIN);
  D.firings = { classic: firings(descentRows.filter(r => r.job.arm === 'classic').flatMap(r => r.rec.fights)), combat: firings(descentRows.filter(r => r.job.arm === 'combat').flatMap(r => r.rec.fights)) };
  D.own = {};
  for (const s of Object.keys(OWN)) D.own[s] = { classic: ownRules(descentRows.filter(r => r.job.start === s && r.job.arm === 'classic').flatMap(r => r.rec.fights), s), combat: ownRules(descentRows.filter(r => r.job.start === s && r.job.arm === 'combat').flatMap(r => r.rec.fights), s) };
  D.list = pairs.map(p => ({ start: p.combat.job.start, seed: p.combat.job.seed,
    classic: { floor: p.classic.rec.result.floor, won: !!p.classic.rec.result.won, fights: p.classic.rec.fights.length, sanity: p.classic.rec.floorStarts.map(x => x.sanity), finalSanity: p.classic.rec.final.sanity },
    combat: { floor: p.combat.rec.result.floor, won: !!p.combat.rec.result.won, fights: p.combat.rec.fights.length, sanity: p.combat.rec.floorStarts.map(x => x.sanity), finalSanity: p.combat.rec.final.sanity } }));
  tables.push(`\n### ${title} (${pairs.length} matched pairs)\n\n| measure | n | classic | combat | delta | 95% interval | flag |\n|---|---|---|---|---|---|---|`);
  for (const [m, x] of Object.entries(D.overall)) tables.push(`| ${m} | ${x.n} | ${fmt(x.classic)} | ${fmt(x.combat)} | ${fmt(x.delta)} | ${x.lo == null ? '-' : fmt(x.lo) + ' to ' + fmt(x.hi)} | ${x.flag} |`);
  tables.push(`\n#### By expedition (floor reached; wins)\n\n| expedition | n | floor classic / combat (delta, 95%) | won classic / combat | sanity spent in fights classic / combat |\n|---|---|---|---|---|`);
  for (const [k, x] of Object.entries(D.byStart).sort()) tables.push(`| ${k} | ${x.floor.n} ${x.floor.flag} | ${fmt(x.floor.classic)} / ${fmt(x.floor.combat)} (${fmt(x.floor.delta)}, ${x.floor.lo == null ? '-' : fmt(x.floor.lo) + '..' + fmt(x.floor.hi)}) | ${fmt(x.win.classic)} / ${fmt(x.win.combat)} | ${fmt(x.spent.classic)} / ${fmt(x.spent.combat)} |`);
  tables.push(`\n#### Their fights, unpaired (bootstrap over descents)\n\n| measure | fights classic / combat | classic | combat | delta | 95% interval |\n|---|---|---|---|---|---|`);
  for (const [m, x] of Object.entries(D.fights)) tables.push(`| ${LABEL[m] || m} | ${x.nClassic} / ${x.nCombat} | ${fmt(x.classic)} | ${fmt(x.combat)} | ${fmt(x.delta)} | ${x.lo == null ? '-' : fmt(x.lo) + ' to ' + fmt(x.hi)} |`);
  tables.push(`\n#### Sanity as each floor begins (descents that reached it)\n\n| floor | classic n | classic sanity / limit | combat n | combat sanity / limit |\n|---|---|---|---|---|`);
  for (const fl of [1, 2, 3, 4, 5, 6]) { const a = D.curve.classic[fl], b = D.curve.combat[fl]; tables.push(`| ${fl} | ${a ? a.n : 0} | ${a ? a.sanity + ' / ' + a.max : '-'} | ${b ? b.n : 0} | ${b ? b.sanity + ' / ' + b.max : '-'} |`); }
  table(`First fight of each descent (${firsts.length} pairs that met the same encounter)`, D.firstFight, MAIN);
}
descentSection(descentRows, 'descents', 'Descents, smart bot');
// --descents-quick: descents with the quick bot (no search in its fights), a wider sample.
descentSection(keep(read(args['descents-quick'])), 'descentsQuick', 'Descents, quick bot');

if (args.json) fs.writeFileSync(args.json, JSON.stringify(results, null, 1));
const md = tables.join('\n') + '\n';
if (args.md) fs.writeFileSync(args.md, md); else process.stdout.write(md);
