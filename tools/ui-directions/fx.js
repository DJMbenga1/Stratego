/* UI directions prototype: the effects. Blood on good kills, in three weights, and a reveal for each rarity of find.
 * All of it is pixel art at one logical pixel = 2 CSS px, moving in whole frames (24 a second): no gradients, no glows,
 * no soft edges. Light is dithered (an ordered 4x4 pattern), the dim behind a legendary find is one flat shade.
 * A scene is a pure function of time: frame(t) draws the moment t seconds in, so it can be played, scrubbed, or
 * recorded frame by frame, and nothing it draws depends on the frame before. */
(function (root) {
  'use strict';
  const D = root.UID, S = root.FD.Sprites, SCR = root.UISCREENS, PX = root.PX;
  const FPS = 24, U = 2;

  /* ---------- a small raster: the overlay and the board's stains are drawn pixel by pixel ---------- */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const on = (x, y, a) => a >= 1 || (a > 0 && a * 16 > BAYER[(y & 3) * 4 + (x & 3)]);
  const C32 = {};
  function col(hex, a = 1) {
    const k = hex + a; if (C32[k] !== undefined) return C32[k];
    const n = parseInt(hex.slice(1), 16);
    return (C32[k] = ((Math.round(a * 255) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0);
  }
  function raster(cv) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, im = ctx.createImageData(W, H), b = new Uint32Array(im.data.buffer);
    const R = {
      W, H,
      clear() { b.fill(0); }, fill(c) { b.fill(c); }, flush() { ctx.putImageData(im, 0, 0); },
      px(x, y, c, a = 1) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < W && y < H && on(x, y, a)) b[y * W + x] = c; },
      rect(x, y, w, h, c, a = 1) {
        const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y)), x1 = Math.min(W, Math.floor(x + w)), y1 = Math.min(H, Math.floor(y + h));
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) if (on(i, j, a)) b[j * W + i] = c;
      },
      line(x0, y0, x1, y1, c, a = 1) {
        x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let e = dx + dy;
        for (let n = 0; n < 200; n++) { R.px(x0, y0, c, a); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
      },
    };
    return R;
  }
  function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const gauss = r => (r() + r() + r() - 1.5) / 1.5;
  const fr = t => Math.floor(t * FPS + 1e-6);              // the frame a time falls in
  const q = t => fr(t) / FPS;                               // a time, in whole frames
  const ev = n => Math.round(n / 2) * 2;                    // CSS px, in whole logical pixels
  const seq = (t, t0, list, dt = 1 / FPS) => t < t0 ? null : list[Math.min(list.length - 1, Math.floor((t - t0) / dt + 1e-6))];
  // An element's box inside the device, in CSS px (the gallery scales the device; this undoes it).
  function box(el, dv) {
    const a = el.getBoundingClientRect(), d = dv.getBoundingClientRect(), s = d.width / 1440;
    return { x: (a.left - d.left) / s, y: (a.top - d.top) / s, w: a.width / s, h: a.height / s };
  }
  const L = b => ({ x: b.x / U, y: b.y / U, w: b.w / U, h: b.h / U, cx: (b.x + b.w / 2) / U, cy: (b.y + b.h / 2) / U });
  // A sprite's pixels, read once, then sampled to any size.
  async function spritePx(name) {
    const im = new Image(); im.src = S.url(name); await im.decode();
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data };
  }
  function overlay(dv) {
    const cv = document.createElement('canvas'); cv.className = 'fxo'; cv.width = 720; cv.height = 450; dv.append(cv);
    return raster(cv);
  }
  // A four-point star: the twinkle of a find, the spark of a blow.
  function star(R, x, y, n, arm, mid) {
    R.px(x, y, mid);
    for (let i = 1; i <= n; i++) { const a = i === n ? .5 : 1; R.px(x + i, y, arm, a); R.px(x - i, y, arm, a); R.px(x, y + i, arm, a); R.px(x, y - i, arm, a); }
  }

  /* ---------- blood ---------- */
  const FRESH = { hi: '#e65a60', mid: '#b82234', deep: '#8e1528', dark: '#5c0c18', fly: '#cc2c3a' };
  const DRY = { hi: '#6e2a2a', mid: '#54201f', deep: '#461a1a', dark: '#2e1012', fly: '#54201f' };
  // A drop where it lands: a head, and a tail thrown the way it flew, sometimes a satellite past it.
  function splat(R, x, y, ang, sp, size, pal) {
    x = Math.round(x); y = Math.round(y);
    const dx = Math.cos(ang), dy = Math.sin(ang), len = Math.min(6, Math.round(sp / 24));
    for (let i = 1; i <= len; i++) R.px(x + Math.round(dx * i), y + Math.round(dy * i), C(i > len - 2 ? pal.deep : pal.mid));
    if (len >= 3) R.px(x + Math.round(dx * (len + 2)), y + Math.round(dy * (len + 2)), C(pal.deep));
    if (size === 1) R.px(x, y, C(pal.mid));
    else if (size === 2) { R.px(x, y, C(pal.hi)); R.px(x + 1, y, C(pal.mid)); R.px(x, y + 1, C(pal.mid)); R.px(x + 1, y + 1, C(pal.dark)); }
    else {
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j <= 4.5) R.px(x + i, y + j, C(i + j <= -2 ? pal.hi : i + j >= 2 ? pal.dark : pal.mid));
      spike(R, x, y, ang + .45, 4 + len * .5, 1, pal); spike(R, x, y, ang - .45, 3 + len * .4, 1, pal);
    }
  }
  // A spike of a splash: thick at its root, thin at its end, lit on its upper-left side, a droplet past its tip.
  function spike(R, x, y, ang, len, w0, pal, tip) {
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx, sg = nx + ny < 0 ? 1 : -1;
    const ox = Math.round(sg * nx), oy = Math.round(sg * ny);
    for (let s = 0; s <= len; s += .5) {
      const w = s < len * .3 ? w0 : s < len * .65 ? Math.min(w0, 2) : 1, px = Math.round(x + dx * s), py = Math.round(y + dy * s);
      R.px(px, py, C(pal.mid));
      if (w >= 2) R.px(px + ox, py + oy, C(pal.hi));
      if (w >= 3) R.px(px - ox, py - oy, C(pal.deep));
    }
    if (tip) { const s = len + tip; splat(R, x + dx * s, y + dy * s, ang, 0, 2, pal); }
  }
  // A splash: a lobed blot where the blow landed and spikes thrown the way it went; it opens over three frames.
  function burst(R, b, grow, pal) {
    pool(R, b.x, b.y, b.rb * Math.min(1, grow + .3), b.seed, pal);
    for (const k of b.spikes) spike(R, b.x + Math.cos(k.a) * b.rb * .6, b.y + Math.sin(k.a) * b.rb * .4, k.a, k.l * grow, k.w, pal, grow >= 1 ? k.tip : 0);
  }
  function makeBurst(r, x, y, base, tier, c2, seed, spread = 1) {
    const B = [null, { rb: 2.4, k: 5, l: [.16, .42], w: 2 }, { rb: 5, k: 12, l: [.3, .95], w: 3 }, { rb: 7.5, k: 22, l: [.45, 1.55], w: 3 }][tier];
    const spikes = [];
    for (let i = 0; i < B.k; i++) {
      const a0 = base + gauss(r) * 1.15 * spread, a = Math.atan2(Math.sin(a0) * .7, Math.cos(a0));
      spikes.push({ a, l: c2 * (B.l[0] + (B.l[1] - B.l[0]) * r()), w: r() < .5 ? B.w : B.w - 1, tip: r() < .6 ? 2 + Math.floor(r() * 3) : 0 });
    }
    return { x, y, rb: B.rb, spikes, seed };
  }
  const C = h => col(h);
  // A pool: a lobed blot, dark at its lower right rim, a wet highlight at its upper left.
  function pool(R, cx, cy, rad, seed, pal) {
    if (rad < 1) return;
    const ph = [PX.hash(seed, 1, 1) * 6.28, PX.hash(seed, 2, 1) * 6.28, PX.hash(seed, 3, 1) * 6.28];
    const inside = (x, y) => {
      const dx = x + .5 - cx, dy = (y + .5 - cy) / .62, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const lobe = .18 * Math.sin(3 * a + ph[0]) + .12 * Math.sin(5 * a + ph[1]) + .08 * Math.sin(2 * a + ph[2]);
      return d < rad * (1 + lobe) + (PX.hash(x, y, seed) - .5) * 1.1;
    };
    const rx = Math.ceil(rad * 1.45) + 1, ry = Math.ceil(rad * .62 * 1.45) + 1;
    for (let y = Math.floor(cy) - ry; y <= cy + ry; y++) for (let x = Math.floor(cx) - rx; x <= cx + rx; x++) {
      if (!inside(x, y)) continue;
      const tl = !inside(x - 1, y) || !inside(x, y - 1), br = !inside(x + 1, y) || !inside(x, y + 1);
      R.px(x, y, C(br ? pal.dark : tl ? pal.mid : pal.deep));
    }
    if (rad >= 4) { const hx = Math.round(cx - rad * .45), hy = Math.round(cy - rad * .3); if (inside(hx, hy) && inside(hx + 1, hy)) { R.px(hx, hy, C(pal.hi)); R.px(hx + 1, hy, C(pal.hi)); } }
  }

  /* ---------- kills: three weights ---------- */
  // kill: a routine capture, a spot and a few drops. upset: the 1 takes the 7; a spray, a pool, the horror breaks
  // apart, the board jolts, and the word. master: the floor's master falls; the blood reaches the next squares,
  // the screen flashes and shakes, and the title card.
  const KILLS = {
    kill: { name: 'A clean kill', floor: 3, tier: 1, reveal: ['e_major', 4], dur: 3,
      note: 'Your Colonel (7) attacks the hidden horror marked 4 or less: a Sitter (4). A routine capture: the loser flashes and sinks, a few drops and a spot stay on the stone.' },
    upset: { name: 'An upset', floor: 4, tier: 2, reveal: ['e_warlord', 7], word: 'Upset', dur: 3.6,
      note: 'Your Sharpshooter (1) attacks a hidden horror and it is the Cyclops (7). A good kill: a beat of stillness, the horror breaks apart, blood sprays across its square and pools, the board jolts, and the word.' },
    master: { name: 'Master felled', floor: 4, tier: 3, master: 'b_mourner', title: ['Master felled', 'The Mourner · Floor IV'], dur: 4.8,
      note: 'The last blow of a master’s fight. Blood reaches the next squares, the screen flashes and shakes, then the title card. The old stains from earlier kills are still on the salt: stains stay for the fight.' },
  };
  function killBoard(id) {
    let P = D.board.pieces.map(p => ({ ...p }));
    const tgt = P.find(p => p.target); delete tgt.target;
    const col7 = P.find(p => p.side === 'you' && p.rank === 7), as = P.find(p => p.spr === 'pp_grandarmy_assassin');
    let att = col7;
    if (id === 'upset') { [col7.r, col7.c, as.r, as.c] = [as.r, as.c, col7.r, col7.c]; col7.sel = false; as.sel = true; tgt.mark = ''; att = as; }
    if (id === 'master') {
      tgt.open = 'b_mourner'; tgt.rank = ''; delete tgt.mark;
      const gone = ['0,0', '0,3', '1,4', '1,6', '0,6'];
      P = P.filter(p => !(p.side === 'foe' && gone.includes(`${p.r},${p.c}`)));
    }
    return { P, att, tgt };
  }

  async function killScene(dv, id) {
    const K = KILLS[id], tier = K.tier;
    const saved = D.board.pieces, { P, att, tgt } = killBoard(id);
    D.board.pieces = P;
    SCR.render(dv, 'enamel', K.floor, 'fight');
    D.board.pieces = saved;
    dv.querySelectorAll('.mv').forEach(e => e.remove());
    const board = dv.querySelector('.board'), pcs = [...board.querySelectorAll('.pc')];
    const A = pcs[P.indexOf(att)], T = pcs[P.indexOf(tgt)];
    T.querySelector('.rk')?.remove();
    const bb = box(board, dv), cs = bb.w / 7;                // CSS px
    const cell = (r, c) => ({ x: bb.x + c * cs, y: bb.y + r * cs, w: cs, h: cs });
    const ca = cell(att.r, att.c), ct = cell(tgt.r, tgt.c);
    const vec = { x: ct.x - ca.x, y: ct.y - ca.y }, vl = Math.hypot(vec.x, vec.y), u = { x: vec.x / vl, y: vec.y / vl };
    // The board's stains: a canvas between the tiles and the pieces.
    const bcv = document.createElement('canvas'); bcv.className = 'fxb'; bcv.width = Math.round(bb.w / U); bcv.height = Math.round(bb.h / U);
    board.prepend(bcv);
    const Bd = raster(bcv), O = overlay(dv);
    const bx = bb.x / U, by = bb.y / U, c2 = cs / U;       // logical
    const tc = { x: (ct.x + cs / 2) / U, y: (ct.y + cs / 2) / U };
    const ground = tc.y + c2 * .2;
    // The reveal.
    const fig = T.querySelector('.fig'), mk = T.querySelector('.mk');
    const realSpr = K.master || K.reveal[0];
    const rk = document.createElement('b'); rk.className = 'rk'; rk.textContent = K.reveal ? K.reveal[1] : '';
    // Times.
    const T0 = .5, TR = K.reveal ? .8 : null, TS = K.reveal ? (tier === 1 ? 1.25 : 1.45) : 1.0;
    const H = [0, 2, 4, 6][tier] / FPS, TE = TS + H;       // the hit-stop: everything holds a beat
    // Blood: drops thrown along the blow, their landing worked out at once (a ballistic arc over the board).
    const r = rng(17 + tier * 101), g = 330;
    const N = [0, 10, 44, 96][tier], spread = [0, .5, .75, 1.05][tier], vmin = [0, 16, 26, 32][tier], vmax = [0, 44, 120, 170][tier];
    const base = Math.atan2(u.y, u.x), drops = [];
    for (let i = 0; i < N; i++) {
      const wide = r() < (tier === 3 ? .25 : .12);
      const ang = base + (wide ? (r() - .5) * 2 * Math.PI : gauss(r) * spread * 1.4);
      const sp = vmin + (vmax - vmin) * Math.pow(r(), 1.6), vz = 25 + r() * 70, z0 = c2 * (.22 + r() * .25);
      const tl = (vz + Math.sqrt(vz * vz + 2 * g * z0)) / g, delay = r() * (tier === 3 ? .1 : .05);
      const size = r() < [0, 0, .12, .2][tier] ? 3 : r() < (tier > 1 ? .6 : .35) ? 2 : 1;
      drops.push({ ang, sp, vz, z0, tl, delay, size, ox: tc.x + (r() - .5) * c2 * .3, oy: ground + (r() - .5) * c2 * .15 });
    }
    const mist = [];
    for (let i = 0; i < [0, 6, 22, 40][tier]; i++) { const a = base + gauss(r) * 1.1, d = 2 + r() * c2 * .55; mist.push([tc.x + Math.cos(a) * d, ground + Math.sin(a) * d * .7, r() < .5]); }
    const poolR = [0, 2.5, 6.5, 11][tier];
    // The splash lands at the far side of the square, the way the blow went, where the victor will not cover it.
    const splash = makeBurst(r, tc.x + u.x * c2 * .6 - bx, ground + u.y * c2 * .62 - by, base, tier, c2, 31 + tier);
    const back = tier >= 2 ? makeBurst(r, tc.x - u.y * c2 * .38 - bx, ground + u.x * c2 * .3 - by, base + Math.PI / 2 * (r() < .5 ? 1 : -1), tier - 1, c2, 61 + tier, .6) : null;
    // The horror breaks into pieces of its own sprite (from the upset up).
    const chunks = [];
    if (tier >= 2) {
      const sp = await spritePx(realSpr);
      const fw = Math.round(c2 * .82), fx0 = Math.round((ct.x + cs * .09) / U), fy0 = Math.round(ct.y / U), B = tier === 3 ? 3 : 4;
      for (let cy0 = 0; cy0 < fw; cy0 += B) for (let cx0 = 0; cx0 < fw; cx0 += B) {
        const pix = [];
        for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
          const sx = Math.floor((cx0 + i) * sp.w / fw), sy = Math.floor((cy0 + j) * sp.h / fw), k = (sy * sp.w + sx) * 4;
          if (sy < sp.h && sx < sp.w && sp.d[k + 3] > 128) pix.push([i, j, col('#' + [sp.d[k], sp.d[k + 1], sp.d[k + 2]].map(v => v.toString(16).padStart(2, '0')).join(''))]);
        }
        if (pix.length < 3) continue;
        const x = fx0 + cx0, y = fy0 + cy0, gy = Math.max(ground + (r() - .5) * c2 * .5, y);
        const out = Math.atan2(y + B / 2 - tc.y, x + B / 2 - tc.x), a = Math.atan2(Math.sin(out) + u.y * 1.2, Math.cos(out) + u.x * 1.2) + gauss(r) * .4;
        const s = (tier === 3 ? 30 : 20) + r() * (tier === 3 ? 70 : 45), vz = 40 + r() * 70, z0 = gy - y, G = 420;
        const t1 = (vz + Math.sqrt(vz * vz + 2 * G * z0)) / G, vz2 = (vz - G * t1) * -.3, t2 = 2 * vz2 / G;
        const x1 = x + Math.cos(a) * s * t1, y1 = gy + Math.sin(a) * s * t1 * .7;
        chunks.push({ pix, x, gy, z0, vx: Math.cos(a) * s, vy: Math.sin(a) * s * .7, vz, G, t1, vz2, t2, x1, y1,
          x2: x1 + Math.cos(a) * s * .4 * t2, y2: y1 + Math.sin(a) * s * .4 * t2 * .7, rest: t1 + t2 + .45 + r() * .5 });
      }
    }
    const old = id === 'master' ? [[2, 1, 4], [4, 4, 3]] : [];   // earlier kills' stains, dried
    const oldBursts = old.map(([rr, cc], i) => makeBurst(rng(400 + i), (cc + .5) * c2, (rr + .62) * c2, -Math.PI / 2 + i * 2, 2, c2, 70 + i, .8));
    const oldDrops = old.map(([rr, cc], i) => { const rq = rng(300 + i), o = []; for (let k = 0; k < 9; k++) o.push([(cc + .5) * c2 + gauss(rq) * c2 * .45, (rr + .7) * c2 + gauss(rq) * c2 * .3, rq() * 6.28, 20 + rq() * 60, rq() < .3 ? 2 : 1]); return o; });
    // The word, the title card.
    let word = null, title = null;
    if (K.word) { word = document.createElement('div'); word.className = 'fxword'; word.textContent = K.word; dv.append(word); }
    if (K.title) { title = document.createElement('div'); title.className = 'fxtitle'; title.innerHTML = `<b>${K.title[0]}</b><span>${K.title[1]}</span>`; dv.append(title); }
    const shakeEl = tier === 3 ? dv.querySelector('.body') : dv.querySelector('.mount');
    const SHAKE = [[1, 0], [-1, 1], [1, -1], [-1, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [1, 0], [0, 0]];

    function frame(t) {
      t = q(Math.max(0, Math.min(t, K.dur)));
      O.clear(); Bd.clear();
      // The attacker: a lunge to half way, the blow, and the step onto the square.
      let f = 0;
      if (t >= T0) f = seq(t, T0, [.08, .18, .28, .36, .42, .45]);
      if (t >= TS) f = seq(t, TS, [.62, .78, .8]);
      if (t >= TE + .25) f = seq(t, TE + .25, [.86, .92, .97, 1]);
      A.style.transform = f ? `translate(${ev(vec.x * f)}px,${ev(vec.y * f)}px)` : '';
      A.style.zIndex = f ? 6 : '';
      // The target: hidden, then revealed (a white flash), white through the hit-stop, then gone.
      const shown = TR !== null && t >= TR;
      if (TR !== null) {
        fig.src = S.url(shown ? realSpr : 'e_hidden');
        T.classList.toggle('hid', !shown); T.classList.toggle('open', shown);
        if (mk) mk.style.display = shown ? 'none' : '';
        if (shown && !rk.isConnected) T.append(rk); else if (!shown && rk.isConnected) rk.remove();
      }
      const white = (TR !== null && t >= TR && t < TR + 2 / FPS) || (t >= TS && t < TE + (tier === 1 ? 2 / FPS : 0));
      fig.style.filter = white ? 'brightness(0) invert(1)' : '';
      let vis = t < TE, sink = 0;
      if (tier === 1 && t >= TE && t < TE + .3) { vis = fr(t - TE) % 4 < 2; sink = ev(seq(t, TE, [2, 4, 6, 8, 10, 12, 14])); }
      T.style.visibility = vis ? '' : 'hidden';
      T.style.transform = sink ? `translateY(${sink}px)` : '';
      // The blow: a star where they meet.
      if (t >= TS && t < TS + 6 / FPS) {
        const k = fr(t - TS), sx = tc.x - u.x * c2 * .32, sy = tc.y - u.y * c2 * .32 - 2, n = [0, 4, 6, 8][tier];
        if (k <= 1 + (tier > 1 ? 1 : 0)) { star(O, sx, sy, n + k * 2, C('#fff6e0'), C('#e3b236')); if (k) for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) O.line(sx + dx * 2, sy + dy * 2, sx + dx * (n - 1), sy + dy * (n - 1), C('#e3b236'), .75); }
        else { const rr = n + 3 + (k - 2) * 3; for (let i = 0; i < 8; i++) O.px(sx + Math.cos(i * Math.PI / 4) * rr, sy + Math.sin(i * Math.PI / 4) * rr, C(k > 3 ? '#e3b236' : '#fff6e0')); }
      }
      // Old stains, dried.
      old.forEach(([rr, cc, rad], i) => { burst(Bd, oldBursts[i], 1, DRY); for (const d of oldDrops[i]) splat(Bd, d[0], d[1], d[2], d[3], d[4], DRY); });
      // The blood: mist at once, the pool spreading, each drop in the air and then on the stone.
      const tau = t - TE;
      if (tau >= 0) {
        for (const [x, y, dk] of mist) Bd.px(x - bx, y - by, C(dk ? FRESH.deep : FRESH.mid));
        const pr = poolR * Math.min(1, seq(tau, .04, [.25, .4, .55, .65, .74, .82, .88, .93, .97, 1], 2 / FPS) || 0);
        pool(Bd, tc.x - bx, ground - by + 1, pr, 7 + tier, FRESH);
        const gw = seq(tau, 0, [.4, .72, 1]);
        burst(Bd, splash, gw, FRESH);
        if (back) burst(Bd, back, seq(tau, 1 / FPS, [.4, .72, 1]) || 0, FRESH);
        for (const d of drops) {
          const s = tau - d.delay; if (s < 0) continue;
          const dx = Math.cos(d.ang) * d.sp, dy = Math.sin(d.ang) * d.sp * .7;
          if (s < d.tl) {
            const z = d.z0 + d.vz * s - g * s * s / 2, x = d.ox + dx * s, y = d.oy + dy * s - z;
            O.px(x, y, C(FRESH.fly)); if (d.size > 1) { O.px(x + 1, y, C(FRESH.fly)); O.px(x, y + 1, C(FRESH.deep)); }
          } else {
            const x = d.ox + dx * d.tl - bx, y = d.oy + dy * d.tl - by;
            if (x >= 0 && y >= 0 && x < Bd.W && y < Bd.H) splat(Bd, x, y, Math.atan2(dy, dx), d.sp, d.size, FRESH);
          }
        }
        // The horror's pieces.
        for (const c of chunks) {
          let x, y, z;
          if (tau < c.t1) { x = c.x + c.vx * tau; y = c.gy + c.vy * tau; z = c.z0 + c.vz * tau - c.G * tau * tau / 2; }
          else if (tau < c.t1 + c.t2) { const s = tau - c.t1; x = c.x1 + c.vx * .4 * s; y = c.y1 + c.vy * .4 * s; z = c.vz2 * s - c.G * s * s / 2; }
          else { x = c.x2; y = c.y2; z = 0; }
          if (tau > c.rest + .3) continue;
          if (tau > c.rest && fr(tau) % 2) continue;
          const ox = Math.round(x), oy = Math.round(y - z);
          for (const [i, j, cc] of c.pix) O.px(ox + i, oy + j, cc);
        }
      }
      // The jolt.
      const sk = tier >= 2 && t >= TS ? fr(t - TS) : -1, amp = [0, 0, 2, 4][tier], len = tier === 3 ? 10 : 6;
      if (sk >= 0 && sk < len) { const [a, b] = SHAKE[sk], m = Math.max(1, Math.round(amp * (1 - sk / len) / 2)) * 2; shakeEl.style.transform = `translate(${a * m}px,${b * m}px)`; }
      else shakeEl.style.transform = '';
      // The word: drops in over the square and rises, then blinks out.
      if (word) {
        const s = t - (TE + .05);
        if (s >= 0 && s < 1.5 && !(s > 1.25 && fr(s) % 2)) {
          const sc = seq(s, 0, [1.5, 1.25, 1]), rise = ev(Math.min(12, s * 10));
          word.style.display = 'block';
          word.style.left = (ct.x + cs / 2) + 'px'; word.style.top = (ct.y - 6) + 'px';
          word.style.transform = `translate(-50%,-100%) translateY(${-rise}px) scale(${sc})`;
        } else word.style.display = 'none';
      }
      // The title card: a wipe open from the middle, a hold, a wipe shut.
      if (title) {
        const s = t - (TE + .35), end = 2.3;
        if (s >= 0 && s < end) {
          const open = seq(s, 0, [42, 30, 16, 0], 1 / FPS), shut = s > end - 4 / FPS ? seq(s, end - 4 / FPS, [8, 22, 36, 48]) : 0;
          const ins = Math.max(open, shut || 0);
          title.style.display = 'block';
          title.style.left = (bb.x + bb.w / 2) + 'px'; title.style.top = (bb.y + bb.h / 2) + 'px';
          title.style.clipPath = `inset(0 ${ins}% 0 ${ins}%)`;
        } else title.style.display = 'none';
      }
      // The master's flash: the whole screen, two frames.
      if (tier === 3 && t >= TS && t < TS + 3 / FPS) O.fill(col('#fff6e0', [.6, .35, .15][fr(t - TS)]));
      O.flush(); Bd.flush();
    }
    return { dur: K.dur, frame, name: K.name, note: K.note, crop: () => ({ x: bb.x - 34, y: bb.y - 34, w: bb.w + 68, h: bb.h + 68 }) };
  }

  /* ---------- spoils: each rarity arrives louder than the last ---------- */
  // common: dealt, a puff of dust. uncommon: a glint across its window, twinkles on its pinstripe. rare: dealt face
  // down, light gathers, it turns over with a flash, brass rays behind it, motes rising, its pips lit one by one.
  // legendary: the room dims, a pillar of light, the card comes down it face down, turns with a flash and a ring,
  // two-tone rays, sparks that fall, the screen shakes; then embers, and a shine across it now and then.
  const LEGEND = { kind: 'Relic', lane: 'relic', rar: 'legendary', spr: 'r_field_baton', title: 'Colonel Vane’s Field Baton',
    rules: 'When one of your roster pieces captures the Volume, it earns a promotion.', act: 'Take', key: '5' };
  const SPOILS = {
    rare: { name: 'Spoils: a rare find', dur: 4.6, top: 'rare',
      note: 'Three finds dealt one by one: a common (dealt, a puff of dust), an uncommon (a glint and twinkles) and a rare (dealt face down; it turns over with a flash, brass rays and motes, its pips lit one by one). Every key works at once; any key skips to the end.' },
    legendary: { name: 'Spoils: a legendary find', dur: 6.4, top: 'legendary',
      note: 'The same deal with a legendary in the third place: the room dims, a pillar of light, the card comes down face down and turns with a flash, a ring, two-tone rays and falling sparks; the screen shakes. Then embers and a shine now and then while you choose.' },
  };
  const STRIPE = { rare: ['#c89c48', '#f0d890'], legendary: ['#e8c66a', '#e0603c'] };
  // The back of a card: a dark plate, its rarity's pinstripe, a lattice and a medallion.
  function cardBack(w, h, rar, lit) {
    const g = PX.grid(w, h), [s1, s2] = STRIPE[rar], hot = lit ? '#fff3c8' : null;
    const plate = '#1b1a20', iron = '#0b0a0e';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = Math.min(x, y, w - 1 - x, h - 1 - y);
      let c = plate;
      if (e === 0) c = iron; else if (e === 1) c = x === 1 || y === 1 ? '#383641' : '#16151b';
      else if (e === 3) c = hot || s1;
      else if (rar === 'legendary' && e === 5) c = lit ? s1 : s2;
      else if (e > 6 && ((x + y) % 8 === 0 || (x - y + 800) % 8 === 0)) c = '#26252d';
      const m = Math.abs(x - w / 2 + .5) + Math.abs(y - h / 2 + .5);
      if (e > 6 && m < 26) c = m > 24 ? (hot || s1) : m > 17 ? '#26252d' : m > 15 ? (rar === 'legendary' ? s2 : s1) : m > 6 ? '#2e2d36' : (lit ? '#fff3c8' : s1);
      PX.put(g, x, y, c);
    }
    for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) PX.clear(g, x, y);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
    g.px.forEach((v, i) => { if (v) { ctx.fillStyle = v; ctx.fillRect(i % w, Math.floor(i / w), 1, 1); } });
    return c;
  }

  async function spoilsScene(dv, id) {
    const K = SPOILS[id], legend = K.top === 'legendary';
    const saved = D.offers;
    D.offers = saved.map(o => ({ ...o }));
    if (legend) D.offers[2] = LEGEND;
    SCR.render(dv, 'enamel', 3, 'spoils');
    D.offers = saved;
    const O = overlay(dv), cards = [...dv.querySelectorAll('.offers .card')];
    cards[0].classList.remove('lit');
    const body = dv.querySelector('.body'), row = dv.querySelector('.offers');
    const info = cards.map((el, i) => {
      const b = box(el, dv), cs = getComputedStyle(el);
      const rar = ['common', 'uncommon', K.top][i];
      const t0 = [.25, .6, legend ? 1.3 : 1.0][i];
      const o = { el, rar, b, l: L(b), t0, art: L(box(el.querySelector('.oart'), dv)), pips: [...el.querySelectorAll('.pips i')].map(p => ({ el: p, l: L(box(p, dv)) })) };
      if (rar === 'rare' || rar === 'legendary') {
        const bl = parseFloat(cs.borderLeftWidth), bt = parseFloat(cs.borderTopWidth);
        const mk = lit => { const c = cardBack(Math.round(b.w / U), Math.round(b.h / U), rar, lit); c.className = 'fxback'; Object.assign(c.style, { left: -bl + 'px', top: -bt + 'px', width: ev(b.w) + 'px', height: ev(b.h) + 'px' }); return c; };
        o.backs = [mk(false), mk(true)];
        o.flash = document.createElement('i'); o.flash.className = 'fxflash'; Object.assign(o.flash.style, { left: -bl + 'px', top: -bt + 'px', width: b.w + 'px', height: b.h + 'px' });
        el.append(...o.backs, o.flash);
        o.land = t0 + (legend ? 7 : 4) / FPS;
        o.tf = o.land + (legend ? .6 : .45);
        o.fdt = legend ? 1 / 16 : 1 / FPS;
        o.tr = o.tf + 4 * o.fdt;
      } else { o.land = t0 + 4 / FPS; o.tr = o.land; }
      return o;
    });
    const top = info[2], r = rng(id === 'rare' ? 5 : 9);
    // The light passes behind the words and buttons too, as it does behind the cards.
    const words = [...dv.querySelectorAll('.shead > *, .sfoot .btn')].map(e => L(box(e, dv)));
    // Particles, all decided at once.
    const puff = info.map(() => Array.from({ length: 12 }, (_, i) => ({ side: i % 2 ? 1 : -1, vx: 14 + r() * 30, vy: -(6 + r() * 16), life: .2 + r() * .15, c: r() < .5 ? '#8a8372' : '#4a4652' })));
    const around = (o, rr) => { const s = rr(); const l = o.l; return s < .3 ? [l.x - 2 - rr() * 10, l.y + rr() * l.h] : s < .6 ? [l.x + l.w + 2 + rr() * 10, l.y + rr() * l.h] : s < .8 ? [l.x + rr() * l.w, l.y - 2 - rr() * 8] : [l.x + rr() * l.w, l.y + l.h + 1 + rr() * 6]; };
    const gather = Array.from({ length: legend ? 28 : 16 }, () => ({ a: r() * 6.28, d: 60 + r() * 70, dl: r() * .3, c: legend ? (r() < .5 ? '#e0603c' : '#f0c860') : (r() < .6 ? '#d8ac52' : '#f0d890') }));
    const motes = Array.from({ length: legend ? 0 : 22 }, () => { const [x, y] = around(top, r); return { x, y, v: 24 + r() * 30, ph: r() * 6.28, dl: r() * .7, life: .9 + r() * .7, c: r() < .65 ? '#d8ac52' : '#fff3c8' }; });
    const sparks = Array.from({ length: legend ? 80 : 0 }, () => {
      const l = top.l, s = r(); let x, y, nx, ny;
      if (s < .25) { x = l.x; y = l.y + r() * l.h; nx = -1; ny = 0; } else if (s < .5) { x = l.x + l.w; y = l.y + r() * l.h; nx = 1; ny = 0; } else if (s < .85) { x = l.x + r() * l.w; y = l.y; nx = 0; ny = -1; } else { x = l.x + r() * l.w; y = l.y + l.h; nx = 0; ny = 1; }
      const a = Math.atan2(ny, nx) + gauss(r) * .9, sp = 70 + r() * 190;
      return { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50, life: .6 + r() * .8, c: ['#fff3c8', '#f0c860', '#e0603c', '#f0c860'][Math.floor(r() * 4)] };
    });
    const embers = Array.from({ length: 64 }, (_, i) => { const [x, y] = around(top, r); return { x, y, v: 16 + r() * 22, ph: r() * 6.28, life: 1.1 + r() * .6, c: r() < .55 ? '#e0603c' : '#f0c860', at: i * .11 }; });
    const twk = o => [[o.l.x + 3, o.l.y + 3], [o.l.x + o.l.w - 4, o.l.y + o.l.h * .42], [o.l.x + 3, o.l.y + o.l.h - 4], [o.l.x + o.l.w * .62, o.l.y + 3]];
    const SHAKE = [[1, 0], [-1, 1], [1, -1], [-1, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [1, 0], [0, 0]];
    const tLit = legend ? 3.7 : 2.9;

    function frame(t) {
      t = q(Math.max(0, Math.min(t, K.dur)));
      O.clear();
      // The light behind the find: the dim and the pillar (legendary), the rays (rare and legendary).
      const T = top, l = T.l;
      let dy2 = 0, sx2 = 1;
      // Each card: dealt (rising into place in steps; a legendary comes down its pillar), face down, turned over.
      for (const o of info) {
        const el = o.el;
        if (t < o.t0) { el.style.visibility = 'hidden'; el.style.transform = ''; }
        else {
          el.style.visibility = '';
          const dy = o.rar === 'legendary' ? seq(t, o.t0, [-96, -70, -48, -30, -16, -6, -2, 0]) : seq(t, o.t0, [28, 16, 8, 2, 0]);
          let sx = 1;
          if (o.backs) {
            const k = Math.floor((t - o.tf) / o.fdt + 1e-6);
            const face = k >= 4;
            if (k >= 0 && k < 7) sx = [.75, .45, .2, .06, .2, .5, .8][k];
            const charge = !face && t >= o.land && fr(t - o.land) % (legend ? 3 : 4) < (legend ? 1 : 2) && t > o.land + .1;
            o.backs[0].style.display = face || charge ? 'none' : '';
            o.backs[1].style.display = !face && charge ? '' : 'none';
            const fl = face ? seq(t, o.tr, [1, .75, .5, .25, 0]) : 0;
            o.flash.style.display = fl ? '' : 'none'; o.flash.style.opacity = fl;
          }
          el.style.transform = dy || sx !== 1 ? `translateY(${dy}px) scaleX(${sx})` : '';
          if (o === T) { dy2 = dy; sx2 = sx; }
        }
        // Pips: a rare's and a legendary's light one at a time once it shows its face.
        if (o.backs) o.pips.forEach((p, j) => { const at = o.tr + .1 + j * (legend ? .12 : .1); p.el.style.opacity = t < at ? .2 : ''; p.el.style.background = t >= at && t < at + 2 / FPS ? '#fff6e0' : ''; });
      }
      cards[0].classList.toggle('lit', t >= tLit);
      const cw = l.w * sx2, cx0 = l.cx - cw / 2, cy0 = l.y + dy2 / U;
      const behind = (x, y) => (t >= T.t0 && x >= cx0 && x < cx0 + cw && y >= cy0 && y < cy0 + l.h)
        || info.some(o => o !== T && t >= o.t0 && x >= o.l.x && x < o.l.x + o.l.w && y >= o.l.y && y < o.l.y + o.l.h)
        || words.some(w => x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h);
      if (legend) {
        // The room dims; the card is cut out of the shade.
        const tdim = T.t0 - .3;
        let a = 0;
        if (t >= tdim) a = seq(t, tdim, [.25, .45, .6], 2 / FPS);
        if (t >= T.tr + .1) a = seq(t, T.tr + .1, [.5, .4, .3, .2, .1, 0], 4 / FPS);
        if (a) { O.fill(col('#050408', a)); for (let y = Math.max(0, Math.floor(cy0)); y < Math.min(450, cy0 + l.h); y++) for (let x = Math.max(0, Math.floor(cx0)); x < Math.min(720, cx0 + cw); x++) O.px(x, y, 0); }
        // The pillar: falls to the card's place and holds while it is face down.
        const tp = T.t0 - .15;
        if (t >= tp) {
          const bot = (l.y + l.h + 6) * Math.min(1, (t - tp) / .12 + .01);
          const I = t < T.tr ? 1 : seq(t, T.tr, [.8, .6, .45, .3, .15, 0], 2 / FPS);
          const pw = l.w * .62;
          if (I) for (let y = 0; y < bot; y++) for (let x = Math.floor(l.cx - pw / 2); x < l.cx + pw / 2; x++) {
            if (behind(x, y)) continue;
            const d = Math.abs(x + .5 - l.cx) / (pw / 2);
            if (d < .4) O.px(x, y, C('#fff3c8'), .5 * I); else if (d < .75) O.px(x, y, C('#f0c860'), .38 * I); else O.px(x, y, C('#e0603c'), .2 * I);
          }
        }
      }
      // Light gathers to a face-down find.
      if (T.backs && t >= T.land && t < T.tf + .05) for (const m of gather) {
        const p = (t - T.land - m.dl) / .4; if (p < 0 || p >= 1) continue;
        const d = m.d * (1 - p * p), x = l.cx + Math.cos(m.a) * (l.w / 2 + d), y = l.cy + Math.sin(m.a) * (l.h / 2 + d) + dy2 / U;
        O.px(x, y, C(m.c)); O.px(x + Math.cos(m.a) * 2, y + Math.sin(m.a) * 2, C(m.c), .5);
      }
      // Rays behind the find, turning in steps.
      if (T.backs && t >= T.tr) {
        const s = t - T.tr, n = legend ? 16 : 12, hold = legend ? 1.5 : 1.1, Lmax = legend ? 210 : 120;
        const Lr = s < hold ? Lmax * Math.min(1, (fr(s) + 1) / 4) : Lmax * Math.max(0, 1 - (s - hold) / .35);
        if (Lr > 2) {
          const rot = Math.floor(s * 8) * (Math.PI / n / 3), per = 2 * Math.PI / n;
          for (let y = Math.max(0, Math.floor(l.cy - Lr)); y < Math.min(450, l.cy + Lr); y++) for (let x = Math.max(0, Math.floor(l.cx - Lr)); x < Math.min(720, l.cx + Lr); x++) {
            const dx = x + .5 - l.cx, dy = y + .5 - l.cy, rr = Math.hypot(dx, dy);
            if (rr > Lr || behind(x, y)) continue;
            const sv = (Math.atan2(dy, dx) - rot) / per, fp = sv - Math.floor(sv), w = .2 * (1 - .55 * rr / Lr);
            if (fp > w && fp < 1 - w) continue;
            const idx = ((Math.round(sv) % n) + n) % n, edge = fp > w * .55 && fp < 1 - w * .55;
            const c = legend ? (idx % 2 ? '#e0603c' : '#f0c860') : (rr < Lr * .45 ? '#f0d890' : '#d8ac52');
            O.px(x, y, C(c), (edge ? .3 : .6) * (1 - .6 * rr / Lr) + .1);
          }
        }
      }
      // The ring: a legendary's shock, one pass outwards.
      if (legend && t >= T.tr && t < T.tr + .5) {
        const s = t - T.tr, rad = 14 + s * 620, a = Math.max(.25, 1 - s * 2);
        for (let i = 0; i < 360; i++) { const ang = i / 360 * 6.283; for (const dr of [0, 1]) { const x = l.cx + Math.cos(ang) * (rad + dr), y = l.cy + Math.sin(ang) * (rad + dr) * .8; if (!behind(x, y)) O.px(x, y, C('#fff3c8'), a); } }
      }
      // A rare's motes rise; a legendary's sparks burst and fall.
      if (T.backs) {
        for (const m of motes) { const s = t - T.tr - m.dl; if (s < 0 || s > m.life || (s > m.life - .2 && fr(s) % 2)) continue; const x = m.x + Math.round(Math.sin(s * 6 + m.ph)), y = m.y - m.v * s; if (!behind(x, y)) { O.px(x, y, C(m.c)); O.px(x, y + 1, C(m.c), .5); } }
        for (const p of sparks) {
          const s = t - T.tr; if (s < 0 || s > p.life || (s > p.life - .2 && fr(s) % 2)) continue;
          const at = u => [p.x + p.vx * u, p.y + p.vy * u + 170 * u * u];
          const [x, y] = at(s), [x0, y0] = at(Math.max(0, s - 1 / 40));
          O.line(x0, y0, x, y, C(p.c), .5); O.px(x, y, C(p.c)); if (s < .15) O.px(x + 1, y, C(p.c));
        }
        if (legend) for (const e of embers) {
          const s0 = t - (T.tr + .9), k = s0 - e.at; if (s0 < 0 || k < 0) continue;
          const s = k % 7.04; if (s > e.life || (s > e.life - .25 && fr(s) % 2)) continue;
          const x = e.x + Math.round(Math.sin(s * 5 + e.ph)), y = e.y - e.v * s; if (!behind(x, y)) O.px(x, y, C(e.c));
        }
      }
      // Each card lands with a puff of dust.
      info.forEach((o, i) => {
        const s = t - o.land; if (s < 0 || s > .4) return;
        for (const p of puff[i]) { if (s > p.life) continue; const x = (p.side < 0 ? o.l.x : o.l.x + o.l.w) + p.side * p.vx * s, y = o.l.y + o.l.h - 1 + p.vy * s; O.px(x, y, C(p.c)); }
      });
      // The uncommon: a glint across its window and twinkles on its stripe. A rare twinkles now and then afterwards.
      const U2 = info[1], gs = t - (U2.land + .05);
      if (gs >= 0 && gs < .4) {
        const a = U2.art, c = -8 + (a.w + a.h * .6 + 16) * (fr(gs) / Math.round(.4 * FPS));
        for (let y = Math.ceil(a.y + 1); y < a.y + a.h - 1; y++) for (let x = Math.ceil(a.x + 1); x < a.x + a.w - 1; x++) { const v = (x - a.x) + (y - a.y) * .6 - c; if (Math.abs(v) < 2) O.px(x, y, C('#f4f6f2'), .6); else if (Math.abs(v) < 4) O.px(x, y, C('#9fd4e2'), .3); }
      }
      twk(U2).slice(0, 3).forEach(([x, y], j) => { const s = t - (U2.land + .08 + j * .09), k = Math.floor(s * 14); if (s >= 0 && k < 5) star(O, x, y, [1, 2, 3, 2, 1][k], C('#9fd4e2'), C('#f4f6f2')); });
      if (!legend) for (let j = 0; j < 4; j++) { const s = t - (T.tr + 1.6 + j * .7), k = Math.floor(s * 14); if (s >= 0 && k < 5) { const [x, y] = twk(T)[j]; star(O, x, y, [1, 2, 3, 2, 1][k], C('#d8ac52'), C('#fff3c8')); } }
      // A legendary's pips each throw a spark; its face catches a shine now and then.
      if (legend) {
        T.pips.forEach((p, j) => { const s = t - (T.tr + .1 + j * .12), k = Math.floor(s * 16); if (s >= 0 && k < 4) star(O, p.l.cx, p.l.cy, [2, 3, 2, 1][k], C('#f0c860'), C('#fff3c8')); });
        for (const st of [T.tr + 1.0, T.tr + 3.2]) {
          const s = t - st; if (s < 0 || s >= .42) continue;
          const c = -10 + (l.w + l.h * .5 + 20) * (fr(s) / 10);
          for (let y = Math.ceil(l.y); y < l.y + l.h; y++) for (let x = Math.ceil(l.x); x < l.x + l.w; x++) { const v = (x - l.x) + (y - l.y) * .5 - c; if (Math.abs(v) < 2.5) O.px(x, y, C('#fff3c8'), .35); else if (Math.abs(v) < 4) O.px(x, y, C('#f0c860'), .15); }
        }
      }
      // The flash and the shake.
      if (legend && t >= T.tr && t < T.tr + 3 / FPS) O.fill(col('#fff6e0', [.55, .3, .12][fr(t - T.tr)]));
      let sh = '';
      const shk = (t0, len, amp) => { const k = fr(t - t0); if (t >= t0 && k < len) { const [a, b] = SHAKE[k], m = Math.max(1, Math.round(amp * (1 - k / len) / 2)) * 2; sh = `translate(${a * m}px,${b * m}px)`; } };
      if (legend) { shk(T.land, 4, 2); shk(T.tr, 10, 4); } else shk(T.tr, 4, 2);
      (legend ? body : row).style.transform = sh;
      O.flush();
    }
    return { dur: K.dur, frame, name: K.name, note: K.note, crop: () => { const a = box(cards[0], dv), b = box(cards[2], dv), h = box(dv.querySelector('.shead'), dv), f = box(dv.querySelector('.sfoot'), dv); return { x: a.x - 90, y: h.y - 20, w: b.x + b.w - a.x + 180, h: f.y + f.h - h.y + 40 }; } };
  }

  // The scenes, by group, in the order the gallery lists them. fx-board.js and fx-run.js add theirs.
  const SCENES = {};
  const add = (id, def) => { SCENES[id] = def; };
  for (const id of Object.keys(KILLS)) add(id, { ...KILLS[id], group: 'Kills', make: dv => killScene(dv, id) });
  for (const id of Object.keys(SPOILS)) add(id, { ...SPOILS[id], group: 'Finds', make: dv => spoilsScene(dv, id) });
  // Build a scene in a device element already in the page (its board and cards must have their size).
  async function setup(dv, id, opts = {}) {
    await document.fonts.ready;
    return SCENES[id].make(dv, opts);
  }
  const lib = { FPS, U, BAYER, on, col, C, raster, rng, gauss, fr, q, ev, seq, box, L, spritePx, overlay, star, splat, spike, burst, makeBurst, pool, FRESH, DRY };
  root.UIFX = { SCENES, setup, add, lib, FPS };
})(typeof self !== 'undefined' ? self : this);
