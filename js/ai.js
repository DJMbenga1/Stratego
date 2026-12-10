/* None of Us May Wake: enemy AI.
 * The AI never sees the real state. It gets a view (opponent types hidden
 * unless revealed, disguises shown as their false type), builds beliefs with
 * the same deduction layer the player uses, and scores each legal move by
 * expected value. One-ply with risk estimates, plus some randomness.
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
  const { INFO, TYPES } = Engine;

  /* ---------- Deployment ---------- */

  function pick(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }

  /* Columns a Runner can charge down: no lake between the two deployment zones. */
  // fixed (the Shifting Shelves): only an Eye's water counts, the shelving may open as the fight goes.
  function laneColumns(s, fixed) {
    const lanes = [], eyes = fixed ? (s.eyes || []) : null;
    for (let c = 0; c < s.cols; c++) {
      let open = true;
      for (let r = s.deployRows; r < s.rows - s.deployRows; r++) if (Engine.isLake(s, r, c) && (!eyes || eyes.some(([er, ec]) => er === r && ec === c))) open = false;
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

    const guardOf = () => free.filter(f => !opts.clearFront || f.r !== front).filter(f =>
      (f.r === banner.r + fwd && f.c === banner.c) || (f.r === banner.r && Math.abs(f.c - banner.c) === 1) ||
      (opts.wall && f.r === banner.r + fwd && Math.abs(f.c - banner.c) === 1));
    for (let i = 0; i < (army.mine || 0); i++) {
      const guard = guardOf();
      const anywhere = free.filter(f => f.r !== front || (!opts.clearFront && rng() < 0.3));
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

  /* ---------- The Volume library (docs/AI.md 3.5; the owner, 1 Dec 2026: "their 'flag' is always in the same spot") ----------
   * chooseHorrorSetup(s, side, rng, opts) → { layout, tpl, plan }: a layout drawn from the library of named layouts
   * (opts.layouts, Content.HORROR_LAYOUTS: each a weight by floor and a chance its traps stand beside the Volume), so the
   * Volume is not always on the back row with traps around it. It reads only the side's own army, the board's
   * geometry, the other side's public army counts (opts.opp), that side's public rules (spreadTraps, avoid) and the
   * horrors' own memory of their last fights (opts.memo: run.aiMemo) and that side's public doctrine (opts.oppMods: the
   * Dig tunnels under water, so a Lake shadow is drawn less); the other side's pieces are not on the board yet.
   * opts.classic (or no opts.layouts, or no Volume in the army) gives chooseSetup's layout unchanged.
   * plan: the side's own roles by square (the Volume, sentinels that stay still on purpose, the decoy of a nest, a
   * kept moth), turned into ids by planOf once the army is placed. Never the other side's. */
  const SETUP = {
    memoTpl: 0.4,       // a layout used in one of the last two fights
    memoCol: 0.3,       // a Volume column within one of the last fight's
    moths: 3,           // the other side fields this many 2s that run (moths) or more: Buried and Corner ×boost
    boost: 1.5,
    nestGap: 3,         // a decoy nest stands this many columns or more from the Volume
    shadowDirect: 1.5,  // Lake shadow: a square with water directly ahead counts half again
    laneMoth: 0.3,      // a front-row lane is covered by a moth this often (chooseSetup: 0.6)
    behind: 0.6,        // a 3 or a seer stands behind the front row this often
    frontTrap: 0.3,     // a trap set away from the Volume may stand in the front row this often
    secondTrap: 0.5,    // Corner: both neighbours trapped (with two traps or more)
    sentinels: [1, 2, 2, 2, 3],   // by skill 0, 1, 2, 3, 4 and up (design)
    decoyFrom: 0,       // from this skill a Keep, a Corner and a Buried layout also keep a decoy nest (skill 0: measured, see AI.md 0)
    tunnel: 0.5,        // Lake shadow against a side that tunnels under water (the Dig's doctrine, public)
  };
  // The roles' price for moving (score: stayCost), and when it falls away.
  const STAY = { sentinel: 1.5, decoy: 3.0, near: 2, until: 40 };
  const DECOYS = ['martyr', 'seer', 'assassin', 'sapper', 'runner'];

  function wpick(items, weights, rng) {
    let total = 0;
    for (const w of weights) total += w;
    if (!(total > 0)) return items[Math.floor(rng() * items.length)];
    let roll = rng() * total;
    for (let i = 0; i < items.length; i++) { roll -= weights[i]; if (roll <= 0) return items[i]; }
    return items[items.length - 1];
  }
  /* The officers of a layout off the squares the other side's Masonry Lens watches (chooseSetup's avoid). */
  function avoidOfficers(layout, avoid, rng) {
    if (!avoid || !avoid.length) return;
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
  /* Which layouts a side may draw here, and their weights: the floor's weight, the skill and wall gates, the board
   * (a Lake shadow needs a front-row square with water ahead in its column, a nest needs room three columns off),
   * the horrors' memory and the other side's public army. */
  function layoutWeights(s, side, opts, geo) {
    const L = opts.layouts, floor = Math.max(1, Math.min(6, opts.floor || 1)), skill = opts.skill | 0;
    const traps = s.armies[side].mine || 0;
    const opp = opts.opp || {};
    const memo = (opts.memo && opts.memo.vols) || [];
    const lastTpls = memo.slice(-2).map(v => v.tpl);
    const out = [];
    for (const tpl of Object.keys(L)) {
      const row = L[tpl];
      if (opts.wall && !row.wall) continue;
      if (skill < (row.minSkill || 0)) continue;
      if (floor < (row.minFloor || 1) && !(opts.wall && row.wall)) continue;
      if (traps < (row.minTraps || 0)) continue;
      if (tpl === 'lake' && !geo.shadow.length) continue;
      if (tpl === 'corner' && !geo.corners.length) continue;
      if ((tpl === 'open' || tpl === 'twin') && !geo.back.some(v => geo.back.some(n => Math.abs(n.c - v.c) >= SETUP.nestGap))) continue;
      let w = row.w[floor - 1];
      if (lastTpls.indexOf(tpl) >= 0) w *= SETUP.memoTpl;
      if ((opp.runner || 0) >= SETUP.moths && (tpl === 'buried' || tpl === 'corner')) w *= SETUP.boost;
      if (!(opp.sapper > 0) && tpl === 'twin') w *= SETUP.boost;
      if (opts.oppMods && opts.oppMods.tunnel && tpl === 'lake') w *= SETUP.tunnel;
      if (w > 0) out.push({ tpl, w });
    }
    return out;
  }
  // Combat rules (forward): the layout as it always was; chooseHorrorSetup (below, in the combat rules' block) wraps it.
  function horrorSetup0(s, side, rng, opts) {
    rng = rng || Math.random;
    opts = opts || {};
    const army = s.armies[side];
    if (opts.classic || !opts.layouts || !(army.banner > 0)) return { layout: chooseSetup(s, side, rng, opts), tpl: 'classic', plan: null };
    const back = Engine.backRow(s, side), front = Engine.frontRow(s, side);
    const fwd = side === 'player' ? -1 : 1;
    const free = [];
    const [a, b] = Engine.zoneRows(s, side);
    for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) if (Engine.inZone(s, side, r, c)) free.push({ r, c });
    if (Engine.armySize(army) > free.length) throw new Error('Army does not fit the deployment zone');
    const key = (r, c) => r * s.cols + c;
    const freeSet = new Set(free.map(f => key(f.r, f.c)));
    const isFree = (r, c) => r >= 0 && c >= 0 && r < s.rows && c < s.cols && freeSet.has(key(r, c));
    const layout = [], roleAt = new Map(), nests = [];
    const put = (type, sq, role) => { freeSet.delete(key(sq.r, sq.c)); layout.push({ type, r: sq.r, c: sq.c }); if (role) roleAt.set(key(sq.r, sq.c), role); };
    const freeList = () => free.filter(f => freeSet.has(key(f.r, f.c)));
    const beside = sq => Engine.DIRS.map(([dr, dc]) => ({ r: sq.r + dr, c: sq.c + dc })).filter(q => isFree(q.r, q.c) && (!opts.clearFront || q.r !== front));
    const near = (x, y) => Math.abs(x.r - y.r) + Math.abs(x.c - y.c) === 1;

    // The board's geometry: the back row, its corners, and the Lake shadow (front-row squares whose column has water
    // between the two zones, so nothing charges straight down it; water directly ahead counts twice).
    // Combat rules (the Shifting Shelves): a passage may open in any shelving of the middle rows, so the Lake shadow
    // stands behind an Eye's water alone.
    const shelving = xon(s, side, 'shelves'), lanes = laneColumns(s, shelving);
    const water = (r, c) => Engine.inBounds(s, r, c) && Engine.isLake(s, r, c) && (!shelving || (s.eyes || []).some(([er, ec]) => er === r && ec === c));
    const geo = {
      back: free.filter(f => f.r === back),
      corners: free.filter(f => f.r === back && (f.c === 0 || f.c === s.cols - 1)),
      shadow: front === back ? [] : free.filter(f => f.r === front && lanes.indexOf(f.c) < 0),
    };
    const choices = layoutWeights(s, side, opts, geo);
    if (!choices.length) return { layout: chooseSetup(s, side, rng, opts), tpl: 'classic', plan: null };
    const tpl = wpick(choices.map(x => x.tpl), choices.map(x => x.w), rng);
    const row = opts.layouts[tpl];
    const memo = (opts.memo && opts.memo.vols) || [];
    const lastCol = memo.length ? memo[memo.length - 1].c : null;
    const colW = sq => (lastCol != null && Math.abs(sq.c - lastCol) <= 1 ? SETUP.memoCol : 1);

    // The Volume's square.
    let cands, cw = colW;
    if (tpl === 'corner') cands = geo.corners;
    else if (tpl === 'lake') {
      cands = geo.shadow;
      cw = sq => colW(sq) * (water(sq.r + fwd, sq.c) ? SETUP.shadowDirect : 1);
    } else if (tpl === 'open' || tpl === 'twin') cands = geo.back.filter(v => geo.back.some(n => Math.abs(n.c - v.c) >= SETUP.nestGap));
    else {
      const inner = geo.back.filter(f => f.c > 0 && f.c < s.cols - 1);
      cands = inner.length ? inner : geo.back;
    }
    const vol = wpick(cands, cands.map(cw), rng);
    put('banner', vol, 'volume');

    // The traps: beside the Volume by the layout's chance (halved where the other side counts traps by row: the Pilot’s
    // Sounding Lead), in a decoy nest, or away from the Volume.
    let traps = army.mine || 0;
    const trapAt = sq => { put('mine', sq); traps--; };
    const away = () => {
      if (opts.clearFront) return pick(freeList().filter(f => f.r !== front), rng);
      const fl = freeList().filter(f => !near(f, vol));
      const notFront = fl.filter(f => f.r !== front || rng() < SETUP.frontTrap);
      const list = notFront.length ? notFront : fl.length ? fl : freeList();
      return pick(list, rng);
    };
    // A decoy nest: a still piece (a 1, a 2 or a 3) on the back row three columns or more from the Volume.
    const pool = [];
    for (const t of TYPES) if (t !== 'mine' && t !== 'banner') for (let i = 0; i < (army[t] || 0); i++) pool.push(t);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const take = t => { const k = pool.indexOf(t); return k >= 0 ? pool.splice(k, 1)[0] : null; };
    const keepMoth = (opts.skill | 0) >= 1 && pool.filter(t => t === 'runner').length <= 1;
    function nest() {
      const spots = geo.back.filter(n => isFree(n.r, n.c) && Math.abs(n.c - vol.c) >= SETUP.nestGap);
      if (!spots.length) return null;
      const n = pick(spots, rng);
      const kinds = DECOYS.filter(t => pool.indexOf(t) >= 0 && !(keepMoth && t === 'runner'));
      const t = kinds.length ? pick(kinds, rng) : null;
      if (t) put(take(t), n, 'decoy');
      nests.push({ r: n.r, c: n.c });
      return n;
    }
    const sentinelSq = [];
    const trapRoll = row.trap == null ? 1 : opts.wall ? 1 : row.trap * (opts.spreadTraps ? 0.5 : 1);
    const trapped = traps > 0 && rng() < trapRoll;
    // Every back-row layout keeps a decoy far off (from skill SETUP.decoyFrom), so that the Volume is not the one still
    // piece among still friends: in a Keep the second trap goes to it.
    const decoyToo = (opts.skill | 0) >= SETUP.decoyFrom;
    if (tpl === 'keep') {
      const n = decoyToo ? nest() : null;
      if (trapped) {
        trapAt(pick(beside(vol), rng) || away());
        if (n && traps > 0 && beside(n).length) trapAt(pick(beside(n), rng));
        while (traps > 0) { const bs = beside(vol); trapAt(bs.length && rng() < 0.5 ? pick(bs, rng) : away()); }
      }
    } else if (tpl === 'corner') {
      if (trapped) {
        const k = traps >= 2 && (opts.wall || rng() < SETUP.secondTrap) ? 2 : 1;
        for (let i = 0; i < k; i++) { const bs = beside(vol); if (bs.length) trapAt(pick(bs, rng)); }
      }
      for (const q of beside(vol)) sentinelSq.push(q);
    } else if (tpl === 'lake') {
      const sides = beside(vol).filter(q => q.r === vol.r);
      if (trapped && sides.length) trapAt(pick(sides, rng));
      if (isFree(vol.r - fwd, vol.c)) sentinelSq.push({ r: vol.r - fwd, c: vol.c });
    } else if (tpl === 'open') {
      const n = nest();
      if (n) while (traps > 0 && beside(n).length) trapAt(pick(beside(n), rng));
      const bs = beside(vol);
      for (let i = 0; i < 2 && bs.length; i++) sentinelSq.push(bs.splice(Math.floor(rng() * bs.length), 1)[0]);
    } else if (tpl === 'twin') {
      const mine = Math.ceil(traps / 2);
      for (let i = 0; i < mine; i++) { const bs = beside(vol); if (bs.length) trapAt(pick(bs, rng)); }
      const n = nest();
      if (n) while (traps > 0 && beside(n).length) trapAt(pick(beside(n), rng));
    } else if (tpl === 'buried') {
      const extra = opts.wall && traps >= 3 ? 1 : 0;
      while (traps > extra && beside(vol).length) trapAt(pick(beside(vol), rng));
    }
    if (decoyToo && (tpl === 'corner' || tpl === 'buried') && !nests.length) nest();
    // Wall masters with three traps or more keep one for a decoy nest.
    if (opts.wall && traps > 0 && !nests.length) { const n = nest(); if (n && beside(n).length) trapAt(pick(beside(n), rng)); }
    while (traps > 0) trapAt(away());

    // The sentinels the layout names (Corner's open neighbour, the square behind a Lake shadow, Open guard's two, one a
    // 5 or a 6 when fielded): movers that are not the 7.
    const sentinelKinds = () => pool.filter(t => t !== 'warlord' && !(keepMoth && t === 'runner'));
    sentinelSq.forEach((sq, i) => {
      if (!isFree(sq.r, sq.c)) return;
      const strong = tpl === 'open' && i === 0 ? sentinelKinds().filter(t => t === 'captain' || t === 'colonel') : [];
      const kinds = strong.length ? strong : sentinelKinds();
      if (kinds.length) put(take(pick(kinds, rng)), sq, 'sentinel');
    });
    // A piece in front of a back-row Volume, then every open lane covered in the front row, then the rest.
    const draw = prefer => {
      const k = prefer && rng() < SETUP.laneMoth ? pool.indexOf(prefer) : -1;
      return pool.splice(k >= 0 ? k : 0, 1)[0];
    };
    const must = [];
    if (vol.r === back && isFree(vol.r + fwd, vol.c)) must.push({ r: vol.r + fwd, c: vol.c });
    for (const c of lanes) if (isFree(front, c) && !must.some(m => m.r === front && m.c === c)) must.push({ r: front, c });
    for (const sq of must) if (pool.length && isFree(sq.r, sq.c)) put(draw(sq.r === front ? 'runner' : null), sq);
    while (pool.length) {
      const t = draw(null);
      const fl = freeList(), behind = fl.filter(f => f.r !== front);
      put(t, (t === 'sapper' || t === 'seer') && rng() < SETUP.behind && behind.length ? pick(behind, rng) : pick(fl, rng));
    }
    avoidOfficers(layout, opts.avoid, rng);

    // The roles: the Volume, the decoy, the named sentinels and more beside the Volume or a nest up to the skill's
    // count (never the 7, never a trap), and from skill 1 one kept moth.
    const at = new Map(layout.map(it => [key(it.r, it.c), it]));
    const roles = [];
    for (const it of layout) {
      const role = roleAt.get(key(it.r, it.c));
      if (role === 'volume' || (role === 'decoy' && it.type !== 'mine')) roles.push({ r: it.r, c: it.c, role });
    }
    const canStand = it => it && INFO[it.type].mover && it.type !== 'warlord' && !roles.some(x => x.r === it.r && x.c === it.c);
    const want = opts.sentinels != null ? opts.sentinels : SETUP.sentinels[Math.min(SETUP.sentinels.length - 1, Math.max(0, opts.skill | 0))];
    const named = layout.filter(it => roleAt.get(key(it.r, it.c)) === 'sentinel' && canStand(it));
    // The rest are taken in turn from beside each nest and beside the Volume, a nest first, so the decoy gathers still
    // friends as the Volume does.
    const lists = nests.concat([vol]).map(c => {
      const l = [];
      for (const [dr, dc] of Engine.DIRS) {
        const it = Engine.inBounds(s, c.r + dr, c.c + dc) ? at.get(key(c.r + dr, c.c + dc)) : null;
        if (canStand(it) && named.indexOf(it) < 0) l.push(it);
      }
      for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
      return l;
    });
    const others = [];
    for (let i = 0; lists.some(l => l.length); i++) { const l = lists[i % lists.length]; const it = l.shift(); if (it && others.indexOf(it) < 0) others.push(it); }
    for (const it of named.concat(others).slice(0, Math.max(0, want))) roles.push({ r: it.r, c: it.c, role: 'sentinel' });
    if ((opts.skill | 0) >= 1) {
      const moths = layout.filter(it => it.type === 'runner' && !roles.some(x => x.r === it.r && x.c === it.c));
      const kept = moths.filter(it => it.r !== front);
      if (moths.length) { const it = pick(kept.length ? kept : moths, rng); roles.push({ r: it.r, c: it.c, role: 'reserve' }); }
    }
    // The temperament's setup (docs/AI.md 3.9): drawn after everything above, so another temperament's layout is the
    // same square for square. Hungry: a lane, an officer at its head in the front row. Cunning: a 4 or a 5 left out as
    // bait, with a 6 or the 7 straight behind it when the rows allow. Only role-free squares change hands.
    const plan = { tpl, vol: { r: vol.r, c: vol.c }, roles, nests };
    if (opts.temper) temperSetup(s, layout, plan, opts, { front, back, fwd, lanes, rng });
    return { layout, tpl, plan };
  }
  function temperSetup(s, layout, plan, opts, k) {
    const t = opts.temper, rng = k.rng;
    const roleOn = it => plan.roles.some(x => x.r === it.r && x.c === it.c);
    const watched = it => (opts.avoid || []).some(([r, c]) => r === it.r && c === it.c);
    const at = (r, c) => layout.find(it => it.r === r && it.c === c);
    const swap = (a, b) => { [a.type, b.type] = [b.type, a.type]; };
    if (t === 'hungry' && k.lanes.length) {
      // The lanes in a drawn order; the first already headed by an officer, or whose head can trade places with a free
      // officer, is the lane (else the first drawn, unheaded).
      const order = k.lanes.slice();
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const officer = it => it && (it.type === 'captain' || it.type === 'colonel' || it.type === 'major');
      const offs = layout.filter(it => officer(it) && !roleOn(it) && !(it.r === k.front && order.indexOf(it.c) >= 0));
      plan.lane = order[0];
      for (const lane of order) {
        const head = at(k.front, lane);
        if (officer(head)) { plan.lane = lane; break; }
        if (head && !roleOn(head) && INFO[head.type].mover && !watched(head) && offs.length) { plan.lane = lane; swap(head, pick(offs, rng)); break; }
      }
    } else if (t === 'cunning') {
      const baitKind = it => it && (it.type === 'colonel' || it.type === 'major') && !roleOn(it);
      const strong = it => it && (it.type === 'captain' || it.type === 'warlord');
      // A front-row square, free of roles, with a 6 or the 7 straight behind it on the back row.
      const spots = k.front === k.back ? [] : layout.filter(it => it.r === k.front && !roleOn(it) && it.type !== 'banner' && it.type !== 'mine' && strong(at(k.front - k.fwd, it.c)));
      const baits = layout.filter(baitKind);
      if (!baits.length) return;
      let b = null;
      if (spots.length) {
        const sq = pick(spots, rng);
        if (baitKind(sq)) b = sq;
        else if (!watched(sq)) { swap(pick(baits, rng), sq); b = sq; }
      } else if (k.front !== k.back) {
        // No 6 or 7 on the back row with a free square before it: a column whose two squares are free of roles takes a
        // free 6 or 7 behind and a free 4 or 5 in front.
        const free = it => it && !roleOn(it) && it.type !== 'banner' && it.type !== 'mine' && !watched(it);
        const cols = [];
        for (let c = 0; c < s.cols; c++) if (free(at(k.front, c)) && free(at(k.back, c))) cols.push(c);
        const strongs = layout.filter(it => strong(it) && !roleOn(it));
        if (cols.length && strongs.length) {
          const c = pick(cols, rng), F = at(k.front, c), B = at(k.back, c);
          if (!strong(B)) { const x = strongs.find(it => it !== F) || strongs[0]; if (x === F) swap(F, B); else swap(x, B); }
          if (strong(B) && !baitKind(F)) { const y = layout.filter(it => baitKind(it) && it !== B); if (y.length) swap(pick(y, rng), F); }
          if (baitKind(F)) b = F;
        }
      }
      if (!b) { const left = layout.filter(baitKind); b = left.length ? pick(left, rng) : null; }
      if (b) plan.bait = { r: b.r, c: b.c };
    }
  }
  /* The horrors' plan by id once their army is placed (g.aiPlan; docs/AI.md 3.5): only `side`'s own pieces. */
  function planOf(s, side, setup) {
    if (!setup || !setup.plan) return null;
    const own = s.pieces.filter(p => p.owner === side && p.alive);
    const idAt = (r, c) => { const p = own.find(q => q.r === r && q.c === c); return p ? p.id : null; };
    const roles = {};
    for (const x of setup.plan.roles) { const id = idAt(x.r, x.c); if (id != null && x.role !== 'volume') roles[id] = x.role; }
    const out = { tpl: setup.plan.tpl, volume: idAt(setup.plan.vol.r, setup.plan.vol.c), roles, nests: setup.plan.nests.map(n => ({ r: n.r, c: n.c })) };
    if (setup.plan.lane != null) out.lane = setup.plan.lane;
    if (setup.plan.bait) { const id = idAt(setup.plan.bait.r, setup.plan.bait.c); if (id != null) out.bait = id; }
    // The type each role and the bait were given for (a master's shuffle deals the types out again among the same ids,
    // so a role holds only while its piece is still of that type: planHolds).
    const kinds = {};
    for (const id of Object.keys(roles).concat(out.bait != null ? [out.bait] : [])) { const p = own.find(q => q.id === id); if (p) kinds[id] = p.type; }
    out.kinds = kinds;
    return out;
  }
  /* Whether the plan's role or bait on piece p still stands: the piece is still of the type it was given for. A plan
   * with no kinds (an older save) keeps its roles as they were. */
  function planHolds(plan, p) {
    if (!plan || !p) return false;
    return !plan.kinds || !(p.id in plan.kinds) || plan.kinds[p.id] === p.type;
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

  /* The pencil marks of view.side, kept by everything Deduce.ofView reads (docs/AI.md 3.1): the side first, then the
   * other side's public piece fields, the side's facts and zones, the other army and the public mods that bend the
   * marks. A hit is exact, and one side's marks are never served to the other (the key starts with the side). The
   * entries are shared: no caller may change one (weighBeliefs copies). */
  const BEL = new Map();
  function beliefKey(view) {
    const opp = Engine.opponent(view.side);
    let k = view.side + '|';
    for (const p of view.pieces) if (p.owner === opp) {
      k += p.id + (p.alive ? 'a' : 'd') + (p.revealed ? 'r' + p.type + (p.seen || '') : 'h') + (p.moved ? 'm' : '') +
        (p.movedFar ? 'f' : '') + (p.far ? 'x' + p.far : '') + (p.steps ? 's' + p.steps : '') + ',';
    }
    k += JSON.stringify(view.facts) + JSON.stringify(view.zones) + JSON.stringify(view.armies[opp]) + (view.ruled ? JSON.stringify(view.ruled) : '') + '|sale' + (view.sales || 0);
    const m = view.mods[opp] || {};
    k += '|' + JSON.stringify(Deduce.shownMayOf(m)) + JSON.stringify(Engine.farTypes(m)) + '|' + Engine.staticSteps(m) + (m.ord_brand ? '|b' + JSON.stringify(m.ord_brand) : '') + (view.burrow && view.burrow.length ? JSON.stringify(view.burrow) : '');
    k += '|m' + Engine.copies(m, 'masks') + (m.maskDebt ? 'd' : '') + Engine.copies(m, 'exposeOne');
    return k;
  }
  function beliefs(view) {
    const k = beliefKey(view);
    let b = BEL.get(k);
    if (!b) { b = Deduce.ofView(view); b = faceDoubt(view, b) || b; if (BEL.size > 4000) BEL.clear(); BEL.set(k, b); }
    return b;
  }

  /* Disguises (docs/AI.md 3.1): where the other side may wear false faces (its public mods: free disguises, masks; the
   * Plaster Mask, maskDebt), a face shown from the start may be a lie, and Deduce trusts it (your pencil marks are
   * Deduce's alone, so the horrors' doubt is their own). The faces are read as hypotheses: every face true, or that one
   * face a lie (a hidden piece of any other kind: a disguise never wears its own; never the Volume's face, which only
   * the Wreckers' False Light may show falsely, and Deduce doubts those itself), or, where two or more may lie, every
   * face a lie. Each face lies with chance use x the free disguises (with the Plaster Mask, debt for each pair of faces
   * past them, the other being its price), shared over the faces less those the Leaf of the Forty-first Volume shows
   * true, at most max. The evidence decides first: Deduce keeps a face before the moves (it drops movement first, then
   * the faces), so a Volume worn as a 7 while the real 7 walks costs it every move's evidence; here the hypotheses that
   * keep the most of it (the fewest dropped) are the only ones kept, and the chances share among those. The marks are
   * their mix, each face marked doubted as the False Light's are, so every reader that takes a doubted face for a hidden
   * piece (the search's worlds, the hunts, the face answer) does here too. Only public fields go in. */
  const DISGUISE = { use: 0.85, debt: 0.5, max: 0.95 };
  function faceDoubt(view, b0) {
    const opp = Engine.opponent(view.side), m = view.mods[opp] || {};
    const D = Engine.copies(m, 'masks');
    if (!(D > 0) && !m.maskDebt) return null;
    if (Deduce.shownMayOf(m).length || !b0.consistent) return null;
    const S = view.pieces.filter(p => p.owner === opp && p.alive && p.revealed && p.type && p.seen === 'start' && p.type !== 'banner' && b0.pieces[p.id]);
    if (!S.length) return null;
    const E = Math.min(S.length, Math.max(0, Engine.copies(m, 'exposeOne')));
    const free = Math.min(D, S.length - E), extra = m.maskDebt ? Math.floor(Math.max(0, S.length - E - D) / 2) : 0;
    const most = free + extra;
    if (!(most > 0)) return null;
    const lam = Math.min(DISGUISE.max, (DISGUISE.use * free + DISGUISE.debt * extra) / S.length);
    // How much evidence a reading dropped (Deduce's order: far, moved, what a gate ruled, the faces, the rules).
    const lvl = b => (b.dropped || []).length;
    // A view with these faces hidden, each known not to be its face.
    const solveLies = ids => {
      const facts = Object.assign({}, view.facts);
      const pieces = view.pieces.map(p => {
        if (ids.indexOf(p.id) < 0) return p;
        facts[p.id] = (facts[p.id] || []).concat([p.type]);
        return Object.assign({}, p, { revealed: false, type: null, seen: null });
      });
      const b = Deduce.ofView(Object.assign({}, view, { pieces, facts }));
      return b.consistent ? b : null;
    };
    let none = 1;
    for (const p of S) none *= 1 - lam;
    const hyp = [{ w: most === 1 ? 1 - lam * S.length : none, b: b0 }];
    for (const p of S) {
      const b = solveLies([p.id]);
      let w = lam;
      if (most > 1) for (const q of S) if (q !== p) w *= 1 - lam;
      if (b) hyp.push({ w, b });
    }
    if (most > 1 && S.length > 1) {
      let w = 1 - none;
      for (const p of S) { let x = lam; for (const q of S) if (q !== p) x *= 1 - lam; w -= x; }
      const b = solveLies(S.map(p => p.id));
      if (b && w > 0) hyp.push({ w, b });
    }
    let L = Infinity;
    for (const h of hyp) L = Math.min(L, lvl(h.b));
    const keep = hyp.filter(h => lvl(h.b) === L && h.w > 0);
    if (!keep.length || (keep.length === 1 && keep[0].b === b0)) return null;
    let W = 0;
    for (const h of keep) W += h.w;
    const faces = new Set(S.map(p => p.id));
    // Counts: the faces b0 took as shown go back to the pool, as hidden pieces.
    const out = { pieces: {}, remaining: Object.assign({}, b0.remaining), hiddenCount: b0.hiddenCount,
      consistent: true, relaxed: L > 0, dropped: keep[0].b.dropped, faces: S.length };
    for (const p of S) if (b0.pieces[p.id].known) { out.remaining[p.type] = (out.remaining[p.type] || 0) + 1; out.hiddenCount++; }
    for (const id in b0.pieces) {
      const pb0 = b0.pieces[id];
      if (pb0.known && !faces.has(id)) { out.pieces[id] = pb0; continue; }
      const probs = {};
      for (const h of keep) {
        const x = h.b.pieces[id];
        if (!x) continue;
        const w = h.w / W;
        for (const t in x.probs) probs[t] = (probs[t] || 0) + w * x.probs[t];
      }
      const cands = Object.keys(probs).filter(t => probs[t] > 1e-9);
      out.pieces[id] = faces.has(id) ? { cands, probs, doubted: true } : { cands, probs };
    }
    return out;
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

  /* The read of the other side's habits (combat rules; docs/AI.md "The read of your habits"): which of its pieces do
   * the work, from the public record alone: each piece's moves (steps), the horrors its shown pieces took (the killers
   * of the viewer's fallen, by kind, shared among its pieces shown as that kind) and the marks (belief, the viewer's).
   * Returns { act: id -> activity, low: id -> the chance a piece is a 1 to 3 given it moves, menace: { q, m } or null,
   * share: the 1s to 3s' share of the known work less their share of the known pieces (0 below HABIT.swarmMin of
   * work), swarm: 0 to 1 }. */
  function habitsOf(view, belief) {
    const me = view.side, opp = Engine.opponent(me);
    belief = belief || beliefs(view);
    const killsBy = {}, shown = {};
    for (const p of view.pieces) {
      if (p.owner === me && !p.alive && p.killedBy) killsBy[p.killedBy] = (killsBy[p.killedBy] || 0) + 1;
      if (p.owner === opp && p.revealed && p.type) shown[p.type] = (shown[p.type] || 0) + 1;
    }
    const act = new Map(), low = new Map();
    let menace = null, sumA = 0, sumAS = 0, sumN = 0, sumS = 0;
    for (const q of view.pieces) {
      if (q.owner !== opp) continue;
      const dead = !q.alive;
      if (!dead && q.r < 0) continue;
      // A fallen piece is known by its kind; one on the board by the marks.
      const dq = dead ? (q.type ? { [q.type]: 1 } : null) : Deduce.distOf(belief, q);
      if (!dq) continue;
      let mv = 0, lo = 0, big = 0, run = 0, loNR = 0, top = 0;
      for (const t in dq) {
        if (!INFO[t] || !INFO[t].mover) continue;
        mv += dq[t]; top = Math.max(top, dq[t]);
        if (INFO[t].rank <= HABIT.lowRank) lo += dq[t];
        if (INFO[t].rank >= HABIT.big) big += dq[t];
        if (t === 'runner') run += dq[t]; else if (INFO[t].rank <= HABIT.lowRank) loNR += dq[t];
      }
      if (mv <= 0) continue;
      const kills = q.revealed && q.type && killsBy[q.type] ? killsBy[q.type] / Math.max(1, shown[q.type] || 1) : 0;
      const a = (q.steps || 0) + HABIT.kill * kills;
      // The swarm reads the pieces I know (fallen, shown, or marked one kind), runners left out: every army scouts with
      // its runners, and a hidden piece's marks say only what the rest of the army is.
      if (mv - run > 0 && (dead || q.revealed || top / mv >= HABIT.known)) {
        const w = (mv - run) / mv;
        sumA += a * w; sumAS += a * loNR / mv; sumN += w; sumS += loNR / mv;
      }
      if (dead) continue;
      act.set(q.id, a);
      low.set(q.id, lo / mv);
      const m = big * Math.min(1, a / HABIT.active);
      if (m >= HABIT.menace && (!menace || m > menace.m + 1e-9)) menace = { q, m };
    }
    const read = sumA >= HABIT.swarmMin && sumN > 0;
    const share = read ? sumAS / sumA - sumS / sumN : 0;
    const swarm = read ? Math.max(0, Math.min(1, (share - HABIT.share0) / HABIT.shareSpan)) : 0;
    return { act, low, menace, share, swarm };
  }

  /* ---------- Move choice ---------- */

  /* The AI pass's numbers (docs/AI.md, the table "As built"): each layer's constants, one block each. */
  const VOLUME_WORTH = 30;                // a capture's worth in an attack's value, unless the marks are sure
  const FILTERED = 1000;                  // taken off a move the hard filters refuse
  // The private Lullaby prior (weighBeliefs) and the late lane.
  const LULL = { back: 1.0, lake: 0.5, front: 0.15, corner: 0.8, still: 0.25, stillMax: 1.75, tau0: 0.25, tauFall: 0.13, tauTurns: 45, lottery: 0.6 };
  const VOI = { k: 0.5, near: 0.5, moved: 0.3 };
  // The moth: base worth, what hidden pieces add, the kept moth's extra, the bar on a sure Lullaby that frees it, the
  // screen and its reach, the stay before turn 30, and how far a gated probe falls under the best quiet move.
  const MOTH = { base: 1.6, perHidden: 0.8, reserve: 1.4, reserveBar: 0.6, screen: 1.0, screenNear: 4, stay: 0.6, stayTurns: 30, gateDrop: 1.0, compactOpening: 1.5 };
  const GUARD = { flat: 0.8, near: 3, k: 0.5, kMin: 0.15 };
  // Combat rules: the Volume's lethal danger (scoreMoves, VG): the least chance the player is taken to strike it, and
  // the share of a raider's danger a step that sets a piece able to beat it beside it earns.
  // The keeper: a piece of theirs known at `known` from 2 to `horizon` turns off my Volume, my answer `keepSpan` turns
  // late counting in full, `keepDecay` a turn further off, weighed at `keep`; one nearer chased, `chase` turns off in full.
  const VGUARD = { kMin: 0.35, prep: 0.5, approach: 0.4, race: 0.3, depth: 3, decay: 0.5,
    keep: 0.3, known: 0.8, horizon: 6, keepSpan: 2, keepDecay: 0.7, chase: 4 };
  // Combat rules: the read of the other side's habits (habitsOf; scoreMoves, HB). A piece's activity is its moves plus
  // `kill` for each horror it took; at `active` it counts in full. A menace is a piece likely `big` (a 6 or 7) times its
  // activity, at `menace` or more. Its counter (the piece likeliest to take it striking, at the least cost) walks to it at
  // `step` a square, to `wait` squares off where the menace beats it striking first; a hidden piece the menace loses or
  // trades to striking (a martyr) walks up to it at `wall`; the rest fear it `fear` more.
  // The share reads the pieces I know (fallen, shown, or marked one kind at `known`), runners left out, from `swarmMin`
  // of their work: the 1s to 3s' share of that work less their share of those pieces. From `share0` they do more than
  // their part (a swarm, full `shareSpan` further), and the officers are drawn to the small prey `prey` more; the `huntN`
  // busiest pieces at least `small` likely a 1 to 3 that have come into my half each get a hunter, an officer that takes
  // it striking at `sure` or more, walking to it at `hunt` a square. (A push forward as well cost officers, and a lean of
  // mean ranks read every army's scouting as a swarm: measured, HANDOFF.md.)
  const HABIT = { kill: 2, active: 4, big: 6, menace: 0.5, step: 0.35, wait: 2, wall: 0.25, fear: 0.6, lowRank: 3, swarmMin: 6,
    known: 0.8, share0: 0.1, shareSpan: 0.2, prey: 1.0, huntN: 2, small: 0.6, sure: 0.7, hunt: 0.4, skill0: 0.5 };
  const HUNT ={ dangerHidden: 0.45, dangerKnown: 0.40, sure: 1.5, safe: 0.3 };
  // Sound play (P5; docs/AI.md 3.7-3.8 and "As built"). seven: a quiet step of the 7 beside a hidden piece that may beat
  // it costs that chance times its worth; once the 1s are in the falls the 7 presses twice as hard.
  const SEVEN = { danger: 0.10, k: 11, revealed: 1.0, aggr: 2 };
  // clock: behind with fewer than `press` turns left, attacks and advances are pushed and a fight is worth `share`
  // times the lead it moves; ahead with fewer than `hold` left (Holding), losses cost more and the Volume draws its
  // pieces home. Hunting: at most huntN pieces of theirs are likelier than huntP to be the Lullaby.
  const CLOCK = { press: 15, aggrDiv: 10, share: 20, lossCut: 0.5, down: 0.25, hold: 20, holdLoss: 1.5, holdHome: 0.3, holdNear: 2, timerGuard: 2, huntP: 0.15, huntN: 3, huntMass: 0.6, huntPull: 1.5 };
  // bluff: feint guards at the decoy nests, a bold cheap piece, and the hidden 7 kept hidden.
  const BLUFF = { feint: 0.6, bold: 0.15, boldWorth: 2.5, boldBits: 1.5, boldPrey: 5, sevenHide: 2.5 };
  // memory: a square where their Volume was seen earlier this descent, or one beside it, leans the prior.
  const MEMORY = { same: 0.5, near: 0.25, max: 2 };
  // endgame: from `movers` movers or fewer on either side (and, under the combat rules, from turn `turn`): the hunter,
  // trades by the lead, and no position made a third time.
  // Combat rules (the pursuit, docs/ENDGAME_AUDIT.md 9-11; classic play never reads these): the hunter alone (not the
  // trade rule) also starts from skill 1 (the hunt layer) once a piece of theirs is the Volume at `know` or more by their
  // marks, from pressure's group of two (stage `stage`), or from turn `turn`. Its walk passes a piece of theirs at
  // `guard` steps more, and `risk` more times the chance the walker loses to it by their marks; the hunter is the mover
  // whose walk costs least, plus `miss` steps for each whole chance it may fail to beat the candidate; the first piece of
  // theirs on that walk is the attack it is drawn to. Under two actions a turn, an escort (the mover likeliest to beat
  // that guard) or a second hunter earns `escort` of the hunter's step. Each quiet round (pressure's public count) adds
  // `quietK` to the step's weight, up to `quietMax` times. The general Volume pull walks the same road for a piece of
  // theirs at `walkMin` or more.
  const ENDGAME = { movers: 5, turn: 40, path: 0.4, mine: 0.25, likely: 0.1, lead: 10, repeat: 0.5, seen: 2,
    know: 0.9, stage: 3, guard: 2, risk: 4, miss: 3, escort: 0.75, quietK: 0.1, quietMax: 3, walkMin: 0.1 };
  /* The objectives (Combat rules: the Breach and the Rout, js/combat.js; read from public squares and counts only):
   * breach: save: removing a piece of theirs that stands on my back row (it wins as my turn ends), shared among those
   *   standing; guard: for each square of my back row but my Volume's, the weight of their movers that may arrive there
   *   next turn (`near` by walking steps 1, 2, 3; a clear line counts as one move for a kind that can run it; a square
   *   one of mine holds, by the chance the arriver beats it) times what none of my movers beside it could beat (a kill
   *   of such an arriver takes its weight off); arrive: one of mine on their back row, times the chance none of theirs
   *   can remove it there next turn (it then wins as their turn ends); step: each row of the last `rows` toward their
   *   back row.
   * rout: win (lose): a stroke that breaks them (me); k: below that, a mover's worth in a fight × (1 + k / (gap - 1)),
   *   gap = movers left less the line. eval: the search's leaf, the same readings on a sampled world. */
  const OBJ = {
    breach: { save: 40, guard: 12, near: [0, 1, 0.5, 0.2], arrive: 25, step: 0.15, rows: 3 },
    rout: { win: 40, lose: 40, k: 0.5 },
    eval: { stand: 30, arrive: 10, rout: 3 },
  };
  // twists (masters): known pieces used before their own shuffle, losses cheaper before a mend, a piece just named by
  // a vigil, lamp or follower struck, and a loss that would wake the master (or a kill, for the Mourner) weighed so.
  const TWIST = { known: 0.3, mend: 2, mendLoss: 0.8, named: 0.4, wakeLoss: 0.7, wakeKill: 0.5 };
  /* The Drowning Vault (docs/ORDEALS.md 3.28): a piece standing on a row the sea takes within `ahead` turns is worth
   * `k` of its value less there (both sides' squares and the turn are public: Engine.vaultOf). Only with a profile, so
   * the reference scorer is unchanged. */
  const SEA = { ahead: 5, k: 1 };
  // Signatures read from the public view: once the Jemmy is spent, one of their hidden pieces off the back row is known
  // to the player, they cannot tell which, so each keeps a little less cover.
  const SIGN = { jemmy: 0.85 };
  // temper (P8; docs/AI.md 3.9): the temperament's weights, read from the horrors' own plan (opts.plan.temper, lane, bait).
  // hungry: the lane's AGGRESSION ×lane and each row an officer (a 4, 5 or 6) has come down it; patient: a piece more than
  // `rows` from home pays `far` until fewer than `late` turns are left, an attack on a piece that has crossed to their half
  // is worth ×crossed, and they press from `press` turns left (the clock's 15); cunning: the bait steps in front of a hidden
  // 6 or 7 (+bait) and the 6 or 7 strikes whatever stands where the bait fell (+strike × the chance of not losing);
  // searching: a cheap piece's fight teaches ×voi, a moth's probe and an officer's strike at a hidden piece cost `wait`.
  const TEMPER = {
    hungry: { lane: 1.4, officer: 0.3 },
    patient: { rows: 3, far: 0.3, late: 25, crossed: 1.3, press: 20 },
    cunning: { bait: 0.5, strike: 2 },
    searching: { voi: 1.5, cheap: 3, wait: 0.6 },
  };
  /* answers (P8; docs/AI.md 3.10): the planner. Each key is a rule of the other side's (its mod, public: seen by both),
   * read from view.mods and view.uses with its copies (Engine.copies), and the weight it changes. The one-ply scorer
   * already reads ties, Formation, the Netmender’s Pincers and every rule of a fight through the engine; these are what it cannot see.
   * voi: the value of information ×voi^copies; strike: a certain kill of a shown piece; face: an officer's strike at a
   * start face a cheap piece of theirs could probe first; guard: the Volume's guard term ×guard; kill: a kill of the
   * named kinds ×kill (×more for each further copy); still: the prior's still-friend weight ×still and, while it may
   * trade, no pull closer than `from` squares. test/tempers.test.js checks every key is a mod of js/engine.js. */
  const ANSWERS = {
    shellGame: { voi: 0.6, strike: 1 },
    counterintel: { voi: 0.6, strike: 1, uses: true },
    falseColors: { face: 1.0 },
    masks: { face: 1.0 },
    lanternBack: { guard: 1.3, noBait: true },
    elasticDefense: { still: 0.8, from: 3, uses: true },
    unreadable: { voi: 1.4, searching: 1.5 },
    conscription: { kill: 0.6, more: 0.85, kinds: 'low' },
    overhaul: { kill: 0.8, kinds: 'machines', uses: true },
    steel: { guard: 1.15, uses: true },
    shaft: { guard: 1.3, water: true, uses: true },
  };
  /* The rules of `side` the planner answers this fight (held, and with a use left where it counts uses): from the view's
   * public mods and counters only. */
  function answersHeld(view, side) {
    const m = (view.mods && view.mods[side]) || {}, out = [];
    for (const id of Object.keys(ANSWERS)) {
      if (!(Engine.copies(m, id) > 0) && !(Array.isArray(m[id]) && m[id].length)) continue;
      if (ANSWERS[id].uses && !(Engine.usesLeft(view, side, id) > 0)) continue;
      // Faces are answered only while a face shown at the start still stands (a disguise, or any face under the Wreckers’ False Light).
      if (ANSWERS[id].face && !view.pieces.some(q => q.owner === side && q.alive && q.revealed && q.seen === 'start')) continue;
      out.push(id);
    }
    return out;
  }
  /* The answers among those held that can change a score in this position (for the end card's 'How they played', which
   * must say only what they did): a face answer needs a face from the start that their own marks doubt (the face term
   * reads only doubted faces: the Wreckers’ False Light makes Deduce doubt one, disguises make their own marks, faceDoubt); a guard answer needs their Volume standing,
   * and the Shaft's needs it beside water. Read from their own view and their own marks only. */
  function answersActing(view, side, belief) {
    const held = answersHeld(view, side), me = view.side;
    const vol = view.pieces.find(p => p.owner === me && p.alive && p.type === 'banner');
    const nearWater = !!vol && Engine.DIRS.some(([dr, dc]) => Engine.inBounds(view, vol.r + dr, vol.c + dc) && Engine.isLake(view, vol.r + dr, vol.c + dc));
    let doubted = null;
    const faceDoubted = () => {
      if (doubted == null) {
        const b = belief || beliefs(view);
        doubted = view.pieces.some(q => q.owner === side && q.alive && q.revealed && q.seen === 'start' && b.pieces[q.id] && b.pieces[q.id].doubted);
      }
      return doubted;
    };
    return held.filter(id => {
      const a = ANSWERS[id];
      if (a.face) return faceDoubted();
      if (a.water) return nearWater;
      if (a.guard) return !!vol;
      return true;
    });
  }
  function answersOf(view, side) {
    const held = answersHeld(view, side), m = view.mods[side] || {};
    const has = id => held.indexOf(id) >= 0, n = id => Math.max(1, Engine.copies(m, id));
    const A = { held, voi: 1, strike: 0, face: 0, guard: 1, noBait: false, still: 1, from: 0, low: 1, machines: null, mach: 1 };
    for (const id of held) {
      const a = ANSWERS[id];
      if (a.voi) A.voi *= Math.pow(a.voi, a.voi < 1 ? Math.min(n(id), 4) : 1);
      if (a.strike) A.strike = Math.max(A.strike, a.strike);
      if (a.face) A.face = Math.max(A.face, a.face);
      if (a.guard && !a.water) A.guard *= a.guard;
      if (a.noBait) A.noBait = true;
      if (a.still) { A.still *= a.still; A.from = Math.max(A.from, a.from || 0); }
      if (a.kinds === 'low') A.low *= a.kill * Math.pow(a.more || 1, Math.min(n(id), 4) - 1);
      if (a.kinds === 'machines') { A.machines = Array.isArray(m.overhaul) ? m.overhaul : []; A.mach = a.kill; }
    }
    A.water = has('shaft') ? ANSWERS.shaft.guard : 1;
    return A;
  }

  const AGGRESSION = { warlord: 0.10, captain: 0.12, colonel: 0.11, major: 0.10, sapper: 0.05, runner: 0.06, seer: 0.03, assassin: 0.02, martyr: 0.07 };
  const HIDE_COST = { warlord: 1.4, captain: 0.7, colonel: 0.55, major: 0.45, sapper: 0.4, runner: 0.15, seer: 0.3, assassin: 1.0, martyr: 0.5 };

  /* The 1's worth while the other side's 7 lives: 4 under the classic rules, ONE_WORTH under the combat rules (measured on
   * matched seeds: their 1 kept back from your runners, HANDOFF.md). cr: the combat rules are held (and, in scoreMoves,
   * a profile plays). */
  const ONE_WORTH = 6;
  function makeValuer(view, cr) {
    if (cr === undefined) cr = combatHeld(view);
    const one = cr ? ONE_WORTH : 4;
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
        case 'assassin': return left(other, 'warlord') > 0 ? one : 1;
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

  const TI = {};
  TYPES.forEach((t, i) => { TI[t] = i; });
  const NT = TYPES.length;
  // 'held' (The First Stitch: nothing falls, nobody moves) is 4.
  const RCODE = ['attacker', 'defender', 'both', 'capture', 'held'], RIDX = { attacker: 0, defender: 1, both: 2, capture: 3, held: 4 };

  /* The fights a scorer asks about, kept for one view (docs/AI.md 3.1, the speed port of design-support/ai-fast6.js).
   * Without a positional rule (the Netmender’s Pincers) a fight is built from two halves, each piece alone at its square
   * (Engine.fightHalf), kept by piece, square, the piece taken off and whether it attacks with the pack; the outcome of
   * each pair of halves is kept per pair of kinds. With a positional rule held, the whole fight is built by
   * Engine.fightOpts, kept as the reference kept it (by the two pieces, their squares, the piece taken off and the
   * pack). Either way the answer is the engine's own. */
  // The outcome tables of interned halves, per signature of both sides' mods and counters (everything a fight reads
  // that is not the two halves): pure, so they are kept across calls.
  const RESG = new Map();
  // The mods of the growth rules (Engine.RULES with a growth), read again whenever a rule has been defined since.
  let GROWTH_MODS = [], GROWTH_N = -1;
  function growthHeld(view) {
    const all = Engine.RULES || {}, n = Object.keys(all).length;
    if (n !== GROWTH_N) { GROWTH_N = n; GROWTH_MODS = Object.values(all).filter(r => r && r.growth).map(r => r.mod || r.id); }
    for (const sd of ['player', 'enemy']) {
      const m = view.mods && view.mods[sd];
      if (!m) continue;
      if (m.perfectReading) return true;
      for (let i = 0; i < GROWTH_MODS.length; i++) if (m[GROWTH_MODS[i]]) return true;
    }
    return false;
  }
  /* Clears the kept marks and fight tables (BEL, RESG): for a harness that wants each fight to play as in a fresh process.
   * The game never needs it: every entry answers for its own key. */
  function resetCaches() { BEL.clear(); RESG.clear(); }
  // The board as a growth rule may read it: the turn, and each piece's square, life and what shows of it.
  function boardSig(view) {
    let k = (view.turnCount || 0) + ':';
    for (const q of view.pieces) k += q.id + '@' + q.r + ',' + q.c + (q.alive ? 'a' : 'd') + (q.revealed ? 'r' + (q.type || '') + (q.seen || '') : '') + (q.mask ? 'k' : '') + ';';
    return k;
  }
  /* The positional flags of a fight as Engine.fightPair sets them (1 Underdogs' flank, 2 backstab, 4 a supported attack,
   * Combat rules), from the squares alone, never the kinds: test/ai-combat.test.js holds them to the engine's. at(r, c):
   * the living piece on a square of the board (default Engine.pieceAt). */
  function fightFlags(view, att, def, hyp, at) {
    if (!def) return 0;
    const m = (view.mods && view.mods[att.owner]) || Engine.MOD_DEFAULTS || {};
    const dm = (view.mods && view.mods[def.owner]) || Engine.MOD_DEFAULTS || {};
    // The strongroom (the Watch): the defender's own shown traps beside its square, the engine's own reading.
    const room = dm.strongroom && Engine.strongroomed(view, def, hyp) ? 8 : 0;
    if (!m.underdogs && !m.backstab && !m.support) return room;
    at = at || ((r, c) => Engine.pieceAt(view, r, c));
    const d = hyp.defAt || [def.r, def.c];
    let f = room;
    // The squares beside the defender; a side whose Formation supports on the diagonals too (mods.diagSupport) reads
    // those for its support alone (Underdogs stays beside).
    if (m.underdogs || m.support) for (const [dr, dc] of (m.support ? Engine.supportDirs(m) : Engine.DIRS)) {
      const r = d[0] + dr, c = d[1] + dc;
      if (!Engine.inBounds(view, r, c)) continue;
      const q = at(r, c);
      if (!q || !q.alive || q.owner !== att.owner || q.id === att.id || q.id === hyp.gone) continue;
      if (m.underdogs && (dr === 0 || dc === 0)) f |= 1;
      // Supported: a piece both sides know as a mover (Engine.knownMover), the same on every view and the state.
      if (m.support && Engine.knownMover(view, q)) f |= 4;
    }
    if (m.backstab) {
      const a = hyp.attAt || [att.r, att.c];
      if (a[1] === d[1] && Math.sign(a[0] - d[0]) === (Engine.backRow(view, def.owner) < d[0] ? -1 : 1)) f |= 2;
    }
    return f;
  }
  function fightTable(view) {
    const idx = new Map();
    view.pieces.forEach((q, i) => idx.set(q.id, i));
    const NP = view.pieces.length + 1, NS = view.rows * view.cols + 1;
    const posHeld = Engine.posRulesHeld(view);
    // Combat rules (support): a supported attack reads the squares beside the defender, as Underdogs does, so its
    // fights are built per pair too, and the support is part of the kept outcome's key (flags, below).
    const pairNeeds = ['player', 'enemy'].some(sd => view.mods[sd] && (view.mods[sd].underdogs || view.mods[sd].backstab || view.mods[sd].support || view.mods[sd].strongroom));
    const MODD = Engine.MOD_DEFAULTS;
    const packed = (q, t, attacking) => { const m = view.mods[q.owner] || MODD; return attacking && m.pack && m.pack.indexOf(t) >= 0 ? 1 : 0; };
    const sqi = at => (at ? at[0] * view.cols + at[1] + 1 : 0);
    // A table is kept across calls by the mods and counters, which is all a fight reads of the board unless a growth
    // rule is held (a catalog relic's rank that reads the turn, what a side knows, who stands where: Engine.fightPair's
    // growth) or the Perfect Reading: then the board is part of the key, and a table answers for its own board alone.
    const sig = JSON.stringify(view.mods) + JSON.stringify(view.uses) + (growthHeld(view) ? '|' + boardSig(view) : '');
    let G = RESG.get(sig);
    if (!G) { if (RESG.size > 64) RESG.clear(); G = { intern: new Map(), res: new Map() }; RESG.set(sig, G); }
    const halves = new Map();
    // A half is interned by everything a fight reads of it: its owner, its fight quirks, what gave each Steady, its
    // tie claim, a trap's barbs and an engine's steam (its counts follow from the quirks and its owner's mods).
    function half(p, type, at, attacking, gone) {
      const pk = packed(p, type || p.type, attacking);
      const key = ((idx.get(p.id) * NS + sqi(at)) * NP + (gone ? idx.get(gone) + 1 : 0)) * 4 + (attacking ? 2 : 0) + pk;
      let h = halves.get(key);
      if (!h) {
        h = Engine.fightHalf(view, p, null, attacking, { type: type || undefined, at: at || undefined, gone: gone || undefined });
        const ck = p.owner + '|' + h.quirks.join(',') + '|' + h.steady.join(',') + '|' + (h.tie ? h.tie.n + h.tie.by : '') + '|' +
          (attacking ? 's' + (p.steam || 0) : 'b' + (p.barbs != null ? p.barbs : '')) +
          // A rule's mark on it for the fight (the First Stitch's unstruck officers).
          (h.flags ? '|f' + Object.keys(h.flags).sort().join(',') : '') +
          // The ranks it fights at under an ordeal (the rank hook): part of the half, so a turned glass is a new half.
          (h.ranks ? '|r' + Engine.TYPES.map(t => h.ranks[t] || 0).join('.') : '') +
          // Its combat marks (Blooded's wins, Battle Rhythm's streak, the catalog's marks), which fightPair's growth reads.
          (p.combatMark ? '|m' + JSON.stringify(p.combatMark) : '');
        let uid = G.intern.get(ck);
        if (uid == null) { uid = G.intern.size; G.intern.set(ck, uid); }
        h.uid = uid;
        halves.set(key, h);
      }
      return h;
    }
    // Without Underdogs or backstab a fight's table follows from the two pieces, their squares, the piece taken off and
    // the attacker's pack alone, so the search's playouts look it up once per pair (pairC) rather than per kind.
    const pairC = pairNeeds ? null : new Map();
    // With them (and supported attacks, Combat rules), the flags read the squares beside and behind alone, never the
    // kinds, so they are kept per pair of pieces, squares and the piece taken off (flagC); the whole fight is built only
    // when its kept table is missing, as it always was.
    const flagC = pairNeeds ? new Map() : null;
    let grid = null;
    const atSq = (r, c) => {
      if (!grid) { grid = new Array(view.rows * view.cols).fill(null); for (const q of view.pieces) if (q.alive && Engine.inBounds(view, q.r, q.c) && !grid[q.r * view.cols + q.c]) grid[q.r * view.cols + q.c] = q; }
      return grid[r * view.cols + c];
    };
    function outFast(att, def, a, d, attAt, defAt, gone) {
      let pk = 0;
      if (pairC) {
        pk = ((((idx.get(att.id) * NP + idx.get(def.id)) * NS + sqi(attAt)) * NS + sqi(defAt)) * NP + (gone ? idx.get(gone) + 1 : 0)) * 2 + packed(att, a, true);
        const tab = pairC.get(pk);
        if (tab) {
          const ti = TI[a] * NT + TI[d];
          let r = tab.r[ti];
          if (r < 0) { r = RIDX[Engine.outcome(a, d, tab.o)]; tab.r[ti] = r; }
          return r;
        }
      }
      const A = half(att, a, attAt, true, gone), D = half(def, d, defAt, false, gone);
      let flags = 0, o = null;
      if (pairNeeds) {
        const fk = (((idx.get(att.id) * NP + idx.get(def.id)) * NS + sqi(attAt)) * NS + sqi(defAt)) * NP + (gone ? idx.get(gone) + 1 : 0);
        const fl = flagC.get(fk);
        if (fl != null) flags = fl;
        else { flags = fightFlags(view, att, def, { attAt, defAt, gone }, atSq); flagC.set(fk, flags); }
      }
      const k = (A.uid * 65536 + D.uid) * 16 + flags;
      let tab = G.res.get(k);
      if (!tab) {
        if (pairNeeds && !o) o = Engine.fightPair(view, att, def, A, D, { attType: a, defType: d, attAt, defAt, gone });
        tab = { o: o || Engine.fightPair(view, att, def, A, D, {}), r: new Int8Array(NT * NT).fill(-1) }; G.res.set(k, tab);
      }
      if (pairC) pairC.set(pk, tab);
      const ti = TI[a] * NT + TI[d];
      let r = tab.r[ti];
      if (r < 0) { r = RIDX[Engine.outcome(a, d, tab.o)]; tab.r[ti] = r; }
      return r;
    }
    const slow = new Map();
    function outSlow(att, def, a, d, attAt, defAt, gone) {
      const pk = packed(att, a, true);
      const key = ((((idx.get(att.id) * NP + idx.get(def.id)) * NS + sqi(attAt)) * NS + sqi(defAt)) * NP + (gone ? idx.get(gone) + 1 : 0)) * 2 + pk;
      let o = slow.get(key);
      if (!o) { o = { o: Engine.fightOpts(view, att, def, { attType: a, defType: d, attAt, defAt, gone }), r: new Int8Array(NT * NT).fill(-1) }; slow.set(key, o); }
      const ti = TI[a] * NT + TI[d];
      let r = o.r[ti];
      if (r < 0) { r = RIDX[Engine.outcome(a, d, o.o)]; o.r[ti] = r; }
      return r;
    }
    // code: the outcome as an index into RCODE (0 attacker, 1 defender, 2 both, 3 capture).
    const code = posHeld ? outSlow : outFast;
    return { code, out: (att, def, a, d, attAt, defAt, gone) => RCODE[code(att, def, a, d, attAt, defAt, gone)] };
  }

  /* ---------- Sound play: the situation (docs/AI.md 3.7-3.8, P5) ----------
   * Everything here is read from the view alone: the turn and the limit, the shares of strength standing (public
   * counts), the falls, the masters' twist counters and wake, and the horrors' own (weighted) marks. */
  // Movers a side has left by the public counts: its army less its fallen movers, and a Kennel's pieces still waiting.
  function moversLeft(view, side) {
    const left = Object.assign({}, view.armies[side]);
    for (const p of view.pieces) if (p.owner === side && !p.alive && p.type) left[p.type] = (left[p.type] || 0) - 1;
    let n = 0;
    for (const t in left) if (INFO[t] && INFO[t].mover) n += Math.max(0, left[t]);
    const ken = view.mods[side] && view.mods[side].kennel;
    const waiting = Array.isArray(ken) ? ken.length : view.mods[side].kennelCount || 0;
    if (waiting) n += Math.max(0, waiting - (view.memo?.[side]?.kennel?.out || 0));
    return n;
  }
  function leftOf(view, side, t) {
    let n = (view.armies[side] && view.armies[side][t]) || 0;
    for (const p of view.pieces) if (p.owner === side && !p.alive && p.type === t) n--;
    return n;
  }
  // How many more horrors must fall before each twist fires.
  function twistsDue(view) {
    const out = [];
    if (view.side !== 'enemy') return out;
    const since = Engine.armyLoss(view, 'enemy') - (view.awake ? view.awakeLoss ?? Engine.halfArmy(view, 'enemy') : 0);
    for (const t of view.twists || []) if (t.every > 0) out.push({ kind: t.kind, k: Math.max(1, ((view.twistLoss?.[t.kind] || 0) + 1) * t.every - since) });
    return out;
  }
  /* Whether a fight plays any of the combat rules (js/combat.js; a public mod on either side). The pursuit's fixes and
   * the objectives' terms are read only then, so classic play is decision for decision what it was. */
  const combatHeld = view => !!(view && view.mods && (Engine.COMBAT_RULES || []).some(id => xon(view, 'enemy', id) || xon(view, 'player', id)));
  /* A profile as this fight plays it: where the fight plays the combat rules, the row's combat additions (its layers
   * joined, its search in place of the row's own; C.AI_SKILL rows 1-3); classic play keeps the row as it was. Resolved
   * once at each way in (scoreMoves, the search's job); a resolved profile carries no additions. */
  function profileFor(view, P) {
    if (!P || !P.combat) return P;
    if (!combatHeld(view)) return Object.assign({}, P, { combat: null });
    const layers = P.layers.slice();
    for (const l of P.combat.layers || []) if (layers.indexOf(l) < 0) layers.push(l);
    return Object.assign({}, P, { layers, search: P.combat.search || P.search, combat: null });
  }
  function situation(view, belief, P) {
    const me = view.side, opp = Engine.opponent(me);
    const L = new Set((P && P.layers) || []);
    const turn = view.turnCount || 0;
    const remaining = sd => 1 - Engine.armyLoss(view, sd) / Math.max(1, Engine.openingCount(view, sd));
    const T = 60 * Math.min(remaining(me), remaining(opp));
    const sMe = Engine.shareOfView(view, me), sOpp = Engine.shareOfView(view, opp);
    const ahead = me === 'enemy' ? sMe >= sOpp - 1e-9 : sMe > sOpp + 1e-9;
    // Hunting: they have narrowed the Lullaby down to a few pieces (at most huntN likelier than huntP, holding huntMass of
    // its chance between them).
    let cands = 0, mass = 0;
    for (const q of view.pieces) if (q.owner === opp && q.alive) { const b = Deduce.distOf(belief, q).banner || 0; if (b > CLOCK.huntP) { cands++; mass += b; } }
    const mMe = moversLeft(view, me), mOpp = moversLeft(view, opp);
    // Combat rules: also from turn ENDGAME.turn (docs/AI.md 3.8); classic play keeps the head-count alone.
    const endgame = L.has('endgame') && (mMe <= ENDGAME.movers || mOpp <= ENDGAME.movers || (turn >= ENDGAME.turn && combatHeld(view)));
    let phase = ((view.moves && view.moves[me]) || 0) < 6 ? 'opening' : 'middle';
    if (L.has('clock')) {
      if ((cands >= 1 && cands <= CLOCK.huntN && mass >= CLOCK.huntMass) || (!ahead && T < CLOCK.press)) phase = 'hunting';
    }
    // The 1s: gone once the falls show every one of them (the army's count, public); unknown while one may be hidden.
    const ones = leftOf(view, opp, 'assassin');
    const oneHidden = ones > 0 && view.pieces.some(q => q.owner === opp && q.alive && (Deduce.distOf(belief, q).assassin || 0) > 0 && !(q.revealed && q.type === 'assassin'));
    // A master's wake (public: the trigger and its count): one more of what wakes it, and it wakes.
    let wake = null;
    if (me === 'enemy' && view.wake && !view.awake) {
      const left = Engine.wakeLeft(view);
      if (left === 1) wake = view.wake.when;
    }
    return { T, turn, sMe, sOpp, lead: sMe - sOpp, ahead, behind: !ahead, cands, movers: { me: mMe, opp: mOpp }, endgame, phase,
      oneGone: ones <= 0, oneHidden, wake, due: L.has('twists') ? twistsDue(view) : [] };
  }
  /* A position as the horrors remember it (endgame's repetition, g.aiPlan.hist): every living piece and its square. */
  const posHash = (id, r, c) => Engine.hashOf(id, r, c);
  function positionKey(view) {
    let k = 0;
    for (const p of view.pieces) if (p.alive) k = (k ^ posHash(p.id, p.r, p.c)) >>> 0;
    return k;
  }

  /* Every legal move with the AI's one-ply score (higher is better for view.side).
   * opts.noise === false scores without the random jitter. */
  function scoreMoves(view, opts, moves = Engine.legalMoves(view, view.side)) {
    opts = opts || {};
    const rng = opts.rng || Math.random;
    const me = view.side, opp = Engine.opponent(me);
    if (!moves.length) return [];

    // A profile (docs/AI.md 2: the horrors' skill, from Run.aiProfile) turns on the layers; with none, the reference
    // scorer plays exactly as it did before the AI pass (the tests and the bots' yardstick, tools/playbot/ref-ai.js).
    const P = profileFor(view, opts.profile || null);
    const L = P ? new Set(P.layers) : null;
    const on = k => !!(L && L.has(k));
    const belief0 = beliefs(view);
    // base: the horrors' private prior on where the Volume stands reweights their copy of the marks (weighBeliefs).
    // memory: Lullaby squares the horrors' own views showed earlier this descent (opts.memo, Run's run.aiMemo.lull).
    const belief = on('base') ? weighBeliefs(view, belief0, P, opts.memo) : belief0;
    // Sound play (P5): the turn limit and the shares, the phase, the endgame, the 1s and the masters' twists.
    const S = P ? situation(view, belief, P) : null;
    // temper and answers (P8): the temperament from the horrors' own plan, the planner from the other side's public rules.
    const PL = P && opts.plan ? opts.plan : null;
    const tmp = on('temper') && PL && TEMPER[PL.temper] ? PL.temper : null;
    const ans = on('answers') ? answersOf(view, opp) : null;
    const pressT = tmp === 'patient' ? TEMPER.patient.press : CLOCK.press;
    const press = !!(S && on('clock') && S.behind && S.T < pressT);
    const hold = !!(S && on('clock') && S.phase === 'holding');
    const hunting = !!(S && S.phase === 'hunting');
    const aggrK = press ? 1 + (pressT - S.T) / CLOCK.aggrDiv : 1;
    const sevenOn = on('seven'), oneGone = !!(S && S.oneGone);
    const endOn = !!(S && on('endgame') && S.endgame);
    const due = (S && S.due) || [];
    const preShuffle = due.some(d => d.kind === 'shuffle' && d.k === 1);
    const mendSoon = due.some(d => d.kind === 'mend' && d.k <= TWIST.mend);
    const wake = S && on('twists') ? S.wake : null;
    const oppAlive = view.pieces.filter(p => p.owner === opp && p.alive);
    const distC = new Map();
    const dist = q => { let d = distC.get(q.id); if (!d) { d = Deduce.distOf(belief, q); distC.set(q.id, d); } return d; };
    const myBanner = view.pieces.find(p => p.owner === me && p.alive && p.type === 'banner');
    const turn = view.turnCount || 0;
    // The late lane's bar (docs/AI.md 3.3): an attack that is mostly a lottery on the Volume needs this chance of it.
    const tau = LULL.tau0 - LULL.tauFall * Math.min(1, turn / LULL.tauTurns);
    // moth: a moth's worth is what it may still learn, and the last one is kept back while the Lullaby is unplaced and a
    // lane runs to the other side's back row (docs/AI.md 3.4).
    let mothVal = null, reserve = false;
    if (on('moth')) {
      const hiddenOpp = oppAlive.filter(q => !q.revealed || (belief.pieces[q.id] && belief.pieces[q.id].doubted)).length;
      const mine = view.pieces.filter(q => q.owner === me && q.alive && q.type === 'runner').length;
      const sure = oppAlive.some(q => (dist(q).banner || 0) >= MOTH.reserveBar);
      reserve = mine > 0 && mine <= (P.reserveN || 1) && !sure && !hunting && laneColumns(view).length > 0;
      mothVal = MOTH.base + MOTH.perHidden * Math.min(1, hiddenOpp / 10) + (reserve ? MOTH.reserve : 0);
    }
    const val0 = makeValuer(view, !!P && combatHeld(view)), valMemo = {};
    const val = (t, o) => {
      const k = o + t; let x = valMemo[k];
      if (x === undefined) { x = mothVal != null && t === 'runner' && o === me ? mothVal : val0(t, o); valMemo[k] = x; }
      return x;
    };
    const byId = new Map();
    for (const p of view.pieces) byId.set(p.id, p);
    // One fight, through the engine's own builder (fightTable): att of type a on def of type d, either standing on
    // another square (attAt, defAt) and with one piece gone from the board (the target of the move being scored).
    const F = fightTable(view), code = F.code;
    const grid = new Array(view.rows * view.cols).fill(null);
    for (const q of view.pieces) if (q.alive && !grid[q.r * view.cols + q.c]) grid[q.r * view.cols + q.c] = q;
    const occ = (r, c) => grid[r * view.cols + c];

    function clearLine(r1, c1, r2, c2) {
      const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
      let r = r1 + dr, c = c1 + dc;
      while (r !== r2 || c !== c2) {
        if (Engine.isLake(view, r, c) || occ(r, c)) return false;
        r += dr; c += dc;
      }
      return true;
    }

    // The opponent's pieces that may move twice in its next turn by public rules (the Hobnailed Boots with a Forward!
    // left; the Fallen Officer’s Sword’s avengers): from two squares off, by an empty square between, they step and strike.
    // Combat rules (coord): a public relic that gives another piece of theirs an extra action after an ordinary move, or
    // begins their turn with one (extraTwice, Forward! aside), lets that piece take the turn's own action after it, so
    // any piece of theirs may step and strike; the Skirmishers' Side Drum lets their 1s and 2s alone (lowTwo).
    const dbl0 = Engine.doubleMovers ? Engine.doubleMovers(view, opp) : { all: false, ids: [] };
    const dbl = !dbl0.all && extraTwice(view, opp, oppAlive, true) ? Object.assign({}, dbl0, { all: true }) : dbl0;
    const lowTwo = !dbl.all && drumTwice(view, opp);
    // The Fallen Officer’s Sword chain (docs/STACKING.md 7.8) lets its avenger make dbl.times moves: from further off, it walks to an
    // empty square beside the target with the moves before its last, and strikes (a reach by steps, lakes and pieces
    // aside, from the view alone).
    const times = dbl.times || 2;
    const ownTwo = q => dbl.all || dbl.ids.indexOf(q.id) >= 0;
    const twoSteps = (q, r, c) => {
      const own = ownTwo(q);
      if (!own && !lowTwo) return false;
      const d = Math.abs(q.r - r) + Math.abs(q.c - c);
      if (d > 2 && (dbl.all || !own || d > times)) return false;
      for (const [dr, dc] of Engine.DIRS) {
        const mr = (d === 2 ? q.r : r) + dr, mc = (d === 2 ? q.c : c) + dc;
        const near = d === 2 ? Math.abs(mr - r) + Math.abs(mc - c) === 1 : Math.abs(mr - q.r) + Math.abs(mc - q.c) <= times - 1;
        if (near && Engine.inBounds(view, mr, mc) && !Engine.isLake(view, mr, mc) && !occ(mr, mc)) return true;
      }
      return false;
    };
    const reachOpp = Engine.stepReach;
    const oppMods = view.mods[opp];
    // Expected loss if my piece p stands at (r,c) and the opponent attacks it.
    // clock: the other side's Walking Engines (their doctrine, public) rest on even turns; on the turn they rest a 6 or 7
    // of theirs that is an engine strikes nothing (the rare turn nothing else of theirs could move is not counted).
    const oppRests = on('clock') && (((view.turnCount || 0) + (me === 'enemy' ? 1 : 0)) % 2 === 0);
    const restsOpp = (q, ty) => oppRests && Engine.rests(view.mods[opp] || {}, { type: ty, quirks: (q.revealed && q.quirks) || [] });
    // seven: the revealed 7 is priced at its whole worth where it stands in reach.
    const revK = p => (sevenOn && p.type === 'warlord' ? SEVEN.revealed : 0.85);
    /* Combat rules (coord): under coordinated turns the other side has two baseline actions by two different pieces, a
     * maneuver and a tactical action. One piece never moves twice (doubleMovers is unchanged), but one piece may step
     * out of a line so that another strikes down it: a line blocked by a single piece of theirs that may move and has
     * a free square off the line counts, at that piece's chance of being a mover. Off: never asked. */
    const coordOpp = !!(oppMods && oppMods.coord);
    function opener(r1, c1, r2, c2) {
      if (!coordOpp) return 0;
      const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
      let b = null;
      for (let r = r1 + dr, c = c1 + dc; r !== r2 || c !== c2; r += dr, c += dc) {
        if (Engine.isLake(view, r, c)) return 0;
        const o = occ(r, c);
        if (o) { if (b || o.owner !== opp) return 0; b = o; }
      }
      if (!b) return 0;
      // A free square beside it, off the line, to step to.
      const offs = dr ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
      const off = offs.some(([er, ec]) => Engine.inBounds(view, b.r + er, b.c + ec) && !Engine.isLake(view, b.r + er, b.c + ec) && !occ(b.r + er, b.c + ec));
      return off ? pMover(b) : 0;
    }
    function threatAt(r, c, p, revealed, ignoreId) {
      const v = val(p.type, me);
      let t = 0;
      const at = [r, c];
      for (const q of oppAlive) {
        if (q.id === ignoreId) continue;
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        let reach = 0, vault = 0, opened = 1;
        if (d === 1) reach = 1;
        else if (q.r === r || q.c === c) {
          if (clearLine(q.r, q.c, r, c)) reach = d;
          else if (d === 2 && oppMods.layLine) {
            const block = occ((q.r + r) / 2, (q.c + c) / 2);
            if (block && block.owner === opp && block.id !== ignoreId) vault = dist(block).mine || 0;
          }
        }
        // A step and then the attack: every mover can, so it counts as one square's reach (only their 1s and 2s, where
        // the Side Drum alone gives it: low).
        let low = false;
        if (d >= 2 && twoSteps(q, r, c)) { low = reach !== 1 && !ownTwo(q); reach = 1; }
        // Combat rules (coord): a line another piece of theirs may step out of first.
        if (coordOpp && !reach && !vault && d >= 2 && (q.r === r || q.c === c)) { opened = opener(q.r, q.c, r, c); if (opened > 0) reach = d; }
        if (!reach && !vault) continue;
        const dq = dist(q);
        let pr = 0;
        for (const ty in dq) {
          if (!INFO[ty].mover) continue;
          // Beyond one square: a runner, or a kind the other side's public rules let step that far (the pack's
          // dogs, Soft Shoes' 1s: Engine.stepReach).
          if (reach > 1 && reachOpp(oppMods, ty) < reach) continue;
          if (low && !LOW_KIND(ty) && !(d === 1 || ((q.r === r || q.c === c) && clearLine(q.r, q.c, r, c) && reachOpp(oppMods, ty) >= d))) continue;
          if (restsOpp(q, ty)) continue;
          const weight = dq[ty] * (reach ? 1 : vault) * opened;
          const res = code(q, p, ty, p.type, null, at, ignoreId);
          if (res === 0 || res === 3) pr += weight;
          else if (res === 2) pr += weight * 0.5;
        }
        t += pr;
      }
      return Math.min(t, 1) * v * (revealed ? revK(p) : hidW(p));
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

    // Each opponent piece's marks as parallel arrays (kind index, chance, mover, worth), kept for the call.
    const qArr = new Map();
    function arrOf(q) {
      let A = qArr.get(q.id);
      if (!A) {
        const dq = dist(q), ts = [], ps = [], mv = [], vo = [];
        for (const ty in dq) { ts.push(ty); ps.push(dq[ty]); mv.push(INFO[ty].mover ? 1 : 0); vo.push(ty === 'banner' ? 0 : val(ty, opp)); }
        A = { ts, ps, mv, vo, n: ts.length, banner: dq.banner || 0, walk: null };
        qArr.set(q.id, A);
      }
      return A;
    }
    // The pull toward a likely Lullaby: the reference's 2.2, and 0.8 on the weighted marks (docs/AI.md 3.3).
    // Hunting (clock) leans on it harder.
    const pull = on('base') ? 0.8 * (hunting ? CLOCK.huntPull : 1) : 2.2;
    // clock: behind near the limit every advance counts more; seven: once the 1s are gone the 7 presses twice as hard.
    const aggrOf = t => (AGGRESSION[t] || 0) * aggrK * (sevenOn && oneGone && t === 'warlord' ? SEVEN.aggr : 1);
    // temper: hungry pushes its lane, and its officers down it; patient keeps to its own half until the turns run short.
    const myHome = Engine.backRow(view, me);
    const officer = t => t === 'captain' || t === 'colonel' || t === 'major';
    const laneOn = tmp === 'hungry' && PL.lane != null;
    const keepHome = tmp === 'patient' && !(S && S.T <= TEMPER.patient.late);
    // answers: against the False-Bottomed Valise with a trade left, no pull closer than `from` squares to a likely Lullaby.
    const pullFrom = ans && ans.from ? ans.from : 0;
    // The sea (the Drowning Vault): the rows it takes soon.
    const vault = P && Engine.vaultOf ? Engine.vaultOf(view) : null;
    const seaRows = vault && vault.next != null && vault.next - Engine.armyLoss(view, 'player') <= SEA.ahead ? vault.rows : null;
    // Combat rules (the pursuit, ENDGAME): CR, the fight plays the combat rules (a profile's play only; classic play never
    // reads what follows from it). The pull toward a piece of theirs at ENDGAME.walkMin or more walks round water and
    // through their pieces at a cost (walkCost) instead of counting squares in a straight line.
    const CR = !!P && combatHeld(view);
    const shelfBlock = shelvesClosing(view, me);
    // The walks are kept with the view (WALKS: a decision scores the same view two or three times), checked against
    // where every piece stands and the round.
    let walkC = null;
    const walksKept = () => {
      if (!walkC) {
        let key = ((view.turnCount || 0) * 2 + (me === 'enemy' ? 1 : 0)) | 0;
        for (const x of view.pieces) key = (Math.imul(key, 31) + (x.alive ? x.r * view.cols + x.c + 1 : 0)) | 0;
        const W = WALKS.get(view);
        if (W && W.key === key) walkC = W.maps;
        else { walkC = new Map(); WALKS.set(view, { key, maps: walkC }); }
      }
      return walkC;
    };
    const walkTo = q => {
      walksKept();
      let D = walkC.get(q.id);
      if (!D) { D = walkInt(view, grid, q.r * view.cols + q.c, opp, shelfBlock, ENDGAME.guard); walkC.set(q.id, D); }
      return D;
    };
    /* Combat rules (the read of your habits, HABIT; docs/AI.md): which of your pieces do the work (habitsOf, the public
     * record alone) and the answer. A menace (a 6 or 7 of yours that does the work) is walked to by its counter, the
     * mover of mine likeliest to take it striking at the least cost (a 1 for a 7), and by each hidden mover it loses or
     * trades to striking (a martyr: the wall), and every other piece of mine keeps clearer of it. Against a swarm (your
     * 1s to 3s do the work) my officers press forward and are drawn to the small prey. Skill 0 reads at half weight. */
    const HB = CR ? habitsOf(view, belief) : null;
    const hbK = HB ? ((P.skill || 0) < 1 ? HABIT.skill0 : 1) : 0;
    let hbM = null, hbMid = null, hbCounter = null, hbWalls = null, hbD = null, hbWait = 1;
    if (HB && HB.menace) {
      const M = HB.menace.q, dM = dist(M);
      let vM = 0;
      for (const t in dM) if (INFO[t].mover) vM += dM[t] * val(t, opp);
      let best = null;
      hbWalls = new Set();
      for (const p of view.pieces) {
        if (p.owner !== me || !p.alive || p.r < 0 || !INFO[p.type].mover) continue;
        const vp = val(p.type, me);
        let take = 0, trade = 0, wall = 0;
        for (const t in dM) {
          const a = code(p, M, p.type, t);
          if (a === 0 || a === 3) take += dM[t]; else if (a === 2) trade += dM[t];
          const d = code(M, p, t, p.type);
          if (d === 1 || d === 2) wall += dM[t];
        }
        const gain = take * vM + (vM > vp ? trade * (vM - vp) : 0) - (1 - take - trade) * vp;
        if (gain > 0 && (!best || gain > best.gain + 1e-9)) best = { p, gain };
        if (!p.revealed && wall >= 0.5 && vp < vM) hbWalls.add(p.id);
      }
      hbM = HB.menace.m * hbK; hbMid = M.id;
      if (best) {
        hbCounter = best.p; hbWalls.delete(best.p.id);
        let beaten = 0;
        for (const t in dM) if (code(M, best.p, t, best.p.type) === 0) beaten += dM[t];
        if (beaten >= 0.5) hbWait = HABIT.wait;
      }
      if (hbCounter || hbWalls.size) hbD = walkTo(M);
    }
    // A swarm's answer: my officers (the 4s to 6s; the 7 at half while a 1 of yours may stand) are drawn to small prey.
    const hbS = HB ? HB.swarm * hbK : 0;
    const hbOfficer = t => (INFO[t].rank >= 4 && INFO[t].rank <= 6 ? 1 : t === 'warlord' ? (oneGone ? 1 : 0.5) : 0);
    // And a hunter for each of your busiest small pieces come into my half (HABIT.huntN, by their work; not a likely
    // runner, which no officer catches): the nearest officer of mine (the 7 once your 1s are gone) that takes it striking
    // at HABIT.sure or more, one each, walks to it at HABIT.hunt a square times the swarm and the chance it is small.
    let hbHunts = null;
    if (hbS > 0) {
      hbHunts = new Map();
      const mine = r => Math.abs(r - myHome) < view.rows / 2;
      const targets = oppAlive.filter(q => q.r >= 0 && mine(q.r) && (HB.act.get(q.id) || 0) > 0 && (HB.low.get(q.id) || 0) >= HABIT.small && (dist(q).runner || 0) < 0.5)
        .sort((a, b) => (HB.act.get(b.id) - HB.act.get(a.id)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, HABIT.huntN);
      for (const q of targets) {
        const dq = dist(q), D = walkTo(q);
        let best = null, bc = Infinity;
        for (const p of view.pieces) {
          if (p.owner !== me || !p.alive || p.r < 0 || hbOfficer(p.type) < 1 || hbHunts.has(p.id) || (hbCounter && p.id === hbCounter.id)) continue;
          let beat = 0;
          for (const t in dq) { const a = code(p, q, p.type, t); if (a === 0 || a === 3) beat += dq[t]; }
          const c = D[p.r * view.cols + p.c];
          if (beat >= HABIT.sure && c < bc) { bc = c; best = p; }
        }
        if (best && bc < Infinity) hbHunts.set(best.id, { D, w: HABIT.hunt * hbS * (HB.low.get(q.id) || 0) });
      }
    }
    function positional(r, c, p, goneId) {
      if (!INFO[p.type].mover) return 0;
      const prog = me === 'enemy' ? r : view.rows - 1 - r;
      const hbO = hbS > 0 ? hbOfficer(p.type) : 0;
      let v = aggrOf(p.type) * prog - dispatchRisk(r, c, p);
      if (seaRows && seaRows.indexOf(r) >= 0) v -= SEA.k * val(p.type, me);
      if (laneOn && c === PL.lane) { v += aggrOf(p.type) * prog * (TEMPER.hungry.lane - 1); if (officer(p.type)) v += TEMPER.hungry.officer * prog; }
      if (keepHome && Math.abs(r - myHome) > TEMPER.patient.rows) v -= TEMPER.patient.far;
      const at = [r, c], myVal = val(p.type, me);
      for (const q of oppAlive) {
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        if (d === 0) continue;
        const w = 1 / (d + 0.5);
        const Q = arrOf(q);
        if (CR && Q.banner >= ENDGAME.walkMin) {
          const dw = (Q.walk || (Q.walk = walkTo(q)))[r * view.cols + c], dp = dw < Infinity ? dw : d;
          v += Q.banner * pull * (dp < pullFrom ? 1 / (pullFrom + 0.5) : 1 / (dp + 0.5));
        } else v += Q.banner * pull * (d < pullFrom ? 1 / (pullFrom + 0.5) : w);
        if (q.id === goneId) continue;
        let prey = 0, danger = 0, win = 0, lose = 0;
        for (let i = 0; i < Q.n; i++) {
          const ty = Q.ts[i], pr = Q.ps[i];
          const res = code(p, q, p.type, ty, at, null, goneId);
          if (res === 0) { if (ty !== 'banner') prey += pr * Q.vo[i]; win += pr; }
          else if (res === 3) win += pr;
          else if (res === 1) lose += pr;
          if (Q.mv[i] && code(q, p, ty, p.type, null, at, goneId) === 0) danger += pr;
        }
        // The read of your habits: a swarm's small prey draws my officers more; a menace is feared more by all but its
        // counter and walls (each 1 with no read).
        const preyK = hbO > 0 ? 1 + HABIT.prey * hbS * hbO * (HB.low.get(q.id) || 0) : 1;
        const fearK = q.id === hbMid && p.id !== (hbCounter && hbCounter.id) && !hbWalls.has(p.id) ? 1 + HABIT.fear * hbM : 1;
        v += prey * 0.25 * w * preyK;
        v -= danger * myVal * 0.12 * w * fearK;
        if (myBanner) {
          const db = Math.abs(q.r - myBanner.r) + Math.abs(q.c - myBanner.c);
          if (db <= 3) v += (win - lose) * 1.2 * w * (4 - db) / 3;
        }
      }
      return v;
    }

    // hunt: what the player can know of my pieces, from public fields only (playerKnows): a piece the player already
    // knows has no cover to keep, and stands as exposed as a revealed one (docs/AI.md 3.6).
    const PK = on('hunt') || on('guard') ? playerKnows(view) : null;
    const myKinds = Object.keys(view.armies[me]).filter(t => (view.armies[me][t] || 0) > 0).length;
    const Hmax = Math.max(1, Math.log2(Math.max(2, myKinds)));
    const hC = new Map();
    const Hp = p => { let h = hC.get(p.id); if (h === undefined) { h = PK ? entropy(Deduce.distOf(PK, asPlayerSees(view, p))) : Hmax; hC.set(p.id, h); } return h; };
    const hidW = p => (on('hunt') ? HUNT.dangerHidden + HUNT.dangerKnown * (1 - Math.min(1, Hp(p) / Hmax)) : 0.45);
    // The cover a hidden piece keeps: nothing before the master's own shuffle (twists); halved when behind near the limit
    // (clock); the hidden 7's dearer while a 1 of theirs may be anywhere (bluff); a little less once the Jemmy is spent.
    const sevenHide = on('bluff') && S && S.oneHidden;
    const jemmySpent = !!(P && view.mods[opp] && view.mods[opp].jemmy && view.uses && view.uses[opp] && (view.uses[opp].jemmy || 0) <= 0);
    const myBackRow = Engine.backRow(view, me);
    const hideOf = p => {
      if (preShuffle && on('twists')) return 0;
      let h = (p.type === 'warlord' && sevenHide ? BLUFF.sevenHide : HIDE_COST[p.type] || 0) * (on('hunt') ? Math.min(1, Hp(p) / Hmax) : 1);
      if (press) h *= 0.5;
      if (jemmySpent && p.r !== myBackRow) h *= SIGN.jemmy;
      return h;
    };
    // The value of information by rank (docs/AI.md 3.3): what a fight would teach, by how far the target's worth is
    // spread, nearer my officers and Volume and on a piece that has moved; nothing for a likely Volume (that is the
    // capture's own term).
    const myGuards = view.pieces.filter(p => p.owner === me && p.alive && (p.type === 'warlord' || p.type === 'captain' || p.type === 'banner'));
    // What a fight teaches, by the planner (what is learned may be hidden again; the Asylum's moves tell nothing) and a
    // searching temperament's cheap pieces.
    const voiK = p => (ans ? ans.voi : 1) * (tmp === 'searching' && p.type !== 'runner' && val(p.type, me) <= TEMPER.searching.cheap ? TEMPER.searching.voi : 1);
    // A kill of a kind the other side stands up again (the Draft Wheel’s 1s and 2s, Overhaul's machines) is worth less.
    const killK = t => (ans ? (INFO[t] && INFO[t].rank <= 2 && INFO[t].mover ? ans.low : 1) * (ans.machines && ans.machines.indexOf(t) >= 0 ? ans.mach : 1) : 1);
    function voi(q, dq) {
      let mu = 0, sp = 0;
      for (const t in dq) mu += dq[t] * Math.min(val(t, opp), 7);
      for (const t in dq) sp += dq[t] * Math.abs(Math.min(val(t, opp), 7) - mu);
      const near = myGuards.some(g => Math.abs(g.r - q.r) + Math.abs(g.c - q.c) <= 2);
      return VOI.k * (1 - (dq.banner || 0)) * sp * (1 + (near ? VOI.near : 0) + (q.moved ? VOI.moved : 0));
    }
    // The chance a piece of theirs is a mover, and a kind that can step d squares (Engine.stepReach).
    const pMover = q => { const dq = dist(q); let m = 0; for (const t in dq) if (INFO[t].mover) m += dq[t]; return m; };
    const pReach = (q, d) => { const dq = dist(q); let m = 0; for (const t in dq) if (INFO[t].mover && reachOpp(oppMods, t) >= d) m += dq[t]; return m; };
    // guard (docs/AI.md 3.6): exposure is the sum over their pieces of the chance each can stand beside my Volume (or
    // strike it) next turn, by a step or a clear line, on the board as a move leaves it. K is how far the player can
    // know where my Volume stands (the player model), never less than GUARD.kMin.
    const adjOf = sq => { const out = []; for (const [dr, dc] of Engine.DIRS) { const r = sq.r + dr, c = sq.c + dc; if (Engine.inBounds(view, r, c) && !Engine.isLake(view, r, c)) out.push([r, c]); } return out; };
    const adjV = myBanner ? adjOf(myBanner) : [];
    const Kv = myBanner && PK ? Math.max(GUARD.kMin, Deduce.distOf(PK, asPlayerSees(view, myBanner)).banner || 0) : GUARD.kMin;
    function exposure(from, to, mover, gone, adj) {
      adj = adj || adjV;
      if (!myBanner && adj === adjV) return 0;
      const occ2 = (r, c) => { const i = r * view.cols + c; if (i === to) return mover; if (i === from) return null; return grid[i]; };
      const line = (r1, c1, r2, c2) => {
        const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
        for (let r = r1 + dr, c = c1 + dc; r !== r2 || c !== c2; r += dr, c += dc) if (Engine.isLake(view, r, c) || occ2(r, c)) return false;
        return true;
      };
      let e = 0;
      for (const q of oppAlive) {
        if (q.id === gone) continue;
        const pm = pMover(q);
        if (!pm) continue;
        let best = 0;
        for (const [r, c] of adj) {
          const o = occ2(r, c);
          if (o && o.id === q.id) { best = pm; break; }
          if (o) continue;
          const d = Math.abs(q.r - r) + Math.abs(q.c - c);
          if (d === 1) best = Math.max(best, pm);
          else if ((q.r === r || q.c === c) && line(q.r, q.c, r, c)) best = Math.max(best, pReach(q, d));
        }
        e += best;
      }
      return e;
    }
    const exp0 = on('guard') ? exposure(-1, -1, null, null) : 0;
    // A piece strapped down (the Restraint: heldTill, public) neither moves nor strikes, so it guards nothing.
    const heldNow = o => Engine.heldNow(view, o);
    const guarded = (from, to, mover) => adjV.some(([r, c]) => {
      const i = r * view.cols + c, o = i === to ? mover : i === from ? null : grid[i];
      return o && o.owner === me && INFO[o.type] && INFO[o.type].mover && !(P && heldNow(o));
    });
    // bluff: the decoy nests are guarded as the Volume is, at BLUFF.feint, while their piece still stands hidden, so
    // guarding points at no one nest.
    const plan = P && opts.plan && opts.plan.roles ? opts.plan : null;
    const feints = [];
    if (on('bluff') && on('guard') && plan && Array.isArray(plan.nests)) for (const n of plan.nests) {
      const o = occ(n.r, n.c);
      if (!o || o.owner !== me || o.revealed || o.type === 'banner') continue;
      const adj = adjOf(n);
      feints.push({ adj, e0: exposure(-1, -1, null, null, adj) });
    }
    const threatNear = myBanner ? oppAlive.some(q => pMover(q) >= 0.5 && Math.abs(q.r - myBanner.r) + Math.abs(q.c - myBanner.c) <= GUARD.near) : false;
    // answers: the Lantern's and Steel's free probes, the Shaft beside water: the Volume is guarded closer.
    const nearWater = myBanner && Engine.DIRS.some(([dr, dc]) => Engine.inBounds(view, myBanner.r + dr, myBanner.c + dc) && Engine.isLake(view, myBanner.r + dr, myBanner.c + dc));
    const guardK = ans ? ans.guard * (nearWater ? ans.water : 1) : 1;
    function guardCost(p, m) {
      if (!myBanner || p.type === 'banner') return 0;
      const from = p.r * view.cols + p.c, to = m.r * view.cols + m.c;
      let v = 0;
      if (on('guardFlat') && threatNear && !guarded(from, to, p)) v -= GUARD.flat;
      const tk = 1;
      if (on('guard')) v -= (exposure(from, to, p, m.attack || null) - exp0) * VOLUME_WORTH * GUARD.k * Kv * tk * guardK;
      for (const f of feints) v -= (exposure(from, to, p, m.attack || null, f.adj) - f.e0) * VOLUME_WORTH * GUARD.k * Kv * BLUFF.feint;
      return v;
    }
    /* Combat rules (the Volume's lethal danger, VGUARD; a profile's play only, classic play never asks): the chance a
     * piece of theirs can strike my Volume within its next turn, on the board as a move leaves it. One move: beside it,
     * or a clear line a kind of it can run. Two moves of one piece, where the other side may make them (its public
     * double movers, or under two actions a turn a Forward! left: the march's extra move and the turn's own action):
     * a step or a run to an empty square beside the Volume, a run to a square a second run strikes it from, or a piece
     * of mine beside it beaten first (by my own knowledge of that piece's kind). Each piece's chance is the mass of its
     * kinds that can; the pieces' chances join as independent. A move is weighed by how far it raises or lowers that
     * chance, at the Volume's worth times the chance the player strikes it (the player model, never under VGUARD.kMin);
     * a quiet step that sets a piece beside such a raider, able to beat it, earns VGUARD.prep of the danger it may end. */
    const VG = P && CR && myBanner && on('guard') ? (() => {
      const fwdLeft = extraTwice(view, opp, oppAlive);
      const twice = q => dbl.all || fwdLeft || dbl.ids.indexOf(q.id) >= 0;
      // A relic that gives it every turn (extraTwice, Forward! aside): a raider k moves off arrives in k/2 turns, not k-1.
      const every = extraTwice(view, opp, oppAlive, true);
      const arrive = (w, two) => (every ? Math.ceil(w / 2) : w - two);
      const V = myBanner, cols = view.cols, vi = V.r * cols + V.c;
      // Combat rules (the Shifting Shelves): the shelving that opens as my turn ends is open when they move.
      const opening = shelvesOpening(view, me);
      const lakeV = (r, c) => Engine.isLake(view, r, c) && !(opening && opening.has(r * cols + c));
      const adjV2 = [];
      for (const [dr, dc] of Engine.DIRS) { const r = V.r + dr, c = V.c + dc; if (Engine.inBounds(view, r, c) && !lakeV(r, c)) adjV2.push([r, c]); }
      const kv = Math.max(VGUARD.kMin, Kv);
      return { V, cols, vi, adjV2, twice, every, arrive, lakeV, W: VOLUME_WORTH * kv, per: null, L0: 0 };
    })() : null;
    // The fight's outcome code by the two pieces and their kinds, where they stand (the Volume's terms ask it often, and
    // a square or two off changes only a supporter's count: weighed from where the pieces stand now).
    const vgCodeC = new Map();
    const vgCode = (a, d, at, dt) => {
      const k = a.id + '>' + d.id + ':' + at + ':' + dt;
      let x = vgCodeC.get(k);
      if (x === undefined) { x = code(a, d, at, dt, null, null, null); vgCodeC.set(k, x); }
      return x;
    };
    // touch: a set that gathers every square the count looked at (the baseline's: a move that changes none of them
    // changes nothing).
    function lethal(F, T, mover, gone, perOut, touch) {
      const { V, cols, adjV2, twice, lakeV } = VG;
      const at = i => { if (touch) touch.add(i); if (i === T) return mover; if (i === F) return null; const o = grid[i]; return o && o.id === gone ? null : o; };
      const lineClear = (r1, c1, r2, c2, skip) => {
        const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
        for (let r = r1 + dr, c = c1 + dc; r !== r2 || c !== c2; r += dr, c += dc) {
          if (lakeV(r, c)) return false;
          const i = r * cols + c;
          if (i !== skip && at(i)) return false;
        }
        return true;
      };
      let keep = 1;
      for (const q of oppAlive) {
        if (q.id === gone || q.r < 0) continue;
        const dV = Math.abs(q.r - V.r) + Math.abs(q.c - V.c);
        const dq = dist(q), qi = q.r * cols + q.c;
        const two = twice(q);
        let anyFar = false;
        for (const ty in dq) if (INFO[ty].mover && reachOpp(oppMods, ty) > 1) { anyFar = true; break; }
        if (dV > (two ? 3 : 1) && !anyFar) continue;
        let L = 0;
        for (const ty in dq) {
          const pr = dq[ty];
          if (!pr || !INFO[ty].mover || restsOpp(q, ty)) continue;
          const reach = reachOpp(oppMods, ty);
          // One move: a strike from beside it, or down a clear line it can run.
          let can = dV === 1 || ((q.r === V.r || q.c === V.c) && dV <= reach && lineClear(q.r, q.c, V.r, V.c, -1));
          if (!can && two) {
            // A step or a run to an empty square beside the Volume, or a piece of mine there beaten first.
            for (const [r, c] of adjV2) {
              const i = r * cols + c, o = at(i), d = Math.abs(q.r - r) + Math.abs(q.c - c);
              if (d === 0) continue;
              const one = d === 1 || ((q.r === r || q.c === c) && d <= reach && lineClear(q.r, q.c, r, c, -1));
              if (!one) continue;
              if (!o) { can = true; break; }
              if (o.owner === me && o.type !== 'banner' && vgCode(q, o, ty, o.type) === 0) { can = true; break; }
            }
            // Two runs: along a clear line to a square from which a second line strikes the Volume.
            if (!can && reach > 1) {
              for (const [dr, dc] of Engine.DIRS) {
                for (let k = 1; k <= reach && !can; k++) {
                  const r = q.r + dr * k, c = q.c + dc * k;
                  if (!Engine.inBounds(view, r, c) || lakeV(r, c) || at(r * cols + c)) break;
                  const d2 = Math.abs(r - V.r) + Math.abs(c - V.c);
                  if ((r === V.r || c === V.c) && d2 <= reach && lineClear(r, c, V.r, V.c, qi)) can = true;
                }
                if (can) break;
              }
            }
          }
          if (can) L += pr;
        }
        L = Math.min(1, L);
        if (perOut && L > 0) perOut.push({ q, L });
        keep *= 1 - L;
      }
      return 1 - keep;
    }
    /* The approach (the same layer): a piece of theirs that can arrive, within its next turn, on a square from which it
     * would strike my Volume the turn after (beside it, or down a clear line a kind of it can run), gives me one turn to
     * answer. The danger is an arrival I could not answer: no mover of mine beside that square that beats or trades it
     * there, and, for a strike down a line, none beside a square of that line to block it. An arrival is a move to an
     * empty square or onto a piece of mine it beats, or two moves of one piece where it may make them (VG.twice: the
     * lethal term counts those that can strike as well). Each piece's chance is the mass of its kinds that can arrive so;
     * the pieces' chances join as independent. */
    function approach(F, T, mover, gone, touch) {
      const { V, cols, twice, lakeV } = VG;
      const at = i => { if (touch) touch.add(i); if (i === T) return mover; if (i === F) return null; const o = grid[i]; return o && o.id === gone ? null : o; };
      const open = (r, c) => Engine.inBounds(view, r, c) && !lakeV(r, c);
      const lineClear = (r1, c1, r2, c2, skip) => {
        const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
        for (let r = r1 + dr, c = c1 + dc; r !== r2 || c !== c2; r += dr, c += dc) {
          if (lakeV(r, c)) return false;
          const i = r * cols + c;
          if (i !== skip && at(i)) return false;
        }
        return true;
      };
      const myMover = o => o && o.owner === me && o.type !== 'banner' && INFO[o.type] && INFO[o.type].mover && !heldNow(o);
      // The squares a kind of this reach strikes the Volume from, each with the squares between it and the Volume.
      const strikeC = new Map();
      const strikeOf = reach => {
        let out = strikeC.get(reach);
        if (out) return out;
        out = [];
        for (const [dr, dc] of Engine.DIRS) {
          const between = [];
          for (let k = 1; k <= reach; k++) {
            const r = V.r + dr * k, c = V.c + dc * k;
            if (!open(r, c)) break;
            out.push({ r, c, i: r * cols + c, between: between.slice() });
            if (at(r * cols + c)) break;
            between.push([r, c]);
          }
        }
        strikeC.set(reach, out);
        return out;
      };
      // Whether a mover of mine beside (r, c) beats or trades a piece of kind ty standing there (other than `taken`).
      const answered = (q, ty, r, c, taken) => {
        for (const [dr, dc] of Engine.DIRS) {
          const r2 = r + dr, c2 = c + dc;
          if (!Engine.inBounds(view, r2, c2)) continue;
          const g = at(r2 * cols + c2);
          if (!myMover(g) || g === taken) continue;
          const res = vgCode(g, q, g.type, ty);
          if (res === 0 || res === 2 || res === 3) return true;
        }
        return false;
      };
      const blocked = (between, taken) => between.some(([r, c]) => Engine.DIRS.some(([dr, dc]) => {
        const r2 = r + dr, c2 = c + dc;
        if (!Engine.inBounds(view, r2, c2)) return false;
        const g = at(r2 * cols + c2);
        return myMover(g) && g !== taken;
      }));
      // One move of a kind of this reach from (r1, c1) to (r2, c2), the board as it stands (skip: the mover's own square).
      const oneTo = (r1, c1, r2, c2, reach, skip) => {
        const d = Math.abs(r1 - r2) + Math.abs(c1 - c2);
        return d === 1 || ((r1 === r2 || c1 === c2) && d <= reach && lineClear(r1, c1, r2, c2, skip));
      };
      // A step or a run to an empty square, then one move to s (the first move's square left behind).
      const viaOne = (q, qi, s, reach) => {
        for (const [dr, dc] of Engine.DIRS) {
          for (let k = 1; k <= reach; k++) {
            const r1 = q.r + dr * k, c1 = q.c + dc * k;
            if (!open(r1, c1) || at(r1 * cols + c1)) break;
            if (oneTo(r1, c1, s.r, s.c, reach, qi)) return true;
          }
        }
        return false;
      };
      let keep = 1;
      for (const q of oppAlive) {
        if (q.id === gone || q.r < 0) continue;
        const two = twice(q), dq = dist(q), qi = q.r * cols + q.c;
        let pa = 0;
        for (const ty in dq) {
          const pr = dq[ty];
          if (!pr || !INFO[ty].mover || restsOpp(q, ty)) continue;
          const reach = reachOpp(oppMods, ty);
          for (const s of strikeOf(reach)) {
            const d = Math.abs(q.r - s.r) + Math.abs(q.c - s.c);
            if (d === 0) continue;
            if (reach <= 1 && d > (two ? 2 : 1)) continue;
            const o = at(s.i);
            let taken = null;
            if (o) {
              // Onto a piece of mine it beats there: one move, from beside it or down a clear line, or, where it may make
              // two, a step or a run to an empty square first.
              if (o.owner !== me || o.type === 'banner') continue;
              if (!oneTo(q.r, q.c, s.r, s.c, reach, -1) && !(two && viaOne(q, qi, s, reach))) continue;
              if (vgCode(q, o, ty, o.type) !== 0) continue;
              taken = o;
            } else {
              const arrive = oneTo(q.r, q.c, s.r, s.c, reach, -1) || (two && viaOne(q, qi, s, reach));
              if (!arrive) continue;
            }
            if (answered(q, ty, s.r, s.c, taken)) continue;
            if (s.between.length && blocked(s.between, taken)) continue;
            pa += pr;
            break;
          }
        }
        keep *= 1 - Math.min(1, pa);
      }
      return 1 - keep;
    }
    /* The race (the same layer): a piece of theirs VGUARD.depth turns or fewer from a square beside my Volume, but more
     * than one (the approach and the lethal term count the nearer ones), wins the race there unless a mover of mine
     * that beats or trades it can stand beside that square, or on it, before it strikes. Its walk: steps, or the runs of
     * a kind that runs, round water and through its own side's pieces, ending on a piece of mine (the square beside the
     * Volume it takes by beating what stands there); a turn less with two moves of one piece (VG.twice). Mine: round
     * water and through my own pieces that step aside (never my Volume or a trap), ending on one of theirs. Each raider's danger is, for each of its two kinds of
     * walk (stepping, running), the mass of those kinds times the worst square: the chance it beats what stands there,
     * times the chance no mover of mine in time beats or trades it, VGUARD.decay a turn further off; the raiders join as
     * independent. A move changes only its mover's own walk (or takes a raider off, or the mover). */
    const RACE = VG ? (() => {
      const { cols, lakeV } = VG, rows = view.rows, N = rows * cols, INF = 99;
      const entries = VG.adjV2.map(([r, c]) => r * cols + c);
      // Each square: 1 water, 2 a piece of mine that can step aside, 3 one that cannot (the Volume, a trap that cannot
      // walk), 4 a piece of theirs, 0 empty.
      const sq = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const r = Math.floor(i / cols), c = i % cols, o = grid[i];
        sq[i] = lakeV(r, c) ? 1 : !o ? 0 : o.owner === me ? (INFO[o.type] && INFO[o.type].mover ? 2 : 3) : 4;
      }
      // A walk from square s of up to `limit` turns: mine (side 0) through my pieces that step aside, onto theirs; theirs
      // (side 1) through their own, onto mine; runs of up to `reach` over empty squares. My Volume and my traps that
      // cannot walk are walls to mine: no square a defender of mine can stand on, so none it answers from.
      function walk(s, side, reach, limit) {
        const d = new Int8Array(N).fill(INF), q = [s];
        d[s] = 0;
        for (let k = 0; k < q.length; k++) {
          const i = q[k], nd = d[i] + 1;
          if (nd > limit) continue;
          const r = Math.floor(i / cols), c = i % cols;
          for (let dir = 0; dir < 4; dir++) {
            const dr = dir === 0 ? -1 : dir === 1 ? 1 : 0, dc = dir === 2 ? -1 : dir === 3 ? 1 : 0;
            let r2 = r, c2 = c;
            for (let j = 1; j <= reach; j++) {
              r2 += dr; c2 += dc;
              if (r2 < 0 || c2 < 0 || r2 >= rows || c2 >= cols) break;
              const i2 = r2 * cols + c2, t = sq[i2];
              if (t === 1 || (side === 0 && t === 3)) break;
              if (d[i2] > nd) { d[i2] = nd; if (t === 0 || (side === 0 ? t === 2 : t === 4)) q.push(i2); }
              if (t) break;
            }
          }
        }
        return d;
      }
      // A mover of mine is in time only from within this many squares of the Volume (a walk is never shorter than the
      // squares between, and a square beside the Volume is one from it).
      const near = i => Math.abs(Math.floor(i / cols) - VG.V.r) + Math.abs(i % cols - VG.V.c) <= VGUARD.depth + 1;
      const isMover = g => g && g.owner === me && g.type !== 'banner' && INFO[g.type] && INFO[g.type].mover && !heldNow(g);
      const defenders = view.pieces.filter(g => g.alive && g.r >= 0 && isMover(g));
      const dWalk = new Map();
      for (const g of defenders) { const i = g.r * cols + g.c; if (near(i)) dWalk.set(g.id, walk(i, 0, 1, VGUARD.depth - 1)); }
      // A defender's turns to stand beside entry e, or on it.
      const reachE = (d, e) => {
        let m = d[e];
        const r = Math.floor(e / cols), c = e % cols;
        for (const [dr, dc] of Engine.DIRS) { const r2 = r + dr, c2 = c + dc; if (Engine.inBounds(view, r2, c2)) m = Math.min(m, d[r2 * cols + c2]); }
        return m;
      };
      const raiders = [];
      for (const q of oppAlive) {
        if (q.r < 0) continue;
        const dq = dist(q), cls = [{ m: 0, kinds: [] }, { m: 0, kinds: [] }];
        let far = 1;
        for (const ty in dq) {
          if (!dq[ty] || !INFO[ty].mover) continue;
          const reach = reachOpp(oppMods, ty), k = reach > 1 ? 1 : 0;
          cls[k].m += dq[ty]; cls[k].kinds.push(ty);
          if (reach > far) far = reach;
        }
        if (cls[0].m + cls[1].m <= 0) continue;
        const two = VG.twice(q) ? 1 : 0, qs = q.r * cols + q.c;
        const out = { q, cls: [] };
        for (let k = 0; k < 2; k++) {
          if (cls[k].m <= 0) continue;
          const w = walk(qs, 1, k ? far : 1, VG.every ? 2 * VGUARD.depth : VGUARD.depth + two);
          const ent = [];
          for (const e of entries) {
            const A = VG.arrive(w[e], two);
            if (w[e] >= INF || A < 2 || A > VGUARD.depth) continue;
            // The chance it takes what stands there (mine: by my own knowledge of it).
            const o = grid[e];
            let pass = 1;
            if (o && o.owner === me) {
              let b = 0;
              for (const ty of cls[k].kinds) if (vgCode(q, o, ty, o.type) === 0) b += dq[ty];
              pass = b / cls[k].m;
            } else if (o) pass = 1;
            if (pass > 0) ent.push({ e, A, pass, oid: o && o.owner === me ? o.id : null });
          }
          if (ent.length) out.cls.push({ k, m: cls[k].m, kinds: cls[k].kinds, ent });
        }
        if (out.cls.length) raiders.push(out);
      }
      // The chance a defender beats or trades a raider of these kinds.
      const beatC = new Map();
      const beats = (g, q, C) => {
        const { kinds, m } = C, key = g.id + '|' + q.id + '|' + C.k;
        let x = beatC.get(key);
        if (x === undefined) {
          const dq = dist(q);
          x = 0;
          for (const ty of kinds) { const res = vgCode(g, q, g.type, ty); if (res === 0 || res === 2 || res === 3) x += dq[ty]; }
          x /= m;
          beatC.set(key, x);
        }
        return x;
      };
      return { raiders, defenders, dWalk, walk, reachE, beats, near };
    })() : null;
    // The race's danger with the mover's walk from T (T < 0: the mover gone), and the raider `gone` taken off.
    function race(T, mover, gone) {
      if (!RACE || !RACE.raiders.length) return 0;
      const { raiders, defenders, dWalk, walk, reachE, beats, near } = RACE;
      const isDef = mover && defenders.indexOf(mover) >= 0;
      const mw = isDef && T >= 0 && near(T) ? walk(T, 0, 1, VGUARD.depth - 1) : null;
      let keep = 1;
      for (const R of raiders) {
        if (R.q.id === gone) continue;
        let dq = 0;
        for (const C of R.cls) {
          let worst = 0;
          for (const E of C.ent) {
            let safe = 0;
            for (const g of defenders) {
              if (g.id === E.oid) continue;
              let d;
              if (mover && g.id === mover.id) d = mw; else d = dWalk.get(g.id);
              if (!d) continue;
              if (reachE(d, E.e) > E.A - 1) continue;
              const b = beats(g, R.q, C);
              if (b > safe) safe = b;
              if (safe >= 1) break;
            }
            const v = E.pass * (1 - safe) * Math.pow(VGUARD.decay, E.A - 2);
            if (v > worst) worst = v;
          }
          dq += C.m * worst;
        }
        keep *= 1 - Math.min(1, dq);
      }
      return 1 - keep;
    }
    /* The keeper (the same layer): a piece of theirs whose kind I know (shown, or marked one kind at VGUARD.known) that
     * walks to a square beside my Volume in 2 to VGUARD.horizon turns (a way in: not one a piece of mine it does not
     * beat holds) needs one of my movers that beats or trades it there in time: beside that way in, or on it, a turn
     * before it arrives there (the race's timing, past the race's depth and from anywhere on the board). Each way in is
     * read by its own arrival: its lateness (the turns my nearest answer is late, over VGUARD.keepSpan, at most 1),
     * VGUARD.keepDecay a turn further off; the piece takes the way I answer latest, so a piece counts half its worst way
     * and half the mean of its ways (an answer to one of two counts), times its mass, summed. One already beside my
     * Volume or a move from a way in (the lethal and approach counts weigh its strike) is chased instead: my nearest
     * answer's turns to stand beside it, over VGUARD.chase, at most 1. A piece no mover of mine answers is none of the
     * keeper's. A move changes only its mover's own walk (or takes the piece off, or the mover). */
    const KEEPER = RACE ? (() => {
      const { cols } = VG, INF = 99, horizon = VGUARD.horizon;
      const entries = VG.adjV2.map(([r, c]) => r * cols + c);
      const raiders = [], walks = new Map();
      const walkOf = (g, i) => { const k = g.id + '@' + i; let d = walks.get(k); if (!d) { d = RACE.walk(i, 0, 1, horizon); walks.set(k, d); } return d; };
      for (const q of oppAlive) {
        if (q.r < 0) continue;
        const dq = dist(q);
        let top = null, tm = 0;
        for (const ty in dq) if (dq[ty] > tm) { tm = dq[ty]; top = ty; }
        if (!top || !INFO[top].mover || tm < VGUARD.known || restsOpp(q, top)) continue;
        const two = VG.twice(q) ? 1 : 0, reach = reachOpp(oppMods, top);
        const w = RACE.walk(q.r * cols + q.c, 1, reach, VG.every ? 2 * horizon : horizon + two);
        let tR = INF;
        const ways = [];
        for (const e of entries) {
          if (w[e] >= INF) continue;
          // An entry held by a piece of mine it does not beat is no way in.
          const o = grid[e];
          if (o && o.owner === me && vgCode(q, o, top, o.type) !== 0) continue;
          // Each way in with the turn it arrives there.
          const A = VG.arrive(w[e], two);
          ways.push({ e, A, wt: Math.pow(VGUARD.keepDecay, Math.max(0, A - 2)) });
          tR = Math.min(tR, A);
        }
        if (tR > horizon) continue;
        const savers = RACE.defenders.filter(g => { const x = vgCode(g, q, g.type, top); return x === 0 || x === 2 || x === 3; });
        if (!savers.length) continue;
        // One already beside my Volume, or a move from it (the lethal and approach counts weigh its strike), is chased:
        // my nearest answer's turns to stand beside it.
        const chase = tR < 2 ? q.r * cols + q.c : -1;
        raiders.push({ q, tR, m: tm, ways: chase >= 0 ? [] : ways, chase, savers: new Set(savers.map(g => g.id)) });
      }
      const isSaver = id => raiders.some(K => K.savers.has(id));
      return { raiders, walkOf, isSaver, INF };
    })() : null;
    function keeper(T, mover, gone) {
      if (!KEEPER || !KEEPER.raiders.length) return 0;
      const { raiders, walkOf, INF } = KEEPER;
      let s = 0;
      for (const K of raiders) {
        if (K.q.id === gone) continue;
        // Each way's (or the chased square's) earliest answer.
        const n = K.chase >= 0 ? 1 : K.ways.length, tK = new Array(n).fill(INF);
        for (const g of RACE.defenders) {
          if (!K.savers.has(g.id)) continue;
          let i = g.r * VG.cols + g.c;
          if (mover && g.id === mover.id) { if (T < 0) continue; i = T; }
          const d = walkOf(g, i);
          if (K.chase >= 0) { const t = RACE.reachE(d, K.chase); if (t < tK[0]) tK[0] = t; continue; }
          for (let j = 0; j < n; j++) { const t = RACE.reachE(d, K.ways[j].e); if (t < tK[j]) tK[j] = t; }
        }
        if (K.chase >= 0) { s += K.m * (tK[0] >= INF ? 1 : Math.min(1, tK[0] / VGUARD.chase)); continue; }
        // It takes the way I answer latest: the worst way, and the mean of them (so covering one of two counts).
        let worst = 0, sum = 0;
        for (let j = 0; j < n; j++) {
          const W = K.ways[j], late = tK[j] >= INF ? 1 : Math.min(1, Math.max(0, tK[j] - (W.A - 1)) / VGUARD.keepSpan);
          const v = late * W.wt;
          if (v > worst) worst = v;
          sum += v;
        }
        if (n) s += K.m * (0.5 * worst + 0.5 * sum / n);
      }
      return s;
    }
    if (VG) {
      VG.per = []; VG.tL = new Set(); VG.tA = new Set();
      VG.L0 = lethal(-1, -1, null, null, VG.per, VG.tL); VG.A0 = approach(-1, -1, null, null, VG.tA); VG.R0 = race(-1, null, null);
      VG.K0 = keeper(-1, null, null);
    }
    // The three counts after a move from F to T (T < 0: the mover gone; gone: a piece of theirs taken off), as changes
    // from where they stand; a quiet move that touches no square a count looked at, and a mover too far to reach the
    // Volume's side in time before or after, leave it as it was.
    function vgDelta(F, T, p, gone) {
      const quiet = gone == null;
      const L = quiet && !VG.tL.has(F) && !VG.tL.has(T) ? 0 : lethal(F, T, p, gone) - VG.L0;
      const A = quiet && !VG.tA.has(F) && !VG.tA.has(T) ? 0 : approach(F, T, p, gone) - VG.A0;
      const R = quiet && !RACE.near(F) && !RACE.near(T) ? 0 : race(T, p, gone) - VG.R0;
      // The keeper: only a saver's own walk, a piece of theirs taken off, or a saver lost changes it.
      const K = KEEPER && KEEPER.raiders.length && (!quiet || KEEPER.isSaver(p.id)) ? keeper(T, p, gone) - VG.K0 : 0;
      return L + VGUARD.approach * A + VGUARD.race * R + VGUARD.keep * K;
    }
    // The lethal term for a quiet move of p to m, and the prep against a raider already there.
    function lethalQuiet(p, m) {
      if (!VG || p.type === 'banner') return 0;
      const F = p.r * VG.cols + p.c, T = m.r * VG.cols + m.c;
      let v = -vgDelta(F, T, p, null) * VG.W;
      if (INFO[p.type].mover && VG.per.length) for (const { q, L } of VG.per) {
        if (Math.abs(q.r - m.r) + Math.abs(q.c - m.c) !== 1 || Math.abs(q.r - p.r) + Math.abs(q.c - p.c) === 1) continue;
        const dq = dist(q), at = [m.r, m.c];
        let w = 0;
        for (const ty in dq) { const res = code(p, q, p.type, ty, at, null, null); if (res === 0 || res === 3) w += dq[ty]; else if (res === 2) w += 0.5 * dq[ty]; }
        v += w * L * VG.W * VGUARD.prep;
      }
      return v;
    }
    // The lethal term for an attack: as it stands after a win (survive), a loss (lose), a trade (trade).
    function lethalAttack(p, m, q, survive, lose, trade) {
      if (!VG || p.type === 'banner') return 0;
      const F = p.r * VG.cols + p.c, T = m.r * VG.cols + m.c;
      let d = 0;
      if (survive > 0) d += survive * vgDelta(F, T, p, q.id);
      if (lose > 0) d += lose * vgDelta(F, -1, p, '');
      if (trade > 0) d += trade * vgDelta(F, -1, p, q.id);
      return -d * VG.W;
    }
    // The moth's screen and the reserve's stay (docs/AI.md 3.4): a moth in an open lane in front of its Volume pays for
    // leaving while a piece of theirs stands near, and the kept moth pays for crossing the middle early.
    const lanes = on('moth') ? laneColumns(view) : [];
    function mothCost(p, m) {
      if (!on('moth') || p.type !== 'runner') return 0;
      let v = 0;
      const fwd = me === 'enemy' ? 1 : -1;
      if (myBanner && p.c === myBanner.c && lanes.indexOf(p.c) >= 0 && (p.r - myBanner.r) * fwd > 0 && (m.c !== p.c || m.attack) &&
          oppAlive.some(q => pMover(q) > 0 && Math.abs(q.r - p.r) + Math.abs(q.c - p.c) <= MOTH.screenNear)) v -= MOTH.screen;
      const mid = (view.rows - 1) / 2;
      const kept = reserve || (plan && plan.roles[p.id] === 'reserve' && planHolds(plan, p));
      if (kept && !m.attack && turn < MOTH.stayTurns && (m.r - mid) * fwd > 0 && (p.r - mid) * fwd <= 0) v -= MOTH.stay;
      return v;
    }
    // The plan's stay (docs/AI.md 3.5): a sentinel or a nest's decoy that has never moved nor been shown pays for
    // moving, so that a still piece does not point at the Volume; the price falls away once a piece of theirs that may
    // move stands within STAY.near, from turn STAY.until, or in a phase the later layers name (opts.phase).
    const phaseLift = opts.phase || hunting || hold || endOn;
    function stayCost(p) {
      const role = plan && plan.roles[p.id];
      if (role !== 'sentinel' && role !== 'decoy') return 0;
      if (!planHolds(plan, p)) return 0;
      if (p.revealed || p.moved || turn >= STAY.until || phaseLift || (CR && huntOn)) return 0;
      if (oppAlive.some(q => Math.abs(q.r - p.r) + Math.abs(q.c - p.c) <= STAY.near && pMover(q) >= 0.5)) return 0;
      return -(role === 'decoy' ? STAY.decoy : STAY.sentinel);
    }

    // seven: the chance a hidden piece of theirs that may move beats my 7 if it strikes it at (r, c), by the fight table.
    function oneDanger(q, p, at) {
      if (!sevenOn || oneGone || q.revealed && !(belief.pieces[q.id] && belief.pieces[q.id].doubted)) return 0;
      const dq = dist(q);
      let pr = 0;
      for (const ty in dq) if (INFO[ty].mover && !restsOpp(q, ty) && code(q, p, ty, p.type, null, at, null) === 0) pr += dq[ty];
      return pr;
    }
    function sevenCost(p, m) {
      if (!sevenOn || oneGone || p.type !== 'warlord') return 0;
      let v = 0;
      const at = [m.r, m.c];
      for (const q of oppAlive) {
        if (Math.abs(q.r - m.r) + Math.abs(q.c - m.c) !== 1) continue;
        const pr = oneDanger(q, p, at);
        if (pr >= SEVEN.danger) v -= pr * SEVEN.k;
      }
      return v;
    }
    // The lead a fight moves (clock, endgame): what each side's share of its fielded strength loses (Engine.STRENGTH).
    const fieldOf = side => { const f = view.strength && view.strength[side]; if (f > 0) return f; let a = 0; for (const t in view.armies[side]) if (INFO[t] && INFO[t].mover) a += (view.armies[side][t] || 0) * (Engine.STRENGTH[t] || 0); return a || 1; };
    const fMe = P ? fieldOf(me) : 1, fOpp = P ? fieldOf(opp) : 1;
    const STR = Engine.STRENGTH;
    // endgame: the hunter is the cheapest mover of mine that beats what the likeliest Lullaby candidate may be (a 3 when
    // it may be a trap), and every square it closes on the way counts; positions already made twice are avoided.
    let hunter = null, huntD = null;
    // Combat rules (the pursuit, ENDGAME; docs/ENDGAME_AUDIT.md 9): under the combat rules the hunt also starts on
    // knowledge from the hunt layer (skill 1): a piece of theirs at ENDGAME.know or more, pressure's group of two, or
    // turn ENDGAME.turn; its step weighs more with each quiet round (pressure's public count); its walk passes their
    // pieces at a cost (walkCost), the hunter is chosen by that cost, the first guard on its walk is an attack it is drawn
    // to, and under two actions a turn an escort (or a second hunter) walks too. Classic play: exactly as it was.
    const PRm = CR && view.memo && view.memo.enemy && view.memo.enemy.pressure && (xon(view, 'enemy', 'pressure') || xon(view, 'player', 'pressure')) ? view.memo.enemy.pressure : null;
    let knowTop = 0;
    if (CR && on('hunt') && !endOn) for (const q of oppAlive) knowTop = Math.max(knowTop, dist(q).banner || 0);
    const huntOn = endOn || (CR && on('hunt') && (knowTop >= ENDGAME.know - 1e-9 || !!(PRm && PRm.stage >= ENDGAME.stage) || turn >= ENDGAME.turn));
    const pathW = PRm ? ENDGAME.path * Math.min(ENDGAME.quietMax, 1 + ENDGAME.quietK * (PRm.quiet || 0)) : ENDGAME.path;
    let escort = null, escortD = null, firstGuard = null, huntCand = null;
    if (huntOn && !CR) {
      let cand = null, cb = 0;
      for (const q of oppAlive) { const b = dist(q).banner || 0; if (b > cb) { cb = b; cand = q; } }
      if (cand) {
        const dq = dist(cand), likely = Object.keys(dq).filter(t => dq[t] >= ENDGAME.likely);
        const canMove = new Set(moves.map(x => x.pieceId));
        let best = null, bm = -1, bv = Infinity;
        for (const p of view.pieces) {
          if (p.owner !== me || !p.alive || !canMove.has(p.id) || !INFO[p.type].mover) continue;
          let mass = 0;
          for (const t of likely) { const r = code(p, cand, p.type, t); if (r === 0 || r === 3) mass += dq[t]; }
          if ((dq.mine || 0) >= ENDGAME.mine && p.type === 'sapper') mass += 1;
          const pv = val(p.type, me);
          if (mass > bm + 1e-9 || (Math.abs(mass - bm) <= 1e-9 && pv < bv)) { best = p; bm = mass; bv = pv; }
        }
        if (best && bm > 0) {
          hunter = best;
          // Steps to the candidate's square, round water and the other side's pieces (mine stand aside in time).
          huntD = new Array(view.rows * view.cols).fill(Infinity);
          const qu = [[cand.r, cand.c]];
          huntD[cand.r * view.cols + cand.c] = 0;
          while (qu.length) {
            const [r, c] = qu.shift(), d = huntD[r * view.cols + c];
            for (const [dr, dc] of Engine.DIRS) {
              const nr = r + dr, nc = c + dc;
              if (!Engine.inBounds(view, nr, nc) || Engine.isLake(view, nr, nc)) continue;
              const i = nr * view.cols + nc, o = grid[i];
              if (shelfBlock && shelfBlock.has(i)) continue;   // Combat rules (shelves)
              if (huntD[i] <= d + 1 || (o && o.owner !== me)) continue;
              huntD[i] = d + 1; qu.push([nr, nc]);
            }
          }
        }
      }
    }
    else if (huntOn) {
      // The candidate: the likeliest piece of theirs; with a pressure group in force (a zone of theirs holding the
      // Volume: four at stage 2, two at stage 3, in their own marks), the group's member nearest a mover of mine by the
      // walk, unless another member is likelier by more than ENDGAME.likely.
      const canMove = new Set(moves.map(x => x.pieceId));
      const myMovers = view.pieces.filter(p => p.owner === me && p.alive && p.r >= 0 && INFO[p.type] && INFO[p.type].mover);
      let cand = null, cb = 0;
      for (const q of oppAlive) { const b = dist(q).banner || 0; if (b > cb) { cb = b; cand = q; } }
      const zone = (view.zones || []).filter(z => z.type === 'banner' && z.n === 1 && !z.atLeast && z.why === 'pressure')
        .map(z => z.ids.map(id => byId.get(id)).filter(q => q && q.alive && q.owner === opp && q.r >= 0)).filter(a => a.length)
        .sort((a, b) => a.length - b.length)[0];
      if (zone && myMovers.length) {
        let zb = null, zv = Infinity;
        for (const q of zone) {
          const pb = dist(q).banner || 0;
          if (!(pb > 0) || pb < cb - ENDGAME.likely) continue;
          const D = walkTo(q);
          let near = Infinity;
          for (const p of myMovers) if (canMove.has(p.id)) near = Math.min(near, D[p.r * view.cols + p.c]);
          if (near < zv - 1e-9) { zv = near; zb = q; }
        }
        if (zb) cand = zb;
      }
      if (cand) {
        huntCand = cand;
        const dq = dist(cand), likely = Object.keys(dq).filter(t => dq[t] >= ENDGAME.likely);
        const ci = cand.r * view.cols + cand.c;
        const riskC = new Map();
        // What a walker of p's kind risks passing a piece o of theirs: the chance it loses attacking o (a trade, half).
        const riskOf = (p, o) => {
          const k = p.type + '|' + o.id;
          let x = riskC.get(k);
          if (x === undefined) { x = 0; const d2 = dist(o); for (const t in d2) { const r = code(p, o, p.type, t); if (r === 1) x += d2[t]; else if (r === 2) x += 0.5 * d2[t]; } riskC.set(k, x); }
          return x;
        };
        const extraOf = p => o => ENDGAME.guard + ENDGAME.risk * riskOf(p, o);
        const maps = new Map();
        // Kept with the view too, by the walker's kind, the candidate and the profile (the marks it weighs the risk by).
        const mapOf = p => {
          let D = maps.get(p.type);
          if (!D) {
            const k = 'h|' + p.type + '|' + cand.id + '|' + (P.skill != null ? P.skill : '') + '|' + (P.layers || []).length + '|' + (opts.memo ? opts.memo.length : '-');
            const K = walksKept();
            D = K.get(k);
            if (!D) { D = walkCost(view, grid, ci, opp, shelfBlock, extraOf(p)); K.set(k, D); }
            maps.set(p.type, D);
          }
          return D;
        };
        const pool = [];
        let bm = 0;
        for (const p of myMovers) {
          if (!canMove.has(p.id)) continue;
          let mass = 0;
          for (const t of likely) { const r = code(p, cand, p.type, t); if (r === 0 || r === 3) mass += dq[t]; }
          if ((dq.mine || 0) >= ENDGAME.mine && p.type === 'sapper') mass += 1;
          if (mass > 0) { pool.push({ p, mass }); bm = Math.max(bm, mass); }
        }
        // Ranked first by the plain walk (kept with the view); the walks that weigh each guard's risk to the walker's
        // kind are made for the best two kinds only.
        const base = walkTo(cand);
        for (const x of pool) x.cost = base[x.p.r * view.cols + x.p.c] + ENDGAME.miss * (bm - x.mass) + 0.001 * val(x.p.type, me);
        pool.sort((a, b) => a.cost - b.cost || byIdOrder(a.p, b.p));
        const kinds = [];
        for (const x of pool) { if (kinds.length >= 2) break; if (x.cost < Infinity && kinds.indexOf(x.p.type) < 0) kinds.push(x.p.type); }
        for (let i = pool.length - 1; i >= 0; i--) if (kinds.indexOf(pool[i].p.type) < 0) pool.splice(i, 1);
        for (const x of pool) x.cost = mapOf(x.p)[x.p.r * view.cols + x.p.c] + ENDGAME.miss * (bm - x.mass) + 0.001 * val(x.p.type, me);
        pool.sort((a, b) => a.cost - b.cost || byIdOrder(a.p, b.p));
        const top = pool.find(x => x.cost < Infinity);
        if (top) {
          hunter = top.p; huntD = mapOf(hunter);
          firstGuard = firstOnWalk(view, grid, huntD, hunter.r * view.cols + hunter.c, ci, opp, extraOf(hunter));
          // Two actions a turn: the other action is an escort for the first guard on the hunter's walk (the free mover
          // likeliest to beat or trade it), else a second hunter on its own walk.
          if (xon(view, me, 'coord')) {
            if (firstGuard) {
              const gd = dist(firstGuard), gi = firstGuard.r * view.cols + firstGuard.c;
              let eb = null, ep = 0.5 - 1e-9, ec = Infinity, eD = null;
              for (const p of myMovers) {
                if (p.id === hunter.id || !canMove.has(p.id)) continue;
                let w = 0;
                for (const t in gd) { const r = code(p, firstGuard, p.type, t); if (r === 0 || r === 2 || r === 3) w += gd[t]; }
                if (w < ep - 1e-9) continue;
                const D = walkTo(firstGuard), c0 = D[p.r * view.cols + p.c];
                if (w > ep + 1e-9 || c0 < ec - 1e-9) { eb = p; ep = Math.max(ep, w); ec = c0; eD = D; }
              }
              if (eb && ec < Infinity && gi >= 0) { escort = eb; escortD = eD; }
            }
            if (!escort) {
              const second = pool.find(x => x.p.id !== hunter.id && x.cost < Infinity);
              if (second) { escort = second.p; escortD = mapOf(second.p); }
            }
          }
        }
      }
    }
    const stepOn = (D, p, m, w) => {
      const a = D[p.r * view.cols + p.c], b = D[m.r * view.cols + m.c];
      if (a === Infinity && b === Infinity) return 0;
      if (b === Infinity) return -w;
      if (a === Infinity) return w;
      return (a - b) * w;
    };
    // The read of your habits: the menace's counter, and each hidden wall, closes in on it along the walk (walkTo).
    // A counter the menace beats striking first waits HABIT.wait squares off on the walk (the menace comes to it, or a
    // rule of mine gives it the step and the strike in one turn); a wall walks up to it.
    const habitStep = (p, m) => {
      if (!hbD && !hbHunts) return 0;
      if (hbD && hbCounter && p.id === hbCounter.id) {
        if (hbWait <= 1) return stepOn(hbD, p, m, HABIT.step * hbM);
        const a = hbD[p.r * view.cols + p.c], b = hbD[m.r * view.cols + m.c];
        if (a === Infinity || b === Infinity) return stepOn(hbD, p, m, HABIT.step * hbM);
        return (Math.max(a, hbWait) - Math.max(b, hbWait)) * HABIT.step * hbM;
      }
      if (hbWalls && hbWalls.has(p.id)) return stepOn(hbD, p, m, HABIT.wall * hbM);
      const H = hbHunts && hbHunts.get(p.id);
      if (H) return stepOn(H.D, p, m, H.w);
      return 0;
    };
    const huntStep = (p, m) => {
      if (hunter && p.id === hunter.id) return CR ? stepOn(huntD, p, m, pathW) : stepOn(huntD, p, m, ENDGAME.path);
      if (escort && p.id === escort.id) return stepOn(escortD, p, m, pathW * ENDGAME.escort);
      return 0;
    };
    // Combat rules (the pursuit): the hunter's (or the escort's) attack on the first guard of its walk, or on the
    // candidate, is a step it is drawn to; whether some move of theirs still closes in (End turn waits while one does).
    const huntAttack = (p, m, survive) => {
      if (!CR || !hunter || !m.attack) return 0;
      const isH = p.id === hunter.id, isE = !!escort && p.id === escort.id;
      if (!isH && !isE) return 0;
      if (firstGuard && m.attack === firstGuard.id) return survive * pathW * (1 + ENDGAME.guard) * (isH ? 1 : ENDGAME.escort);
      return 0;
    };
    const hist = (endOn || huntOn) && plan && plan.hist ? plan.hist : null;
    const key0 = hist ? positionKey(view) : 0;
    const repeats = (p, m) => {
      if (!hist) return 0;
      const k = (key0 ^ posHash(p.id, p.r, p.c) ^ posHash(p.id, m.r, m.c)) >>> 0;
      return (hist[k] || 0) >= ENDGAME.seen ? -ENDGAME.repeat : 0;
    };
    /* Combat rules (the objectives, OBJ; js/combat.js): the Breach and the Rout, read from squares, owners and the public
     * counts alone (Engine.breachRow, Engine.routCount, s.memo.enemy.rout), never a hidden kind. Only with a profile
     * under the combat rules, and only while a side holds the objective's mod. */
    // The chance a piece of theirs removes my piece p standing at (r, c) next turn: beats it, trades with it or takes it
    // (each piece of theirs that can reach it, by a step, a clear line it can run, or two moves where public rules allow).
    // The square p leaves is open behind it (a line through it is clear once p has moved).
    function removeP(r, c, p, ignoreId) {
      let keep = 1;
      const at = [r, c], left = p.r * view.cols + p.c;
      const lineOpen = (r1, c1) => {
        const dr = Math.sign(r - r1), dc = Math.sign(c - c1);
        for (let rr = r1 + dr, cc = c1 + dc; rr !== r || cc !== c; rr += dr, cc += dc) {
          if (Engine.isLake(view, rr, cc)) return false;
          const o = occ(rr, cc);
          if (o && rr * view.cols + cc !== left) return false;
        }
        return true;
      };
      for (const q of oppAlive) {
        if (q.id === ignoreId) continue;
        const d = Math.abs(q.r - r) + Math.abs(q.c - c);
        if (d === 0) continue;
        let reach = 0;
        if (d === 1) reach = 1;
        else if ((q.r === r || q.c === c) && lineOpen(q.r, q.c)) reach = d;
        let low = false;
        if (d >= 2 && twoSteps(q, r, c)) { low = reach !== 1 && !ownTwo(q); if (low && reach > 1) low = 'line'; reach = 1; }
        if (!reach) continue;
        const dq = dist(q);
        let pr = 0;
        for (const ty in dq) {
          if (!INFO[ty].mover || (reach > 1 && reachOpp(oppMods, ty) < reach) || restsOpp(q, ty)) continue;
          if (low && !LOW_KIND(ty) && !(low === 'line' && reachOpp(oppMods, ty) >= d)) continue;
          const res = code(q, p, ty, p.type, null, at, ignoreId);
          if (res === 0 || res === 2 || res === 3) pr += dq[ty];
        }
        keep *= 1 - Math.min(1, pr);
      }
      return 1 - keep;
    }
    const remC = new Map();
    const removeHere = p => { let x = remC.get(p.id); if (x === undefined) { x = removeP(p.r, p.c, p, null); remC.set(p.id, x); } return x; };
    const brOn = CR && (xon(view, 'enemy', 'breach') || xon(view, 'player', 'breach'));
    const roOn = CR && (xon(view, 'enemy', 'rout') || xon(view, 'player', 'rout'));
    let BR = null, RO = null;
    if (brOn) {
      const cols = view.cols, myRow = Engine.breachRow(view, me), theirRow = Engine.breachRow(view, opp);
      // (a) Theirs standing on my back row now: as my turn ends it wins, unless it is removed.
      const stand = oppAlive.filter(q => q.r === theirRow && q.r >= 0);
      const standIds = new Set(stand.map(q => q.id));
      // (b) The open squares of my back row and the weight of their movers that may arrive on each next turn: by walking
      // steps over squares none of mine holds (theirs step aside), and a clear line for a kind that can run it.
      const near = OBJ.breach.near, sq = [];
      const theirMovers = oppAlive.filter(q => q.r !== theirRow && q.r >= 0 && pMover(q) > 0);
      // The chance q, attacking, beats o of mine standing on square index i.
      const winC = new Map();
      const wins = (q, o, i) => {
        const k = q.id + '|' + o.id + '|' + i;
        let x = winC.get(k);
        if (x === undefined) {
          x = 0;
          const dq = dist(q), at = [(i / cols) | 0, i % cols];
          for (const t in dq) if (INFO[t].mover && code(q, o, t, o.type, null, at, null) === 0) x += dq[t];
          winC.set(k, x);
        }
        return x;
      };
      // Each square's holder once a piece p of mine has left square index F for T (F, T < 0: as it stands).
      const holder = (i, F, T, p) => (i === T ? p : i === F ? null : grid[i]);
      const lineFree = (r1, c1, r2, c2, F, T, p) => {
        const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
        for (let r = r1 + dr, c = c1 + dc; r !== r2 || c !== c2; r += dr, c += dc) if (Engine.isLake(view, r, c) || holder(r * cols + c, F, T, p)) return false;
        return true;
      };
      // The arrivals on the square of my back row in column c: by walking, a clear line down the column, or (9 Dec 2026)
      // the next turn but one (as two steps): a run along its row into the column and down it, or down a line one piece
      // of mine blocks, by the chance it beats that piece. A piece of mine that steps off a line opens it: the arrivals
      // are read again with F left and T taken.
      function arrivals(c, F, T, p) {
        const D = new Array(view.rows * cols).fill(Infinity), qu = [theirRow * cols + c];
        D[qu[0]] = 0;
        for (let k = 0; k < qu.length; k++) {
          const i = qu[k];
          if (D[i] >= near.length - 1) continue;
          const r = (i / cols) | 0, cc = i - r * cols;
          for (const [dr, dc] of Engine.DIRS) {
            const r2 = r + dr, c2 = cc + dc;
            if (!Engine.inBounds(view, r2, c2) || Engine.isLake(view, r2, c2)) continue;
            const j = r2 * cols + c2, o = holder(j, F, T, p);
            if (D[j] !== Infinity || (o && o.owner === me)) continue;
            D[j] = D[i] + 1; qu.push(j);
          }
        }
        const list = [];
        let tot = 0;
        for (const q of theirMovers) {
          if (p && q.r * cols + q.c === T) continue;
          const d = D[q.r * cols + q.c];
          let a = d < near.length ? pMover(q) * near[d] : 0;
          if (q.c === c) {
            const d = Math.abs(q.r - theirRow), dr = Math.sign(theirRow - q.r);
            let b = -1, nb = 0;
            for (let r = q.r + dr; r !== theirRow; r += dr) {
              const i = r * cols + c;
              if (Engine.isLake(view, r, c)) { nb = 9; break; }
              const o = holder(i, F, T, p);
              if (o) { if (o.owner !== me) { nb = 9; break; } nb++; b = i; }
            }
            if (!nb) a = Math.max(a, pReach(q, d));
            else if (nb === 1 && a < pMover(q) * near[2]) a = Math.max(a, near[2] * pReach(q, d) * wins(q, holder(b, F, T, p), b));
          }
          else if (a < pMover(q) * near[2]) {
            const turn = q.r * cols + c;
            if (!Engine.isLake(view, q.r, c) && !holder(turn, F, T, p) && lineFree(q.r, q.c, q.r, c, F, T, p) && lineFree(q.r, c, theirRow, c, F, T, p))
              a = Math.max(a, near[2] * pReach(q, Math.max(Math.abs(q.c - c), Math.abs(q.r - theirRow))));
          }
          if (a > 0) { list.push({ q, a }); tot += a; }
        }
        return { list, tot };
      }
      // A square changes column c's arrivals if a walk of near.length - 1 steps from it could pass it, or it stands in
      // the column (its line), or in the row of a piece of theirs that may run into the column.
      const runRows = new Set(theirMovers.filter(q => pReach(q, 2) > 0).map(q => q.r));
      const touches = (c, i) => {
        if (i < 0) return false;
        const r = (i / cols) | 0, cc = i - r * cols;
        return cc === c || Math.abs(r - theirRow) + Math.abs(cc - c) <= near.length - 1 || runRows.has(r);
      };
      const cols0 = [];
      if (theirMovers.length) for (let c = 0; c < cols; c++) {
        if (Engine.isLake(view, theirRow, c)) continue;
        const { list, tot } = arrivals(c, -1, -1, null);
        const x = { c, i: theirRow * cols + c, list, tot: Math.min(1, tot), sum: tot, cov: [] };
        cols0.push(x);
        if (tot > 0) sq.push(x);
      }
      // Who of mine could answer an arrival there: a mover beside the square (not strapped down, not the piece it beat
      // there), by the chance it beats or trades what arrived. A square one of mine holds is reached only by beating it
      // (the Volume's own square is the guard layer's), so it counts by the chance the arriver beats the holder.
      const beatC = new Map();
      const beat = (g, q) => {
        const k = g.id + '|' + q.id;
        let x = beatC.get(k);
        if (x === undefined) { x = 0; const dq = dist(q); for (const t in dq) { const r = code(g, q, g.type, t); if (r === 0 || r === 2 || r === 3) x += dq[t]; } beatC.set(k, x); }
        return x;
      };
      const myMovers = view.pieces.filter(g => g.owner === me && g.alive && g.r >= 0 && INFO[g.type] && INFO[g.type].mover && !heldNow(g));
      for (const x of cols0) for (const g of myMovers) if (Math.abs(g.r - theirRow) + Math.abs(g.c - x.c) === 1) x.cov.push(g);
      // The weight left unanswered on my back row once p has moved from square index F to T (T < 0: p fell; null p: as
      // it stands), with the piece of theirs `gone` taken off.
      const open = (F, T, p, gone) => {
        let v = 0;
        const tr = p && T >= 0 ? (T / cols) | 0 : -1, tc = p && T >= 0 ? T - tr * cols : -1;
        const pCovers = !!p && T >= 0 && INFO[p.type].mover && !heldNow(p);
        for (const x of cols0) {
          // The arrivals as p's move leaves the board (the lines it opens or closes), else as they stand.
          const L = p && (touches(x.c, F) || touches(x.c, T)) ? arrivals(x.c, F, T, p) : x;
          if (!(L.tot > 0)) continue;
          const o = p && x.i === T ? p : p && x.i === F ? null : grid[x.i];
          if (o && (o.owner !== me || o.type === 'banner')) continue;   // theirs already there (the save's), or my Volume
          let u = 0;
          for (const { q, a } of L.list) {
            if (q.id === gone) continue;
            const f = o ? wins(q, o, x.i) : 1;
            if (!(f > 0)) continue;
            let best = 0;
            for (const g of x.cov) if ((!p || g.id !== p.id) && g !== o) best = Math.max(best, beat(g, q));
            if (pCovers && p !== o && Math.abs(tr - theirRow) + Math.abs(tc - x.c) === 1) best = Math.max(best, beat(p, q));
            u += a * f * (1 - best);
          }
          v += Math.min(1, u);
        }
        return v;
      };
      const open0 = sq.length ? open(-1, -1, null, null) : 0;
      // The squares a move of mine may open a line from: in the column of a piece of theirs that may run, between it and
      // my back row, or in its row (it runs along it into a column).
      const lane = new Set();
      for (const q of theirMovers) {
        if (!(pReach(q, 2) > 0)) continue;
        for (let r = Math.min(q.r, theirRow) + 1; r < Math.max(q.r, theirRow); r++) lane.add(r * cols + q.c);
        for (let c = 0; c < cols; c++) if (c !== q.c) lane.add(q.r * cols + c);
      }
      BR = { myRow, theirRow, stand, standIds, sq, cols0, lane, open, open0,
        // No attack of mine reaches a piece of theirs standing there: the Volume is the only way left (the lottery's gate
        // is lifted for it).
        desperate: stand.length > 0 && !moves.some(x => x.attack && standIds.has(x.attack)) };
    }
    // The guard and the approach for a move of p to m (quiet; or an attack on ignoreId: the attacker stands there at
    // `survive`, both fall at `trade`, the attacker falls at `lose`, and a piece of theirs that threatened my back row
    // and falls takes its threat with it).
    function breachMove(p, m, survive, ignoreId, trade, lose) {
      if (!BR) return 0;
      let v = 0;
      const F = p.r * view.cols + p.c, T = m.r * view.cols + m.c;
      if (BR.cols0.length) {
        const near = Math.abs(p.r - BR.theirRow) <= 1 || Math.abs(m.r - BR.theirRow) <= 1 || BR.lane.has(F) || BR.lane.has(T);
        const threat = !!ignoreId && BR.sq.some(x => x.list.some(e => e.q.id === ignoreId));
        if (!ignoreId) { if (near) v -= OBJ.breach.guard * (BR.open(F, T, p, null) - BR.open0); }
        else if (near || threat) {
          let d = survive * (BR.open(F, T, p, ignoreId) - BR.open0);
          if (trade > 0) d += trade * (BR.open(F, -1, p, ignoreId) - BR.open0);
          if (lose > 0) d += lose * (BR.open(F, -1, p, null) - BR.open0);
          v -= OBJ.breach.guard * d;
        }
      }
      if (INFO[p.type] && INFO[p.type].mover) {
        const R = OBJ.breach.rows, far = r => Math.max(0, R - Math.abs(r - BR.myRow));
        v += OBJ.breach.step * (far(m.r) - far(p.r)) * survive;
        if (m.r === BR.myRow) v += OBJ.breach.arrive * (1 - removeP(m.r, m.c, p, ignoreId)) * survive;
        if (p.r === BR.myRow && m.r !== BR.myRow) v -= OBJ.breach.arrive * (1 - removeP(p.r, p.c, p, null));
      }
      return v;
    }
    if (roOn) {
      // A side breaks when its movers by the public counts fall to its line and below what it set up (js/combat.js).
      const R0 = view.memo && view.memo.enemy && view.memo.enemy.rout;
      const cnt = { player: Engine.routCount(view, 'player'), enemy: Engine.routCount(view, 'enemy') };
      const n = R0 && R0.n ? R0.n : cnt, t = R0 && R0.t ? R0.t : { player: Engine.routLine(cnt.player), enemy: Engine.routLine(cnt.enemy) };
      const breaksAt = (sd, k) => cnt[sd] - k <= t[sd] && cnt[sd] - k < n[sd];
      RO = { killWins: breaksAt(opp, 1), lossLoses: breaksAt(me, 1), gapMe: cnt[me] - t[me], gapOpp: cnt[opp] - t[opp] };
      RO.fKill = RO.killWins ? 1 : 1 + OBJ.rout.k / Math.max(1, RO.gapOpp - 1);
      RO.fLoss = RO.lossLoses ? 1 : 1 + OBJ.rout.k / Math.max(1, RO.gapMe - 1);
    }
    // bluff: a hidden cheap piece the player still reads broadly steps toward a revealed piece of theirs it might
    // trouble; once beside it the attack is weighed as any other.
    const prey = on('bluff') ? oppAlive.filter(q => q.revealed && q.type && INFO[q.type].mover && val(q.type, opp) <= BLUFF.boldPrey &&
      !(belief.pieces[q.id] && belief.pieces[q.id].doubted)) : [];
    function bold(p, m) {
      if (!prey.length || p.revealed || val(p.type, me) > BLUFF.boldWorth || Hp(p) < BLUFF.boldBits) return 0;
      let a = Infinity, b = Infinity;
      for (const q of prey) { a = Math.min(a, Math.abs(q.r - p.r) + Math.abs(q.c - p.c)); b = Math.min(b, Math.abs(q.r - m.r) + Math.abs(q.c - m.c)); }
      return a > 1 && b < a ? (a - b) * BLUFF.bold : 0;
    }
    // clock, Holding: a quiet move that ends near my own Volume.
    const holdHome = (p, m) => (hold && myBanner && INFO[p.type].mover && Math.abs(m.r - myBanner.r) + Math.abs(m.c - myBanner.c) <= CLOCK.holdNear &&
      Math.abs(p.r - myBanner.r) + Math.abs(p.c - myBanner.c) > CLOCK.holdNear ? CLOCK.holdHome : 0);
    // twists: before the master's own shuffle, its known pieces are the ones to use (the hidden are about to change).
    const knownUse = p => (preShuffle && on('twists') && p.revealed ? TWIST.known : 0);
    // The loss price of a piece: Holding raises it; a mend near (twists) lowers it; a loss that wakes the master lowers it.
    const wakeByLoss = t => !!(wake && ((wake.kind === 'armyHalf' && t !== 'banner') || (wake.kind === 'fallen' && wake.type === t) || (wake.kind === 'moversLost' && (wake.side || 'enemy') === me && INFO[t] && INFO[t].mover)));
    // Behind near the limit the fight is lost as it stands, so a loss costs less the nearer the limit (clock).
    const pressCut = press ? 1 - CLOCK.lossCut * Math.min(1, (pressT - S.T) / pressT) : 1;
    const lossMul = t => (hold ? CLOCK.holdLoss : 1) * pressCut * (mendSoon && on('twists') ? TWIST.mendLoss : 1) * (wakeByLoss(t) ? TWIST.wakeLoss : 1);
    const wakeByKill = !!(wake && wake.kind === 'moversLost' && wake.side === opp);

    const wire = Engine.wireCells(view, opp);

    // temper, cunning: the bait (the horrors' own piece, by the plan) stands in front of a hidden 6 or 7 of theirs; once
    // it has fallen, that 6 or 7 strikes whatever stands where it fell. The Lantern's free probes take the bait off.
    const baitOn = tmp === 'cunning' && PL.bait != null && !(ans && ans.noBait);
    const baitP0 = baitOn ? byId.get(PL.bait) : null, baitP = baitP0 && planHolds(PL, baitP0) ? baitP0 : null;
    const baitFell = baitP && !baitP.alive ? baitP : null;
    const fwdMe = me === 'enemy' ? 1 : -1;
    const backs = (r, c) => { const o = occ(r - fwdMe, c); return !!(o && o.owner === me && !o.revealed && (o.type === 'captain' || o.type === 'warlord')); };
    function baitStep(p, m) {
      if (!baitP || !baitP.alive || p.id !== baitP.id) return 0;
      // The square behind the bait's new square, the bait gone from where it stood.
      const after = (m.r - fwdMe === p.r && m.c === p.c) ? false : backs(m.r, m.c);
      return ((after ? 1 : 0) - (backs(p.r, p.c) ? 1 : 0)) * TEMPER.cunning.bait;
    }
    /* Combat rules (docs/COMBAT.md): the rules' terms in the one-ply score, each only while the side holds its
     * switch (the mod of its id, public) and its public state is in the view's memo; with none held XQ and XA stay null
     * and nothing below is asked. manuscript: ending a move on the unread Manuscript is worth an extra move, less the
     * cover a hidden piece gives up and its danger once shown, and a mover near it closes in a little. pressure: once
     * quiet rounds have begun to narrow the Volumes, a fight or a mover reaching a row no moved piece of the side has
     * reached is preferred, the more the later the stage. intent (the horrors' own plan, profile only): a move that
     * advances the intention in force earns a modest bonus (intentBonus). */
    const XT = expTerms(view, me, P, PL);
    const XQ = XT && XT.quiet ? (p, m, there) => XT.quiet(p, m, there, { threatAt, hide: p2 => (P ? hideOf(p2) : HIDE_COST[p2.type] || 0) }) : null;
    const XA = XT && XT.attack ? XT.attack : null;
    const hereC = new Map();
    function hereOf(p) {
      let h = hereC.get(p.id);
      if (!h) { h = { threat: threatAt(p.r, p.c, p, p.revealed, null), pos: positional(p.r, p.c, p) }; hereC.set(p.id, h); }
      return h;
    }
    function score(m) {
      if (m.pass) return 0;
      const p = byId.get(m.pieceId);
      const pv = val(p.type, me);
      if (Engine.wireHit(p, m, wire)) return { s: -14 * pv, info: { why: 'wire' } };
      const noise = opts.noise === false ? 0 : (rng() - 0.5) * (P ? P.noise : 0.3);
      const H = hereOf(p);
      const here = H.threat;
      const back = p.lastFrom && p.lastFrom[0] === m.r && p.lastFrom[1] === m.c ? -0.35 : 0;
      const far = Math.abs(m.r - p.r) + Math.abs(m.c - p.c) > 1;

      if (!m.attack) {
        const there = threatAt(m.r, m.c, p, p.revealed || (far && p.type === 'runner'), null);
        let q0 = positional(m.r, m.c, p) - H.pos + here - there + back + noise - eyeCost(m.r, m.c, p);
        // Combat rules (docs/COMBAT.md): the rules' terms (XQ is null with none of them held).
        if (XQ) q0 += XQ(p, m, there);
        if (!P) return q0;
        const st = stayCost(p);
        const hs = habitStep(p, m);
        const sound = sevenCost(p, m) + holdHome(p, m) + bold(p, m) + huntStep(p, m) + repeats(p, m) + knownUse(p) + baitStep(p, m) + hs;
        const info = { why: 'quiet' };
        if (hs) info.counter = hs;
        if (st) info.stay = st;
        if (hunter && p.id === hunter.id) info.hunter = true;
        if (escort && p.id === escort.id) info.escort = true;   // Combat rules (the pursuit)
        // Combat rules: the Volume's lethal danger counts with the guard (the search's forced guard candidate reads both).
        const lq = lethalQuiet(p, m);
        const gq = guardCost(p, m) + lq;
        if (gq) info.guard = gq;   // the search's forced guard candidate reads it (js/search.js)
        if (lq) info.lethal = lq;
        // Combat rules (the objectives): the Breach's guard and approach; near the Rout's line a mover's exposure.
        let ob = 0;
        if (BR) ob += breachMove(p, m, 1, null, 0, 0);
        if (RO && INFO[p.type].mover) {
          if (RO.fLoss !== 1) ob += (here - there) * (RO.fLoss - 1);
          if (RO.lossLoses) ob -= OBJ.rout.lose * (removeP(m.r, m.c, p, null) - removeHere(p));
        }
        return { s: q0 + gq + mothCost(p, m) + st + sound + ob, info };
      }

      const q = byId.get(m.attack);
      const dq = dist(q);
      // A piece that can still draw back loses nothing by an attack that goes wrong; it only shows itself. A rule
      // with no count draws back from a loss only, never from a trade (js/rules.js), so the two are asked apart.
      const safe = Engine.drawsBack(view, p, 'defender', q), safeTie = Engine.drawsBack(view, p, 'both', q);
      let ev = 0, survive = 0;   // survive: the chance the attacker ends up standing on the target square
      const pb = dq.banner || 0, hiddenQ = !q.revealed || (belief.pieces[q.id] && belief.pieces[q.id].doubted);
      // Volume worth (docs/AI.md 3.3): a capture counts VOLUME_WORTH, not the reference's 1000, unless the marks are sure.
      const capW = P && pb < 1 - 1e-9 ? VOLUME_WORTH : 1000;
      // The cautious 7: its loss on an attack into a hidden piece is priced higher.
      const lossK = (P && p.type === 'warlord' && hiddenQ ? P.sevenLoss : 1.25) * (P ? lossMul(p.type) : 1);
      const tradeK = P ? lossMul(p.type) : 1;
      let capTerm = 0, winTie = 0, dLead = 0, winMover = 0;
      for (const ty in dq) {
        const pr = dq[ty];
        const res = code(p, q, p.type, ty);
        // Combat rules (the Rout): a mover's worth in a fight grows as its side nears the line (×1 with no Rout held).
        const kv = val(ty, opp) * killK(ty) * (RO && INFO[ty].mover ? RO.fKill : 1);
        if (res === 3) { capTerm += pr * capW; survive += pr; winTie += pr; }
        else if (res === 0) { ev += pr * kv; survive += pr; winTie += pr; dLead += pr * (STR[ty] || 0) / fOpp; if (INFO[ty].mover) winMover += pr; }
        else if (res === 1) { if (!safe) { ev -= pr * pv * lossK * (RO ? RO.fLoss : 1); dLead -= pr * (STR[p.type] || 0) / fMe; } }   // a withdrawal stays where it was
        // Held (the First Stitch): nothing falls and the stitch is cut, so the next blow tells. (With no profile, the
        // frozen reference's reading, which counts it with the trades, is kept: test/ai-fast.test.js.)
        else if (res === 4 && P) { ev += pr * kv * 0.15; }
        else { winTie += pr; if (!safeTie) { ev += pr * (kv - pv * tradeK * (RO ? RO.fLoss : 1)); dLead += pr * ((STR[ty] || 0) / fOpp - (STR[p.type] || 0) / fMe); if (INFO[ty].mover) winMover += pr; } }
      }
      let s = ev + capTerm;
      // Combat rules (the objectives): a stroke that breaks them wins, one that breaks me alone loses (both at once: the
      // striker wins); removing a piece of theirs that stands on my back row; the Breach's guard and approach where the
      // attacker stands after. Zero with no objective held.
      let objA = 0;
      if (RO || (BR && BR.standIds.has(q.id))) {
        let pWin = 0, pLose = 0, rem = 0;
        for (const ty in dq) {
          const pr = dq[ty], res = code(p, q, p.type, ty);
          if (res === 0 || res === 2 || res === 3) rem += pr;
          if (RO) {
            const kills = INFO[ty].mover && (res === 0 || (res === 2 && !safeTie)), dies = (res === 1 && !safe) || (res === 2 && !safeTie);
            if (kills && RO.killWins) pWin += pr;
            else if (dies && RO.lossLoses) pLose += pr;
          }
        }
        // Valued as the Volume is: a sure break is a sure win.
        if (RO) objA += (pWin >= 1 - 1e-9 ? 1000 : OBJ.rout.win * pWin) - OBJ.rout.lose * pLose;
        if (BR && BR.standIds.has(q.id)) objA += OBJ.breach.save * rem / BR.stand.length;
      }
      if (BR) {
        let tr = 0, lo = 0;
        for (const ty in dq) { const res = code(p, q, p.type, ty); if (res === 2 && !safeTie) tr += dq[ty]; else if (res === 1 && !safe) lo += dq[ty]; }
        objA += breachMove(p, m, survive, q.id, tr, lo);
      }
      if (RO && RO.lossLoses && INFO[p.type].mover && survive > 0) objA -= OBJ.rout.lose * survive * (removeP(m.r, m.c, p, q.id) - removeHere(p));
      // What the attack would teach: a hidden piece's spread of kinds, and a face the marks doubt (the other side holds
      // the Wreckers’ False Light: a face from the start may be a trap) as much as a hidden one. A face the marks trust has none.
      const h = entropy(dq);
      const vi = P ? (!q.revealed || h > 0 ? voi(q, dq) * voiK(p) : 0) : 0;
      if (!P) { if (!q.revealed || h > 0) s += h * 0.55 + (pv <= 2 ? 0.4 : 0); }
      else s += vi;
      if (!p.revealed) s -= (P ? hideOf(p) : HIDE_COST[p.type] || 0) * survive;
      // Sound play: behind near the limit a good attack is pushed and a fight is worth the lead it moves (clock); in the
      // endgame a trade is made only when it raises the lead; a piece a twist just named is struck; a kill that wakes the
      // Mourner counts; before a shuffle the known pieces strike.
      if (P) {
        // Behind, a fight that loses ground costs little more than the loss already standing: only what it gains counts in full.
        if (press) { if (ev > 0) s += ev * (aggrK - 1); s += CLOCK.share * (dLead > 0 ? dLead : dLead * CLOCK.down); }
        if (endOn) s += ENDGAME.lead * dLead;
        if (on('twists') && q.revealed && q.seen === 'twist' && ev >= 0) s += TWIST.named;
        if (wakeByKill) s += TWIST.wakeKill * winMover;
        s += knownUse(p);
        // temper: patient punishes a piece that has crossed to its half; cunning's 6 or 7 strikes where the bait fell.
        if (tmp === 'patient' && ev > 0 && Math.abs(q.r - myHome) < view.rows / 2) s += ev * (TEMPER.patient.crossed - 1);
        if (baitFell && q.r === baitFell.r && q.c === baitFell.c && (p.type === 'captain' || p.type === 'warlord')) s += TEMPER.cunning.strike * winTie;
        // answers: a shown piece is struck before the Thimblerigger’s Cups or the Informer’s Letters hides it again.
        if (ans && ans.strike && !hiddenQ && survive >= 1 - 1e-9) s += ans.strike;
        // answers: against the Wreckers’ False Light and disguises, a face from the start is a cheap piece's to probe, not an officer's.
        if (ans && ans.face && q.revealed && hiddenQ && INFO[p.type].rank >= 4 && view.pieces.some(o => o.owner === me && o.alive && o.id !== p.id &&
          (o.type === 'runner' || o.type === 'seer') && Math.abs(o.r - q.r) + Math.abs(o.c - q.c) <= 3)) s -= ans.face;
      }
      if (myBanner) {
        const db = Math.abs(q.r - myBanner.r) + Math.abs(q.c - myBanner.c);
        if (db <= 2) s += 2.5 / db;
      }
      const there = threatAt(m.r, m.c, p, true, q.id);
      s += survive * (here - there + positional(m.r, m.c, p, q.id) - H.pos);
      // Combat rules (docs/COMBAT.md): the rules' terms (XA is null with none of them held).
      if (XA) s += XA(p, m, q, winTie, survive);
      if (!P) return s + noise;
      // Combat rules (the objectives, the pursuit): zero in classic play.
      if (CR) s += objA + huntAttack(p, m, survive);
      const info = { why: hiddenQ ? (pb >= tau ? 'hunt' : 'probe') : 'kill', pB: pb, voi: vi, kind: p.type, win: survive };
      if (CR && hunter && p.id === hunter.id) info.hunter = true;
      if (CR && escort && p.id === escort.id) info.escort = true;
      // The lottery gate: an attack that is mostly a chance at the Volume needs the late lane's bar, or the chance is
      // not counted for it.
      const posPart = capTerm + Math.max(0, ev) + vi;
      if (capTerm > 0 && pb < 1 - 1e-9 && pb < tau && capTerm > LULL.lottery * posPart && !(BR && BR.desperate)) { s -= capTerm; info.lottery = true; }
      // Hard filters (lifted when they would leave no move: the softmax still picks the least bad).
      const filtered = (winTie === 0 && vi === 0 && !safe) ||
        (q.revealed && !hiddenQ && q.type && code(p, q, p.type, q.type) === 1 && !safe);
      if (filtered) { s -= FILTERED; info.filtered = true; }
      // hunt: a certain kill of a known piece, onto a square where it stands little danger, is taken.
      if (on('hunt') && !hiddenQ && survive >= 1 - 1e-9) {
        const danger = Math.min(1, there / Math.max(1e-9, pv * 0.85));
        if (danger < HUNT.safe) { s += HUNT.sure; info.sure = true; }
      }
      // temper, searching: the moths hunt and strike, the cheap pieces probe, and the officers wait for knowledge.
      if (tmp === 'searching' && info.why === 'probe' && (p.type === 'runner' || INFO[p.type].rank >= 4)) s -= TEMPER.searching.wait;
      // The probe gate (moth): checked once every move is scored (gate()).
      if (on('moth') && p.type === 'runner' && hiddenQ && pb < tau && !screens(q)) info.probe = true;
      let la = 0;
      if (VG) {
        let lo = 0, tr = 0;
        for (const ty in dq) { const res = code(p, q, p.type, ty); if (res === 1 && !safe) lo += dq[ty]; else if (res === 2 && !safeTie) tr += dq[ty]; }
        la = lethalAttack(p, m, q, survive, lo, tr);
        if (la) info.lethal = la;
      }
      const gc = guardCost(p, m) + la, mc = mothCost(p, m);
      if (gc) info.guard = gc;
      const st = stayCost(p);
      if (st) info.stay = st;
      return { s: s + noise + gc + mc + st, info };
    }
    // The screen exemption: a target that could reach my officer or my Volume within two moves may be struck.
    const officers = view.pieces.filter(p => p.owner === me && p.alive && (p.type === 'banner' || (INFO[p.type].mover && INFO[p.type].rank >= 4)));
    const compactOpening = view.cols === 7 && view.rows === 7 && turn <= view.deployRows;
    function screens(q) {
      // Across three neutral rows, many unmoved pieces are two steps from an
      // officer. Treat a silent piece as an urgent screen only at contact.
      const reach = compactOpening && !q.moved ? 1 : 2;
      return pMover(q) > 0 && officers.some(o => Math.abs(o.r - q.r) + Math.abs(o.c - q.c) <= reach);
    }

    const scored = moves.map(m => { const x = score(m); return typeof x === 'number' ? { m, s: x } : { m, s: x.s, info: x.info }; });
    // Combat rules (swap): the tactical swaps chooseSwap asks about (opts.swaps; nothing else passes it), each scored as its
    // two halves: each piece a quiet step to the other's square, the squares held as they are.
    if (opts.swaps) {
      const swapHalf = (p, r, c) => {
        const m = { pieceId: p.id, r, c, attack: null }, H = hereOf(p), there = threatAt(r, c, p, p.revealed, null);
        let v = positional(r, c, p) - H.pos + H.threat - there - eyeCost(r, c, p);
        if (XT && XT.quiet) v += XT.quiet(p, m, there, { threatAt, hide: p2 => (P ? hideOf(p2) : HIDE_COST[p2.type] || 0), swap: true });
        if (!P) return v;
        return v + stayCost(p) + sevenCost(p, m) + holdHome(p, m) + bold(p, m) + huntStep(p, m) + baitStep(p, m) + mothCost(p, m);
      };
      const swaps = opts.swaps.map(t => { const a = byId.get(t.a), b = byId.get(t.b); return { t, s: a && b ? swapHalf(a, b.r, b.c) + swapHalf(b, a.r, a.c) : -Infinity }; });
      Object.defineProperty(scored, 'swaps', { value: swaps, enumerable: false });
    }
    if (!P) return scored;
    // What the horrors made of the position (telemetry and tests; never shown on the fight screen).
    Object.defineProperty(scored, 'sit', { value: S, enumerable: false });
    // Combat rules (the pursuit): the hunt in force, and whether a move of the hunter's or the escort's still closes on
    // the candidate or the first guard of the walk (chooseEndTurn and the playouts' End turn wait while one does).
    if (CR && hunter) {
      let closes = false;
      for (const x of scored) {
        if (x.m.pass) continue;
        const p = byId.get(x.m.pieceId);
        if (!p || (p.id !== hunter.id && !(escort && p.id === escort.id))) continue;
        if (x.m.attack ? (huntCand && x.m.attack === huntCand.id) || (firstGuard && x.m.attack === firstGuard.id) : huntStep(p, x.m) > 1e-9) { closes = true; break; }
      }
      Object.defineProperty(scored, 'hunt', { value: { closes, hunter: hunter.id, escort: escort ? escort.id : null, cand: huntCand ? huntCand.id : null, guard: firstGuard ? firstGuard.id : null }, enumerable: false });
    }
    // The probe gate: a moth's attack on a hidden piece must beat the best quiet move by the skill's margin.
    let bestQuiet = -Infinity;
    for (const x of scored) if (!x.m.attack && x.s > bestQuiet) bestQuiet = x.s;
    // clock: behind near the limit the gate is off.
    if (bestQuiet > -Infinity && !press) for (const x of scored) {
      if (!x.info || !x.info.probe) continue;
      const target = byId.get(x.m.attack);
      const margin = (P.probeMargin || 0) + (compactOpening && !target.moved ? MOTH.compactOpening : 0);
      if (x.s < bestQuiet + margin) { x.s = Math.min(x.s, bestQuiet) - MOTH.gateDrop; x.info.gated = true; }
    }
    return scored;
  }

  function certainCapture(view, moves = Engine.legalMoves(view, view.side)) {
    const opp = Engine.opponent(view.side);
    const attacks = moves.filter(move => move.attack);
    if (!attacks.length) return null;
    const marks = beliefs(view), wire = Engine.wireCells(view, opp);
    return attacks.find(move => {
      const target = Engine.byId(view, move.attack);
      const confirmed = target.revealed && target.type === 'banner' &&
        (target.seen !== 'start' || !Deduce.shownMayOf(view.mods[opp]).length);
      if (!confirmed && marks.relaxed) return false;
      return Deduce.distOf(marks, target).banner === 1 && !Engine.wireHit(Engine.byId(view, move.pieceId), move, wire);
    }) || null;
  }

  /* One move from the scores, softly (temperature: the profile's temp, else opts.temperature, else 0.3). opts.why, an
   * object, is filled with what the chosen move was weighed as (the telemetry's ev.ai; docs/AI.md 3.2). */
  function chooseMove(view, opts) {
    opts = opts || {};
    const moves = Engine.legalMoves(view, view.side);
    const capture = certainCapture(view, moves);
    if (capture) {
      if (opts.why) opts.why.why = 'capture';
      return capture;
    }
    const rng = opts.rng || Math.random;
    const temperature = opts.profile ? opts.profile.temp : opts.temperature == null ? 0.3 : opts.temperature;
    // opts.scored: this view's scores already made with these options (the search's playouts, after AI.skipAction).
    const scored = opts.scored || scoreMoves(view, opts, moves);
    if (!scored.length) return null;
    const best = Math.max(...scored.map(x => x.s));
    const pick = x => {
      if (opts.why && x.info) Object.assign(opts.why, x.info, { gatedAny: scored.some(y => y.info && y.info.gated) });
      if (opts.why && scored.sit) Object.assign(opts.why, { phase: scored.sit.phase, endgame: scored.sit.endgame, lead: scored.sit.lead, T: scored.sit.T });
      return x.m;
    };
    if (temperature <= 0) return pick(scored.find(x => x.s === best));
    let total = 0;
    for (const x of scored) { x.w = Math.exp((x.s - best) / temperature); total += x.w; }
    let roll = rng() * total;
    for (const x of scored) { roll -= x.w; if (roll <= 0) return pick(x); }
    return pick(scored[scored.length - 1]);
  }

  /* ---------- The search's leaf (docs/AI.md 3.11) ----------
   * evaluate(s, side): what a position in a sampled world is worth to `side`, symmetric between the two sides but for a
   * drawn fight (a draw ends the player's descent, so it is near a win for the horrors). It reads a world the search
   * built from a view (js/search.js), never the real game: every piece in it is either the side's own or a guess drawn
   * from its marks. The playtest bot's evaluate (tools/playbot/players.js) without the player's run-level costs. */
  const EVAL = { win: 100, draw: 60, officer: 0.3, officerRank: 5, safety: 2.5, safeNear: 2, pressure: 0.6, clockT: 20, clock: 40, wake: 4 };
  function worthIn(s, type, owner) {
    const opp = Engine.opponent(owner);
    const alive = t => s.pieces.some(p => p.owner === opp && p.alive && p.type === t);
    switch (type) {
      case 'warlord': return 11;
      case 'captain': return 7;
      case 'colonel': return 5;
      case 'major': return 4;
      case 'sapper': return alive('mine') ? 3.6 : 2.5;
      case 'seer': return 2.2;
      case 'assassin': return alive('warlord') ? (combatHeld(s) ? ONE_WORTH : 4) : 1;
      case 'martyr': return 2;
      case 'mine': return 1.5;
      default: return 0;
    }
  }
  function evaluate(s, side) {
    const opp = Engine.opponent(side);
    if (s.phase === 'over') {
      if (s.winner === side) return EVAL.win;
      if (s.winner === opp) return -EVAL.win;
      return side === 'enemy' ? EVAL.draw : -EVAL.draw;
    }
    let v = 0;
    const hid = { player: 0, enemy: 0 }, vol = { player: null, enemy: null };
    for (const p of s.pieces) {
      if (!p.alive) continue;
      if (!p.revealed) hid[p.owner]++;
      if (p.type === 'banner') vol[p.owner] = p;
    }
    for (const p of s.pieces) {
      if (!p.alive || p.type === 'banner') continue;
      const sg = p.owner === side ? 1 : -1, other = Engine.opponent(p.owner);
      // A moth is worth what it may still learn (MOTH): more while the other side hides more.
      let w = p.type === 'runner' ? MOTH.base + MOTH.perHidden * Math.min(1, hid[other] / 10) : worthIn(s, p.type, p.owner);
      // A hidden officer keeps its cover.
      if (!p.revealed && INFO[p.type].mover && INFO[p.type].rank >= EVAL.officerRank) w += EVAL.officer;
      v += sg * w;
      // Pressure on the other side's Volume, and danger to one's own: a mover within two squares, or with a clear line
      // it may run (Engine.stepReach).
      const theirs = vol[other];
      if (theirs && INFO[p.type].mover) {
        const d = Math.abs(p.r - theirs.r) + Math.abs(p.c - theirs.c);
        v += sg * EVAL.pressure / (1 + d);
        let threat = d <= EVAL.safeNear ? EVAL.safety / Math.max(1, d) : 0;
        if (!threat && (p.r === theirs.r || p.c === theirs.c) && Engine.stepReach(s.mods[p.owner], p.type) >= d) {
          const dr = Math.sign(theirs.r - p.r), dc = Math.sign(theirs.c - p.c);
          let clear = true;
          for (let r = p.r + dr, c = p.c + dc; r !== theirs.r || c !== theirs.c; r += dr, c += dc) if (Engine.isLake(s, r, c) || Engine.pieceAt(s, r, c)) { clear = false; break; }
          if (clear) threat = EVAL.safety / EVAL.safeNear;
        }
        v += sg * threat;
      }
    }
    // Combat rules (the objectives, OBJ.eval): read on the sampled world as the rules read it (squares, owners, public
    // counts); zero with neither objective held, so classic play is unchanged.
    const md = s.mods || {}, has = id => !!((md.enemy && md.enemy[id]) || (md.player && md.player[id]));
    if (has('breach') && Engine.breachRow) {
      for (const X of ['player', 'enemy']) {
        const row = Engine.breachRow(s, X), Y = Engine.opponent(X), sg = X === side ? 1 : -1;
        for (const p of s.pieces) {
          if (!p.alive || p.owner !== X || p.r !== row) continue;
          // Whether a mover of Y's could remove it on Y's turn: beside it, or down a clear line it can run.
          let removable = false;
          for (const q of s.pieces) {
            if (removable || !q.alive || q.owner !== Y || !INFO[q.type] || !INFO[q.type].mover) continue;
            const d = Math.abs(q.r - p.r) + Math.abs(q.c - p.c);
            let reach = d === 1;
            if (!reach && (q.r === p.r || q.c === p.c) && Engine.stepReach(md[Y], q.type) >= d) {
              reach = true;
              const dr = Math.sign(p.r - q.r), dc = Math.sign(p.c - q.c);
              for (let r = q.r + dr, c = q.c + dc; r !== p.r || c !== p.c; r += dr, c += dc) if (Engine.isLake(s, r, c) || Engine.pieceAt(s, r, c)) { reach = false; break; }
            }
            if (!reach) continue;
            const res = Engine.outcome(q.type, p.type, Engine.fightOpts(s, q, p));
            if (res === 'attacker' || res === 'both' || res === 'capture') removable = true;
          }
          if (!removable) v += sg * (s.turn === Y ? OBJ.eval.stand : OBJ.eval.arrive);
          else if (s.turn === X) v += sg * OBJ.eval.arrive * 0.2;
        }
      }
    }
    if (has('rout') && Engine.routCount) {
      const R = s.memo && s.memo.enemy && s.memo.enemy.rout;
      if (R && R.t) {
        const gap = sd => Math.max(1, Engine.routCount(s, sd) - R.t[sd]);
        v += OBJ.eval.rout * (1 / gap(opp) - 1 / gap(side));
      }
    }
    // A master that woke in the look-ahead brings its awake twists for the rest of the fight.
    if (s.wake && s.awake && !s.awakeAtRoot) {
      const ws = s.wake.side || 'enemy';
      v += (ws === side ? 1 : -1) * EVAL.wake;
    }
    return v;
  }

  /* ---------- The horrors' private prior (docs/AI.md 3.3) ----------
   * weighBeliefs(view, belief, profile): a reweighted copy of the marks, used only inside the AI. Each hidden, living
   * piece of the other side that may be its Lullaby is weighed by where it stands: its own back row 1.0, its front row
   * with water directly ahead 0.5, an open front row (or anywhere else) 0.15; a corner 0.8; and 1 + 0.25 for each still
   * hidden friend beside it (at most 1.75), off when that side is Unreadable (the Asylum blanks moves: not to be
   * "fixed"). The Lullaby's chance moves by those weights, every other kind is scaled to keep each piece's sum, and a
   * piece the marks are sure of is left alone, so the support never changes: no kind becomes possible or impossible.
   * Only public behaviour goes in (squares, the moved flags), as anyone could count it. Deduce is untouched. */
  function weighBeliefs(view, belief, profile, memo) {
    const me = view.side, opp = Engine.opponent(me);
    // memory (skill 3+): where their Volume stood when the horrors' own view showed it, earlier this descent.
    const mem = profile && profile.layers && profile.layers.indexOf('memory') >= 0 && opp === 'player' && Array.isArray(memo) ? memo : null;
    const back = Engine.backRow(view, opp), front = Engine.frontRow(view, opp), ahead = opp === 'player' ? -1 : 1;
    const blind = !!(view.mods[opp] && view.mods[opp].unreadable);
    // answers (P8): while the False-Bottomed Valise may still trade the Lullaby away, a still friend says less.
    const stillK = profile && profile.layers && profile.layers.indexOf('answers') >= 0 && answersHeld(view, opp).indexOf('elasticDefense') >= 0 ? ANSWERS.elasticDefense.still : 1;
    const live = view.pieces.filter(q => q.owner === opp && q.alive);
    const at = new Map();
    for (const q of live) at.set(q.r * view.cols + q.c, q);
    const ws = [];
    let sumP = 0, sumW = 0;
    for (const q of live) {
      const b = belief.pieces[q.id];
      if (!b || b.known) continue;
      const pb = b.probs.banner || 0;
      if (!(pb > 0 && pb < 1)) continue;
      let w = q.r === back ? LULL.back : q.r === front && Engine.inBounds(view, q.r + ahead, q.c) && Engine.isLake(view, q.r + ahead, q.c) ? LULL.lake : LULL.front;
      if (q.c === 0 || q.c === view.cols - 1) w *= LULL.corner;
      if (!blind) {
        let n = 0;
        for (const [dr, dc] of Engine.DIRS) {
          const f = at.get((q.r + dr) * view.cols + (q.c + dc));
          if (f && Engine.inBounds(view, q.r + dr, q.c + dc) && !f.revealed && !f.moved) n++;
        }
        w *= Math.min(LULL.stillMax, 1 + LULL.still * stillK * n);
      }
      if (mem && mem.length) {
        let k = 1;
        for (const x of mem) { const d = Math.abs(x.r - q.r) + Math.abs(x.c - q.c); if (d === 0) k += MEMORY.same; else if (d === 1) k += MEMORY.near; }
        w *= Math.min(MEMORY.max, k);
      }
      ws.push({ q, b, pb, w });
      sumP += pb; sumW += pb * w;
    }
    const out = { pieces: Object.assign({}, belief.pieces), remaining: belief.remaining, hiddenCount: belief.hiddenCount, consistent: belief.consistent,
      relaxed: belief.relaxed, dropped: belief.dropped, weighted: true };
    if (!(sumW > 0)) return out;
    for (const { q, b, pb, w } of ws) {
      const nb = sumP * pb * w / sumW;
      const k = (1 - nb) / (1 - pb);
      const probs = {};
      for (const t in b.probs) probs[t] = t === 'banner' ? nb : b.probs[t] * k;
      out.pieces[q.id] = Object.assign({}, b, { probs, cands: b.cands.slice() });
    }
    return out;
  }

  /* ---------- The player-knowledge model (docs/AI.md 3.6) ----------
   * What the other side can know of view.side's pieces, from public fields only: where they stand, whether each has
   * moved, run far or been seen, the falls and the army counts. That side's own facts (its relics' answers) are not in
   * this view and are left out, so the model can only underestimate what it knows. */
  function asPlayerSees(view, p) {
    const blind = !!(view.mods[p.owner] && view.mods[p.owner].unreadable) && !p.revealed;
    const masked = !p.revealed && p.mask && p.alive;
    return { id: p.id, owner: p.owner, r: p.r, c: p.c, alive: p.alive, revealed: !!(p.revealed || masked),
      type: p.revealed ? p.type : masked ? p.mask : null, seen: p.revealed ? (p.seen || 'rule') : masked ? 'start' : null,
      moved: blind ? false : !!p.moved, movedFar: blind ? false : !!p.movedFar, far: blind ? 0 : p.far || 0, steps: blind ? 0 : p.steps || 0 };
  }
  function playerKnows(view) {
    const me = view.side, opp = Engine.opponent(me);
    const pv = { side: opp, cols: view.cols, rows: view.rows, armies: view.armies, mods: view.mods, facts: {}, zones: [],
      pieces: view.pieces.filter(p => p.owner === me).map(p => asPlayerSees(view, p)) };
    return beliefs(pv);
  }

  /* A turn-using action instead of a move, from the view alone (Engine.ACTIONS), or null. Today only Prodding Rod:
   * prod the hidden piece beside a 3 that is likeliest to be a trap, when the 3 has nothing better to do than
   * gamble on it: the odds of a trap are real (a quarter or more), an attack on it would risk the 3, and the 3 is
   * already known or the chance of a trap is high (opts.minTrap, opts.minRisk and opts.minHidden set the three bars). Both the horrors (a master that carries it) and the playtest
   * bot use it, so neither reads anything the view does not hold. */
  function chooseAction(view, opts) {
    opts = opts || {};
    if (certainCapture(view)) return null;
    // Combat rules (docs/COMBAT.md): Decline, Probe, the swap and End turn read the same one-ply scores, made once here.
    if (['exploit', 'probe', 'swap', 'coord'].some(id => xon(view, view.side, id))) opts = Object.assign({}, opts, { xBase: {} });
    // Stand down (docs/STACKING.md 7.8): an extra move a stacked count armed is refused when no move under its lock
    // scores above standing still (opts.standDown false: the caller weighs it itself).
    const stay = opts.standDown === false ? null : chooseStay(view, opts);
    if (stay) return stay;
    const sd = opts.standDown === false ? null : chooseStandDown(view, opts);
    if (sd) return sd;
    // Combat rules (docs/COMBAT.md): Decline and Probe, each null at once without its rule held (exploit, probe).
    const dc = opts.standDown === false ? null : chooseDecline(view, opts);
    if (dc) return dc;
    const pb = chooseProbe(view, opts);
    if (pb) return pb;
    // A side that keeps actions (the action economy's bank, js/revisions.js): a kept Recon is drawn when it can look,
    // a kept attack when its soldier stands beside a shown piece it beats. Kept steps stay kept.
    const bk = opts.banked === false ? null : chooseBanked(view, opts);
    if (bk) return bk;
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
    // Combat rules (docs/COMBAT.md): after the Prodding Rod (as it always was), a tactical swap, then End turn; both
    // null at once without their rules held (swap, coord).
    return chooseProd(view, opts) || chooseSwap(view, opts) || chooseEndTurn(view, opts);
  }
  /* A turn-using action's targets the turn still allows (js/rules.js): its own canUse and targets (which leave out a piece
   * that has acted this turn), and under coordinated turns only those the turn's baseline still allows
   * (Engine.coordAllowsAction, as Engine.canAction and useAction ask), so a second action is never an illegal one.
   * Classic: canUse and targets alone, as always. */
  function turnTargets(view, me, A) {
    if (!A || !A.canUse(view, me)) return [];
    const ts = A.targets(view, me);
    return xon(view, me, 'coord') && Engine.coordAllowsAction ? ts.filter(t => Engine.coordAllowsAction(view, me, A, t)) : ts;
  }
  function chooseBanked(view) {
    const me = view.side, A = Engine.ACTIONS.drawBanked;
    const ts = turnTargets(view, me, A);
    if (!ts.length) return null;
    // The targets index the bank as the action reads it (the living soldiers' kept actions, js/revisions.js bankOf).
    const bank = Engine.bankOf ? Engine.bankOf(view, me) : (view.memo[me] && view.memo[me].bank) || [];
    const rc = ts.find(t => t.at);
    if (rc) return { id: 'drawBanked', target: rc };
    for (const t of ts) {
      const b = bank[t.i];
      if (!b || b.type !== 'strike' || b.free) continue;
      const p = Engine.byId(view, b.by);
      if (!p || !p.alive) continue;
      const beats = Engine.DIRS.some(([dr, dc]) => {
        const q = Engine.pieceAt(view, p.r + dr, p.c + dc);
        return q && q.owner !== me && q.revealed && q.type && q.type !== 'banner' && Engine.outcome(p.type, q.type, Engine.fightOpts(view, p, q)) === 'attacker';
      });
      if (beats) return { id: 'drawBanked', target: t };
    }
    return null;
  }
  function chooseProd(view, opts) {
    const me = view.side, A = Engine.ACTIONS.prod;
    if (!A || !A.canUse(view, me)) return null;
    const ts = turnTargets(view, me, A);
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
  function chooseStay(view, opts) {
    const A = Engine.ACTIONS.stay, me = view.side;
    if (!A || !A.canUse(view, me)) return null;
    const scored = scoreMoves(view, Object.assign({}, opts, { noise: false }));
    return scored.length && scored.some(x => x.s > 0) ? null : { id: 'stay', target: null };
  }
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
    const ts = turnTargets(view, me, A);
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
    const ts = turnTargets(view, me, A);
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
  /* ---------- The ordeals' choosers (docs/ORDEALS.md 3.10, 3.27) ----------
   * Each is given the horrors' view alone and reads only it: positions, public marks and the horrors' own pencil marks. */
  /* The Rider: of `side`'s pieces it sees marked moved, with a free square or a horror beside them (Engine.puppets), the one
   * whose best answer is worst for that side, one ply: for each of its moves, an attack weighed over the marks' kinds by
   * the engine's own outcome, a step by what of the horrors' could strike it where it lands. */
  function pickPuppet(view, side) {
    const cands = Engine.puppets(view, side);
    if (!cands.length) return null;
    const belief = beliefs(view), val = makeValuer(view), me = view.side;
    const dist = q => (q.revealed && q.type ? { [q.type]: 1 } : Deduce.distOf(belief, q));
    let best = null;
    for (const q of cands) {
      const dq = dist(q);
      let top = -Infinity;
      for (const [dr, dc] of Engine.DIRS) {
        const r = q.r + dr, c = q.c + dc;
        if (!Engine.inBounds(view, r, c) || Engine.isLake(view, r, c)) continue;
        const x = Engine.pieceAt(view, r, c);
        if (x && x.owner === side) continue;
        let v = 0;
        for (const t in dq) {
          if (!dq[t] || !INFO[t].mover) continue;
          if (x) {
            const res = Engine.outcome(t, x.type, Engine.fightOpts(view, q, x, { attType: t }));
            v += dq[t] * (res === 'attacker' || res === 'capture' ? val(x.type, me) : res === 'defender' ? -val(t, side) : res === 'both' ? val(x.type, me) - val(t, side) : 0);
          } else {
            // A step: what of mine beside the square could strike it there.
            let worst = 0;
            for (const [er, ec] of Engine.DIRS) {
              const y = Engine.inBounds(view, r + er, c + ec) && Engine.pieceAt(view, r + er, c + ec);
              if (!y || y.owner !== me || !y.alive || !INFO[y.type].mover) continue;
              const res = Engine.outcome(y.type, t, Engine.fightOpts(view, y, q, { defType: t, defAt: [r, c] }));
              if (res === 'attacker') worst = Math.max(worst, val(t, side));
            }
            v -= dq[t] * worst * 0.8;
          }
        }
        top = Math.max(top, v);
      }
      if (top === -Infinity) top = 0;
      if (!best || top < best.v - 1e-9) best = { id: q.id, v: top };
    }
    return best ? best.id : null;
  }
  /* Moving Day: of each two of `side`'s pieces standing side by side (Engine.swapPairs), the swap worth most by the
   * horrors' marks: the piece likeliest to be the Volume pulled a square toward them, a shown officer pushed back
   * behind its lines. */
  function pickSwap(view, side) {
    const pairs = Engine.swapPairs(view, side);
    if (!pairs.length) return null;
    const belief = beliefs(view), val = makeValuer(view), fwd = side === 'player' ? -1 : 1;
    const pb = q => (q.revealed && q.type ? (q.type === 'banner' ? 1 : 0) : (Deduce.distOf(belief, q).banner || 0));
    const worth = (a, b) => {
      // a goes to b's square.
      const d = (b.r - a.r) * fwd;
      let w = 0;
      if (d > 0) w += 3 * pb(a);
      if (d < 0 && a.revealed && a.type && INFO[a.type] && INFO[a.type].mover) w += val(a.type, side) / 10;
      return w;
    };
    let best = null;
    for (const [ai, bi] of pairs) {
      const a = view.pieces.find(x => x.id === ai), b = view.pieces.find(x => x.id === bi);
      const w = worth(a, b) + worth(b, a);
      if (!best || w > best.w + 1e-9) best = { pr: [ai, bi], w };
    }
    return best.pr;
  }
  Engine.CHOOSERS.pickPuppet = pickPuppet;
  Engine.CHOOSERS.pickSwap = pickSwap;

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
        // An ordeal's gate (the Frost) holds a kind it freezes on that side's coming turn: asked per candidate, from
        // public facts only (docs/ORDEALS.md 3.11 "AI").
        if (!Engine.gateOk(view, q, { pieceId: q.id, r, c, attack: Engine.pieceAt(view, r, c) ? Engine.pieceAt(view, r, c).id : null }, ty)) continue;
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

  /* ======================================================================================================================
   * Combat rules (docs/COMBAT.md): the horrors' use of the combat rules.
   * Each part is asked only while a side holds the rule's switch: the public mod named by the rule's id (coord, probe
   * and so on), which Engine.createGame sets from cfg.combat on both sides, forward deployment and intentions on the
   * horrors alone. With no rule held every function here returns at once, so the classic rules (docs/COMBAT.md 18)
   * play exactly as before.
   * Everything reads the side's own view (positions, public fields, its own pencil marks and facts, the public memo) or
   * the horrors' own plan (g.aiPlan, never in a view), and draws no dice but the setup's own stream: the choices are
   * deterministic.
   * ==================================================================================================================== */
  const xon = (v, side, id) => !!(v && v.mods && v.mods[side] && v.mods[side][id]);
  const XP = {
    manuscript: { read: 1.5, near: 3, step: 0.1 },   // the read is worth an extra move; a mover within `near` closes in
    pressure: { fight: 0.35, depth: 0.25 },          // each × the urgency (the stage; half a stage more the round before the next)
    shelves: { ahead: 1 },                           // a passage closing within this many rounds is no road
    probe: { minGain: 0.35, leak: 0.5, threat: 0.15 },
    swap: { margin: 0.25, again: 0.25, window: 6 },   // the margin, and as much again for each swap of theirs in their last `window` turns
    intent: { step: 0.25, press: 0.5, probeHit: 0.4, strike: 1.0, hold: 0.2, holdR: 2, follow: 2, wait: 2, cheap: 3, clueEvery: 3,
      dur: { press: 8, probe: 6, hold: 8, bait: 8 } },
  };
  const mdist = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
  const byIdOrder = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  /* The Shifting Shelves (public: memo.enemy.shelves): the open passages that close as round `next` begins, when that is
   * this round or the next, as square indices; null when none (or the side holds no switch). */
  function shelvesClosing(view, me) {
    if (!xon(view, me, 'shelves')) return null;
    const S = view.memo && view.memo.enemy && view.memo.enemy.shelves;
    if (!S || !Array.isArray(S.cells) || !Number.isFinite(S.next)) return null;
    const k = S.next - ((view.turnCount || 0) + 1);
    if (!(k >= 0 && k <= XP.shelves.ahead)) return null;
    const out = new Set();
    for (const x of S.cells) if (x && !x.gone && !x.lake && !Engine.isLake(view, x.r, x.c)) out.add(x.r * view.cols + x.c);
    return out.size ? out : null;
  }
  /* The Shifting Shelves: the shelved passages that open as the horrors' turn ends (the change lands as round `next`
   * begins, after their turn), so the other side moves on them; as square indices, null when none. */
  function shelvesOpening(view, me) {
    if (me !== 'enemy' || !xon(view, me, 'shelves')) return null;
    const S = view.memo && view.memo.enemy && view.memo.enemy.shelves;
    if (!S || !Array.isArray(S.cells) || S.next !== (view.turnCount || 0) + 1) return null;
    const out = new Set();
    for (const x of S.cells) if (x && !x.gone && x.lake && Engine.isLake(view, x.r, x.c)) out.add(x.r * view.cols + x.c);
    return out.size ? out : null;
  }
  /* Steps from (r0, c0) to every square, round water and the squares in `block`, pieces aside. */
  function routeMap(view, r0, c0, block) {
    const d = new Array(view.rows * view.cols).fill(Infinity), q = [r0 * view.cols + c0];
    d[q[0]] = 0;
    for (let k = 0; k < q.length; k++) {
      const i = q[k], r = Math.floor(i / view.cols), c = i % view.cols;
      for (const [dr, dc] of Engine.DIRS) {
        const r2 = r + dr, c2 = c + dc;
        if (!Engine.inBounds(view, r2, c2) || Engine.isLake(view, r2, c2)) continue;
        const j = r2 * view.cols + c2;
        if (d[j] !== Infinity || (block && block.has(j))) continue;
        d[j] = d[i] + 1; q.push(j);
      }
    }
    return d;
  }

  /* Combat rules (the pursuit, ENDGAME): the cost of walking from every square to square index t0, round water and the
   * squares in `block`. Entering a square costs 1, and 1 + extra(o) where a piece o of `opp` stands on it (it must be
   * beaten to pass; t0 itself costs 1); the walker's own pieces stand aside in time, but for those that never move
   * (walkWalls). Dijkstra over the small board. */
  /* The walker's own pieces that never stand aside: its Volume, and its traps while they cannot step (no walking
   * traps, no step left: moveOnce, the side's own field). A walk through them is no road (bot measurement, 7 Dec 2026:
   * a Watch master fight ran out its 199 rounds with both Volumes shown; the escort's walk to the guard went through its
   * own Volume, so it stood still while the long road round the lake was open). Read from the walker's own view.
   * Returns the walls' square indices, or null when none stands. */
  function walkWalls(view, grid, opp) {
    const me = Engine.opponent(opp), tw = Engine.trapsWalk((view.mods && view.mods[me]) || null);
    let out = null;
    for (let i = 0; i < grid.length; i++) {
      const o = grid[i];
      if (!o || !o.alive || o.owner !== me || !INFO[o.type] || INFO[o.type].mover) continue;
      if (o.type === 'mine' && (tw || o.moveOnce > 0)) continue;
      (out || (out = new Uint8Array(grid.length)))[i] = 1;
    }
    return out;
  }
  function walkCost(view, grid, t0, opp, block, extra) {
    const cols = view.cols, n = view.rows * cols, wall = walkWalls(view, grid, opp);
    const D = new Float64Array(n).fill(Infinity), done = new Uint8Array(n);
    D[t0] = 0;
    for (;;) {
      let i = -1, b = Infinity;
      for (let k = 0; k < n; k++) if (!done[k] && D[k] < b) { b = D[k]; i = k; }
      if (i < 0) break;
      done[i] = 1;
      const o = grid[i];
      const w = i === t0 ? 1 : 1 + (o && o.alive && o.owner === opp ? extra(o) : 0);
      const r = (i / cols) | 0, c = i - r * cols;
      for (const [dr, dc] of Engine.DIRS) {
        const r2 = r + dr, c2 = c + dc;
        if (!Engine.inBounds(view, r2, c2) || Engine.isLake(view, r2, c2)) continue;
        const j = r2 * cols + c2;
        if (done[j] || (block && block.has(j)) || (wall && wall[j])) continue;
        if (D[i] + w < D[j]) D[j] = D[i] + w;
      }
    }
    return D;
  }
  /* walkCost with a whole number `extra` for every piece of theirs (Dial's buckets: the same costs, faster). */
  const WALKS = new WeakMap();
  // Scratch kept between calls (the walks themselves are new arrays, kept by their callers).
  let walkDone = new Uint8Array(0);
  const walkB = [];
  function walkInt(view, grid, t0, opp, block, extra) {
    const cols = view.cols, n = view.rows * cols, top = 1 + extra, wall = walkWalls(view, grid, opp);
    const D = new Float64Array(n).fill(Infinity);
    if (walkDone.length < n) walkDone = new Uint8Array(n);
    const done = walkDone;
    done.fill(0, 0, n);
    const B = walkB;
    for (let k = 0; k < B.length; k++) if (B[k]) B[k].length = 0;
    (B[0] || (B[0] = [])).push(t0);
    D[t0] = 0;
    for (let d = 0; d < B.length; d++) {
      const bucket = B[d];
      if (!bucket || !bucket.length) continue;
      for (let k = 0; k < bucket.length; k++) {
        const i = bucket[k];
        if (done[i] || D[i] !== d) continue;
        done[i] = 1;
        const o = grid[i];
        const w = i === t0 ? 1 : (o && o.alive && o.owner === opp ? top : 1);
        const r = (i / cols) | 0, c = i - r * cols;
        for (const [dr, dc] of Engine.DIRS) {
          const r2 = r + dr, c2 = c + dc;
          if (!Engine.inBounds(view, r2, c2) || Engine.isLake(view, r2, c2)) continue;
          const j = r2 * cols + c2;
          if (done[j] || (block && block.has(j)) || (wall && wall[j]) || D[j] <= d + w) continue;
          D[j] = d + w;
          (B[d + w] || (B[d + w] = [])).push(j);
        }
      }
    }
    return D;
  }
  /* The first piece of `opp` on the cheapest walk from square index `from` to t0 (walkCost's map D), or null when the
   * walk reaches t0 through no piece of theirs (or there is no walk). */
  function firstOnWalk(view, grid, D, from, t0, opp, extra) {
    const cols = view.cols;
    let i = from;
    for (let steps = 0; steps < view.rows * cols && D[i] > 0 && D[i] < Infinity; steps++) {
      const r = (i / cols) | 0, c = i - r * cols;
      let nx = -1, nb = Infinity;
      for (const [dr, dc] of Engine.DIRS) {
        const r2 = r + dr, c2 = c + dc;
        if (!Engine.inBounds(view, r2, c2) || Engine.isLake(view, r2, c2)) continue;
        const j = r2 * cols + c2;
        if (!(D[j] < Infinity)) continue;
        const o = grid[j];
        const w = j === t0 ? 1 : 1 + (o && o.alive && o.owner === opp ? extra(o) : 0);
        if (D[j] + w < nb - 1e-9) { nb = D[j] + w; nx = j; }
      }
      if (nx < 0 || nx === t0) return null;
      const o = grid[nx];
      if (o && o.alive && o.owner === opp) return o;
      i = nx;
    }
    return null;
  }

  /* The combat rules' terms in the one-ply score (scoreMoves' XQ and XA), or null when none applies.
   * manuscript: a mover ending a move on the unread Manuscript reads it, worth an extra move (read), less the cover a
   *   hidden reader gives up and the danger it then stands in shown; a mover within `near` steps of it closes in a little.
   * pressure: once quiet rounds near a stage, a fight, or a mover reaching a row no piece of the side has reached
   *   (the public progress), is preferred, the more the later the stage.
   * intent (the horrors' own plan, profile only): the intention in force (intentScorer). */
  function expTerms(view, me, P, PL) {
    const em = view.memo && view.memo.enemy;
    const M = xon(view, me, 'manuscript') && em && em.manuscript && !em.manuscript.by ? em.manuscript : null;
    const PR = xon(view, me, 'pressure') && em && em.pressure ? em.pressure : null;
    const IS = P && PL && xon(view, me, 'intent') ? intentScorer(view, me, PL) : null;
    let pu = 0;
    if (PR) {
      const T = Engine.PRESSURE, at = [T.warn, T.wide, T.narrow, T.show], st = PR.stage | 0;
      if (st < at.length && (st > 0 || PR.quiet >= at[0] - 1)) pu = st + (PR.quiet >= at[st] - 1 ? 0.5 : 0);
    }
    if (!M && !(pu > 0) && !IS) return null;
    const depthOf = r => (me === 'enemy' ? r : view.rows - 1 - r);
    const mDepth = PR && PR.depth ? PR.depth[me] || 0 : 0;
    const mRoute = M ? routeMap(view, M.r, M.c, shelvesClosing(view, me)) : null;
    return {
      quiet(p, m, there, k) {
        if (!INFO[p.type] || !INFO[p.type].mover) return 0;
        let v = 0;
        if (M && !k.swap) {
          if (m.r === M.r && m.c === M.c) {
            v += XP.manuscript.read;
            if (!p.revealed) v -= k.hide(p) + Math.max(0, k.threatAt(m.r, m.c, p, true, null) - there);
          } else {
            const a = mRoute[p.r * view.cols + p.c], b = mRoute[m.r * view.cols + m.c];
            if (b < a && b <= XP.manuscript.near) v += XP.manuscript.step;
          }
        }
        if (pu > 0 && depthOf(m.r) > mDepth) v += pu * XP.pressure.depth;
        if (IS) v += IS.quiet(p, m);
        return v;
      },
      attack(p, m, q, winTie, survive) {
        let v = 0;
        if (M && INFO[p.type].mover && m.r === M.r && m.c === M.c) v += survive * XP.manuscript.read;
        if (pu > 0) v += pu * XP.pressure.fight;
        if (IS) v += IS.attack(p, m, q, winTie);
        return v;
      },
    };
  }

  /* ---------- Intentions (intent, the horrors only) ----------
   * g.aiPlan.intent = { type, pieces, target: { id, r, c }, start, duration, progress, still, best, failed, done?, end?,
   * fell?, at?, why? }: a plan held over several turns, chosen by temperament (hungry: press toward the piece of theirs
   * likeliest to be the Volume; searching: probe the hidden piece whose marks are most spread with two cheap movers, or
   * two free movers below the officers when every cheap one holds a role;
   * patient: hold two movers near their own Volume; cunning: the bait walks out with a 6 or the 7 behind it, which
   * strikes where the bait falls). A move that advances it earns a modest bonus (XP.intent). It is measured after each
   * of the horrors' moves (nextIntent) and ends only on public facts: its target reached (a press's or probe's target
   * fallen, shown or gone over), its time run out, the bait's fall answered or left cold `wait` rounds after it fell
   * (never sooner: the striker's arrival is its own); a new one is drawn a round later. A piece of it that falls or
   * changes sides gives its place to the next mover the same rule takes (intentRefill): an ending on its own pieces would
   * tell their kinds by its timing (review, 7 Dec 2026: a hold takes the two free movers nearest their Volume, so "the
   * intention changed the round after their piece fell" told that piece stood near the Volume). Only where no mover can
   * take the place does a press, probe or bait end as lost (a hold stands with none). It is built from the view and the
   * plan alone, with no dice, and is plain JSON (the plan goes to Search.job and the worker). */
  const INTENT_OF = { hungry: 'press', searching: 'probe', patient: 'hold', cunning: 'bait' };
  const INTENT_TYPES = ['press', 'probe', 'hold', 'bait'];
  /* The movers an intention of `type` takes, best first, for its anchor `to` (the rule that chose its pieces, and the
   * one that refills them, intentRefill): hold, the free movers but the 7 nearest their Volume; press, the free movers
   * but the 7 nearest its target, the cheaper first; probe, the free movers worth at most `cheap` (or, where every cheap
   * one holds a role, the free movers below the officers) nearest its target; bait, the 6s and the 7 nearest the bait.
   * Free: no role the plan still holds them to, and not the bait. The horrors' own view and plan alone. */
  function intentPool(view, plan, type, to, val) {
    const me = view.side;
    const mine = view.pieces.filter(p => p.alive && p.r >= 0 && p.owner === me && INFO[p.type] && INFO[p.type].mover);
    const free = p => !(plan.roles && plan.roles[p.id] && planHolds(plan, p)) && p.id !== plan.bait;
    const near = (x, y) => mdist(x, to) - mdist(y, to);
    if (type === 'bait') return mine.filter(p => p.type === 'captain' || p.type === 'warlord').sort((x, y) => near(x, y) || byIdOrder(x, y));
    if (type === 'hold') return mine.filter(p => free(p) && p.type !== 'warlord').sort((x, y) => near(x, y) || byIdOrder(x, y));
    val = val || makeValuer(view);
    if (type === 'press') return mine.filter(p => free(p) && p.type !== 'warlord').sort((x, y) => near(x, y) || val(x.type, me) - val(y.type, me) || byIdOrder(x, y));
    let cheap = mine.filter(p => free(p) && val(p.type, me) <= XP.intent.cheap);
    if (!cheap.length) cheap = mine.filter(p => free(p) && INFO[p.type].rank <= 3);
    return cheap.sort((x, y) => near(x, y) || byIdOrder(x, y));
  }
  function intentFresh(view, plan) {
    const me = view.side, opp = Engine.opponent(me), t0 = view.turnCount || 0;
    let type = INTENT_OF[plan.temper] || 'probe';
    const live = view.pieces.filter(p => p.alive && p.r >= 0);
    const mine = live.filter(p => p.owner === me && INFO[p.type] && INFO[p.type].mover);
    const theirs = live.filter(q => q.owner === opp);
    const free = p => !(plan.roles && plan.roles[p.id] && planHolds(plan, p)) && p.id !== plan.bait;
    const val = makeValuer(view), belief = beliefs(view);
    const distQ = q => (q.revealed && q.type ? { [q.type]: 1 } : Deduce.distOf(belief, q));
    const mk = (ps, t) => {
      const I = { type, pieces: ps.map(p => p.id), target: { id: t.id, r: t.r, c: t.c }, start: t0, duration: XP.intent.dur[type],
        progress: 0, still: 0, best: null, failed: false };
      I.best = intentMetric(view, I);
      return I;
    };
    if (type === 'bait') {
      const b = plan.bait != null ? live.find(p => p.id === plan.bait && p.owner === me) : null;
      const strikers = b && planHolds(plan, b) ? intentPool(view, plan, 'bait', b) : [];
      if (strikers.length) return mk([b, strikers[0]], b);
      type = 'probe';
    }
    if (type === 'hold') {
      const vol = live.find(p => p.owner === me && p.type === 'banner');
      if (!vol) return null;
      const ps = intentPool(view, plan, 'hold', vol).slice(0, 2);
      return ps.length ? mk(ps, vol) : null;
    }
    if (type === 'press') {
      const tq = pressTarget(view, belief);
      if (!tq) return null;
      const ps = intentPool(view, plan, 'press', tq, val).slice(0, 2);
      return ps.length ? mk(ps, tq) : null;
    }
    // probe: with cheap free movers; where every cheap one holds a role (the runners are often the plan's sentinels), the
    // free movers below the officers (a 3 is worth more than `cheap` while the other side fields traps).
    let cheap = mine.filter(p => free(p) && val(p.type, me) <= XP.intent.cheap);
    if (!cheap.length) cheap = mine.filter(p => free(p) && INFO[p.type].rank <= 3);
    if (!cheap.length) return null;
    let tq = null, tv = -Infinity;
    for (const q of theirs) {
      if (q.revealed) continue;
      let d = Infinity;
      for (const p of cheap) d = Math.min(d, mdist(p, q));
      const v = entropy(distQ(q)) * (q.moved ? 1.3 : 1) - 0.2 * d;
      if (v > tv + 1e-9) { tv = v; tq = q; }
    }
    if (!tq) return null;
    return mk(intentPool(view, plan, 'probe', tq, val).slice(0, 2), tq);
  }
  /* A press's target as a fresh press takes it (intentFresh): the piece of the other side, hidden or shown with its kind
   * doubted, their marks hold likeliest the Volume. The horrors' marks of the other side's pieces alone (never their
   * own hidden kinds), so the press's clue may read it (publicClue). belief: beliefs(view), made here when not given. */
  function pressTarget(view, belief) {
    const opp = Engine.opponent(view.side);
    belief = belief || beliefs(view);
    let tq = null, tb = -1;
    for (const q of view.pieces) {
      if (!q.alive || !(q.r >= 0) || q.owner !== opp) continue;
      if (q.revealed && !(belief.pieces[q.id] && belief.pieces[q.id].doubted)) continue;
      const b = (q.revealed && q.type ? { [q.type]: 1 } : Deduce.distOf(belief, q)).banner || 0;
      if (b > tb + 1e-9) { tb = b; tq = q; }
    }
    return tq;
  }
  /* An intention's places made whole (the same rule that chose its pieces, intentPool, from the horrors' own view and
   * plan): a piece of it that fell, changed sides or left the board gives its place to the next mover the rule takes
   * for its anchor (a hold's Volume, a press's or probe's target, the bait or where it fell), not already in it; the bait
   * itself keeps its place (its fall is the plan). The start, target and time stay; the measure starts again from the
   * new pieces. A place no mover can take is left out. Returns I itself when every piece stands. Pure, like intentOf. */
  function intentRefill(view, plan, I) {
    if (!I || !Array.isArray(I.pieces) || !I.target) return I;
    const me = view.side, get = id => view.pieces.find(p => p.id === id);
    const stands = id => { const p = get(id); return !!p && p.alive && p.owner === me && p.r >= 0; };
    const from = I.type === 'bait' ? 1 : 0;
    if (I.pieces.every((id, k) => k < from || stands(id))) return I;
    const tgt = get(I.target.id);
    const to = tgt && tgt.alive && tgt.r >= 0 ? tgt : I.type === 'bait' ? I.at || null : null;
    if (!to) return I;   // its target is gone: nextIntent ends it on that (public) fact
    const keep = I.pieces.filter((id, k) => k < from || stands(id));
    const add = intentPool(view, plan, I.type, to).filter(p => keep.indexOf(p.id) < 0).slice(0, I.pieces.length - keep.length);
    const J = JSON.parse(JSON.stringify(I));
    J.pieces = keep.concat(add.map(p => p.id));
    J.best = intentMetric(view, J);
    return J;
  }
  // Whether a stored intention still stands as it was made (its pieces alive and the side's, its target as it needs; a
  // hold may stand with no piece left to it, a bait needs its striker).
  function intentLive(view, I) {
    if (!I || INTENT_TYPES.indexOf(I.type) < 0 || !Array.isArray(I.pieces) || !I.target) return false;
    if (I.type === 'bait' ? I.pieces.length < 2 : I.type !== 'hold' && !I.pieces.length) return false;
    const me = view.side, get = id => view.pieces.find(p => p.id === id);
    const need = I.type === 'bait' ? I.pieces.slice(1) : I.pieces;
    if (!need.every(id => { const p = get(id); return p && p.owner === me && p.alive; })) return false;
    const t = get(I.target.id);
    if (!t) return false;
    if (I.type === 'press' || I.type === 'probe') return t.owner !== me && t.alive && !t.revealed;
    if (I.type === 'hold') return t.owner === me && t.alive;
    return t.owner === me && (t.alive || t.r >= 0);
  }
  // How far it is from done (lower is better; 99 for no road): steps to the target, or the holders outside the ring.
  function intentMetric(view, I) {
    const me = view.side, get = id => view.pieces.find(p => p.id === id);
    const ps = I.pieces.map(get).filter(p => p && p.alive && p.owner === me && p.r >= 0);
    if (I.type === 'hold') { const v = get(I.target.id); return v ? -ps.filter(p => mdist(p, v) <= XP.intent.holdR).length : 0; }
    let to = null, who = ps;
    if (I.type === 'bait') {
      const b = get(I.target.id), s = get(I.pieces[1]);
      if (!s || !s.alive) return 99;
      to = b && b.alive ? b : I.at || (b && b.r >= 0 ? { r: b.r, c: b.c } : null);
      who = [s];
    } else to = get(I.target.id);
    if (!to || !(to.r >= 0)) return 99;
    const D = routeMap(view, to.r, to.c, shelvesClosing(view, me));
    let best = 99;
    for (const p of who) best = Math.min(best, D[p.r * view.cols + p.c]);
    return best === Infinity ? 99 : best;
  }
  /* The intention the horrors decide by now: the stored one while it stands (its places refilled, intentRefill); none in
   * the round after one ended; else a fresh one. Pure: the decision and the commit (js/run.js) compute the same one from
   * the same view and plan. */
  function intentOf(view, plan) {
    if (!plan || typeof plan !== 'object' || !xon(view, view.side, 'intent')) return null;
    const I = plan.intent;
    if (I && !I.failed && !I.done) { const J = intentRefill(view, plan, I); return intentLive(view, J) ? J : null; }
    if (I && (view.turnCount || 0) <= (I.end | 0)) return null;
    return intentFresh(view, plan);
  }
  /* After one of the horrors' moves: the intention used (intentOf before the move), or the stored one, measured on the
   * view after it. Returns what to store (null for none). */
  function nextIntent(view, plan, used) {
    if (!plan || typeof plan !== 'object') return null;
    const I0 = used || plan.intent;
    if (!I0 || typeof I0 !== 'object') return null;
    if (I0.failed || I0.done) return I0;
    // A piece of it that fell or changed sides (in their move, or in yours before it) gives its place to the next mover
    // the same rule takes (intentRefill): no ending on their own pieces.
    const I = JSON.parse(JSON.stringify(intentRefill(view, plan, I0)));
    const t = view.turnCount || 0, me = view.side, get = id => view.pieces.find(p => p.id === id);
    const end = (how, why) => Object.assign(I, how === 'failed' ? { failed: true } : { done: true }, { end: t, why });
    const tgt = get(I.target.id);
    if ((I.type === 'press' || I.type === 'probe') && (!tgt || !tgt.alive || tgt.revealed || tgt.owner === me)) return end('done', 'reached');
    if (I.type === 'hold' && (!tgt || !tgt.alive || tgt.owner !== me)) return end('failed', 'lost');
    // No mover left to take a place (a hold stands with none).
    const need = I.type === 'bait' ? I.pieces.slice(1) : I.pieces;
    if ((I.type !== 'hold' && !need.length) || need.some(id => { const p = get(id); return !p || !p.alive || p.owner !== me; })) return end('failed', 'lost');
    if (I.type === 'bait' && tgt && !tgt.alive) {
      if (I.fell == null) { I.fell = t; if (tgt.r >= 0) I.at = { r: tgt.r, c: tgt.c }; I.best = null; }
      const s = get(I.pieces[1]);
      if (I.at && s && s.r === I.at.r && s.c === I.at.c && I.struck == null) I.struck = t;
      // Ended `wait` rounds after the fall, struck or cold: the striker's arrival (its own kind) does not end it sooner.
      if (t - I.fell >= XP.intent.wait) return I.struck != null ? end('done', 'struck') : end('failed', 'cold');
    }
    // Progress is measured (I.progress, I.still) but ends nothing: a press or probe that makes none keeps its target till
    // its time (a stall read its pieces, chosen by their kinds).
    const mt = intentMetric(view, I);
    if (I.best == null || mt < I.best - 1e-9) { if (I.best != null) I.progress++; I.best = mt; I.still = 0; }
    else I.still++;
    if (t - I.start >= I.duration) return end(I.type === 'hold' || (I.type === 'bait' && I.fell == null) ? 'done' : 'failed', 'time');
    return I;
  }
  /* The clue an intention would give (the words are js/content.js INTENT_CLUES): null, or { type, side } with side
   * 'left', 'centre', 'right'
   * (thirds of the board's columns, as the player sees it) or 'wide' (no side told: the words name no place).
   * Honest but vague, and public: a function of the intention's type and, for press alone, its target's square. The
   * side is never read from the intention's own pieces: they were chosen by the horrors' hidden kinds (hold: the two
   * movers nearest their Volume; bait: a middling piece and the 6 or 7 nearest it; probe: their cheap movers; press:
   * movers only, never the 7), so their squares would point at those kinds (review, 6 Dec 2026: a hold clue named the
   * third of the hidden Volume 53% of the time against 36% by chance). press points at its target, a piece of yours
   * chosen from the horrors' marks of your pieces alone; probe's target is not used, for it is weighed by its
   * distance from their cheap movers. hold, probe and bait say 'wide'. Two worlds that differ only in the horrors'
   * hidden kinds, with the same player view, give the same clue (test/ai-endgame.test.js).
   * prevIntent: the intention before it (none, or one that ended); the same intention again gives null. */
  function intentClue(view, intent, prevIntent) {
    if (!view || !intent || INTENT_TYPES.indexOf(intent.type) < 0 || !Array.isArray(intent.pieces)) return null;
    if (prevIntent && prevIntent === intent) return null;
    if (prevIntent && !prevIntent.failed && !prevIntent.done && prevIntent.type === intent.type && prevIntent.start === intent.start &&
      JSON.stringify(prevIntent.pieces) === JSON.stringify(intent.pieces)) return null;
    const cols = view.cols;
    if (!(cols > 0)) return null;
    const t = intent.type === 'press' && intent.target && Number.isInteger(intent.target.c) ? intent.target : null;
    if (!t) return { type: intent.type, side: 'wide' };
    const x = (t.c + 0.5) / cols;
    return { type: intent.type, side: x < 1 / 3 ? 'left' : x > 2 / 3 ? 'right' : 'centre' };
  }
  /* The clue said at a scheduled round (clueDue), from public facts alone: the kind of intention their temperament forms
   * (drawn from the fight's seed and not shown on screen, so the clue hints at it), a cunning host's bait falling back to a probe once no 6 or 7 of theirs can
   * still stand by the public count (their army less the 6s and 7s shown fallen); a press's side the third of the piece
   * of yours a press of theirs would take now (pressTarget: their marks of your pieces), the others 'wide'. Never the
   * intention in force: whether one is (and which piece a probe went for, and when it ended) turns on their hidden kinds
   * (review, 7 Dec 2026: a probe whose target was just shown left a scheduled round silent in one world and said in
   * another the player could not tell from it). */
  function publicClue(view, plan) {
    if (!view || !(view.cols > 0)) return null;
    const me = view.side;
    let type = INTENT_OF[plan && plan.temper] || 'probe';
    if (type === 'bait') {
      const left = Object.assign({}, view.armies && view.armies[me]);
      for (const p of view.pieces) if (p.owner === me && !p.alive && p.revealed && p.type) left[p.type] = (left[p.type] || 0) - 1;
      if (!((left.captain || 0) > 0 || (left.warlord || 0) > 0)) type = 'probe';
    }
    if (type !== 'press') return { type, side: 'wide' };
    const t = pressTarget(view);
    if (!t) return { type, side: 'wide' };
    const x = (t.c + 0.5) / view.cols;
    return { type, side: x < 1 / 3 ? 'left' : x > 2 / 3 ? 'right' : 'centre' };
  }
  /* When the clue is said (js/run.js enemyCommit), on a public schedule: at the horrors' first decision at or after
   * every XP.intent.clueEvery-th turn of theirs (their public turn count, view.moves: turns 0, 3, 6, ...), the public
   * clue then (publicClue) is said only when it differs, by type or side, from the last clue said (plan.clued, their
   * own record). The round a clue can come on is the count's alone, and what it says public: never the round an
   * intention formed or ended, nor whether one is in force, which their own pieces' fates decided (review, 7 Dec 2026:
   * "a clue came the round after their piece fell" told where that piece stood). Returns null when this decision is
   * not the scheduled one, else { clued, clue }: clued, what plan.clued becomes ({ at: the slot read, and the type and
   * side of the last clue said }); clue, the clue to say, or null. Never under the classic rules (no intent switch).
   * The intention in force (js/run.js passes it) is not read. */
  const CLUE_SIDES = ['left', 'centre', 'right', 'wide'];
  function clueDue(view, plan) {
    if (!view || !plan || typeof plan !== 'object' || !xon(view, view.side, 'intent')) return null;
    const slot = Math.floor(((view.moves && view.moves[view.side]) || 0) / XP.intent.clueEvery);
    const last = clueKept(plan.clued);
    if (last && last.at >= slot) return null;
    const clue = publicClue(view, plan);
    const said = !!clue && !(last && last.type === clue.type && last.side === clue.side);
    const was = said ? clue : last && last.type ? last : null;
    return { clued: Object.assign({ at: slot }, was ? { type: was.type, side: was.side } : {}), clue: said ? clue : null };
  }
  /* plan.clued as a save keeps it: { at, type?, side? } (type and side together, or neither), else null. */
  function clueKept(x) {
    if (!x || typeof x !== 'object' || !Number.isInteger(x.at) || x.at < 0) return null;
    const out = { at: x.at };
    if (INTENT_TYPES.indexOf(x.type) >= 0 && CLUE_SIDES.indexOf(x.side) >= 0) { out.type = x.type; out.side = x.side; }
    return out;
  }
  /* A stored intention from a save, kept only as plain fields over pieces of the fight; else null. known(id): the id
   * names a piece of the fight, of either side (js/run.js passes it). A piece of an intention can change sides while
   * the intention is stored (its place is then refilled by intentOf and nextIntent, or the intention ended 'lost' where
   * no mover can take it), and an ended one is
   * still read for "none in the round after one ended" (intentOf), so a save keeps them as they were and the decision
   * after a reload is the same (review, 6 Dec 2026). Without known, only the horrors' own pieces (own(id)). */
  function sanitizeIntent(x, own, known) {
    if (!x || typeof x !== 'object' || INTENT_TYPES.indexOf(x.type) < 0 || !Array.isArray(x.pieces)) return null;
    const has = typeof known === 'function' ? known : own;
    const pieces = x.pieces.filter(id => typeof id === 'string' && has(id));
    const sq = v => Number.isInteger(v) && v >= 0 && v < 16;
    const t = x.target;
    if ((!pieces.length && x.type !== 'hold') || pieces.length !== x.pieces.length || pieces.length > 4 || !t || typeof t !== 'object' || typeof t.id !== 'string' || !sq(t.r) || !sq(t.c)) return null;
    const int = (v, d) => (Number.isInteger(v) ? v : d);
    const out = { type: x.type, pieces, target: { id: t.id, r: t.r, c: t.c }, start: Math.max(0, int(x.start, 0)),
      duration: Math.max(1, Math.min(60, int(x.duration, XP.intent.dur[x.type]))), progress: Math.max(0, int(x.progress, 0)),
      still: Math.max(0, int(x.still, 0)), best: Number.isFinite(x.best) ? x.best : null, failed: x.failed === true };
    if (x.done === true) out.done = true;
    if (Number.isInteger(x.end)) out.end = x.end;
    if (Number.isInteger(x.fell)) out.fell = x.fell;
    if (Number.isInteger(x.struck)) out.struck = x.struck;
    if (x.at && typeof x.at === 'object' && sq(x.at.r) && sq(x.at.c)) out.at = { r: x.at.r, c: x.at.c };
    if (typeof x.why === 'string' && x.why.length <= 12) out.why = x.why;
    return out;
  }
  /* The intention's bonus for one move: { quiet(p, m), attack(p, m, q, winTie) }, or null with none in force. */
  function intentScorer(view, me, plan) {
    const I = intentOf(view, plan);
    if (!I) return null;
    const S = XP.intent, get = id => view.pieces.find(p => p.id === id);
    const inI = id => I.pieces.indexOf(id) >= 0;
    const idx = (r, c) => r * view.cols + c;
    const block = shelvesClosing(view, me);
    const closer = (D, p, m) => {
      const a = D[idx(p.r, p.c)], b = D[idx(m.r, m.c)];
      if (a === Infinity && b === Infinity) return 0;
      return Math.max(-1, Math.min(2, a - b)) * S.step;
    };
    if (I.type === 'press' || I.type === 'probe') {
      const q = get(I.target.id);
      const D = routeMap(view, q.r, q.c, block);
      return {
        quiet: (p, m) => (inI(p.id) ? closer(D, p, m) : 0),
        attack: (p, m, q2, winTie) => (inI(p.id) && q2.id === q.id ? (I.type === 'probe' ? S.probeHit : S.press * winTie) : 0),
      };
    }
    if (I.type === 'hold') {
      const v = get(I.target.id);
      return {
        quiet(p, m) { if (!inI(p.id)) return 0; const a = mdist(p, v) <= S.holdR, b = mdist(m, v) <= S.holdR; return a === b ? 0 : b ? S.hold : -S.hold; },
        attack: () => 0,
      };
    }
    // bait: walk the bait out with its striker in reach; once it has fallen, the striker goes where it fell and strikes.
    const b = get(I.pieces[0]), s = get(I.pieces[1]), fwd = me === 'enemy' ? 1 : -1;
    if (b && b.alive) {
      const D = routeMap(view, b.r, b.c, block);
      return {
        quiet(p, m) {
          if (p.id === b.id) return (m.r - p.r) * fwd > 0 && mdist(s, m) <= S.follow ? S.step : 0;
          if (p.id !== s.id) return 0;
          return D[idx(p.r, p.c)] > S.follow ? closer(D, p, m) : mdist(m, b) > S.follow ? -S.step : 0;
        },
        attack: () => 0,
      };
    }
    const at = I.at || (b && b.r >= 0 ? { r: b.r, c: b.c } : null);
    if (!at) return null;
    const D = routeMap(view, at.r, at.c, block);
    return {
      quiet: (p, m) => (p.id === s.id ? closer(D, p, m) : 0),
      attack: (p, m, q, winTie) => (p.id === s.id && m.r === at.r && m.c === at.c ? S.strike * winTie : 0),
    };
  }

  /* ---------- The combat rules' turn actions (chooseAction) ----------
   * The scores are scoreMoves' own, without the jitter, with the horrors' plan and memory when the caller passed them
   * (opts.plan or opts.expPlan; Run's thinkFromView passes exp*, which nothing but these choosers reads). */
  const xopts = opts => Object.assign({}, opts, { noise: false, plan: opts.plan || opts.expPlan || null, memo: opts.memo || opts.expMemo || null });
  /* Those scores for the view: kept on chooseAction's opts.xBase for the decision (the swap's own, with the swaps, serve
   * the rest: the moves' scores are the same); a chooser asked alone makes its own. */
  function xScores(view, opts, swaps) {
    const H = opts.xBase;
    if (H && H.view === view && (!swaps || H.swaps === swaps)) return H.sc;
    const sc = scoreMoves(view, swaps ? Object.assign(xopts(opts), { swaps }) : xopts(opts));
    if (H) { H.view = view; H.sc = sc; H.swaps = swaps || null; }
    return sc;
  }
  // Combat rules (the pursuit): while hunting, never while a move of the hunter's or escort's still closes in.
  const nothingBetter = (view, opts) => { const sc = xScores(view, opts); return !(sc.length && (sc.some(x => x.s > 0) || (sc.hunt && sc.hunt.closes))); };
  /* Decline (exploit): an optional follow-up is refused when no step it allows scores above holding. */
  function chooseDecline(view, opts) {
    const A = Engine.ACTIONS.decline, me = view.side;
    if (!A || !xon(view, me, 'exploit') || opts.decline === false || !A.canUse(view, me)) return null;
    return nothingBetter(view, opts) ? { id: 'decline', target: null } : null;
  }
  /* End turn (coord): after the turn's first baseline action, when no move left scores above standing still (the
   * stand-down bar). A tactical swap is weighed before it (chooseSwap). */
  function chooseEndTurn(view, opts) {
    const A = Engine.ACTIONS.endTurn, me = view.side;
    if (!A || !xon(view, me, 'coord') || opts.endTurn === false || !A.canUse(view, me)) return null;
    return nothingBetter(view, opts) ? { id: 'endTurn', target: null } : null;
  }
  /* Probe (probe, free, once a fight): of the hidden pieces of theirs beside a mover of the side that the mover may
   * attack, or that may beat it where it stands, the one whose answer is worth most: for each answer (by the marks: a
   * mover answers by its rank, a still piece with one of the answers a living mover of theirs could give), the facts it
   * would add (the movers it rules out, as the engine's probe adds them), the move the one-ply score would then choose,
   * and what that gains over the move chosen without it; less what the other side learns of a hidden prober. Used when
   * the expected gain reaches XP.probe.minGain. The answer itself comes back through the engine (fx.learn). */
  const CMP3 = ['below', 'equal', 'above'];
  const cmp3 = (r, mine) => (r > mine ? 'above' : r === mine ? 'equal' : 'below');
  function chooseProbe(view, opts) {
    const me = view.side, A = Engine.ACTIONS.probe;
    if (!A || !xon(view, me, 'probe') || opts.probe === false || !A.canUse(view, me)) return null;
    const ts = A.targets(view, me);
    if (!ts.length) return null;
    const opp = Engine.opponent(me), so = xopts(opts), belief = beliefs(view);
    const legal = Engine.legalMoves(view, me);
    const byId = new Map(view.pieces.map(p => [p.id, p]));
    const movers = TYPES.filter(t => INFO[t].mover);
    const keyM = m => [m.pieceId, m.r, m.c, m.attack || ''].join('|');
    let base = null, baseKey = null;
    let best = null, bv = -Infinity;
    for (const t of ts) {
      const p = byId.get(t.by), q = byId.get(t.at);
      if (!p || !q) continue;
      const dq = Deduce.distOf(belief, q);
      const attacking = legal.some(m => m.pieceId === p.id && m.attack === q.id);
      if (!attacking) {
        let threat = 0;
        for (const ty in dq) if (INFO[ty].mover && Engine.outcome(ty, p.type, Engine.fightOpts(view, q, p, { attType: ty, defType: p.type })) === 'attacker') threat += dq[ty];
        if (threat < XP.probe.threat) continue;
      }
      const mine = INFO[p.type].rank;
      const left = t2 => (view.armies[opp][t2] || 0) - ((view.falls && view.falls[opp] && view.falls[opp][t2]) || 0);
      const can = CMP3.filter(a => movers.some(t2 => left(t2) > 0 && cmp3(INFO[t2].rank, mine) === a));
      const pool = can.length ? can : CMP3;
      const pa = { below: 0, equal: 0, above: 0 };
      for (const ty in dq) { if (INFO[ty].mover) pa[cmp3(INFO[ty].rank, mine)] += dq[ty]; else for (const a of pool) pa[a] += dq[ty] / pool.length; }
      if (!base) {
        const sc = xScores(view, opts);
        if (!sc.length) return null;
        let b0 = sc[0]; for (const x of sc) if (x.s > b0.s) b0 = x;
        base = b0; baseKey = keyM(b0.m);
      }
      let gain = 0;
      for (const a of CMP3) {
        if (!(pa[a] > 1e-6)) continue;
        const out = movers.filter(t2 => cmp3(INFO[t2].rank, mine) !== a);
        const had = (view.facts && view.facts[q.id]) || [];
        const facts = Object.assign({}, view.facts, { [q.id]: had.concat(out.filter(t2 => had.indexOf(t2) < 0)) });
        const sc = scoreMoves(Object.assign({}, view, { facts }), so, legal);
        let top = -Infinity, was = -Infinity;
        for (const x of sc) { if (x.s > top) top = x.s; if (keyM(x.m) === baseKey) was = x.s; }
        if (top > -Infinity && was > -Infinity) gain += pa[a] * (top - was);
      }
      const leak = !p.revealed && !(view.mods[me] && view.mods[me].unreadable) ? XP.probe.leak * (HIDE_COST[p.type] || 0) : 0;
      const v = gain - leak;
      if (v > bv + 1e-9) { bv = v; best = t; }
    }
    return best && bv >= XP.probe.minGain ? { id: 'probe', target: best } : null;
  }
  /* Tactical swap (swap): two movers of the side beside each other trade squares as the turn's action (under
   * coordinated turns, as its maneuver). Each swap is scored by scoreMoves as its two halves (each piece a quiet step to
   * the other's square); it is used only when the best beats the best move by XP.swap.margin (and standing still, when
   * End turn is open), and by XP.swap.again more for each swap of the side's in its last XP.swap.window turns (their
   * own plan's record, plan.swaps: the turn of each, by the public count). The scores take A.targets, which leaves out
   * the pair the side swapped on its last turn (the view carries memo.swapped: no swapping back).
   * Why the margin grows (bot measurement, 7 Dec 2026): each half is scored as a step by that piece, so terms that
   * follow a piece rather than a square (the hunter's step, an intention's pieces) paid a swap of two pieces they could
   * not tell apart, and the next turn the other one was the hunter and paid the swap back: two martyrs, or a martyr
   * and a sapper, traded squares 23 times in one fight, 57 to 110 rounds. A swap is no progress; a run of them must
   * be worth more each time. */
  function swapsLately(view, plan) {
    const S = plan && Array.isArray(plan.swaps) ? plan.swaps : null;
    if (!S || !S.length) return 0;
    const now = (view.moves && view.moves[view.side]) || 0;
    let n = 0;
    for (const k of S) if (Number.isInteger(k) && k < now && k >= now - XP.swap.window) n++;
    return n;
  }
  function chooseSwap(view, opts) {
    const me = view.side, A = Engine.ACTIONS.swap;
    if (!A || !xon(view, me, 'swap') || opts.swap === false || !A.canUse(view, me)) return null;
    let ts = A.targets(view, me);
    if (xon(view, me, 'coord') && Engine.coordAllowsAction) ts = ts.filter(t => Engine.coordAllowsAction(view, me, A, t));
    if (!ts.length) return null;
    const sc = xScores(view, opts, ts);
    let bs = null;
    for (const x of sc.swaps || []) if (!bs || x.s > bs.s + 1e-9) bs = x;
    if (!bs) return null;
    let bar = -Infinity;
    for (const x of sc) if (x.s > bar) bar = x.s;
    const E = Engine.ACTIONS.endTurn;
    if (E && xon(view, me, 'coord') && E.canUse(view, me)) bar = Math.max(bar, 0);
    const margin = XP.swap.margin + XP.swap.again * swapsLately(view, opts.plan || opts.expPlan || null);
    return bs.s > bar + margin ? { id: 'swap', target: bs.t } : null;
  }
  /* The search's playouts (js/search.js): a Decline or an End turn where a side holding the switch would take it.
   * opts.keep (an object): the scores made, kept as keep.scored for the move chosen after (chooseMove's opts.scored). */
  function skipAction(view, opts) {
    const me = view.side, D = Engine.ACTIONS.decline, E = Engine.ACTIONS.endTurn;
    const d = !!(D && xon(view, me, 'exploit') && D.canUse(view, me));
    const e = !d && !!(E && xon(view, me, 'coord') && E.canUse(view, me));
    if (!d && !e) return null;
    const sc = scoreMoves(view, Object.assign({}, opts, { noise: false }));
    if (opts.keep) opts.keep.scored = sc;
    return sc.length && (sc.some(x => x.s > 0) || (sc.hunt && sc.hunt.closes)) ? null : { id: d ? 'decline' : 'endTurn', target: null };
  }

  /* ---------- Forward deployment (forwardDeploy, the horrors only) ----------
   * After the layout is drawn, up to Engine.FORWARD_MAX (3) movers step out to the first neutral row, in a named shape
   * chosen by temperament: spear (hungry: three, officers, at the lane's head), outpost (patient: one sturdy piece at
   * the centre), pickets (searching, and with no temperament: two cheap pieces wide apart), lure (cunning: two mid
   * pieces near the centre). A column's piece is the one straight behind the square (a type may trade places with a
   * piece the shape prefers); never the Volume, a trap, a runner, the 7, a piece with a role (or the bait, or the piece
   * behind the bait) or one beside the Volume. A square is taken only where no piece of the other side could attack it
   * on its first move, wherever it stands in its zone (forwardSafe), and only if the Volume is no more exposed than
   * before (volumeReach). Drawn from the setup's own stream, once, only while the switch is held. */
  const FORWARD = {
    spear: { n: 3, prefer: ['captain', 'colonel', 'major'], cols: 'lane' },
    outpost: { n: 1, prefer: ['colonel', 'major', 'captain'], cols: 'centre' },
    pickets: { n: 2, prefer: ['sapper', 'seer', 'assassin', 'martyr'], cols: 'wide' },
    lure: { n: 2, prefer: ['major', 'colonel', 'martyr'], cols: 'centre' },
  };
  const FORWARD_BY = { hungry: 'spear', patient: 'outpost', searching: 'pickets', cunning: 'lure' };
  function chooseHorrorSetup(s, side, rng, opts) {
    rng = rng || Math.random;
    const out = horrorSetup0(s, side, rng, opts);
    if (xon(s, side, 'forwardDeploy') && !(opts && opts.clearFront)) forwardPass(s, side, out, rng, opts || {});
    // Combat rules (coord): the horrors' Volume is shielded from a raid on the other side's first turn (volumeShield).
    // Your own default layout, drawn here too, is left as it was.
    if (side === 'enemy' && out.plan && xon(s, Engine.opponent(side), 'coord')) return volumeShield(s, side, out, rng, opts || {});
    return out;
  }
  /* ---------- The Volume's shield at placement (combat rules) ----------
   * Under two actions a turn, an extra move (Forward!, the Manuscript, Exploitation) lets one piece of the other side
   * move twice in a turn: a runner down an open column and along the back row, or through a weak piece standing in
   * front of the Volume, takes it on the first turn (measured: about one setup in seven before this). The raid is read
   * from the side's own layout and the other side's public rules alone, as forwardSafe reads it: a test piece of every
   * moving kind the other side fields and a runner, on every square of its zone in turn, making SHIELD.moves moves of
   * its own (Engine.rawMoves, so lines, the pack's steps and tunnels are the engine's), passing a piece of ours only
   * by beating it (Engine.resolve on that world: the martyr's rule and the other side's public rules; a tie struck from
   * its own zone, where a friend stands beside it, is won under a formation or the pack). Abilities are hidden and not
   * assumed. A layout a raid
   * takes is mended (an empty square beside the Volume filled, a weak piece there traded for a firmer one, from
   * squares no role holds); one still taken is drawn again on a stream of its own, and the safest draw is kept. */
  const SHIELD = { moves: 2, mends: 6, redraws: 6 };
  // A blocker's order (a runner is turned by all of them; the 7 and a 1 are never moved for it).
  const BLOCKER = { mine: 0, sapper: 1, martyr: 2, major: 3, seer: 4, runner: 5, colonel: 6, captain: 7 };
  function raidWorld(s, side, layout) {
    const w = JSON.parse(JSON.stringify({ cols: s.cols, rows: s.rows, deployRows: s.deployRows, maxTurns: s.maxTurns, lakeGrid: s.lakeGrid, armies: s.armies, mods: s.mods, eyes: s.eyes || [] }));
    Object.assign(w, { phase: 'battle', turn: Engine.opponent(side), turnCount: 1, extra: { player: null, enemy: null }, movedThisTurn: { player: [], enemy: [] },
      memo: { player: {}, enemy: {} }, uses: { player: {}, enemy: {} }, burrow: [], pools: [], orders: {}, facts: { player: {}, enemy: {} } });
    w.pieces = layout.map((it, i) => ({ id: 'h' + i, owner: side, type: it.type, r: it.r, c: it.c, alive: true, revealed: false, quirks: [], moved: false, steps: 0, moveOnce: 0 }));
    return w;
  }
  /* The raids on the Volume: { n, entries } where n counts the (square, kind) starts that take it within k moves, and
   * entries the squares a raid passes through last: the square beside the Volume it strikes from or along, and every
   * piece of ours it beats on the way. */
  function volumeRaids(s, side, layout, k) {
    const vi = layout.findIndex(it => it.type === 'banner');
    if (vi < 0) return { n: 0, entries: [] };
    const opp = Engine.opponent(side), om = (s.mods && s.mods[opp]) || {};
    const w = raidWorld(s, side, layout), vol = w.pieces[vi], cols = s.cols;
    const kinds = new Set(['runner']);
    for (const t of Object.keys(s.armies[opp] || {})) if ((s.armies[opp][t] || 0) > 0 && INFO[t] && INFO[t].mover) kinds.add(t);
    for (const t of ((s.mods && s.mods[opp]) || {}).pack || []) if (INFO[t] && INFO[t].mover) kinds.add(t);
    const entries = new Set();
    const toward = (r, c) => [vol.r + Math.sign(r - vol.r), vol.c + Math.sign(c - vol.c)];
    // A raider that ends its first turn where it strikes the Volume (beside it, or a runner down a clear line) takes it
    // on its second unless a piece of ours strikes it first: one beside it, or one that runs a clear line to it,
    // beating or trading it (Engine.resolve on this world). The square beside the Volume it strikes along is an entry.
    const mine = w.pieces.filter(p => p !== vol && INFO[p.type] && INFO[p.type].mover);
    const answered = tp => mine.some(h => {
      if (!h.alive) return false;
      const d = Math.abs(h.r - tp.r) + Math.abs(h.c - tp.c);
      if (d !== 1) {
        if (h.r !== tp.r && h.c !== tp.c) return false;
        if (Engine.stepReach(s.mods && s.mods[side], h.type) < d) return false;
        const dr = Math.sign(tp.r - h.r), dc = Math.sign(tp.c - h.c);
        for (let r = h.r + dr, c = h.c + dc; r !== tp.r || c !== tp.c; r += dr, c += dc) if (Engine.isLake(w, r, c) || Engine.pieceAt(w, r, c)) return false;
      }
      const res = Engine.resolve(w, h, tp);
      return res === 'attacker' || res === 'both';
    });
    const strikes = tp => Engine.rawMoves(w, tp).some(m => m.attack === vol.id);
    const ends = (tp, path) => {
      if (!strikes(tp) || answered(tp)) return false;
      const [er, ec] = toward(tp.r, tp.c);
      entries.add(er * cols + ec);
      for (const i of path) entries.add(i);
      return true;
    };
    function go(tp, left, path) {
      for (const m of Engine.rawMoves(w, tp)) {
        if (m.attack) {
          const X = w.pieces.find(p => p.id === m.attack);
          if (!X || !X.alive) continue;
          if (X === vol) {
            const [er, ec] = toward(tp.r, tp.c);
            entries.add(er * cols + ec);
            for (const i of path) entries.add(i);
            return true;
          }
          const res = Engine.resolve(w, tp, X);
          // A tie struck from its own zone: a friend stands beside it there, so a formation or the pack wins it.
          const tieWon = res === 'both' && INFO[tp.type].rank === INFO[X.type].rank && Engine.inZone(s, opp, tp.r, tp.c) &&
            !!(om.formation || (om.pack && om.pack.indexOf(tp.type) >= 0));
          if (res !== 'attacker' && !tieWon) continue;
          const r0 = tp.r, c0 = tp.c;
          X.alive = false; tp.r = X.r; tp.c = X.c;
          const at = path.concat([X.r * cols + X.c]);
          const hit = ends(tp, at) || (left > 1 && go(tp, left - 1, at));
          X.alive = true; tp.r = r0; tp.c = c0;
          if (hit) return true;
        } else {
          // A move that cannot end within reach of the Volume with the moves left is not tried.
          if (tp.type !== 'runner' && Math.abs(m.r - vol.r) + Math.abs(m.c - vol.c) > 2 * Math.max(0, left - 1) + 1) continue;
          const r0 = tp.r, c0 = tp.c;
          tp.r = m.r; tp.c = m.c;
          const hit = ends(tp, path) || (left > 1 && go(tp, left - 1, path));
          tp.r = r0; tp.c = c0;
          if (hit) return true;
        }
      }
      return false;
    }
    let n = 0;
    for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
      if (!Engine.inZone(s, opp, r, c) || Engine.isLake(w, r, c) || Engine.pieceAt(w, r, c)) continue;
      for (const t of kinds) {
        if (t !== 'runner' && Math.abs(r - vol.r) + Math.abs(c - vol.c) > 2 * k + 1) continue;
        const tp = { id: 'raid', owner: opp, type: t, r, c, alive: true, revealed: false, quirks: [], moved: false, steps: 0, moveOnce: 0 };
        w.pieces.push(tp);
        if (go(tp, k, [])) n++;
        w.pieces.pop();
      }
    }
    return { n, entries: [...entries] };
  }
  /* Combat rules (coord): one piece of a side may move twice in its turn when an extra move goes to a different piece,
   * which may then take the turn's second action as well (two actions by two different pieces count only the turn's own).
   * The public sources: Forward! left, and the relics that pass a move to another piece after a move (the Parade Mace;
   * the Relay Baton, after a 2, 3 or 4; the Regimental Fife, to a piece beside the mover), or begin the turn with one
   * (the Rearguard’s Flask, while the side fields six movers or fewer: counted only when its pieces that may move are
   * six or fewer). `alive`: the side's pieces on the board, as the caller has them. */
  function extraTwice(view, side, alive, relicsOnly) {
    const m = (view.mods && view.mods[side]) || {};
    if (!m.coord) return false;
    if (!relicsOnly && Engine.ACTIONS && Engine.ACTIONS.forward && (Engine.usesLeft(view, side, 'forward') || 0) > 0) return true;
    const held = id => Engine.copies(m, id) > 0;
    if (held('paradeMace') || held('relayBaton') || held('regimentalFife')) return true;
    if (held('rearguardFlask') && alive) {
      let n = 0;
      for (const q of alive) if (q.r >= 0 && !(q.revealed && !(INFO[q.type] && INFO[q.type].mover))) n++;
      if (n <= 6) return true;
    }
    return false;
  }
  /* The Skirmishers' Side Drum (coord): when a 1 or 2 of the side moves, another 1 or 2 gets a tactical action, and may
   * take the turn's own after it: its 1s and 2s may move twice. */
  function drumTwice(view, side) {
    const m = (view.mods && view.mods[side]) || {};
    return !!m.coord && Engine.copies(m, 'skirmishDrum') > 0;
  }
  const LOW_KIND = ty => { const r = INFO[ty] && INFO[ty].rank; return r === 1 || r === 2; };
  function shieldMoves(s, side) {
    const om = (s.mods && s.mods[Engine.opponent(side)]) || {};
    // The Hobnailed Boots with a Forward!: one piece may make the march's two moves and the turn's own.
    return SHIELD.moves + (Engine.copies(om, 'forcedMarch') > 0 && (om.forward || 0) > 0 ? 1 : 0);
  }
  /* Mends a layout a raid takes: each entry square beside the Volume left empty is filled, and each piece of ours a
   * raid beats on an entry square is traded for a firmer one, from a square no role, bait or forward rank holds, never
   * beside the Volume itself. The setup's own limits hold for every piece moved: no trap on the front row where the
   * other side cleared it (the Cleared Aisle, opts.clearFront), no officer on a square it avoids (opts.avoid, the
   * Masonry Lens). Returns the raids left. */
  function mendShield(s, side, setup, k, opts) {
    const layout = setup.layout, plan = setup.plan;
    const cols = s.cols, vol = layout.find(it => it.type === 'banner');
    const front = Engine.frontRow(s, side), avoid = (opts && opts.avoid) || [];
    const allowed = (type, r, c) => !(opts && opts.clearFront && type === 'mine' && r === front) &&
      !(INFO[type].mover && INFO[type].rank >= 4 && avoid.some(([ar, ac]) => ar === r && ac === c));
    const fixed = new Set();
    for (const x of (plan && plan.roles) || []) fixed.add(x.r * cols + x.c);
    if (plan && plan.bait) fixed.add(plan.bait.r * cols + plan.bait.c);
    for (const n of (plan && plan.nests) || []) fixed.add(n.r * cols + n.c);
    let R = volumeRaids(s, side, layout, k);
    for (let step = 0; step < SHIELD.mends && R.n > 0; step++) {
      const at = i => layout.find(it => it.r * cols + it.c === i);
      const donors = layout.filter(it => BLOCKER[it.type] != null && Engine.inZone(s, side, it.r, it.c) && !fixed.has(it.r * cols + it.c) &&
        mdist(it, vol) > 1 && !(setup.forward && setup.forward.squares.some(([r, c]) => r === it.r && c === it.c)));
      donors.sort((a, b) => BLOCKER[a.type] - BLOCKER[b.type] || a.r - b.r || a.c - b.c);
      let done = false;
      for (const i of R.entries.slice().sort((a, b) => a - b)) {
        const r = Math.floor(i / cols), c = i % cols, x = at(i);
        if (!Engine.inZone(s, side, r, c) || Engine.isLake(s, r, c)) continue;
        if (!x) {
          if (mdist({ r, c }, vol) !== 1) continue;
          const d = donors.find(y => allowed(y.type, r, c));
          if (!d) continue;
          d.r = r; d.c = c; done = true; break;
        }
        if (x.type === 'banner' || BLOCKER[x.type] === 0) continue;
        const role = plan && (plan.roles || []).find(y => y.r === r && y.c === c);
        const firmer = donors.find(d => d !== x && BLOCKER[d.type] < (BLOCKER[x.type] != null ? BLOCKER[x.type] : 9) &&
          !(role && (!INFO[d.type].mover || d.type === 'warlord')) && allowed(d.type, r, c) && allowed(x.type, d.r, d.c));
        if (!firmer) continue;
        [x.type, firmer.type] = [firmer.type, x.type];
        done = true; break;
      }
      if (!done) break;
      R = volumeRaids(s, side, layout, k);
    }
    return R.n;
  }
  function volumeShield(s, side, setup, rng, opts) {
    const k = shieldMoves(s, side);
    let left = mendShield(s, side, setup, k, opts);
    if (!left) return setup;
    let best = setup, bestN = left;
    const seed = (rng() * 4294967296) >>> 0;
    for (let i = 1; i <= SHIELD.redraws && bestN > 0; i++) {
      const r2 = Engine.makeRng(Engine.hashOf(seed, 'shield' + i));
      const out = horrorSetup0(s, side, r2, opts);
      if (xon(s, side, 'forwardDeploy') && !opts.clearFront) forwardPass(s, side, out, r2, opts);
      if (!out.plan) continue;
      const n = mendShield(s, side, out, k, opts);
      if (n < bestN) { best = out; bestN = n; }
    }
    return best;
  }
  // The Volume's exposure: the fewest steps from outside the side's zone to an empty square beside it (through empty
  // squares, round water), and how many squares beside it are empty.
  function volumeReach(s, side, layout) {
    const vol = layout.find(it => it.type === 'banner');
    if (!vol) return { d: Infinity, open: 0 };
    const n = s.rows * s.cols, occ = new Uint8Array(n), d = new Array(n).fill(Infinity), q = [];
    for (const it of layout) occ[it.r * s.cols + it.c] = 1;
    for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
      const i = r * s.cols + c;
      if (Engine.inZone(s, side, r, c) || Engine.isLake(s, r, c) || occ[i]) continue;
      d[i] = 0; q.push(i);
    }
    for (let k = 0; k < q.length; k++) {
      const i = q[k], r = Math.floor(i / s.cols), c = i % s.cols;
      for (const [dr, dc] of Engine.DIRS) {
        const r2 = r + dr, c2 = c + dc;
        if (!Engine.inBounds(s, r2, c2) || Engine.isLake(s, r2, c2)) continue;
        const j = r2 * s.cols + c2;
        if (occ[j] || d[j] !== Infinity) continue;
        d[j] = d[i] + 1; q.push(j);
      }
    }
    let best = Infinity, open = 0;
    for (const [dr, dc] of Engine.DIRS) {
      const r = vol.r + dr, c = vol.c + dc;
      if (!Engine.inBounds(s, r, c) || Engine.isLake(s, r, c) || occ[r * s.cols + c]) continue;
      open++; best = Math.min(best, d[r * s.cols + c]);
    }
    return { d: best, open };
  }
  /* Whether no piece of the other side could attack one of `side`'s pieces standing outside its zone on that side's first
   * move, whatever its placement: a test piece of every moving kind it fields and a runner, each with diagonal steps and
   * gills (abilities are hidden), on every square of its zone in turn, the board otherwise holding only `side`'s
   * layout; by Engine.rawMoves under the other side's public rules (lines, the pack's and the spans' two steps, tunnels
   * under water). Where those rules let one piece move twice on its first turn (the Hobnailed Boots with a Forward! use, or
   * the orders that give one), every first step is followed by a second. (Fleet held twice, a hidden ability, runs a
   * piece again after a run of two squares or more; it is not assumed, since no forward square of a 7x7 board is out of
   * reach of that second run: the forward ranks are kept from every reach the horrors can know of.) Where they move the water at placement (the
   * Dig's walls), the board is tried with the movable water gone and with water laid beside each forward square; where
   * they set traps forward and vault their own traps, with a trap of theirs beside each forward square. */
  function forwardSafe(s, side, layout) {
    const fwd = [];
    layout.forEach((it, i) => { if (!Engine.inZone(s, side, it.r, it.c)) fwd.push(i); });
    if (!fwd.length) return true;
    const opp = Engine.opponent(side), om = (s.mods && s.mods[opp]) || {};
    const kinds = new Set(['runner']);
    for (const t of Object.keys(s.armies[opp] || {})) if ((s.armies[opp][t] || 0) > 0 && INFO[t] && INFO[t].mover) kinds.add(t);
    for (const t of om.pack || []) if (INFO[t] && INFO[t].mover) kinds.add(t);
    const twice = Engine.copies(om, 'forcedMarch') > 0 && ((om.forward || 0) > 0 || !!om.orders);
    const mk = lakes => {
      const w = JSON.parse(JSON.stringify({ cols: s.cols, rows: s.rows, deployRows: s.deployRows, maxTurns: s.maxTurns, lakeGrid: lakes, armies: s.armies, mods: s.mods, eyes: s.eyes || [] }));
      Object.assign(w, { phase: 'battle', turn: opp, turnCount: 1, extra: { player: null, enemy: null }, movedThisTurn: { player: [], enemy: [] },
        memo: { player: {}, enemy: {} }, uses: { player: {}, enemy: {} }, burrow: [], pools: [], orders: {}, facts: { player: {}, enemy: {} } });
      w.pieces = layout.map((it, i) => ({ id: 'h' + i, owner: side, type: it.type, r: it.r, c: it.c, alive: true, revealed: false, quirks: [], moved: false, steps: 0, moveOnce: 0 }));
      return w;
    };
    const eye = (r, c) => (s.eyes || []).some(([er, ec]) => er === r && ec === c);
    const mid = (r, c) => Engine.inBounds(s, r, c) && r >= s.deployRows && r < s.rows - s.deployRows;
    const taken = new Set(layout.map(it => it.r * s.cols + it.c));
    const worlds = [mk(s.lakeGrid.slice())];
    if (om.layWalls) {
      const g = s.lakeGrid.slice();
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) if (mid(r, c) && !eye(r, c) && Engine.isLake(s, r, c)) g[r * s.cols + c] = 0;
      worlds.push(mk(g));
      if (om.tunnel) {
        const g2 = s.lakeGrid.slice();
        for (const i of fwd) for (const [dr, dc] of Engine.DIRS) {
          const r = layout[i].r + dr, c = layout[i].c + dc;
          if (mid(r, c) && !eye(r, c) && !taken.has(r * s.cols + c)) g2[r * s.cols + c] = 1;
        }
        worlds.push(mk(g2));
      }
    }
    if (om.layLine && Engine.copies(om, 'forwardTraps') > 0) {
      const w = mk(s.lakeGrid.slice());
      let k = 0;
      for (const i of fwd) for (const [dr, dc] of Engine.DIRS) {
        const r = layout[i].r + dr, c = layout[i].c + dc;
        if (!mid(r, c) || Engine.isLake(s, r, c) || taken.has(r * s.cols + c) || w.pieces.some(p => p.r === r && p.c === c)) continue;
        w.pieces.push({ id: 'pt' + (k++), owner: opp, type: 'mine', r, c, alive: true, revealed: false, quirks: [], moved: false, steps: 0, moveOnce: 0 });
      }
      worlds.push(w);
    }
    const fwdIds = new Set(fwd.map(i => 'h' + i));
    const hit = mv => !!mv.attack && fwdIds.has(mv.attack);
    for (const w of worlds) {
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
        if (!Engine.inZone(s, opp, r, c) || Engine.isLake(w, r, c) || Engine.pieceAt(w, r, c)) continue;
        for (const t of kinds) {
          const tp = { id: 'ptest', owner: opp, type: t, r, c, alive: true, revealed: false, quirks: ['manyJointed', 'gills'], moved: false, steps: 0, moveOnce: 0 };
          w.pieces.push(tp);
          let bad = false;
          const ms = Engine.rawMoves(w, tp);
          if (ms.some(hit)) bad = true;
          else if (twice) {
            for (const m1 of ms) {
              if (m1.attack) continue;
              tp.r = m1.r; tp.c = m1.c;
              bad = Engine.rawMoves(w, tp).some(hit);
              tp.r = r; tp.c = c;
              if (bad) break;
            }
          }
          w.pieces.pop();
          if (bad) return false;
        }
      }
    }
    return true;
  }
  function forwardCols(s, shape, plan, frng) {
    const centre = (s.cols - 1) / 2;
    const anchor = shape.cols === 'lane' && plan && plan.lane != null ? plan.lane : centre;
    const key = c => (shape.cols === 'wide' ? Math.abs(Math.abs(c - centre) - Math.max(0, centre - 1)) : Math.abs(c - anchor));
    const cols = [];
    for (let c = 0; c < s.cols; c++) cols.push({ c, k: key(c), t: frng() });
    return cols.sort((a, b) => a.k - b.k || a.t - b.t).map(x => x.c);
  }
  function forwardPass(s, side, setup, rng, opts) {
    const frng = Engine.makeRng(Engine.hashOf((rng() * 4294967296) >>> 0, 'forward'));
    const layout = setup.layout, plan = setup.plan;
    const F = Engine.forwardRow(s, side), front = Engine.frontRow(s, side), fwd = side === 'player' ? -1 : 1;
    const shapeId = FORWARD_BY[opts.temper] || 'pickets', shape = FORWARD[shapeId];
    const n = Math.min(shape.n, Engine.FORWARD_MAX || 3);
    const at = (r, c) => layout.find(it => it.r === r && it.c === c);
    const vol = layout.find(it => it.type === 'banner');
    const fixed = [];
    if (plan) {
      for (const x of plan.roles || []) fixed.push([x.r, x.c]);
      if (plan.bait) { fixed.push([plan.bait.r, plan.bait.c]); fixed.push([plan.bait.r - fwd, plan.bait.c]); }
    }
    const isFixed = it => fixed.some(([r, c]) => r === it.r && c === it.c);
    const watched = it => (opts.avoid || []).some(([r, c]) => r === it.r && c === it.c);
    const officer = t => INFO[t].mover && INFO[t].rank >= 4;
    const eyeNear = (r, c) => (s.eyes || []).some(([er, ec]) => Math.abs(er - r) + Math.abs(ec - c) <= 1);
    const placed = [];
    const eligible = it => !!it && placed.indexOf(it) < 0 && INFO[it.type] && INFO[it.type].mover && !INFO[it.type].far && it.type !== 'warlord' &&
      Engine.inZone(s, side, it.r, it.c) && !isFixed(it) && !(vol && mdist(it, vol) === 1);
    const pref = t => { const k = shape.prefer.indexOf(t); return k < 0 ? shape.prefer.length : k; };
    const before = volumeReach(s, side, layout);
    for (const c of forwardCols(s, shape, plan, frng)) {
      if (placed.length >= n) break;
      if (!Engine.middleDeploy(s, F, c) || at(F, c) || (Engine.poolAt && Engine.poolAt(s, F, c))) continue;
      if (vol && mdist({ r: F, c }, vol) <= 1) continue;
      if (opts.avoid && opts.avoid.length && eyeNear(F, c)) continue;
      const B = at(front, c);
      let src = null;
      if (B) { if (eligible(B)) src = B; }
      else src = layout.filter(eligible).sort((x, y) => pref(x.type) - pref(y.type) || mdist(x, { r: F, c }) - mdist(y, { r: F, c }) || x.r - y.r || x.c - y.c)[0] || null;
      if (!src) continue;
      let partner = null;
      if (pref(src.type) >= shape.prefer.length) {
        const ps = layout.filter(it => it !== src && eligible(it) && pref(it.type) < shape.prefer.length && !(watched(it) && officer(src.type)));
        ps.sort((x, y) => pref(x.type) - pref(y.type) || x.r - y.r || x.c - y.c);
        partner = ps[0] || null;
      }
      const was = { r: src.r, c: src.c, type: src.type };
      if (partner) [src.type, partner.type] = [partner.type, src.type];
      src.r = F; src.c = c;
      const after = volumeReach(s, side, layout);
      if (Engine.forwardSquare(s, side, src) && after.d >= before.d && after.open <= before.open && forwardSafe(s, side, layout)) { placed.push(src); continue; }
      src.r = was.r; src.c = was.c;
      if (partner) [src.type, partner.type] = [partner.type, src.type];
    }
    if (placed.length) setup.forward = { shape: shapeId, squares: placed.map(it => [it.r, it.c]) };
    return setup;
  }

  return { certainCapture, pickPuppet, pickSwap, SEA, TEMPER, ANSWERS, answersHeld, answersActing, answersOf, temperSetup, EVAL, evaluate, SEVEN, CLOCK, BLUFF, MEMORY, ENDGAME, TWIST, SIGN, situation, twistsDue, moversLeft, positionKey, SETUP, STAY, chooseHorrorSetup, planOf, planHolds, VOLUME_WORTH, LULL, VOI, MOTH, GUARD, HUNT, weighBeliefs, playerKnows, asPlayerSees, beliefKey, DISGUISE, faceDoubt, ONE_WORTH, resetCaches, growthHeld, chooseSetup, eyeAvoid, chooseDeploy, chooseDispatch, chooseStandDown, chooseSurvey, chooseFortify, walkDist, chooseMove, chooseAction, chooseTrade, eyeWatched, threatOn, scoreMoves, beliefs, estimate, bannerExposed, openLanes, laneColumns,
    // Combat rules (docs/COMBAT.md)
    XP, FORWARD, chooseDecline, chooseEndTurn, chooseProbe, chooseSwap, swapsLately, skipAction, expTerms, shelvesClosing, routeMap, intentOf, intentFresh, fightFlags,
    intentMetric, intentLive, nextIntent, sanitizeIntent, forwardSafe, volumeReach, horrorSetup0, SHIELD, VGUARD, OBJ, profileFor, volumeRaids, HABIT, habitsOf,
    // Combat rules: the pursuit, the objectives, the intention's clue
    OBJ, walkCost, walkInt, walkWalls, firstOnWalk, combatHeld, intentClue, publicClue, pressTarget, clueDue, clueKept, intentRefill, intentPool, turnTargets, chooseProd };
});
