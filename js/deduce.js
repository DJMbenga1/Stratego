/* None of Us May Wake: deduction layer.
 * Given what one side can observe about the other army, work out exactly
 * which types each hidden piece could still be (the "pencil marks"), and
 * how likely each one is if every consistent arrangement is equally likely.
 *
 * Observable facts per piece: revealed (type known), moved (can't be static),
 * movedFar (must be a Runner). Composition of the army is always public.
 * Extra per-piece facts can be passed in `exclude` for future scouting tools.
 *
 * Both the player's UI and the enemy AI use this same function, so the AI
 * reasons from the same public information the player has.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const Engine = isNode ? require('./engine.js') : root.FD.Engine;
  const api = factory(Engine);
  if (isNode) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { Deduce: api });
})(typeof self !== 'undefined' ? self : this, function (Engine) {
  'use strict';
  const { TYPES, INFO } = Engine;

  const FACT = [1];
  function fact(n) { for (let i = FACT.length; i <= n; i++) FACT[i] = FACT[i - 1] * i; return FACT[n]; }

  /* pieces: the opponent's pieces as seen by the observer
   *   {id, alive, revealed, type (null unless revealed), moved, movedFar, seen}
   * army: that side's composition. facts: optional {pieceId: [types ruled out]} (what rules taught, s.facts).
   * opts.zones: optional [{ids, type, n, atLeast?}]: exactly n (atLeast: n or more) of those pieces are of type (s.zones; revealed and fallen
   * members already taken out by the engine, with n lowered for each that was of the type).
   * opts.farTypes: optional { type: span } (Engine.farTypes of that side's mods: Soft Shoes): a piece whose
   * longest move (far) is within a type's span may be that type as well as a runner.
   * opts.staticSteps: optional number (Engine.staticSteps of that side's mods: The Pedlar’s Barrow, the Gull Row Wards): a
   * piece that has moved that many times or fewer (p.steps, public) may still be a trap, since that side's traps
   * walk; any other moved piece is not. Infinity where the walking has no count. Read only from public mods.
   * opts.shownMay: optional [types] (the Wreckers’ False Light: ['mine']): a face known from the start (seen 'start') may hide one
   * of these as well as being what it shows, so it counts as a hidden piece that is its face or one of them. Read
   * only from the other side's public mods (ofView), never from a piece.
   * Returns { pieces: {id: {cands, probs}}, remaining, hiddenCount, consistent, relaxed, dropped }. */
  function deduce(pieces, army, facts, opts) {
    opts = opts || {};
    // Bluffs (a quick-footed non-Runner, a Mine that moved, a disguise) can make the evidence contradictory.
    // Then drop the weakest facts first and say so (docs/ROGUELIKE.md 7): movement first (a long move, then any
    // move), then the faces known from the start (a disguise looks like one), and only last what rules taught
    // (facts and zones), which are always true and so only fail on their own when something else was a bluff.
    const tries = [
      { far: true, moved: true, start: true, ex: true },
      { far: false, moved: true, start: true, ex: true },
      { far: false, moved: false, start: true, ex: true },
      { far: false, moved: false, start: false, ex: true },
      { far: false, moved: false, start: false, ex: false },
    ];
    // What an ordeal's gate showed ('ruled', docs/ORDEALS.md 4.4) goes with 'moved', and is named where there is any.
    const R = opts.ruled && Object.keys(opts.ruled).length ? ['ruled'] : [];
    const DROPPED = [[], ['far'], ['far', 'moved'].concat(R), ['far', 'moved'].concat(R, ['start']), ['far', 'moved'].concat(R, ['start', 'rules'])];
    let res;
    for (let i = 0; i < tries.length; i++) {
      res = solve(pieces, army, facts || {}, opts.zones || [], tries[i], opts.farTypes || {}, opts.shownMay || [], opts.staticSteps || 0, opts.ruled || null);
      if (res.consistent) { res.relaxed = i > 0; res.dropped = DROPPED[i]; return res; }
    }
    res.relaxed = true;
    res.dropped = DROPPED[DROPPED.length - 1];
    return res;
  }

  function solve(pieces, army, exclude, zones, use, farTypes, shownMay, staticSteps, ruled) {
    // A moved piece is a mover, unless its side's traps walk (staticSteps: a trap may have moved that many times).
    const stillOk = (p, t) => INFO[t].mover || (t === 'mine' && staticSteps > 0 && (p.steps || 0) <= staticSteps);
    // A long move marks a runner, or a kind a public rule lets step that far (Soft Shoes: a 1, up to two squares).
    // (-1: a kind that would fly but may not, a branded runner: docs/ORDEALS.md 3.6.)
    const farOk = (p, t) => (INFO[t].far && !(farTypes[t] < 0)) || (farTypes[t] > 0 && (p.far || 0) <= farTypes[t]);
    // A face known from the start (seen 'start') is dropped in the fourth try: the piece counts as hidden. Under
    // the Wreckers’ False Light (shownMay) it is doubted before that: a hidden piece that is its face or one of shownMay.
    const doubt = p => use.start && shownMay.length > 0 && p.alive && p.revealed && p.type && p.seen === 'start';
    const shown = p => p.revealed && p.type && !doubt(p) && (use.start || p.seen !== 'start' || !p.alive);
    const remaining = {};
    for (const t of TYPES) remaining[t] = army[t] || 0;
    for (const p of pieces) if (shown(p)) remaining[p.type] = Math.max(0, remaining[p.type] - 1);

    const hidden = pieces.filter(p => p.alive && !shown(p));
    const types = TYPES.filter(t => remaining[t] > 0);
    // Zones over this solve's hidden pieces: a member shown here (a face from the start) counts for its face.
    const byId = {};
    for (const p of pieces) byId[p.id] = p;
    const zs = use.ex ? zones.map(z => {
      let n = z.n;
      for (const id of z.ids) { const p = byId[id]; if (p && shown(p) && p.type === z.type) n--; }
      return { type: z.type, n, atLeast: !!z.atLeast, members: new Set(z.ids.filter(id => byId[id] && byId[id].alive && !shown(byId[id]))) };
    }).filter(z => !(z.atLeast && z.n <= 0)) : [];
    if (zs.some(z => z.n < 0 || z.n > z.members.size)) return { pieces: {}, remaining, hiddenCount: hidden.length, consistent: false };

    // Group hidden pieces by their allowed set: pieces in one class are interchangeable.
    const classes = [];
    const classOf = {};
    for (const p of hidden) {
      const ex = use.ex ? (exclude[p.id] || []) : [];
      // What an ordeal's gate showed (opts.ruled: the Frost's "moved while the 6s were frozen", a give-way's): movement
      // evidence, kept and dropped with the moves.
      const ru = use.moved && ruled ? (ruled[p.id] || []) : [];
      const face = doubt(p) ? [p.type].concat(shownMay) : null;
      const allowed = types.filter(t => (!face || face.indexOf(t) >= 0) &&
        (!use.moved || !p.moved || stillOk(p, t)) && (!use.far || !p.movedFar || farOk(p, t)) && ex.indexOf(t) < 0 && ru.indexOf(t) < 0);
      // Pieces of one class are interchangeable: the same allowed set and the same zones.
      const inZones = zs.map((z, i) => (z.members.has(p.id) ? i : -1)).filter(i => i >= 0);
      const key = allowed.join(',') + '|' + inZones.join(',');
      let k = classes.findIndex(c => c.key === key);
      if (k < 0) { k = classes.length; classes.push({ key, allowed, zones: inZones, ids: [], n: 0 }); }
      classes[k].ids.push(p.id); classes[k].n++;
      classOf[p.id] = k;
    }

    // Sum over every way to split each type's remaining count across classes.
    // Weight of a split = product over classes of n_c! / prod_t k_ct!  (number of arrangements).
    // Types are placed one at a time; what is left to place depends only on the type reached and each class's
    // remaining room, so that sum is kept (memo) and shared between the many ways of reaching the same point.
    // A zone concerns one type, so it is checked when that type is split: the zone's classes take exactly n.
    const C = classes.length;
    const zonesOf = types.map(t => zs.map((z, i) => (z.type === t ? i : -1)).filter(i => i >= 0));
    const memo = new Map();
    // rest(ti, caps) = { w: sum of prod 1/k! over completions, e: per class, per type index >= ti, sum of w * k }.
    function rest(ti, caps) {
      if (ti === types.length) return caps.every(x => x === 0) ? { w: 1, e: null } : { w: 0, e: null };
      const key = ti + ':' + caps.join(',');
      const hit = memo.get(key);
      if (hit) return hit;
      const t = types[ti];
      const cls = [];
      for (let c = 0; c < C; c++) if (classes[c].allowed.indexOf(t) >= 0) cls.push(c);
      const out = { w: 0, e: [] };
      for (let c = 0; c < C; c++) out.e.push(new Float64Array(types.length));
      const k = new Array(C).fill(0);
      const zl = zonesOf[ti];
      (function split(i, left, a) {
        if (i === cls.length) {
          if (left !== 0) return;
          for (const z of zl) {
            let n = 0;
            for (let c = 0; c < C; c++) if (classes[c].zones.indexOf(z) >= 0) n += k[c];
            if (zs[z].atLeast ? n < zs[z].n : n !== zs[z].n) return;
          }
          const next = caps.map((x, c) => x - k[c]);
          const child = rest(ti + 1, next);
          if (!child.w) return;
          out.w += a * child.w;
          for (let c = 0; c < C; c++) {
            if (k[c]) out.e[c][ti] += a * k[c] * child.w;
            if (child.e) for (let u = ti + 1; u < types.length; u++) out.e[c][u] += a * child.e[c][u];
          }
          return;
        }
        const c = cls[i];
        const max = Math.min(left, caps[c]);
        const min = i === cls.length - 1 ? left : 0;
        for (let x = min; x <= max; x++) { k[c] = x; split(i + 1, left - x, a / fact(x)); }
        k[c] = 0;
      })(0, remaining[t], 1);
      memo.set(key, out);
      return out;
    }
    const top = rest(0, classes.map(c => c.n));
    const mult = classes.reduce((w, c) => w * fact(c.n), 1);
    const W = top.w * mult;
    const E = classes.map((cl, c) => {
      const o = {};
      if (top.e) types.forEach((t, ti) => { if (top.e[c][ti]) o[t] = top.e[c][ti] * mult; });
      return o;
    });

    const consistent = W > 0;
    const out = {};
    for (const p of hidden) {
      const c = classOf[p.id];
      const probs = {};
      const cands = [];
      for (const t of classes[c].allowed) {
        const pr = consistent ? (E[c][t] || 0) / (W * classes[c].n) : 1 / classes[c].allowed.length;
        if (pr > 1e-9) { probs[t] = pr; cands.push(t); }
      }
      out[p.id] = doubt(p) ? { cands, probs, doubted: true } : { cands, probs };
    }
    for (const p of pieces) {
      if (shown(p) && p.alive) out[p.id] = { cands: [p.type], probs: { [p.type]: 1 }, known: true };
    }
    return { pieces: out, remaining, hiddenCount: hidden.length, consistent };
  }

  /* The pencil marks of `view.side` on the other side's pieces, from that view alone: its facts, zones and the
   * movement the other side's public rules allow (Engine.farTypes, Engine.staticSteps). Every caller that reads a view uses this. */
  function ofView(view, opts) {
    const opp = Engine.opponent(view.side);
    const pieces = view.pieces.filter(p => p.owner === opp);
    // A bought horror left this army but its kind is still in the count. A hidden slot off the board holds it,
    // so the pieces still on the board are not told what was bought.
    for (let i = 0; i < (view.sales || 0); i++) pieces.push({ id: '~sale' + i, owner: opp, alive: true, revealed: false, type: null, moved: false, movedFar: false, far: 0, steps: 0 });
    return deduce(pieces, view.armies[opp], view.facts,
      Object.assign({ zones: view.zones, farTypes: Engine.farTypes(view.mods[opp]), shownMay: shownMayOf(view.mods[opp]), staticSteps: Engine.staticSteps(view.mods[opp]), ruled: view.ruled || null }, opts || {}));
  }
  /* What a face known from the start may hide, by the other side's public rules (the Wreckers’ False Light: a trap). */
  function shownMayOf(mods) { return mods && mods.falseColors ? ['mine'] : []; }

  /* Probability distribution over an opponent piece's type. A face known from the start that the marks doubt (the Wreckers’
   * False Light) reads from the marks; any other face is what it shows. */
  function distOf(belief, piece) {
    const b = belief.pieces[piece.id];
    if (piece.revealed && piece.type && !(b && b.doubted)) return { [piece.type]: 1 };
    return b ? b.probs : {};
  }


  /* Attack odds for an attacker type against a distribution of defender types. */
  function attackOdds(attType, dist, opts) {
    // held: The First Stitch holds the fight up (nothing falls, nobody moves).
    const o = { win: 0, lose: 0, tie: 0, capture: 0, held: 0 };
    for (const t in dist) {
      const r = Engine.outcome(attType, t, opts);
      if (r === 'capture') { o.capture += dist[t]; o.win += dist[t]; }
      else if (r === 'attacker') o.win += dist[t];
      else if (r === 'defender') o.lose += dist[t];
      else if (r === 'held') o.held += dist[t];
      else o.tie += dist[t];
    }
    return o;
  }

  return { deduce, ofView, distOf, attackOdds, shownMayOf };
});
