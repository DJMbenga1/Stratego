'use strict';
/* Playtest players for None of Us May Wake.
 *
 * naive: the game's own one-ply AI moves its pieces; simple, sensible run choices; no disguises.
 * smart: Perfect-Information Monte Carlo search. For each move it samples K worlds consistent with what
 *        the player has seen (the deduction layer's distribution), plays every candidate move forward a few
 *        plies in each world with both sides on the game AI, and picks the best average outcome. It also
 *        plans its disguises and looks ahead on run choices.
 * Every player only ever reads the player's view of a fight: sampled worlds are built from it (sampleWorld).
 */
const Engine = require('../../js/engine.js');
const Deduce = require('../../js/deduce.js');
const AI = require('../../js/ai.js');
const C = require('../../js/content.js');
const Run = require('../../js/run.js');
const { INFO, TYPES } = Engine;

const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- Values ---------- */
function pieceValue(type, owner, s) {
  const opp = owner === 'player' ? 'enemy' : 'player';
  const alive = (side, t) => s.pieces.some(p => p.owner === side && p.alive && p.type === t);
  switch (type) {
    case 'warlord': return 11;
    case 'captain': return 7;
    case 'colonel': return 5;
    case 'major': return 4;
    case 'sapper': return alive(opp, 'mine') ? 3.6 : 2.5;
    case 'runner': return 1.6;
    case 'seer': return 2.4;
    case 'assassin': return alive(opp, 'warlord') ? 4 : 1;
    case 'martyr': return 2;
    case 'mine': return 1.5;
    default: return 0;
  }
}

/* Position value from the player's side. Own losses weigh more: in a run, the dead stay dead. */
function evaluate(s, cfg) {
  if (s.phase === 'over') return s.winner === 'player' ? 60 : -60;   // a draw ends the descent like a loss
  let v = 0;
  const pb = s.pieces.find(p => p.owner === 'player' && p.type === 'banner');
  const eb = s.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
  // The tools (docs/ROGUELIKE.md 5), valued in each sampled world: a 3 that can still prod, standing beside a
  // hidden trap, is a prod waiting to be made; a piece beside a horror of its own rank with a friend beyond it
  // (Pincer's anvil) wins that tie.
  const pm = s.mods && s.mods.player;
  if (pm && (pm.prod || pm.pincer || pm.vengeance)) {
    const prodLeft = pm.prod && s.uses && s.uses.player && s.uses.player.prod > 0;
    for (const p of s.pieces) {
      if (!p.alive || p.owner !== 'player' || !INFO[p.type].mover) continue;
      const canProd = prodLeft && (p.type === 'sapper' || (p.quirks || []).indexOf('sense') >= 0);
      // A prodder is drawn toward the nearest trap of the world (each sampled world puts them elsewhere, so on
      // average toward where traps are likely): half the prod's worth at two squares, a third at three...
      if (canProd) {
        let d = Infinity;
        for (const q of s.pieces) if (q.alive && q.owner === 'enemy' && q.type === 'mine') d = Math.min(d, Math.abs(q.r - p.r) + Math.abs(q.c - p.c));
        if (d > 1 && d < Infinity) v += (cfg.prodWeight != null ? cfg.prodWeight : 0.5) / d;
      }
      for (const [dr, dc] of Engine.DIRS) {
        const q = Engine.inBounds(s, p.r + dr, p.c + dc) && Engine.pieceAt(s, p.r + dr, p.c + dc);
        if (!q || q.owner !== 'enemy') continue;
        // A trap found by the prod is still a clear waiting to be made, so prodding does not throw the term away.
        if (canProd && q.type === 'mine') { v += cfg.prodWeight != null ? cfg.prodWeight : 0.5; break; }
        if (pm.pincer && INFO[q.type].mover && INFO[q.type].rank === INFO[p.type].rank && Engine.pincerAnvil(s, p, q)) v += (cfg.pincerWeight != null ? cfg.pincerWeight : 0.15) * pieceValue(q.type, 'enemy', s);
      }
      // Vengeance: an officer (a 5, 6 or 7) with a mover of yours beside it is avenged if it falls.
      if (pm.vengeance && INFO[p.type].rank >= 5 && Engine.DIRS.some(([dr, dc]) => {
        const f = Engine.inBounds(s, p.r + dr, p.c + dc) && Engine.pieceAt(s, p.r + dr, p.c + dc);
        return f && f.alive && f.owner === 'player' && INFO[f.type].mover;
      })) v += cfg.pairWeight != null ? cfg.pairWeight : 0.15;
    }
  }
  // The clock (pass 3): the turn limit scores the share of strength standing, and a fight that reaches it is a stall.
  // With cfg.hunt, from cfg.huntFrom of the limit (0.35) the mover of yours nearest the Volume of the world is drawn
  // to it, more as the limit nears (cfg.hunt at the limit, e.g. 8), so the look-ahead, which cannot see that far,
  // goes for the book in time. Each sampled world puts the book where the player's notes allow, so on average the
  // pull is toward the likeliest squares. Off by default: in 48 fixed fights each on Floors II and III it did not
  // cut the stalls (HANDOFF.md, pass 3 bot stage).
  const lim = s.maxTurns || 60, from = (cfg.huntFrom != null ? cfg.huntFrom : 0.35) * lim;
  const clock = Math.max(0, Math.min(1, ((s.turnCount || 0) - from) / Math.max(1, lim - from)));
  if (cfg.hunt && clock > 0 && eb) {
    let dmin = Infinity;
    for (const p of s.pieces) if (p.alive && p.owner === 'player' && INFO[p.type].mover) dmin = Math.min(dmin, Math.abs(p.r - eb.r) + Math.abs(p.c - eb.c));
    if (dmin < Infinity) v += cfg.hunt * clock * (1 - dmin / (s.rows + s.cols));
  }
  // With cfg.shareWeight (e.g. 30), the score the limit would give: the share of strength each side still has
  // standing, through a curve steep near level shares, so that behind near the end the bot takes the risk and ahead
  // it keeps its lead. Off by default for the same reason.
  if (cfg.shareWeight && clock > 0 && s.phase === 'battle') {
    const diff = Engine.strengthShare(s, 'player') - Engine.strengthShare(s, 'enemy');
    v += cfg.shareWeight * clock * clock * Math.tanh(8 * diff);
  }
  for (const p of s.pieces) {
    if (!p.alive) continue;
    const val = pieceValue(p.type, p.owner, s);
    if (p.owner === 'player') {
      v += val * (cfg.lossWeight || 1.3);
      if (p.revealed) v -= val * 0.06;
      if (eb && INFO[p.type].mover) v += 0.6 / (1 + Math.abs(p.r - eb.r) + Math.abs(p.c - eb.c));
    } else {
      v -= val;
      if (p.revealed) v += 0.25;
      // What a rule taught about a hidden horror (Final Transmission, Tripwire, Captured Orders): each kind it rules
      // out is worth a little, so a probe into a crowd beats one into a lone piece when the rule is held.
      else if (s.facts && s.facts.player && s.facts.player[p.id]) v += (cfg.infoWeight != null ? cfg.infoWeight : 0.04) * s.facts.player[p.id].length;
      if (pb && INFO[p.type].mover) { const d = Math.abs(p.r - pb.r) + Math.abs(p.c - pb.c); if (d <= 2) v -= 2.5 / d; }
    }
  }
  return v;
}

/* ---------- Worlds consistent with what the player knows ---------- */
/* Everything here starts from the player's view (Engine.viewFor), never the true state: the sampled worlds
 * can hold nothing the player has not seen. */
function playerBelief(g, blind) {
  const view = Engine.viewFor(g, 'player');
  let opp = view.pieces.filter(p => p.owner === 'enemy');
  // blind: knows the army list and what has been revealed, but draws no conclusions from movement.
  if (blind) opp = opp.map(p => Object.assign({}, p, { moved: false, movedFar: false }));
  return Deduce.deduce(opp, view.armies.enemy, blind ? {} : view.facts, { zones: blind ? [] : view.zones, farTypes: Engine.farTypes(view.mods.enemy) });
}

/* A full game state built from the player's view, with each hidden horror given a type drawn from the belief.
 * The horrors' hidden fields are guesses from public rules (an unseen seer still has its withdrawal, an
 * unmoved trap of a side with walking traps may still step), the rule stream is reseeded from rng, and the
 * horrors' own notes on the player are left empty. */
function sampleWorld(g, belief, rng) {
  const view = Engine.viewFor(g, 'player');
  const hidden = view.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed);
  for (let attempt = 0; attempt < 30; attempt++) {
    const rem = Object.assign({}, belief.remaining);
    const order = hidden.slice().sort(() => rng() - 0.5);
    const pick = {};
    let ok = true;
    for (const p of order) {
      const b = belief.pieces[p.id];
      const cands = (b ? b.cands : Object.keys(rem)).filter(t => rem[t] > 0);
      if (!cands.length) { ok = false; break; }
      let tot = 0; for (const t of cands) tot += (b && b.probs[t]) || 0.01;
      let roll = rng() * tot, t = cands[cands.length - 1];
      for (const x of cands) { roll -= (b && b.probs[x]) || 0.01; if (roll <= 0) { t = x; break; } }
      pick[p.id] = t; rem[t]--;
    }
    if (!ok) continue;
    return worldFromView(view, pick, rng);
  }
  return null;
}

function worldFromView(view, pick, rng) {
  const em = view.mods.enemy;
  const w = clone({
    presetId: null, cols: view.cols, rows: view.rows, deployRows: view.deployRows, maxTurns: view.maxTurns,
    lakeGrid: view.lakeGrid, armies: view.armies, mods: view.mods, twists: view.twists, eyes: view.eyes, tide: view.tide,
    lastMoved: { player: null, enemy: null }, facts: { player: view.facts, enemy: {} },
    rngState: ((rng() * 4294967295) >>> 0) || 1, phase: view.phase, turn: view.turn, turnCount: view.turnCount,
    // Both counted from public facts: the horrors move once a round, and the tide turns at a known turn.
    moves: view.moves ? { player: view.moves.player, enemy: view.moves.enemy } : { player: Math.max(0, view.turnCount - 1), enemy: Math.max(0, view.turnCount - 1) }, tideTurned: !!(view.tide && view.turnCount >= view.tide), winner: null, reason: null, lastMove: null, history: [],
    // The rules' counters and the extra-move state are public; zones and fact reasons are the player's own.
    uses: view.uses, extra: view.extra, movedThisTurn: view.movedThisTurn, memo: view.memo || { player: {}, enemy: {} },
    factWhy: { player: view.factWhy, enemy: {} }, zones: { player: view.zones, enemy: [] }, deployChoices: { player: [], enemy: [] },
    ruleRng: ((rng() * 4294967295) >>> 0) || 1,
    pieces: view.pieces,
  });
  for (const p of w.pieces) {
    if (p.owner !== 'enemy') continue;
    const guessed = p.id in pick;
    if (guessed) p.type = pick[p.id];
    // A dead or unknown horror's type stays as the view has it; a dead one is always known (it fell in a fight).
    if (!p.type) p.type = 'runner';
    p.mask = null; p.unit = null; p.kills = 0; p.lastFrom = null;
    p.withdraws = INFO[p.type].withdraw && !p.revealed ? INFO[p.type].withdraw + (em.extraWithdraw || 0) : 0;
    p.moveOnce = p.type === 'mine' && em.wardsMove && !p.moved ? 1 : 0;
  }
  return w;
}

function rngFrom(seed) { return Engine.makeRng(seed >>> 0); }

/* ---------- Smart fight play ---------- */
function searchMove(g, cfg, rng, tele) { return searchCore(g, cfg, rng, tele).move; }
/* The search: the best move by its average over sampled worlds. Returns { move, value, worlds, top } (top: the
 * candidates with their values, best first), so a free action can be weighed on the same worlds. */
function searchCore(g, cfg, rng, tele) {
  const view = Engine.viewFor(g, 'player');
  const scored = AI.scoreMoves(view, { rng, noise: false }).sort((a, b) => b.s - a.s);
  if (!scored.length) return { move: null };
  if (scored.length === 1 && !cfg.always) return { move: scored[0].m };
  const cands = scored.slice(0, cfg.width || 10);
  const belief = playerBelief(g, cfg.blind);
  // With prods left, the move that brings a 3 (or a piece with Forgery-sense) nearest a hidden horror that may be a
  // trap is always looked at too: the one-ply scores never send a 3 to stand beside a suspected trap.
  for (const m of prodApproach(view, belief, scored)) if (!cands.some(c => c.m === m.m)) cands.push(m);
  // With Pincer, the moves that close a hammer and anvil round a horror are looked at too.
  for (const m of pincerApproach(view, belief, scored)) if (!cands.some(c => c.m === m.m)) cands.push(m);
  // Late in the fight, the moves that go for the Volume.
  for (const m of huntApproach(view, belief, scored, cfg)) if (!cands.some(c => c.m === m.m)) cands.push(m);
  const K = cfg.samples || 8, depth = cfg.depth || 8;
  const worlds = [];
  for (let k = 0; k < K; k++) { const w = sampleWorld(g, belief, rng); if (w) worlds.push({ w, seed: (rng() * 4e9) >>> 0 }); }
  if (!worlds.length) return { move: cands[0].m };
  const results = cands.map(c => ({ m: c.m, v: playOut(worlds, c.m, cfg, depth), one: c.s })).sort((a, b) => b.v - a.v);
  if (tele) {
    const vs = results.map(r => r.v);
    tele.push({ n: scored.length, best: vs[0], second: vs[1], worst: vs[vs.length - 1], oneplyAgrees: results[0].m === cands[0].m });
  }
  return { move: results[0].m, value: results[0].v, worlds, top: results, belief };
}
/* One candidate's average over the worlds: the move, then both sides on the game AI for `depth` plies (a free
 * extra move of either side is just another ply). pre(s): something done first in each world (a free action, or a
 * turn-using one with m null). */
function playOut(worlds, m, cfg, depth, pre) {
  let total = 0;
  for (const { w, seed } of worlds) {
    const s = clone(w);
    const r = rngFrom(seed);
    try { if (pre && !pre(s)) { total += -999; continue; } if (m) Engine.applyMove(s, m); } catch (e) { total += -999; continue; }
    for (let ply = 0; ply < depth && s.phase === 'battle'; ply++) {
      const mv = AI.chooseMove(Engine.viewFor(s, s.turn), { rng: r, temperature: s.turn === 'player' && s.extra && s.extra.player ? 0 : 0.25 });
      if (!mv) break;
      Engine.applyMove(s, mv);
    }
    total += evaluate(s, cfg);
  }
  return total / worlds.length;
}

/* Forward! (and Forced March, which lets one piece make both moves): weighed on the search's own worlds. The best
 * few first moves are played again with Forward! called first, the second move chosen by the game AI in each world;
 * it is called when the best of them beats the plain best move by cfg.forwardMargin (a use is worth keeping for a
 * better turn). Returns { action } or null. */
function forwardCall(g, cfg, core) {
  if (cfg.forward === false || !core || !core.worlds || !core.top || !Engine.canAction(g, 'player', 'forward')) return null;
  const depth = cfg.depth || 8, width = cfg.forwardWidth || 4;
  const pre = s => !!Engine.useAction(s, 'player', 'forward', null);
  let best = -Infinity;
  for (const c of core.top.slice(0, width)) best = Math.max(best, playOut(core.worlds, c.m, cfg, depth, pre));
  const margin = cfg.forwardMargin != null ? cfg.forwardMargin : 1;
  return best > core.value + margin ? { action: { id: 'forward', target: null } } : null;
}

/* Pincer (docs/ROGUELIKE.md 5): the step that closes a hammer and anvil round a horror. A move that ends beside a
 * hidden or known horror with another of yours on the far side of it, in line, is worth looking at when that other
 * piece (or the one moving) may tie it: the chance the horror is of its rank is at least 0.2. The best
 * two by that chance join the search's candidates (the one-ply scores never plan the anvil). */
function pincerApproach(view, belief, scored) {
  if (!view.mods.player.pincer) return [];
  const at = (r, c) => Engine.inBounds(view, r, c) && Engine.pieceAt(view, r, c);
  const rankOf = p => INFO[p.type] ? INFO[p.type].rank : -1;
  const tieChance = (q, rank) => {
    const d = q.revealed ? { [q.type]: 1 } : Deduce.distOf(belief, q);
    let pr = 0; for (const t in d) if (INFO[t] && INFO[t].mover && INFO[t].rank === rank) pr += d[t];
    return pr;
  };
  const out = [];
  for (const x of scored) {
    if (x.m.attack) continue;
    const p = view.pieces.find(q => q.id === x.m.pieceId);
    let best = 0;
    for (const [dr, dc] of Engine.DIRS) {
      const q = at(x.m.r + dr, x.m.c + dc);
      if (!q || q.owner !== 'enemy' || !q.alive) continue;
      const f = at(q.r + dr, q.c + dc);
      if (!f || f.owner !== 'player' || f.id === p.id || !INFO[f.type].mover) continue;
      // Either piece may be the hammer: the one that moved, or the friend already beyond.
      best = Math.max(best, tieChance(q, rankOf(p)), tieChance(q, rankOf(f)));
    }
    if (best >= 0.2) out.push({ x, best });
  }
  return out.sort((a, b) => b.best - a.best).slice(0, 2).map(o => o.x);
}

/* Prodding Rod as a candidate of the search: each prod of a horror that may be a trap is played out on the search's
 * own worlds (the prod, then both sides on the game AI), and its value gets the worth of what the prod tells, which a
 * sampled world cannot see (in each world the bot already "knows" the trap): cfg.prodInfo times the chance it is a
 * trap times what the 3 would risk attacking it blind. Called when that beats the best move. Returns { action } or
 * null. */
function prodCall(g, cfg, core, belief) {
  const A = Engine.ACTIONS.prod;
  if (cfg.prod === false || !A || !core || !core.worlds || !Engine.canAction(g, 'player', 'prod')) return null;
  const view = Engine.viewFor(g, 'player');
  const depth = cfg.depth || 8, minTrap = cfg.minTrap != null ? cfg.minTrap : 0.12;
  let best = null, bv = -Infinity;
  for (const t of A.targets(view, 'player')) {
    const p = view.pieces.find(x => x.id === t.by), q = view.pieces.find(x => x.id === t.at);
    const dq = Deduce.distOf(belief, q), trap = dq.mine || 0;
    if (trap < minTrap) continue;
    const odds = Deduce.attackOdds(p.type, dq, Engine.fightOpts(view, p, q));
    const info = (cfg.prodInfo != null ? cfg.prodInfo : 2) * trap * (0.5 + odds.lose + odds.tie) * pieceValue(p.type, 'player', g);
    const v = playOut(core.worlds, null, cfg, depth, s => !!Engine.useAction(s, 'player', 'prod', t)) + info;
    if (v > bv) { bv = v; best = t; }
  }
  return best && bv > core.value ? { action: { id: 'prod', target: best } } : null;
}

function prodApproach(view, belief, scored) {
  const u = view.uses && view.uses.player;
  if (!view.mods.player.prod || !u || !(u.prod > 0)) return [];
  const sus = view.pieces.filter(q => q.owner === 'enemy' && q.alive && !q.revealed && ((belief.pieces[q.id] || {}).probs || {}).mine >= 0.15);
  if (!sus.length) return [];
  const d = (r, c) => Math.min(...sus.map(q => Math.abs(q.r - r) + Math.abs(q.c - c)));
  let best = null, bd = 0;
  for (const x of scored) {
    if (x.m.attack) continue;
    const p = view.pieces.find(q => q.id === x.m.pieceId);
    if (!(p.type === 'sapper' || (p.quirks || []).indexOf('sense') >= 0)) continue;
    const gain = d(p.r, p.c) - d(x.m.r, x.m.c);
    if (gain > bd) { bd = gain; best = x; }
  }
  return best ? [best] : [];
}

/* The hunt (pass 3; cfg.hunt, off by default): from cfg.huntFrom of the turn limit on, the moves that go for the
 * Volume are looked at too: an attack on the hidden horror most likely to be it, and the step that brings a mover
 * (a 3 first) nearer it. The look-ahead of a few plies never sees the book. */
function huntApproach(view, belief, scored, cfg) {
  const lim = view.maxTurns || 60;
  if (!cfg.hunt || (view.turnCount || 0) < (cfg.huntFrom != null ? cfg.huntFrom : 0.35) * lim) return [];
  let target = null, tp = 0;
  for (const q of view.pieces) {
    if (q.owner !== 'enemy' || !q.alive || q.revealed && q.type !== 'banner') continue;
    const pb = q.revealed ? 1 : ((belief.pieces[q.id] || {}).probs || {}).banner || 0;
    if (pb > tp) { tp = pb; target = q; }
  }
  if (!target) return [];
  const out = [];
  const hit = scored.find(x => x.m.attack === target.id);
  if (hit) out.push(hit);
  const d = (r, c) => Math.abs(target.r - r) + Math.abs(target.c - c);
  let best = null, bd = 0;
  for (const x of scored) {
    if (x.m.attack) continue;
    const p = view.pieces.find(q => q.id === x.m.pieceId);
    const clears = p.type === 'sapper' || (p.quirks || []).indexOf('sense') >= 0;
    const closer = d(p.r, p.c) - d(x.m.r, x.m.c);
    if (closer <= 0) continue;
    const gain = closer + (clears ? 0.5 : 0) + 0.01 * (INFO[p.type].rank || 0);
    if (gain > bd) { bd = gain; best = x; }
  }
  if (best && out.indexOf(best) < 0) out.push(best);
  return out;
}

function entropy(dist) { let h = 0; for (const t in dist) if (dist[t] > 0) h -= dist[t] * Math.log2(dist[t]); return h; }

/* ---------- Disguises ---------- */
const MASK_PLANS = {
  none: [],
  bait: [['runner', 'warlord'], ['assassin', 'warlord'], ['martyr', 'warlord']],      // a cheap piece wears the Veteran: Whisperers come for it
  banner: [['banner', 'warlord'], ['banner', 'captain'], ['banner', 'sapper']],       // the Lullaby looks like a fighter, so the horrors look elsewhere for it
  hideVet: [['warlord', 'runner'], ['warlord', 'sapper']],                            // the Veteran looks ordinary
  random: null,
};
function applyMasks(g, plan, rng) {
  const masks = g.mods.player.masks || 0;
  const mine = g.pieces.filter(p => p.owner === 'player');
  let used = 0;
  if (plan === 'random') {
    for (const p of mine.sort(() => rng() - 0.5)) {
      if (used >= masks) break;
      const opts = TYPES.filter(t => g.armies.player[t] && t !== p.type);
      if (opts.length && Engine.setMask(g, p.id, opts[Math.floor(rng() * opts.length)])) used++;
    }
    return used;
  }
  const order = plan === 'combo' ? [...MASK_PLANS.banner.slice(0, 1), ...MASK_PLANS.bait] : (MASK_PLANS[plan] || []);
  for (const [from, to] of order) {
    if (used >= masks) break;
    const p = mine.find(x => x.type === from && !x.mask);
    if (p && Engine.setMask(g, p.id, to)) used++;
  }
  return used;
}

/* Tripwire turns a trap into a sensor where the horrors come: with it held, one trap goes to the front row (one
 * that is not beside the Volume when there is one; the plan's price: it no longer guards the book), in place of the
 * piece standing nearest the middle there (the lowest of the two middle ones), where the horrors come most. */
function forwardTrap(g) {
  if (!g.mods.player.tripwire || g.phase !== 'deploy') return false;
  const front = Engine.zoneRows(g, 'player')[0], mid = (g.cols - 1) / 2;
  const mine = g.pieces.filter(p => p.owner === 'player' && p.alive);
  const book = mine.find(p => p.type === 'banner');
  const near = p => book && Math.abs(p.r - book.r) + Math.abs(p.c - book.c) === 1;
  const traps = mine.filter(p => p.type === 'mine');
  if (traps.some(p => p.r === front)) return false;
  const free = traps.slice().sort((a, b) => near(a) - near(b));
  const trap = free[0];
  if (!trap) return false;
  const swap = mine.filter(p => p.r === front && p.type !== 'banner' && p.type !== 'mine' && !p.mask)
    .sort((a, b) => Math.abs(a.c - mid) - Math.abs(b.c - mid) || INFO[a.type].rank - INFO[b.type].rank)[0];
  return !!swap && Engine.swapInZone(g, 'player', { r: trap.r, c: trap.c }, { r: swap.r, c: swap.c });
}

/* Tripwire's bait: a trap in the front row wearing the face of a 1 (or another cheap piece) draws the horrors' attacks,
 * since a 1 that stands still loses to anything that attacks it. The trap destroys whatever comes, unless a 3 comes,
 * and Tripwire reads the horrors beside the square it came from. One disguise is spent on it (before the plan's
 * others). Returns 1 when a disguise was used. */
const BAIT_FACES = ['assassin', 'martyr', 'runner', 'seer'];
/* A face needs a piece of that kind in the army on the board (no false faces of a kind the army does not field). In
 * the lineup step (pass 3), with Tripwire and a disguise held and a trap in the lineup, the bot brings a piece of the
 * bait's kind in from the bench in place of a piece of a kind it fields twice or more (the cheapest). Returns 1 when
 * it swapped. */
function baitLineup(run, faces) {
  if (!Run.inLineup(run)) return 0;
  const fx = Run.effects(run).mods, f = run.fight;
  if (!fx.tripwire || !(fx.masks > 0)) return 0;
  const units = f.lineup.map(uid => run.army.find(u => u.uid === uid)).filter(Boolean);
  if (!units.some(u => u.type === 'mine')) return 0;
  const want = (faces || BAIT_FACES)[0];
  if (units.some(u => u.type === want)) return 0;
  const uid = f.bench.find(u => { const x = run.army.find(a => a.uid === u); return x && x.type === want; });
  if (!uid) return 0;
  const count = t => units.filter(u => u.type === t).length;
  const out = units.filter(u => u.type !== 'mine' && count(u.type) > 1).sort((a, b) => UNIT_WORTH[a.type] - UNIT_WORTH[b.type])[0];
  return out && Run.benchSwap(run, out.uid, uid) ? 1 : 0;
}
/* ---------- Fielding (docs/ROGUELIKE.md 4.3, pass 3) ----------
 * Which of the roster takes the field. The bot reads only what the lineup step shows a player: its own roster, its
 * relics, the floor, and the horrors' army each lineup would meet (Run.hostFor, the live column). It never reads a
 * weight or a budget. A lineup is scored by what its pieces are worth in a fight against what the host it meets is
 * worth (the same piece values the search plays with), plus a few needs: a 3 to clear the traps round their Volume, a
 * trap of its own to guard ours, and the kinds each relic it holds reads. From the run's own offer and from the
 * strongest pieces, it climbs one change at a time (add, take out, swap) while the score rises. The search is
 * deterministic: no dice. */
const FIELD_WORTH = { warlord: 11, captain: 7, colonel: 5, major: 4, sapper: 3, seer: 2.4, runner: 1.6, assassin: 1, martyr: 2, mine: 1.5 };
const fieldAbility = qs => (qs || []).reduce((a, q) => a + (C.QUIRKS[q] && !C.QUIRKS[q].curse && C.QUIRKS[q].tier ? 0.6 * C.QUIRKS[q].tier : q === 'marked' ? -0.8 : 0), 0);
// What n pieces of `type` are worth in a fight against an army (counts by type), as pieceValue reads the board: a 1
// is worth more while the other side has a 7 and a 3 while it has a trap, but only as many of them as there are 7s or
// traps to answer (seven 3s against one trap are one trap-clearer and six 3s).
function worthAgainst(type, n, foe) {
  if (type === 'assassin') return n + 3 * Math.min(n, foe.warlord || 0);
  if (type === 'sapper') return 2.5 * n + 1.1 * Math.min(n, foe.mine || 0);
  return (FIELD_WORTH[type] || 0) * n;
}
function lineupScore(run, units, host, cfg) {
  cfg = cfg || {};
  const mine = {};
  for (const u of units) mine[u.type] = (mine[u.type] || 0) + 1;
  let own = 0, foe = 0;
  for (const [t, n] of Object.entries(mine)) own += worthAgainst(t, n, host);
  for (const u of units) own += fieldAbility(u.quirks);
  for (const [t, n] of Object.entries(host)) if (t !== 'banner') foe += worthAgainst(t, n, mine);
  let v = own * (cfg.fieldEdge != null ? cfg.fieldEdge : 1) - foe * (cfg.fieldFoe != null ? cfg.fieldFoe : 1);
  // Needs: a piece that clears traps (their Volume stands among them), a trap to guard ours, and each relic's kinds.
  const clears = units.filter(u => u.type === 'sapper' || (u.quirks || []).indexOf('sense') >= 0).length;
  if (!clears) v -= cfg.fieldNoSapper != null ? cfg.fieldNoSapper : 6;
  const mods = Run.effects(run).mods;
  const traps = mine.mine || 0;
  if (traps) v += (cfg.fieldTrap != null ? cfg.fieldTrap : 2) + (mods.tripwire ? 3 : 0);
  if (traps >= 2) v += cfg.fieldTrap2 != null ? cfg.fieldTrap2 : 0.5;
  for (const id of run.relics) {
    const need = RELIC_NEEDS[id];
    if (need && !units.some(u => need.indexOf(u.type) >= 0)) v -= 2;
  }
  // Movers: too few and the fight stalls on the turn limit, which scores what stands.
  const movers = units.filter(u => INFO[u.type].mover).length;
  if (movers < 7) v -= (7 - movers) * 1.5;
  return v;
}
function fieldLineup(run, cfg) {
  if (!Run.inLineup(run)) return null;
  cfg = cfg || {};
  const f = run.fight, cap = Run.CAP;
  const unit = uid => run.army.find(u => u.uid === uid);
  const key = uids => uids.slice().sort().join(',');
  const seen = new Map();
  const score = uids => {
    const k = key(uids);
    if (seen.has(k)) return seen.get(k);
    const units = uids.map(unit), v = units.some(u => INFO[u.type].mover) ? lineupScore(run, units, Run.hostFor(run, uids), cfg) : -Infinity;
    seen.set(k, v);
    return v;
  };
  const byWorth = run.army.slice().sort((a, b) => (UNIT_WORTH[b.type] + abilityWorth(b.quirks)) - (UNIT_WORTH[a.type] + abilityWorth(a.quirks)));
  const starts = [f.lineup.slice(), byWorth.slice(0, cap).map(u => u.uid)];
  let best = null, bv = -Infinity;
  for (const s0 of starts) {
    let cur = s0.slice(0, cap), cv = score(cur);
    for (let step = 0; step < 40; step++) {
      const bench = run.army.map(u => u.uid).filter(uid => cur.indexOf(uid) < 0);
      let nb = null, nv = cv;
      const consider = c => { const v = score(c); if (v > nv + 1e-9) { nv = v; nb = c; } };
      if (cur.length < cap) for (const b of bench) consider(cur.concat([b]));
      if (cur.length > 1) for (const o of cur) consider(cur.filter(x => x !== o));
      // One swap per kind of piece (two pieces of a kind with the same abilities are the same swap).
      const kinds = new Map();
      for (const b of bench) { const u = unit(b), k = u.type + '+' + (u.quirks || []).join('+'); if (!kinds.has(k)) kinds.set(k, b); }
      for (const o of cur) for (const b of kinds.values()) consider(cur.map(x => x === o ? b : x));
      if (!nb) break;
      cur = nb; cv = nv;
    }
    if (cv > bv) { bv = cv; best = cur; }
  }
  if (!best) return null;
  // Into the lineup step: out with what is not chosen, in with what is.
  for (const uid of f.lineup.slice()) if (best.indexOf(uid) < 0) Run.benchRemove(run, uid);
  for (const uid of best) if (f.lineup.indexOf(uid) < 0) Run.benchAdd(run, uid);
  return f.lineup.slice();
}
/* A lineup's style (docs/ROGUELIKE.md 4.6), for telemetry: what fills its places and what the run holds. In order: a
 * fortress (three or more traps), an elite (two or more places left empty, three or more officers of rank 5 or more),
 * a swarm (12 or more pieces, at most two officers and no 7), liars (more disguises than the start's Pallid Mask gives:
 * Many Faces, three or more worn, or a Two-faced piece), raiders (two tempo or flank relics, or two Light-footed or
 * Fleet pieces), scouts (two intel or probe relics, or six runners and seers), else the line (the starting parties'
 * mix of every rank). */
function styleOf(units, relics, masks) {
  const n = units.length, has = t => units.filter(u => u.type === t).length;
  const tags = t => (relics || []).filter(id => C.RELICS[id] && (C.RELICS[id].tags || []).some(x => t.indexOf(x) >= 0)).length;
  const officers = units.filter(u => INFO[u.type].rank >= 5).length;
  if (has('mine') >= 3) return 'fortress';
  if (n <= Run.CAP - 2 && officers >= 3) return 'elite';
  if (n >= 12 && officers <= 2 && !has('warlord')) return 'swarm';
  if ((masks || 0) >= 3 || (relics || []).indexOf('many_faces') >= 0 || units.some(u => (u.quirks || []).indexOf('twofaced') >= 0)) return 'liars';
  if (tags(['tempo', 'flank']) >= 2 || units.filter(u => (u.quirks || []).some(q => q === 'quick' || q === 'fleet')).length >= 2) return 'raiders';
  if (tags(['intel', 'probe']) >= 2 || has('runner') + has('seer') >= 6) return 'scouts';
  return 'line';
}
function baitTrap(g, faces) {
  if (!g.mods.player.tripwire || g.phase !== 'deploy' || !(g.mods.player.masks > 0)) return 0;
  const front = Engine.zoneRows(g, 'player')[0];
  const trap = g.pieces.find(p => p.owner === 'player' && p.alive && p.type === 'mine' && p.r === front && !p.mask);
  if (!trap) return 0;
  for (const f of faces || BAIT_FACES) if (Engine.setMask(g, trap.id, f)) return 1;
  return 0;
}

/* ---------- Run choices ---------- */
const UNIT_WORTH = { warlord: 16, captain: 11, colonel: 9, major: 7.5, sapper: 7, seer: 6, runner: 4.5, assassin: 5.5, martyr: 4.5, mine: 3 };
// Hand values for the relics that came before tags. A relic with tags (docs/ROGUELIKE.md 5, from pass 2) is worth what
// its tags promise (tagWorth), filled in below, so a new one needs no hand value.
const RELIC_WORTH = {
  pallid_mask: 8, many_faces: 7, lantern: 9, iron_resolve: 9, silver_dagger: 4, dynamite: 3, hounds_nose: 6, elder_sign: 4,
  funds: 5, laudanum: 6, field_glasses: 7, athame: 3, witch_bottle: 9, grimoire: 5, telescope: 3,
  psalm: 5, torn_page: 6, smelling_salts: 6,
};
const TAG_WORTH = { probe: 1, intel: 1.5, deceive: 1.5, fort: 1, engineer: 1, tempo: 2, flank: 1.5, swarm: 1, elite: 1.5, attrition: 1, trap: 0.5 };
const RARITY_WORTH = { common: 0, uncommon: 0.5, rare: 1, legendary: 2 };
const tagWorth = id => { const R = C.RELICS[id]; return 3 + R.tags.reduce((a, t) => a + (TAG_WORTH[t] || 0), 0) + (RARITY_WORTH[R.rarity] || 0); };
for (const id of Object.keys(C.RELICS)) if (C.RELICS[id].tags && C.RELICS[id].tags.length && RELIC_WORTH[id] == null) RELIC_WORTH[id] = tagWorth(id);
// A party's doctrine already gives these tags, so they add no affinity there (docs/ROGUELIKE.md 5, reward affinity).
const DOCTRINE_TAGS = {};
for (const id of Object.keys(C.STARTS)) DOCTRINE_TAGS[id] = C.STARTS[id].tags || [];
// What each tagged relic's rule needs in the army to fire at all: the kinds it reads. With none, it is dead weight.
const RELIC_NEEDS = {
  transmission: ['runner', 'seer'], tripwire: ['mine'], prodding_rod: ['sapper'], soft_shoes: ['assassin', 'martyr'],
  conscription: ['assassin', 'martyr', 'runner', 'seer'], vengeance: ['colonel', 'captain', 'warlord'],
};
/* What a relic is worth to this run: its own worth (from its tags), plus half a point for each tag it shares with
 * the relics already held (the doctrine's own tags left out; at most 1.5 in all), plus how well the army feeds its
 * rule (3 less when the army holds none of the kinds it reads, a quarter more for each such piece past the first, at
 * most 1). Without a run, the relic's own worth. */
function relicWorth(id, run) {
  const R = C.RELICS[id];
  let v = RELIC_WORTH[id] != null ? RELIC_WORTH[id] : 4;
  if (!run || !R || !R.tags) return v;
  const skip = DOCTRINE_TAGS[run.startId] || [];
  const held = new Set();
  for (const h of run.relics || []) if (h !== id && C.RELICS[h] && C.RELICS[h].tags) for (const t of C.RELICS[h].tags) if (skip.indexOf(t) < 0) held.add(t);
  v += Math.min(1.5, 0.5 * R.tags.filter(t => held.has(t)).length);
  const need = RELIC_NEEDS[id];
  if (need) {
    const n = run.army.filter(u => need.indexOf(u.type) >= 0).length;
    v += n ? Math.min(1, 0.25 * (n - 1)) : -3;
  }
  return v;
}
function armyNeeds(run) {
  const have = t => run.army.filter(u => u.type === t).length;
  return {
    sapper: have('sapper') === 0 ? 8 : 0, assassin: have('assassin') === 0 ? 5 : 0, warlord: have('warlord') === 0 ? 8 : 0,
    seer: have('seer') === 0 ? 2 : 0, mine: have('mine') === 0 ? 2 : 0,
  };
}
// An ability adds to a piece's worth by its tier (rarer ones change more fights).
const ABILITY_WORTH = { 1: 1.5, 2: 2.5, 3: 4 };
const abilityWorth = qs => (qs || []).reduce((a, q) => a + (C.QUIRKS[q] && !C.QUIRKS[q].curse ? ABILITY_WORTH[C.QUIRKS[q].tier || 1] : -4), 0);
function unitWorth(run, type, quirks) { return UNIT_WORTH[type] + (armyNeeds(run)[type] || 0) + abilityWorth(quirks); }
function runValue(run) {
  if (run.screen === 'over') return run.over && run.over.won ? 1000 : -1000;
  let v = run.sanity * 1.4 + run.silver * 0.12;
  for (const u of run.army) v += UNIT_WORTH[u.type] * 2 - (u.quirks.indexOf('marked') >= 0 ? 4 : 0) + abilityWorth(u.quirks.filter(q => q !== 'marked'));
  for (const id of run.relics) v += relicWorth(id) * 1.5;
  return v;
}
const movers = run => run.army.filter(u => INFO[u.type].mover).length;

/* Dismiss (pass 3): what the smart bot loses by sending a piece away. Its worth with its abilities (a curse counts
 * against it), more if it is the last of a kind the army needs (its last 3, 7, 1, 2 or trap) and a little more if it
 * stands in the locked lineup. Run.dismissWhy keeps the last mover. */
function keepWorth(run, u) {
  const rest = run.army.filter(x => x !== u);
  const need = rest.some(x => x.type === u.type) ? 0 : (armyNeeds({ army: rest })[u.type] || 0);
  return UNIT_WORTH[u.type] + abilityWorth(u.quirks) + need + ((run.lineup || []).indexOf(u.uid) >= 0 ? 1 : 0);
}
// The piece the bot would part with first, among those it may dismiss here, and what it is worth to keep.
function weakest(run) {
  let best = null;
  for (const u of run.army) {
    if (Run.dismissWhy(run, u.uid)) continue;
    const v = keepWorth(run, u);
    if (!best || v < best.v) best = { u, v };
  }
  return best;
}
// Dismiss the weakest piece and note it in the descent's telemetry (log.dismissals). True when one went.
function botDismiss(run, log, why) {
  const w = weakest(run);
  if (!w) return false;
  const pay = Run.dismissPay(w.u), type = w.u.type, screen = run.screen;
  if (!Run.dismiss(run, w.u.uid)) return false;
  if (log) (log.dismissals = log.dismissals || []).push({ floor: run.act, screen, why, type, pay });
  return true;
}
// What a unit offer is worth: as before with room; with the roster full, only what it adds over the piece it would
// replace (less a margin, so the bot does not churn), and then it dismisses that piece first.
const DISMISS_MARGIN = 1.5;
function offerGain(run, o) {
  if (!Run.offerWhy(run, o)) return { v: unitWorth(run, o.type, o.quirks), swap: false };
  if (Run.offerWhy(run, o) !== Run.ROSTER_FULL) return { v: 0, swap: false };
  const w = weakest(run);
  return w ? { v: unitWorth(run, o.type, o.quirks) - w.v - DISMISS_MARGIN, swap: true } : { v: 0, swap: false };
}

/* What shaping a piece is worth (pass 4): a promotion by the worth it adds (a calling too), a lesson by the
 * ability's tier (a little more on a piece in the lineup), a retraining by the gap it fills less the gap it opens,
 * a refit as a promotion or a common ability. */
function shapeWorth(run, o) {
  const u = o && run.army.find(x => x.uid === o.uid);
  if (!u) return 0;
  const inLine = (run.lineup || []).indexOf(u.uid) >= 0 ? 0.5 : 0;
  if (o.kind === 'promote' || (o.kind === 'refit' && o.what === 'rank')) {
    const to = o.kind === 'refit' ? C.PROMOTE[u.type] : (o.to || Run.promoteTargets(u, run)[0]);
    if (!to) return 0;
    const rest = run.army.filter(x => x !== u);
    const lose = rest.some(x => x.type === u.type) ? 0 : (armyNeeds({ army: rest })[u.type] || 0);
    return UNIT_WORTH[to] - UNIT_WORTH[u.type] + 1 + (armyNeeds(run)[to] || 0) * 0.5 - lose;
  }
  if (o.kind === 'teach') return abilityWorth([o.q]) + inLine;
  if (o.kind === 'refit') return ABILITY_WORTH[1] + inLine;
  if (o.kind === 'retrain') {
    const to = C.RETRAIN[u.type];
    if (!to) return 0;
    const rest = run.army.filter(x => x !== u);
    // Keep two of a kind at least: the last runners are the army's scouts, the last 1s its answer to a 7.
    const left = rest.filter(x => x.type === u.type).length;
    const lose = left ? (left < 2 ? 2 : 0) : (armyNeeds({ army: rest })[u.type] || 0) + 2;
    return (armyNeeds(run)[to] || 0) * 0.5 + UNIT_WORTH[to] - UNIT_WORTH[u.type] - lose;
  }
  return 0;
}

const smartChoices = {
  node(run, rng) {
    const ids = Run.availableNodes(run);
    const ratio = run.sanity / run.maxSanity, m = movers(run), cap = C.CAP;
    const want = id => {
      const k = Run.nodeById(run, id).kind;
      // Look one row ahead: a node that leads to a rest site is worth more when shaken.
      const node = Run.nodeById(run, id);
      const next = node.links.map(l => Run.nodeById(run, l).kind);
      let v = 0;
      if (k === 'camp') v = ratio < 0.7 ? 9 : run.army.some(Run.canPromote) ? 4 : 2;
      if (k === 'recruit') v = m < cap ? 6 : 2;
      if (k === 'shop') v = run.silver >= 40 ? 5 + run.silver / 40 : 1;
      if (k === 'elite') v = ratio > 0.6 && m >= Math.min(cap, 7) ? 6 : -4;
      if (k === 'fight') v = ratio > 0.45 ? 4 : 1;
      if (k === 'event') v = 3.5;
      if (k === 'boss') v = 0;
      if (ratio < 0.6 && next.indexOf('camp') >= 0) v += 2;
      return v + rng() * 0.5;
    };
    return ids.slice().sort((a, b) => want(b) - want(a))[0];
  },
  /* A reward screen (pass 4): every card, and every choice on a card (Teach's abilities, a promotion's callings, the
   * Works' refits), against taking the silver. Returns null (take silver), an index, or { i, sub }. */
  reward(run, rng, log) {
    const opts = run.pending.options;
    let best = null, bv = Math.max(1, Run.takeSilver(run) * 0.1), swap = false;
    opts.forEach((o, i) => {
      const subs = o.choices ? o.choices.map((c, k) => k) : [null];
      for (const k of subs) {
        if (o.kind !== 'unit' && Run.offerWhy(run, o, k)) continue;
        let v = 0, sw = false;
        if (o.kind === 'unit') { const g = offerGain(run, o); v = g.v * (movers(run) < C.CAP ? 1 : 0.4); sw = g.swap; }
        else if (o.kind === 'relic') v = relicWorth(o.id, run);
        else v = shapeWorth(run, Run.choiceOf(o, k));
        if (v > bv) { bv = v; best = k == null ? i : { i, sub: k }; swap = sw; }
      }
    });
    if (best != null && swap && !botDismiss(run, log, 'reward')) return null;
    return best;
  },
  /* The stair (pass 4): take the best pieces and the lesson, one at a time, while one is worth having. */
  stair(run, rng, log) {
    for (let guard = 0; guard < 8 && run.screen === 'stair'; guard++) {
      const p = run.pending;
      let best = null, bv = 1.5, swap = false;
      p.offers.forEach((o, i) => { if (p.taken.indexOf(i) >= 0) return; const g = offerGain(run, o); if (g.v > bv) { bv = g.v; best = { i }; swap = g.swap; } });
      if (p.teach && p.taken.indexOf('teach') < 0) p.teach.choices.forEach((c, k) => { if (Run.stairWhy(run, 'teach', k)) return; const v = shapeWorth(run, Run.choiceOf(p.teach, k)); if (v > bv) { bv = v; best = { i: 'teach', sub: k }; swap = false; } });
      if (!best || (swap && !botDismiss(run, log, 'stair'))) break;
      if (!Run.stairPick(run, best.i, best.sub)) break;
      if (log) (log.stair = log.stair || []).push({ floor: run.act, pick: best.i === 'teach' ? 'teach' : p.offers[best.i].type });
    }
    if (run.screen === 'stair') Run.stairDone(run);
  },
  /* The Dig's find (pass 4): keep the relic worth most to this run, or leave both when neither is worth having. */
  find(run) {
    let best = null, bv = 0;
    run.pending.find.forEach((id, i) => { const v = relicWorth(id, run); if (v > bv) { bv = v; best = i; } });
    return best;
  },
  recruit(run, rng, log) {
    let best = null, bv = 0, swap = false;
    run.pending.offers.forEach((o, i) => { const g = offerGain(run, o); if (g.v > bv) { bv = g.v; best = i; swap = g.swap; } });
    if (best != null && swap && !botDismiss(run, log, 'recruit')) return null;
    return best;
  },
  shop(run, rng, log) {
    const p = run.pending, ratio = run.sanity / run.maxSanity;
    if (ratio < 0.55 && run.silver >= Run.SERVICES.rest.price) Run.buy(run, 'rest');
    for (let pass = 0; pass < 6; pass++) {
      const items = [];
      p.units.forEach((o, i) => {
        if (p.sold.indexOf('unit' + i) >= 0 || run.silver < o.price) return;
        const g = offerGain(run, o);
        if (g.v > 0) items.push({ kind: 'unit', i, v: g.v * (movers(run) < C.CAP ? 1 : 0.3), cost: o.price, swap: g.swap });
      });
      p.relics.forEach((o, i) => { if (p.sold.indexOf('relic' + i) < 0 && run.silver >= o.price) items.push({ kind: 'relic', i, v: relicWorth(o.id, run), cost: o.price }); });
      // The Provisions shelf (pass 4): worth as before, the Stipend less the later it is bought.
      (p.provisions || []).forEach((o, i) => {
        if (p.sold.indexOf('provision' + i) >= 0 || run.silver < o.price) return;
        const v = relicWorth(o.id, run) * (o.id === 'funds' ? Math.max(0.2, 1 - 0.2 * (run.act - 1)) : 1);
        items.push({ kind: 'provision', i, v, cost: o.price });
      });
      items.sort((a, b) => b.v / b.cost - a.v / a.cost);
      const it = items.find(x => x.v / x.cost > 0.075);
      if (!it) break;
      if (it.swap && !botDismiss(run, log, 'shop')) break;
      Run.buy(run, it.kind, it.i);
    }
    Run.leave(run);
  },
  camp(run, rng, log) {
    // A full roster at a rest site: send the weakest piece home, so the next good offer has room.
    if (!Run.hasRoom(run)) botDismiss(run, log, 'camp');
    const ratio = run.sanity / run.maxSanity;
    // Retrain (beside the night's choice, for sanity) when it fills a gap the army has.
    if (ratio >= 0.6) {
      let best = null, bv = 1;
      for (const u of run.army) { if (Run.campRetrainWhy(run, u.uid)) continue; const v = shapeWorth(run, { kind: 'retrain', uid: u.uid }); if (v > bv) { bv = v; best = u; } }
      if (best && Run.campRetrain(run, best.uid) && log) (log.camp = log.camp || []).push({ floor: run.act, act: 'retrain' });
    }
    if (ratio < 0.75) { Run.campRest(run); if (log) (log.camp = log.camp || []).push({ floor: run.act, act: 'rest' }); return; }
    // The night: train the best promotion, or study the best lesson, whichever is worth more.
    let train = null, tv = 0, study = null, sv = 0;
    for (const u of run.army) {
      for (const to of Run.promoteTargets(u, run)) { const v = shapeWorth(run, { kind: 'promote', uid: u.uid, to }); if (v > tv) { tv = v; train = { uid: u.uid, to }; } }
      if (!Run.teachWhy(run, u)) for (const q of Run.studyChoices(run, u.uid)) { const v = shapeWorth(run, { kind: 'teach', uid: u.uid, q }); if (v > sv) { sv = v; study = { uid: u.uid, q }; } }
    }
    let act = 'rest';
    if (study && sv >= tv && sv > 1.5) { if (Run.campStudy(run, study.uid, study.q)) act = 'study'; }
    else if (train && tv > 1) { if (Run.campTrain(run, train.uid, train.to)) act = 'train'; }
    if (run.screen === 'camp') Run.campRest(run);
    if (log) (log.camp = log.camp || []).push({ floor: run.act, act });
  },
  event(run) {
    // Look ahead: try each option several times on copies of the run and keep the best average.
    const opts = Run.eventOptions(run);
    const base = runValue(run);
    let best = 0, bv = -Infinity;
    opts.forEach((o, i) => {
      if (!o.ok) return;
      let tot = 0;
      for (let k = 0; k < 6; k++) {
        const r = clone(run); r.rngState = (r.rngState + k * 7919) >>> 0;
        Run.eventChoose(r, i); Run.eventDone(r);
        tot += runValue(r) - base;
      }
      if (tot / 6 > bv) { bv = tot / 6; best = i; }
    });
    return best;
  },
};

const naiveChoices = {
  node(run, rng) {
    const ids = Run.availableNodes(run);
    const shaken = run.sanity < run.maxSanity * 0.55, m = movers(run);
    const score = id => {
      const k = Run.nodeById(run, id).kind;
      if (k === 'camp') return shaken ? 5 : 1;
      if (k === 'recruit') return m < 6 ? 4 : 2;
      if (k === 'shop') return run.silver >= 40 ? 3 : 1;
      if (k === 'elite') return !shaken && m >= 6 ? 2.5 : 0;
      if (k === 'event') return 1.5;
      return 2;
    };
    return ids.slice().sort((a, b) => score(b) - score(a) + (rng() - 0.5))[0];
  },
  reward(run, rng) {
    const o = run.pending.options; if (!o.length) return null;
    const u = o.findIndex(x => x.kind === 'unit'); const i = movers(run) < 7 && u >= 0 ? u : Math.floor(rng() * o.length);
    const sub = o[i].choices ? Math.floor(rng() * o[i].choices.length) : null;
    return Run.offerWhy(run, o[i], sub) ? null : sub == null ? i : { i, sub };
  },
  stair(run, rng) {
    for (let guard = 0; guard < 8 && run.screen === 'stair'; guard++) {
      const p = run.pending, open = p.offers.map((o, i) => i).filter(i => p.taken.indexOf(i) < 0 && !Run.stairWhy(run, i));
      if (!open.length) break;
      Run.stairPick(run, open[Math.floor(rng() * open.length)]);
    }
    if (run.screen === 'stair') Run.stairDone(run);
  },
  recruit(run, rng) { return Run.hasRoom(run) ? Math.floor(rng() * run.pending.offers.length) : null; },
  find(run, rng) { return Math.floor(rng() * run.pending.find.length); },
  shop(run, rng) {
    const p = run.pending;
    if (run.sanity < run.maxSanity * 0.55) Run.buy(run, 'rest');
    for (let i = 0; i < p.units.length; i++) if (movers(run) < 8) Run.buy(run, 'unit', i);
    for (let i = 0; i < p.relics.length; i++) if (rng() < 0.4) Run.buy(run, 'relic', i);
    for (let i = 0; i < (p.provisions || []).length; i++) if (rng() < 0.3) Run.buy(run, 'provision', i);
    Run.leave(run);
  },
  camp(run, rng) {
    const pr = run.army.filter(u => Run.canPromote(u, run)), st = run.army.filter(u => !Run.teachWhy(run, u));
    const r = rng();
    if (run.sanity >= run.maxSanity * 0.55 && r < 0.35 && pr.length) Run.campTrain(run, pr[0].uid);
    else if (run.sanity >= run.maxSanity * 0.55 && r < 0.6 && st.length) Run.campStudy(run, st[0].uid, Run.studyChoices(run, st[0].uid)[0]);
    if (run.screen === 'camp') Run.campRest(run);
  },
  event(run, rng) { const ok = Run.eventOptions(run).map((o, i) => o.ok ? i : -1).filter(i => i >= 0); return ok[Math.floor(rng() * ok.length)]; },
};

/* ---------- Players ---------- */
function makePlayer(kind, cfg) {
  cfg = Object.assign({ mask: kind === 'smart' ? 'combo' : 'none', search: kind === 'smart', choices: kind === 'smart' ? 'smart' : 'naive', field: kind === 'smart' ? 'smart' : 'default' }, cfg || {});
  const choices = cfg.choices === 'smart' ? smartChoices : naiveChoices;
  return {
    kind, cfg,
    // The lineup step: the smart bot chooses who takes the field against the horrors each lineup meets
    // (fieldLineup); the naive one keeps the run's default (the last one locked, new pieces on the bench, a trap
    // kept when a place is filled). Then the Tripwire bait's face is brought in.
    lineup(run) {
      if (cfg.field === 'smart') fieldLineup(run, cfg);
      if (cfg.bait !== false) baitLineup(run, cfg.baitFaces);
    },
    deploy(run, rng) {
      const g = run.fight.game;
      forwardTrap(g);
      const bait = cfg.bait === false ? 0 : baitTrap(g, cfg.baitFaces);
      return bait + applyMasks(g, cfg.mask, rng);
    },
    // Returns { move }, or { action: { id, target } } for an action. A prod the horrors' own rule would make
    // (AI.chooseAction: a likely trap beside a 3 that would risk itself attacking it) is made first; otherwise the
    // smart player weighs the actions in its search (docs/ROGUELIKE.md 9, pass 2): each prod of a possible trap and
    // Forward! (with Forced March, one piece may make both moves) are candidates beside the moves, played out on the
    // same sampled worlds.
    act(run, rng, tele) {
      const g = run.fight.game;
      const acts = cfg.actions !== false;
      const canProd = acts && Engine.canAction(g, 'player', 'prod');
      const canFwd = acts && Engine.canAction(g, 'player', 'forward');
      if (canProd) {
        const a = AI.chooseAction(Engine.viewFor(g, 'player'), { belief: playerBelief(g, cfg.blind), minTrap: cfg.minTrap != null ? cfg.minTrap : 0.15, minRisk: cfg.minRisk != null ? cfg.minRisk : 0.1, minHidden: cfg.minHidden != null ? cfg.minHidden : 0.3 });
        if (a) return { action: a };
      }
      if (cfg.search) {
        if (canProd || canFwd) {
          const core = searchCore(g, Object.assign({}, cfg, { always: true }), rng, tele);
          const a = (canProd && prodCall(g, cfg, core, core.belief || playerBelief(g, cfg.blind))) || (canFwd && forwardCall(g, cfg, core));
          if (a) return a;
          return { move: core.move };
        }
        return { move: searchMove(g, cfg, rng, tele) };
      }
      return { move: AI.chooseMove(Engine.viewFor(g, 'player'), { rng }) };
    },
    choices,
  };
}

module.exports = { makePlayer, shapeWorth, keepWorth, weakest, botDismiss, offerGain, searchCore, forwardCall, evaluate, playerBelief, sampleWorld, worldFromView, entropy, pieceValue, MASK_PLANS, RELIC_WORTH, UNIT_WORTH, relicWorth, tagWorth, RELIC_NEEDS, forwardTrap, baitTrap, baitLineup, prodCall, pincerApproach, huntApproach, fieldLineup, lineupScore, styleOf, FIELD_WORTH };
