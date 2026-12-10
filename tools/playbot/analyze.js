'use strict';
/* Summarises playtest records. node tools/playbot/analyze.js label=file.json [label=file.json ...] */
const fs = require('fs');
const Engine = require('../../js/engine.js');
const TEL = require('./telemetry.js');

const pct = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '-';
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
const med = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

function descentSummary(label, R) {
  const ok = R.filter(r => !r.error);
  const errs = R.filter(r => r.error);
  const won = ok.filter(r => r.result.won).length;
  const reach = n => ok.filter(r => r.result.floor >= n).length;
  const causes = {};
  for (const r of ok) causes[r.result.reason] = (causes[r.result.reason] || 0) + 1;
  console.log(`\n=== ${label}: ${ok.length} descents${errs.length ? `, ${errs.length} ERRORS` : ''} ===`);
  if (errs.length) console.log('  first error:', errs[0].error.split('\n').slice(0, 3).join(' | '));
  console.log(`  won ${pct(won, ok.length)} | reached floor ` + [2, 3, 4, 5, 6].map(n => `${n}:${pct(reach(n), ok.length)}`).join(' ') + ` | ended by ${JSON.stringify(causes)}`);
  console.log(`  fights per descent ${f1(avg(ok.map(r => r.fights.length)))}, wall time ${f1(avg(ok.map(r => r.ms)) / 1000)}s`);
  const F = ok.flatMap(r => r.fights);
  // VARIETY item 3's target: sanity at the start of Floors IV-VI at 40-70% of the limit.
  const st4 = ok.flatMap(r => (r.floorStarts || []).filter(x => x.floor >= 4));
  if (st4.length) console.log(`  start sanity Floors IV-VI: ${pct(avg(st4.map(x => x.sanity / x.max)), 1)} of the limit (${st4.length} floor starts; target 40-70%) | ` + [4, 5, 6].map(fl => { const y = st4.filter(x => x.floor === fl); return `F${fl} ${y.length ? pct(avg(y.map(x => x.sanity / x.max)), 1) : '-'}`; }).join(' '));
  console.log('  by floor: kind win% (n) | sanity & movers at floor start');
  for (let fl = 1; fl <= 6; fl++) {
    const row = ['fight', 'elite', 'boss'].map(k => { const x = F.filter(f => f.floor === fl && f.kind === k); return `${k} ${pct(x.filter(f => f.won).length, x.length)} (${x.length})`; }).join('  ');
    const st = ok.flatMap(r => r.floorStarts.filter(s => s.floor === fl));
    const bossTries = ok.map(r => r.fights.filter(f => f.floor === fl && f.kind === 'boss').length).filter(n => n > 0);
    const ends = F.filter(f => f.floor === fl && f.kind === 'boss' && f.won && f.sanityAfter != null);
    const endTxt = ends.length ? `${f1(avg(ends.map(f => f.sanityAfter)))}/${f1(avg(ends.map(f => f.maxSanity)))} (${pct(avg(ends.map(f => f.sanityAfter / f.maxSanity)), 1)})` : '-';
    console.log(`   F${fl}: ${row} | start sanity ${f1(avg(st.map(s => s.sanity)))}/${f1(avg(st.map(s => s.max)))} (${pct(avg(st.map(s => s.sanity / s.max)), 1)}) end ${endTxt} movers ${f1(avg(st.map(s => s.movers)))} | boss tries ${f1(avg(bossTries))}`);
  }
  return { ok, F };
}

function fightSummary(label, F) {
  if (!F.length) return;
  const A = F.flatMap(f => f.attacks.filter(a => a.result));
  const blind = A.filter(a => !a.known && a.cands >= 3);
  const coin = A.filter(a => a.winp > 0.3 && a.winp < 0.7);
  const sure = A.filter(a => a.winp >= 0.95);
  const bad = A.filter(a => a.winp <= 0.1);
  const won = a => a.result === 'attacker' || a.result === 'capture';
  console.log(`\n--- ${label}: ${F.length} fights ---`);
  console.log(`  won ${pct(F.filter(f => f.won).length, F.length)} | turns median ${med(F.map(f => f.turns))} (won ${med(F.filter(f => f.won).map(f => f.turns))}, lost ${med(F.filter(f => !f.won).map(f => f.turns))}) | first contact turn ${f1(avg(F.filter(f => f.turnsToFirstContact).map(f => f.turnsToFirstContact)))}`);
  const reasons = {}; for (const f of F) reasons[(f.won ? 'W:' : 'L:') + f.reason] = (reasons[(f.won ? 'W:' : 'L:') + f.reason] || 0) + 1;
  console.log(`  endings ${JSON.stringify(reasons)}`);
  console.log(`  player attacks/fight ${f1(A.length / F.length)} | enemy attacks/fight ${f1(avg(F.map(f => f.enemyAttacks)))} (enemy wins ${pct(F.reduce((a, f) => a + f.enemyAttackWins, 0), F.reduce((a, f) => a + f.enemyAttacks, 0))})`);
  console.log(`  attacks: blind ${pct(blind.length, A.length)} (won ${pct(blind.filter(won).length, blind.length)}) | coin-flip ${pct(coin.length, A.length)} | sure ${pct(sure.length, A.length)} | hopeless ${pct(bad.length, A.length)} | on a known piece ${pct(A.filter(a => a.known).length, A.length)}`);
  const byAtt = {}; for (const a of A) { byAtt[a.att] = byAtt[a.att] || { n: 0, w: 0 }; byAtt[a.att].n++; if (won(a)) byAtt[a.att].w++; }
  console.log('  attacker use: ' + Object.entries(byAtt).sort((a, b) => b[1].n - a[1].n).map(([t, v]) => `${t} ${v.n} (${pct(v.w, v.n)})`).join(', '));
  const IL = F.filter(f => 'illegal' in f), C15 = F.filter(f => f.cands15 != null);
  if (IL.length) console.log(`  illegal moves chosen ${IL.reduce((a, f) => a + f.illegal, 0)} in ${IL.length} fights | candidate kinds per hidden horror at turn 15 ${C15.length ? f1(avg(C15.map(f => f.cands15))) : '-'} (${C15.length} fights)`);
  console.log(`  info: enemy pieces known at end ${f1(avg(F.map(f => f.revealedAtEnd)))} revealed + ${f1(avg(F.map(f => f.deducedAtEnd)))} deduced | eye-seen ${f1(avg(F.map(f => f.eyeSeen)))}`);
  console.log(`  bluff: masks ${f1(avg(F.map(f => f.masks)))} | fooled at end ${f1(avg(F.map(f => f.fooled)))} | ambushes ${f1(avg(F.map(f => f.ambushes)))}`);
  const lc = x => x.length ? `${f1(avg(x.map(f => f.leadChanges)))} (${x.length})` : '-';
  console.log(`  lead changes by kind: ordinary ${lc(F.filter(f => f.kind === 'fight'))} | elite ${lc(F.filter(f => f.kind === 'elite'))} | master ${lc(F.filter(f => f.kind === 'boss'))}`);
  console.log(`  tension: lead changes ${f1(avg(F.map(f => f.leadChanges)))} | won from behind (<= -5) ${pct(F.filter(f => f.won && f.minLead <= -5).length, F.filter(f => f.won).length)} | lost from ahead (>= +5) ${pct(F.filter(f => !f.won && f.maxLead >= 5).length, F.filter(f => !f.won).length)}`);
  console.log(`  cost: own pieces dead/fight ${f1(avg(F.map(f => f.myDead.length)))} (lost for good ${f1(avg(F.map(f => (f.fallen || []).length)))}) | enemy dead ${f1(avg(F.map(f => f.enemyDead)))} | sanity lost to sights ${f1(avg(F.map(f => f.sanityLost || 0)))}`);
  const D = F.flatMap(f => f.decisions || []);
  if (D.length) {
    const close = D.filter(d => d.best - d.second < 0.75);
    const matters = D.filter(d => d.best - d.worst > 4);
    const interesting = D.filter(d => d.best - d.second < 0.75 && d.best - d.worst > 4);
    console.log(`  decisions: ${f1(D.length / F.length)}/fight, legal moves ${f1(avg(D.map(d => d.n)))} | close call ${pct(close.length, D.length)} | high stakes ${pct(matters.length, D.length)} | both ${pct(interesting.length, D.length)} | search disagrees with one-ply AI ${pct(D.filter(d => !d.oneplyAgrees).length, D.length)}`);
  }
  const tw = F.filter(f => f.boss);
  if (tw.length) console.log(`  twists per boss fight: ` + ['called', 'mended', 'grief', 'shuffled', 'lamped', 'followed', 'moths'].map(k => `${k} ${f1(avg(tw.map(f => f.twists[k] || 0)))}`).join(' '));
  if (tw.length) {
    // Masters that wake: the share of their fights that woke, the win rate after waking, the mean turn it woke.
    const wk = tw.filter(f => f.hasWake), woke = wk.filter(f => f.woke);
    if (wk.length) console.log(`  waking masters: woke ${pct(woke.length, wk.length)} (${wk.length} fights) | won after waking ${pct(woke.filter(f => f.won).length, woke.length)} | woke on turn ${f1(avg(woke.map(f => f.turnWoke || 0)))} | lead at waking ${f1(avg(woke.filter(f => f.leadAtWake != null).map(f => f.leadAtWake)))} | lead changes ${f1(avg(wk.map(f => f.leadChanges)))} (after waking ${f1(avg(woke.map(f => f.leadChangesAwake || 0)))})`);
    const ids = [...new Set(tw.map(f => f.boss))];
    console.log('  masters (won/tries, lead changes, median turns; woke, won after waking): ' + ids.map(id => {
      const x = tw.filter(f => f.boss === id), w = x.filter(f => f.woke);
      const wake = x.some(f => f.hasWake) ? ` woke ${pct(w.length, x.length)} won ${pct(w.filter(f => f.won).length, w.length)}` : '';
      return `${id} ${pct(x.filter(f => f.won).length, x.length)} (${x.length}) lc ${f1(avg(x.map(f => f.leadChanges)))} t${med(x.map(f => f.turns))}${wake}`;
    }).join(' | '));
  }
  // Nerve (docs/VARIETY.md item 3): Steels a fight, their price, fights begun shaken, and the grief masters' win rates.
  const nv = F.filter(f => f.steels != null);
  if (nv.length) {
    const grief = id => { const x = F.filter(f => f.boss === id); return x.length ? `${id} ${pct(x.filter(f => f.won).length, x.length)} (${x.length})` : `${id} -`; };
    const nb = nv.filter(f => f.kind === 'boss');
    console.log(`  nerve: steels/fight ${f1(avg(nv.map(f => f.steels)))} (fights with one ${pct(nv.filter(f => f.steels > 0).length, nv.length)}; masters ${f1(avg(nb.map(f => f.steels)))}) | saved a losing attack ${pct(nv.reduce((a, f) => a + (f.steelSaved || 0), 0), nv.reduce((a, f) => a + f.steels, 0))} of steels | sanity on steel ${f1(avg(nv.map(f => f.steelPaid || 0)))} | begun shaken ${pct(nv.filter(f => f.shaken).length, nv.length)} | ${grief('mourner')} | ${grief('mare')}`);
  }
  // Roguelike pass 6: the reveal power-ups. Fights that held each (a survey or the Missing Courier’s Dispatch the bot could weigh, the Runner’s
  // Field Notes’ picks, a turned Eye), what each did, and the sanity the Missing Courier’s Dispatch and the Eyes cost.
  const held = id => F.filter(f => (f.held || []).indexOf(id + '|player') >= 0);
  const sv = held('survey'), ld = held('lastDispatch'), sr = F.filter(f => f.scoutPicks > 0), te = F.filter(f => f.eyesTurned != null);
  if (sv.length || ld.length || sr.length || te.length) {
    console.log(`  reveals: survey used in ${pct(sv.filter(f => f.actions && f.actions.survey).length, sv.length)} of ${sv.length} fights | scout picks/fight ${f1(avg(sr.map(f => f.scoutPicks)))} (${sr.length}) | ` +
      `dispatches/fight ${f1(avg(ld.map(f => f.dispatches || 0)))} (in ${pct(ld.filter(f => f.dispatches > 0).length, ld.length)} of ${ld.length}) | turned on ${pct(te.filter(f => f.eyesTurned).length, te.length)} of ${te.length}, ` +
      `sights/fight ${f1(avg(te.map(f => f.sights || 0)))} | sanity on sights ${f1(avg(F.filter(f => f.sightPaid).map(f => f.sightPaid)))}`);
  }
  // Roguelike pass 6, the fortification stage: Engineer's Kit used, Salt Circle's first attack met, the Gull Row Wards’ trap
  // moves, and the horrors' attacks a turn in fights with the Gull Row Wards against those without (the plan's 70% floor).
  const fk = held('fortify'), sc = held('saltCircle'), ww = held('walkingWards');
  if (fk.length || sc.length || ww.length) {
    const atk = xs => xs.length ? (xs.reduce((a, f) => a + (f.enemyAttacks || 0), 0) / Math.max(1, xs.reduce((a, f) => a + (f.turns || 0), 0))).toFixed(3) : '-';
    const nw = F.filter(f => (f.held || []).indexOf('walkingWards|player') < 0);
    console.log(`  fort: fortify used in ${pct(fk.filter(f => f.actions && f.actions.fortify).length, fk.length)} of ${fk.length} | salt circle held in ${pct(sc.filter(f => f.fired && f.fired['saltCircle|player']).length, sc.length)} of ${sc.length} | ` +
      `ward moves/fight ${f1(avg(ww.map(f => f.trapMoves || 0)))} (${ww.length}) | horrors' attacks/turn with wards ${atk(ww)}, without ${atk(nw)}`);
  }
  const deep = F.filter(f => f.floor >= 5);
  if (deep.length) console.log(`  deep floors: tide turned in ${pct(deep.filter(f => f.tide).length, deep.length)} of fights | lit corners ${f1(avg(F.map(f => f.litCorners || 0)))}`);
}

function relicSummary(ok) {
  const rel = {};
  for (const r of ok) for (const id of r.final.relics) { rel[id] = rel[id] || []; rel[id].push(r.result.floor); }
  const base = avg(ok.map(r => r.result.floor));
  console.log(`\n  relics at end (n, mean floor reached; all runs ${f1(base)}):`);
  console.log('   ' + Object.entries(rel).sort((a, b) => avg(b[1]) - avg(a[1])).map(([id, a]) => `${id} ${a.length} ${f1(avg(a))}`).join(' | '));
  const picks = {}; for (const r of ok) for (const p of r.rewards) picks[p] = (picks[p] || 0) + 1;
  console.log('  reward picks: ' + Object.entries(picks).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
  const nodes = {}; for (const r of ok) for (const n of r.nodes) nodes[n.kind] = (nodes[n.kind] || 0) + 1;
  console.log('  rooms entered: ' + Object.entries(nodes).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
  const ev = {}; for (const r of ok) for (const e of r.events) ev[e] = (ev[e] || 0) + 1;
  console.log('  event choices: ' + Object.entries(ev).sort().map(([k, n]) => `${k} ${n}`).join(', '));
}

/* ---------- Telemetry (pass 1): rules, offers, party, what was found out and how, timeouts ---------- */
const add = (o, k, n) => { o[k] = (o[k] || 0) + (n == null ? 1 : n); };
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n || 99);

function partySummary(ok) {
  const by = {};
  for (const r of ok) { const k = r.party || (r.cfg && r.cfg.start) || '?'; (by[k] = by[k] || []).push(r); }
  console.log('\n  party (descents, won, mean floor reached, fights/descent): ' + Object.entries(by).map(([k, R]) =>
    `${k} ${R.length} won ${pct(R.filter(r => r.result.won).length, R.length)} floor ${f1(avg(R.map(r => r.result.floor)))} f/d ${f1(avg(R.map(r => r.fights.length)))}`).join(' | '));
}

/* ruleFires: per rule and side, the fights that held it, the fights it fired in, and how often; DEAD when it fires
 * in fewer than 1 fight in 3 of those that held it. */
function ruleFires(F) {
  const T = F.filter(f => f.fired);
  if (!T.length) return;
  const held = {}, fights = {}, total = {};
  for (const f of T) {
    for (const k of f.held || []) add(held, k);
    for (const [k, n] of Object.entries(f.fired)) { add(fights, k); add(total, k, n); if (!f.held) add(held, k); }
  }
  console.log(`  rule firings (${T.length} fights; rule|side: fired in / held in, firings per fight when fired):`);
  const keys = Object.keys(held).sort((a, b) => (fights[b] || 0) - (fights[a] || 0) || held[b] - held[a]);
  if (!keys.length) { console.log('   none held'); return; }
  for (const k of keys) {
    const n = fights[k] || 0, h = Math.max(held[k], n);
    // A rule held by every side ('always': the seer's draw-back) has no fair denominator, and the playtest bots
    // use no Sleight or Raise, so neither is flagged. They do use Prod (a turn action) and the player's Forward!
    // where the bot weighs it (the smart bot's search: telemetry's `weighs`; the horrors' AI calls no free action).
    const id = k.split('|')[0], R = Engine.RULES[id], A = Engine.ACTIONS[id];
    const weighed = side => T.some(f => (f.held || []).indexOf(id + '|' + side) >= 0 && (f.weighs || []).indexOf(id) >= 0);
    const used = A && !R && (A.kind === 'turn' || (id === 'forward' && k.endsWith('|player') && weighed('player')));
    // A price (The Plaster Mask’s maskDebt) fires only when a disguise past the free ones is bought, which the bot
    // does only with cfg.paidMasks: not flagged.
    // The Trade action fires under its source's rule (counterintel, coveredPit, elasticDefense, shellGame), never its own.
    if (id === 'trade') { console.log(`   ${k}: held in ${h}  (fires under its source; see trades below)`); continue; }
    // Roguelike pass 6: The Missing Courier’s Dispatch’s action and the two placement choices fire under their rules.
    const UNDER = { dispatch: 'lastDispatch', scout: 'scoutReport', eyes: 'turnedEye' };
    if (UNDER[id]) { console.log(`   ${k}: held in ${h}  (fires under ${UNDER[id]})`); continue; }
    const note = A && !R && !used ? '  (an action: the bots use none)' : R && R.always ? '' : id === 'maskDebt' ? '  (a price: fires only for a disguise bought, cfg.paidMasks)' : n / h < 1 / 3 ? '  DEAD' : '';
    console.log(`   ${k}: ${n}/${h} (${pct(n, h)})${n ? ` x${f1(total[k] / n)}` : ''}${note}`);
  }
}

/* trades (roguelike pass 5): per source, the fights it was held in (its rule held), the fights the player traded
 * in, trades per such fight, and the share that were real swaps (the rest feints). DEAD under 1 fight in 3. */
const TRADE_SRC = ['counterintel', 'coveredPit', 'elasticDefense', 'shellGame'];
function trades(F) {
  const T = F.filter(f => f.held);
  const rows = [];
  for (const src of TRADE_SRC) {
    const H = T.filter(f => f.held.indexOf(src + '|player') >= 0);
    if (!H.length) continue;
    const U = H.filter(f => f.trades && f.trades[src]);
    const n = U.reduce((a, f) => a + f.trades[src], 0);
    rows.push(`   ${src}: traded in ${U.length}/${H.length} (${pct(U.length, H.length)})${U.length ? ` x${f1(n / U.length)}` : ''}${U.length / H.length < 1 / 3 ? '  DEAD' : ''}`);
  }
  if (!rows.length) return;
  const all = T.reduce((a, f) => a + Object.values(f.trades || {}).reduce((x, y) => x + y, 0), 0), sw = T.reduce((a, f) => a + (f.tradeSwaps || 0), 0);
  console.log(`  trades by the player, per source (fights traded in / fights held; ${all} trades, ${pct(sw, all)} real swaps, the rest feints):`);
  for (const r of rows) console.log(r);
}

/* infoSources: pieces found out by cause, both sides, and horrors identified by the cause of their last narrowing. */
function infoSources(F) {
  const T = F.filter(f => f.reveals);
  if (!T.length) return;
  const rev = { enemy: {}, player: {} }, id = {};
  for (const f of T) {
    for (const [k, n] of Object.entries(f.reveals)) { const [side, cause] = k.split('|'); add(rev[side] || (rev[side] = {}), cause, n); }
    for (const [k, n] of Object.entries(f.identified || {})) add(id, k, n);
  }
  const line = o => { const sum = Object.values(o).reduce((a, b) => a + b, 0); return sum ? top(o).map(([k, n]) => `${k} ${f1(n / T.length)} (${pct(n, sum)})`).join(', ') : 'none'; };
  console.log(`  horrors found out, per fight by cause: ${line(rev.enemy)}`);
  console.log(`  yours found out, per fight by cause: ${line(rev.player)}`);
  const idn = Object.values(id).reduce((a, b) => a + b, 0);
  console.log(`  horrors identified ${f1(idn / T.length)}/fight of ${f1(avg(T.map(f => f.theirs || 0)))} fielded, by last narrowing: ${line(id)}`);
}

/* timeouts: fights ended by the turn limit, how they were scored, per party. */
function timeouts(F) {
  const T = F.filter(f => 'timeout' in f);
  if (!T.length) return;
  const X = T.filter(f => f.timeout);
  const res = { won: X.filter(f => f.won).length, draw: X.filter(f => !f.won && f.shares && Math.abs(f.shares.player - f.shares.enemy) < 1e-9).length };
  res.lost = X.length - res.won - res.draw;
  const sh = X.filter(f => f.shares);
  console.log(`  timeouts ${X.length}/${T.length} (${pct(X.length, T.length)}): won ${res.won} drawn ${res.draw} lost ${res.lost}` +
    (sh.length ? ` | mean share standing yours ${pct(avg(sh.map(f => f.shares.player)), 1)} theirs ${pct(avg(sh.map(f => f.shares.enemy)), 1)}` : ''));
  const by = {};
  for (const f of T) { const k = f.party || '?'; by[k] = by[k] || { n: 0, t: 0 }; by[k].n++; if (f.timeout) by[k].t++; }
  console.log('   by party: ' + Object.entries(by).map(([k, v]) => `${k} ${pct(v.t, v.n)} (${v.t}/${v.n})${v.n >= 10 && v.t / v.n > 0.1 ? ' STALL' : ''}`).join(' | '));
  const byKind = {};
  for (const f of T) { byKind[f.kind] = byKind[f.kind] || { n: 0, t: 0 }; byKind[f.kind].n++; if (f.timeout) byKind[f.kind].t++; }
  console.log('   by kind: ' + Object.entries(byKind).map(([k, v]) => `${k} ${pct(v.t, v.n)}`).join(' | '));
}

/* pickRates: every card offered and taken, by screen; OBVIOUS above 70%, IGNORED below 10% (offered 5+ times). */
function pickRates(ok) {
  const O = ok.flatMap(r => r.offers || []);
  if (!O.length) return;
  const screens = {};
  for (const o of O) {
    const s = screens[o.screen] = screens[o.screen] || { n: 0, skip: 0, cards: {} };
    s.n++; if (!o.pick.length) s.skip++;
    o.cards.forEach((c, i) => {
      const k = c.kind === 'unit' ? `${c.id}${c.quirks && c.quirks.length ? '+' + c.quirks.join('+') : ''}` : c.id || c.kind;
      const name = c.kind === 'unit' ? 'unit:' + c.id : k;
      const e = s.cards[name] = s.cards[name] || { off: 0, took: 0, gifted: 0, giftedTook: 0 };
      e.off++; if (o.pick.indexOf(i) >= 0) e.took++;
      if (c.quirks && c.quirks.length) { e.gifted++; if (o.pick.indexOf(i) >= 0) e.giftedTook++; }
    });
  }
  console.log(`\n  offers (${O.length} screens; card offered/taken):`);
  for (const [name, s] of Object.entries(screens)) {
    console.log(`   ${name}: ${s.n} screens, nothing taken (silver, or the stair left alone) ${pct(s.skip, s.n)}`);
    const rows = Object.entries(s.cards).sort((a, b) => b[1].off - a[1].off);
    console.log('    ' + rows.map(([k, e]) => {
      const r = e.took / e.off, flag = e.off >= 5 ? (r > 0.7 ? ' OBVIOUS' : r < 0.1 ? ' IGNORED' : '') : '';
      return `${k} ${e.took}/${e.off} (${pct(e.took, e.off)})${e.gifted ? ` with ability ${e.giftedTook}/${e.gifted}` : ''}${flag}`;
    }).join(', '));
  }
}

/* kindRates (pass 4, bot stage): on the reward screens, how often each kind of card is taken when it is offered
 * (a piece, a relic, Teach, a promotion, Retrain, a refit), and how often the silver is; on an ordinary fight's
 * screen by lane too (Recruit, Relic, Drill, silver). The plan's check: each between 10% and 70% (OBVIOUS above,
 * IGNORED below, offered 10 times or more). Also the trader's tutor and Training. */
function kindRates(ok) {
  const O = ok.flatMap(r => r.offers || []).filter(o => /^(reward|draft)/.test(o.screen));
  if (!O.length) return;
  const flag = (t, n) => n >= 10 ? (t / n > 0.7 ? ' OBVIOUS' : t / n < 0.1 ? ' IGNORED' : '') : '';
  const line = (rows, n) => Object.entries(rows).sort((a, b) => b[1].off - a[1].off).map(([k, e]) => `${k} ${e.took}/${e.off} (${pct(e.took, e.off)})${flag(e.took, e.off)}`).join(', ');
  const by = (screens, keyOf) => {
    const X = O.filter(o => screens.indexOf(o.screen) >= 0), rows = {};
    for (const o of X) {
      const seen = new Set();
      o.cards.forEach((c, i) => { const k = keyOf(c); const e = rows[k] = rows[k] || { off: 0, took: 0 }; if (!seen.has(k)) { e.off++; seen.add(k); } if (o.pick.indexOf(i) >= 0) e.took++; });
      const skip = o.mixedReward || o.screen.startsWith('draft') ? 'pass' : 'silver';
      const e = rows[skip] = rows[skip] || { off: 0, took: 0 }; e.off++; if (!o.pick.length) e.took++;
    }
    return { rows, n: X.length };
  };
  const drafts = ['draft', 'draft-elite', 'draft-master'];
  const draft = by(drafts, c => c.kind === 'unit' ? 'recruit' : 'train');
  if (draft.n) {
    console.log(`  recruitment drafts (${draft.n}): ${line(draft.rows)}`);
    const tier = by(drafts, c => c.kind === 'unit' ? c.rarity || 'common' : 'train');
    console.log(`   draft cards by rarity: ${line(tier.rows)}`);
  }
  const all = by(['reward', 'reward-elite', 'reward-master'], c => c.kind);
  console.log(`  reward cards by kind (${all.n} screens; offered on a screen / taken): ${line(all.rows)}`);
  const lane = by(['reward'], c => c.lane || c.kind);
  console.log(`   ordinary fights by lane (${lane.n}): ${line(lane.rows)}`);
  for (const s of ['reward-elite', 'reward-master']) { const x = by([s], c => c.kind); if (x.n) console.log(`   ${s} (${x.n}): ${line(x.rows)}`); }
  const sv = ok.flatMap(r => r.services || []);
  if (ok.some(r => r.services)) { const m = {}; for (const x of sv) add(m, x.what); console.log(`  the trader's services: ${top(m).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'} (${f1(sv.length / ok.length)} a descent)`); }
}

/* The rest sites and the stair (pass 4): what each night went to (rest, train, study; retrain and drill beside it), and what
 * the stair's picks went to. The plan's check: Train under 80% of camps. */
function campChoices(ok) {
  const C = ok.flatMap(r => r.camp || []), S = ok.flatMap(r => r.stair || []);
  if (!C.length && !S.length) return;
  const n = {}; for (const c of C) n[c.act] = (n[c.act] || 0) + 1;
  const nights = C.filter(c => c.act !== 'retrain' && c.act !== 'drill').length;
  console.log(`  rest sites (${nights} nights): ${['rest', 'train', 'study'].map(k => `${k} ${pct(n[k] || 0, nights)}`).join(', ')}; retrained beside the night ${n.retrain || 0}, drilled ${n.drill || 0}${nights && (n.train || 0) / nights > 0.8 ? ' TRAIN>80%' : ''}`);
  if (S.length) { const m = {}; for (const x of S) m[x.pick] = (m[x.pick] || 0) + 1; console.log(`  stair picks (${S.length}): ${Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`); }
}

/* fielding (pass 3): per floor, pieces fielded, places left empty, traps fielded (and the share of lineups with one
 * when the roster owns one), the strength fielded and met, and what bound the budget; per style (players.styleOf),
 * fights, wins and timeouts (STALL above 10%); and the styles of won descents (each descent's most common style), per
 * party. */
function fielding(ok, F) {
  const T = F.filter(f => f.fielded != null);
  if (!T.length) return;
  console.log(`  fielding (${T.length} fights): floor: pieces fielded | places empty | traps fielded (lineups with a trap when the roster owns one) | strength fielded -> horror movers met | host`);
  for (let fl = 1; fl <= 6; fl++) {
    const x = T.filter(f => f.floor === fl);
    if (!x.length) continue;
    const own = x.filter(f => f.rosterTraps > 0), bound = {};
    for (const f of x) add(bound, f.bound || '?');
    const H = x.filter(f => f.H != null);
    console.log(`   F${fl} (${x.length}): ${f1(avg(x.map(f => f.fielded)))} | ${f1(avg(x.map(f => f.empty)))} (none empty ${pct(x.filter(f => !f.empty).length, x.length)}) | ${f1(avg(x.map(f => f.traps)))} (${pct(own.filter(f => f.traps > 0).length, own.length)} of ${own.length}) | S ${f1(avg(x.map(f => f.S || 0)))} -> met ${f1(avg(x.map(f => f.met || 0)))}${H.length ? ` (H ${f1(avg(H.map(f => f.H)))})` : ''} | ${top(bound).map(([k, n]) => `${k} ${n}`).join(', ')} | roster ${f1(avg(x.map(f => f.roster || 0)))}`);
  }
  const by = {};
  for (const f of T) { const s = by[f.style || '?'] = by[f.style || '?'] || { n: 0, w: 0, t: 0 }; s.n++; if (f.won) s.w++; if (f.timeout) s.t++; }
  console.log('  styles (fights, won, timeouts): ' + top(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.n]))).map(([k]) => { const v = by[k]; return `${k} ${v.n} won ${pct(v.w, v.n)} timeouts ${pct(v.t, v.n)}${v.n >= 10 && v.t / v.n > 0.1 ? ' STALL' : ''}`; }).join(' | '));
  if (!ok) return;
  // Dismiss (pass 3): pieces the bot sent home, per descent, by screen and by floor, and the silver they brought.
  const D = ok.flatMap(r => r.dismissals || []);
  if (ok.some(r => r.dismissals)) {
    const scr = {}, fl = {}; for (const d of D) { add(scr, d.screen); add(fl, 'F' + d.floor); }
    console.log(`  dismissed: ${f1(D.length / ok.length)} a descent (${D.length}); by screen ${top(scr).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}; by floor ${top(fl).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}; silver ${D.reduce((a, d) => a + (d.pay || 0), 0)}`);
  }
  const styleOfRun = r => { const c = {}; for (const f of r.fights) if (f.style) add(c, f.style); return (top(c)[0] || ['?'])[0]; };
  // Build spread (pass 4): every descent's style, per expedition, won or not (wins are few at the reduced settings).
  const line0 = o => { const n = Object.values(o).reduce((a, b) => a + b, 0); return top(o).map(([k, v]) => `${k} ${pct(v, n)}`).join(', ') + ` (${Object.values(o).filter(v => v / n >= 0.1).length} at 10%+)`; };
  const every = {};
  for (const r of ok) { const p = every[r.party || '?'] = every[r.party || '?'] || {}; add(p, styleOfRun(r)); }
  console.log(`  styles of every descent, per expedition: ` + Object.entries(every).map(([p, o]) => `${p}: ${line0(o)}`).join(' | '));
  const W = ok.filter(r => r.result.won);
  if (!W.length) return;
  const all = {}, party = {};
  for (const r of W) { const s = styleOfRun(r); add(all, s); const p = party[r.party || '?'] = party[r.party || '?'] || {}; add(p, s); }
  const line = o => { const n = Object.values(o).reduce((a, b) => a + b, 0); return top(o).map(([k, v]) => `${k} ${pct(v, n)}`).join(', ') + ` (${Object.values(o).filter(v => v / n >= 0.1).length} at 10%+)`; };
  console.log(`  styles of won descents (${W.length}): ${line(all)}`);
  for (const [p, o] of Object.entries(party)) console.log(`   ${p}: ${line(o)}`);
}

/* The draw (pass 4): relics taken per descent (plan: 6-8), distinct rares offered (4-5), legendaries offered and
 * taken (about 2 and 0.6-1) and the floor of the first offer (by Floor III), and the Provisions shelf: the share of
 * descents that bought each provision (PROVISIONS>60% above the plan's limit). */
function draws(ok) {
  if (!ok.some(r => r.offers)) return;
  const per = ok.map(r => {
    const O = r.offers || [], rares = new Set(), legs = new Set();
    let first = null, taken = 0, legTaken = 0;
    for (const o of O) o.cards.forEach((c, i) => {
      if (c.kind !== 'relic') return;
      if (c.rarity === 'rare') rares.add(c.id);
      if (c.rarity === 'legendary') { legs.add(c.id); if (first == null) first = o.floor; }
      if (o.pick.indexOf(i) >= 0 && c.rarity !== 'provision') { taken++; if (c.rarity === 'legendary') legTaken++; }
    });
    return { rares: rares.size, legs: legs.size, first, taken, legTaken, floor: r.result.floor, won: r.result.won, screens: O.filter(o => /^reward/.test(o.screen)).length };
  });
  const firstBy3 = per.filter(x => x.first != null && x.first <= 3).length;
  const deep = per.filter(x => x.won || x.floor >= 5), scr = per.reduce((a, x) => a + x.screens, 0);
  console.log(`  draw, descents that reached Floor V or won (${deep.length}): relics taken ${f1(avg(deep.map(x => x.taken)))}, distinct rares offered ${f1(avg(deep.map(x => x.rares)))}; over all descents ${f1(scr ? 17 * per.reduce((a, x) => a + x.taken, 0) / scr : 0)} relics taken per 17 reward screens (a whole descent's)`);
  console.log(`  draw: relics taken ${f1(avg(per.map(x => x.taken)))} a descent; distinct rares offered ${f1(avg(per.map(x => x.rares)))}; legendaries offered ${f1(avg(per.map(x => x.legs)))}, taken ${f1(avg(per.map(x => x.legTaken)))}; first legendary by Floor III in ${pct(firstBy3, per.length)}`);
  if (!ok.some(r => r.provisions)) return;
  const shown = {}, bought = {};
  for (const r of ok) { const b = new Set(); for (const x of r.provisions || []) { add(shown, x.id); if (x.bought) b.add(x.id); } for (const id of b) add(bought, id); }
  console.log(`  provisions (share of ${ok.length} descents buying each; shown on shelves): ${Object.keys(shown).sort().map(id => `${id} ${pct(bought[id] || 0, ok.length)} (shown ${shown[id]})${(bought[id] || 0) / ok.length > 0.6 ? ' PROVISIONS>60%' : ''}`).join(', ')}`);
}

/* The chain (docs/ENGINE_REWORK.md, phase 1): each of your turns' count of actions (sim.js t.chain, a histogram, and
 * t.chainBest), by floor, kind of fight, expedition and build (the lineup's style): turns counted, the mean chain, the
 * share of turns at 3 and more (the plaque's threshold) and at 5 and more, the fights' mean longest and the longest. */
function chainRow(x) {
  const H = {};
  for (const f of x) for (const [k, n] of Object.entries(f.chain || {})) add(H, +k, n);
  const turns = Object.values(H).reduce((a, b) => a + b, 0);
  if (!turns) return null;
  const sum = Object.entries(H).reduce((a, [k, n]) => a + k * n, 0), at = m => Object.entries(H).filter(([k]) => +k >= m).reduce((a, [, n]) => a + n, 0);
  return { fights: x.length, turns, mean: sum / turns, p3: at(3) / turns, p5: at(5) / turns, best: avg(x.map(f => f.chainBest || 0)), max: Math.max(0, ...x.map(f => f.chainBest || 0)), H };
}
const chainLine = (k, r) => `${k} (${r.fights} fights, ${r.turns} turns): mean ${f1(r.mean)} | 3+ ${pct(r.p3, 1)} | 5+ ${pct(r.p5, 1)} | fight's longest ${f1(r.best)}, max ${r.max}`;
function chains(label, F) {
  const T = F.filter(f => f.chain);
  const all = chainRow(T);
  if (!all) return;
  console.log(`  chain (your turns' count of actions): ${chainLine('all', all)}`);
  console.log(`   lengths: ${Object.keys(all.H).sort((a, b) => a - b).map(k => `${k}:${pct(all.H[k], all.turns)}`).join(' ')}`);
  const group = (name, keyOf, order) => {
    const by = {};
    for (const f of T) (by[keyOf(f)] = by[keyOf(f)] || []).push(f);
    const keys = order ? order.filter(k => by[k]) : Object.keys(by).sort((a, b) => by[b].length - by[a].length);
    console.log(`   by ${name}:`);
    for (const k of keys) { const r = chainRow(by[k]); if (r) console.log(`    ${chainLine(k, r)}`); }
  };
  group('floor', f => 'F' + f.floor, ['F1', 'F2', 'F3', 'F4', 'F5', 'F6']);
  group('kind', f => f.kind, ['fight', 'elite', 'boss']);
  group('expedition', f => f.party || '?');
  group('build', f => f.style || '?');
}

function telemetry(label, ok, F) {
  chains(label, F);
  if (!F.some(f => f.fired)) return;
  console.log(`\n--- ${label}: telemetry ---`);
  if (ok) partySummary(ok);
  ruleFires(F);
  trades(F);
  infoSources(F);
  timeouts(F);
  TEL.summary(F, ok);
  fielding(ok, F);
  if (ok) pickRates(ok);
  if (ok) kindRates(ok);
  if (ok) campChoices(ok);
  if (ok) draws(ok);
}

module.exports = { ruleFires, fielding, draws, kindRates, chains, chainRow };
if (require.main === module) {
  const sets = process.argv.slice(2).map(a => { const [label, file] = a.split('='); return { label, R: JSON.parse(fs.readFileSync(file, 'utf8')) }; });
  for (const { label, R } of sets) {
    if (R[0] && R[0].fights) {
      const { ok, F } = descentSummary(label, R);
      fightSummary(label + ' (all fights)', F);
      relicSummary(ok);
      telemetry(label, ok, F);
    } else {
      fightSummary(label, R.filter(r => !r.error));
      telemetry(label, null, R.filter(r => !r.error));
      const errs = R.filter(r => r.error); if (errs.length) console.log('  ERRORS', errs.length, errs[0].error.split('\n')[0]);
    }
  }
}
