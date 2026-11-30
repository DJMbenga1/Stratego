/* Face Down: enemy AI.
 * The AI never sees the real state. It gets a view (opponent types hidden
 * unless revealed), builds beliefs with the same deduction layer the player
 * uses, and scores each legal move by expected value. It is a one-ply
 * player with risk estimates, plus some randomness so it isn't predictable.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const Engine = isNode ? require('./engine.js') : root.FD.Engine;
  const Deduce = isNode ? require('./deduce.js') : root.FD.Deduce;
  const api = factory(Engine, Deduce);
  if (isNode) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { AI: api });
})(typeof self !== 'undefined' ? self : this, function (Engine, Deduce) {
  'use strict';
  const { INFO, combat } = Engine;

  /* ---------- Deployment ---------- */

  function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }

  /* Columns a Runner can charge down: no lake between the two deployment zones. */
  function laneColumns(s) {
    const lanes = [];
    for (let c = 0; c < s.cols; c++) {
      let open = true;
      for (let r = s.deployRows; r < s.rows - s.deployRows; r++) if (Engine.isLake(s, r, c)) open = false;
      if (open) lanes.push(c);
    }
    return lanes;
  }

  /* A plausible random layout: Banner on the back row with a piece in front of it,
   * Mines usually beside or in front of the Banner, every open lane covered in the
   * front row (Runners lean there), Sappers lean to the back, the rest anywhere. */
  function chooseSetup(s, side, rng) {
    rng = rng || Math.random;
    const back = Engine.backRow(s, side), front = Engine.frontRow(s, side);
    const fwd = side === 'player' ? -1 : 1;
    const free = [];
    const [a, b] = Engine.zoneRows(s, side);
    for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) if (Engine.inZone(s, side, r, c)) free.push({ r, c });
    const isFree = (r, c) => free.some(f => f.r === r && f.c === c);
    const take = sq => { free.splice(free.findIndex(f => f.r === sq.r && f.c === sq.c), 1); return sq; };
    const layout = [];
    const put = (type, sq) => { take(sq); layout.push({ type, r: sq.r, c: sq.c }); };

    // Banner: back row, slight preference away from the very edge.
    const backSquares = free.filter(f => f.r === back);
    const inner = backSquares.filter(f => f.c > 0 && f.c < s.cols - 1);
    const banner = pick(rng() < 0.75 && inner.length ? inner : backSquares, rng);
    put('banner', banner);

    for (let i = 0; i < (s.army.mine || 0); i++) {
      const guard = free.filter(f =>
        (f.r === banner.r + fwd && f.c === banner.c) ||
        (f.r === banner.r && Math.abs(f.c - banner.c) === 1));
      const anywhere = free.filter(f => f.r !== front || rng() < 0.3);
      put('mine', rng() < 0.75 && guard.length ? pick(guard, rng) : pick(anywhere.length ? anywhere : free, rng));
    }

    // Everyone else, shuffled.
    const pool = [];
    for (const t of ['runner', 'sapper', 'warlord', 'captain', 'assassin']) for (let i = 0; i < (s.army[t] || 0); i++) pool.push(t);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const draw = prefer => {
      const k = prefer && rng() < 0.6 ? pool.indexOf(prefer) : -1;
      return pool.splice(k >= 0 ? k : 0, 1)[0];
    };

    // Squares that must be filled: in front of the Banner, and the front of every open lane.
    const must = [];
    if (isFree(banner.r + fwd, banner.c)) must.push({ r: banner.r + fwd, c: banner.c });
    for (const c of laneColumns(s)) if (isFree(front, c) && !must.some(m => m.r === front && m.c === c)) must.push({ r: front, c });
    for (const sq of must) if (pool.length) put(draw(sq.r === front ? 'runner' : null), sq);

    while (pool.length) {
      const t = draw(null);
      const behind = free.filter(f => f.r !== front);
      put(t, t === 'sapper' && rng() < 0.6 && behind.length ? pick(behind, rng) : pick(free, rng));
    }
    return layout;
  }

  /* True if nothing stands directly in front of this side's Banner. */
  function bannerExposed(s, side) {
    const b = s.pieces.find(p => p.owner === side && p.alive && p.type === 'banner');
    if (!b) return false;
    const fwd = side === 'player' ? -1 : 1;
    return !Engine.pieceAt(s, b.r + fwd, b.c);
  }

  /* Open lanes whose front-row square is empty: a Runner can charge into the back rows there. */
  function openLanes(s, side) {
    const front = Engine.frontRow(s, side);
    return laneColumns(s).filter(c => !Engine.pieceAt(s, front, c));
  }

  /* ---------- Move choice ---------- */

  const AGGRESSION = { warlord: 0.10, captain: 0.12, sapper: 0.05, runner: 0.06, assassin: 0.02 };
  const HIDE_COST = { warlord: 1.4, captain: 0.6, sapper: 0.4, runner: 0.15, assassin: 1.0 };

  /* Value of a piece of `type` belonging to `owner`, given what is left on the board. */
  function makeValuer(view, belief) {
    const me = view.side;
    const aliveOf = (side, type) => view.pieces.some(p => p.owner === side && p.alive && p.type === type);
    // For opponent pieces we may not know where their Warlord is, but we know if it's dead.
    const oppDead = t => view.pieces.filter(p => p.owner !== me && !p.alive && p.type === t).length;
    const oppHasWarlord = (view.army.warlord || 0) - oppDead('warlord') > 0;
    const oppMinesLeft = (view.army.mine || 0) - oppDead('mine') > 0;
    const myWarlord = aliveOf(me, 'warlord');
    const myMines = aliveOf(me, 'mine');
    return function val(type, owner) {
      const mine = owner === me;
      switch (type) {
        case 'warlord': return 9;
        case 'captain': return 5;
        case 'sapper': return (mine ? oppMinesLeft : myMines) ? 3.6 : 2.5;
        case 'runner': return 1.6;
        case 'assassin': return (mine ? oppHasWarlord : myWarlord) ? 4 : 1;
        case 'mine': return 1.5;
        case 'banner': return 1000;
        default: return 0;
      }
    };
  }

  function entropy(dist) {
    let h = 0;
    for (const t in dist) if (dist[t] > 0) h -= dist[t] * Math.log2(dist[t]);
    return h;
  }

  function chooseMove(view, opts) {
    opts = opts || {};
    const rng = opts.rng || Math.random;
    const temperature = opts.temperature == null ? 0.3 : opts.temperature;
    const me = view.side;
    const moves = Engine.legalMoves(view, me);
    if (!moves.length) return null;

    const opp = view.pieces.filter(p => p.owner !== me);
    const belief = Deduce.deduce(opp, view.army);
    const val = makeValuer(view, belief);
    const oppAlive = opp.filter(p => p.alive);
    const dist = q => Deduce.distOf(belief, q);
    const myBanner = view.pieces.find(p => p.owner === me && p.alive && p.type === 'banner');

    // Expected loss if piece of type `pt` stands at (r,c) and the opponent attacks it.
    function threatAt(r, c, pt, revealed, ignoreId) {
      const v = val(pt, me);
      let t = 0;
      for (const q of oppAlive) {
        if (q.id === ignoreId) continue;
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        let reach = 0;
        if (d === 1) reach = 1;
        else if ((q.r === r || q.c === c) && clearLine(q.r, q.c, r, c)) reach = -1; // runner-only reach
        if (!reach) continue;
        const dq = dist(q);
        let p = 0;
        for (const ty in dq) {
          if (!INFO[ty].mover) continue;
          if (reach === -1 && ty !== 'runner') continue;
          const res = combat(ty, pt);
          if (res === 'attacker' || res === 'capture') p += dq[ty];
          else if (res === 'both') p += dq[ty] * 0.5;
        }
        t += p;
      }
      return Math.min(t, 1) * v * (revealed ? 0.85 : 0.45);
    }

    function clearLine(r1, c1, r2, c2) {
      const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
      let r = r1 + dr, c = c1 + dc;
      while (r !== r2 || c !== c2) {
        if (Engine.isLake(view, r, c) || Engine.pieceAt(view, r, c)) return false;
        r += dr; c += dc;
      }
      return true;
    }

    // Positional pull of a square for a piece: advance, hunt the banner, chase prey, defend home.
    function positional(r, c, p) {
      const prog = me === 'enemy' ? r : view.rows - 1 - r;
      let v = (AGGRESSION[p.type] || 0) * prog;
      for (const q of oppAlive) {
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        if (d === 0) continue;
        const w = 1 / (d + 0.5);
        const dq = dist(q);
        const o = Deduce.attackOdds(p.type, dq);
        v += (dq.banner || 0) * 2.2 * w;
        let prey = 0;
        for (const ty in dq) {
          const res = combat(p.type, ty);
          if (res === 'attacker' && ty !== 'banner') prey += dq[ty] * val(ty, q.owner);
        }
        v += prey * 0.25 * w;
        // Pieces that would beat us when attacking us: keep some distance.
        let danger = 0;
        for (const ty in dq) {
          if (!INFO[ty].mover) continue;
          const res = combat(ty, p.type);
          if (res === 'attacker') danger += dq[ty];
        }
        v -= danger * val(p.type, me) * 0.12 * w;
        if (myBanner) {
          const db = Math.abs(q.r - myBanner.r) + Math.abs(q.c - myBanner.c);
          if (db <= 3) v += (o.win - o.lose) * 1.2 * w * (4 - db) / 3;
        }
      }
      return v;
    }

    function score(m) {
      const p = view.pieces.find(x => x.id === m.pieceId);
      const pv = val(p.type, me);
      const here = threatAt(p.r, p.c, p.type, p.revealed, null);
      const back = p.lastFrom && p.lastFrom[0] === m.r && p.lastFrom[1] === m.c ? -0.35 : 0;
      const noise = (rng() - 0.5) * 0.3;

      if (!m.attack) {
        const there = threatAt(m.r, m.c, p.type, p.revealed || Math.abs(m.r - p.r) + Math.abs(m.c - p.c) > 1, null);
        return positional(m.r, m.c, p) - positional(p.r, p.c, p) + here - there + back + noise;
      }

      const q = view.pieces.find(x => x.id === m.attack);
      const dq = dist(q);
      let ev = 0, survive = 0;
      for (const ty in dq) {
        const pr = dq[ty];
        const res = combat(p.type, ty);
        if (res === 'capture') { ev += pr * 1000; survive += pr; }
        else if (res === 'attacker') { ev += pr * val(ty, q.owner); survive += pr; }
        else if (res === 'defender') ev -= pr * pv * 1.25;   // a little risk-averse
        else ev += pr * (val(ty, q.owner) - pv);
      }
      let s = ev;
      if (!q.revealed) s += entropy(dq) * 0.55 + (pv <= 2 ? 0.4 : 0);
      if (!p.revealed) s -= (HIDE_COST[p.type] || 0) * survive;
      if (myBanner) {
        const db = Math.abs(q.r - myBanner.r) + Math.abs(q.c - myBanner.c);
        if (db <= 2) s += 2.5 / db;
      }
      const there = threatAt(m.r, m.c, p.type, true, q.id);
      s += survive * (here - there + positional(m.r, m.c, p) - positional(p.r, p.c, p));
      return s + noise;
    }

    const scored = moves.map(m => ({ m, s: score(m) }));
    const best = Math.max(...scored.map(x => x.s));
    if (temperature <= 0) return scored.find(x => x.s === best).m;
    let total = 0;
    for (const x of scored) { x.w = Math.exp((x.s - best) / temperature); total += x.w; }
    let roll = rng() * total;
    for (const x of scored) { roll -= x.w; if (roll <= 0) return x.m; }
    return scored[scored.length - 1].m;
  }

  /* The AI's current beliefs about the other army (for the "enemy's view" overlay). */
  function beliefs(view) {
    return Deduce.deduce(view.pieces.filter(p => p.owner !== view.side), view.army);
  }

  return { chooseSetup, chooseMove, beliefs, bannerExposed, openLanes, laneColumns };
});
