/* Browser/worker-side copy of hsearch.js (plain script: reads self.FD; evaluate and pieceValue are injected as
 * source text from players.js). HS.searchMove(view, opts) blocking; HS.searchSliced(view, opts, done) runs in
 * setTimeout chunks of opts.slice ms (main-thread fallback). */
(function (root) {
  const Engine = root.FD.Engine, AI = root.FD.AI, INFO = Engine.INFO;
  const clone = o => JSON.parse(JSON.stringify(o));
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function worldFromView(view, pick, rng) {
    const me = view.side, opp = Engine.opponent(me), om = view.mods[opp];
    const w = clone({
      presetId: null, cols: view.cols, rows: view.rows, deployRows: view.deployRows, maxTurns: view.maxTurns,
      lakeGrid: view.lakeGrid, armies: view.armies, mods: view.mods, twists: view.twists, eyes: view.eyes, tide: view.tide,
      wake: view.wake || null, awake: !!view.awake, awakeAtRoot: !!view.awake, awakeAt: view.awakeAt || 0, wokeTurn: view.wokeTurn || 0, falls: view.falls || { player: {}, enemy: {} },
      lastMoved: { player: null, enemy: null }, facts: { [me]: view.facts, [opp]: {} },
      rngState: ((rng() * 4294967295) >>> 0) || 1, phase: view.phase, turn: view.turn, turnCount: view.turnCount,
      moves: view.moves ? { player: view.moves.player, enemy: view.moves.enemy } : { player: 0, enemy: 0 }, tideTurned: !!(view.tide && view.turnCount >= view.tide), winner: null, reason: null, lastMove: null, history: [],
      uses: view.uses, extra: view.extra, movedThisTurn: view.movedThisTurn, memo: view.memo || { player: {}, enemy: {} },
      factWhy: { [me]: view.factWhy, [opp]: {} }, zones: { [me]: view.zones, [opp]: [] }, deployChoices: { player: [], enemy: [] },
      ruleRng: ((rng() * 4294967295) >>> 0) || 1, pieces: view.pieces,
    });
    for (const p of w.pieces) {
      if (p.owner !== opp) continue;
      if (p.id in pick) p.type = pick[p.id];
      if (!p.type) p.type = 'runner';
      p.mask = null; p.unit = null; p.kills = 0; p.lastFrom = null;
      p.withdraws = INFO[p.type].withdraw && !p.revealed ? INFO[p.type].withdraw + ((om && om.extraWithdraw) || 0) : 0;
      p.moveOnce = p.type === 'mine' && om && om.wardsMove ? 1 : 0;
    }
    return w;
  }
  function sampleWorld(view, belief, rng) {
    const opp = Engine.opponent(view.side);
    const hidden = view.pieces.filter(p => p.owner === opp && p.alive && !p.revealed);
    for (let attempt = 0; attempt < 30; attempt++) {
      const rem = Object.assign({}, belief.remaining), pick = {};
      const order = hidden.slice().sort(() => rng() - 0.5);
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
      if (ok) return worldFromView(view, pick, rng);
    }
    return null;
  }
  // A search as a resumable job: step() does one (world, candidate) playout; done when K worlds or past deadline.
  function job(view, opts) {
    const rng = opts.rng || Math.random, side = view.side;
    const scored = AI.scoreMoves(view, { noise: false }).sort((a, b) => b.s - a.s);
    const cands = scored.slice(0, opts.width || 8);
    const belief = AI.beliefs(view);
    const K = opts.samples || 8, depth = opts.depth || 6;
    const tot = new Float64Array(cands.length);
    let k = 0, i = 0, w = null, seed = 0, plays = 0;
    const J = { cands, tot, get k() { return k; }, get plays() { return plays; }, done: cands.length < 2,
      step() {
        if (J.done) return;
        if (!w) { w = sampleWorld(view, belief, rng); seed = (rng() * 4e9) >>> 0; i = 0; if (!w) { k++; if (k >= K) J.done = true; return; } }
        const s = clone(w), r = Engine.makeRng(seed);
        try {
          Engine.applyMove(s, cands[i].m);
          for (let ply = 0; ply < depth && s.phase === 'battle'; ply++) {
            const mv = AI.chooseMove(Engine.viewFor(s, s.turn), { rng: r, temperature: 0.25 });
            if (!mv) break;
            Engine.applyMove(s, mv);
          }
          tot[i] += (side === 'player' ? 1 : -1) * root.HS_EVAL(s, {});
        } catch (e) { tot[i] -= 999; }
        plays++;
        if (++i >= cands.length) { w = null; k++; if (k >= K) J.done = true; }
      },
      best() { if (!cands.length) return null; let b = 0; for (let x = 1; x < cands.length; x++) if (tot[x] > tot[b]) b = x; return cands[b].m; },
    };
    return J;
  }
  function searchMove(view, opts) {
    const t0 = now(), J = job(view, opts), dl = opts.deadline || Infinity, minK = opts.minSamples || 2;
    while (!J.done && !(J.k >= minK && now() - t0 > dl)) J.step();
    return { move: J.best(), k: J.k, plays: J.plays, ms: now() - t0 };
  }
  // Main-thread fallback: chunks of opts.slice ms (default 12) between setTimeout(0)s, so input and paint go on.
  function searchSliced(view, opts, done) {
    const t0 = now(), J = job(view, opts), dl = opts.deadline || Infinity, minK = opts.minSamples || 2, slice = opts.slice || 12;
    let longest = 0, chunks = 0;
    (function chunk() {
      const c0 = now(); chunks++;
      while (!J.done && now() - c0 < slice && !(J.k >= minK && now() - t0 > dl)) J.step();
      longest = Math.max(longest, now() - c0);
      if (J.done || (J.k >= minK && now() - t0 > dl)) return done({ move: J.best(), k: J.k, plays: J.plays, ms: now() - t0, longest, chunks });
      setTimeout(chunk, 0);
    })();
  }
  root.HS = { searchMove, searchSliced, job };
})(typeof self !== 'undefined' ? self : globalThis);
