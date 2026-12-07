/* FROZEN reference (docs/AI.md 7 test 1): js/ai.js exactly as it stood at commit f23b80c, before the AI pass. The
 * fast scorer must match it on every move with no profile. Do not edit. */
/* None of Us May Wake: enemy AI.
 * The AI never sees the real state. It gets a view (opponent types hidden
 * unless revealed, disguises shown as their false type), builds beliefs with
 * the same deduction layer the player uses, and scores each legal move by
 * expected value. One-ply with risk estimates, plus some randomness.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const Engine = isNode ? require('../../js/engine.js') : root.FD.Engine;
  const Deduce = isNode ? require('../../js/deduce.js') : root.FD.Deduce;
  const api = factory(Engine, Deduce);
  if (isNode) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { AI: api });
})(typeof self !== 'undefined' ? self : this, function (Engine, Deduce) {
  'use strict';
  const { INFO, TYPES } = Engine;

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

  /* A plausible random layout for s.armies[side]: Banner on the back row with a piece
   * in front of it, Mines usually beside or in front of the Banner (opts.wall: all of
   * them, first), every open lane covered in the front row, the rest anywhere.
   * opts.spreadTraps (the other side holds the Pilot’s Sounding Lead, which counts the traps in each row): a trap is set
   * beside the Banner half the time rather than three times in four. opts.avoid: squares [r, c] where no officer
   * (rank 4 or higher) stands at the start (the other side holds the Masonry Lens: the squares beside an Eye); an officer
   * dealt one trades places with a lesser mover elsewhere. Neither draws more dice when it changes nothing. */
  function chooseSetup(s, side, rng, opts) {
    rng = rng || Math.random;
    opts = opts || {};
    const army = s.armies[side];
    const back = Engine.backRow(s, side), front = Engine.frontRow(s, side);
    const fwd = side === 'player' ? -1 : 1;
    const free = [];
    const [a, b] = Engine.zoneRows(s, side);
    for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) if (Engine.inZone(s, side, r, c)) free.push({ r, c });
    if (Engine.armySize(army) > free.length) throw new Error('Army does not fit the deployment zone');
    const isFree = (r, c) => free.some(f => f.r === r && f.c === c);
    const take = sq => { free.splice(free.findIndex(f => f.r === sq.r && f.c === sq.c), 1); return sq; };
    const layout = [];
    const put = (type, sq) => { take(sq); layout.push({ type, r: sq.r, c: sq.c }); };

    const backSquares = free.filter(f => f.r === back);
    const inner = backSquares.filter(f => f.c > 0 && f.c < s.cols - 1);
    const banner = pick(rng() < 0.75 && inner.length ? inner : backSquares, rng);
    put('banner', banner);

    const guardOf = () => free.filter(f =>
      (f.r === banner.r + fwd && f.c === banner.c) || (f.r === banner.r && Math.abs(f.c - banner.c) === 1) ||
      (opts.wall && f.r === banner.r + fwd && Math.abs(f.c - banner.c) === 1));
    for (let i = 0; i < (army.mine || 0); i++) {
      const guard = guardOf();
      const anywhere = free.filter(f => f.r !== front || rng() < 0.3);
      const sq = (opts.wall || rng() < (opts.spreadTraps ? 0.5 : 0.75)) && guard.length ? pick(guard, rng) : pick(anywhere.length ? anywhere : free, rng);
      put('mine', sq);
    }

    const pool = [];
    for (const t of TYPES) if (t !== 'mine' && t !== 'banner') for (let i = 0; i < (army[t] || 0); i++) pool.push(t);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const draw = prefer => {
      const k = prefer && rng() < 0.6 ? pool.indexOf(prefer) : -1;
      return pool.splice(k >= 0 ? k : 0, 1)[0];
    };

    const must = [];
    if (isFree(banner.r + fwd, banner.c)) must.push({ r: banner.r + fwd, c: banner.c });
    for (const c of laneColumns(s)) if (isFree(front, c) && !must.some(m => m.r === front && m.c === c)) must.push({ r: front, c });
    for (const sq of must) if (pool.length) put(draw(sq.r === front ? 'runner' : null), sq);

    while (pool.length) {
      const t = draw(null);
      const behind = free.filter(f => f.r !== front);
      put(t, (t === 'sapper' || t === 'seer') && rng() < 0.6 && behind.length ? pick(behind, rng) : pick(free, rng));
    }
    const avoid = opts.avoid || [];
    if (avoid.length) {
      const on = it => avoid.some(([r, c]) => r === it.r && c === it.c);
      const officer = it => INFO[it.type].mover && INFO[it.type].rank >= 4;
      for (const it of layout) {
        if (!on(it) || !officer(it)) continue;
        const swaps = layout.filter(x => !on(x) && INFO[x.type].mover && !officer(x));
        if (!swaps.length) break;
        const x = pick(swaps, rng);
        [it.type, x.type] = [x.type, it.type];
      }
    }
    return layout;
  }
  /* The squares of `side`'s deployment rows beside an Eye in the Wall (for chooseSetup's avoid, when the other side
   * holds the Masonry Lens). Public: the Eyes are on the board. */
  function eyeAvoid(s, side) {
    const out = [];
    for (const [er, ec] of s.eyes || []) for (const [dr, dc] of Engine.DIRS) {
      const r = er + dr, c = ec + dc;
      if (Engine.inBounds(s, r, c) && Engine.inZone(s, side, r, c) && !out.some(q => q[0] === r && q[1] === c)) out.push([r, c]);
    }
    return out;
  }

  function bannerExposed(s, side) {
    const b = s.pieces.find(p => p.owner === side && p.alive && p.type === 'banner');
    if (!b) return false;
    const fwd = side === 'player' ? -1 : 1;
    return !Engine.pieceAt(s, b.r + fwd, b.c);
  }

  function openLanes(s, side) {
    const front = Engine.frontRow(s, side);
    return laneColumns(s).filter(c => !Engine.pieceAt(s, front, c));
  }

  /* ---------- Beliefs ---------- */

  function beliefs(view) {
    return Deduce.ofView(view);
  }

  /* From the view's side: probability that the attacker beats the defender. One of the two is the viewer's
   * own piece (type known), the other is guessed. The odds go through Engine.fightOpts, as the engine's do. */
  function estimate(view, attackerId, defenderId, belief) {
    belief = belief || beliefs(view);
    const att = view.pieces.find(p => p.id === attackerId), def = view.pieces.find(p => p.id === defenderId);
    const distA = att.owner === view.side ? { [att.type]: 1 } : Deduce.distOf(belief, att);
    const distD = def.owner === view.side ? { [def.type]: 1 } : Deduce.distOf(belief, def);
    let win = 0;
    for (const a in distA) for (const d in distD) {
      const r = Engine.outcome(a, d, Engine.fightOpts(view, att, def, { attType: a, defType: d }));
      if (r === 'attacker' || r === 'capture') win += distA[a] * distD[d];
    }
    return win;
  }

  /* ---------- Move choice ---------- */

  const AGGRESSION = { warlord: 0.10, captain: 0.12, colonel: 0.11, major: 0.10, sapper: 0.05, runner: 0.06, seer: 0.03, assassin: 0.02, martyr: 0.07 };
  const HIDE_COST = { warlord: 1.4, captain: 0.7, colonel: 0.55, major: 0.45, sapper: 0.4, runner: 0.15, seer: 0.3, assassin: 1.0, martyr: 0.5 };

  function makeValuer(view) {
    const me = view.side, opp = Engine.opponent(me);
    const dead = (side, t) => view.pieces.filter(p => p.owner === side && !p.alive && p.type === t).length;
    const left = (side, t) => (view.armies[side][t] || 0) - dead(side, t);
    return function val(type, owner) {
      const other = owner === me ? opp : me;
      switch (type) {
        case 'warlord': return 11;
        case 'captain': return 7;
        case 'colonel': return 5;
        case 'major': return 4;
        // A 3 clears traps; against the Wreckers’ False Light any face from the start may be one, and against a Salt Circle still
        // standing it alone takes the other side's Volume on the first attack, so it is worth more (docs/ROGUELIKE.md 7).
        case 'sapper': return (left(other, 'mine') > 0 ? 3.6 : 2.5) + (owner === me && view.mods[other] && view.mods[other].falseColors ? 0.4 : 0)
          + (owner === me && view.mods[other] && view.mods[other].saltCircle && Engine.usesLeft(view, other, 'saltCircle') > 0 ? 0.4 : 0);
        case 'runner': return 1.6;
        case 'seer': return 2.2;
        case 'assassin': return left(other, 'warlord') > 0 ? 4 : 1;
        case 'martyr': return 2;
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

  /* Every legal move with the AI's one-ply score (higher is better for view.side).
   * opts.noise === false scores without the random jitter. */
  function scoreMoves(view, opts) {
    opts = opts || {};
    const rng = opts.rng || Math.random;
    const temperature = opts.temperature == null ? 0.3 : opts.temperature;
    const me = view.side, opp = Engine.opponent(me);
    const moves = Engine.legalMoves(view, me);
    if (!moves.length) return [];

    const belief = beliefs(view);
    const val = makeValuer(view);
    const oppAlive = view.pieces.filter(p => p.owner === opp && p.alive);
    const dist = q => Deduce.distOf(belief, q);
    const myMods = view.mods[me];
    const myBanner = view.pieces.find(p => p.owner === me && p.alive && p.type === 'banner');
    // One fight, through the engine's own builder: att of type a on def of type d, either standing on another
    // square (attAt, defAt) and with one piece gone from the board (the target of the move being scored).
    // The options depend on the attacker's type only through the pack, and on the defender's not at all (a pack
    // wins ties only attacking), so they are kept per fight and per pack membership.
    const optCache = new Map();
    const inPack = (q, t) => { const m = view.mods[q.owner]; return m && m.pack && m.pack.indexOf(t) >= 0 ? 1 : 0; };
    const out = (att, def, a, d, attAt, defAt, gone) => {
      const key = att.id + '>' + def.id + '|' + (attAt || '') + '|' + (defAt || '') + '|' + (gone || '') + '|' + inPack(att, a);
      let o = optCache.get(key);
      if (!o) { o = Engine.fightOpts(view, att, def, { attType: a, defType: d, attAt, defAt, gone }); optCache.set(key, o); }
      return Engine.outcome(a, d, o);
    };

    function clearLine(r1, c1, r2, c2) {
      const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
      let r = r1 + dr, c = c1 + dc;
      while (r !== r2 || c !== c2) {
        if (Engine.isLake(view, r, c) || Engine.pieceAt(view, r, c)) return false;
        r += dr; c += dc;
      }
      return true;
    }

    // The opponent's pieces that may move twice in its next turn by public rules (the Hobnailed Boots with a Forward!
    // left; the Fallen Officer’s Sword’s avengers): from two squares off, by an empty square between, they step and strike.
    const dbl = Engine.doubleMovers ? Engine.doubleMovers(view, opp) : { all: false, ids: [] };
    // The Fallen Officer’s Sword chain (docs/STACKING.md 7.8) lets its avenger make dbl.times moves: from further off, it walks to an
    // empty square beside the target with the moves before its last, and strikes (a reach by steps, lakes and pieces
    // aside, from the view alone).
    const times = dbl.times || 2;
    const twoSteps = (q, r, c) => {
      if (!(dbl.all || dbl.ids.indexOf(q.id) >= 0)) return false;
      const d = Math.abs(q.r - r) + Math.abs(q.c - c);
      if (d > 2 && (dbl.all || d > times)) return false;
      for (const [dr, dc] of Engine.DIRS) {
        const mr = (d === 2 ? q.r : r) + dr, mc = (d === 2 ? q.c : c) + dc;
        const near = d === 2 ? Math.abs(mr - r) + Math.abs(mc - c) === 1 : Math.abs(mr - q.r) + Math.abs(mc - q.c) <= times - 1;
        if (near && Engine.inBounds(view, mr, mc) && !Engine.isLake(view, mr, mc) && !Engine.pieceAt(view, mr, mc)) return true;
      }
      return false;
    };
    // Expected loss if my piece p stands at (r,c) and the opponent attacks it.
    function threatAt(r, c, p, revealed, ignoreId) {
      const v = val(p.type, me);
      let t = 0;
      for (const q of oppAlive) {
        if (q.id === ignoreId) continue;
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        let reach = 0;
        if (d === 1) reach = 1;
        else if ((q.r === r || q.c === c) && clearLine(q.r, q.c, r, c)) reach = d;
        // A step and then the attack: every mover can, so it counts as one square's reach.
        if (d >= 2 && twoSteps(q, r, c)) reach = 1;
        if (!reach) continue;
        const dq = dist(q);
        let pr = 0;
        for (const ty in dq) {
          if (!INFO[ty].mover) continue;
          // Beyond one square: a runner, or a kind the other side's public rules let step that far (the pack's
          // dogs, Soft Shoes' 1s: Engine.stepReach).
          if (reach > 1 && Engine.stepReach(view.mods[opp], ty) < reach) continue;
          const res = out(q, p, ty, p.type, null, [r, c], ignoreId);
          if (res === 'attacker' || res === 'capture') pr += dq[ty];
          else if (res === 'both') pr += dq[ty] * 0.5;
        }
        t += pr;
      }
      return Math.min(t, 1) * v * (revealed ? 0.85 : 0.45);
    }

    // The Missing Courier’s Dispatch held by the other side (docs/ROGUELIKE.md 7): a runner of theirs that falls may show a hidden
    // piece within two squares of it, so a hidden officer of mine (rank 4 or higher) off my back row pays a little
    // for every piece of theirs within two squares that may be a runner: a quarter of what its cover is worth
    // (HIDE_COST), at most. Kill values are unchanged. (A first guess of 0.08 of the officer's whole worth kept the
    // horrors' officers so far back that the relic lost its holder fights: 3 of 10 won against 9 of 10 without it, on
    // the same seeds; at a quarter of the cover, 8 of 10. HANDOFF.md, roguelike pass 6.)
    // Each copy of the Missing Courier’s Dispatch is another sight from the same runner's word: the risk grows by a quarter a copy, to the whole.
    const dispatchOn = !!(view.mods[opp] && view.mods[opp].lastDispatch), myBack = Engine.backRow(view, me);
    const dispatchW = Math.min(1, 0.25 * Math.max(1, Engine.copies(view.mods[opp], 'lastDispatch')));
    function dispatchRisk(r, c, p) {
      if (!dispatchOn || p.revealed || !INFO[p.type].mover || INFO[p.type].rank < 4 || r === myBack) return 0;
      let pr = 0;
      for (const q of oppAlive) {
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        if (d >= 1 && d <= 2) pr += q.revealed ? (q.type === 'runner' ? 1 : 0) : (dist(q).runner || 0);
      }
      return Math.min(1, pr) * dispatchW * (HIDE_COST[p.type] || 0);
    }
    // The Masonry Lens held and switched on by the other side: a hidden piece of mine that steps beside an open Eye is
    // shown after the move. Once an Eye has closed it costs nothing (eyeWatched reads the open Eyes).
    const eyesOnMe = Engine.eyesTurner && Engine.eyesTurner(view) === opp;
    const eyeCost = (r, c, p) => (eyesOnMe && !p.revealed && eyeWatched(view, me, r, c) ? (HIDE_COST[p.type] || 0.3) + 0.2 : 0);

    function positional(r, c, p, goneId) {
      if (!INFO[p.type].mover) return 0;
      const prog = me === 'enemy' ? r : view.rows - 1 - r;
      let v = (AGGRESSION[p.type] || 0) * prog - dispatchRisk(r, c, p);
      for (const q of oppAlive) {
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        if (d === 0) continue;
        const w = 1 / (d + 0.5);
        const dq = dist(q);
        v += (dq.banner || 0) * 2.2 * w;
        let prey = 0, danger = 0, win = 0, lose = 0;
        if (q.id === goneId) continue;
        for (const ty in dq) {
          const res = out(p, q, p.type, ty, [r, c], null, goneId);
          if (res === 'attacker' && ty !== 'banner') prey += dq[ty] * val(ty, opp);
          if (res === 'attacker' || res === 'capture') win += dq[ty];
          if (res === 'defender') lose += dq[ty];
          if (INFO[ty].mover && out(q, p, ty, p.type, null, [r, c], goneId) === 'attacker') danger += dq[ty];
        }
        v += prey * 0.25 * w;
        v -= danger * val(p.type, me) * 0.12 * w;
        if (myBanner) {
          const db = Math.abs(q.r - myBanner.r) + Math.abs(q.c - myBanner.c);
          if (db <= 3) v += (win - lose) * 1.2 * w * (4 - db) / 3;
        }
      }
      return v;
    }

    function score(m) {
      const p = view.pieces.find(x => x.id === m.pieceId);
      const pv = val(p.type, me);
      const noise = opts.noise === false ? 0 : (rng() - 0.5) * 0.3;
      const here = threatAt(p.r, p.c, p, p.revealed, null);
      const back = p.lastFrom && p.lastFrom[0] === m.r && p.lastFrom[1] === m.c ? -0.35 : 0;
      const far = Math.abs(m.r - p.r) + Math.abs(m.c - p.c) > 1;

      if (!m.attack) {
        const there = threatAt(m.r, m.c, p, p.revealed || (far && p.type === 'runner'), null);
        return positional(m.r, m.c, p) - positional(p.r, p.c, p) + here - there + back + noise - eyeCost(m.r, m.c, p);
      }

      const q = view.pieces.find(x => x.id === m.attack);
      const dq = dist(q);
      // A piece that can still draw back loses nothing by an attack that goes wrong; it only shows itself. A rule
      // with no count draws back from a loss only, never from a trade (js/rules.js), so the two are asked apart.
      const safe = Engine.drawsBack(view, p, 'defender'), safeTie = Engine.drawsBack(view, p, 'both');
      let ev = 0, survive = 0;   // survive: the chance the attacker ends up standing on the target square
      for (const ty in dq) {
        const pr = dq[ty];
        const res = out(p, q, p.type, ty);
        if (res === 'capture') { ev += pr * 1000; survive += pr; }
        else if (res === 'attacker') { ev += pr * val(ty, opp); survive += pr; }
        else if (res === 'defender') { if (!safe) ev -= pr * pv * 1.25; }   // a withdrawal stays where it was
        else if (!safeTie) ev += pr * (val(ty, opp) - pv);
      }
      let s = ev;
      // What the attack would teach: a hidden piece's spread of kinds, and a face the marks doubt (the other side holds
      // the Wreckers’ False Light: a face from the start may be a trap) as much as a hidden one. A face the marks trust has none.
      const h = entropy(dq);
      if (!q.revealed || h > 0) s += h * 0.55 + (pv <= 2 ? 0.4 : 0);
      if (!p.revealed) s -= (HIDE_COST[p.type] || 0) * survive;
      if (myBanner) {
        const db = Math.abs(q.r - myBanner.r) + Math.abs(q.c - myBanner.c);
        if (db <= 2) s += 2.5 / db;
      }
      const there = threatAt(m.r, m.c, p, true, q.id);
      s += survive * (here - there + positional(m.r, m.c, p, q.id) - positional(p.r, p.c, p));
      return s + noise;
    }

    return moves.map(m => ({ m, s: score(m) }));
  }

  function chooseMove(view, opts) {
    opts = opts || {};
    const rng = opts.rng || Math.random;
    const temperature = opts.temperature == null ? 0.3 : opts.temperature;
    const scored = scoreMoves(view, opts);
    if (!scored.length) return null;
    const best = Math.max(...scored.map(x => x.s));
    if (temperature <= 0) return scored.find(x => x.s === best).m;
    let total = 0;
    for (const x of scored) { x.w = Math.exp((x.s - best) / temperature); total += x.w; }
    let roll = rng() * total;
    for (const x of scored) { roll -= x.w; if (roll <= 0) return x.m; }
    return scored[scored.length - 1].m;
  }

  /* A turn-using action instead of a move, from the view alone (Engine.ACTIONS), or null. Today only Prodding Rod:
   * prod the hidden piece beside a 3 that is likeliest to be a trap, when the 3 has nothing better to do than
   * gamble on it: the odds of a trap are real (a quarter or more), an attack on it would risk the 3, and the 3 is
   * already known or the chance of a trap is high (opts.minTrap, opts.minRisk and opts.minHidden set the three bars). Both the horrors (a master that carries it) and the playtest
   * bot use it, so neither reads anything the view does not hold. */
  function chooseAction(view, opts) {
    opts = opts || {};
    // Stand down (docs/STACKING.md 7.8): an extra move a stacked count armed is refused when no move under its lock
    // scores above standing still (opts.standDown false: the caller weighs it itself).
    const sd = opts.standDown === false ? null : chooseStandDown(view, opts);
    if (sd) return sd;
    // opts.trade === false: the caller weighs trades itself (the playtest bot's search).
    const tr = opts.trade === false ? null : chooseTrade(view, opts);
    if (tr) return tr;
    // The Missing Courier’s Dispatch (free) and the Pilot’s Sounding Lead (the turn), for a side that holds them (opts.dispatch, opts.survey
    // false: the caller weighs them itself).
    const di = opts.dispatch === false ? null : chooseDispatch(view, opts);
    if (di) return di;
    const su = opts.survey === false ? null : chooseSurvey(view, opts);
    if (su) return su;
    const fo = opts.fortify === false ? null : chooseFortify(view, opts);
    if (fo) return fo;
    const me = view.side, A = Engine.ACTIONS.prod;
    if (!A || !A.canUse(view, me)) return null;
    const ts = A.targets(view, me);
    if (!ts.length) return null;
    const belief = opts.belief || beliefs(view);
    let best = null, bv = 0;
    for (const t of ts) {
      const p = view.pieces.find(x => x.id === t.by), q = view.pieces.find(x => x.id === t.at);
      const dq = Deduce.distOf(belief, q), trap = dq.mine || 0;
      if (trap < (opts.minTrap != null ? opts.minTrap : 0.25)) continue;
      const odds = Deduce.attackOdds(p.type, dq, Engine.fightOpts(view, p, q));
      const risk = odds.lose + odds.tie;   // a 3 never loses to a trap: the risk is the rest of what it may be
      const v = trap * (0.5 + risk) - (p.revealed ? 0 : 0.2);
      if (risk >= (opts.minRisk != null ? opts.minRisk : 0.2) && v > bv && (p.revealed || trap >= (opts.minHidden != null ? opts.minHidden : 0.4))) { bv = v; best = t; }
    }
    return best ? { id: 'prod', target: best } : null;
  }

  /* Stand down, from the view alone: when an extra move that may be refused is armed and every move its lock allows
   * scores below standing still (0: the move scores are each what it changes). Returns { id, target } or null. */
  function chooseStandDown(view, opts) {
    const A = Engine.ACTIONS.standDown, me = view.side;
    if (!A || !A.canUse(view, me)) return null;
    const scored = scoreMoves(view, Object.assign({}, opts, { noise: false }));
    return scored.length && scored.some(x => x.s > 0) ? null : { id: 'standDown', target: null };
  }

  /* The Missing Courier’s Dispatch from the view alone: of the pieces the fallen runner's word may show, the one whose marks are most
   * spread (what the sight would teach), then the likeliest to be rank 4 or higher. Returns { id, target } or null. */
  function chooseDispatch(view, opts) {
    opts = opts || {};
    const me = view.side, A = Engine.ACTIONS.dispatch;
    if (!A || !A.canUse(view, me)) return null;
    const ts = A.targets(view, me);
    if (!ts.length) return null;
    const belief = opts.belief || beliefs(view);
    let best = null, bv = -1;
    for (const t of ts) {
      const q = view.pieces.find(x => x.id === t.at), dq = Deduce.distOf(belief, q);
      let hi = 0; for (const ty in dq) if (INFO[ty] && INFO[ty].mover && INFO[ty].rank >= 4) hi += dq[ty];
      const v = entropy(dq) + 0.5 * hi;
      if (v > bv) { bv = v; best = t; }
    }
    return best ? { id: 'dispatch', target: best } : null;
  }
  /* The Pilot’s Sounding Lead from the view alone: when the traps in the other side's two rows are still in doubt (the sum
   * over the hidden pieces there of p(1-p), p the chance of a trap, at least opts.minDoubt, 0.8), survey with a 3: a
   * revealed one first (it has nothing more to show), else the one farthest back. Returns { id, target } or null. */
  function chooseSurvey(view, opts) {
    opts = opts || {};
    const me = view.side, A = Engine.ACTIONS.survey;
    if (!A || !A.canUse(view, me)) return null;
    const ts = A.targets(view, me);
    if (!ts.length) return null;
    const opp = Engine.opponent(me), rows = [Engine.frontRow(view, opp), Engine.backRow(view, opp)];
    const belief = opts.belief || beliefs(view);
    let doubt = 0;
    for (const q of view.pieces) {
      if (q.owner !== opp || !q.alive || q.revealed || rows.indexOf(q.r) < 0) continue;
      const pm = Deduce.distOf(belief, q).mine || 0;
      doubt += pm * (1 - pm);
    }
    if (doubt < (opts.minDoubt != null ? opts.minDoubt : 0.8)) return null;
    const back = me === 'enemy' ? -1 : 1;
    const by = ts.map(id => view.pieces.find(p => p.id === id)).sort((a, b) => (b.revealed - a.revealed) || (b.r - a.r) * back || (a.id < b.id ? -1 : 1))[0];
    return { id: 'survey', target: by.id };
  }
  /* Engineer's Kit from the view alone. The ground is public and so are positions, so the side weighs each square its
   * 3s may change by how far it puts the other side's pieces from its own Volume (walking distance over open squares,
   * pieces aside: each piece that may move counts by its chance of being a mover, read from the marks), and how near
   * it brings its own movers to the other side's back row, where that Volume stands:
   *   gain = sum over their pieces of (their distance to my Volume after - before)
   *        + sum over my movers of (my distance to their back row before - after), each distance capped at 12,
   * plus 1 for closing a column a runner could charge down (a lane, AI.laneColumns) between the rows. A 3 that would
   * stand where a piece of theirs takes it next turn (threatOn) does not show itself. Used when the best gain reaches
   * opts.minGain (2). Returns { id: 'fortify', target } or null. */
  function walkDist(view, grid, from) {
    const d = new Array(grid.length).fill(99), q = [];
    for (const [r, c] of from) { const i = r * view.cols + c; if (grid[i] !== 1 && d[i] === 99) { d[i] = 0; q.push(i); } }
    for (let k = 0; k < q.length; k++) {
      const i = q[k], r = Math.floor(i / view.cols), c = i % view.cols;
      for (const [dr, dc] of Engine.DIRS) {
        const r2 = r + dr, c2 = c + dc;
        if (r2 < 0 || r2 >= view.rows || c2 < 0 || c2 >= view.cols) continue;
        const j = r2 * view.cols + c2;
        if (grid[j] !== 1 && d[j] === 99) { d[j] = d[i] + 1; q.push(j); }
      }
    }
    return d;
  }
  function chooseFortify(view, opts) {
    opts = opts || {};
    const me = view.side, opp = Engine.opponent(me), A = Engine.ACTIONS.fortify;
    if (!A || !A.canUse(view, me)) return null;
    const ts = A.targets(view, me);
    if (!ts.length) return null;
    const belief = opts.belief || beliefs(view);
    const vol = view.pieces.find(p => p.owner === me && p.alive && p.type === 'banner');
    const theirBack = [], br = Engine.backRow(view, opp);
    for (let c = 0; c < view.cols; c++) theirBack.push([br, c]);
    const theirs = view.pieces.filter(q => q.owner === opp && q.alive).map(q => {
      const dq = q.revealed && q.type && !(belief.pieces[q.id] && belief.pieces[q.id].doubted) ? { [q.type]: 1 } : Deduce.distOf(belief, q);
      let w = 0; for (const t in dq) if (INFO[t] && INFO[t].mover) w += dq[t];
      return { q, w };
    }).filter(x => x.w > 0);
    const mineMovers = view.pieces.filter(p => p.owner === me && p.alive && INFO[p.type] && INFO[p.type].mover);
    const cap = x => Math.min(12, x);
    const at = (d, p) => cap(d[p.r * view.cols + p.c]);
    const score = grid => {
      let v = 0;
      if (vol) { const d = walkDist(view, grid, [[vol.r, vol.c]]); for (const x of theirs) v += x.w * at(d, x.q); }
      const d2 = walkDist(view, grid, theirBack);
      for (const p of mineMovers) v -= at(d2, p);
      return v;
    };
    const base = score(view.lakeGrid), lanes = laneColumns(view);
    let best = null, bv = -Infinity;
    for (const t of ts) {
      const by = view.pieces.find(p => p.id === t.by);
      // A hidden 3 that would be shown where a horror can take it next turn keeps its cover.
      if (!by.revealed && threatOn(view, belief, by.type, by.r, by.c, null, false) >= 0.5) continue;
      const grid = view.lakeGrid.slice();
      grid[t.r * view.cols + t.c] = t.raise ? 1 : 0;
      let v = score(grid) - base;
      if (t.raise && lanes.indexOf(t.c) >= 0) v += 1;
      if (v > bv) { bv = v; best = t; }
    }
    return best && bv >= (opts.minGain != null ? opts.minGain : 2) ? { id: 'fortify', target: best } : null;
  }
  /* The choices a side makes at placement, from its view (the deploy actions, Engine.deployAction): The Runner’s Field Notes’
   * picks, the front-row pieces whose marks are most spread (all alike before the fight, so the nearest the middle
   * columns first, where the fighting comes), as many as its runners; and the Masonry Lens’ switch (opts.eyes: on unless
   * false). Returns [{ id, target }]. */
  function chooseDeploy(view, opts) {
    opts = opts || {};
    const me = view.side, out = [];
    const S = Engine.ACTIONS.scout;
    if (S && S.canUse(view, me)) {
      const belief = opts.belief || beliefs(view), mid = (view.cols - 1) / 2;
      const ts = S.targets(view, me).map(id => view.pieces.find(p => p.id === id))
        .map(q => ({ q, h: entropy(Deduce.distOf(belief, q)) }))
        .sort((a, b) => (b.h - a.h) || (Math.abs(a.q.c - mid) - Math.abs(b.q.c - mid)) || (a.q.c - b.q.c));
      for (const x of ts.slice(0, Engine.scoutRoom(view, me))) out.push({ id: 'scout', target: x.q.id });
    }
    const Ey = Engine.ACTIONS.eyes;
    if (Ey && Ey.canUse(view, me) && opts.eyes != null) out.push({ id: 'eyes', target: !!opts.eyes });
    return out;
  }

  /* The Informer’s Letters (and every trade through the Trade action) from the view alone: when a revealed piece of
   * the side's worth 4 or more stands where a piece of the other side's could take it next turn, it and an unmoved
   * hidden piece beside it go face down. Whether they trade: towards the square the other side threatens less (a
   * known piece stays where it is safer), with a feint now and then whatever (opts.rng, a third of the time) so that
   * the choice tells nothing. The threat is read from the marks (Deduce), never from hidden state: the chance that
   * a piece beside the square, or able to reach it in a line, beats the revealed piece (opts.near: one two squares
   * off counts at half). Returns { id, target } or null. Both the horrors (a master that carries it) and the
   * playtest bot use it (the bot with near, a lower bar and opts.late). */
  function threatOn(view, belief, type, r, c, ignore, near) {
    const me = view.side, opp = Engine.opponent(me);
    let t = 0;
    for (const q of view.pieces) {
      if (q.owner !== opp || !q.alive || q.id === ignore) continue;
      const d = Math.abs(q.r - r) + Math.abs(q.c - c);
      if (d === 0 || (d > 2 && q.r !== r && q.c !== c)) continue;
      // In a clear line: a runner (or a kind the other side's public rules let step that far) strikes from there.
      let line = q.r === r || q.c === c;
      if (line && d > 1) {
        const dr = Math.sign(r - q.r), dc = Math.sign(c - q.c);
        for (let rr = q.r + dr, cc = q.c + dc; rr !== r || cc !== c; rr += dr, cc += dc) if (Engine.isLake(view, rr, cc) || Engine.pieceAt(view, rr, cc)) { line = false; break; }
      }
      const dq = Deduce.distOf(belief, q);
      let pr = 0;
      for (const ty in dq) {
        if (!INFO[ty] || !INFO[ty].mover) continue;
        // Beside it, or a clear line it can run; near: two squares off, a step and then the attack, at half.
        const w = d === 1 || (line && Engine.stepReach(view.mods[opp], ty) >= d) ? 1 : near && d === 2 ? 0.5 : 0;
        if (!w) continue;
        const res = Engine.outcome(ty, type, Engine.fightOpts(view, q, Engine.pieceAt(view, r, c), { attType: ty, defType: type }));
        if (res === 'attacker') pr += w * dq[ty];
      }
      t = Math.max(t, pr);
    }
    return t;
  }
  // Does an open Eye watch square (r, c) for `side`'s pieces? (Eyes watch the player's side, from beside them, unless
  // the Hand Mirror shuts them: engine eyesLook.) Public: the Eyes and the mirror are in every view.
  // The Masonry Lens (roguelike pass 6): a side that has turned the Eyes has them watch its opponent instead, each Eye
  // until it has seen once (Engine.openEyes).
  function eyeWatched(view, side, r, c) {
    const t = Engine.eyesTurner ? Engine.eyesTurner(view) : null;
    // The Eyes never see the pieces of a side that holds the Hand Mirror, whoever turned them (docs/STACKING.md 7.7).
    if (t) return side === Engine.opponent(t) && !(view.mods[side] && view.mods[side].mirror) && Engine.openEyes(view).some(([er, ec]) => Math.abs(er - r) + Math.abs(ec - c) === 1);
    return side === 'player' && !(view.mods.player && view.mods.player.mirror) &&
      (view.eyes || []).some(([er, ec]) => Math.abs(er - r) + Math.abs(ec - c) === 1);
  }
  function chooseTrade(view, opts) {
    opts = opts || {};
    const me = view.side, A = Engine.ACTIONS.trade;
    if (!A || !A.canUse(view, me)) return null;
    const ts = A.targets(view, me);
    if (!ts.length) return null;
    const rng = opts.rng || Math.random;
    const belief = opts.belief || beliefs(view);
    const val = makeValuer(view);
    const opp = Engine.opponent(me);
    // How close the other side's nearest piece that can move (or may: a hidden one) stands to a square.
    const nearest = (r, c) => {
      let d = 99;
      for (const q of view.pieces) if (q.owner === opp && q.alive && (!q.revealed || (INFO[q.type] && INFO[q.type].mover))) d = Math.min(d, Math.abs(q.r - r) + Math.abs(q.c - c));
      return d;
    };
    // A square an open Eye watches (beside one, the player's side, no Hand Mirror): a hidden piece there is revealed
    // after the holder's next move, so a trade onto it only shows the partner, and the chance it readies swaps the
    // pair back the turn after. Never traded onto (either square of the pair ends face down).
    const watched = (r, c) => eyeWatched(view, me, r, c);
    let best = null, bv = 0;
    for (const t of ts) {
      if (t.swap === false) continue;
      // opts.only: the sources to weigh (the playtest bot weighs the counted ones in its own search).
      if (opts.only && opts.only.indexOf(t.src) < 0) continue;
      // Each source once a turn at most (docs/STACKING.md 3.7): a program's policy, not a rule. With many uses a free
      // trade could go back and forth all turn (the False-Bottomed Valise’s Volume and an unmoved partner) and change nothing.
      // A source with no count (the Thimblerigger’s Cups: one chance a revealed piece) is not counted against.
      if (opts.traded && opts.traded.indexOf(t.src) >= 0 && Engine.usesLeft(view, me, t.src) !== Infinity) continue;
      const a = view.pieces.find(x => x.id === t.a), b = view.pieces.find(x => x.id === t.b);
      if (!a || !b || watched(a.r, a.c) || watched(b.r, b.c)) continue;
      if (t.src === 'elasticDefense') {
        // The Volume moves away from a threat: when a piece of the other side stands within two squares of it, to
        // the partner square farthest from the other side (worth more than any piece, so it comes first).
        const here = nearest(a.r, a.c), there = nearest(b.r, b.c);
        if (here > (opts.volumeNear != null ? opts.volumeNear : 2) || there <= here) continue;
        const v = 50 + there - here;
        if (v > bv) { bv = v; best = { t, swap: true, feint: 0 }; }
        continue;
      }
      if (t.src === 'coveredPit') {
        // The trap slips aside whenever it can (the chance lapses with the turn): the cheapest partner takes the square
        // the other side knows held a trap, which it now doubts and must clear with a 3 or test again.
        const v = 1 + 1 / (1 + val(b.type, me));
        if (v > bv) { bv = v; best = { t, swap: true }; }
        continue;
      }
      if (!a.revealed) continue;
      // The Thimblerigger’s Cups: the chance lapses with the turn and costs nothing, so any revealed piece worth 2 or more is hidden;
      // The Informer’s Letters (once a fight) waits for a threat. Either way towards the square the other side threatens less.
      const shell = t.src === 'shellGame';
      if (val(a.type, me) < (shell ? 2 : opts.minWorth != null ? opts.minWorth : 4)) continue;
      const here = threatOn(view, belief, a.type, a.r, a.c, null, opts.near), there = threatOn(view, belief, a.type, b.r, b.c, null, opts.near);
      // opts.late (the bot): from that turn on, a revealed piece worth 5 or more is hidden even unthreatened.
      const late = opts.late != null && (view.turnCount || 0) >= opts.late && val(a.type, me) >= 5;
      if (!shell && here < (opts.minThreat != null ? opts.minThreat : 0.25) && !late) continue;
      const v = val(a.type, me) * Math.max(here, late || shell ? 0.05 : 0) + (shell ? 2 + 0.5 * (here - there) : 0);
      if (v > bv) { bv = v; best = { t, swap: shell ? there <= here : there < here }; }
    }
    if (!best) return null;
    const feint = best.feint != null ? best.feint : opts.feint != null ? opts.feint : 1 / 3;
    const swap = rng() < feint ? !best.swap : best.swap;
    // Where two sources offer the pair (the Informer’s Letters and the Thimblerigger’s Cups), the one with no count is used.
    const target = Engine.tradePick(view, me, best.t.a, best.t.b, swap);
    return target ? { id: 'trade', target } : null;
  }

  return { chooseSetup, eyeAvoid, chooseDeploy, chooseDispatch, chooseStandDown, chooseSurvey, chooseFortify, walkDist, chooseMove, chooseAction, chooseTrade, eyeWatched, threatOn, scoreMoves, beliefs, estimate, bannerExposed, openLanes, laneColumns };
});
