/* None of Us May Wake: the horrors' look-ahead (docs/AI.md 3.11, pass P7).
 *
 * An honest search: it is given the horrors' view of a fight (Engine.viewFor(g, 'enemy')) and nothing else. It
 * samples worlds of the other side's hidden pieces from the horrors' own pencil marks, weighed by their private prior
 * (AI.weighBeliefs, which never leaves Deduce's support), plays each candidate move forward a few plies in each world
 * with both sides on the one-ply AI reading their own views of that world, scores the end with AI.evaluate and
 * averages. Every world is reseeded from the search's own stream, so the horrors never see the future of a shuffle, a
 * vigil or the tide; a world keeps no history, so movement the Asylum blanks stays unread.
 *
 * The budget is a count of playouts (C.AI_SKILL[k].search), not a clock: every device picks the same move from the
 * same stream. The job is resumable: step(ms) advances one ply at a time and stops once ms have passed, so the game
 * can slice it into the pause it already has (js/ui.js). guardMs is a wall-clock safety net only (a trip is counted
 * as `cut`); Node, the tests and the bots pass Infinity.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const Engine = isNode ? require('./engine.js') : root.FD.Engine;
  const AI = isNode ? require('./ai.js') : root.FD.AI;
  const api = factory(Engine, AI);
  if (isNode) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { Search: api });
})(typeof self !== 'undefined' ? self : this, function (Engine, AI) {
  'use strict';
  const { INFO } = Engine;
  const clone = o => JSON.parse(JSON.stringify(o));
  const clockNow = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  /* The search's own numbers (the one table is docs/AI.md "As built"). */
  const SEARCH = {
    oneply: 0.25,      // the one-ply score's share in a candidate's value (the mean over worlds + this × the one-ply score)
    tempK: 0.5,        // the choice's temperature: the profile's temp × this
    batch: 2,          // successive halving: worlds a round gives every surviving candidate
    keep: 2,           // halving stops at this many candidates
    minCut: 2,         // a guard trip keeps the partial result when every survivor has this many worlds
    volMass: 0.3,     // the 'volume' gate: the other side's chance (its honest marks) that a piece in reach is the Volume
    volNear: 3,        // the 'volume' gate: a piece of theirs that may move within this many squares of the Volume
    endT: 15, endMovers: 10,   // the 'endgame' gate: fewer turns left than endT, or at most endMovers movers in all
    top: 3,            // the 'attacks' gate looks at the one-ply top three
    attempts: 30,      // tries at a world that keeps every zone, before one that keeps the marks alone
    illegal: -999,     // a candidate that cannot be played in a world (it should never happen)
  };

  /* ---------- Worlds ---------- */
  /* A whole game state built from `view`, the other side's hidden pieces given the kinds in `pick`. Only view fields go
   * in: facts and zones are view.side's own, the other side's are empty (what it knows is its own); the other side's
   * draw-backs and walking traps are guessed from its public rules; the dice are reseeded from rng; the history is
   * empty (the Asylum's movement cannot be rebuilt); a hidden piece's abilities are what a fight has shown ([] until
   * then). */
  function worldFromView(view, pick, rng) {
    const me = view.side, opp = Engine.opponent(me), om = view.mods[opp];
    const w = clone({
      presetId: null, cols: view.cols, rows: view.rows, deployRows: view.deployRows, maxTurns: view.maxTurns,
      lakeGrid: view.lakeGrid, armies: view.armies, mods: view.mods, twists: view.twists, eyes: view.eyes, tide: view.tide, tideDelay: view.tideDelay,
      openingArmy: view.openingArmy, awakeLoss: view.awakeLoss, twistLoss: view.twistLoss,
      wake: view.wake || null, awake: !!view.awake, awakeAtRoot: !!view.awake, awakeAt: view.awakeAt || 0, wokeTurn: view.wokeTurn || 0,
      falls: view.falls || { player: {}, enemy: {} }, strength: view.strength || { player: 0, enemy: 0 },
      lastMoved: { player: null, enemy: null }, facts: { [me]: view.facts || {}, [opp]: {} },
      rngState: ((rng() * 4294967295) >>> 0) || 1, phase: view.phase, turn: view.turn, turnCount: view.turnCount,
      moves: view.moves ? { player: view.moves.player, enemy: view.moves.enemy } : { player: 0, enemy: 0 },
      tideTurned: !!view.tideTurned, winner: null, reason: null, lastMove: null, history: [],
      uses: view.uses, extra: view.extra, movedThisTurn: view.movedThisTurn, memo: view.memo || { player: {}, enemy: {} },
      orders: view.orders || {}, burrow: view.burrow || [],
      factWhy: { [me]: view.factWhy || {}, [opp]: {} }, zones: { [me]: view.zones || [], [opp]: [] }, deployChoices: { player: [], enemy: [] },
      // A master's ordeals are public; what a gate showed is view.side's own; the bag of a draw is in no view, so a
      // world draws its Frost afresh from its own dice.
      ordeals: view.ordeals || [], ordealBag: { player: [], enemy: [] },
      ruled: { [me]: view.ruled || {}, [opp]: {} }, ruledWhy: { [me]: view.ruledWhy || {}, [opp]: {} },
      ruleRng: ((rng() * 4294967295) >>> 0) || 1,
      pieces: view.pieces,
    });
    for (const p of w.pieces) {
      if (p.owner !== opp) continue;
      const face = p.type;
      if (p.id in pick) p.type = pick[p.id];
      if (!p.type) p.type = 'runner';   // a dead piece is always known; this is never reached by a living one
      const disguised = p.revealed && face && face !== p.type;
      p.mask = disguised ? face : null;
      if (disguised) { p.revealed = false; p.seen = null; }
      p.unit = null; p.kills = 0; p.lastFrom = null;
      if (!Array.isArray(p.quirks)) p.quirks = [];
      p.withdrawFrom = p.alive && !p.revealed ? Engine.withdrawSources(w, p) : [];
      p.withdraws = p.withdrawFrom.length;
      p.moveOnce = p.type === 'mine' && Engine.trapsWalk(om) ? 1 : 0;
    }
    return dealPiles(w);
  }
  /* Piles (the Kennel's pack): a view gives a pile's top the count of the dogs under it (p.pile) and marks each dog
   * under one as piled (off the board), but never says which dog lies under which top. A world copied the count with no
   * dogs under it, so its own views (which count a piece's under[]) offered a pile move its state refused (the state
   * reads the copied count), and a top that fell brought no dog up: the playouts ended early in Kennel fights. A world
   * now deals each side's piled dogs to that side's tops in the view's order, as many as each count says, and keeps no
   * copied count, so its views, its legal moves and Engine.applyMove agree. Only view fields are read: which dog lies
   * under which is in no view, and the dogs' kinds are the world's own draw. A world with no pile is left as it was. */
  function dealPiles(w) {
    if (!w.pieces.some(p => p.pile > 0 || p.piled)) return w;
    for (const side of ['player', 'enemy']) {
      const free = w.pieces.filter(p => p.owner === side && p.alive && p.piled);
      for (const top of w.pieces) {
        if (top.owner !== side || !top.alive || top.piled || !(top.pile > 0)) continue;
        const under = free.splice(0, top.pile);
        top.under = under.map(u => u.id);
        for (const u of under) { u.underHost = top.id; u.under = []; }
      }
    }
    for (const p of w.pieces) delete p.pile;
    return w;
  }

  /* One world from the weighted marks: the Lullaby first, by its weighted chance among the pieces that may be it, then
   * every other hidden piece in an order of the stream's, each from its marks within the army counts left. A world must
   * keep every zone the side has noted (exactly n of these, at least n of those). If sampling fails, use the
   * one-ply decision. */
  function sampleWorld(view, belief, rng) {
    const opp = Engine.opponent(view.side);
    const hidden = view.pieces.filter(p => p.owner === opp && p.alive && belief.pieces[p.id] && !belief.pieces[p.id].known &&
      (!p.revealed || belief.pieces[p.id].doubted));
    const zones = view.zones || [];
    const typeOf = new Map();
    for (const p of view.pieces) if (p.owner === opp) typeOf.set(p.id, p.type);
    const keeps = pick => zones.every(z => {
      let n = 0;
      for (const id of z.ids) if ((id in pick ? pick[id] : typeOf.get(id)) === z.type) n++;
      return z.atLeast ? n >= z.n : n === z.n;
    });
    for (let attempt = 0; attempt < SEARCH.attempts + 10; attempt++) {
      const rem = Object.assign({}, belief.remaining), pick = {};
      let ok = true;
      const draw = (p, ts) => {
        const b = belief.pieces[p.id];
        const cands = ts.filter(t => rem[t] > 0);
        if (!cands.length) return null;
        let tot = 0; for (const t of cands) tot += b.probs[t] || 0;
        if (!(tot > 0)) return cands[Math.floor(rng() * cands.length)];
        let roll = rng() * tot, t = cands[cands.length - 1];
        for (const x of cands) { roll -= b.probs[x] || 0; if (roll <= 0) { t = x; break; } }
        return t;
      };
      // The Lullaby first, by p' (its weighted chance).
      const maybe = hidden.filter(p => (belief.pieces[p.id].probs.banner || 0) > 0);
      if (maybe.length && (rem.banner || 0) > 0) {
        let tot = 0; for (const p of maybe) tot += belief.pieces[p.id].probs.banner;
        let roll = rng() * tot, at = maybe[maybe.length - 1];
        for (const p of maybe) { roll -= belief.pieces[p.id].probs.banner; if (roll <= 0) { at = p; break; } }
        pick[at.id] = 'banner'; rem.banner--;
      }
      const order = hidden.filter(p => !(p.id in pick)).map(p => ({ p, k: rng() })).sort((a, b) => a.k - b.k).map(x => x.p);
      for (const p of order) {
        const t = draw(p, belief.pieces[p.id].cands);
        if (!t) { ok = false; break; }
        pick[p.id] = t; rem[t]--;
      }
      if (!ok || !keeps(pick)) continue;
      return worldFromView(view, pick, rng);
    }
    return null;
  }

  /* ---------- The gates ---------- */
  /* Whether the profile's search runs on this move (docs/AI.md 2.2): 'all'; 'attacks' when any of the one-ply top three
   * is an attack; 'volume' when a piece of theirs that may move stands within three squares of a piece of mine they
   * cannot rule out as my Volume (public facts only: the think time shows); 'endgame' when fewer than 15 turns are left or at most 10 movers stand in all. */
  function gateOpen(view, scored, belief, when) {
    if (!when || !when.length) return false;
    if (when.indexOf('all') >= 0) return true;
    const me = view.side, opp = Engine.opponent(me);
    const top = scored.slice(0, SEARCH.top);
    if (when.indexOf('attacks') >= 0 && top.some(x => x.m.attack)) return true;
    if (when.indexOf('volume') >= 0) {
      // Read from public facts only, never from where their Volume really stands: how long they think shows on the
      // screen (the reply's delay, the hourglass), so a gate that read the real Volume would tell its square by the
      // clock. The squares are every piece of theirs that the other side's honest marks (AI.playerKnows) leave as
      // possibly the Volume; the movers are by their own marks of the other side, which that side can make as well.
      // It opens when the chance, as they see it, that a mover of theirs stands near the Volume reaches SEARCH.volMass.
      const pk = AI.playerKnows(view);
      const pVol = p => p.revealed && p.type ? (p.type === 'banner' ? 1 : 0) : ((pk.pieces[p.id] && pk.pieces[p.id].probs && pk.pieces[p.id].probs.banner) || 0);
      const cand = view.pieces.filter(p => p.owner === me && p.alive).map(p => ({ p, w: pVol(p) })).filter(x => x.w > 0);
      const near = new Set();
      if (cand.length) for (const q of view.pieces) {
        if (q.owner !== opp || !q.alive) continue;
        const d = q.revealed && q.type ? { [q.type]: 1 } : ((belief.pieces[q.id] && belief.pieces[q.id].probs) || {});
        let m = 0; for (const t in d) if (INFO[t] && INFO[t].mover) m += d[t];
        if (!(m > 0)) continue;
        for (const x of cand) if (Math.abs(q.r - x.p.r) + Math.abs(q.c - x.p.c) <= SEARCH.volNear) near.add(x);
      }
      let mass = 0; for (const x of near) mass += x.w;
      if (mass >= SEARCH.volMass) return true;
    }
    if (when.indexOf('endgame') >= 0) {
      if (AI.moversLeft(view, me) + AI.moversLeft(view, opp) <= SEARCH.endMovers) return true;
    }
    return false;
  }

  const keyOf = m => JSON.stringify([
    m.pass, m.pieceId, m.r, m.c, m.attack, m.layTrap, m.vault, m.burrow, m.tunnel, m.diagonal, m.pile,
  ]);

  /* ---------- The job ----------
   * job(view, profile, opts): opts.rng (the horrors' own stream for this decision, Run.aiRng), opts.plan (their own
   * g.aiPlan), opts.memo (Lullaby squares their views showed), opts.guardMs (default the profile's; Infinity in Node),
   * opts.now (a clock, for tests), opts.scale (multiplies the playout count; 0 plays the one-ply move).
   * The one-ply choice is drawn first, exactly as AI.chooseMove would draw it alone, so a move the search does not run
   * for is the same move it always was. Returns { step(ms) -> done, done, best(), result() }. */
  function job(view, profile, opts) {
    opts = opts || {};
    // The profile as this fight plays it (its combat additions where the fight plays the combat rules: C.AI_SKILL 1-3).
    profile = AI.profileFor ? AI.profileFor(view, profile) : profile;
    const rng = opts.rng || Math.random, now = opts.now || clockNow;
    const me = view.side;
    const why = {};
    const one = AI.chooseMove(view, { rng, profile, why, plan: opts.plan || null, memo: opts.memo || null });
    const S = profile && profile.search;
    const scale = opts.scale == null ? 1 : opts.scale;
    const R = { move: one, why, searched: false, cut: false, worlds: 0, playouts: 0, cands: 0, ms: 0, plies: 0 };
    const J = { done: true, view, step: () => true, best: () => R.move, result: () => R, run: () => R };
    if (!one || why.why === 'capture' || !S || !(S.playouts > 0) || !(scale > 0)) return J;

    // The one-ply scores without the jitter, the gate and the candidates.
    const scored = AI.scoreMoves(view, { profile, plan: opts.plan || null, memo: opts.memo || null, noise: false }).sort((a, b) => b.s - a.s);
    const belief = AI.weighBeliefs(view, AI.beliefs(view), profile, opts.memo || null);
    if (!gateOpen(view, scored, belief, S.when)) return J;
    const ok = scored.filter(x => !(x.info && x.info.filtered));
    const cands = [], seen = new Set();
    const add = x => { if (x && !seen.has(keyOf(x.m))) { seen.add(keyOf(x.m)); cands.push(x); } };
    for (const x of ok.slice(0, S.width || 4)) add(x);
    // Forced entries: the best quiet move, the best move for the Volume's guard, and the one-ply choice itself, so a
    // moth's attack must beat standing still inside the worlds.
    add(ok.find(x => !x.m.attack));
    let g = null; for (const x of ok) if (x.info && x.info.guard > 0 && (!g || x.info.guard > g.info.guard)) g = x;
    add(g);
    add(scored.find(x => keyOf(x.m) === keyOf(one)));
    if (cands.length < 2) return J;

    // The search's own stream, drawn from the horrors' stream after the one-ply choice.
    const srng = Engine.makeRng(Engine.hashOf((rng() * 4294967295) >>> 0, 'search', view.turnCount || 0));
    // At least the fewest worlds for every candidate (with halving, the first round's).
    const budget = Math.max(Math.round(S.playouts * scale), (S.halving ? SEARCH.batch : S.minWorlds || 2) * cands.length);
    const plies = S.plies || 4, guardMs = opts.guardMs != null ? opts.guardMs : S.guardMs || Infinity;
    // Combat rules (coord): with two actions a turn, a playout also ends once their reply turn is over (the turn back to
    // the horrors after a ply of theirs), as a classic playout ends on a reply of theirs: the turn's second decision
    // looks through their whole reply, not into the horrors' next turn. Off: the count of plies alone, as always.
    const coordMe = !!(view.mods && view.mods[me] && view.mods[me].coord);
    // The playouts' profile: the same layers at the playouts' own temperature, no jitter.
    const play = Object.assign({}, profile, { temp: S.playTemp != null ? S.playTemp : 0.25, noise: 0, search: null });
    const plan = opts.plan || null;

    const worlds = [];   // { w, seed } or null where none could be drawn
    const worldAt = k => {
      while (worlds.length <= k) {
        const w = sampleWorld(view, belief, srng);
        worlds.push(w ? { w, seed: (srng() * 4294967295) >>> 0 } : null);
      }
      return worlds[k];
    };
    const sum = new Float64Array(cands.length), n = new Int32Array(cands.length);
    let alive = cands.map((_, i) => i);
    // The schedule: rounds of worlds for the survivors. Without halving, one round of every world for every candidate.
    const perRound = S.halving ? SEARCH.batch : Math.max(S.minWorlds || 2, Math.floor(budget / cands.length));
    let queue = [], nextWorld = 0, spent = 0, failed = 0, rounds = 0;
    // A round gives every survivor the same next worlds (common random numbers), and never runs past the budget but
    // for the first world of a round.
    function planRound() {
      if (spent >= budget || failed > 4 * budget || (!S.halving && rounds > 0)) return false;
      queue = [];
      for (let k = nextWorld; k < nextWorld + perRound; k++) {
        if (queue.length && spent + queue.length + alive.length > budget) break;
        for (const i of alive) queue.push({ i, k });
      }
      nextWorld += perRound; rounds++;
      return queue.length > 0;
    }
    function endRound() {
      if (!S.halving || alive.length <= SEARCH.keep || alive.some(i => !n[i])) return;
      const mean = i => (n[i] ? sum[i] / n[i] : -Infinity);
      alive = alive.slice().sort((a, b) => mean(b) - mean(a) || a - b).slice(0, Math.max(SEARCH.keep, Math.ceil(alive.length / 2)));
    }
    planRound();
    let cur = null, worked = 0, done = false;
    const paired = [];
    function record(i, value) {
      spent++;
      paired.push({ i, value });
      if (paired.length !== alive.length) return;
      for (const item of paired) {
        sum[item.i] += item.value;
        n[item.i]++;
      }
      paired.length = 0;
    }
    // Start at most one candidate per unit so an unsampleable position still yields to the time guard.
    function unit() {
      if (!cur) {
        if (!queue.length) {
          endRound();
          if (!planRound()) finish(false);
          return;
        }
        const u = queue.shift();
        const W = worldAt(u.k);
        if (!W) { failed++; return; }
        const s = clone(W.w), r = Engine.makeRng(W.seed);
        try { Engine.applyMove(s, cands[u.i].m); }
        catch (e) { record(u.i, SEARCH.illegal); return; }
        cur = { i: u.i, s, r, ply: 0 };
      }
      const s = cur.s;
      if (cur.ply < plies && s.phase === 'battle' && !(coordMe && cur.replied && s.turn === me)) {
        const side = s.turn;
        if (side !== me) cur.replied = true;   // Combat rules (coord)
        // Combat rules (docs/COMBAT.md): a side holding Coordinated turns or Exploitation ends its turn, or declines a
        // follow-up, where the horrors would (AI.skipAction); never asked without one of them. The scores it made
        // (noise off, as the playouts' own) serve the move chosen after, on the same view.
        let v = null, pre = null;
        if (s.mods && s.mods[side] && (s.mods[side].coord || s.mods[side].exploit) && AI.skipAction) {
          const keep = {};
          v = Engine.viewFor(s, side);
          const sk = AI.skipAction(v, { profile: play, plan: side === me ? plan : null, keep });
          if (sk) { v = null; if (Engine.useAction(s, side, sk.id, sk.target)) { R.plies++; cur.ply++; return; } }
          else pre = keep.scored || null;
        }
        const mv = AI.chooseMove(v || Engine.viewFor(s, side), { rng: cur.r, profile: play, noise: false, plan: side === me ? plan : null, scored: pre });
        R.plies++;
        if (mv) { try { Engine.applyMove(s, mv); cur.ply++; return; } catch (e) { /* a move the world refuses ends the playout */ } }
      }
      record(cur.i, AI.evaluate(s, me));
      cur = null;
    }
    function finish(cut) {
      done = J.done = true;
      R.cut = cut; R.cands = cands.length; R.playouts = spent; R.worlds = worlds.filter(Boolean).length; R.ms = worked;
      R.compared = spent - paired.length;
      const pool = alive.filter(i => n[i] > 0);
      if (!pool.length || (cut && pool.some(i => n[i] < SEARCH.minCut))) return;   // the one-ply move stands
      const val = i => sum[i] / n[i] + SEARCH.oneply * cands[i].s;
      const vals = pool.map(val), best = Math.max(...vals), T = (profile.temp || 0) * SEARCH.tempK;
      let pickI = pool[vals.indexOf(best)];
      if (T > 0) {
        let tot = 0; const ws = vals.map(v => { const x = Math.exp((v - best) / T); tot += x; return x; });
        let roll = srng() * tot;
        for (let j = 0; j < pool.length; j++) { roll -= ws[j]; if (roll <= 0) { pickI = pool[j]; break; } }
      }
      R.searched = true;
      R.move = cands[pickI].m;
      R.value = val(pickI);
      R.oneply = keyOf(R.move) === keyOf(one);
      const info = cands[pickI].info;
      for (const k of Object.keys(why)) if (!/^(phase|endgame|lead|T)$/.test(k)) delete why[k];
      if (info) Object.assign(why, info);
    }
    J.done = false;
    J.step = function (ms) {
      if (done) return true;
      const t0 = now(), lim = ms == null ? Infinity : ms;
      do {
        unit();
        if (!done && worked + (now() - t0) > guardMs) { worked += now() - t0; finish(true); return true; }
      } while (!done && now() - t0 < lim);
      worked += now() - t0;
      if (done) R.ms = worked;
      return done;
    };
    J.run = function () { while (!J.step(Infinity)); return R; };
    return J;
  }

  /* The search's move for a view, at once (Node, the tests, the bots). */
  function searchMove(view, profile, opts) {
    const J = job(view, profile, opts);
    while (!J.step(Infinity));
    return J.result();
  }

  return { SEARCH, job, searchMove, sampleWorld, worldFromView, dealPiles, gateOpen };
});
