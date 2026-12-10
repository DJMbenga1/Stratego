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
// The bots play on the frozen yardstick (docs/AI.md 8), so improving the horrors never moves the bot.
const AI = require('./ref-ai.js');
const C = require('../../js/content.js');
const Run = require('../../js/run.js');
const Search = require('../../js/search.js');
const { INFO, TYPES } = Engine;

const clone = o => JSON.parse(JSON.stringify(o));
// The search's playouts that met a move the sampled world refused (playOut); dump: a file for the first one.
const PLAYOUT = { errors: 0, dump: process.env.PLAYBOT_DUMP || null, dumped: false };

/* ---------- Values ---------- */

/* Drill at a rest site (docs/ENGINE_REWORK.md section 8): the smart bot sharpens before it widens and widens before
 * it copies, on the tactic it holds most copies of (the rarer first); the random bot drills a tactic at random. */
function botDrill(run, rng) {
  if (Run.drillWhy(run, null)) return false;
  const ids = Object.keys(C.relicCounts(run.tactics || [])).filter(id => C.TACTICS[id]);
  if (!ids.length) return false;
  const order = { sharp: 0, wide: 1, copy: 2 }, rar = { rare: 0, uncommon: 1, common: 2 };
  const steps = id => C.drillSteps(id, (run.drill || {})[id]).sort((a, b) => order[a] - order[b]);
  let id;
  if (rng) id = ids[Math.floor(rng() * ids.length)];
  else id = ids.slice().sort((a, b) => order[steps(a)[0]] - order[steps(b)[0]] || C.relicCount(run.tactics, b) - C.relicCount(run.tactics, a) || (rar[C.TACTICS[a].rarity] ?? 3) - (rar[C.TACTICS[b].rarity] ?? 3) || (a < b ? -1 : 1))[0];
  const st = steps(id);
  return !!Run.drill(run, id, rng ? st[Math.floor(rng() * st.length)] : st[0]);
}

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
// The play styles (cfg.style): the kinds each pushes forward.
const STYLE = {
  heavy: t => INFO[t] && INFO[t].mover && INFO[t].rank >= 6,
  swarm: t => INFO[t] && INFO[t].mover && INFO[t].rank >= 1 && INFO[t].rank <= 3,
};
function evaluate(s, cfg) {
  if (s.phase === 'over') return s.winner === 'player' ? 60 : -60;   // a draw ends the descent like a loss
  let v = 0;
  const pb = s.pieces.find(p => p.owner === 'player' && p.type === 'banner');
  const eb = s.pieces.find(p => p.owner === 'enemy' && p.type === 'banner');
  // The tools (docs/ROGUELIKE.md 5), valued in each sampled world: a 3 that can still prod, standing beside a
  // hidden trap, is a prod waiting to be made; a piece beside a horror of its own rank with a friend beyond it
  // (the Netmender’s Pincers’ anvil) wins that tie.
  const pm = s.mods && s.mods.player;
  const price = cfg.sanityPrice != null ? cfg.sanityPrice : 0.2;
  if (price && pm && pm.stare) {
    for (const [type, n] of Object.entries(s.falls?.player || {})) {
      if (!s.memo?.player?.quietMind) v -= n * C.tollOf(cfg.startId, type) * price;
    }
    if (!pm.mirror && Engine.eyesTurner(s) !== 'player') {
      for (const [r, c] of Engine.openEyes(s)) {
        if (Engine.DIRS.some(([dr, dc]) => s.pieces.some(p => p.owner === 'player' && p.alive && p.r === r + dr && p.c === c + dc))) v -= price;
      }
    }
  }
  // The Bull's-eye Lantern (the no-caps pass): each draw-back after the first costs the run sanity, which a sampled
  // world cannot see; each is weighed at cfg.lanternPrice (half a runner), so a probe with nothing to learn waits.
  // A waking master (docs/VARIETY.md item 2): a look-ahead of a few plies sees the burst but not the awake twists
  // that run for the rest of the fight, so a world that woke during the play-out is charged cfg.wakePrice (in piece
  // values; 0 by default, see HANDOFF.md, variety pass bot stage) times the share of the turn limit still to play.
  // The root's state is kept on the sampled world (awakeAtRoot), so a master already awake costs nothing more.
  const wp = cfg.wakePrice || 0;
  if (wp && s.wake && s.awake && !s.awakeAtRoot && s.phase === 'battle') v -= wp;
  const lb = pm && pm.lanternBack && s.memo && s.memo.player && s.memo.player.lanternBack;
  // The Lantern held n times: the first n draw-backs a fight are free (docs/STACKING.md 8.1).
  const lbFree = lb ? Math.max(1, Engine.copies(pm, 'lanternBack')) : 1;
  if (lb && lb.used > lbFree) v -= (cfg.lanternPrice != null ? cfg.lanternPrice : 0.8) * (lb.used - lbFree);
  // The Netmender’s Pincers: a horror with two or more of yours beside it fights two ranks lower (once a horror).
  if (pm && pm.pincer) for (const q of s.pieces) {
    if (q.alive && q.owner === 'enemy' && q.r >= 0 && INFO[q.type] && INFO[q.type].mover && Engine.pinnedBy(s, q) >= 2) v += (cfg.pincerWeight != null ? cfg.pincerWeight : 0.15) * pieceValue(q.type, 'enemy', s);
  }
  if (pm && (pm.prod || pm.vengeance)) {
    const prodLeft = pm.prod && Engine.usesLeft(s, 'player', 'prod') > 0;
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
      }
      // The Fallen Officer’s Sword: an officer (a 5, 6 or 7) with a mover of yours beside it is avenged if it falls.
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
  const from = cfg.huntFrom ?? 0.35;
  const clock = Math.max(0, Math.min(1, (attrition(s) - from) / Math.max(0.01, 1 - from)));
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
  // A play style (cfg.style; the horrors' read of your habits is measured against it, docs/AI.md): 'heavy' pushes the
  // player's 6s and 7s forward, 'swarm' its 1s, 2s and 3s; each piece of the style is worth cfg.styleW (1) more for
  // each row it stands from home, as a share of the board.
  const want = cfg.style && STYLE[cfg.style];
  if (want) {
    const w = cfg.styleW != null ? cfg.styleW : 1;
    for (const p of s.pieces) if (p.alive && p.owner === 'player' && p.r >= 0 && want(p.type)) v += w * (s.rows - 1 - p.r) / Math.max(1, s.rows - 1);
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
      // What a rule taught about a hidden horror (the Last Telegram, the Gamekeeper’s Tripwire, Captured Orders): each kind it rules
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
  return Deduce.deduce(opp, view.armies.enemy, blind ? {} : view.facts, { zones: blind ? [] : view.zones, farTypes: Engine.farTypes(view.mods.enemy), shownMay: Deduce.shownMayOf(view.mods.enemy), staticSteps: Engine.staticSteps(view.mods.enemy), ruled: blind ? null : view.ruled || null });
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
    lakeGrid: view.lakeGrid, armies: view.armies, mods: view.mods, twists: view.twists, eyes: view.eyes, tide: view.tide, tideDelay: view.tideDelay, openingArmy: view.openingArmy, awakeLoss: view.awakeLoss, twistLoss: view.twistLoss,
    // A waking master is public (its box): the bot's sampled worlds wake it as the real fight would, so the look-ahead
    // weighs setting it off (a kill that wakes it) against the burst and the awake twists it brings.
    wake: view.wake || null, awake: !!view.awake, awakeAtRoot: !!view.awake, awakeAt: view.awakeAt || 0, wokeTurn: view.wokeTurn || 0, falls: view.falls || { player: {}, enemy: {} },
    lastMoved: { player: null, enemy: null }, facts: { player: view.facts, enemy: {} },
    rngState: ((rng() * 4294967295) >>> 0) || 1, phase: view.phase, turn: view.turn, turnCount: view.turnCount,
    // Both counted from public facts: the horrors move once a round, and the tide turns at a known turn.
    moves: view.moves ? { player: view.moves.player, enemy: view.moves.enemy } : { player: Math.max(0, view.turnCount - 1), enemy: Math.max(0, view.turnCount - 1) }, tideTurned: !!view.tideTurned, winner: null, reason: null, lastMove: null, history: [],
    // The rules' counters and the extra-move state are public; zones and fact reasons are the player's own.
    uses: view.uses, extra: view.extra, movedThisTurn: view.movedThisTurn, memo: view.memo || { player: {}, enemy: {} },
    factWhy: { player: view.factWhy, enemy: {} }, zones: { player: view.zones, enemy: [] }, deployChoices: { player: [], enemy: [] },
    // A master's ordeals are public; what a gate showed is the player's own; a draw's bag is in no view.
    ordeals: view.ordeals || [], ordealBag: { player: [], enemy: [] }, ruled: { player: view.ruled || {}, enemy: {} }, ruledWhy: { player: view.ruledWhy || {}, enemy: {} },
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
    // The Pedlar’s Barrow and the Gull Row Wards: a trap steps as often as it likes, so one that has moved may still step.
    p.moveOnce = p.type === 'mine' && Engine.trapsWalk(em) ? 1 : 0;
  }
  // Piles: the view's counts with the dogs under each top dealt from the piled ones (js/search.js dealPiles), so the
  // world's own views and its moves agree (a copied count with no dogs under it offered pile moves the world refused).
  return Search.dealPiles(w);
}

function rngFrom(seed) { return Engine.makeRng(seed >>> 0); }

/* ---------- Smart fight play ---------- */
function searchMove(g, cfg, rng, tele) { return searchCore(g, cfg, rng, tele).move; }
/* The combat rules (docs/COMBAT.md, js/combat.js): Decline (Z), Exploitation's optional follow-up refused, or End turn
 * (F), the rest of the turn skipped once the side has acted, by the horrors' own bar (js/ai.js chooseDecline,
 * chooseEndTurn) and the bot's Stand down: when no move left scores above standing still on the one-ply scores (no
 * jitter, so no die is drawn). Not while the fight stands still: once the pressure's public count of rounds without
 * progress reaches its warning (Engine.PRESSURE.warn), standing still is worth less than the one-ply scores say, and the
 * bot takes every action (a horror side that only swaps and ends its turn could otherwise hold a fight to the bound).
 * Neither is ever open under the classic rules (each needs its rule's mod), so a classic fight plays exactly as it did.
 * Returns { id, target } or null. */
function skipCall(g) {
  const view = Engine.viewFor(g, 'player'), D = Engine.ACTIONS.decline, E = Engine.ACTIONS.endTurn;
  const id = D && D.canUse(view, 'player') ? 'decline' : E && E.canUse(view, 'player') ? 'endTurn' : null;
  if (!id) return null;
  const pr = view.memo && view.memo.enemy && view.memo.enemy.pressure;
  if (pr && Engine.PRESSURE && pr.quiet >= Engine.PRESSURE.warn) return null;
  const sc = AI.scoreMoves(view, { noise: false });
  return sc.length && sc.some(x => x.s > 0) ? null : { id, target: null };
}
/* The combat rules' Probe and tactical swap (js/combat.js), chosen by the horrors' own choosers (js/ai.js chooseProbe,
 * chooseSwap) on the player's view alone: the Probe when the answer's expected gain on the one-ply scores reaches the
 * horrors' bar, the swap when its two halves beat the best move by their margin. No swap once the pressure's public count
 * of quiet rounds reaches its warning (as skipCall: a swap is no progress). Neither is open under the classic rules, so
 * a classic fight plays exactly as it did. Returns { id, target } or null. */
const LIVE = require('../../js/ai.js');
function combatCall(g, cfg) {
  const view = Engine.viewFor(g, 'player');
  const P = Engine.ACTIONS.probe, S = Engine.ACTIONS.swap, T = Engine.ACTIONS.spiritTrumpet;
  // The Spirit Trumpet (a legendary relic, the Probe made one): a free reveal, always taken while a turn's use is left,
  // on the hidden horror beside the most movers of yours (an attack may follow on what it shows), then the first.
  if (cfg.trumpet !== false && T && T.canUse(view, 'player')) {
    const ts = T.targets(view, 'player'), at = {};
    for (const t of ts) { const p = view.pieces.find(q => q.id === t.by); if (p && p.type && Engine.INFO[p.type].mover) at[t.at] = (at[t.at] || 0) + 1; }
    const pick = ts.slice().sort((a, b) => (at[b.at] || 0) - (at[a.at] || 0))[0];
    if (pick) return { id: 'spiritTrumpet', target: pick };
  }
  if (cfg.probe !== false && P && LIVE.chooseProbe && P.canUse(view, 'player')) {
    const a = LIVE.chooseProbe(view, {});
    if (a) return a;
  }
  if (cfg.swap !== false && S && LIVE.chooseSwap && S.canUse(view, 'player')) {
    const pr = view.memo && view.memo.enemy && view.memo.enemy.pressure;
    if (pr && Engine.PRESSURE && pr.quiet >= Engine.PRESSURE.warn) return null;
    const a = LIVE.chooseSwap(view, {});
    if (a) return a;
  }
  return null;
}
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
  // With the Netmender’s Pincers, the moves that close a hammer and anvil round a horror are looked at too.
  for (const m of pincerApproach(view, belief, scored)) if (!cands.some(c => c.m === m.m)) cands.push(m);
  // Late in the fight, the moves that go for the Volume.
  for (const m of huntApproach(view, belief, scored, cfg)) if (!cands.some(c => c.m === m.m)) cands.push(m);
  // A play style (cfg.style): the best three one-ply moves of its pieces are looked at too.
  if (cfg.style && STYLE[cfg.style]) {
    let k = 0;
    for (const x of scored) {
      if (k >= 3) break;
      const p = view.pieces.find(q => q.id === x.m.pieceId);
      if (!p || !STYLE[cfg.style](p.type)) continue;
      k++;
      if (!cands.some(c => c.m === x.m)) cands.push(x);
    }
  }
  // With the Gull Row Wards, the trap runs that set a trap beside a horror that may attack it are looked at too.
  for (const m of wardApproach(view, belief, scored, cfg)) if (!cands.some(c => c.m === m.m)) cands.push(m);
  const K = cfg.samples || 8, depth = cfg.depth || 8;
  const worlds = [];
  for (let k = 0; k < K; k++) { const w = sampleWorld(g, belief, rng); if (w) worlds.push({ w, seed: (rng() * 4e9) >>> 0 }); }
  if (!worlds.length) return { move: cands[0].m };
  const results = cands.map(c => ({ m: c.m, v: playOut(worlds, c.m, cfg, depth), one: c.s })).sort((a, b) => b.v - a.v);
  if (tele) {
    const vs = results.map(r => r.v);
    tele.push({ n: scored.length, best: vs[0], second: vs[1], worst: vs[vs.length - 1], oneplyAgrees: results[0].m === cands[0].m });
  }
  return { move: results[0].m, value: results[0].v, worlds, top: results, belief, scored };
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
      // A wire standing against the side to move (the Watch's Draw the Wire): the game's own AI (js/ai.js, the same
      // scores as the frozen reference, which predates the wire, and the wire's price), so the playouts never walk the
      // horrors into a wire the real horrors would step round.
      const chooser = Engine.wireCells && Engine.wireCells(s, Engine.opponent(s.turn)).length ? LIVE : AI;
      const mv = chooser.chooseMove(Engine.viewFor(s, s.turn), { rng: r, temperature: s.turn === 'player' && s.extra && s.extra.player ? 0 : 0.25 });
      if (!mv) break;
      // A move the side's own view offers that the sampled world refuses (a disagreement between the view's legal
      // moves and the state's) ends this playout where it stands, counted in PLAYOUT (the fight record's
      // cmb.playoutErrors), rather than ending the descent. PLAYBOT_DUMP=<file>: the first such world and move, for a
      // reproduction.
      const before = PLAYOUT.dump && !PLAYOUT.dumped ? clone(s) : null;
      try { Engine.applyMove(s, mv); } catch (e) {
        PLAYOUT.errors++;
        if (before) { PLAYOUT.dumped = true; require('fs').writeFileSync(PLAYOUT.dump, JSON.stringify({ error: String(e && e.message), move: mv, side: before.turn, state: before })); }
        break;
      }
    }
    total += evaluate(s, cfg);
  }
  return total / worlds.length;
}

/* Forward! (and the Hobnailed Boots, which lets one piece make both moves): weighed on the search's own worlds. The best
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

/* Steel (Nerve, docs/VARIETY.md item 3): once a fight, for sanity, this turn's attack that would lose draws back.
 * The attacks the search looked at, and the best few by the one-ply scores beside them (Steel is for the risky
 * probe the one-ply scores turn down), are played again on the search's own worlds with Steel called first; the
 * bot steels when the best of them beats the plain best move by the price, cfg.steelPrice (0.2) a point of sanity,
 * and only while the run keeps cfg.steelReserve (0.3) of its limit after paying. A sampled world cannot see the
 * run's sanity, hence the price. Returns { action, then } (the attack to make once steeled) or null. */
function steelCall(run, g, cfg, core) {
  if (cfg.steel === false || !core || !core.worlds || !core.top || Run.steelWhy(run)) return null;
  const cost = Run.steelCost(run), reserve = (cfg.steelReserve != null ? cfg.steelReserve : 0.3) * run.maxSanity;
  if (run.sanity - cost < reserve) return null;
  const depth = cfg.depth || 8, width = cfg.steelWidth || 4;
  // Only an attack the player's own notes give under cfg.steelMaxWin (0.5) to win is steeled: one that should win
  // has nothing for Steel to save. The estimate is the one the fight screen shows (Deduce over the player's view).
  const view = Engine.viewFor(g, 'player'), belief = core.belief || playerBelief(g, cfg.blind);
  const maxWin = cfg.steelMaxWin != null ? cfg.steelMaxWin : 0.5;
  const risky = m => steelEstimate(g, view, belief, m) < maxWin;
  const atk = core.top.filter(c => c.m.attack && risky(c.m)).map(c => c.m);
  for (const x of core.scored || []) { if (atk.length >= width * 2) break; if (x.m.attack && atk.indexOf(x.m) < 0 && risky(x.m)) atk.push(x.m); }
  if (!atk.length) return null;
  const pre = s => !!Engine.useAction(s, 'player', 'steel', null);
  let best = -Infinity, then = null;
  for (const m of atk.slice(0, width * 2)) { const v = playOut(core.worlds, m, cfg, depth, pre); if (v > best) { best = v; then = m; } }
  const price = (cfg.steelPrice != null ? cfg.steelPrice : 0.2) * cost;
  return then && best > core.value + price ? { action: { id: 'steel', target: null }, then } : null;
}

/* The chance the player's notes give an attack to win, as the fight screen shows it (1 for a move that is not one). */
function steelEstimate(g, view, belief, m) {
  if (!m || !m.attack) return 1;
  const me = g.pieces.find(p => p.id === m.pieceId), q = g.pieces.find(p => p.id === m.attack);
  if (!me || !q) return 1;
  const o = Deduce.attackOdds(me.type, Deduce.distOf(belief, q), Engine.fightOpts(view, me.id, q.id));
  return o && o.win != null ? o.win : 1;
}

/* The Netmender’s Pincers as candidates of the search: a move (not an attack) that leaves a horror with two or more of
 * your pieces beside it, so it fights two ranks lower, is worth looking at. The best two by how many close round it
 * join the search's candidates (the one-ply scores never plan the closing). */
function pincerApproach(view, belief, scored) {
  if (!view.mods.player.pincer) return [];
  const at = (r, c) => Engine.inBounds(view, r, c) && Engine.pieceAt(view, r, c);
  const out = [];
  for (const x of scored) {
    if (x.m.attack) continue;
    const p = view.pieces.find(q => q.id === x.m.pieceId);
    if (!p) continue;
    let best = 0;
    for (const [dr, dc] of Engine.DIRS) {
      const q = at(x.m.r + dr, x.m.c + dc);
      if (!q || q.owner !== 'enemy' || !q.alive || (q.revealed && INFO[q.type] && !INFO[q.type].mover)) continue;
      // The others of yours beside it (the moving piece not counted where it stood), and the moving piece.
      const was = Math.abs(p.r - q.r) + Math.abs(p.c - q.c) === 1 ? 1 : 0;
      const k = Engine.pinnedBy(view, q) - was + 1;
      if (k >= 2) best = Math.max(best, k);
    }
    if (best) out.push({ x, best });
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

/* The expeditions' signatures and the Dig's artefacts (docs/EXPEDITION_AUDIT.md: the bots never used them, so every
 * measured gap compared doctrines, not how the expeditions play). Each held and open is weighed on the search's own
 * worlds, as the Prodding Rod is: up to cfg.sigWidth (6) of its targets, each played out with the action first (a free
 * action then followed by the best two moves or the game AI's, a turn-using one by both sides on the game AI), and the
 * best is called when it beats the plain best move by cfg.sigMargin (0.5 for a free action kept for later; a
 * turn-using one replaces the move). The run's price in sanity (the Seize, the artefacts) is weighed at cfg.sigPrice
 * (0.2) a point and paid only while the run keeps cfg.sigReserve (0.25) of its limit, and each piece of yours it shows
 * at cfg.sigShow (1); Overhaul's parts are the run's
 * check. The two that only tell (the Jemmy, the Smoked Mirror) are taken by a rule in act(), since a sampled world
 * already knows what they would tell. Returns { action } or null. */
const SIG_SEARCH = ['hymn', 'whistle', 'restraint', 'overhaul', 'drawWire', 'shaft', 'sleight', 'seize', 'curseTablet'];
const SIG_TELL = ['jemmy', 'smokedMirror'];
function sigPrice(run, id) {
  if (!run || run.mode !== 'run') return 0;
  if (id === 'seize') return Run.seizeCost ? Run.seizeCost(run) : 0;
  return (Run.ARTEFACT_PRICE && Run.ARTEFACT_PRICE[id]) || 0;
}
function sigOpen(run, g, cfg, id) {
  if (cfg.signatures === false || !Engine.ACTIONS[id] || !Engine.canAction(g, 'player', id)) return false;
  if (run && run.mode === 'run') {
    if (id === 'overhaul' && Run.overhaulWhy(run)) return false;
    if (id === 'seize' && Run.seizeWhy && Run.seizeWhy(run)) return false;
    if (Run.ARTEFACT_PRICE && Run.ARTEFACT_PRICE[id] && Run.artefactWhy(run, id)) return false;
    const cost = sigPrice(run, id);
    if (cost && run.sanity - cost < (cfg.sigReserve != null ? cfg.sigReserve : 0.25) * run.maxSanity) return false;
  }
  return true;
}
function sigCall(run, g, cfg, core, rng) {
  if (!core || !core.worlds || !core.worlds.length) return null;
  const view = Engine.viewFor(g, 'player'), depth = cfg.depth || 8, width = cfg.sigWidth || 6;
  const margin = cfg.sigMargin != null ? cfg.sigMargin : 0.5, perSanity = cfg.sigPrice != null ? cfg.sigPrice : 0.2;
  let best = null, bv = -Infinity;
  for (const id of SIG_SEARCH) {
    if (!sigOpen(run, g, cfg, id)) continue;
    const A = Engine.ACTIONS[id];
    let ts = A.targets(view, 'player') || [];
    if (ts.length > width) {
      // A sample of the targets on the bot's own stream, so a long list (the Whistle's squares) stays cheap.
      const pool = ts.slice(); ts = [];
      while (ts.length < width && pool.length) ts.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    }
    const price = perSanity * sigPrice(run, id);
    for (const t of ts) {
      // What the action shows of yours (Draw the Wire's two traps, the Hymn's pair) is priced at cfg.sigShow (1) a
      // piece: a few plies never see the horrors walk round a shown trap or read the Lullaby from it.
      let shown = 0, k = 0;
      const mineShown = s => s.pieces.filter(p => p.owner === 'player' && p.alive && p.revealed && p.seen !== 'start').length;
      const pre = s => { const b = mineShown(s), ok = !!Engine.useAction(s, 'player', id, t); if (ok) { shown += Math.max(0, mineShown(s) - b); k++; } return ok; };
      let v = playOut(core.worlds, null, cfg, depth, pre);
      if (A.kind !== 'turn') for (const c of (core.top || []).slice(0, 2)) v = Math.max(v, playOut(core.worlds, c.m, cfg, depth, pre));
      v -= price + (A.kind === 'turn' ? 0 : margin) + (cfg.sigShow != null ? cfg.sigShow : 1) * (k ? shown / k : 0);
      if (v > bv) { bv = v; best = { id, target: t }; }
    }
  }
  return best && bv > core.value ? { action: best } : null;
}
// The two that only tell: the Jemmy on the hidden horror beside you the notes know least (at cfg.jemmyDoubt, 1 bit,
// or more); the Smoked Mirror while no horror is the Volume at 0.9 or more in the notes.
function sigTell(run, g, cfg) {
  const belief = () => playerBelief(g, cfg.blind), view = Engine.viewFor(g, 'player');
  if (sigOpen(run, g, cfg, 'jemmy')) {
    const b = belief();
    let best = null, bh = cfg.jemmyDoubt != null ? cfg.jemmyDoubt : 1;
    for (const t of Engine.ACTIONS.jemmy.targets(view, 'player') || []) {
      const id = typeof t === 'string' ? t : t && (t.at || t.id);
      const q = id && view.pieces.find(x => x.id === id);
      if (!q) continue;
      const h = entropy(Deduce.distOf(b, q));
      if (h >= bh) { bh = h; best = t; }
    }
    if (best != null) return { action: { id: 'jemmy', target: best } };
  }
  if (sigOpen(run, g, cfg, 'smokedMirror')) {
    const b = belief();
    const known = view.pieces.some(q => q.owner === 'enemy' && q.alive && (Deduce.distOf(b, q).banner || 0) >= 0.9);
    if (!known) return { action: { id: 'smokedMirror', target: null } };
  }
  return null;
}

/* The Trade action (roguelike pass 5) as candidates of the search, for the sources with a count kept for later
 * (the Informer’s Letters, the False-Bottomed Valise: once a fight, the chance never lapses). The pairs the Trade action offers are
 * ranked by what each is for (tradePairs: a revealed piece under threat, or any revealed piece worth 2 or more from
 * cfg.tradeLate, turn 20; the Lullaby with a horror within cfg.volumeNear, 5 squares), and the best few (cfg.tradeWidth,
 * 3) are played out on the search's own worlds, each as a trade and as a feint, followed by the search's best moves
 * when they are still legal (the faces on two squares changed, so a move of either may not be) or the game AI's move
 * when not. In each world the trade is made by the engine, so the horrors' notes are rewritten exactly as in the real
 * fight, and their AI plays on from what is still true. A trade is free of the turn: the best is called when it beats
 * the plain best move by cfg.tradeMargin (0.05), falling to nothing at the turn limit. A Lullaby moved away from a horror
 * gets cfg.volumeInfo, which a sampled world cannot see (its horrors keep no notes on your pieces).
 * A chance that lapses with the turn (the Coal-Hole Cover, the Thimblerigger’s Cups) is taken by the horrors' own rule instead (AI.chooseTrade,
 * in act()): played out here (cfg.tradeLapse 'search', always taken, the look-ahead choosing pair and feint) it won fewer
 * fights against the reveal masters (HANDOFF.md, roguelike pass 5 bot stage). Returns { action } or null. */
const LAPSING = { coveredPit: true, shellGame: true }, LAPSING_SRC = Object.keys(LAPSING);
function tradePairs(view, belief, cfg) {
  const A = Engine.ACTIONS.trade, me = 'player', opp = 'enemy';
  const ts = A.targets(view, me);
  const nearest = (r, c) => {
    let d = 99;
    for (const q of view.pieces) if (q.owner === opp && q.alive && (!q.revealed || (INFO[q.type] && INFO[q.type].mover))) d = Math.min(d, Math.abs(q.r - r) + Math.abs(q.c - c));
    return d;
  };
  const val = t => pieceValue(t, me, view);
  const pairs = new Map();
  for (const t of ts) {
    const k = t.src + '|' + t.a + '|' + t.b;
    if (pairs.has(k) || (LAPSING[t.src] && cfg.tradeLapse !== 'search')) continue;
    const a = view.pieces.find(x => x.id === t.a), b = view.pieces.find(x => x.id === t.b);
    // Never onto a square an open Eye watches: the piece there is shown after the next move (AI.eyeWatched).
    if (!a || !b || AI.eyeWatched(view, me, a.r, a.c) || AI.eyeWatched(view, me, b.r, b.c)) continue;
    let h = null, away = 0;
    if (t.src === 'elasticDefense') {
      // The Volume is worth moving only with a horror near it (cfg.volumeNear, 5 squares), to a square farther off.
      const here = nearest(a.r, a.c), there = nearest(b.r, b.c);
      if (here <= (cfg.volumeNear != null ? cfg.volumeNear : 5)) { h = 10 + there - here; away = there - here; }
    } else if (t.src === 'coveredPit') {
      h = 5 + 1 / (1 + val(b.type));   // the chance lapses: every partner is worth a look, the cheapest first
    } else if (a.revealed) {
      // A revealed piece (the Informer’s Letters, the Thimblerigger’s Cups): its worth times how much the horrors threaten it, from
      // beside it or a line it can be run down, and at half from two squares off (AI.threatOn, from the marks).
      const here = AI.threatOn(view, belief, a.type, a.r, a.c, null, true), there = AI.threatOn(view, belief, a.type, b.r, b.c, null, true);
      const late = (view.turnCount || 0) >= (cfg.tradeLate != null ? cfg.tradeLate : 20) && val(a.type) >= (cfg.tradeLateWorth != null ? cfg.tradeLateWorth : 2);
      if (LAPSING[t.src] || here >= (cfg.tradeThreat != null ? cfg.tradeThreat : 0.1) || late) h = val(a.type) * (0.1 + here + Math.max(0, here - there));
    }
    if (h != null) pairs.set(k, { src: t.src, a: t.a, b: t.b, h, away });
  }
  return Array.from(pairs.values()).sort((x, y) => y.h - x.h);
}
function tradeCall(g, cfg, core, belief) {
  const A = Engine.ACTIONS.trade;
  if (cfg.trade === false || !A || !core || !core.worlds || !core.worlds.length || !Engine.canAction(g, 'player', 'trade')) return null;
  const view = Engine.viewFor(g, 'player');
  const pairs = tradePairs(view, belief || core.belief || playerBelief(g, cfg.blind), cfg).slice(0, cfg.tradeWidth || 3);
  if (!pairs.length) return null;
  const depth = cfg.depth || 8;
  const moves = [core.move].concat((core.top || []).slice(1, cfg.tradeMoves || 2).map(c => c.m)).filter(Boolean);
  const same = (x, m) => x.pieceId === m.pieceId && x.r === m.r && x.c === m.c;
  let best = null, bv = -Infinity;
  for (const p of pairs) {
    // A counted use kept for later is worth less as the turn limit nears: the margin falls to nothing at the limit.
    const left = 1 - attrition(view);
    const margin = LAPSING[p.src] ? 0 : (cfg.tradeMargin != null ? cfg.tradeMargin : 0.05) * left;
    for (const swap of [true, false]) {
      const t = Engine.tradePick(view, 'player', p.a, p.b, swap);
      if (!t || t.src !== p.src && !LAPSING[t.src]) continue;
      for (const m of moves.length ? moves : [null]) {
        const pre = s => {
          if (!Engine.useAction(s, 'player', 'trade', t)) return false;
          const mm = m && Engine.legalMoves(Engine.viewFor(s, 'player'), 'player').find(x => same(x, m));
          if (mm) Engine.applyMove(s, mm);
          return true;
        };
        // What a sampled world cannot see: its horrors keep no notes on your pieces, so a Lullaby that moves away from
        // a horror gains nothing there that it gains in the real fight, where their notes narrow its square; such a
        // move is worth cfg.volumeInfo (0.5) more.
        const info = p.src === 'elasticDefense' && swap && p.away > 0 ? (cfg.volumeInfo != null ? cfg.volumeInfo : 0.5) : 0;
        const v = playOut(core.worlds, null, cfg, depth, pre) - margin + info;
        if (v > bv) { bv = v; best = t; }
      }
    }
  }
  // A chance that lapses with the turn is always taken (cfg.tradeLapse true): it costs nothing, and what a hidden piece
  // is worth over the rest of the fight lies past the look-ahead; the look-ahead chooses the pair and trade or feint.
  if (best && LAPSING[best.src] && cfg.tradeLapse === 'search') return { action: { id: 'trade', target: best } };
  return best && bv > core.value ? { action: { id: 'trade', target: best } } : null;
}

function prodApproach(view, belief, scored) {
  if (!view.mods.player.prod || !(Engine.usesLeft(view, 'player', 'prod') > 0)) return [];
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
function attrition(s) {
  return Math.max(...['player', 'enemy'].map(side => Engine.armyLoss(s, side) / Math.max(1, Engine.openingCount(s, side))));
}
function huntApproach(view, belief, scored, cfg) {
  if (!cfg.hunt || attrition(view) < (cfg.huntFrom ?? 0.35)) return [];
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

/* The Gull Row Wards (roguelike pass 6; cfg.wards false turns it off): a trap of yours that walks or runs is a trap the
 * horrors' marks only doubt, so the moves that set one beside a horror likely to attack it (a mover that beats every
 * one of your pieces it might take there, most of all a revealed officer) are put to the search: the two that stand
 * beside the most valuable such horrors, a trap left beside the Lullaby kept where it is. The one-ply scores never
 * move a trap on purpose. */
function wardApproach(view, belief, scored, cfg) {
  if (cfg.wards === false || !view.mods.player.walkingWards) return [];
  const vol = view.pieces.find(p => p.owner === 'player' && p.alive && p.type === 'banner');
  const worth = q => {
    const d = q.revealed && q.type ? { [q.type]: 1 } : Deduce.distOf(belief, q);
    let v = 0; for (const t in d) if (INFO[t] && INFO[t].mover && t !== 'sapper') v += d[t] * (INFO[t].rank || 0);
    return v;
  };
  const foes = view.pieces.filter(q => q.owner === 'enemy' && q.alive).map(q => ({ q, w: worth(q) })).filter(x => x.w > 0);
  const out = [];
  for (const x of scored) {
    if (x.m.attack) continue;
    const p = view.pieces.find(q => q.id === x.m.pieceId);
    if (p.type !== 'mine') continue;
    if (vol && Math.abs(p.r - vol.r) + Math.abs(p.c - vol.c) === 1) continue;
    let v = 0;
    for (const f of foes) if (Math.abs(f.q.r - x.m.r) + Math.abs(f.q.c - x.m.c) === 1) v += f.w;
    if (v > 0) out.push({ x, v });
  }
  return out.sort((a, b) => b.v - a.v).slice(0, 2).map(o => o.x);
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
/* With the Plaster Mask (mods.maskDebt) a disguise past the free ones is allowed and paid for by one of your pieces
 * shown as the fight starts; the bot pays for `paid` of them (cfg.paidMasks, default 0: the relics stage measured two
 * paid random disguises at no gain over one free one, HANDOFF.md). The bait trap's face, if any, is a free one. */
function applyMasks(g, plan, rng, paid) {
  const used0 = Engine.masksUsed(g, 'player');
  const masks = Math.max(0, (g.mods.player.masks || 0) + (g.mods.player.maskDebt ? paid || 0 : 0) - used0);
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

/* The Gamekeeper’s Tripwire turns a trap into a sensor where the horrors come: with it held, one trap goes to the front row (one
 * that is not beside the Volume when there is one; the plan's price: it no longer guards the book), in place of the
 * piece standing nearest the middle there (the lowest of the two middle ones), where the horrors come most. */
function forwardTrap(g, cfg) {
  // The Wreckers’ False Light (roguelike pass 5, bot stage): a trap in the front row wearing a 1's face is attacked by anything, so
  // with it held one trap goes forward too (cfg.colorsForward false keeps them back).
  const colors = g.mods.player.falseColors && !(cfg && cfg.colorsForward === false);
  if (!(g.mods.player.tripwire || colors) || g.phase !== 'deploy') return false;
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

/* The Gamekeeper’s Tripwire’s bait: a trap in the front row wearing the face of a 1 (or another cheap piece) draws the horrors' attacks,
 * since a 1 that stands still loses to anything that attacks it. The trap destroys whatever comes, unless a 3 comes,
 * and the Gamekeeper’s Tripwire reads the horrors beside the square it came from. One disguise is spent on it (before the plan's
 * others). Returns 1 when a disguise was used. */
const BAIT_FACES = ['assassin', 'martyr', 'runner', 'seer'];
/* A face needs a piece of that kind in the army on the board (no false faces of a kind the army does not field). In
 * the lineup step (pass 3), with the Gamekeeper’s Tripwire and a disguise held and a trap in the lineup, the bot brings a piece of the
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
/* The best lineup the climb finds, and its score, without moving anything (fieldLineup moves it into place; the
 * reward rollouts price a choice by it). */
function bestLineup(run, cfg) {
  if (!Run.inLineup(run)) return null;
  cfg = cfg || {};
  const f = run.fight, cap = Run.fieldCap(run);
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
      // One add and one swap per kind of piece on the bench (two pieces of a kind with the same abilities are the same
      // choice), so a roster of any size costs the search only as much as the kinds it holds.
      const kinds = new Map();
      for (const b of bench) { const u = unit(b), k = u.type + '+' + (u.quirks || []).slice().sort().join('+'); if (!kinds.has(k)) kinds.set(k, b); }
      if (cur.length < cap) for (const b of kinds.values()) consider(cur.concat([b]));
      if (cur.length > 1) for (const o of cur) consider(cur.filter(x => x !== o));
      for (const o of cur) for (const b of kinds.values()) consider(cur.map(x => x === o ? b : x));
      if (!nb) break;
      cur = nb; cv = nv;
    }
    if (cv > bv) { bv = cv; best = cur; }
  }
  return best ? { uids: best, score: bv } : null;
}
function fieldLineup(run, cfg) {
  const b = bestLineup(run, cfg);
  if (!b) return null;
  const f = run.fight, best = b.uids;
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
  // A relic's or a tactic's tags (the action relics became tactics in phase 4, docs/ENGINE_REWORK.md section 4).
  const card = id => C.RELICS[id] || C.TACTICS[id];
  const tags = t => (relics || []).filter(id => card(id) && (card(id).tags || []).some(x => t.indexOf(x) >= 0)).length;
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

/* The Wreckers’ False Light (roguelike pass 5): a trap's disguise is free, so every trap wears one. One trap on the back row, the
 * farthest from the Volume, wears the Volume's face and splits the hunt; the rest wear a 1's face (a 1 that stands
 * still is attacked by anything), or a runner's when no 1 is left to show. The faces obey the count (Engine.canMask).
 * Returns how many it set. */
const COLOR_FACES = ['assassin', 'martyr', 'runner', 'seer'];
function falseColorsMasks(g) {
  if (!g.mods.player.falseColors || g.phase !== 'deploy') return 0;
  const mine = g.pieces.filter(p => p.owner === 'player' && p.alive);
  const book = mine.find(p => p.type === 'banner');
  const back = Engine.backRow(g, 'player');
  const traps = mine.filter(p => p.type === 'mine' && !p.mask);
  let n = 0;
  const far = traps.filter(p => p.r === back).sort((a, b) => (book ? Math.abs(b.c - book.c) - Math.abs(a.c - book.c) : 0))[0];
  if (far && Engine.setMask(g, far.id, 'banner')) n++;
  for (const p of traps) if (!p.mask) for (const f of COLOR_FACES) if (Engine.setMask(g, p.id, f)) { n++; break; }
  return n;
}

/* ---------- Run choices ---------- */
const UNIT_WORTH = { warlord: 16, captain: 11, colonel: 9, major: 7.5, sapper: 7, seer: 6, runner: 4.5, assassin: 5.5, martyr: 4.5, mine: 3 };
/* ---------- The tag scorer (docs/ROGUELIKE.md 8, roguelike pass 4) ----------
 * A relic is worth what its tags and its rarity promise (tagWorth), and then what this run makes of it (relicWorth):
 * the tags it shares with what you hold, the Works with and Works against lines of the card (its links: relics,
 * abilities, kinds and expeditions you have), whether the army holds a piece its rule reads, and, for a Standing
 * Order, the one it would replace. No relic has a hand value, so a new relic is priced by its tags and links alone.
 * The provisions (the trader's shelf) are priced by what they pay back, from the run's state (provisionWorth). */
const TAG_WORTH = { probe: 1, intel: 1.5, deceive: 1.5, fort: 1, engineer: 1, tempo: 2, flank: 1.5, swarm: 1, elite: 1.5, attrition: 1, trap: 0.5 };
const RARITY_WORTH = { start: 0, common: 0, uncommon: 1, rare: 2, legendary: 3.5 };
// Its best tag in full and a quarter of each other (more tags make a relic fit more builds, not a stronger one).
const tagWorth = id => {
  const R = C.RELICS[id] || C.TACTICS[id], w = (R.tags || []).map(t => TAG_WORTH[t] || 0).sort((a, b) => b - a);
  return 3 + (w[0] || 0) + 0.25 * w.slice(1).reduce((a, b) => a + b, 0) + (RARITY_WORTH[R.rarity] || 0);
};
// Each relic's own worth (a provision's: what it pays back on a fresh run), for whatever reads a table.
const RELIC_WORTH = {};
// A party's doctrine already gives these tags, so they add no affinity there (docs/ROGUELIKE.md 5, reward affinity).
const DOCTRINE_TAGS = {};
for (const id of Object.keys(C.STARTS)) DOCTRINE_TAGS[id] = C.STARTS[id].tags || [];
// What a relic's rule reads in the army to fire at all: the kinds it reads. With none, it is dead weight.
const RELIC_NEEDS = {
  tripwire: ['mine'], prodding_rod: ['sapper'], soft_shoes: ['assassin', 'martyr'],
  conscription: ['assassin', 'martyr', 'runner', 'seer'], vengeance: ['colonel', 'captain', 'warlord'],
  silver_dagger: ['assassin'], dynamite: ['mine'], false_colors: ['mine'], scout_report: ['runner'],
  engineers_kit: ['sapper'], walking_wards: ['mine'], iron_foundry: ['mine'],
  peoples_army: ['runner', 'seer', 'assassin', 'martyr'], officers_commission: ['captain'], cut_and_run: ['assassin', 'martyr'],
  fourth_regiment: ['major'], the_opening: ['sapper'], gilded_blade: ['assassin'],
  // The tactics that were the combo relics (docs/COMBOS.md): the ranks each one's prerequisite reads.
  relay_baton: ['runner', 'seer', 'sapper', 'major'], skirmish_drum: ['runner', 'seer', 'assassin', 'martyr'], sabre_knot: ['captain', 'warlord'],
  fencing_glove: ['major', 'colonel'], cutlers_whetstone: ['colonel'], gilded_finial: ['warlord'], snare_flag: ['mine'],
};
// How many of RELIC_NEEDS' kinds a rule wants to fire as often as its tags promise, and what each one short costs.
const RELIC_MIN = { iron_foundry: 3, peoples_army: 3, fourth_regiment: 3 };
const RELIC_SHORT = 1.5;
// How much of a link (a relic id, 'u:' a kind, 'q:' an ability, 'p:' an expedition) the run holds: a count.
function linkHeld(run, link) {
  const [k, x] = link.indexOf(':') > 0 ? link.split(':') : ['r', link];
  if (k === 'u') return run.army.filter(u => u.type === x).length;
  if (k === 'q') return run.army.filter(u => (u.quirks || []).indexOf(x) >= 0).length;
  if (k === 'p') return run.startId === x ? 1 : 0;
  return (run.relics || []).indexOf(x) >= 0 || (run.tactics || []).indexOf(x) >= 0 ? 1 : 0;
}
/* The provisions pay back over the descent, so they are worth what is left of it and what the run is short of:
 * the Quarterly Draft less the later it is bought, Laudanum and Smelling Salts more the shakier the expedition (Salts nothing
 * beside the Leaf), the Tally Stick to an army that springs ambushes, the Witch Bottle most of all, and more the deeper. */
function provisionWorth(id, run) {
  const act = (run && run.act) || 1, shaken = run ? 1 - run.sanity / run.maxSanity : 0;
  if (id === 'funds') return 5 * Math.max(0.2, 1 - 0.2 * (act - 1));
  if (id === 'laudanum') return 2.5 + 6 * shaken + (run && run.startId === 'order' ? 1.5 : 0);
  if (id === 'smelling_salts') return run && run.relics.indexOf('torn_page') >= 0 ? 0 : 1.5 + 0.5 * act + 5 * shaken;
  if (id === 'athame') return 2 + (run && run.startId === 'kennel' ? 2 : 0);
  if (id === 'witch_bottle') return 10 + act;
  return 3;
}
for (const id of Object.keys(C.RELICS)) RELIC_WORTH[id] = C.RELICS[id].rarity === 'provision' ? provisionWorth(id, null) : tagWorth(id);
/* What a relic is worth to this run: its own worth, plus half a point for each tag it shares with what you hold
 * (Run.heldTags: relics and abilities, the doctrine's own tags left out; at most 1.5), half a point for each thing
 * of yours its Works with line names (a kind only when you have two of it; at most 1.5) and 1.5 off for each its
 * Works against line names, plus how well the army feeds its rule (3 less when the army holds none of the kinds it
 * reads, a quarter more for each such piece past the first, at most 1). A Standing Order is worth what it adds over
 * the one it replaces. Without a run, the relic's own worth. */
/* Copies (docs/STACKING.md 11): a relic held already is worth its first copy's worth times DUP_FADE[kind] for each
 * copy held (an 'add' record 0.8, a 'custom' ladder 0.6, a doubler 1), its tag-sharing and links not counted again,
 * and nothing when another copy would change nothing (Run.relicAddsNothing). The doublers are worth what they would
 * double: the Twin Glass 0.6 of the worth of every other relic held, times its copies and the Glass's factor now;
 * the Copying Press 0.5 of every ability in the lineup by its tier, times its copies and the abilityMult now. */
const DUP_FADE = { add: 0.8, custom: 0.6, mult: 1 };
function dupFactor(id, run) {
  const R = C.RELICS[id], k = run && Array.isArray(run.relics) ? C.relicCount(run.relics, id) : 0;
  if (!k) return 1;
  if (Run.relicAddsNothing(run, id)) return 0;
  return Math.pow(DUP_FADE[(R.stack && R.stack.kind) || 'add'] || 0.8, k);
}
function doublerWorth(id, run) {
  if (!run || !Array.isArray(run.relics)) return 0;
  if (id === C.GLASS) {
    const F = C.relicMult(run.relics);
    let sum = 0;
    for (const [h, n] of Object.entries(C.relicCounts(run.relics))) if (h !== C.GLASS && C.RELICS[h]) sum += relicWorth(h) * n;
    return 0.6 * sum * F;
  }
  const mult = C.abilityMult(run.relics), line = (run.lineup && run.lineup.length ? run.lineup : (run.army || []).map(u => u.uid));
  let sum = 0;
  for (const u of run.army || []) if (line.indexOf(u.uid) >= 0) for (const q of u.quirks || []) if (C.QUIRKS[q] && !C.QUIRKS[q].curse) sum += ABILITY_WORTH[C.QUIRKS[q].tier || 1];
  return 0.5 * sum * mult;
}
function relicWorth(id, run) {
  const R = C.RELICS[id];
  if (!R) return 0;
  if (R.rarity === 'provision') return provisionWorth(id, run) * dupFactor(id, run);
  if (id === C.GLASS || id === C.PRESS) return run ? doublerWorth(id, run) : tagWorth(id);
  let v = tagWorth(id);
  if (!run) return v;
  const dup = dupFactor(id, run);
  if (dup !== 1) {
    // A copy: what the first is worth before it was held, faded; the tags and links it shares were counted once.
    const first = Object.assign({}, run, { relics: run.relics.filter(h => h !== id) });
    return relicWorth(id, first) * dup;
  }
  const skip = DOCTRINE_TAGS[run.startId] || [];
  const held = new Set();
  for (const h of run.relics || []) if (h !== id && C.RELICS[h] && C.RELICS[h].tags) for (const t of C.RELICS[h].tags) if (skip.indexOf(t) < 0) held.add(t);
  for (const h of run.tactics || []) for (const t of (C.TACTICS[h] && C.TACTICS[h].tags) || []) if (skip.indexOf(t) < 0) held.add(t);
  for (const u of run.army || []) for (const q of u.quirks || []) for (const t of (C.QUIRKS[q] && C.QUIRKS[q].tags) || []) if (skip.indexOf(t) < 0) held.add(t);
  v += Math.min(1.5, 0.5 * (R.tags || []).filter(t => held.has(t)).length);
  const links = R.links || {};
  v += Math.min(1.5, 0.5 * (links.with || []).filter(l => linkHeld(run, l) >= (l.indexOf('u:') === 0 ? 2 : 1)).length);
  v -= 1.5 * (links.against || []).filter(l => linkHeld(run, l) > 0).length;
  const need = RELIC_NEEDS[id];
  if (need) {
    const n = run.army.filter(u => need.indexOf(u.type) >= 0).length;
    v += n ? Math.min(1, 0.25 * (n - 1)) : -3;
    // A rule that wants several of those pieces (the Coal-Hole Cover: a trap that kills with an unmoved piece beside it, which
    // a lone trap seldom does; roguelike pass 5 bot stage measured it) is worth RELIC_SHORT less for each one short.
    const want = RELIC_MIN[id] || 0;
    if (n && n < want) v -= RELIC_SHORT * (want - n);
  }
  if (R.order) { const old = (run.relics || []).find(h => h !== id && C.RELICS[h] && C.RELICS[h].order); if (old) v -= relicWorth(old, Object.assign({}, run, { relics: run.relics.filter(h => h !== old) })); }
  return v;
}
/* A tactic (docs/ENGINE_REWORK.md section 4): its tags and rarity (tagWorth), half a point for each tag it shares with
 * what you hold (at most 1.5), the ranks its prerequisite reads (RELIC_NEEDS: 3 less with none, a quarter more for
 * each past the first, RELIC_SHORT less for each short of RELIC_MIN), each copy held fading it by DUP_FADE.add. */
function tacticWorth(id, run) {
  const T = C.TACTICS[id];
  if (!T) return 0;
  let v = tagWorth(id);
  if (!run) return v;
  const skip = DOCTRINE_TAGS[run.startId] || [], held = new Set();
  for (const h of run.relics || []) for (const t of (C.RELICS[h] && C.RELICS[h].tags) || []) if (skip.indexOf(t) < 0) held.add(t);
  for (const h of run.tactics || []) if (h !== id) for (const t of (C.TACTICS[h] && C.TACTICS[h].tags) || []) if (skip.indexOf(t) < 0) held.add(t);
  v += Math.min(1.5, 0.5 * (T.tags || []).filter(t => held.has(t)).length);
  const need = RELIC_NEEDS[id];
  if (need) {
    const n = run.army.filter(u => need.indexOf(u.type) >= 0).length;
    v += n ? Math.min(1, 0.25 * (n - 1)) : -3;
    const want = RELIC_MIN[id] || 0;
    if (n && n < want) v -= RELIC_SHORT * (want - n);
  }
  return v * Math.pow(DUP_FADE.add, C.relicCount(run.tactics || [], id));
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
// Each later copy of an ability on one piece counts 0.8 to the copies before it (docs/STACKING.md 11).
const abilityWorth = qs => { const seen = {}; return (qs || []).reduce((a, q) => { const k = seen[q] = (seen[q] || 0) + 1; return a + (C.QUIRKS[q] && !C.QUIRKS[q].curse ? ABILITY_WORTH[C.QUIRKS[q].tier || 1] * Math.pow(0.8, k - 1) : -4); }, 0); };
function unitWorth(run, type, quirks) { return UNIT_WORTH[type] + (armyNeeds(run)[type] || 0) + abilityWorth(quirks); }
function runValue(run) {
  if (run.screen === 'over') return run.over && run.over.won ? 1000 : -1000;
  let v = run.sanity * 1.4 + run.silver * 0.12;
  for (const u of run.army) v += UNIT_WORTH[u.type] * 2 - (u.quirks.indexOf('marked') >= 0 ? 4 : 0) + abilityWorth(u.quirks.filter(q => q !== 'marked'));
  for (const id of run.relics) v += relicWorth(id) * 1.5;
  for (const id of run.tactics || []) v += tacticWorth(id) * 1.5;
  return v;
}
const movers = run => run.army.filter(u => INFO[u.type].mover).length;

/* Dismiss: the roster has no limit (no caps: the owner's decision of 1 December 2026), so the smart bot never has
 * to send a piece home and never does; a piece it will not field waits on the bench. */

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
  // The Veterans' choice (flag veteranChoice): its promotion is weighed as a promotion.
  if (o.kind === 'teach' && o.promote) return shapeWorth(run, Object.assign({}, o, { kind: 'refit', what: 'rank', promote: false }));
  if (o.kind === 'teach') return abilityWorth(u.quirks.concat([o.q])) - abilityWorth(u.quirks) + inLine;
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

/* ---------- Short rollouts (docs/ROGUELIKE.md 6 and 8, roguelike pass 4) ----------
 * Every card is priced on one scale: lineup points, the fielding score's own units (lineupScore: a fielded 5 is
 * worth 4 of them, an ability 0.6 a tier).
 *  - A piece, or a shaping of one (Teach, a promotion and its calling, Retrain, a refit), by a short rollout: the
 *    choice is made on a copy of the run, a probe fight of the floor is set up on the copy (an ordinary fight and
 *    the floor's master), and the best lineup the bot would field against the host it meets there is scored
 *    (bestLineup), against the same probes without the choice. A piece that would sit on the bench adds its worth
 *    as a reserve (cfg.rwBench of its fielding worth).
 *  - A relic or a provision by the tag scorer (relicWorth) times cfg.rwRelic.
 *  - Silver at cfg.rwSilver a coin for Take silver, and cfg.rwSpend a coin at the trader (silver kept to the end is
 *    worth nothing, so a coin in the hand is worth less than one passed up).
 * The probes are dealt from fixed seeds by floor, never from the run's own stream, so the bot never sees the dice of
 * a fight to come. Knobs (cfg): rwRelic, rwSilver, rwSpend, rwBench, rwSanity (a point of sanity, for Retrain at camp),
 * probes (the kinds of probe fight). */
const RW = { rwRelic: 0.2, rwSilver: 0.025, rwSpend: 0.018, rwBench: 0.1, rwSanity: 0.08, probes: ['fight', 'boss'] };
const rw = (cfg, k) => (cfg && cfg[k] != null ? cfg[k] : RW[k]);
function probeWorth(run, cfg) {
  const kinds = rw(cfg, 'probes');
  let tot = 0, n = 0;
  kinds.forEach((kind, i) => {
    const r = clone(run);
    r.rngState0 = r.rngState = (Math.imul((run.act || 1) * 31 + (run.terror || 0), 7919) + 104729 * (i + 1)) >>> 0;
    r.pending = null; r.fight = null; r.mode = 'run';
    Run.setupFight(r, { kind, id: 'probe' });
    const b = bestLineup(r, cfg);
    if (b) { tot += b.score; n++; }
  });
  return n ? tot / n : 0;
}
/* Make one offer (a card's choice) on a copy of the run, as takeOffer would. False when it cannot be made. */
function applyOffer(r, o) {
  const u = o.uid != null ? r.army.find(x => x.uid === o.uid) : null;
  if (o.kind === 'unit') {
    const n = Run.addUnit(r, o.type);
    if (!n) return false;
    n.quirks = (o.quirks || []).slice();
    return true;
  }
  if (!u) return false;
  if (o.kind === 'promote') return !!Run.promote(r, u.uid, false, o.to);
  if (o.kind === 'teach' && o.promote) return !!Run.promote(r, u.uid, true);
  if (o.kind === 'teach') return !!Run.teach(r, u.uid, o.q, o.targeted && o.advanced);
  if (o.kind === 'retrain') return !!Run.retrain(r, u.uid);
  if (o.kind === 'refit') {
    if (o.what === 'rank') return !!Run.promote(r, u.uid, true);
    u.quirks.push(o.what === 'armour' ? 'steady' : 'quick');
    return true;
  }
  return false;
}
/* What a piece or a shaping adds, in lineup points: the probes' best lineups with it less without it (base), plus a
 * piece's worth as a reserve on the bench. */
function rolloutGain(run, o, cfg, base) {
  const r = clone(run);
  if (!applyOffer(r, o)) return -Infinity;
  if (base == null) base = probeWorth(run, cfg);
  let v = probeWorth(r, cfg) - base;
  if (o.kind === 'unit') v += rw(cfg, 'rwBench') * (FIELD_WORTH[o.type] || 0);
  return v;
}
// A card's choice, in lineup points (a relic by the tag scorer; anything else by its rollout).
function offerWorth(run, o, cfg, base) {
  if (!o) return -Infinity;
  if (o.kind === 'relic') return relicWorth(o.id, run) * rw(cfg, 'rwRelic');
  if (o.kind === 'tactic') return tacticWorth(o.id, run) * rw(cfg, 'rwRelic');
  if (o.kind === 'tactics') return (o.ids || []).reduce((a, id) => a + tacticWorth(id, run), 0) * rw(cfg, 'rwRelic');
  return rolloutGain(run, o, cfg, base);
}
// The best few candidates by the quick heuristic (shapeWorth), then priced by rollout: [{ o, v }], best first.
function rolloutBest(run, cands, cfg, base, keep) {
  const short = cands.map(o => ({ o, h: shapeWorth(run, o) })).sort((a, b) => b.h - a.h).slice(0, keep || 4);
  return short.map(x => ({ o: x.o, v: rolloutGain(run, x.o, cfg, base) })).filter(x => x.v > -Infinity).sort((a, b) => b.v - a.v);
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
      if (k === 'camp') v = ratio < 0.7 ? 9 : run.army.some(u => Run.canPromote(u, run) || !Run.teachWhy(run, u)) ? 4 : 2;
      if (k === 'recruit') v = m < cap ? 6 : 2;
      if (k === 'quartermaster') v = m < cap ? 7 : 5;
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
   * Works' refits), priced on one scale (offerWorth: relics by the tag scorer, pieces and shapings by rollout)
   * against taking the silver. Returns null (take silver), an index, or { i, sub }. The prices go on log.worth for
   * the telemetry. */
  reward(run, rng, log) {
    const cfg = this.cfg, opts = run.pending.options, base = probeWorth(run, cfg);
    let best = null, bv = Run.takeSilver(run) * rw(cfg, 'rwSilver');
    const worth = [];
    opts.forEach((o, i) => {
      const subs = o.choices ? o.choices.map((c, k) => k) : [null];
      const row = [];
      for (const k of subs) {
        const c = Run.choiceOf(o, k);
        if (Run.offerWhy(run, o, k)) { row.push(null); continue; }
        const v = offerWorth(run, c, cfg, base);
        row.push(+v.toFixed(2));
        if (v > bv) { bv = v; best = k == null ? i : { i, sub: k }; }
      }
      worth.push(o.choices ? row : row[0]);
    });
    if (log) log.worth = { cards: worth, silver: +(Run.takeSilver(run) * rw(cfg, 'rwSilver')).toFixed(2) };
    return best;
  },
  /* The stair (pass 4): the picks are free, so it takes the best piece or lesson by rollout, one at a time, while
   * one adds anything. */
  stair(run, rng, log) {
    const cfg = this.cfg;
    for (let guard = 0; guard < 8 && run.screen === 'stair'; guard++) {
      const p = run.pending, base = probeWorth(run, cfg);
      let best = null, bv = 0.05;
      p.offers.forEach((o, i) => {
        if (p.taken.indexOf(i) >= 0) return;
        const v = rolloutGain(run, o, cfg, base);
        if (v > bv) { bv = v; best = { i }; }
      });
      if (p.teach && p.taken.indexOf('teach') < 0) p.teach.choices.forEach((c, k) => {
        if (Run.stairWhy(run, 'teach', k)) return;
        const v = rolloutGain(run, Run.choiceOf(p.teach, k), cfg, base);
        if (v > bv) { bv = v; best = { i: 'teach', sub: k }; }
      });
      if (!best) break;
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
    const cfg = this.cfg, base = probeWorth(run, cfg);
    let best = null, bv = 0;
    run.pending.offers.forEach((o, i) => { const v = rolloutGain(run, o, cfg, base); if (v > bv) { bv = v; best = i; } });
    return best;
  },
  /* The trader: everything on one scale, bought best worth-for-price first while it is worth more than its silver:
   * the hands by rollout, the relics and the Provisions shelf by the tag scorer and provisionWorth, a tutor's lesson
   * and Training by rollout (once a visit each), and a night at the inn when shaken. */
  shop(run, rng, log) {
    const cfg = this.cfg, p = run.pending, ratio = run.sanity / run.maxSanity, coin = rw(cfg, 'rwSpend');
    if (ratio < 0.55 && run.silver >= Run.servicePrice(run, 'rest')) Run.buy(run, 'rest');
    const used = {};
    for (let pass = 0; pass < 6; pass++) {
      const items = [], base = probeWorth(run, cfg);
      p.units.forEach((o, i) => {
        const cost = Run.recruitPrice(run, o);
        if (p.sold.indexOf('unit' + i) >= 0 || run.silver < cost) return;
        items.push({ kind: 'unit', i, v: rolloutGain(run, o, cfg, base), cost });
      });
      p.relics.forEach((o, i) => { if (p.sold.indexOf('relic' + i) < 0 && run.silver >= o.price) items.push({ kind: 'relic', i, v: relicWorth(o.id, run) * rw(cfg, 'rwRelic'), cost: o.price }); });
      (p.tactics || []).forEach((o, i) => { if (p.sold.indexOf('tactic' + i) < 0 && run.silver >= o.price) items.push({ kind: 'tactic', i, v: tacticWorth(o.id, run) * rw(cfg, 'rwRelic'), cost: o.price }); });
      (p.provisions || []).forEach((o, i) => {
        if (p.sold.indexOf('provision' + i) >= 0 || run.silver < o.price) return;
        items.push({ kind: 'provision', i, v: relicWorth(o.id, run) * rw(cfg, 'rwRelic'), cost: o.price });
      });
      const tutor = Run.priceOf(run, Run.SERVICES.teach.price), train = Run.priceOf(run, Run.SERVICES.promote.price);
      if (!used.teach && Run.shopHasService(run, 'teach') && run.silver >= tutor) {
        const c = [];
        for (const u of run.army) for (const q of Run.studyChoices(run, u.uid)) c.push({ kind: 'teach', uid: u.uid, q });
        const top = rolloutBest(run, c, cfg, base)[0];
        if (top) items.push({ kind: 'teach', v: top.v, cost: tutor, o: top.o });
      }
      if (!used.promote && Run.shopHasService(run, 'promote') && run.silver >= train) {
        const c = [];
        for (const u of run.army) for (const to of Run.promoteTargets(u, run)) c.push({ kind: 'promote', uid: u.uid, to });
        const top = rolloutBest(run, c, cfg, base)[0];
        if (top) items.push({ kind: 'promote', v: top.v, cost: train, o: top.o });
      }
      items.sort((a, b) => (b.v - b.cost * coin) - (a.v - a.cost * coin));
      const it = items.find(x => x.v > x.cost * coin);
      if (!it) break;
      if (it.kind === 'teach' || it.kind === 'promote') {
        used[it.kind] = true;
        if (!Run.buy(run, it.kind, it.o.uid, it.kind === 'teach' ? it.o.q : it.o.to)) continue;
        if (log) (log.services = log.services || []).push({ floor: run.act, what: it.kind });
      } else if (!Run.buy(run, it.kind, it.i)) break;
    }
    Run.leave(run);
  },
  /* A rest site: Drill first (free, the night stays yours), then Retrain beside the night when its rollout is worth
   * the sanity; then rest when shaken (below 75%), else Train or Study, whichever rollout adds more (resting when
   * neither adds anything). */
  camp(run, rng, log) {
    const cfg = this.cfg;
    const ratio = run.sanity / run.maxSanity;
    const note = act => { if (log) (log.camp = log.camp || []).push({ floor: run.act, act }); };
    if (botDrill(run, null)) note('drill');
    let base = probeWorth(run, cfg);
    if (ratio >= 0.6) {
      const c = run.army.filter(u => !Run.campRetrainWhy(run, u.uid)).map(u => ({ kind: 'retrain', uid: u.uid }));
      const top = rolloutBest(run, c, cfg, base, 3)[0];
      if (top && top.v > C.SANITY.retrain * rw(cfg, 'rwSanity') && Run.campRetrain(run, top.o.uid)) { note('retrain'); base = probeWorth(run, cfg); }
    }
    if (ratio < 0.75) { Run.campRest(run); note('rest'); return; }
    const train = [], study = [];
    for (const u of run.army) {
      for (const to of Run.promoteTargets(u, run)) train.push({ kind: 'promote', uid: u.uid, to });
      if (!Run.studyWhy(run, u)) for (const q of Run.studyChoices(run, u.uid)) study.push({ kind: 'teach', uid: u.uid, q });
    }
    const t = rolloutBest(run, train, cfg, base)[0], st = rolloutBest(run, study, cfg, base)[0];
    // Resting is worth the sanity it brings back.
    const restV = Run.restAmount(run) * rw(cfg, 'rwSanity') * (1 - ratio) * 2;
    let act = 'rest';
    if (st && st.v >= (t ? t.v : -Infinity) && st.v > restV) { if (Run.campStudy(run, st.o.uid, st.o.q)) act = 'study'; }
    else if (t && t.v > restV) { if (Run.campTrain(run, t.o.uid, t.o.to)) act = 'train'; }
    if (run.screen === 'camp') Run.campRest(run);
    note(act);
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
      if (k === 'quartermaster') return 4.5;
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
  recruit(run, rng) { return Math.floor(rng() * run.pending.offers.length); },
  find(run, rng) { return Math.floor(rng() * run.pending.find.length); },
  shop(run, rng) {
    const p = run.pending;
    if (run.sanity < run.maxSanity * 0.55) Run.buy(run, 'rest');
    for (let i = 0; i < p.units.length; i++) if (movers(run) < 8) Run.buy(run, 'unit', i);
    for (let i = 0; i < p.relics.length; i++) if (rng() < 0.4) Run.buy(run, 'relic', i);
    for (let i = 0; i < (p.tactics || []).length; i++) if (rng() < 0.4) Run.buy(run, 'tactic', i);
    for (let i = 0; i < (p.provisions || []).length; i++) if (rng() < 0.3) Run.buy(run, 'provision', i);
    Run.leave(run);
  },
  camp(run, rng) {
    botDrill(run, null);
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
  const choices = cfg.choices === 'smart' ? Object.assign(Object.create(smartChoices), { cfg }) : naiveChoices;
  return {
    kind, cfg,
    // The lineup step: the smart bot chooses who takes the field against the horrors each lineup meets
    // (fieldLineup); the naive one keeps the run's default (the last one locked, new pieces on the bench, a trap
    // kept when a place is filled). Then the Gamekeeper’s Tripwire bait's face is brought in.
    lineup(run) {
      if (cfg.field === 'smart') fieldLineup(run, cfg);
      if (cfg.bait !== false) baitLineup(run, cfg.baitFaces);
    },
    deploy(run, rng) {
      const g = run.fight.game;
      // Roguelike pass 6: The Runner’s Field Notes’ picks (the horrors' own rule, AI.chooseDeploy: the front-row horrors nearest
      // the middle, one for each runner fielded) and the Masonry Lens’ switch: on, even against the Mourner and the Mare,
      // where the run's default is off (measured, HANDOFF.md: on, 53% and 40% of 30 fights against 33% and 20%
      // without the relic); cfg.eyes false keeps it off, null leaves the run's default.
      const eyes = cfg.eyes === null ? undefined : cfg.eyes != null ? cfg.eyes : true;
      if (cfg.scout !== false || eyes != null) {
        const view = Engine.viewFor(g, 'player');
        for (const c of AI.chooseDeploy(view, { eyes, belief: playerBelief(g, cfg.blind) })) {
          if (c.id === 'scout' && cfg.scout === false) continue;
          Engine.deployAction(g, 'player', c.id, c.target);
        }
      }
      forwardTrap(g, cfg);
      const bait = cfg.bait === false ? 0 : baitTrap(g, cfg.baitFaces);
      const colors = cfg.falseColors === false ? 0 : falseColorsMasks(g);
      return bait + colors + applyMasks(g, cfg.mask, rng, cfg.paidMasks);
    },
    // Returns { move }, or { action: { id, target } } for an action. A prod the horrors' own rule would make
    // (AI.chooseAction: a likely trap beside a 3 that would risk itself attacking it) is made first; otherwise the
    // smart player weighs the actions in its search (docs/ROGUELIKE.md 9, pass 2): each prod of a possible trap and
    // Forward! (with the Hobnailed Boots, one piece may make both moves) are candidates beside the moves, played out on the
    // same sampled worlds.
    act(run, rng, tele) {
      const g = run.fight.game;
      const acts = cfg.actions !== false;
      cfg.startId = run.startId;
      if (acts && run.mode === 'run') {
        const id = g.tide && !g.tideTurned && ['player', 'enemy'].some(side => Engine.halfArmy(g, side) - Engine.armyLoss(g, side) <= 2) ? 'lateHour' :
          run.fight.kind === 'boss' && g.turnCount <= 3 && Engine.moverCount(g, 'enemy') > Engine.moverCount(g, 'player') ? 'quietMind' : null;
        const target = id && Run.riteTargets(run, id)[0];
        if (target) return { action: { id: 'rite', target } };
        // The Battle Laboratory's ritual builds (cfg.readRites, tools/playbot/lab.js): read the first rite of the list
        // that has a target, as often as the fight allows.
        for (const rid of cfg.readRites || []) {
          const t = Run.riteTargets(run, rid)[0];
          if (t) return { action: { id: 'rite', target: t } };
        }
      }
      const canProd = acts && Engine.canAction(g, 'player', 'prod');
      const canFwd = acts && Engine.canAction(g, 'player', 'forward');
      // The Trade action (roguelike pass 5): free of the turn. The smart player weighs it in its search (tradeCall);
      // without a search, or with cfg.tradeMode 'heuristic', it trades by the horrors' own rule (AI.chooseTrade, with
      // the bot's looser bars: a revealed officer a horror could take soon, from two squares off at half, or from turn
      // 20 a revealed 5, 6 or 7 whatever; the Volume with a horror two squares off; the Coal-Hole Cover and the Thimblerigger’s Cups at once).
      const canTrade = acts && cfg.trade !== false && Engine.canAction(g, 'player', 'trade');
      // A chance that lapses with the turn (the Coal-Hole Cover, the Thimblerigger’s Cups) is taken by that rule in every mode (cfg.tradeLapse
      // 'search' weighs it in the search instead: measured worse, HANDOFF.md, roguelike pass 5 bot stage).
      const ruleOnly = !cfg.search || cfg.tradeMode === 'heuristic' ? null : cfg.tradeLapse === 'search' ? [] : LAPSING_SRC;
      // Each trade source once a turn at most (docs/STACKING.md 3.7): many copies of a free trade could otherwise swap
      // back and forth all turn (a policy of the program, as the horrors'), and the fight loop counts every action.
      const turnKey = (g.moves && g.moves.player) || 0;
      if (!this.traded || this.traded.on !== turnKey || this.traded.g !== g) this.traded = { on: turnKey, g, srcs: [] };
      const traded = this.traded.srcs;
      // One free catalog step per turn. Advance only into an open square that is clear of adjacent horrors.
      if (acts && cfg.catalog !== false && !traded.includes('catalogStep') &&
          (g.mods.player.peoplesSteps || g.mods.player.specialistStep || g.mods.player.hasFlywheel || g.mods.player.ruthlessPursuit)) {
        const view = Engine.viewFor(g, 'player');
        for (const id of ['ruthlessPursuit', 'specialistStep', 'flywheel', 'peoplesArmy']) {
          if (!Engine.actionHeld(view, 'player', id) || !Engine.ACTIONS[id].canUse(view, 'player')) continue;
          const target = Engine.ACTIONS[id].targets(view, 'player').find(t => {
            const p = Engine.byId(view, t.by);
            return t.r < p.r && view.pieces.every(q => q.owner === 'player' || !q.alive ||
              Math.abs(q.r - t.r) + Math.abs(q.c - t.c) > 1);
          });
          if (target) { traded.push('catalogStep'); return { action: { id, target } }; }
        }
      }
      // Committal's word (the committalConsent flag): authorise while the run keeps a fifth of its limit after paying
      // (cfg.committalReserve), else decline, so no offer is left to lapse.
      if (acts && Engine.canAction(g, 'player', 'authorise')) {
        const target = Engine.ACTIONS.authorise.targets(Engine.viewFor(g, 'player'), 'player')[0];
        const pay = run.mode !== 'run' || (!Run.authoriseWhy(run) &&
          run.sanity - C.SANITY.committal >= (cfg.committalReserve != null ? cfg.committalReserve : 0.2) * run.maxSanity);
        if (target) return { action: { id: pay ? 'authorise' : 'declineCommittal', target } };
      }
      if (acts && cfg.catalog !== false && g.mods.player.redCatalogue && Engine.canAction(g, 'player', 'redCatalogue')) {
        return { action: { id: 'redCatalogue', target: null } };
      }
      if (canTrade && (!ruleOnly || ruleOnly.length)) {
        const a = AI.chooseTrade(Engine.viewFor(g, 'player'), { belief: playerBelief(g, cfg.blind), rng, near: true, minThreat: cfg.tradeThreat != null ? cfg.tradeThreat : 0.15, late: cfg.tradeLate != null ? cfg.tradeLate : 20, only: ruleOnly || undefined, traded });
        if (a) { traded.push(a.target.src); return { action: a }; }
      }
      // The Missing Courier’s Dispatch (roguelike pass 6): free of the turn, for its sanity; taken by the horrors' own rule (the most
      // uncertain horror in reach) while the run keeps cfg.dispatchReserve (0.2) of its limit after paying, and not
      // against a master that feels grief (each reveal shows it one of yours: measured worse, HANDOFF.md), unless
      // cfg.dispatchGrief.
      const griefOff = run.fight && run.fight.grief && !cfg.dispatchGrief;
      if (acts && cfg.dispatch !== false && !griefOff && Engine.canAction(g, 'player', 'dispatch') && (run.mode !== 'run' || (!Run.dispatchWhy(run) &&
          run.sanity - Run.dispatchCost() >= (cfg.dispatchReserve != null ? cfg.dispatchReserve : 0.2) * run.maxSanity))) {
        const a = AI.chooseDispatch(Engine.viewFor(g, 'player'), { belief: playerBelief(g, cfg.blind) });
        if (a) return { action: a };
      }
      // The Pilot’s Sounding Lead: the turn and a 3's face, by the horrors' own rule (the traps in their rows still in doubt).
      if (acts && cfg.survey !== false && Engine.canAction(g, 'player', 'survey')) {
        const a = AI.chooseSurvey(Engine.viewFor(g, 'player'), { belief: playerBelief(g, cfg.blind), minDoubt: cfg.surveyDoubt });
        if (a) return { action: a };
      }
      // Engineer's Kit (roguelike pass 6): the turn and a 3's face, by the horrors' own rule (AI.chooseFortify: the square
      // that most lengthens the horrors' walk to the Lullaby and shortens yours to their back row), at cfg.fortifyGain
      // (default the rule's own, 2). A look-ahead of a few plies never sees what a barricade does over a fight.
      if (acts && cfg.fortify !== false && Engine.canAction(g, 'player', 'fortify')) {
        const a = AI.chooseFortify(Engine.viewFor(g, 'player'), { belief: playerBelief(g, cfg.blind), minGain: cfg.fortifyGain });
        if (a) return { action: a };
      }
      // The signatures that only tell (the Jemmy, the Smoked Mirror), by their rule (sigTell).
      const tell = acts && sigTell(run, g, cfg);
      if (tell) return tell;
      const canSig = acts && cfg.search && SIG_SEARCH.some(id => sigOpen(run, g, cfg, id));
      const canSteel = acts && cfg.search && run.mode === 'run' && !Run.steelWhy(run);
      // Steeled last call: the attack it was called for, while it is still legal.
      if (this.steelThen && Engine.steeled(g, 'player')) {
        const m = this.steelThen; this.steelThen = null;
        if (Engine.legalMoves(Engine.viewFor(g, 'player'), 'player').some(x => x.pieceId === m.pieceId && x.r === m.r && x.c === m.c)) return { move: m };
      }
      this.steelThen = null;
      // The combat rules: the Probe (free, once a fight) and the tactical swap, by the horrors' own bars (combatCall;
      // cfg.probe or cfg.swap false: never); then Decline or End turn when no move left is worth more than standing still
      // (skipCall; cfg.skip false: never).
      const xa = acts && combatCall(g, cfg);
      if (xa) return { action: xa };
      const skip = acts && cfg.skip !== false && skipCall(g);
      if (skip) return { action: skip };
      if (canProd) {
        const a = AI.chooseAction(Engine.viewFor(g, 'player'), { banked: false, traded, trade: !cfg.search || cfg.tradeMode === 'heuristic' ? undefined : false, dispatch: false, survey: false, rng, near: true, minThreat: cfg.tradeThreat != null ? cfg.tradeThreat : 0.15, late: cfg.tradeLate != null ? cfg.tradeLate : 20, belief: playerBelief(g, cfg.blind), minTrap: cfg.minTrap != null ? cfg.minTrap : 0.15, minRisk: cfg.minRisk != null ? cfg.minRisk : 0.1, minHidden: cfg.minHidden != null ? cfg.minHidden : 0.3 });
        if (a) return { action: a };
      }
      if (cfg.search) {
        const lookTrade = canTrade && cfg.tradeMode !== 'heuristic';
        if (canProd || canFwd || canSteel || lookTrade || canSig) {
          const core = searchCore(g, Object.assign({}, cfg, { always: true }), rng, tele);
          const sg = canSig && sigCall(run, g, cfg, core, rng);
          if (sg) return sg;
          const tr = lookTrade && tradeCall(g, cfg, core, core.belief);
          const trSrc = tr && tr.action && tr.action.target && tr.action.target.src;
          if (tr && (traded.indexOf(trSrc) < 0 || Engine.usesLeft(g, 'player', trSrc) === Infinity)) { traded.push(trSrc); return tr; }
          const a = (canProd && prodCall(g, cfg, core, core.belief || playerBelief(g, cfg.blind))) || (canFwd && forwardCall(g, cfg, core)) || (canSteel && steelCall(run, g, cfg, core));
          if (a && a.then) { this.steelThen = a.then; return { action: a.action }; }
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

module.exports = { PLAYOUT, RELIC_MIN, SIG_SEARCH, SIG_TELL, sigCall, sigTell, skipCall, combatCall, tradeCall, tradePairs, falseColorsMasks, makePlayer, steelCall, steelEstimate, playOut, applyMasks, shapeWorth, probeWorth, rolloutGain, offerWorth, applyOffer, provisionWorth, linkHeld, RW, bestLineup, searchCore, forwardCall, evaluate, playerBelief, sampleWorld, worldFromView, entropy, pieceValue, MASK_PLANS, RELIC_WORTH, UNIT_WORTH, relicWorth, tacticWorth, tagWorth, RELIC_NEEDS, forwardTrap, baitTrap, baitLineup, prodCall, pincerApproach, huntApproach, fieldLineup, lineupScore, styleOf, FIELD_WORTH };
