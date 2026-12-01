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
  funds: 5, laudanum: 6, field_glasses: 7, athame: 3, witch_bottle: 4, grimoire: 5, telescope: 3,
  psalm: 5, torn_page: 6, smelling_salts: 6,
};
const TAG_WORTH = { probe: 1, intel: 1.5, deceive: 1.5, fort: 1, engineer: 1, tempo: 2, flank: 1.5, swarm: 1, elite: 1.5, attrition: 1, trap: 0.5 };
const RARITY_WORTH = { common: 0, uncommon: 0.5, rare: 1, legendary: 2 };
const tagWorth = id => { const R = C.RELICS[id]; return 3 + R.tags.reduce((a, t) => a + (TAG_WORTH[t] || 0), 0) + (RARITY_WORTH[R.rarity] || 0); };
for (const id of Object.keys(C.RELICS)) if (C.RELICS[id].tags && RELIC_WORTH[id] == null) RELIC_WORTH[id] = tagWorth(id);
// A party's doctrine already gives these tags, so they add no affinity there (docs/ROGUELIKE.md 5, reward affinity).
const DOCTRINE_TAGS = { grandarmy: ['tempo'], library: ['tempo'], burglars: ['deceive'] };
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
  reward(run) {
    const opts = run.pending.options;
    let best = null, bv = 1;
    opts.forEach((o, i) => {
      let v = 0;
      if (o.kind === 'unit') v = Run.offerWhy(run, o) ? 0 : unitWorth(run, o.type, o.quirks) * (movers(run) < C.CAP ? 1 : 0.4);
      if (o.kind === 'relic') v = relicWorth(o.id, run);
      if (o.kind === 'promote') { const u = run.army.find(x => x.uid === o.uid); v = UNIT_WORTH[C.PROMOTE[u.type]] - UNIT_WORTH[u.type] + 1; }
      if (v > bv) { bv = v; best = i; }
    });
    return best;
  },
  recruit(run) {
    let best = null, bv = 0;
    run.pending.offers.forEach((o, i) => { const v = Run.offerWhy(run, o) ? 0 : unitWorth(run, o.type, o.quirks); if (v > bv) { bv = v; best = i; } });
    return best;
  },
  shop(run) {
    const p = run.pending, ratio = run.sanity / run.maxSanity;
    if (ratio < 0.55 && run.silver >= Run.SERVICES.rest.price) Run.buy(run, 'rest');
    for (let pass = 0; pass < 4; pass++) {
      const items = [];
      p.units.forEach((o, i) => { if (p.sold.indexOf('unit' + i) < 0 && run.silver >= o.price && !Run.offerWhy(run, o)) items.push({ kind: 'unit', i, v: unitWorth(run, o.type, o.quirks) * (movers(run) < C.CAP ? 1 : 0.3), cost: o.price }); });
      p.relics.forEach((o, i) => { if (p.sold.indexOf('relic' + i) < 0 && run.silver >= o.price) items.push({ kind: 'relic', i, v: relicWorth(o.id, run), cost: o.price }); });
      items.sort((a, b) => b.v / b.cost - a.v / a.cost);
      const it = items.find(x => x.v / x.cost > 0.075);
      if (!it) break;
      Run.buy(run, it.kind, it.i);
    }
    Run.leave(run);
  },
  camp(run) {
    const ratio = run.sanity / run.maxSanity;
    const pr = run.army.filter(Run.canPromote).sort((a, b) => (UNIT_WORTH[C.PROMOTE[b.type]] - UNIT_WORTH[b.type]) - (UNIT_WORTH[C.PROMOTE[a.type]] - UNIT_WORTH[a.type]));
    if (ratio >= 0.75 && pr.length) Run.campTrain(run, pr[0].uid); else Run.campRest(run);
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
  reward(run, rng) { const o = run.pending.options; if (!o.length) return null; const u = o.findIndex(x => x.kind === 'unit'); const i = movers(run) < 7 && u >= 0 ? u : Math.floor(rng() * o.length); return Run.offerWhy(run, o[i]) ? null : i; },
  recruit(run, rng) { return Run.hasRoom(run) ? Math.floor(rng() * run.pending.offers.length) : null; },
  shop(run, rng) {
    const p = run.pending;
    if (run.sanity < run.maxSanity * 0.55) Run.buy(run, 'rest');
    for (let i = 0; i < p.units.length; i++) if (movers(run) < 8) Run.buy(run, 'unit', i);
    for (let i = 0; i < p.relics.length; i++) if (rng() < 0.4) Run.buy(run, 'relic', i);
    Run.leave(run);
  },
  camp(run, rng) { const pr = run.army.filter(Run.canPromote); if (pr.length && run.sanity >= run.maxSanity * 0.55 && rng() < 0.5) Run.campTrain(run, pr[0].uid); else Run.campRest(run); },
  event(run, rng) { const ok = Run.eventOptions(run).map((o, i) => o.ok ? i : -1).filter(i => i >= 0); return ok[Math.floor(rng() * ok.length)]; },
};

/* ---------- Players ---------- */
function makePlayer(kind, cfg) {
  cfg = Object.assign({ mask: kind === 'smart' ? 'combo' : 'none', search: kind === 'smart', choices: kind === 'smart' ? 'smart' : 'naive' }, cfg || {});
  const choices = cfg.choices === 'smart' ? smartChoices : naiveChoices;
  return {
    kind, cfg,
    // The lineup step: the run's default lineup (the last one locked, new pieces on the bench, a trap kept when a
    // place is filled), with the Tripwire bait's face brought in.
    lineup(run) {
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

module.exports = { makePlayer, searchCore, forwardCall, evaluate, playerBelief, sampleWorld, worldFromView, entropy, pieceValue, MASK_PLANS, RELIC_WORTH, UNIT_WORTH, relicWorth, tagWorth, RELIC_NEEDS, forwardTrap, baitTrap, baitLineup, prodCall, pincerApproach };
