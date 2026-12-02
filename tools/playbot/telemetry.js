'use strict';
/* The horrors' telemetry (docs/AI.md 8): what each horror move was weighed as (ev.ai, set by Run.enemyMove) and what
 * the state was, kept per fight on the bot's record (t.horrors), and the "=== horrors ===" block analyze.js prints
 * against the targets. It reads the real state only to measure (where the true Volume stood, whether a moth died):
 * nothing here reaches the horrors. */
const Engine = require('../../js/engine.js');
const Deduce = require('../../js/deduce.js');
const { INFO } = Engine;

function start(t, g) {
  t.horrors = { moves: 0, attacks: 0, mothAttacks: [], firstMoth: null, mothsStart: alive(g, 'runner'), moths3: null, moths10: null,
    unguarded: 0, guardTurns: 0, sure: 0, sureTaken: 0, sevenLost: 0, gated: 0, probes: 0, skill: null, early: 0, late: 0,
    volRank: {}, attacksBehind: { early: 0, late: 0 }, movesBehind: { early: 0, late: 0 }, phases: {}, endgame: 0,
    searched: 0, cut: 0, searchMs: [], changed: 0 };
}
const alive = (g, type) => g.pieces.filter(p => p.owner === 'enemy' && p.alive && p.type === type).length;

/* Before a horror move: what they could take for sure (a revealed piece their attacker beats whatever its abilities). */
function before(t, g) {
  const h = t.horrors;
  if (!h) return null;
  const view = Engine.viewFor(g, 'enemy');
  // A free kill: a revealed piece the attacker beats whatever its abilities, on a square no other piece of the
  // player's that may move stands beside (by the horrors' own marks), so taking it risks nothing next turn.
  const sure = [], b = Deduce.ofView(view);
  const mayMove = q => { if (q.revealed && q.type) return INFO[q.type].mover; const d = Deduce.distOf(b, q); return Object.keys(d).some(t => INFO[t].mover && d[t] > 0); };
  for (const m of Engine.legalMoves(view, 'enemy')) {
    if (!m.attack) continue;
    const q = view.pieces.find(x => x.id === m.attack), p = view.pieces.find(x => x.id === m.pieceId);
    if (!q.revealed || !q.type) continue;
    const r = Engine.outcome(p.type, q.type, Engine.fightOpts(view, p, q));
    if (r !== 'attacker' && r !== 'capture') continue;
    const guarded = view.pieces.some(x => x.owner === 'player' && x.alive && x.id !== q.id && Math.abs(x.r - q.r) + Math.abs(x.c - q.c) === 1 && mayMove(x));
    if (!guarded || r === 'capture') sure.push(m.attack);
  }
  const vol = g.pieces.find(p => p.owner === 'enemy' && p.alive && p.type === 'banner');
  let unguarded = false;
  if (vol) {
    // Guarded: a horror mover beside it, or no open way to it (every square beside it water, the edge or a horror).
    const open = Engine.DIRS.some(([dr, dc]) => { const r = vol.r + dr, c = vol.c + dc; if (!Engine.inBounds(g, r, c) || Engine.isLake(g, r, c)) return false; const x = Engine.pieceAt(g, r, c); return !x || x.owner === 'player'; });
    const guard = !open || g.pieces.some(p => p.owner === 'enemy' && p.alive && INFO[p.type].mover && Math.abs(p.r - vol.r) + Math.abs(p.c - vol.c) === 1);
    const near = g.pieces.some(p => p.owner === 'player' && p.alive && INFO[p.type].mover && Math.abs(p.r - vol.r) + Math.abs(p.c - vol.c) <= 3);
    if (near) { h.guardTurns++; if (!guard) { h.unguarded++; unguarded = true; } }
  }
  return { sure, warlord: g.pieces.find(p => p.owner === 'enemy' && p.alive && p.type === 'warlord') || null, unguarded };
}

/* After a horror move. */
function after(t, g, ev, pre) {
  const h = t.horrors;
  if (!h || !ev) return;
  h.moves++;
  if (ev.ai && ev.ai.skill != null) h.skill = ev.ai.skill;
  // Sound play (P5): the phase each move was weighed in, and how often they attack when behind, early and late.
  if (ev.ai && ev.ai.phase) h.phases[ev.ai.phase] = (h.phases[ev.ai.phase] || 0) + 1;
  if (ev.ai && ev.ai.endgame) h.endgame++;
  if (ev.ai && ev.ai.lead != null && ev.ai.lead < -1e-9) {
    const w = g.turnCount <= 15 ? 'early' : g.turnCount >= 46 ? 'late' : null;
    if (w && h.movesBehind) { h.movesBehind[w]++; if (ev.attack) h.attacksBehind[w]++; }
  }
  if (ev.ai && ev.ai.gatedAny) h.gated++;
  // The search (P7): how often it ran, what it cost, how often it played another move than the one-ply choice.
  if (ev.ai && ev.ai.searched && h.searchMs) { h.searched++; h.searchMs.push(+(ev.ai.ms || 0).toFixed(1)); if (ev.ai.oneply === false) h.changed++; }
  if (ev.ai && ev.ai.cut) h.cut = (h.cut || 0) + 1;
  if (ev.attack) {
    h.attacks++;
    const turn = g.turnCount;
    if (turn <= 15) h.early++;
    if (turn >= 46) h.late++;
    if (ev.type === 'runner') {
      h.mothAttacks.push({ turn, won: ev.attack.result === 'attacker' || ev.attack.result === 'capture', known: !!ev.attack.defWasRevealed });
      if (h.firstMoth == null) h.firstMoth = turn;
    }
    if (ev.ai && ev.ai.why === 'probe') h.probes++;
    if (pre && pre.sure.length) { h.sure++; if (pre.sure.indexOf(ev.attack.defenderId) >= 0 || (ev.ai && ev.ai.sure)) h.sureTaken++; }
    if (pre && pre.warlord && !pre.warlord.alive && ev.type === 'warlord' && !ev.attack.defWasRevealed) { h.sevenLost++; (h.sevenBy = h.sevenBy || []).push(ev.attack.defType); }
  } else if (pre && pre.sure.length) h.sure++;
}

/* At each player move: moths alive at turns 3 and 10, and where the true Volume stands in the player's elimination
 * order at turns 1, 10 and 20 (hidden horrors that never moved, back row first, then the most still friends beside:
 * the reading a still piece gives). */
function tick(t, g) {
  const h = t.horrors;
  if (!h) return;
  const turn = g.turnCount;
  if (turn >= 3 && h.moths3 == null) h.moths3 = alive(g, 'runner');
  if (turn >= 10 && h.moths10 == null) h.moths10 = alive(g, 'runner');
  for (const at of [1, 10, 20]) if (turn >= at && h.volRank[at] == null) h.volRank[at] = volRank(g);
}
function volRank(g) {
  const vol = g.pieces.find(p => p.owner === 'enemy' && p.alive && p.type === 'banner');
  if (!vol) return null;
  const view = Engine.viewFor(g, 'player'), b = Deduce.ofView(view), back = Engine.backRow(g, 'enemy');
  const cands = view.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed && !p.moved && ((b.pieces[p.id] && b.pieces[p.id].probs.banner) || 0) > 0);
  const still = p => Engine.DIRS.filter(([dr, dc]) => cands.some(q => q.r === p.r + dr && q.c === p.c + dc)).length;
  cands.sort((x, y) => ((y.r === back) - (x.r === back)) || (still(y) - still(x)) || (x.c - y.c));
  const i = cands.findIndex(p => p.id === vol.id);
  return i < 0 ? null : i + 1;
}
function end(t, g) {
  const h = t.horrors;
  if (!h) return;
  if (h.moths3 == null) h.moths3 = alive(g, 'runner');
  if (h.moths10 == null) h.moths10 = alive(g, 'runner');
  const vol = g.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
  // Where the Volume was set (it never moves): the back row, a corner, a trap beside it, and the plan's layout.
  if (vol) {
    const back = vol.r === Engine.backRow(g, 'enemy');
    const trap = g.pieces.some(p => p.owner === 'enemy' && p.type === 'mine' && Math.abs(p.r - vol.r) + Math.abs(p.c - vol.c) === 1);
    h.volume = { r: vol.r, c: vol.c, back, corner: back && (vol.c === 0 || vol.c === g.cols - 1), trap, tpl: (g.aiPlan && g.aiPlan.tpl) || 'classic' };
  }
  // The temperament (P8) and the rules of the player's it answered.
  h.temper = (g.aiPlan && g.aiPlan.temper) || 'none';
  if (g.aiPlan && g.aiPlan.mirror) h.mirror = true;
  if (g.aiPlan && g.aiPlan.answered) h.answered = g.aiPlan.answered.slice();
}

/* analyze.js: the "=== horrors ===" block, each metric against its target (docs/AI.md 8). */
const pct = (a, b) => (b ? (100 * a / b).toFixed(0) + '%' : '-');
function summary(F, descents) {
  const H = F.filter(f => f.horrors);
  if (!H.length) return;
  const n = H.length, hs = H.map(f => f.horrors);
  const withMoth = hs.filter(h => h.mothsStart > 0);
  const first12 = withMoth.filter(h => h.firstMoth != null && h.firstMoth <= 2).length;
  const dead = (k, h) => h.mothsStart > 0 ? h.mothsStart - h[k] : 0;
  const d3 = withMoth.filter(h => dead('moths3', h) > 0).length, d10 = withMoth.filter(h => dead('moths10', h) > 0).length;
  const ma = hs.flatMap(h => h.mothAttacks), maWon = ma.filter(a => a.won).length;
  const ug = hs.reduce((a, h) => a + h.unguarded, 0), gt = hs.reduce((a, h) => a + h.moves, 0);
  const sure = hs.reduce((a, h) => a + h.sure, 0), sureT = hs.reduce((a, h) => a + h.sureTaken, 0);
  const seven = hs.reduce((a, h) => a + h.sevenLost, 0);
  const to = H.filter(f => f.timeout).length;
  const back = hs.filter(h => h.volume && h.volume.back).length, vols = hs.filter(h => h.volume).length;
  const r20 = hs.filter(h => h.volRank[20] != null), first20 = r20.filter(h => h.volRank[20] === 1).length;
  const row = (name, val, target, ok) => console.log(`  ${(name + ':').padEnd(52)} ${String(val).padEnd(12)} target ${target.padEnd(10)} ${ok == null ? '' : ok ? 'PASS' : 'FAIL'}`);
  console.log(`\n=== horrors: ${n} fights (skills ${[...new Set(hs.map(h => h.skill))].sort().join(', ')}) ===`);
  row('first moth attack on turn 1-2 (fights with moths)', pct(first12, withMoth.length), '<= 20%', first12 / Math.max(1, withMoth.length) <= 0.2);
  row('a moth dead by turn 3', pct(d3, withMoth.length), '<= 25%', d3 / Math.max(1, withMoth.length) <= 0.25);
  row('a moth dead by turn 10', pct(d10, withMoth.length), '<= 50%', d10 / Math.max(1, withMoth.length) <= 0.5);
  row('moth attacks won', `${pct(maWon, ma.length)} of ${ma.length}`, '>= 25%', ma.length ? maWon / ma.length >= 0.25 : null);
  row('horror turns: Volume open, unguarded, a mover in 3', pct(ug, gt), '<= 3%', gt ? ug / gt <= 0.03 : null);
  row('free kills taken (no player mover beside)', `${pct(sureT, sure)} of ${sure}`, '>= 70%', sure ? sureT / sure >= 0.7 : null);
  row('the 7 lost on its own attack into a hidden piece', `${seven} in ${n}`, '<= 5/120', seven / n <= 5 / 120);
  row('timeouts', pct(to, n), '<= 30%', to / n <= 0.3);
  const sum = k => hs.reduce((a, h) => a + ((h.attacksBehind && h.attacksBehind[k]) || 0), 0), mov = k => hs.reduce((a, h) => a + ((h.movesBehind && h.movesBehind[k]) || 0), 0);
  const rE = sum('early') / Math.max(1, mov('early')), rL = sum('late') / Math.max(1, mov('late'));
  if (mov('early') && mov('late')) row('attacks when behind, turns 46-60 against 1-15', `${(rL / Math.max(1e-9, rE)).toFixed(2)}x (${(100 * rL).toFixed(0)}% / ${(100 * rE).toFixed(0)}%)`, '>= 1.5x', rL >= 1.5 * rE);
  // The search (P7): the share of horror moves it ran on, the share where it played another move than the one-ply
  // choice, its Node time per searched move, and its guard trips (0 in Node: the bot passes no guard).
  const sN = hs.reduce((a, h) => a + (h.searched || 0), 0);
  if (sN) {
    const ms = hs.flatMap(h => h.searchMs || []).sort((a, b) => a - b);
    console.log(`  search: on ${pct(sN, gt)} of moves, another move than one ply ${pct(hs.reduce((a, h) => a + (h.changed || 0), 0), sN)}, ms median ${ms[ms.length >> 1]} p95 ${ms[Math.floor(ms.length * 0.95)]}, cut ${hs.reduce((a, h) => a + (h.cut || 0), 0)}`);
  }
  const ph = {};
  for (const h of hs) for (const k in h.phases || {}) ph[k] = (ph[k] || 0) + h.phases[k];
  const phN = Object.values(ph).reduce((a, b) => a + b, 0);
  if (phN) console.log(`  phases: ${Object.keys(ph).sort().map(k => `${k} ${pct(ph[k], phN)}`).join(', ')}; endgame moves ${pct(hs.reduce((a, h) => a + (h.endgame || 0), 0), phN)}`);
  const corner = hs.filter(h => h.volume && h.volume.corner).length, trap = hs.filter(h => h.volume && h.volume.trap).length;
  const top2 = r20.filter(h => h.volRank[20] <= 2).length;
  // The same Volume column in consecutive fights of a descent (descents: the analyzer's records, fights in order).
  let pairs = 0, same = 0;
  for (const r of descents || []) {
    const vs = (r.fights || []).map(f => f.horrors && f.horrors.volume).filter(Boolean);
    for (let i = 1; i < vs.length; i++) { pairs++; if (vs[i].c === vs[i - 1].c) same++; }
  }
  const tpls = {};
  for (const h of hs) if (h.volume) tpls[h.volume.tpl] = (tpls[h.volume.tpl] || 0) + 1;
  row('Volume on the back row', pct(back, vols), '55-80%', vols ? back / vols >= 0.55 && back / vols <= 0.8 : null);
  row('Volume in a back corner', pct(corner, vols), '>= 10%', vols ? corner / vols >= 0.1 : null);
  row('a trap beside the Volume', pct(trap, vols), '35-60%', vols ? trap / vols >= 0.35 && trap / vols <= 0.6 : null);
  if (pairs) row('same Volume column in consecutive fights', `${pct(same, pairs)} of ${pairs}`, '<= 15%', same / pairs <= 0.15);
  row('elimination rule first at turn 20', `${pct(first20, r20.length)} of ${r20.length}`, '<= 35%', r20.length ? first20 / r20.length <= 0.35 : null);
  row('elimination rule top two at turn 20', pct(top2, r20.length), '<= 55%', r20.length ? top2 / r20.length <= 0.55 : null);
  console.log(`  layouts: ${Object.keys(tpls).sort().map(k => `${k} ${pct(tpls[k], vols)}`).join(', ')}`);
  // The temperaments (P8): each one's share of fights, its timeouts against the 30% target, and the player's wins.
  const tm = {};
  for (const f of H) { const k = f.horrors.temper || 'none'; const x = tm[k] = tm[k] || { n: 0, to: 0, won: 0 }; x.n++; if (f.timeout) x.to++; if (f.won) x.won++; }
  console.log(`  temperaments: ${Object.keys(tm).sort().map(k => `${k} ${pct(tm[k].n, n)} (timeouts ${pct(tm[k].to, tm[k].n)}, player won ${pct(tm[k].won, tm[k].n)})`).join(', ')}`);
  const an = {};
  for (const h of hs) for (const a of h.answered || []) an[a] = (an[a] || 0) + 1;
  if (Object.keys(an).length) console.log(`  answered: ${Object.keys(an).sort().map(k => `${k} ${an[k]}`).join(', ')}`);
}

module.exports = { start, before, after, tick, end, summary, volRank };
