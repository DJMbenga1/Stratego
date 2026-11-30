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
   *   {id, alive, revealed, type (null unless revealed), moved, movedFar}
   * army: that side's composition. exclude: optional {pieceId: [types ruled out]}.
   * Returns { pieces: {id: {cands, probs}}, remaining, hiddenCount, consistent, relaxed }. */
  function deduce(pieces, army, exclude) {
    // Bluffs (a quick-footed non-Runner, a Mine that moved) can make the evidence
    // contradictory. Then drop the weakest facts first and say so.
    const tries = [
      { far: true, moved: true, ex: true },
      { far: false, moved: true, ex: true },
      { far: false, moved: false, ex: true },
      { far: false, moved: false, ex: false },
    ];
    let res;
    for (let i = 0; i < tries.length; i++) {
      res = solve(pieces, army, exclude || {}, tries[i]);
      if (res.consistent) { res.relaxed = i > 0; return res; }
    }
    res.relaxed = true;
    return res;
  }

  function solve(pieces, army, exclude, use) {
    const remaining = {};
    for (const t of TYPES) remaining[t] = army[t] || 0;
    for (const p of pieces) if (p.revealed && p.type) remaining[p.type] = Math.max(0, remaining[p.type] - 1);

    const hidden = pieces.filter(p => p.alive && !p.revealed);
    const types = TYPES.filter(t => remaining[t] > 0);

    // Group hidden pieces by their allowed set: pieces in one class are interchangeable.
    const classes = [];
    const classOf = {};
    for (const p of hidden) {
      const ex = use.ex ? (exclude[p.id] || []) : [];
      const allowed = types.filter(t =>
        (!use.moved || !p.moved || INFO[t].mover) && (!use.far || !p.movedFar || INFO[t].far) && ex.indexOf(t) < 0);
      const key = allowed.join(',');
      let k = classes.findIndex(c => c.key === key);
      if (k < 0) { k = classes.length; classes.push({ key, allowed, ids: [], n: 0 }); }
      classes[k].ids.push(p.id); classes[k].n++;
      classOf[p.id] = k;
    }

    // Sum over every way to split each type's remaining count across classes.
    // Weight of a split = product over classes of n_c! / prod_t k_ct!  (number of arrangements).
    const C = classes.length;
    const caps = classes.map(c => c.n);
    const ks = classes.map(() => ({}));
    const E = classes.map(() => ({}));   // weighted sum of k_ct
    let W = 0;

    function placeType(ti, w) {
      if (ti === types.length) {
        if (caps.some(x => x !== 0)) return;
        W += w;
        for (let c = 0; c < C; c++) for (const t in ks[c]) E[c][t] = (E[c][t] || 0) + w * ks[c][t];
        return;
      }
      const t = types[ti];
      const cls = [];
      for (let c = 0; c < C; c++) if (classes[c].allowed.indexOf(t) >= 0) cls.push(c);
      split(t, cls, 0, remaining[t], w, ti);
    }
    function split(t, cls, i, left, w, ti) {
      if (i === cls.length) { if (left === 0) placeType(ti + 1, w); return; }
      const c = cls[i];
      const max = Math.min(left, caps[c]);
      const min = i === cls.length - 1 ? left : 0;
      for (let k = min; k <= max; k++) {
        caps[c] -= k; ks[c][t] = k;
        split(t, cls, i + 1, left - k, w / fact(k), ti);
        caps[c] += k; delete ks[c][t];
      }
    }
    placeType(0, classes.reduce((w, c) => w * fact(c.n), 1));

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
      out[p.id] = { cands, probs };
    }
    for (const p of pieces) {
      if (p.revealed && p.type && p.alive) out[p.id] = { cands: [p.type], probs: { [p.type]: 1 }, known: true };
    }
    return { pieces: out, remaining, hiddenCount: hidden.length, consistent };
  }

  /* Probability distribution over an opponent piece's type. */
  function distOf(belief, piece) {
    if (piece.revealed && piece.type) return { [piece.type]: 1 };
    const b = belief.pieces[piece.id];
    return b ? b.probs : {};
  }

  /* Attack odds for an attacker type against a distribution of defender types. */
  function attackOdds(attType, dist, opts) {
    const o = { win: 0, lose: 0, tie: 0, capture: 0 };
    for (const t in dist) {
      const r = Engine.outcome(attType, t, opts);
      if (r === 'capture') { o.capture += dist[t]; o.win += dist[t]; }
      else if (r === 'attacker') o.win += dist[t];
      else if (r === 'defender') o.lose += dist[t];
      else o.tie += dist[t];
    }
    return o;
  }

  return { deduce, distOf, attackOdds };
});
