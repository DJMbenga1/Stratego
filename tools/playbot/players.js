'use strict';
/* Playtest players for None of Us May Wake.
 *
 * naive: the game's own one-ply AI moves its pieces; simple, sensible run choices; no disguises or lantern.
 * smart: Perfect-Information Monte Carlo search. For each move it samples K worlds consistent with what
 *        the player has seen (the deduction layer's distribution), plays every candidate move forward a few
 *        plies in each world with both sides on the game AI, and picks the best average outcome. It also
 *        plans its disguises, uses the lantern where it learns most, and looks ahead on run choices.
 * Every player only ever reads the player's view of a fight: sampled worlds overwrite every hidden enemy type.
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
    case 'warlord': return 9;
    case 'captain': return 5;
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
  if (s.phase === 'over') return s.winner === 'player' ? 60 : s.winner === 'enemy' ? -60 : -15;
  let v = 0;
  const pb = s.pieces.find(p => p.owner === 'player' && p.type === 'banner');
  const eb = s.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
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
      if (pb && INFO[p.type].mover) { const d = Math.abs(p.r - pb.r) + Math.abs(p.c - pb.c); if (d <= 2) v -= 2.5 / d; }
    }
  }
  return v;
}

/* ---------- Worlds consistent with what the player knows ---------- */
function playerBelief(g, blind) {
  let opp = Engine.viewFor(g, 'player').pieces.filter(p => p.owner === 'enemy');
  // blind: knows the army list and what has been revealed, but draws no conclusions from movement.
  if (blind) opp = opp.map(p => Object.assign({}, p, { moved: false, movedFar: false }));
  return Deduce.deduce(opp, g.armies.enemy, blind ? {} : g.facts.player);
}

function sampleWorld(g, belief, rng) {
  const hidden = g.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed);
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
    const w = clone(g);
    for (const p of w.pieces) {
      if (!(p.id in pick)) continue;
      p.type = pick[p.id];
      p.gazes = INFO[p.type].gaze && !p.moved ? INFO[p.type].gaze : 0;
      p.kills = 0; p.quirks = [];
    }
    return w;
  }
  return null;
}

function rngFrom(seed) { return Engine.makeRng(seed >>> 0); }

/* ---------- Smart fight play ---------- */
function searchMove(g, cfg, rng, tele) {
  const view = Engine.viewFor(g, 'player');
  const scored = AI.scoreMoves(view, { rng, noise: false }).sort((a, b) => b.s - a.s);
  if (!scored.length) return null;
  if (scored.length === 1) return scored[0].m;
  const cands = scored.slice(0, cfg.width || 10);
  const belief = playerBelief(g, cfg.blind);
  const K = cfg.samples || 8, depth = cfg.depth || 8;
  const worlds = [];
  for (let k = 0; k < K; k++) { const w = sampleWorld(g, belief, rng); if (w) worlds.push({ w, seed: (rng() * 4e9) >>> 0 }); }
  if (!worlds.length) return cands[0].m;
  const results = cands.map(c => {
    let total = 0;
    for (const { w, seed } of worlds) {
      const s = clone(w);
      const r = rngFrom(seed);
      try { Engine.applyMove(s, c.m); } catch (e) { total += -999; continue; }
      for (let ply = 0; ply < depth && s.phase === 'battle'; ply++) {
        const mv = AI.chooseMove(Engine.viewFor(s, s.turn), { rng: r, temperature: 0.25 });
        if (!mv) break;
        Engine.applyMove(s, mv);
      }
      total += evaluate(s, cfg);
    }
    let avg = total / worlds.length;
    // Sampling assumes the hidden pieces are known later, so it undervalues learning: pay for information.
    if (c.m.gaze) { const q = g.pieces.find(p => p.id === c.m.gaze); const b = belief.pieces[q.id]; if (b) avg += entropy(b.probs) * (cfg.infoValue || 0.8); }
    return { m: c.m, v: avg, one: c.s };
  }).sort((a, b) => b.v - a.v);
  if (tele) {
    const vs = results.map(r => r.v);
    tele.push({ n: scored.length, best: vs[0], second: vs[1], worst: vs[vs.length - 1], oneplyAgrees: results[0].m === cands[0].m });
  }
  return results[0].m;
}

function entropy(dist) { let h = 0; for (const t in dist) if (dist[t] > 0) h -= dist[t] * Math.log2(dist[t]); return h; }

/* The lantern: light the 3x3 that hides the most uncertainty, once it is worth it. */
function lanternSpot(g, minBits) {
  if (!(g.lanternLeft.player > 0)) return null;
  const b = playerBelief(g);
  let best = null, bestBits = 0;
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    let bits = 0;
    for (const p of g.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed && Math.abs(p.r - r) <= 1 && Math.abs(p.c - c) <= 1 && b.pieces[p.id]) bits += entropy(b.pieces[p.id].probs);
    if (bits > bestBits) { bestBits = bits; best = { r, c }; }
  }
  return bestBits >= minBits ? best : null;
}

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

/* ---------- Run choices ---------- */
const UNIT_WORTH = { warlord: 14, captain: 9, sapper: 7, seer: 6, runner: 4.5, assassin: 5.5, martyr: 4.5, mine: 3 };
const RELIC_WORTH = {
  pallid_mask: 8, many_faces: 7, lantern: 9, iron_resolve: 9, silver_dagger: 4, dynamite: 3, hounds_nose: 6, elder_sign: 4,
  funds: 5, laudanum: 6, field_glasses: 7, athame: 3, witch_bottle: 4, revolver: 4, grimoire: 5, telescope: 3, salt: 4,
  psalm: 5, torn_page: 6, smelling_salts: 6,
};
function armyNeeds(run) {
  const have = t => run.army.filter(u => u.type === t).length;
  return {
    sapper: have('sapper') === 0 ? 8 : 0, assassin: have('assassin') === 0 ? 5 : 0, warlord: have('warlord') === 0 ? 8 : 0,
    seer: have('seer') === 0 ? 2 : 0, mine: have('mine') === 0 ? 2 : 0,
  };
}
function unitWorth(run, type) { return UNIT_WORTH[type] + (armyNeeds(run)[type] || 0); }
function runValue(run) {
  if (run.screen === 'over') return run.over && run.over.won ? 1000 : -1000;
  let v = run.sanity * 1.4 + run.silver * 0.12;
  for (const u of run.army) v += UNIT_WORTH[u.type] * 2 - (u.quirks.indexOf('marked') >= 0 ? 4 : 0) + (u.quirks.length ? 1 : 0);
  for (const id of run.relics) v += (RELIC_WORTH[id] || 4) * 1.5;
  return v;
}
const movers = run => run.army.filter(u => INFO[u.type].mover).length;

const smartChoices = {
  node(run, rng) {
    const ids = Run.availableNodes(run);
    const ratio = run.sanity / run.maxSanity, m = movers(run), cap = Run.capacity(run.act) - 1;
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
      if (o.kind === 'unit') v = unitWorth(run, o.type) * (movers(run) < Run.capacity(run.act) - 1 ? 1 : 0.4);
      if (o.kind === 'relic') v = RELIC_WORTH[o.id] || 4;
      if (o.kind === 'promote') { const u = run.army.find(x => x.uid === o.uid); v = UNIT_WORTH[C.PROMOTE[u.type]] - UNIT_WORTH[u.type] + 1; }
      if (v > bv) { bv = v; best = i; }
    });
    return best;
  },
  recruit(run) {
    let best = null, bv = 0;
    run.pending.offers.forEach((o, i) => { const v = unitWorth(run, o.type); if (v > bv) { bv = v; best = i; } });
    return best;
  },
  shop(run) {
    const p = run.pending, ratio = run.sanity / run.maxSanity;
    if (ratio < 0.55 && run.silver >= Run.SERVICES.rest.price) Run.buy(run, 'rest');
    for (let pass = 0; pass < 4; pass++) {
      const items = [];
      p.units.forEach((o, i) => { if (p.sold.indexOf('unit' + i) < 0 && run.silver >= o.price) items.push({ kind: 'unit', i, v: unitWorth(run, o.type) * (movers(run) < Run.capacity(run.act) - 1 ? 1 : 0.3), cost: o.price }); });
      p.relics.forEach((o, i) => { if (p.sold.indexOf('relic' + i) < 0 && run.silver >= o.price) items.push({ kind: 'relic', i, v: RELIC_WORTH[o.id] || 4, cost: o.price }); });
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
  reward(run, rng) { const o = run.pending.options; const u = o.findIndex(x => x.kind === 'unit'); return movers(run) < 7 && u >= 0 ? u : Math.floor(rng() * o.length); },
  recruit(run, rng) { return Math.floor(rng() * run.pending.offers.length); },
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
  cfg = Object.assign({ mask: kind === 'smart' ? 'combo' : 'none', lantern: kind === 'smart', search: kind === 'smart', choices: kind === 'smart' ? 'smart' : 'naive', lanternBits: 4,
    stare: kind === 'smart', stareBits: 1.2, stareReserve: 0.45 }, cfg || {});
  const choices = cfg.choices === 'smart' ? smartChoices : naiveChoices;
  return {
    kind, cfg,
    deploy(run, rng) { return applyMasks(run.fight.game, cfg.mask, rng); },
    // Returns { lantern: {r,c} } or { move }.
    act(run, rng, tele) {
      const g = run.fight.game;
      const spare = cost => run.mode !== 'run' || run.sanity - cost >= Math.max(10, run.maxSanity * cfg.stareReserve);
      if (cfg.lantern && g.turnCount >= 2 && (run.mode !== 'run' || Run.canLantern(run)) && spare(Run.lanternCost(run) * 0.5)) {
        const spot = lanternSpot(g, cfg.lanternBits); if (spot) return { lantern: spot };
      }
      if (cfg.search || cfg.stare) {
        const b = playerBelief(g, cfg.blind);
        // A study is free of the turn: take it while the piece beside us is still a question.
        if (cfg.search) {
          const gz = Engine.legalMoves(g, 'player').filter(m => m.gaze && b.pieces[m.gaze] && entropy(b.pieces[m.gaze].probs) > 0.3);
          if (gz.length) return { move: gz.reduce((x, y) => entropy(b.pieces[y.gaze].probs) > entropy(b.pieces[x.gaze].probs) ? y : x) };
        }
        // Stare when there is sanity to spare and the horror beside us could be many things.
        if (cfg.stare && run.mode === 'run' && spare(Run.stareCost(run))) {
          const ts = Run.stareTargets(run).filter(t => b.pieces[t.targetId] && entropy(b.pieces[t.targetId].probs) >= cfg.stareBits);
          if (ts.length) return { stare: ts.reduce((x, y) => entropy(b.pieces[y.targetId].probs) > entropy(b.pieces[x.targetId].probs) ? y : x).targetId };
        }
      }
      if (cfg.search) return { move: searchMove(g, cfg, rng, tele) };
      return { move: AI.chooseMove(Engine.viewFor(g, 'player'), { rng }) };
    },
    choices,
  };
}

module.exports = { makePlayer, evaluate, playerBelief, sampleWorld, entropy, pieceValue, MASK_PLANS, RELIC_WORTH, UNIT_WORTH };
