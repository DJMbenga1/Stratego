/* None of Us May Wake: enemy AI.
 * The AI never sees the real state. It gets a view (opponent types hidden
 * unless revealed, disguises shown as their false type), builds beliefs with
 * the same deduction layer the player uses, and scores each legal move by
 * expected value. One-ply with risk estimates, plus some randomness.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const Engine = isNode ? require('/tmp/claude-0/-home-user/bf1afbb7-1a7a-57c8-89c7-96a526d66b46/scratchpad/base/js/engine.js') : root.FD.Engine;
  const Deduce = isNode ? require('/tmp/claude-0/-home-user/bf1afbb7-1a7a-57c8-89c7-96a526d66b46/scratchpad/base/js/deduce.js') : root.FD.Deduce;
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
   * them, first), every open lane covered in the front row, the rest anywhere. */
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
      const sq = (opts.wall || rng() < 0.75) && guard.length ? pick(guard, rng) : pick(anywhere.length ? anywhere : free, rng);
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
    return layout;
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

  // FAST5: the pencil marks memoized by what they read (the other side's public piece fields, facts, zones, army, the
  // public mods that bend them). Pure function of the view, so a hit is exact. Small LRU-ish cap.
  const BEL = new Map();
  const RESG = new Map();   // FAST6: per mods signature, the interned halves and their outcome tables (pure)
  const RCODE = ['attacker', 'defender', 'both', 'capture'], RIDX = { attacker: 0, defender: 1, both: 2, capture: 3 };
  function beliefKey(view) {
    const opp = Engine.opponent(view.side);
    let k = view.side + '|';
    for (const p of view.pieces) if (p.owner === opp) k += p.id + (p.alive ? 'a' : 'd') + (p.revealed ? 'r' + p.type + (p.seen || '') : 'h') + (p.moved ? 'm' : '') + (p.movedFar ? 'f' + p.far : '') + ',';
    k += JSON.stringify(view.facts) + JSON.stringify(view.zones) + JSON.stringify(view.armies[opp]);
    const m = view.mods[opp] || {};
    k += (m.falseColors ? 'F' : '') + JSON.stringify(Engine.farTypes(m));
    return k;
  }
  function beliefs(view) {
    const k = beliefKey(view);
    let b = BEL.get(k);
    if (!b) { b = Deduce.ofView(view); if (BEL.size > 5000) BEL.clear(); BEL.set(k, b); }
    return b;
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
        // A 3 clears traps; against the Wreckers’ False Light any face from the start may be one, so it is worth more.
        case 'sapper': return (left(other, 'mine') > 0 ? 3.6 : 2.5) + (owner === me && view.mods[other] && view.mods[other].falseColors ? 0.4 : 0);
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
    const val0 = makeValuer(view); const valMemo = {}; const val = (t, o) => { const k = o + t; let x = valMemo[k]; if (x === undefined) { x = val0(t, o); valMemo[k] = x; } return x; };
    const oppAlive = view.pieces.filter(p => p.owner === opp && p.alive);
    const distC = new Map(); const dist = q => { let d = distC.get(q.id); if (!d) { d = Deduce.distOf(belief, q); distC.set(q.id, d); } return d; };
    const myMods = view.mods[me];
    const myBanner = view.pieces.find(p => p.owner === me && p.alive && p.type === 'banner');
    // One fight, through the engine's own builder: att of type a on def of type d, either standing on another
    // square (attAt, defAt) and with one piece gone from the board (the target of the move being scored).
    // The options depend on the attacker's type only through the pack, and on the defender's not at all (a pack
    // wins ties only attacking), so they are kept per fight and per pack membership.
    // FAST: numeric keys (piece index, square index, pack bit) and the outcome itself memoized per type pair.
    const optCache = new Map();
    const idx = new Map(); view.pieces.forEach((q, i) => idx.set(q.id, i));
    const NP = view.pieces.length + 1, NS = view.rows * view.cols + 1;
    const TI = {}; TYPES.forEach((t, i) => { TI[t] = i; });
    const packOf = { player: (view.mods.player && view.mods.player.pack) || null, enemy: (view.mods.enemy && view.mods.enemy.pack) || null };
    const sq = at => (at ? at[0] * view.cols + at[1] + 1 : 0);
    // FAST2: an occupancy grid, and each side's half of the options (Engine's steadyOf without positional rules)
    // kept per piece, square, gone piece and pack bit. Used only when no positional rule (the Netmender’s Pincers) is held by either side.
    const POSR = Object.values(Engine.RULES).filter(r => r.positional);
    const posRules = POSR.some(r => (view.mods.player && view.mods.player[r.mod || r.id]) || (view.mods.enemy && view.mods.enemy[r.mod || r.id]));
    const grid = new Array(view.rows * view.cols).fill(null);
    for (const q of view.pieces) if (q.alive && grid[q.r * view.cols + q.c] == null) grid[q.r * view.cols + q.c] = q;
    const MODD = Engine.MOD_DEFAULTS;
    const modsSig = JSON.stringify(view.mods);
    let G = RESG.get(modsSig); if (!G) { if (RESG.size > 50) RESG.clear(); G = { intern: new Map(), res: new Map() }; RESG.set(modsSig, G); }
    const halfCache = new Map(), internIds = G.intern, resMemo = G.res;
    function half(p, type, at, attacking, gone) {
      const r = at ? at[0] : p.r, c = at ? at[1] : p.c;
      const m = (view.mods && view.mods[p.owner]) || MODD;
      const packed = attacking && m.pack && m.pack.indexOf(type || p.type) >= 0 ? 1 : 0;
      const key = (((idx.get(p.id) * NS + (r * view.cols + c)) * NP + (gone ? idx.get(gone) + 1 : 0)) * 2 + (attacking ? 1 : 0)) * 2 + packed;
      let h = halfCache.get(key);
      if (h) return h;
      const out = (p.quirks || []).slice(), why = [];
      if (out.indexOf('steady') >= 0) why.push('steady');
      let anyNear = false, rally = false, packNear = false;
      for (const [dr, dc] of Engine.DIRS) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= view.rows || cc >= view.cols) continue;
        const f = grid[rr * view.cols + cc];
        if (!f || f.id === p.id || f.id === gone || f.owner !== p.owner || !f.alive) continue;
        anyNear = true;
        if (f.quirks && f.quirks.length && f.quirks.indexOf('rally') >= 0) rally = true;
        if (packed && f.type && m.pack.indexOf(f.type) >= 0) packNear = true;
      }
      if (anyNear) {
        if (m.formation) { out.push('steady'); why.push('formation'); }
        if (rally) { out.push('steady'); why.push('rally'); }
        if (packNear) { out.push('steady'); why.push('pack'); }
      }
      const ck = p.owner + '|' + out.join(',') + '|' + why.join(',');
      let uid = internIds.get(ck); if (uid == null) { uid = internIds.size; internIds.set(ck, uid); }
      h = { quirks: out, steady: why, uid };
      halfCache.set(key, h);
      return h;
    }
    function fastOpts(att, def, a, d, attAt, defAt, gone) {
      const A = half(att, a, attAt, true, gone), D = half(def, d, defAt, false, gone);
      return { attMods: (view.mods && view.mods[att.owner]) || MODD, defMods: (view.mods && view.mods[def.owner]) || MODD,
        attQuirks: A.quirks, defQuirks: D.quirks, attSteady: A.steady, defSteady: D.steady };
    }
    const out = (att, def, a, d, attAt, defAt, gone) => posRules ? outSlow(att, def, a, d, attAt, defAt, gone) : outFast(att, def, a, d, attAt, defAt, gone);
    function outFast(att, def, a, d, attAt, defAt, gone) {
      const A = half(att, a, attAt, true, gone), D = half(def, d, defAt, false, gone);
      return RCODE[resC(A, D, TI[a], TI[d], att.owner, def.owner)];
    }
    const outSlow = (att, def, a, d, attAt, defAt, gone) => {
      const pk = packOf[att.owner]; const inp = pk && pk.indexOf(a) >= 0 ? 1 : 0;
      const key = ((((idx.get(att.id) * NP + idx.get(def.id)) * NS + sq(attAt)) * NS + sq(defAt)) * NP + (gone ? idx.get(gone) + 1 : 0)) * 2 + inp;
      let o = optCache.get(key);
      if (!o) { o = { opts: posRules ? Engine.fightOpts(view, att, def, { attType: a, defType: d, attAt, defAt, gone }) : fastOpts(att, def, a, d, attAt, defAt, gone), res: [] }; optCache.set(key, o); }
      const k2 = TI[a] * 16 + TI[d];
      let r = o.res[k2];
      if (r === undefined) { r = Engine.outcome(a, d, o.opts); o.res[k2] = r; }
      return r;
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
    const twoSteps = (q, r, c) => {
      if (!(dbl.all || dbl.ids.indexOf(q.id) >= 0)) return false;
      for (const [dr, dc] of Engine.DIRS) {
        const mr = q.r + dr, mc = q.c + dc;
        if (Math.abs(mr - r) + Math.abs(mc - c) === 1 && Engine.inBounds(view, mr, mc) && !Engine.isLake(view, mr, mc) && !Engine.pieceAt(view, mr, mc)) return true;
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
        if (d === 2 && twoSteps(q, r, c)) reach = 1;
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


    const qArr = new Map();
    function arrOf(q) {
      let A = qArr.get(q.id);
      if (!A) {
        const dq = dist(q), ts = [], ps = [], mv = [], vo = [];
        for (const ty in dq) { ts.push(TI[ty]); ps.push(dq[ty]); mv.push(INFO[ty].mover ? 1 : 0); vo.push(ty === 'banner' ? 0 : val(ty, opp)); }
        A = { ts, ps, mv, vo, n: ts.length, banner: dq.banner || 0, pk: packOf[q.owner] ? ts.map(t => packOf[q.owner].indexOf(TYPES[t]) >= 0) : null };
        qArr.set(q.id, A);
      }
      return A;
    }
    function positionalFast(r, c, p, goneId) {
      const prog = me === 'enemy' ? r : view.rows - 1 - r;
      let v = (AGGRESSION[p.type] || 0) * prog;
      const at = [r, c];
      const Ap = half(p, p.type, at, true, goneId), Dp = half(p, p.type, at, false, goneId);
      const myVal = val(p.type, me), pti = TI[p.type];
      for (const q of oppAlive) {
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        if (d === 0) continue;
        const w = 1 / (d + 0.5);
        const Q = arrOf(q);
        v += Q.banner * 2.2 * w;
        if (q.id === goneId) continue;
        let prey = 0, danger = 0, win = 0, lose = 0;
        const Dq = half(q, q.type, null, false, goneId);
        let Aq0 = null, Aq1 = null;
        for (let i = 0; i < Q.n; i++) {
          const ti = Q.ts[i], pr = Q.ps[i];
          const res = resC(Ap, Dq, pti, ti, p.owner, q.owner);
          if (res === 0) { prey += pr * Q.vo[i]; win += pr; }
          else if (res === 3) win += pr;
          else if (res === 1) lose += pr;
          if (Q.mv[i]) {
            const Aq = Q.pk && Q.pk[i] ? (Aq1 || (Aq1 = half(q, TYPES[ti], null, true, goneId))) : (Aq0 || (Aq0 = half(q, TYPES[ti], null, true, goneId)));
            if (resC(Aq, Dp, ti, pti, q.owner, p.owner) === 0) danger += pr;
          }
        }
        v += prey * 0.25 * w;
        v -= danger * myVal * 0.12 * w;
        if (myBanner) {
          const db = Math.abs(q.r - myBanner.r) + Math.abs(q.c - myBanner.c);
          if (db <= 3) v += (win - lose) * 1.2 * w * (4 - db) / 3;
        }
      }
      return v;
    }
    function resC(A, D, ai, di, attOwner, defOwner) {
      const k = A.uid * 4096 + D.uid;
      let tab = resMemo.get(k);
      if (!tab) { tab = new Int8Array(256).fill(-1); resMemo.set(k, tab); }
      let r = tab[ai * 16 + di];
      if (r < 0) { r = RIDX[Engine.outcome(TYPES[ai], TYPES[di], { attMods: (view.mods && view.mods[attOwner]) || MODD, defMods: (view.mods && view.mods[defOwner]) || MODD, attQuirks: A.quirks, defQuirks: D.quirks, attSteady: A.steady, defSteady: D.steady })]; tab[ai * 16 + di] = r; }
      return r;
    }
    function resOf(A, D, a, d, attOwner, defOwner) { return RCODE[resC(A, D, TI[a], TI[d], attOwner, defOwner)]; }
    function positional(r, c, p, goneId) {
      if (!INFO[p.type].mover) return 0;
      if (!posRules) return positionalFast(r, c, p, goneId);
      const prog = me === 'enemy' ? r : view.rows - 1 - r;
      let v = (AGGRESSION[p.type] || 0) * prog;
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

    const hereCache = new Map();
    function hereOf(p) {
      let h = hereCache.get(p.id);
      if (!h) { h = { threat: threatAt(p.r, p.c, p, p.revealed, null), pos: positional(p.r, p.c, p) }; hereCache.set(p.id, h); }
      return h;
    }
    function score(m) {
      const p = view.pieces.find(x => x.id === m.pieceId);
      const pv = val(p.type, me);
      const noise = opts.noise === false ? 0 : (rng() - 0.5) * 0.3;
      const H = hereOf(p);
      const here = H.threat;
      const back = p.lastFrom && p.lastFrom[0] === m.r && p.lastFrom[1] === m.c ? -0.35 : 0;
      const far = Math.abs(m.r - p.r) + Math.abs(m.c - p.c) > 1;

      if (!m.attack) {
        const there = threatAt(m.r, m.c, p, p.revealed || (far && p.type === 'runner'), null);
        return positional(m.r, m.c, p) - H.pos + here - there + back + noise;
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
      s += survive * (here - there + positional(m.r, m.c, p, q.id) - H.pos);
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
    // opts.trade === false: the caller weighs trades itself (the playtest bot's search).
    const tr = opts.trade === false ? null : chooseTrade(view, opts);
    if (tr) return tr;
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
  function eyeWatched(view, side, r, c) {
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

  return { chooseSetup, chooseMove, chooseAction, chooseTrade, eyeWatched, threatOn, scoreMoves, beliefs, estimate, bannerExposed, openLanes, laneColumns };
});
