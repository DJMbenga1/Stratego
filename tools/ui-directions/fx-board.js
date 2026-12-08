/* UI directions prototype: the board's animations (fx.js has the kills and the finds). Most teach a rule as it
 * happens: a clash shows both ranks meeting, a trap goes off in its floor's matter, a relic or an ability shows
 * where it fired, a power's reveal looks unlike an attack's, a runner's dash shows its four squares. Same rules as
 * fx.js: pixel art at one logical pixel = 2 CSS px, whole frames, dithered light, frame(t) a pure function of t. */
(function (root) {
  'use strict';
  const FX = root.UIFX, X = FX.lib, D = root.UID, S = root.FD.Sprites, SCR = root.UISCREENS;
  const { FPS, U, col, C, raster, rng, gauss, fr, ev, seq, box, spritePx, overlay, star, splat, burst, makeBurst, FRESH } = X;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const px32 = (d, k) => ((255 << 24) | (d[k + 2] << 16) | (d[k + 1] << 8) | d[k]) >>> 0;
  const SHAKE = [[1, 0], [-1, 1], [1, -1], [-1, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [1, 0], [0, 0]];
  const shake = (el, t, t0, len, amp) => {
    const k = fr(t - t0);
    if (t >= t0 && k < len) { const [a, b] = SHAKE[k % SHAKE.length], m = Math.max(1, Math.round(amp * (1 - k / len) / 2)) * 2; el.style.transform = `translate(${a * m}px,${b * m}px)`; return true; }
    return false;
  };
  // The matter of each floor: what a trap throws, and what a defused one crumbles into.
  const MATTER = {
    1: ['#efe4c6', '#cbb88e', '#8a7a58'], 2: ['#e3c06a', '#9a5a32', '#4a2a1a'], 3: ['#bfe6ee', '#6aa2b4', '#2a4a5a'],
    4: ['#f2eee4', '#c8c2b4', '#8a8478'], 5: ['#f0c050', '#a0522d', '#4a3a30'], 6: ['#eab0a8', '#b45a6a', '#6a2a3a'],
  };

  /* ---------- the stage: the fight screen with a board of the scene's own ---------- */
  function pieces(drop = [], add = []) {
    const at = (p, r, c) => p.r === r && p.c === c;
    const P = D.board.pieces.filter(p => !drop.some(([r, c]) => at(p, r, c))).map(p => ({ ...p }));
    P.forEach(p => { delete p.target; delete p.sel; if (p.mark === '≤4') delete p.mark; });
    for (const p of add) { const i = P.findIndex(x => at(x, p.r, p.c)); if (i >= 0) P.splice(i, 1); P.push({ ...p }); }
    return P;
  }
  function stage(dv, floor, P, log) {
    const saved = D.board.pieces, savedLog = D.fight.log;
    D.board.pieces = P; if (log) D.fight.log = log;
    SCR.render(dv, 'enamel', floor, 'fight');
    D.board.pieces = saved; D.fight.log = savedLog;
    dv.querySelectorAll('.mv').forEach(e => e.remove());
    const board = dv.querySelector('.board'), els = [...board.querySelectorAll('.pc')];
    const bb = box(board, dv), cs = bb.w / 7;
    const bcv = document.createElement('canvas'); bcv.className = 'fxb'; bcv.width = Math.round(bb.w / U); bcv.height = Math.round(bb.h / U);
    board.prepend(bcv);
    const st = { actors: {}, dv, board, bb, cs, c2: cs / U, bx: bb.x / U, by: bb.y / U, O: overlay(dv), Bd: raster(bcv), P, floor,
      el: (r, c) => els[P.findIndex(p => p.r === r && p.c === c)],
      cell: (r, c) => ({ x: bb.x + c * cs, y: bb.y + r * cs }),
      ctr: (r, c) => ({ x: (bb.x + (c + .5) * cs) / U, y: (bb.y + (r + .5) * cs) / U }),
      fig: (r, c) => ({ x: (bb.x + (c + .09) * cs) / U, y: (bb.y + r * cs) / U, w: .82 * cs / U, h: .82 * cs / U }),
      begin() { st.O.clear(); st.Bd.clear(); }, end() { st.O.flush(); st.Bd.flush(); },
    };
    st.crop = () => ({ x: bb.x - 34, y: bb.y - 34, w: bb.w + 68, h: bb.h + 68 });
    return st;
  }
  // A piece on the board: every frame sets all of it (where it stands, shown or not, its face, its rank plate).
  function actor(st, r, c) {
    const key = r + ',' + c; if (st.actors[key]) return st.actors[key];
    const el = st.el(r, c), fig = el.querySelector('.fig'), mk = el.querySelector('.mk'), rk = el.querySelector('.rk');
    const src0 = fig.getAttribute('src'), hid0 = el.classList.contains('hid'), open0 = el.classList.contains('open'), rk0 = rk ? rk.textContent : null;
    let rkNew = null;
    const setSrc = s => { if (fig.getAttribute('src') !== s) fig.setAttribute('src', s); };
    return st.actors[key] = { el, fig, r, c,
      apply(o = {}) {
        el.style.transform = o.dx || o.dy ? `translate(${ev(o.dx || 0)}px,${ev(o.dy || 0)}px)` : '';
        el.style.zIndex = o.z || '';
        el.style.visibility = o.vis === false ? 'hidden' : '';
        el.style.clipPath = o.clip || '';
        fig.style.filter = o.white ? 'brightness(0) invert(1)' : '';
        fig.style.transform = o.figT || '';
        fig.style.transformOrigin = o.figT ? '50% 100%' : '';
        if (o.reveal) {
          setSrc(S.url(o.reveal[0])); el.classList.remove('hid'); el.classList.add('open'); if (mk) mk.style.display = 'none';
          if (!rkNew) { rkNew = document.createElement('b'); rkNew.className = 'rk'; }
          rkNew.textContent = o.reveal[1]; if (!rkNew.isConnected) el.append(rkNew);
        } else {
          setSrc(src0); el.classList.toggle('hid', hid0); el.classList.toggle('open', open0); if (mk) mk.style.display = '';
          if (rkNew && rkNew.isConnected) rkNew.remove();
        }
        const R = rkNew && rkNew.isConnected ? rkNew : rk;
        if (R) { R.style.visibility = o.noRank ? 'hidden' : ''; if (R === rk) R.textContent = o.rank != null ? o.rank : rk0; R.style.transform = o.rkT || ''; }
        el.classList.toggle('sel', !!o.sel);
        const base = el.querySelector('.base'); if (base) base.style.opacity = o.baseDim ? .3 : '';
      } };
  }
  function el(dv, cls, html) { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; dv.append(e); return e; }
  function place(e, x, y, show, tf = '') { e.style.display = show ? 'block' : 'none'; if (show) { e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.transform = `translate(-50%,-50%) ${tf}`; } }
  // The HUD's sanity: the number and the tube, set to n.
  function hudSan(dv) {
    const num = dv.querySelector('.stat.san .num'), tube = dv.querySelector('.stat.san .tube i'), max = D.hud.sanityMax;
    return n => { num.innerHTML = `${n}<small>/${max}</small>`; tube.style.width = Math.round(n / max * 100) + '%'; };
  }
  // A sprite drawn on the overlay at a box, nearest-neighbour, dithered to a level (the develop of a reveal).
  function drawSprite(O, sp, fb, a = 1) {
    const w = Math.round(fb.w), h = Math.round(fb.h), x0 = Math.round(fb.x), y0 = Math.round(fb.y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const sx = Math.floor(i * sp.w / w), sy = Math.floor(j * sp.h / h), k = (sy * sp.w + sx) * 4;
      if (sp.d[k + 3] > 128) O.px(x0 + i, y0 + j, px32(sp.d, k), a);
    }
  }
  // The pixels round a sprite's edge (a relic's light round the piece it saved).
  function rim(sp, fb) {
    const w = Math.round(fb.w), h = Math.round(fb.h), on = (i, j) => { if (i < 0 || j < 0 || i >= w || j >= h) return false; const sx = Math.floor(i * sp.w / w), sy = Math.floor(j * sp.h / h); return sp.d[(sy * sp.w + sx) * 4 + 3] > 128; };
    const out = [];
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (!on(i, j) && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1))) out.push([Math.round(fb.x) + i, Math.round(fb.y) + j]);
    return out;
  }
  // A sprite breaking into blocks that fall and lie, then blink out (a defused trap, a fallen Lullaby).
  function shatter(sp, fb, seed, o = {}) {
    const r = rng(seed), B = o.B || 3, w = Math.round(fb.w), h = Math.round(fb.h), out = [], G = 420;
    for (let y0 = 0; y0 < h; y0 += B) for (let x0 = 0; x0 < w; x0 += B) {
      const pix = [];
      for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
        const sx = Math.floor((x0 + i) * sp.w / w), sy = Math.floor((y0 + j) * sp.h / h);
        if (sx < sp.w && sy < sp.h && sp.d[(sy * sp.w + sx) * 4 + 3] > 128) pix.push([i, j, px32(sp.d, (sy * sp.w + sx) * 4)]);
      }
      if (pix.length < 2) continue;
      const x = Math.round(fb.x) + x0, y = Math.round(fb.y) + y0, gy = Math.max(o.ground + (r() - .5) * 8, y);
      const a = Math.atan2(y - (fb.y + fb.h * .6), x - (fb.x + fb.w / 2)) + gauss(r) * .5, s0 = (o.speed || 30) * (.4 + r()), vz = (o.up || 50) * (.4 + r() * .8), z0 = gy - y;
      out.push({ pix, x, gy, z0, vx: Math.cos(a) * s0, vy: Math.sin(a) * s0 * .6, vz, t1: (vz + Math.sqrt(vz * vz + 2 * G * z0)) / G, rest: .55 + r() * .45 });
    }
    return (O, tau) => {
      for (const c of out) {
        if (tau < 0 || tau > c.t1 + c.rest + .25 || (tau > c.t1 + c.rest && fr(tau) % 2)) continue;
        const s = Math.min(tau, c.t1), x = c.x + c.vx * s, y = c.gy + c.vy * s, z = Math.max(0, c.z0 + c.vz * s - G * s * s / 2);
        for (const [i, j, cc] of c.pix) O.px(Math.round(x) + i, Math.round(y - z) + j, cc);
      }
    };
  }
  // Matter thrown from a point: each grain flies, lands and stays on the board (a trap's burst).
  function grains(st, x, y, n, colors, seed, o = {}) {
    const r = rng(seed), g = 330, out = [];
    for (let i = 0; i < n; i++) {
      const a = (o.dir != null ? o.dir + gauss(r) * (o.spread || 1.4) : r() * 6.283), sp = (o.min || 20) + r() * (o.max || 90), vz = 30 + r() * 80, z0 = 4 + r() * 6;
      out.push({ a, sp, vz, z0, tl: (vz + Math.sqrt(vz * vz + 2 * g * z0)) / g, c: colors[Math.floor(r() * colors.length)], big: r() < (o.big || .3) });
    }
    return tau => {
      if (tau < 0) return;
      for (const p of out) {
        const s = Math.min(tau, p.tl), gx = x + Math.cos(p.a) * p.sp * s, gy = y + Math.sin(p.a) * p.sp * s * .7, z = tau < p.tl ? p.z0 + p.vz * s - g * s * s / 2 : 0;
        const R = tau < p.tl ? st.O : st.Bd, ox = tau < p.tl ? 0 : st.bx, oy = tau < p.tl ? z : -st.by + 0;
        const X0 = gx - ox, Y0 = tau < p.tl ? gy - z : gy - st.by;
        R.px(X0, Y0, C(p.c)); if (p.big) { R.px(X0 + 1, Y0, C(p.c)); R.px(X0, Y0 + 1, C(p.c)); R.px(X0 + 1, Y0 + 1, C(p.c)); }
      }
    };
  }
  function ring(O, x, y, rad, c, a, sq = .8) { for (let i = 0; i < 180; i++) { const t = i / 180 * 6.283; O.px(x + Math.cos(t) * rad, y + Math.sin(t) * rad * sq, c, a); } }
  // An upward chevron (a rank gained).
  function chevron(O, x, y, n = 6) {
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { O.px(x + s * i, y + i, C('#3a2a06')); O.px(x + s * i, y + i - 1, C('#e3b236')); O.px(x + s * i, y + i - 2, C('#f6dc8a')); }
  }

  /* ---------- a clash ---------- */
  // The attacker leans in; a hidden defender is shown (a white flash); both rank plates fly to the middle and meet;
  // the loser's cracks and falls. Then the outcome: win (the defender falls, the attacker takes the square), tie
  // (both fall), lose (the attacker falls), back (the attacker would lose and draws back: Steel, a relic). hold: a
  // pause after the plates meet, for what fires there (an ability, a relic, Steel).
  function plate(dv, side, text) { const e = el(dv, `fxrk ${side}`, String(text)); e.style.display = 'block'; const w = e.offsetWidth, h = e.offsetHeight; e.style.display = 'none'; return { e, w, h }; }
  function clash(st, a, d, o) {
    const from = o.from || a, A = actor(st, ...from), T = actor(st, ...d), cs = st.cs;
    const ca = st.cell(...a), cf = st.cell(...from), cd = st.cell(...d);
    const base = { x: ca.x - cf.x, y: ca.y - cf.y }, v = { x: cd.x - ca.x, y: cd.y - ca.y }, vl = Math.hypot(v.x, v.y), u = { x: v.x / vl, y: v.y / vl };
    const pa = plate(st.dv, 'you', o.ar), pd = plate(st.dv, 'foe', o.dr);
    const mid = { x: (ca.x + cd.x) / 2 + cs / 2, y: (ca.y + cd.y) / 2 + cs / 2 }, side = Math.abs(u.y) > .5 ? { x: 1, y: 0 } : { x: 0, y: 1 };
    const tgtA = { x: mid.x - side.x * (pa.w / 2 + 3), y: mid.y - side.y * (pa.h / 2 + 3) }, tgtD = { x: mid.x + side.x * (pd.w / 2 + 3), y: mid.y + side.y * (pd.h / 2 + 3) };
    const homeA = { x: ca.x + cs - 16, y: ca.y + cs - 14 }, homeD = { x: cd.x + cs - 16, y: cd.y + cs - 14 };
    const bleed = o.bleed ? makeBurst(rng(o.seed || 7), (cd.x + cs / 2) / U + u.x * st.c2 * .6 - st.bx, (cd.y + cs * .7) / U + u.y * st.c2 * .62 - st.by, Math.atan2(u.y, u.x), 1, st.c2, o.seed || 7) : null;
    const H = o.hold || 0, t0 = o.t0, HOLD = .82;
    const loseA = o.out === 'lose' || o.out === 'tie' || o.out === 'back', loseD = o.out === 'win' || o.out === 'tie';
    const deadA = o.out === 'lose' || o.out === 'tie', deadD = loseD;
    const res = { A, T, u, mid, at: t0 + HOLD, after: t0 + HOLD + H, end: t0 + 1.5 + H };
    res.s = t => { const sr = t - t0; return sr < HOLD ? sr : Math.max(HOLD, sr - H); };
    res.frame = t => {
      if (o.applyFrom != null && t < o.applyFrom) return;
      const sr = t - t0, s = res.s(t), O = st.O;
      let f = sr < 0 ? 0 : seq(sr, 0, [.08, .18, .28, .36, .4]);
      if (o.out === 'win' && s >= 1.25) f = seq(s, 1.25, [.55, .7, .85, 1]);
      if (o.out === 'back' && s >= 1.0) f = seq(s, 1.0, [.32, .22, .12, .04, 0]);
      const fly = s >= .45 && s < 1.12, blinkA = deadA && s >= HOLD, blinkD = deadD && s >= HOLD;
      const sinkOf = s0 => ev(seq(s0, HOLD, [2, 4, 6, 8, 10, 12, 14]) || 0);
      A.apply({ dx: base.x + v.x * f, dy: base.y + v.y * f + (blinkA ? sinkOf(s) : 0), z: f ? 6 : '', sel: o.sel && !blinkA,
        vis: !(blinkA && (s >= 1.12 || fr(s) % 4 >= 2)), white: loseA && s >= .7 && s < HOLD + (blinkA ? .1 : 0), noRank: fly && s >= .45 });
      const shown = o.revealed || (o.reveal && sr >= .25) ? (o.revealed || o.reveal) : null;
      T.apply({ reveal: shown, dy: blinkD && o.fall !== 'none' ? sinkOf(s) : 0,
        vis: !(blinkD && (o.fall === 'none' || s >= 1.12 || fr(s) % 4 >= 2)),
        white: (o.reveal && sr >= .25 && sr < .25 + 2 / FPS) || (loseD && s >= .7 && s < HOLD + .1), noRank: fly });
      // The plates: out to the middle, a clash, the loser's cracks and falls, the winner's goes home.
      const k = seq(s, .45, [.2, .45, .7, .9, 1]) || 0, push = s >= .7 && s < .78 ? 4 : 0;
      for (const [P, home, tgt, lost, sgn] of [[pa, homeA, tgtA, loseA, -1], [pd, homeD, tgtD, loseD, 1]]) {
        if (!fly) { place(P.e, 0, 0, false); continue; }
        let x = lerp(home.x, tgt.x, k), y = lerp(home.y, tgt.y, k);
        x -= sgn * side.x * push; y -= sgn * side.y * push;
        if (s >= HOLD && lost) { y += seq(s, HOLD + .06, [2, 4, 8, 12, 18]) || 0; if (s > 1.0 && fr(s) % 2) { place(P.e, 0, 0, false); continue; } }
        if (s >= HOLD && !lost) { const b = seq(s, HOLD + .1, [.8, .5, .2, 0]); if (b != null) { x = lerp(home.x, tgt.x, b); y = lerp(home.y, tgt.y, b); } else y -= 4; }
        place(P.e, ev(x), ev(y), true);
        if (s >= HOLD && lost) {   // the crack, down the middle of the plate
          const lx = x / U, ly = y / U - P.h / U / 2, hh = P.h / U;
          for (let j = 0; j < hh; j++) { const ox = [0, -1, -1, 0, 1, 1, 0, -1][j % 8]; O.px(lx + ox, ly + j, C('#0b0a0e')); O.px(lx + ox + 1, ly + j, C('#f6eed8'), .5); }
        }
      }
      if (s >= .7 && s < .7 + 4 / FPS) star(O, mid.x / U, mid.y / U, 3 + fr(s - .7) * 2, C('#fff6e0'), C('#e3b236'));
      if (bleed && deadD && s >= HOLD) burst(st.Bd, bleed, seq(s, HOLD, [.4, .72, 1]), FRESH);
    };
    return res;
  }

  /* ---------- the scenes ---------- */
  const GA = n => `pp_grandarmy_${n}`;
  const add = (id, def) => FX.add(id, { group: 'The board', ...def });

  add('clash', { name: 'Clashes', floor: 3, dur: 6.6,
    note: 'Three attacks. Both rank plates fly to the middle and meet; the loser’s cracks and falls. A War Eagle (6) takes a hidden Hive (5); a Courier (2) and a Lamp-Moth (2) tie and both fall; an Engineer (3) finds a Sitter (4) and Steel draws it back, for 3 sanity.',
    async make(dv, o) {
      const P = pieces([[3, 2], [5, 4], [6, 1], [5, 6], [4, 6]], [{ r: 3, c: 4, side: 'foe' }, { r: 3, c: 6, side: 'foe', open: 'e_runner', rank: 2 }, { r: 3, c: 0, side: 'foe' },
        { r: 4, c: 4, side: 'you', spr: GA('captain'), rank: 6 }, { r: 4, c: 6, side: 'you', spr: GA('runner'), rank: 2 }, { r: 4, c: 0, side: 'you', spr: GA('sapper'), rank: 3 }]);
      const st = stage(dv, o.floor || 3, P), san = hudSan(dv);
      const c1 = clash(st, [4, 4], [3, 4], { t0: .4, ar: 6, dr: 5, reveal: ['e_colonel', 5], out: 'win', bleed: true, sel: true, seed: 5 });
      const c2 = clash(st, [4, 6], [3, 6], { t0: 2.4, ar: 2, dr: 2, out: 'tie', bleed: true, seed: 6, sel: true });
      const c3 = clash(st, [4, 0], [3, 0], { t0: 4.3, ar: 3, dr: 4, reveal: ['e_major', 4], out: 'back', hold: .55, sel: true });
      const steel = el(dv, 'fxword foe', 'Steel'), ca = st.cell(4, 0);
      return { dur: 6.6, crop: st.crop, frame(t) {
        st.begin(); c1.frame(t); c2.frame(t); c3.frame(t);
        const s = t - c3.at;
        place(steel, ca.x + st.cs / 2, ca.y - 6, s >= 0 && s < 1.1 && !(s > .9 && fr(s) % 2), `translateY(-50%) scale(${seq(s, 0, [1.5, 1.2, 1]) || 1})`);
        san(t >= c3.at + .12 ? 28 : 31);
        st.end();
      } };
    } });

  add('trap', { name: 'A trap goes off', floor: 4, dur: 5,
    note: 'Your Courier (2) attacks a hidden horror and it is a Counterfeit, a trap: it bursts in the floor’s own matter (salt on Floor IV; paper, gilt, water, rust or flesh on the others: pick a floor) and the Courier falls. Then an Engineer (3) steps up and defuses it: it cracks and crumbles.',
    async make(dv, o) {
      const fl = o.floor || 4, M = MATTER[fl];
      const P = pieces([[3, 2], [4, 2], [6, 1], [5, 2]], [{ r: 3, c: 2, side: 'foe' }, { r: 4, c: 2, side: 'you', spr: GA('runner'), rank: 2 }, { r: 5, c: 2, side: 'you', spr: GA('sapper'), rank: 3 }, { r: 4, c: 4, side: 'you', spr: GA('warlord'), rank: 7 }]);
      const st = stage(dv, fl, P);
      const c1 = clash(st, [4, 2], [3, 2], { t0: .4, ar: 2, dr: 'T', reveal: ['e_mine', 'T'], out: 'lose', sel: true });
      const c2 = clash(st, [4, 2], [3, 2], { t0: 2.85, from: [5, 2], ar: 3, dr: 'T', revealed: ['e_mine', 'T'], out: 'win', fall: 'none', applyFrom: 2.3, sel: true });
      const tc = st.ctr(3, 2), gy = tc.y + st.c2 * .2;
      const burstG = grains(st, tc.x, gy, 80, M, 11, { min: 25, max: 130, big: .6 });
      const dust = grains(st, tc.x, gy, 26, M, 12, { min: 4, max: 26 });
      const crumble = shatter(await spritePx('e_mine'), st.fig(3, 2), 13, { ground: gy, speed: 12, up: 20, B: 3 });
      const mount = dv.querySelector('.mount');
      return { dur: 5, crop: st.crop, frame(t) {
        st.begin(); c1.frame(t); c2.frame(t);
        if (t >= 2.3 && t < c2.t0) { const k = seq(t, 2.3, [.15, .35, .55, .75, .92, 1]); c2.A.apply({ dx: 0, dy: -st.cs * k, sel: true }); }
        const ti = c1.at - .12, s = t - ti;
        burstG(s);
        if (s >= 0 && s < .4) { const rad = 5 + s * 46, a = .7 * (1 - s / .4); for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) { const d = (x * x + y * y * 2.2) / (rad * rad); if (d < 1) st.O.px(tc.x + x, gy - 6 + y, C(d < .3 ? M[0] : M[1]), a * (1.1 - d)); } }
        if (s >= 0 && s < 6 / FPS) { ring(st.O, tc.x, gy - 4, 4 + fr(s) * 5, C(M[0]), .7 - fr(s) * .1); if (fr(s) < 2) star(st.O, tc.x, gy - 6, 6 + fr(s) * 3, C('#fff6e0'), C(M[0])); }
        if (!shake(mount, t, ti, 6, 2)) mount.style.transform = '';
        const s2 = t - c2.at;
        if (s2 >= -.1 && s2 < .2) for (let i = 0; i < 3; i++) { const k = fr(s2 + .1) - i * 2; if (k >= 0 && k < 4) star(st.O, tc.x + [-6, 5, 0][i], gy - 10 - [0, 4, 9][i], [1, 2, 3, 1][k], C('#e3b236'), C('#fff6e0')); }
        crumble(st.O, s2); dust(s2);
        st.end();
      } };
    } });

  add('relic', { name: 'A relic fires', floor: 3, dur: 3.8,
    note: 'Your Courier (2) attacks a hidden Sitter (4) and would lose. The Bull’s-eye Lantern fires: its icon in the HUD jumps, its light runs down to the Courier and rims it, and the Courier draws back. You see which relic did it, every time it does.',
    async make(dv, o) {
      const P = pieces([[3, 2], [4, 2]], [{ r: 3, c: 2, side: 'foe' }, { r: 4, c: 2, side: 'you', spr: GA('runner'), rank: 2 }, { r: 4, c: 4, side: 'you', spr: GA('warlord'), rank: 7 }]);
      const st = stage(dv, o.floor || 3, P);
      const c = clash(st, [4, 2], [3, 2], { t0: .4, ar: 2, dr: 4, reveal: ['e_major', 4], out: 'back', hold: .8, sel: true });
      const rel = dv.querySelectorAll('.relics .rel')[1], rb = box(rel, dv), ic = { x: (rb.x + rb.w / 2) / U, y: (rb.y + rb.h / 2) / U };
      const fb = st.fig(4, 2), edge = rim(await spritePx(GA('runner')), { ...fb, y: fb.y - 4 });
      const to = { x: fb.x + fb.w / 2, y: fb.y + fb.h * .3 };
      return { dur: 3.8, crop: () => ({ x: 270, y: 0, w: 900, h: 900 }), frame(t) {
        st.begin(); c.frame(t);
        const s = t - c.at;
        rel.style.transform = s >= 0 ? `scale(${seq(s, 0, [1.5, 1.35, 1.2, 1.1, 1])})` : '';
        rel.style.filter = s >= 0 && s < 2 / FPS ? 'brightness(2.2)' : '';
        if (s >= 0 && s < 7 / FPS) { const rr = 14 + fr(s) * 5; for (let i = 0; i < 16; i++) { const x = ic.x + Math.cos(i * .3927) * rr, y = ic.y + Math.sin(i * .3927) * rr; st.O.rect(x, y, 2, 2, C(i % 2 ? '#d8ac52' : '#fff3c8'), 1 - fr(s) * .12); } }
        const p = (s - .1) / .4;   // the light runs down, a bright head and a brass tail
        if (p >= 0 && p < 1.15) for (let i = 0; i < 26; i++) { const q = Math.min(1, p) - i * .012; if (q < 0) break; const x = lerp(ic.x, to.x, q), y = lerp(ic.y, to.y, q); if (i < 2) st.O.rect(x - 1, y - 1, 3, 3, C('#fff3c8')); else st.O.rect(x, y, 2, 2, C('#d8ac52'), .9 - i * .03); if (i % 7 === 3) st.O.px(x + 3, y - 2, C('#f0d890')); }
        if (s >= .48 && s < .48 + .45 && !(s > .8 && fr(s) % 2)) for (const [x, y] of edge) st.O.px(x, y, C(fr(s) % 4 < 2 ? '#f0d890' : '#d8ac52'));
        st.end();
      } };
    } });

  add('ability', { name: 'An ability fires', floor: 3, dur: 3.4,
    note: 'Your Courier (2) attacks a Lamp-Moth (2): a tie. The War Eagle stands beside it, so Formation fires (the Grand Army wins ties beside a friend): the friend is marked, a line joins them, the ability’s tag shows, and the tie is won.',
    async make(dv, o) {
      const P = pieces([[3, 2], [5, 4]], [{ r: 2, c: 4, side: 'you', spr: GA('runner'), rank: 2 }, { r: 3, c: 4, side: 'you', spr: GA('captain'), rank: 6 }]);
      const st = stage(dv, o.floor || 3, P);
      const c = clash(st, [2, 4], [2, 3], { t0: .4, ar: 2, dr: 2, out: 'win', bleed: true, hold: .7, sel: true, seed: 9 });
      const tag = el(dv, 'fxtag', '<span class="tag you">Formation</span>');
      const fc = st.ctr(3, 4), ac = st.ctr(2, 4), cell = st.cell(3, 4), ca = st.cell(2, 4);
      return { dur: 3.4, crop: st.crop, frame(t) {
        st.begin(); c.frame(t);
        const s = t - c.at;
        if (s >= 0 && s < .8) {
          const x0 = cell.x / U + 1, y0 = cell.y / U + 1, w = st.c2 - 2, b = fr(s) % 6 < 4;
          if (b) for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x0 + w - 1, y0, -1, 1], [x0, y0 + w - 1, 1, -1], [x0 + w - 1, y0 + w - 1, -1, -1]]) for (let i = 0; i < 6; i++) { st.O.px(x + dx * i, y, C('#e3b236')); st.O.px(x, y + dy * i, C('#e3b236')); }
          const n = Math.min(1, s / .2);
          for (let i = 0; i * 3 < (fc.y - ac.y) * n; i++) st.O.px(fc.x - 1, fc.y - i * 3, C('#e3b236')), st.O.px(fc.x, fc.y - i * 3, C('#e3b236'));
        }
        place(tag, ca.x + st.cs / 2, ca.y - 2, s >= .1 && s < 1.4 && !(s > 1.2 && fr(s) % 2), `translateY(-50%) scale(${seq(s, .1, [1.4, 1.15, 1]) || 1})`);
        st.end();
      } };
    } });

  add('reveal', { name: 'Revealed by a power', floor: 3, dur: 4.6,
    note: 'Unlike an attack’s white flash, a power’s reveal develops in violet. The Eye in the Wall, switched by the Masonry Lens, opens and shows the hidden horror beside it (a Whisperer, for 2 sanity), then closes for the fight. Then a deduction: a pencil mark is written onto a hidden horror.',
    async make(dv, o) {
      const P = pieces([[3, 2]], [{ r: 3, c: 4, side: 'foe' }, { r: 1, c: 2, side: 'foe' }]);
      const st = stage(dv, 3, P), san = hudSan(dv);
      const eye = dv.querySelector('.eye img'), eb = box(eye, dv), e = { x: eb.x / U, y: eb.y / U, w: eb.w / U, h: eb.h / U };
      const T = actor(st, 3, 4), sp = await spritePx('e_assassin'), fb = { ...st.fig(3, 4) }, tc = st.ctr(3, 4);
      const M = actor(st, 1, 2), mk = document.createElement('b'); mk.className = 'mk'; mk.textContent = '≤3';
      const mb = st.cell(1, 2);
      return { dur: 4.6, crop: st.crop, frame(t) {
        st.begin();
        // the lids: shut, open, and shut again for the fight
        const open = t < .35 ? 0 : t < 2.2 ? seq(t, .35, [.3, .6, .85, 1]) : seq(t, 2.2, [.7, .4, .1, 0]);
        const lid = Math.ceil(e.h / 2 * (1 - open));
        for (let j = 0; j < lid; j++) for (let i = 0; i < e.w; i++) { const c = j === lid - 1 ? '#6a8a90' : '#1c2c30'; st.O.px(e.x + i, e.y + j, C(c)); st.O.px(e.x + i, e.y + e.h - 1 - j, C(j === lid - 1 ? '#0e1618' : '#1c2c30')); }
        if (t >= 2.4) for (let i = 2; i < e.w - 2; i++) st.O.px(e.x + i, e.y + e.h / 2 + ((i >> 1) % 2), C('#0b0a0e'));
        // the gaze: a violet band from the Eye to the horror, and the horror develops
        const g = t - .6;
        if (g >= 0 && g < 1.3) {
          const n = Math.min(1, (fr(g) + 1) / 4), a = g > 1.0 ? .25 : .5, x0 = e.x + e.w, y0 = e.y + e.h / 2;
          for (let x = x0; x < lerp(x0, tc.x - 6, n); x++) for (let dy = -3; dy <= 3; dy++) st.O.px(x, y0 + dy, C(Math.abs(dy) < 2 ? '#e8c8f0' : '#c48ad4'), Math.abs(dy) < 2 ? a + .2 : a);
        }
        const dev = g < .2 ? 0 : Math.min(1, fr(g - .2) / 12);
        T.apply({ reveal: dev >= 1 ? ['e_assassin', 1] : null });
        if (dev > 0 && dev < 1) { drawSprite(st.O, sp, fb, dev); for (let i = 0; i < 10; i++) st.O.px(fb.x + (i * 7) % fb.w, fb.y + fb.h - 2 - ((i * 13 + fr(g) * 3) % fb.h), C('#e8c8f0'), .7); }
        san(t >= .6 + .25 ? 29 : 31);
        // the pencil mark: written left to right, graphite falling from the lead
        M.apply({});
        const w = t - 3.1;
        if (w >= 0) { if (!mk.isConnected) M.el.append(mk); const k = seq(w, 0, [85, 70, 55, 40, 25, 10, 0], 1 / 16); mk.style.clipPath = `inset(0 ${k}% 0 0)`; }
        else if (mk.isConnected) mk.remove();
        if (w >= 0 && w < .5) { const lx = mb.x / U + 2 + (1 - (seq(w, 0, [85, 70, 55, 40, 25, 10, 0], 1 / 16)) / 100) * 18, ly = (mb.y + st.cs) / U - 8; for (let i = 0; i < 3; i++) st.O.px(lx + i - 1, ly + 2 + ((fr(w) + i * 2) % 5), C('#8a8478'), .8); }
        st.end();
      } };
    } });

  add('move', { name: 'Moves', floor: 3, dur: 4.6,
    note: 'Pieces slide square by square instead of jumping. A Courier runs four squares and leaves a trail, so the run in the log is something you saw; the Colonel steps one square with a hop; the turn passes (the plaque turns over) and a hidden horror glides forward and is marked as moved.',
    async make(dv, o) {
      const P = pieces([[5, 4], [1, 2]], [{ r: 6, c: 4, side: 'you', spr: GA('runner'), rank: 2 }, { r: 1, c: 2, side: 'foe' }]);
      const st = stage(dv, o.floor || 3, P);
      const R = actor(st, 6, 4), Col = actor(st, 4, 2), H = actor(st, 1, 2), sp = await spritePx(GA('runner')), cs = st.cs;
      const log = dv.querySelector('.log'), log0 = log.innerHTML, plq = dv.querySelector('.plaque');
      const plq0 = plq.innerHTML;
      const mk = document.createElement('b'); mk.className = 'mk'; mk.textContent = 'moved';
      const r0 = st.fig(6, 4), dash = k => Math.min(4, k * .5);   // squares run, a half square a frame
      const puffs = [[6, 4, .3], [2, 4, .3 + 8 / FPS], [4, 3, 1.3 + 6 / FPS]].map(([r, c, at], i) => ({ c: st.ctr(r, c), at, P: Array.from({ length: 10 }, (_, j) => ({ vx: (j % 2 ? 1 : -1) * (10 + (j * 7) % 20), vy: -4 - (j * 5) % 10 })) }));
      // the plaque and the log above the board are part of it: the crop takes in the whole header
      const hb = [plq, log, plq.parentElement, log.parentElement].map(e => box(e, dv));
      const X0 = Math.min(...hb.map(b => b.x)) - 16, X1 = Math.max(...hb.map(b => b.x + b.w)) + 16, top = Math.min(...hb.map(b => b.y)) - 16;
      return { dur: 4.6, crop: () => { const c = st.crop(), x = Math.min(c.x, X0), r = Math.max(c.x + c.w, X1); return { x, y: top, w: r - x, h: c.y + c.h - top }; }, frame(t) {
        st.begin();
        const k = t < .3 ? 0 : fr(t - .3) + 1, sq = t < .3 ? 0 : dash(k);
        R.apply({ dy: -sq * cs, sel: t < 1.2, z: 6 });
        for (let g = 1; g <= 3 && t >= .3 && k - g >= 0 && sq < 4 + .01 && t < .3 + (8 + g) / FPS; g++) drawSprite(st.O, sp, { ...r0, y: r0.y - dash(k - g) * st.c2 - 4 }, [0, .5, .3, .15][g]);
        log.innerHTML = t >= .75 ? '<span class="lab">Last</span> Your Courier ran four squares.' : log0;
        const hk = seq(t, 1.3, [.15, .35, .55, .75, .92, 1]) || 0, hop = [0, -2, -4, -6, -4, -2, 0][Math.min(6, t < 1.3 ? 0 : fr(t - 1.3))];
        Col.apply({ dx: cs * hk, dy: hop, sel: t >= 1.2 && t < 2.1 });
        for (const p of puffs) { const s = t - p.at; if (s >= 0 && s < .3) for (const q of p.P) st.O.px(p.c.x + q.vx * s, p.c.y + st.c2 * .32 + q.vy * s, C('#8a8478'), .8); }
        const f = t - 2.3, sc = f < 0 ? 1 : seq(f, 0, [.6, .2, .2, .6, 1]);
        plq.style.transform = `scaleY(${sc})`;
        const foe = f >= 2 / FPS;
        plq.classList.toggle('you', !foe); plq.classList.toggle('foe', foe); plq.innerHTML = foe ? '<span>The horrors’ turn</span>' : plq0;
        const hg = seq(t, 2.9, [.12, .3, .5, .7, .88, 1]) || 0;
        H.apply({ dy: cs * hg });
        const w = t - 3.25;
        if (w >= 0) { if (!mk.isConnected) H.el.append(mk); mk.style.clipPath = `inset(0 ${seq(w, 0, [80, 55, 30, 0], 1 / 16)}% 0 0)`; } else if (mk.isConnected) mk.remove();
        st.end();
      } };
    } });

  FX.add('promotion', { group: 'Your army', name: 'A promotion', floor: 3, dur: 3.6,
    note: 'The Veterans track: every third kill is a rank. Your Courier (2) takes a hidden Whisperer (1); its rank plate turns over to 3 and a chevron rises.',
    async make(dv, o) {
      const P = pieces([[3, 2], [4, 2]], [{ r: 3, c: 2, side: 'foe' }, { r: 4, c: 2, side: 'you', spr: GA('runner'), rank: 2 }, { r: 4, c: 4, side: 'you', spr: GA('warlord'), rank: 7 }]);
      const st = stage(dv, o.floor || 3, P);
      const c = clash(st, [4, 2], [3, 2], { t0: .4, ar: 2, dr: 1, reveal: ['e_assassin', 1], out: 'win', bleed: true, sel: true, seed: 4 });
      const cell = st.cell(3, 2);
      return { dur: 3.6, crop: st.crop, frame(t) {
        st.begin(); c.frame(t);
        const s = t - (c.end + .05);
        if (s >= 0) {
          const k = fr(s), sc = [.6, .2, .2, .6, 1][Math.min(4, k)];
          c.A.apply({ dx: 0, dy: -st.cs, rank: k >= 2 ? 3 : 2, rkT: `scaleY(${sc})`, sel: true });
          const px = (cell.x + st.cs - 16) / U, py = (cell.y + st.cs - 14) / U;
          if (k >= 2 && k < 7) for (let i = 0; i < 4; i++) star(st.O, px + [-14, 14, -10, 12][i], py + [-8, -6, 8, 6][i], [1, 2, 3, 2, 1][k - 2], C('#e3b236'), C('#fff6e0'));
          const up = Math.min(14, s * 24);
          if (s < 1.1 && !(s > .9 && fr(s) % 2)) { chevron(st.O, cell.x / U + st.c2 / 2, cell.y / U - 2 - up); chevron(st.O, cell.x / U + st.c2 / 2, cell.y / U + 4 - up); }
        }
        st.end();
      } };
    } });

  FX.add('actions', { group: 'Your army', name: 'Extra actions', floor: 3, dur: 4.8,
    note: 'Earned actions drop onto the action list above the board as they come (here a Strike and an Advance after a kill), and are struck through when spent: the Colonel spends the Strike on the Lamp-Moth.',
    async make(dv, o) {
      const P = pieces([[3, 2], [2, 3]], [{ r: 3, c: 2, side: 'foe' }, { r: 2, c: 2, side: 'foe', open: 'e_runner', rank: 2 }]);
      const st = stage(dv, o.floor || 3, P);
      const c1 = clash(st, [4, 2], [3, 2], { t0: .3, ar: 7, dr: 3, reveal: ['e_sapper', 3], out: 'win', bleed: true, sel: true, seed: 2 });
      const c2 = clash(st, [3, 2], [2, 2], { t0: 3.0, from: [4, 2], ar: 7, dr: 2, out: 'win', bleed: true, sel: true, seed: 3, applyFrom: 3.0 });
      const slots = dv.querySelector('.slots');
      const mkSlot = n => { const e = document.createElement('span'); e.className = 'slot'; e.textContent = n; slots.append(e); return e; };
      const sA = mkSlot('Strike'), sB = mkSlot('Advance');
      const drops = [[sA, 2.0], [sB, 2.3]];
      return { dur: 4.8, crop: () => ({ x: 270, y: 60, w: 900, h: 840 }), frame(t) {
        st.begin(); c1.frame(t); c2.frame(t);
        for (const [e, at] of drops) {
          const s = t - at;
          e.style.visibility = s >= 0 ? '' : 'hidden';
          e.style.transform = s >= 0 ? `translateY(${seq(s, 0, [-24, -14, -6, 0, -2, 0])}px)` : '';
          e.style.filter = s >= 3 / FPS && s < 5 / FPS ? 'brightness(1.8)' : '';
        }
        const u = t - 2.95, b = box(sA, dv);
        sA.classList.toggle('used', u >= 5 / FPS);
        if (u >= 0 && u < 5 / FPS) { const n = (fr(u) + 1) / 5; for (let x = 0; x < b.w / U * n; x++) st.O.px(b.x / U + x, (b.y + b.h / 2) / U, C('#e3b236')); }
        st.end();
      } };
    } });

  FX.add('wake', { group: 'Between fights', name: 'A master wakes', floor: 4, dur: 5.6,
    note: 'Half its horrors are gone, so the floor’s master wakes: the board dims, rings spread from its square and it rises out of the floor, then the title card says why.',
    async make(dv, o) {
      const P = pieces([[3, 2], [0, 0], [0, 3], [1, 4], [1, 6], [0, 6]], [{ r: 3, c: 2, side: 'foe' }, { r: 0, c: 3, side: 'foe', open: 'b_mourner', rank: '' }]);
      const st = stage(dv, 4, P);
      st.el(0, 3).querySelector('.rk')?.remove();
      const c = clash(st, [4, 2], [3, 2], { t0: .3, ar: 7, dr: 3, reveal: ['e_sapper', 3], out: 'win', bleed: true, sel: true, seed: 8 });
      const Mst = actor(st, 0, 3), mc = st.ctr(0, 3), cell = st.cell(0, 3), cs = st.cs, M = MATTER[4];
      const title = el(dv, 'fxtitle', '<b>The Mourner wakes</b><span>Half its horrors are gone</span>');
      const rubble = grains(st, mc.x, mc.y + st.c2 * .35, 30, M, 21, { min: 10, max: 50 });
      return { dur: 5.6, crop: st.crop, frame(t) {
        st.begin(); c.frame(t);
        const s = t - 2.0;
        const dim = s < 0 ? 0 : s < 2.4 ? seq(s, 0, [.2, .35, .5], 2 / FPS) : seq(s, 2.4, [.35, .2, 0], 2 / FPS);
        const bx = Math.round(st.bx), by = Math.round(st.by), bw = Math.round(st.bb.w / U);
        if (dim) for (let y = by; y < by + bw; y++) for (let x = bx; x < bx + bw; x++) { if (x >= cell.x / U && x < cell.x / U + st.c2 && y >= cell.y / U - 8 && y < cell.y / U + st.c2) continue; st.O.px(x, y, col('#050408', dim)); }
        for (let i = 0; i < 3; i++) { const r = s - .2 - i * .3; if (r >= 0 && r < .7) ring(st.O, mc.x, mc.y + 8, 6 + r * 120, C('#c48ad4'), .7 - r, .55); }
        const rise = s < .5 ? 1 : seq(s, .5, [.92, .82, .7, .58, .46, .34, .24, .15, .08, .03, 0], 1 / 16);
        Mst.apply({ vis: s >= .5, dy: rise * cs * .9, clip: `inset(0 0 ${ev(rise * cs * .9)}px 0)` });
        if (s >= .5) rubble(s - .5);
        place(title, st.bb.x + st.bb.w / 2, st.bb.y + st.bb.h / 2, s >= 1.4 && s < 3.4, '');
        if (s >= 1.4 && s < 3.4) { const k = s - 1.4, ins = Math.max(seq(k, 0, [42, 30, 16, 0]), k > 2 - 4 / FPS ? seq(k, 2 - 4 / FPS, [8, 22, 36, 48]) : 0); title.style.clipPath = `inset(0 ${ins}% 0 ${ins}%)`; }
        st.end();
      } };
    } });

  FX.add('defeat', { group: 'Between fights', name: 'A lost fight', floor: 4, dur: 5.4,
    note: 'A lost fight ends the descent. The Cyclops takes your Lullaby and it breaks; the board goes dark from its edges in; your pieces topple one by one, then the title card.',
    async make(dv, o) {
      const P = pieces([[5, 0], [5, 1], [6, 1], [5, 6], [6, 6], [3, 2]], [{ r: 5, c: 0, side: 'foe', open: 'e_warlord', rank: 7 }, { r: 3, c: 2, side: 'foe', open: 'e_colonel', rank: 5 }]);
      const st = stage(dv, o.floor || 4, P);
      const Cy = actor(st, 5, 0), Lu = actor(st, 6, 0), cs = st.cs;
      const crack = shatter(await spritePx('p_banner'), st.fig(6, 0), 31, { ground: st.ctr(6, 0).y + st.c2 * .2, speed: 26, up: 40, B: 3 });
      const mine = P.filter(p => p.side === 'you' && !(p.r === 6 && p.c === 0)).map(p => ({ a: actor(st, p.r, p.c), d: Math.hypot(p.r - 6, p.c) })).sort((a, b) => a.d - b.d);
      const title = el(dv, 'fxtitle', '<b>The descent ends</b><span>Floor IV · the Lullaby is taken</span>');
      const bw = Math.round(st.bb.w / U);
      return { dur: 5.4, crop: st.crop, frame(t) {
        st.begin();
        const f = t < .3 ? 0 : t < .6 ? seq(t, .3, [.1, .2, .3, .38, .4]) : t < .9 ? .4 : seq(t, .9, [.55, .7, .85, 1]);
        Cy.apply({ dy: cs * f, z: 6 });
        Lu.apply({ vis: t < .62 + 2 / FPS, white: t >= .6 && t < .6 + 3 / FPS });
        if (t >= .6 && t < .6 + 4 / FPS) star(st.O, st.ctr(6, 0).x, st.ctr(6, 0).y - st.c2 * .45, 4 + fr(t - .6) * 2, C('#fff6e0'), C('#c48ad4'));
        crack(st.O, t - .7);
        const p = clamp((t - 1.1) / 1.4, 0, 1);
        if (p > 0) for (let y = 0; y < bw; y++) for (let x = 0; x < bw; x++) { const dd = Math.min(x, y, bw - 1 - x, bw - 1 - y) / (bw / 2), a = clamp(p * 1.7 - dd * 1.1, 0, .82); if (a > 0) st.Bd.px(x, y, C('#050408'), a); }
        mine.forEach((m, i) => { const k = t - (1.5 + i * .16); m.a.apply({ figT: k < 0 ? '' : k < 1 / FPS ? 'translateX(4px)' : `translate(-30%, ${k < 2 / FPS ? 0 : 4}px) rotate(90deg)`, baseDim: k >= 2 / FPS, noRank: k >= 2 / FPS }); });
        const s = t - 3.0;
        place(title, st.bb.x + st.bb.w / 2, st.bb.y + st.bb.h / 2, s >= 0, '');
        if (s >= 0) title.style.clipPath = `inset(0 ${seq(s, 0, [42, 30, 16, 0])}% 0 ${seq(s, 0, [42, 30, 16, 0])}%)`;
        st.end();
      } };
    } });

  root.UIFX_BOARD = { pieces, stage, actor, clash, hudSan, drawSprite, shatter, grains, ring, chevron, MATTER, el, place, shake };
})(typeof self !== 'undefined' ? self : this);
