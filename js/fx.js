/* The effects (docs/UI_DIRECTIONS.md section 7; the prototype is tools/ui-directions/fx*.js). Pixel art at one logical
 * pixel to two CSS px, like every other piece of art: no gradients, no glows, no soft edges; light is dithered (an
 * ordered 4x4 pattern). What flies moves on the screen's clock, a logical pixel at a time, and the beats (flashes,
 * blinks, the steps of a seal or a card) count whole frames at 24 a second (owner, 9 Dec 2026: "60FPS and smooth as
 * butter"). Every frame is cheap: the big dims fill rows (span), the hot loops are functions of their own. Each effect is a function of its own time, drawn on one
 * canvas over the window (the overlay), and what stays (the blood and the matter a fight leaves on the stone) is drawn
 * on a canvas in the board under the pieces. ui.js says when; this file says how it looks.
 *   FD.FX.play(job)        runs { dur, frame(t, O) [, stain(B, t)] [, end()] } for dur seconds (scaled by job.k)
 *   FD.FX.skip()           ends every effect at once (what it leaves stays)
 *   FD.FX.kill(o)          a fall: the loser flashes and sinks, or breaks apart; blood by tier (1 a kill, 2 a good
 *                          kill, 3 a master's fall), staying on the stone for the fight
 *   FD.FX.trap(o), FD.FX.crumble(o), FD.FX.star(x, y, n), FD.FX.flash(...) and the rest below. */
(function (root) {
  'use strict';
  const FD = root.FD || (root.FD = {});
  const FPS = 24;

  /* ---------- a small raster: every pixel drawn by hand ---------- */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const on = (x, y, a) => a >= 1 || (a > 0 && a * 16 > BAYER[(y & 3) * 4 + (x & 3)]);
  // How many of the sixteen thresholds a light of a passes (on(x, y, a) is BAYER[...] < lvl(a)): a run of pixels at one
  // light fills by it without asking each pixel.
  const lvl = a => a >= 1 ? 16 : a > 0 ? Math.min(16, Math.ceil(a * 16)) : 0;
  const C32 = {};
  function col(hex, a = 1) {
    const k = hex + a;
    if (C32[k] !== undefined) return C32[k];
    const n = parseInt(hex.slice(1), 16);
    return (C32[k] = ((Math.round(a * 255) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0);
  }
  const C1 = {};
  const C = h => C1[h] || (C1[h] = col(h));   // the opaque colours, without making a key for each pixel
  function raster(cv) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, im = ctx.createImageData(W, H), b = new Uint32Array(im.data.buffer);
    let dirty = false;
    // The box drawn since the last clear (bx0..bx1, by0..by1) and the box the canvas holds from the last flush (f*): a flush
    // sends the two together, so an effect in a corner never sends the whole window (and the screen redraws only that).
    let bx0 = W, by0 = H, bx1 = 0, by1 = 0, fx0 = W, fy0 = H, fx1 = 0, fy1 = 0;
    const R = {
      W, H, cv,
      // Only what was drawn is wiped (its box), not the whole window, at every refresh.
      clear() {
        if (dirty && bx1 > bx0) { if (bx0 === 0 && bx1 === W) b.fill(0, by0 * W, by1 * W); else for (let y = by0; y < by1; y++) b.fill(0, y * W + bx0, y * W + bx1); }
        dirty = false; bx0 = W; by0 = H; bx1 = 0; by1 = 0;
      },
      fill(c) { b.fill(c); dirty = true; bx0 = 0; by0 = 0; bx1 = W; by1 = H; },
      flush() {
        const ux0 = Math.min(bx0, fx0), uy0 = Math.min(by0, fy0), ux1 = Math.max(bx1, fx1), uy1 = Math.max(by1, fy1);
        if (ux1 > ux0 && uy1 > uy0) ctx.putImageData(im, 0, 0, ux0, uy0, ux1 - ux0, uy1 - uy0);
        fx0 = bx0; fy0 = by0; fx1 = bx1; fy1 = by1;
      },
      // What is drawn, kept (keep) and put back (restore): the stains that have settled, under the ones still landing.
      keep() { return { b: b.slice(), dirty, bx0, by0, bx1, by1 }; },
      restore(k) { b.set(k.b); dirty = k.dirty; bx0 = k.bx0; by0 = k.by0; bx1 = k.bx1; by1 = k.by1; },
      px(x, y, c, a = 1) {
        x = Math.floor(x); y = Math.floor(y);
        if (x >= 0 && y >= 0 && x < W && y < H && on(x, y, a)) {
          b[y * W + x] = c; dirty = true;
          if (x < bx0) bx0 = x;
          if (x >= bx1) bx1 = x + 1;
          if (y < by0) by0 = y;
          if (y >= by1) by1 = y + 1;
        }
      },
      rect(x, y, w, h, c, a = 1) {
        const rx0 = Math.max(0, Math.floor(x)), ry0 = Math.max(0, Math.floor(y)), rx1 = Math.min(W, Math.floor(x + w)), ry1 = Math.min(H, Math.floor(y + h));
        let drew = false;
        for (let j = ry0; j < ry1; j++) for (let i = rx0; i < rx1; i++) if (on(i, j, a)) { b[j * W + i] = c; drew = true; }
        if (drew) {
          dirty = true;
          if (rx0 < bx0) bx0 = rx0;
          if (rx1 > bx1) bx1 = rx1;
          if (ry0 < by0) by0 = ry0;
          if (ry1 > by1) by1 = ry1;
        }
      },
      // A row of pixels from x0 to x1 (whole numbers, x1 not drawn) at a light of a, or at a level l of lvl(): what px
      // would draw at each, filled four apart. The big dims (a lost fight, a master waking, a legendary's room) are rows.
      span(y, x0, x1, c, a = 1) { R.spanL(y, x0, x1, c, lvl(a)); },
      spanL(y, x0, x1, c, l) {
        if (l <= 0 || y < 0 || y >= H) return;
        if (x0 < 0) x0 = 0;
        if (x1 > W) x1 = W;
        if (x1 <= x0) return;
        const row = y * W;
        if (l >= 16) b.fill(c, row + x0, row + x1);
        else {
          const br = (y & 3) * 4;
          let any = false;
          for (let k = 0; k < 4; k++) if (BAYER[br + k] < l) { any = true; for (let x = x0 + ((k - x0) & 3); x < x1; x += 4) b[row + x] = c; }
          if (!any) return;
        }
        dirty = true;
        if (x0 < bx0) bx0 = x0;
        if (x1 > bx1) bx1 = x1;
        if (y < by0) by0 = y;
        if (y >= by1) by1 = y + 1;
      },
      // The pixels themselves (b[y * W + x]), for an effect that fills a great many: it says where it drew (mark).
      buf: b,
      mark(x0, y0, x1, y1) {
        dirty = true;
        if (x0 < bx0) bx0 = Math.max(0, x0);
        if (x1 > bx1) bx1 = Math.min(W, x1);
        if (y0 < by0) by0 = Math.max(0, y0);
        if (y1 > by1) by1 = Math.min(H, y1);
      },
      line(x0, y0, x1, y1, c, a = 1) {
        x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let e = dx + dy;
        for (let n = 0; n < 600; n++) {
          R.px(x0, y0, c, a);
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * e;
          if (e2 >= dy) { e += dy; x0 += sx; }
          if (e2 <= dx) { e += dx; y0 += sy; }
        }
      },
    };
    return R;
  }
  // A dithered shade over a box (whole numbers, the ends not drawn) but for a hole in it (or none): rows, not pixels.
  function shade(O, x0, y0, x1, y1, c, a, hole) {
    const l = lvl(a);
    if (!l) return;
    for (let y = Math.max(0, y0); y < Math.min(O.H, y1); y++) {
      if (hole && y >= hole.y0 && y < hole.y1) { O.spanL(y, x0, Math.min(x1, hole.x0), c, l); O.spanL(y, Math.max(x0, hole.x1), x1, c, l); }
      else O.spanL(y, x0, x1, c, l);
    }
  }
  // The whole pixels a box covers, as px would ask of each (x >= b.x and x < b.x + b.w): from ceil to ceil.
  const cover = (x, y, w, h) => ({ x0: Math.ceil(x), y0: Math.ceil(y), x1: Math.ceil(x + w), y1: Math.ceil(y + h) });
  function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const gauss = r => (r() + r() + r() - 1.5) / 1.5;
  function hash(a, b, c) {
    let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul((c | 0) + 7, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const fr = t => Math.floor(t * FPS + 1e-9);                 // the frame a time falls in
  const seq = (t, t0, list, dt = 1 / FPS) => t < t0 ? null : list[Math.min(list.length - 1, Math.floor((t - t0) / dt + 1e-9))];
  // A style an effect sets on the page, written only when it changes (an effect draws at every refresh, and a style
  // written is a style the page works out again).
  const STY = new WeakMap();
  function sty(el, prop, v) {
    let m = STY.get(el);
    if (!m) STY.set(el, m = { s: {} });
    if (m[prop] === v && el.style[prop] === m.s[prop]) return;
    el.style[prop] = v; m[prop] = v; m.s[prop] = el.style[prop];
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;

  // A sprite's pixels, read from an image already drawn on the page (an <img>), once for each picture.
  const PIX = new Map();
  function pixelsOf(img) {
    const src = img && (img.currentSrc || img.src);
    if (!src || !img.naturalWidth) return null;
    if (PIX.has(src)) return PIX.get(src);
    let out = null;
    try {
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      out = { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data };
    } catch (e) { out = null; }
    if (PIX.size > 80) PIX.clear();
    PIX.set(src, out);
    return out;
  }
  const px32 = (d, k) => ((255 << 24) | (d[k + 2] << 16) | (d[k + 1] << 8) | d[k]) >>> 0;
  // A sprite drawn at a box (logical px), nearest neighbour; white: its silhouette in white; a: dithered.
  function drawSprite(O, sp, fb, o = {}) {
    const w = Math.round(fb.w), h = Math.round(fb.h), x0 = Math.round(fb.x), y0 = Math.round(fb.y), wc = o.white ? C(o.white) : 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const sx = Math.floor((o.mir ? w - 1 - i : i) * sp.w / w), sy = Math.floor(j * sp.h / h), k = (sy * sp.w + sx) * 4;
      if (sp.d[k + 3] > 128) O.px(x0 + i, y0 + j, wc || px32(sp.d, k), o.a == null ? 1 : o.a);
    }
  }
  // The pixels round a sprite's edge (a light round the piece a relic saved).
  function rim(sp, fb) {
    const w = Math.round(fb.w), h = Math.round(fb.h), out = [];
    const at = (i, j) => { if (i < 0 || j < 0 || i >= w || j >= h) return false; const sx = Math.floor(i * sp.w / w), sy = Math.floor(j * sp.h / h); return sp.d[(sy * sp.w + sx) * 4 + 3] > 128; };
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (!at(i, j) && (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) out.push([Math.round(fb.x) + i, Math.round(fb.y) + j]);
    return out;
  }

  /* ---------- marks ---------- */
  // A four-point star: the spark of a blow, the twinkle of a find.
  function star(R, x, y, n, arm, mid) {
    R.px(x, y, mid);
    for (let i = 1; i <= n; i++) { const a = i === n ? .5 : 1; R.px(x + i, y, arm, a); R.px(x - i, y, arm, a); R.px(x, y + i, arm, a); R.px(x, y - i, arm, a); }
  }
  // The blow's star, bigger: four arms, its diagonals in brass, then a ring of sparks thrown out.
  function blowStar(R, x, y, k, n) {
    if (k <= 1) {
      star(R, x, y, n + k * 2, C('#fff6e0'), C('#e3b236'));
      star(R, x + 1, y, n + k * 2 - 1, C('#fff6e0'), C('#fff6e0'));
      if (k) for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) R.line(x + dx * 2, y + dy * 2, x + dx * (n - 1), y + dy * (n - 1), C('#e3b236'), .75);
    } else {
      const rr = n + 3 + (k - 2) * 3;
      for (let i = 0; i < 12; i++) R.rect(x + Math.cos(i * Math.PI / 6) * rr, y + Math.sin(i * Math.PI / 6) * rr, 2, 2, C(k > 3 ? '#e3b236' : '#fff6e0'));
    }
  }
  function ring(R, x, y, rad, c, a, sq = .8) { const n = Math.max(24, Math.round(rad * 7)); for (let i = 0; i < n; i++) { const t = i / n * 6.283; R.px(x + Math.cos(t) * rad, y + Math.sin(t) * rad * sq, c, a); } }
  // An upward chevron (a rank gained).
  function chevron(R, x, y, n = 6) {
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { R.px(x + s * i, y + i, C('#3a2a06')); R.px(x + s * i, y + i - 1, C('#e3b236')); R.px(x + s * i, y + i - 2, C('#f6dc8a')); }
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
  function splash(R, b, grow, pal, ox = 0, oy = 0) {
    pool(R, b.x + ox, b.y + oy, b.rb * Math.min(1, grow + .3), b.seed, pal);
    for (const k of b.spikes) spike(R, b.x + ox + Math.cos(k.a) * b.rb * .6, b.y + oy + Math.sin(k.a) * b.rb * .4, k.a, k.l * grow, k.w, pal, grow >= 1 ? k.tip : 0);
  }
  function makeSplash(r, x, y, base, tier, c2, seed, spread = 1) {
    const B = [null, { rb: .08, k: 8, l: [.22, .6], w: 2 }, { rb: .12, k: 14, l: [.32, 1], w: 3 }, { rb: .17, k: 24, l: [.45, 1.55], w: 3 }][tier];
    const spikes = [];
    for (let i = 0; i < B.k; i++) {
      const a0 = base + gauss(r) * 1.15 * spread, a = Math.atan2(Math.sin(a0) * .7, Math.cos(a0));
      spikes.push({ a, l: c2 * (B.l[0] + (B.l[1] - B.l[0]) * r()), w: r() < .5 ? B.w : B.w - 1, tip: r() < .6 ? 2 + Math.floor(r() * 3) : 0 });
    }
    return { x, y, rb: Math.max(2, B.rb * c2), spikes, seed };
  }
  // A pool: a lobed blot, dark at its lower right rim, a wet highlight at its upper left.
  // A pool is worked out once for each size it is drawn at (it grows in steps) and kept: a frame draws the pixels kept.
  const POOLS = new Map();
  function pool(R, cx, cy, rad, seed, pal) {
    if (rad < 1) return;
    const key = cx + ',' + cy + ',' + rad + ',' + seed + ',' + pal.hi;
    let pts = POOLS.get(key);
    if (!pts) {
      pts = [];
      poolPts({ px: (x, y, c) => pts.push(x, y, c) }, cx, cy, rad, seed, pal);
      if (POOLS.size > 600) POOLS.clear();
      POOLS.set(key, pts);
    }
    for (let i = 0; i < pts.length; i += 3) R.px(pts[i], pts[i + 1], pts[i + 2]);
  }
  function poolPts(R, cx, cy, rad, seed, pal) {
    const ph = [hash(seed, 1, 1) * 6.28, hash(seed, 2, 1) * 6.28, hash(seed, 3, 1) * 6.28];
    const inside = (x, y) => {
      const dx = x + .5 - cx, dy = (y + .5 - cy) / .62, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const lobe = .18 * Math.sin(3 * a + ph[0]) + .12 * Math.sin(5 * a + ph[1]) + .08 * Math.sin(2 * a + ph[2]);
      return d < rad * (1 + lobe) + (hash(x, y, seed) - .5) * 1.1;
    };
    const rx = Math.ceil(rad * 1.45) + 1, ry = Math.ceil(rad * .62 * 1.45) + 1;
    for (let y = Math.floor(cy) - ry; y <= cy + ry; y++) for (let x = Math.floor(cx) - rx; x <= cx + rx; x++) {
      if (!inside(x, y)) continue;
      const tl = !inside(x - 1, y) || !inside(x, y - 1), br = !inside(x + 1, y) || !inside(x, y + 1);
      R.px(x, y, C(br ? pal.dark : tl ? pal.mid : pal.deep));
    }
    if (rad >= 4) { const hx = Math.round(cx - rad * .45), hy = Math.round(cy - rad * .3); if (inside(hx, hy) && inside(hx + 1, hy)) { R.px(hx, hy, C(pal.hi)); R.px(hx + 1, hy, C(pal.hi)); } }
  }
  // A fall's blood, worked out once from its seed, in the board's logical px for a square of c2: where the drops fly
  // and land (a ballistic arc over the board), the mist, the pool, the splash at the far side of the square (the way the
  // blow went, where the victor will not cover it) and, from a good kill up, a second splash to the side.
  const G = 330;
  function bloodGeo(s, c2) {
    const r = rng(s.seed), tier = s.tier, base = s.ang, ux = Math.cos(base), uy = Math.sin(base), k = c2 / 47;
    // In the game the victor stands on the square (and a figure covers its middle): the blood goes wide of it, to the
    // sides of the plinth and over the square's edges, and every weight is heavier than the prototype's.
    const cx = (s.c + .5) * c2, gy = (s.r + .5) * c2 + c2 * .26;
    const N = [0, 26, 60, 116][tier], spread = [0, .85, .95, 1.1][tier], vmin = [0, 22, 30, 34][tier] * k, vmax = [0, 95, 145, 190][tier] * k, drops = [];
    for (let i = 0; i < N; i++) {
      const wide = r() < (tier === 3 ? .25 : .12);
      const ang = base + (wide ? (r() - .5) * 2 * Math.PI : gauss(r) * spread * 1.4);
      const sp = vmin + (vmax - vmin) * Math.pow(r(), 1.6), vz = 25 + r() * 70, z0 = c2 * (.22 + r() * .25);
      const tl = (vz + Math.sqrt(vz * vz + 2 * G * z0)) / G, delay = r() * (tier === 3 ? .1 : .05);
      const size = r() < [0, .05, .14, .22][tier] ? 3 : r() < (tier > 1 ? .6 : .45) ? 2 : 1;
      const ox = cx + (r() - .5) * c2 * .3, oy = gy + (r() - .5) * c2 * .15, dx = Math.cos(ang) * sp, dy = Math.sin(ang) * sp * .7;
      drops.push({ ang, sp, vz, z0, tl, delay, size, ox, oy, dx, dy, lx: ox + dx * tl, ly: oy + dy * tl });
    }
    const mist = [];
    for (let i = 0; i < [0, 14, 28, 48][tier]; i++) { const a = base + gauss(r) * 1.1, d = 2 + r() * c2 * .6; mist.push([cx + Math.cos(a) * d, gy + Math.sin(a) * d * .7, r() < .5]); }
    // The splash where the blow went: past the figure for a blow along the row, beside its plinth for one up or down
    // the file (where the figure would hide it), on the side the blood is thrown.
    const along = Math.abs(ux) > .5, side = r() < .5 ? 1 : -1;
    const main = along ? makeSplash(r, cx + ux * c2 * .42, gy + c2 * .06, base, tier, c2, 31 + s.seed % 97)
      : makeSplash(r, cx + side * c2 * .34, gy + uy * c2 * .1, Math.atan2(uy * .6, side), tier, c2, 31 + s.seed % 97);
    const back = makeSplash(r, along ? cx - ux * c2 * .12 : cx - side * c2 * .3, gy + c2 * .12, along ? base + Math.PI / 2 * side : Math.atan2(uy * .6, -side), Math.max(1, tier - 1), c2, 61 + s.seed % 89, .6);
    return { tier, cx, gy, drops, mist, main, back, poolR: c2 * [0, .13, .19, .27][tier], seed: s.seed };
  }
  // The blood at tau seconds after the blow (Infinity: settled). On the board (B, its own coordinates); the drops still
  // in the air on the overlay (O, offset by the board's place on it).
  function drawBlood(B, geo, tau, pal, O, ox, oy) {
    if (tau < 0) return;
    for (const [x, y, dk] of geo.mist) B.px(x, y, C(dk ? pal.deep : pal.mid));
    const pr = geo.poolR * Math.min(1, seq(tau, .04, [.25, .4, .55, .65, .74, .82, .88, .93, .97, 1], 2 / FPS) || 0);
    pool(B, geo.cx, geo.gy + 1, pr, 7 + geo.seed % 13, pal);
    splash(B, geo.main, seq(tau, 0, [.4, .72, 1]), pal);
    if (geo.back) splash(B, geo.back, seq(tau, 1 / FPS, [.4, .72, 1]) || 0, pal);
    for (const d of geo.drops) {
      const s = tau - d.delay;
      if (s < 0) continue;
      if (s < d.tl) {
        if (!O) continue;
        const z = d.z0 + d.vz * s - G * s * s / 2, x = d.ox + d.dx * s + ox, y = d.oy + d.dy * s - z + oy;
        O.px(x, y, C(pal.fly));
        if (d.size > 1) { O.px(x + 1, y, C(pal.fly)); O.px(x, y + 1, C(pal.deep)); }
      } else if (d.lx >= 0 && d.ly >= 0 && d.lx < B.W && d.ly < B.H) splat(B, d.lx, d.ly, Math.atan2(d.dy, d.dx), d.sp, d.size, pal);
    }
  }

  /* ---------- matter: what a trap throws, in its floor's own stuff ---------- */
  const MATTER = {
    1: ['#efe4c6', '#cbb88e', '#8a7a58'], 2: ['#e3c06a', '#9a5a32', '#4a2a1a'], 3: ['#bfe6ee', '#6aa2b4', '#2a4a5a'],
    4: ['#f2eee4', '#c8c2b4', '#8a8478'], 5: ['#f0c050', '#a0522d', '#4a3a30'], 6: ['#eab0a8', '#b45a6a', '#6a2a3a'],
  };
  const matterOf = fl => MATTER[clamp(fl | 0, 1, 6)] || MATTER[1];
  function grainGeo(s, c2) {
    const r = rng(s.seed), out = [], cx = (s.c + .5) * c2, gy = (s.r + .5) * c2 + c2 * .2, k = c2 / 47;
    for (let i = 0; i < s.n; i++) {
      const a = s.dir != null ? s.dir + gauss(r) * (s.spread || 1.4) : r() * 6.283, sp = ((s.min || 20) + r() * ((s.max || 90) - (s.min || 20))) * k, vz = 30 + r() * 80, z0 = 4 + r() * 6;
      const tl = (vz + Math.sqrt(vz * vz + 2 * G * z0)) / G;
      out.push({ a, sp, vz, z0, tl, c: s.cols[Math.floor(r() * s.cols.length)], big: r() < (s.big || .3), lx: cx + Math.cos(a) * sp * tl, ly: gy + Math.sin(a) * sp * tl * .7 });
    }
    return { cx, gy, out };
  }
  function drawGrains(B, geo, tau, O, ox, oy) {
    if (tau < 0) return;
    for (const p of geo.out) {
      if (tau < p.tl) {
        if (!O) continue;
        const z = p.z0 + p.vz * tau - G * tau * tau / 2, x = geo.cx + Math.cos(p.a) * p.sp * tau + ox, y = geo.gy + Math.sin(p.a) * p.sp * tau * .7 - z + oy;
        O.px(x, y, C(p.c)); if (p.big) { O.px(x + 1, y, C(p.c)); O.px(x, y + 1, C(p.c)); O.px(x + 1, y + 1, C(p.c)); }
      } else if (p.lx >= 0 && p.ly >= 0 && p.lx < B.W && p.ly < B.H) {
        B.px(p.lx, p.ly, C(p.c)); if (p.big) { B.px(p.lx + 1, p.ly, C(p.c)); B.px(p.lx, p.ly + 1, C(p.c)); B.px(p.lx + 1, p.ly + 1, C(p.c)); }
      }
    }
  }

  /* ---------- a sprite breaking: blocks of its own pixels thrown, falling, lying, then blinking out ---------- */
  function shatterGeo(sp, fb, o) {
    const r = rng(o.seed || 1), B = o.B || 3, w = Math.round(fb.w), h = Math.round(fb.h), out = [], GG = 420;
    const ux = o.ux || 0, uy = o.uy || 0, pushK = o.push == null ? 1.2 : o.push;
    for (let y0 = 0; y0 < h; y0 += B) for (let x0 = 0; x0 < w; x0 += B) {
      const pix = [];
      for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
        const sx = Math.floor(((o.mir ? w - 1 - (x0 + i) : x0 + i)) * sp.w / w), sy = Math.floor((y0 + j) * sp.h / h);
        if (sx >= 0 && sx < sp.w && sy < sp.h && sp.d[(sy * sp.w + sx) * 4 + 3] > 128) pix.push([i, j, o.cols ? C(o.cols[(i + j * 3 + x0) % o.cols.length]) : px32(sp.d, (sy * sp.w + sx) * 4)]);
      }
      if (pix.length < 2) continue;
      const x = Math.round(fb.x) + x0, y = Math.round(fb.y) + y0, gy = Math.max(o.ground + (r() - .5) * (o.scatter || 8), y);
      const out0 = Math.atan2(y - (fb.y + fb.h * .6), x - (fb.x + fb.w / 2));
      const a = Math.atan2(Math.sin(out0) + uy * pushK, Math.cos(out0) + ux * pushK) + gauss(r) * .45;
      const s0 = (o.speed || 30) * (.4 + r()), vz = (o.up || 50) * (.4 + r() * .8), z0 = gy - y;
      const t1 = (vz + Math.sqrt(vz * vz + 2 * GG * z0)) / GG;
      out.push({ pix, x, gy, z0, vx: Math.cos(a) * s0, vy: Math.sin(a) * s0 * .6, vz, t1, rest: (o.rest || .55) + r() * .45 });
    }
    return out;
  }
  function drawShatter(O, geo, tau) {
    const GG = 420;
    for (const c of geo) {
      if (tau < 0 || tau > c.t1 + c.rest + .25 || (tau > c.t1 + c.rest && fr(tau) % 2)) continue;
      const s = Math.min(tau, c.t1), x = c.x + c.vx * s, y = c.gy + c.vy * s, z = Math.max(0, c.z0 + c.vz * s - GG * s * s / 2);
      for (const [i, j, cc] of c.pix) O.px(Math.round(x) + i, Math.round(y - z) + j, cc);
    }
  }

  /* ---------- the overlay and its clock ---------- */
  const OV = { cv: null, R: null, jobs: [], raf: 0, last: -1, shown: null, vw: null };
  function overlay() {
    let cv = OV.cv && OV.cv.isConnected ? OV.cv : document.getElementById('fxo');
    if (!cv) {
      cv = document.createElement('canvas'); cv.id = 'fxo'; cv.setAttribute('aria-hidden', 'true');
      document.body.append(cv);
    }
    // The window's size is read when it changes (a resize), not at every frame: reading it can make the page lay itself
    // out there and then.
    if (!OV.vw) { OV.vw = [innerWidth, innerHeight]; addEventListener('resize', () => { OV.vw = [innerWidth, innerHeight]; }); }
    const w = Math.max(1, Math.ceil(OV.vw[0] / 2)), h = Math.max(1, Math.ceil(OV.vw[1] / 2));
    if (cv !== OV.cv || cv.width !== w || cv.height !== h) {
      cv.width = w; cv.height = h; cv.style.width = w * 2 + 'px'; cv.style.height = h * 2 + 'px';
      OV.cv = cv; OV.R = raster(cv);
    }
    return OV.R;
  }
  // A job: { dur (s), frame(t, O), stain(B, t) (what it is leaving on the board, drawn over the stains each frame),
  // end() (once: at its end, at a skip, or when it is dropped), k (time scale: .5 plays twice as fast), step (s: it
  // moves only in steps of this; none: on every refresh) }.
  function play(job) {
    if (!job) return null;
    job.t0 = performance.now(); job.k = job.k || 1; job.done = false;
    OV.jobs.push(job);
    if (!OV.raf) OV.raf = requestAnimationFrame(tick);
    return job;
  }
  function endJob(job) {
    if (job.done) return;
    job.done = true;
    try { if (job.end) job.end(); } catch (e) { /* an effect never stops the game */ }
  }
  function tick() {
    OV.raf = 0;
    const now = performance.now();   // the clock the jobs started on (a frame's own stamp can be earlier)
    const O = overlay(), L = OV.jobs;
    // The effects move on the screen's own clock (60 a second or more), so what flies glides; their beats (a flash, a
    // blink, a seal coming down) still count whole frames at 24 a second through fr() and seq(). A job with a step
    // (seconds) moves only in steps of it. A refresh that brings no job a new time (none came, none went, the canvas
    // is the same) would draw the same picture, so it draws nothing.
    let stainy = false, fresh = O !== OV.shown;
    for (let i = 0; i < L.length; i++) {
      const j = L[i], s = (now - j.t0) / 1000 / j.k, t = j.step ? Math.floor(s / j.step + 1e-6) * j.step : s;
      if (t >= j.dur) { endJob(j); L.splice(i--, 1); fresh = true; continue; }
      if (j.t !== t) { j.t = t; fresh = true; }
    }
    if (fresh) {
      O.clear();
      for (let i = 0; i < L.length; i++) {
        const j = L[i];
        try { j.frame && j.frame(j.t, O); } catch (e) { endJob(j); L.splice(i--, 1); continue; }
        if (j.stain) stainy = true;
      }
      O.flush();
      OV.shown = O;
    }
    if (stainy || ST.dirty) drawStains(true);
    if (L.length) OV.raf = requestAnimationFrame(tick);
    else { O.clear(); O.flush(); OV.cv.classList.remove('live'); }
    if (L.length) OV.cv.classList.add('live');
  }
  // Every effect to its end at once: what they leave on the board stays, the rest is gone.
  function skip() {
    const L = OV.jobs.splice(0);
    for (const j of L) endJob(j);
    if (OV.raf) cancelAnimationFrame(OV.raf);
    OV.raf = 0;
    if (OV.R) { OV.R.clear(); OV.R.flush(); OV.cv.classList.remove('live'); }
    drawStains();
  }
  const busy = () => OV.jobs.length > 0;

  /* ---------- the stains: what a fight leaves on the stone, kept for the fight ---------- */
  // Each is a recipe in squares (so a board drawn at another size draws it again the same): blood { kind, r, c, ang,
  // tier, seed, turn } or matter { kind, r, c, seed, n, cols, turn }. Blood two turns old has dried.
  // base: the settled stains as drawn (a raster kept), so a frame with blood still landing draws only that over them.
  const ST = { key: null, list: [], turn: 0, cv: null, R: null, c2: 0, dirty: false, geo: new Map(), base: null, watched: null, size: null };
  // The board's columns: from its own style (patchBoard writes it there), else as computed (which waits for the style).
  const colsOf = board => +board.style.getPropertyValue('--cols') || +getComputedStyle(board).getPropertyValue('--cols') || 7;
  // The board's size, as the page last laid it out: a ResizeObserver reads it after each layout that changes it (and
  // once a board is first watched), and draws the stains again then, so a redraw of the fight never asks the page to
  // lay itself out in the middle of a turn. Without one (or before it has answered), the board is asked.
  const RO = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    const board = ST.watched;
    if (!board || !board.isConnected) return;
    ST.size = { board, w: board.clientWidth, h: board.clientHeight };
    if (ST.list.length || ST.dirty || OV.jobs.some(j => j.stain)) drawStains();
  }) : null;
  function watch(board) {
    if (!RO || ST.watched === board) return;
    if (ST.watched) RO.unobserve(ST.watched);
    ST.watched = board; ST.size = null;
    RO.observe(board);
  }
  const sizeOf = board => ST.size && ST.size.board === board ? ST.size : { w: board.clientWidth, h: board.clientHeight };
  function stainBoard() {
    const board = document.querySelector('.board');
    if (!board) return null;
    watch(board);
    let cv = board.querySelector(':scope > canvas.fx-stains');
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'fx-stains'; cv.setAttribute('aria-hidden', 'true'); }
    if (board.firstElementChild !== cv) board.prepend(cv);   // under the lantern's dark, which is drawn after it
    const cols = colsOf(board), sz = sizeOf(board);
    const w = Math.max(1, Math.round(sz.w / 2)), h = Math.max(1, Math.round(sz.h / 2));
    if (cv !== ST.cv || cv.width !== w || cv.height !== h) {
      cv.width = w; cv.height = h;
      ST.cv = cv; ST.R = raster(cv); ST.c2 = w / cols; ST.geo.clear(); ST.base = null;
    }
    return ST.R;
  }
  function geoOf(s) {
    const key = s.id;
    let g = ST.geo.get(key);
    if (!g) { g = s.kind === 'blood' ? bloodGeo(s, ST.c2) : grainGeo(s, ST.c2); ST.geo.set(key, g); }
    return g;
  }
  let stainId = 0;
  // live: a frame of the effects' clock (tick), while blood is landing: the canvas in hand, if it is still the board's.
  function drawStains(live) {
    const wasDirty = ST.dirty;
    ST.dirty = false;
    const B = live && !wasDirty && ST.base && ST.cv && ST.cv.isConnected && ST.cv.parentElement === document.querySelector('.board') ? ST.R : stainBoard();
    if (!B) return;
    if (wasDirty || !ST.base) {
      B.clear();
      for (const s of ST.list) {
        const g = geoOf(s);
        if (s.kind === 'blood') drawBlood(B, g, Infinity, ST.turn - s.turn >= 2 ? DRY : FRESH);
        else drawGrains(B, g, Infinity);
      }
      ST.base = B.keep();
    } else B.restore(ST.base);
    for (const j of OV.jobs) if (j.stain && j.t != null) { try { j.stain(B, j.t); } catch (e) { /* drawn next frame */ } }
    B.flush();
  }
  // A new fight (its key changes): the stone is clean. The turn: blood older than two turns is drawn dry.
  function stains(key, turn) {
    if (key !== ST.key) { ST.key = key; ST.list = []; ST.geo.clear(); ST.dirty = true; }
    if (turn != null && turn !== ST.turn) { ST.turn = turn; ST.dirty = true; }
    const board = document.querySelector('.board'), cv = board && board.querySelector(':scope > canvas.fx-stains');
    // A board newly watched is drawn when the observer first answers (after this layout, before the screen is drawn);
    // a resize, when it answers again.
    if (RO && board && (ST.watched !== board || !ST.size)) { watch(board); return; }
    if (ST.dirty || !cv || cv !== ST.cv || (!RO && ST.list.length && cv.width !== Math.round(cv.parentElement.clientWidth / 2))) drawStains();
  }
  function addStain(s) { s.id = ++stainId; ST.list.push(s); if (ST.list.length > 160) ST.list.splice(0, ST.list.length - 160); ST.dirty = true; return s; }

  /* ---------- the effects ---------- */
  // Where a square of the board is, on the overlay and on the board's own canvas.
  function boardPlace() {
    const board = document.querySelector('.board');
    if (!board) return null;
    const b = board.getBoundingClientRect(), cols = colsOf(board);
    return { ox: b.left / 2, oy: b.top / 2, c2: b.width / 2 / cols };
  }
  const logical = rc => ({ x: rc.left / 2, y: rc.top / 2, w: rc.width / 2, h: rc.height / 2 });

  // A fall. o: { r, c (the square it fell on), ang (the way the blow went), tier 1..3, img (its sprite on the page,
  // for its pieces), mir, seed, bleed (false: no blood, a soldier of paper or a trap), turn, k, matter (colours: it
  // breaks into its floor's matter instead) }. Tier 1 flashes and sinks, blinking out; from 2 it breaks apart.
  function kill(o) {
    const bp = boardPlace(), B = stainBoard();
    if (!bp || !B) return null;
    const tier = clamp(o.tier || 1, 1, 3), seed = (o.seed | 0) || 1 + Math.floor(Math.random() * 1e6);
    const rect = o.img && o.img.getBoundingClientRect(), sp = o.img ? pixelsOf(o.img) : null;
    const fb = rect && rect.width ? logical(rect) : null;
    const H = [0, 2, 3, 5][tier] / FPS;                    // the hit-stop: white for a beat
    const ground = bp.oy + (o.r + .5) * bp.c2 + bp.c2 * .2;
    const parts = sp && fb && (tier >= 2 || o.matter) ? shatterGeo(sp, fb, { seed, ground, B: tier === 3 ? 3 : 4, speed: tier === 3 ? 60 : 40, up: tier === 3 ? 90 : 70, ux: Math.cos(o.ang || 0), uy: Math.sin(o.ang || 0), cols: o.matter, rest: .6 }) : null;
    const spec = o.bleed === false ? null : { kind: 'blood', r: o.r, c: o.c, ang: o.ang || 0, tier, seed, turn: o.turn != null ? o.turn : ST.turn, id: -seed };
    const geo = spec ? bloodGeo(spec, ST.c2) : null;
    if (o.el) o.el.style.visibility = 'hidden';
    const dur = H + (parts ? 1.7 : .55) + (geo ? .25 : 0);
    return play({ k: o.k || 1, dur,
      frame(t, O) {
        if (sp && fb) {
          if (t < H) drawSprite(O, sp, fb, { white: '#fff6e0', mir: o.mir });
          else if (!parts) {
            // a routine fall: it sinks a square's tenth and blinks out
            const s = t - H, sink = Math.min(7, fr(s)) * 1.5;
            if (s < .32 && fr(s) % 4 < 2) drawSprite(O, sp, { ...fb, y: fb.y + sink, h: fb.h - sink * .5 }, { mir: o.mir, white: s < 1 / FPS ? '#fff6e0' : null });
          }
        }
        if (parts) drawShatter(O, parts, t - H);
        if (geo) {
          // the drops in the air (the board's canvas holds those on the stone)
          for (const d of geo.drops) {
            const s = t - H - d.delay;
            if (s < 0 || s >= d.tl) continue;
            const z = d.z0 + d.vz * s - G * s * s / 2, x = d.ox + d.dx * s + bp.ox, y = d.oy + d.dy * s - z + bp.oy;
            O.px(x, y, C(FRESH.fly)); if (d.size > 1) { O.px(x + 1, y, C(FRESH.fly)); O.px(x, y + 1, C(FRESH.deep)); }
          }
        }
        if (tier === 3 && t < 3 / FPS) O.fill(col('#fff6e0', [.55, .32, .14][fr(t)]));
        void ground;
      },
      stain: geo ? (Bd, t) => drawBlood(Bd, geo, t - H, FRESH) : null,
      end() { if (spec) { spec.id = 0; addStain(spec); } },
    });
  }
  // A trap goes off: a flash in its matter, a ring, a star, and the matter thrown over the board, where it stays.
  function trap(o) {
    const bp = boardPlace(), B = stainBoard();
    if (!bp || !B) return null;
    const M = o.cols || matterOf(o.floor), seed = (o.seed | 0) || 1 + Math.floor(Math.random() * 1e6);
    const big = { kind: 'matter', r: o.r, c: o.c, seed, n: 90, cols: M, min: 25, max: 140, big: .6, turn: ST.turn };
    const dust = { kind: 'matter', r: o.r, c: o.c, seed: seed + 1, n: 30, cols: M, min: 4, max: 28, turn: ST.turn };
    const g1 = grainGeo(big, ST.c2), g2 = grainGeo(dust, ST.c2);
    const x0 = bp.ox + (o.c + .5) * bp.c2, y0 = bp.oy + (o.r + .5) * bp.c2 + bp.c2 * .2;
    return play({ k: o.k || 1, dur: 1.2,
      frame(t, O) {
        drawGrains({ px() {}, W: 0, H: 0 }, g1, t, O, bp.ox, bp.oy);
        drawGrains({ px() {}, W: 0, H: 0 }, g2, t, O, bp.ox, bp.oy);
        if (t < .4) { const rad = 6 + t * 60, a = .75 * (1 - t / .4); for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) { const d = (x * x + y * y * 2.2) / (rad * rad); if (d < 1) O.px(x0 + x, y0 - 6 + y, C(d < .3 ? M[0] : M[1]), a * (1.1 - d)); } }
        if (t < 6 / FPS) { ring(O, x0, y0 - 4, 5 + fr(t) * 6, C(M[0]), .75 - fr(t) * .1); if (fr(t) < 2) star(O, x0, y0 - 6, 8 + fr(t) * 3, C('#fff6e0'), C(M[0])); }
      },
      stain: (Bd, t) => { drawGrains(Bd, g1, t); drawGrains(Bd, g2, t); },
      end() { addStain(big); addStain(dust); },
    });
  }
  // A trap defused, or anything of paper or stone that breaks without blood: it cracks (sparks of brass) and crumbles
  // into its matter, a little dust staying on the stone.
  function crumble(o) {
    const bp = boardPlace(), B = stainBoard();
    if (!bp || !B || !o.img) return null;
    const sp = pixelsOf(o.img), rect = o.img.getBoundingClientRect();
    if (!sp || !rect.width) return null;
    const fb = logical(rect), M = o.cols || matterOf(o.floor), seed = (o.seed | 0) || 1 + Math.floor(Math.random() * 1e6);
    const ground = bp.oy + (o.r + .5) * bp.c2 + bp.c2 * .2;
    const parts = shatterGeo(sp, fb, { seed, ground, B: 3, speed: 14, up: 22, push: 0, rest: .5, scatter: 6 });
    const dust = { kind: 'matter', r: o.r, c: o.c, seed: seed + 3, n: 26, cols: M, min: 4, max: 26, turn: ST.turn }, g = grainGeo(dust, ST.c2);
    const cx = fb.x + fb.w / 2, cy = fb.y + fb.h * .35;
    if (o.el) o.el.style.visibility = 'hidden';
    return play({ k: o.k || 1, dur: 1.4,
      frame(t, O) {
        for (let i = 0; i < 3; i++) { const k = fr(t) - i * 2; if (k >= 0 && k < 4) star(O, cx + [-6, 5, 0][i], cy - [0, 4, 9][i], [1, 2, 3, 1][k], C('#e3b236'), C('#fff6e0')); }
        drawShatter(O, parts, t - 2 / FPS);
        drawGrains({ px() {}, W: 0, H: 0 }, g, t - 2 / FPS, O, bp.ox, bp.oy);
      },
      stain: (Bd, t) => drawGrains(Bd, g, t - 2 / FPS),
      end() { addStain(dust); },
    });
  }
  // The blow: a star where two meet (x, y in CSS px on the page), tier 1..3.
  function blow(x, y, tier, k) {
    const n = [0, 6, 8, 10][clamp(tier || 1, 1, 3)];
    return play({ k: k || 1, dur: 6 / FPS, frame(t, O) { blowStar(O, x / 2, y / 2, fr(t), n); } });
  }
  // The whole window, white for a few frames (a master's fall).
  function flash(k, levels) {
    const L = levels || [.55, .32, .14];
    return play({ k: k || 1, dur: L.length / FPS, frame(t, O) { O.fill(col('#fff6e0', L[Math.min(L.length - 1, fr(t))])); } });
  }

  /* ---------- finds: each rarity arrives louder than the last ---------- */
  // common: dealt, a puff of dust. uncommon: a glint across its window, twinkles at its corners. rare: dealt face down,
  // light gathers, it turns over with a flash, brass rays behind it, motes rising. legendary: the room dims, a pillar of
  // light, the card comes down it face down and turns with a flash and a ring, two-tone rays, sparks that fall, the
  // screen shakes. The light passes behind the cards and the words, as behind a window.
  const RARS = ['common', 'uncommon', 'rare', 'legendary'];
  const STRIPE = { rare: ['#c89c48', '#f0d890'], legendary: ['#e8c66a', '#e0603c'] };
  const BACKS = new Map();
  // The back of a card: a dark plate, its rarity's pinstripe, a lattice and a medallion (lit: charged with light).
  function cardBack(w, h, rar, lit) {
    const key = w + 'x' + h + rar + lit;
    if (BACKS.has(key)) return BACKS.get(key);
    const [s1, s2] = STRIPE[rar], hot = lit ? '#fff3c8' : null, out = new Uint32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = Math.min(x, y, w - 1 - x, h - 1 - y);
      let c = '#1b1a20';
      if (e === 0) c = '#0b0a0e'; else if (e === 1) c = x === 1 || y === 1 ? '#383641' : '#16151b';
      else if (e === 3) c = hot || s1;
      else if (rar === 'legendary' && e === 5) c = lit ? s1 : s2;
      else if (e > 6 && ((x + y) % 8 === 0 || (x - y + 800) % 8 === 0)) c = '#26252d';
      const m = Math.abs(x - w / 2 + .5) + Math.abs(y - h / 2 + .5), R0 = Math.min(26, w * .3);
      if (e > 6 && m < R0) c = m > R0 - 2 ? (hot || s1) : m > R0 * .66 ? '#26252d' : m > R0 * .58 ? (rar === 'legendary' ? s2 : s1) : m > R0 * .24 ? '#2e2d36' : (lit ? '#fff3c8' : s1);
      out[y * w + x] = (x === 0 || x === w - 1) && (y === 0 || y === h - 1) ? 0 : C(c);
    }
    if (BACKS.size > 24) BACKS.clear();
    BACKS.set(key, out);
    return out;
  }
  const SHAKE = [[1, 0], [-1, 1], [1, -1], [-1, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [1, 0], [0, 0]];
  // A turned card's rays: n spokes turning by rot, Lr long, the near light brighter, never over what stands in front
  // (mask). In a function of its own, so the rest of the deal changing course never slows it.
  function rays(O, P, l, rot, n, Lr, L, mask, MW) {
    const per = 2 * Math.PI / n, RR = P.rr, AN = P.an, OB = O.buf, OW = O.W;
    const c1 = C(L ? '#e0603c' : '#f0d890'), c2 = C(L ? '#f0c860' : '#d8ac52');
    const ya = Math.max(0, Math.floor(l.cy - Lr)), xa = Math.max(0, Math.floor(l.cx - Lr)), yb = Math.min(O.H, l.cy + Lr), xb = Math.min(O.W, l.cx + Lr);
    for (let y = ya; y < yb; y++) {
      const row = P.row(y) - P.x0, mrow = y * MW, br = (y & 3) * 4;
      for (let x = xa; x < xb; x++) {
        const rr = RR[row + x];
        if (rr > Lr || mask[mrow + x]) continue;
        const sv = (AN[row + x] - rot) / per, fp = sv - Math.floor(sv), w = .2 * (1 - .55 * rr / Lr);
        if (fp > w && fp < 1 - w) continue;
        const edge = fp > w * .55 && fp < 1 - w * .55, a = (edge ? .3 : .6) * (1 - .6 * rr / Lr) + .1;
        if (!(a >= 1 || (a > 0 && a * 16 > BAYER[br + (x & 3)]))) continue;
        OB[y * OW + x] = L ? ((((Math.round(sv) % n) + n) % n) % 2 ? c1 : c2) : (rr < Lr * .45 ? c1 : c2);
      }
    }
    if (yb > ya && xb > xa) O.mark(xa, ya, Math.ceil(xb), Math.ceil(yb));
  }
  function deal(els, o = {}) {
    const cards = els.filter(el => el && el.isConnected).map((el, i) => ({ el, i, rar: RARS.slice().reverse().find(r => el.classList.contains('rc-' + r)) || 'common' }));
    if (!cards.length) return null;
    const r = rng(o.seed || 5), legend = cards.find(c => c.rar === 'legendary'), loud = legend || cards.find(c => c.rar === 'rare');
    let at = .3;
    for (const c of cards) {
      c.t0 = at; at += c.rar === 'legendary' ? .55 : c.rar === 'rare' ? .42 : .24;
      c.back = c.rar === 'rare' || c.rar === 'legendary';
      const L = c.rar === 'legendary';
      c.land = c.t0 + (L ? 7 : 4) / FPS;
      c.tf = c.back ? c.land + (L ? .6 : .45) : c.land;
      c.fdt = L ? 1 / 16 : 1 / FPS;
      c.tr = c.back ? c.tf + 4 * c.fdt : c.land;
    }
    const last = cards[cards.length - 1], dur = Math.max(...cards.map(c => c.tr + (c.rar === 'legendary' ? 2.2 : c.rar === 'rare' ? 1.8 : c.rar === 'uncommon' ? .8 : .5)));
    let mask = null, MW = 0;
    const shakeEl = o.shake || null;
    // Where each card is, and what stands in front of the light (the cards and the words), read once they have risen.
    function measure(O) {
      MW = O.W; mask = new Uint8Array(O.W * O.H);
      const fill = (b, v) => { for (let y = Math.max(0, Math.floor(b.y)); y < Math.min(O.H, b.y + b.h); y++) for (let x = Math.max(0, Math.floor(b.x)); x < Math.min(O.W, b.x + b.w); x++) mask[y * O.W + x] = v; };
      for (const c of cards) {
        const t0 = c.el.style.transform; c.el.style.transform = '';
        c.l = logical(c.el.getBoundingClientRect()); c.el.style.transform = t0;
        c.l.cx = c.l.x + c.l.w / 2; c.l.cy = c.l.y + c.l.h / 2;
        const a = c.el.querySelector('.art'); c.art = a ? logical(a.getBoundingClientRect()) : null;
        fill(c.l, 1);
        const w = Math.max(8, Math.round(c.l.w)), h = Math.max(8, Math.round(c.l.h));
        if (c.back) { c.bw = w; c.bh = h; }
        c.puff = Array.from({ length: 14 }, (_, i) => ({ side: i % 2 ? 1 : -1, vx: 14 + r() * 34, vy: -(6 + r() * 18), life: .2 + r() * .18, c: r() < .5 ? '#8a8372' : '#4a4652' }));
        c.gather = Array.from({ length: c.rar === 'legendary' ? 30 : 18 }, () => ({ a: r() * 6.28, d: 60 + r() * 80, dl: r() * .3, c: c.rar === 'legendary' ? (r() < .5 ? '#e0603c' : '#f0c860') : (r() < .6 ? '#d8ac52' : '#f0d890') }));
        const around = () => { const s = r(), l = c.l; return s < .3 ? [l.x - 2 - r() * 12, l.y + r() * l.h] : s < .6 ? [l.x + l.w + 2 + r() * 12, l.y + r() * l.h] : s < .8 ? [l.x + r() * l.w, l.y - 2 - r() * 10] : [l.x + r() * l.w, l.y + l.h + 1 + r() * 8]; };
        c.motes = c.rar === 'rare' ? Array.from({ length: 26 }, () => { const [x, y] = around(); return { x, y, v: 24 + r() * 34, ph: r() * 6.28, dl: r() * .7, life: .9 + r() * .7, c: r() < .65 ? '#d8ac52' : '#fff3c8' }; }) : [];
        c.sparks = c.rar === 'legendary' ? Array.from({ length: 90 }, () => {
          const l = c.l, s = r(); let x, y, nx, ny;
          if (s < .25) { x = l.x; y = l.y + r() * l.h; nx = -1; ny = 0; } else if (s < .5) { x = l.x + l.w; y = l.y + r() * l.h; nx = 1; ny = 0; } else if (s < .85) { x = l.x + r() * l.w; y = l.y; nx = 0; ny = -1; } else { x = l.x + r() * l.w; y = l.y + l.h; nx = 0; ny = 1; }
          const a = Math.atan2(ny, nx) + gauss(r) * .9, sp = 70 + r() * 200;
          return { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50, life: .6 + r() * .8, c: ['#fff3c8', '#f0c860', '#e0603c', '#f0c860'][Math.floor(r() * 4)] };
        }) : [];
      }
      for (const e of o.words || []) if (e.isConnected) fill(logical(e.getBoundingClientRect()), 2);
    }
    // Each pixel's distance and angle from a card's middle, for its rays: worked out a row at a time as the rays first
    // reach it (and the rows ahead while the card lies face down), then kept for the rest of the deal.
    function polar(c, Lmax, O) {
      if (c.P && c.P.W === O.W && c.P.H === O.H) return c.P;
      const l = c.l, y0 = Math.max(0, Math.floor(l.cy - Lmax)), y1 = Math.min(O.H, Math.ceil(l.cy + Lmax)), x0 = Math.max(0, Math.floor(l.cx - Lmax)), x1 = Math.min(O.W, Math.ceil(l.cx + Lmax));
      const w = Math.max(0, x1 - x0), h = Math.max(0, y1 - y0), rr = new Float64Array(w * h), an = new Float64Array(w * h), done = new Uint8Array(h);
      const P = c.P = { W: O.W, H: O.H, x0, rr, an, next: 0,
        row(y) {
          const j = y - y0;
          if (!done[j]) {
            done[j] = 1;
            for (let i = 0; i < w; i++) { const ddx = x0 + i + .5 - l.cx, ddy = y + .5 - l.cy; rr[j * w + i] = Math.hypot(ddx, ddy); an[j * w + i] = Math.atan2(ddy, ddx); }
          }
          return j * w;
        },
        ahead(n) { for (; n > 0 && P.next < h; P.next++) if (!done[P.next]) { P.row(y0 + P.next); n--; } },
      };
      return P;
    }
    const twk = l => [[l.x + 3, l.y + 3], [l.x + l.w - 4, l.y + l.h * .42], [l.x + 3, l.y + l.h - 4], [l.x + l.w * .62, l.y + 3]];
    const reset = () => { for (const c of cards) { c.el.style.visibility = ''; c.el.style.transform = ''; c.el.style.filter = ''; } if (shakeEl) shakeEl.style.transform = ''; };
    for (const c of cards) c.el.style.visibility = 'hidden';
    return play({ k: o.k || 1, dur,
      frame(t, O) {
        if (!cards.some(c => c.el.isConnected)) { reset(); return; }
        if (!mask) { if (t < .26) return; measure(O); }
        const behind = (x, y, top) => { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= O.W || y >= O.H) return true; if (top && x >= top.x0 && x < top.x0 + top.w && y >= top.y0 && y < top.y0 + top.h) return true; return mask[y * MW + x] > 0; };
        let sh = '';
        const shk = (t0, len, amp) => { const k = fr(t - t0); if (t >= t0 && k < len) { const [a, b] = SHAKE[k], m = Math.max(1, Math.round(amp * (1 - k / len) / 2)) * 2; sh = `translate(${a * m}px,${b * m}px)`; } };
        // The room dims for a legendary, the card cut out of the shade.
        if (legend && legend.l) {
          const T = legend, tdim = T.t0 - .3;
          let a = 0;
          if (t >= tdim) a = seq(t, tdim, [.25, .45, .6], 2 / FPS);
          if (t >= T.tr + .1) a = seq(t, T.tr + .1, [.5, .4, .3, .2, .1, 0], 4 / FPS);
          if (a) shade(O, 0, 0, O.W, O.H, col('#050408', a), 1, cover(T.l.x, T.l.y, T.l.w, T.l.h));
        }
        for (const c of cards) {
          const el = c.el, l = c.l, L = c.rar === 'legendary';
          if (t < c.t0) { sty(el, 'visibility', 'hidden'); continue; }
          sty(el, 'visibility', '');
          const dy = L ? seq(t, c.t0, [-96, -70, -48, -30, -16, -6, -2, 0]) : seq(t, c.t0, [28, 16, 8, 2, 0]);
          let sx = 1, face = true;
          if (c.back) {
            const k = Math.floor((t - c.tf) / c.fdt + 1e-6);
            face = k >= 4;
            if (k >= 0 && k < 7) sx = [.75, .45, .2, .06, .2, .5, .8][k];
          }
          sty(el, 'transform', dy || sx !== 1 ? `translateY(${dy}px) scaleX(${sx})` : '');
          const cw = l.w * sx, cx0 = l.cx - cw / 2, cy0 = l.y + dy / 2, top = { x0: cx0, y0: cy0, w: cw, h: l.h };
          // The pillar: falls to the card's place and holds while it is face down.
          if (L) {
            const tp = c.t0 - .15;
            if (t >= tp) {
              const bot = (l.y + l.h + 6) * Math.min(1, (t - tp) / .12 + .01), I = t < c.tr ? 1 : seq(t, c.tr, [.8, .6, .45, .3, .15, 0], 2 / FPS), pw = l.w * .62;
              if (I) for (let y = 0; y < bot; y++) for (let x = Math.floor(l.cx - pw / 2); x < l.cx + pw / 2; x++) {
                if (behind(x, y, top)) continue;
                const d = Math.abs(x + .5 - l.cx) / (pw / 2);
                O.px(x, y, C(d < .4 ? '#fff3c8' : d < .75 ? '#f0c860' : '#e0603c'), (d < .4 ? .5 : d < .75 ? .38 : .2) * I);
              }
            }
          }
          // Face down: the back, over the card; charged with light in beats before it turns.
          if (c.back && !face) {
            polar(c, L ? 230 : 140, O).ahead(L ? 12 : 8);
            const charge = t >= c.land + .1 && fr(t - c.land) % (L ? 3 : 4) < (L ? 1 : 2), B = cardBack(c.bw, c.bh, c.rar, charge);
            const w = Math.max(1, Math.round(c.bw * sx)), x0 = Math.round(l.cx - w / 2), y0 = Math.round(cy0);
            for (let y = 0; y < c.bh; y++) for (let x = 0; x < w; x++) { const v = B[y * c.bw + Math.min(c.bw - 1, Math.floor(x / sx))]; if (v) O.px(x0 + x, y0 + y, v); }
            // light gathers to it
            if (t >= c.land && t < c.tf + .05) for (const m of c.gather) {
              const p = (t - c.land - m.dl) / .4; if (p < 0 || p >= 1) continue;
              const d = m.d * (1 - p * p), x = l.cx + Math.cos(m.a) * (l.w / 2 + d), y = l.cy + Math.sin(m.a) * (l.h / 2 + d) + dy / 2;
              O.rect(x, y, 2, 2, C(m.c)); O.px(x + Math.cos(m.a) * 3, y + Math.sin(m.a) * 3, C(m.c), .5);
            }
          }
          // Turned over: the flash on its face, the rays behind it, a legendary's ring.
          if (c.back && face) {
            const fl = seq(t, c.tr, [1, .75, .5, .25, 0]);
            if (fl) O.rect(l.x, l.y, l.w, l.h, C('#fff6e0'), fl);
            const s = t - c.tr, n = L ? 16 : 12, hold = L ? 1.5 : 1.1, Lmax = L ? 230 : 140;
            const Lr = s < hold ? Lmax * Math.min(1, (fr(s) + 1) / 4) : Lmax * Math.max(0, 1 - (s - hold) / .35);
            if (Lr > 2) rays(O, polar(c, Lmax, O), l, Math.floor(s * 8) * (Math.PI / n / 3), n, Lr, L, mask, MW);
            if (L && s < .5) { const rad = 14 + s * 640, a = Math.max(.25, 1 - s * 2); for (let i = 0; i < 480; i++) { const ang = i / 480 * 6.283; for (const dr of [0, 1]) { const x = l.cx + Math.cos(ang) * (rad + dr), y = l.cy + Math.sin(ang) * (rad + dr) * .8; if (!behind(x, y)) O.px(x, y, C('#fff3c8'), a); } } }
            for (const m of c.motes) { const q = s - m.dl; if (q < 0 || q > m.life || (q > m.life - .2 && fr(q) % 2)) continue; const x = m.x + Math.round(Math.sin(q * 6 + m.ph)), y = m.y - m.v * q; if (!behind(x, y)) { O.px(x, y, C(m.c)); O.px(x, y + 1, C(m.c), .5); } }
            for (const p of c.sparks) {
              if (s < 0 || s > p.life || (s > p.life - .2 && fr(s) % 2)) continue;
              const pos = u => [p.x + p.vx * u, p.y + p.vy * u + 170 * u * u], [x, y] = pos(s), [x0, y0] = pos(Math.max(0, s - 1 / 40));
              O.line(x0, y0, x, y, C(p.c), .5); O.px(x, y, C(p.c)); if (s < .15) O.px(x + 1, y, C(p.c));
            }
            if (!L) for (let j = 0; j < 4; j++) { const q = s - (1.0 + j * .25), k = Math.floor(q * 14); if (q >= 0 && k < 5) { const [x, y] = twk(l)[j]; star(O, x, y, [1, 2, 3, 2, 1][k], C('#d8ac52'), C('#fff3c8')); } }
            if (L) for (const st of [1.0]) { const q = s - st; if (q >= 0 && q < .42) { const cc = -10 + (l.w + l.h * .5 + 20) * (fr(q) / 10); for (let y = Math.ceil(l.y); y < l.y + l.h; y++) for (let x = Math.ceil(l.x); x < l.x + l.w; x++) { const v = (x - l.x) + (y - l.y) * .5 - cc; if (Math.abs(v) < 2.5) O.px(x, y, C('#fff3c8'), .35); else if (Math.abs(v) < 4) O.px(x, y, C('#f0c860'), .15); } } }
            if (L && s < 3 / FPS) O.fill(col('#fff6e0', [.5, .28, .1][fr(s)]));
          }
          // Each lands with a puff of dust.
          const ps = t - c.land;
          if (ps >= 0 && ps < .42) for (const p of c.puff) { if (ps > p.life) continue; const x = (p.side < 0 ? l.x : l.x + l.w) + p.side * p.vx * ps, y = l.y + l.h - 1 + p.vy * ps; O.rect(x, y, 2, 2, C(p.c)); }
          // An uncommon: a glint across its window and twinkles at its corners.
          if (c.rar === 'uncommon') {
            const a = c.art || l, gs = t - (c.land + .05);
            if (gs >= 0 && gs < .4) {
              const cc = -8 + (a.w + a.h * .6 + 16) * (fr(gs) / Math.round(.4 * FPS));
              for (let y = Math.ceil(a.y + 1); y < a.y + a.h - 1; y++) for (let x = Math.ceil(a.x + 1); x < a.x + a.w - 1; x++) { const v = (x - a.x) + (y - a.y) * .6 - cc; if (Math.abs(v) < 2) O.px(x, y, C('#f4f6f2'), .6); else if (Math.abs(v) < 4) O.px(x, y, C('#9fd4e2'), .3); }
            }
            twk(l).slice(0, 3).forEach(([x, y], j) => { const q = t - (c.land + .08 + j * .09), k = Math.floor(q * 14); if (q >= 0 && k < 5) star(O, x, y, [1, 2, 3, 2, 1][k] + 1, C('#9fd4e2'), C('#f4f6f2')); });
          }
          if (c === loud) { if (L) { shk(c.land, 4, 2); shk(c.tr, 10, 4); } else if (c.back) shk(c.tr, 4, 2); }
        }
        if (shakeEl) sty(shakeEl, 'transform', sh);
        void last;
      },
      end: reset,
    });
  }

  /* ---------- the meters: sanity chips off its tube, silver rolls into the purse ---------- */
  // o: { kind: 'sanity' | 'silver', d (the change), at (the tube's fill or the purse's icon: an element), from (where
  // silver comes from: an element, else below the purse), glass (the tube's colour) }. Sanity lost: chips of glass break
  // from the fill's end and fall, and a crack runs across the tube; sanity gained: motes rise into it. Silver gained:
  // coins arc into the purse, each with a glint as it lands; silver spent: coins drop out of it.
  function coin(O, x, y, k) {
    const c = [C('#0b0a0e'), C('#8a90a0'), C('#d8dce6'), C('#ffffff')];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const d = i * i + j * j; if (d > 5) continue; O.px(x + i, y + j, d > 3 ? c[0] : i + j < -1 ? c[2] : i + j > 1 ? c[1] : c[2]); }
    if (k % 6 < 2) O.px(x - 1, y - 1, c[3]);
  }
  function meter(o) {
    if (!o.at || !o.at.isConnected || !o.d) return null;
    const a = logical(o.at.getBoundingClientRect()), r = rng(o.seed || 3), n = Math.min(18, 4 + Math.abs(o.d) * 2);
    if (o.kind === 'sanity') {
      const x0 = a.x + a.w, y0 = a.y + a.h / 2, glass = o.glass || '#a04fae';
      if (o.d < 0) {
        const chips = Array.from({ length: n }, () => ({ vx: (r() - .3) * 70, vy: -30 - r() * 60, s: r() < .35 ? 3 : 2, c: r() < .5 ? glass : r() < .6 ? '#fff3e0' : '#5a4a6a', life: .55 + r() * .35 }));
        return play({ k: o.k || 1, dur: 1, frame(t, O) {
          if (t < 6 / FPS) { const h = Math.max(4, Math.round(a.h)); for (let j = -2; j <= h + 1; j++) { const xx = x0 + [0, -1, 0, 1, 1, 0, -1, -1][(j + 8) % 8]; O.px(xx, a.y + j, C('#07060b')); O.px(xx + 1, a.y + j, C('#fff3e0'), .5); } }
          if (t < 2 / FPS) O.rect(a.x, a.y, a.w, a.h, C('#fff3e0'), .5);
          for (const p of chips) { if (t > p.life || (t > p.life - .2 && fr(t) % 2)) continue; O.rect(x0 + p.vx * t, y0 + p.vy * t + 260 * t * t, p.s, p.s, C(p.c)); }
        } });
      }
      const motes = Array.from({ length: n }, () => ({ x: x0 - 4 - r() * 30, y: y0 + 10 + r() * 20, dl: r() * .35, c: r() < .5 ? '#e0a0e8' : '#fff3e0' }));
      return play({ k: o.k || 1, dur: 1, frame(t, O) {
        for (const m of motes) { const q = t - m.dl; if (q < 0 || q > .5) continue; const p = q / .5; O.rect(lerp(m.x, x0 - 2, p), lerp(m.y, y0, p), 2, 2, C(m.c)); }
        const q = t - .5; if (q >= 0 && q < 5 / FPS) star(O, x0, y0, [2, 3, 4, 3, 2][fr(q)], C('#e0a0e8'), C('#fff3e0'));
      } });
    }
    // silver
    const ix = a.x + a.w / 2, iy = a.y + a.h / 2;
    if (o.d > 0) {
      const f = o.from && o.from.isConnected ? logical(o.from.getBoundingClientRect()) : { x: ix - 30, y: iy + 90, w: 60, h: 10 };
      const coins = Array.from({ length: Math.min(12, 3 + Math.ceil(o.d / 6)) }, (_, i) => ({ x: f.x + r() * f.w, y: f.y + r() * f.h, dl: i * .07, up: 30 + r() * 40 }));
      const last = coins[coins.length - 1].dl + .45;
      return play({ k: o.k || 1, dur: last + .3, frame(t, O) {
        for (const c of coins) {
          const q = t - c.dl; if (q < 0) continue;
          const p = q / .45;
          if (p < 1) coin(O, lerp(c.x, ix, p), lerp(c.y, iy, p) - Math.sin(p * Math.PI) * c.up, fr(t));
          else if (q < .45 + 4 / FPS) star(O, ix + 3, iy - 3, [3, 4, 3, 2][fr(q - .45)], C('#d8dce6'), C('#ffffff'));
        }
      } });
    }
    const coins = Array.from({ length: Math.min(10, 2 + Math.ceil(-o.d / 6)) }, (_, i) => ({ vx: (r() - .5) * 50, vy: -20 - r() * 30, dl: i * .06 }));
    return play({ k: o.k || 1, dur: 1.1, frame(t, O) {
      for (const c of coins) { const q = t - c.dl; if (q < 0 || q > .8 || (q > .6 && fr(q) % 2)) continue; coin(O, ix + c.vx * q, iy + c.vy * q + 240 * q * q, fr(t)); }
    } });
  }

  /* ---------- a power's reveal: the piece develops out of violet ---------- */
  // Unlike an attack's white flash: its silhouette in violet, thinning in dithered steps until the piece stands there,
  // a violet ring spreading from its feet and motes rising. o: { img, el, k }.
  function develop(o) {
    const sp = o.img && pixelsOf(o.img), rect = o.img && o.img.getBoundingClientRect();
    if (!sp || !rect || !rect.width) return null;
    const fb = logical(rect), r = rng(o.seed || 9), cx = fb.x + fb.w / 2, foot = fb.y + fb.h * .92;
    const motes = Array.from({ length: 14 }, () => ({ x: fb.x + r() * fb.w, y: fb.y + fb.h * (.4 + r() * .6), v: 18 + r() * 26, dl: r() * .4, c: r() < .5 ? '#e8c8f0' : '#c48ad4' }));
    return play({ k: o.k || 1, dur: 1.1,
      frame(t, O) {
        const dev = Math.min(1, fr(t) / 12);
        if (dev < 1) drawSprite(O, sp, fb, { white: dev < .2 ? '#e8c8f0' : '#c48ad4', a: 1 - dev });
        for (let i = 0; i < 2; i++) { const q = t - i * .18; if (q >= 0 && q < .5) ring({ px: (x, y, c, a) => O.px(x, y, c, a) }, cx, foot, 4 + q * 60, C('#c48ad4'), .8 - q * 1.4, .4); }
        for (const m of motes) { const q = t - m.dl; if (q < 0 || q > .6 || (q > .45 && fr(q) % 2)) continue; O.px(m.x, m.y - m.v * q, C(m.c)); }
      } });
  }

  /* ---------- a relic fires: its light runs from the bar above to the piece it acted for ---------- */
  // o: { from (the relic's button), img (the piece's sprite on the board; none: only the button flares), k }.
  // Twice the prototype's weight: a light three pixels across with a brass tail, a two-pixel rim round the piece.
  function halo(sp, fb, n) {
    const w = Math.round(fb.w), h = Math.round(fb.h), out = [];
    const at = (i, j) => { if (i < 0 || j < 0 || i >= w || j >= h) return false; const sx = Math.floor(i * sp.w / w), sy = Math.floor(j * sp.h / h); return sp.d[(sy * sp.w + sx) * 4 + 3] > 128; };
    for (let j = -n; j < h + n; j++) for (let i = -n; i < w + n; i++) {
      if (at(i, j)) continue;
      let d = 99;
      for (let b = -n; b <= n && d > 1; b++) for (let a = -n; a <= n; a++) if (at(i + a, j + b)) d = Math.min(d, Math.max(Math.abs(a), Math.abs(b)));
      if (d <= n) out.push([Math.round(fb.x) + i, Math.round(fb.y) + j, d]);
    }
    return out;
  }
  function beam(o) {
    const br = o.from && o.from.getBoundingClientRect();
    if (!br || !br.width) return null;
    const ic = { x: (br.left + br.width / 2) / 2, y: (br.top + br.height / 2) / 2 }, rr0 = Math.max(br.width, br.height) / 4 + 3;
    const rect = o.img && o.img.getBoundingClientRect(), sp = rect && rect.width ? pixelsOf(o.img) : null;
    const fb = sp ? logical(rect) : null, edge = sp ? halo(sp, fb, 2) : null;
    const to = fb ? { x: fb.x + fb.w / 2, y: fb.y + fb.h * .35 } : null;
    return play({ k: o.k || 1, dur: to ? 1.15 : .4,
      frame(t, O) {
        if (t < 8 / FPS) { const rr = rr0 + fr(t) * 3; for (let i = 0; i < 16; i++) { const a = i * .3927; O.rect(ic.x + Math.cos(a) * rr - 1, ic.y + Math.sin(a) * rr - 1, 3, 3, C(i % 2 ? '#d8ac52' : '#fff3c8'), 1 - fr(t) * .1); } }
        if (!to) return;
        const p = (t - .08) / .4;
        if (p >= 0 && p < 1.2) for (let i = 0; i < 30; i++) {
          const q = Math.min(1, p) - i * .012;
          if (q < 0) break;
          const x = lerp(ic.x, to.x, q), y = lerp(ic.y, to.y, q);
          if (i < 2) O.rect(x - 2, y - 2, 5, 5, C('#fff3c8')); else O.rect(x - 1, y - 1, 3, 3, C('#d8ac52'), .95 - i * .03);
          if (i % 7 === 3) O.rect(x + 4, y - 3, 2, 2, C('#f0d890'));
        }
        const s = t - .48;
        if (s >= 0 && s < 4 / FPS) star(O, to.x, to.y, 7 + fr(s) * 2, C('#fff3c8'), C('#d8ac52'));
        if (edge && s >= 0 && s < .62 && !(s > .46 && fr(s) % 2)) for (const [x, y, d] of edge) O.px(x, y, C(d === 1 ? (fr(s) % 4 < 2 ? '#fff3c8' : '#f0d890') : '#d8ac52'));
      } });
  }
  // An ability fires on a square: brackets at its corners blinking in its side's colour, and a line to the square
  // that set it off (a friend beside it, say). o: { el (the square), from (another square, or none), side, k }.
  function brackets(o) {
    const r = o.el && o.el.getBoundingClientRect();
    if (!r || !r.width) return null;
    const b = logical(r), w = Math.round(b.w), x0 = Math.round(b.x) + 1, y0 = Math.round(b.y) + 1, arm = Math.max(6, Math.round(w / 5));
    const c1 = C(o.side === 'enemy' ? '#e65a60' : '#e3b236'), c2 = C(o.side === 'enemy' ? '#8e1528' : '#8a5a10');
    const f = o.from && o.from.getBoundingClientRect(), fc = f && f.width ? { x: (f.left + f.width / 2) / 2, y: (f.top + f.height / 2) / 2 } : null;
    const tc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    return play({ k: o.k || 1, dur: .85,
      frame(t, O) {
        const k = fr(t), sh = k < 3 ? 3 - k : 0;   // they close in on the square, then blink
        if (k < 3 || k % 6 < 4) for (const [x, y, dx, dy] of [[x0 - sh, y0 - sh, 1, 1], [x0 + w - 3 + sh, y0 - sh, -1, 1], [x0 - sh, y0 + w - 3 + sh, 1, -1], [x0 + w - 3 + sh, y0 + w - 3 + sh, -1, -1]]) {
          for (let i = 0; i < arm; i++) { O.rect(x + dx * i, y, 2, 2, c1); O.rect(x, y + dy * i, 2, 2, c1); O.px(x + dx * i + (dy > 0 ? 0 : 1), y + dy * 2, c2, .6); }
        }
        if (fc && t < .6) { const n = Math.min(1, t / .2), d = Math.hypot(tc.x - fc.x, tc.y - fc.y), m = Math.floor(d * n / 4); for (let i = 0; i <= m; i++) { const q = i * 4 / d; O.rect(lerp(fc.x, tc.x, q) - 1, lerp(fc.y, tc.y, q) - 1, 2, 2, c1); } }
      } });
  }
  // A long move leaves a trail: the runner's ghost on each square it crossed, fading behind it. o: { img (at its
  // landing), path [[dx, dy] in squares back from the landing, nearest first], c2 (a square in CSS px), dur (the
  // slide's ms), k }.
  function trail(o) {
    const rect = o.img && o.img.getBoundingClientRect(), sp = rect && rect.width ? pixelsOf(o.img) : null;
    if (!sp || !o.path || !o.path.length) return null;
    const fb = logical(rect), q = o.c2 / 2, n = o.path.length, sl = (o.dur || 100) / 1000;
    return play({ k: 1, dur: sl + .42,
      frame(t, O) {
        o.path.forEach(([dx, dy], i) => {
          const at = sl * (1 - (i + 1) / (n + 1)), s = t - at, a = [.62, .42, .26, .16, .1][Math.min(4, i)] * (1 - Math.max(0, s) / .42);
          if (s < 0 || a <= .05) return;
          drawSprite(O, sp, { ...fb, x: fb.x + dx * q, y: fb.y + dy * q }, { white: i ? '#c8bfae' : '#f2eee4', a });
          for (let j = 0; j < 3; j++) O.rect(fb.x + fb.w * (.2 + j * .3) + dx * q * .5, fb.y + fb.h * .92 + dy * q * .5, 2, 1, C('#8a8478'), a);
        });
      } });
  }

  /* ---------- a master wakes; a lost fight ---------- */
  // The board dims round its square, violet rings spread from it, its figure rises out of the floor shaking off the
  // floor's matter. o: { board, el (its square), img (its sprite), floor, k }.
  // A master is no piece on the board: with no square given, it rises two squares wide in the board's middle and
  // blinks out as its banner comes.
  function wake(o) {
    const br = o.board && o.board.getBoundingClientRect(), cr = o.el && o.el.getBoundingClientRect();
    if (!br || !br.width) return null;
    const B = logical(br), c2 = B.w / 7, M = matterOf(o.floor), r = rng(21);
    const Q = cr && cr.width ? logical(cr) : { x: B.x + B.w / 2 - c2, y: B.y + B.h / 2 - c2 * 1.3, w: c2 * 2, h: c2 * 2 };
    const sp = o.img && pixelsOf(o.img), fr0 = o.img && o.img.getBoundingClientRect();
    const fb = !sp ? null : o.el ? (fr0.width ? logical(fr0) : null) : { x: Q.x, y: Q.y, w: Q.w, h: Q.w * sp.h / sp.w };
    const cx = Q.x + Q.w / 2, cy = Q.y + Q.h * .9, dur = o.dur || 2.1, out = dur - .45;
    const rubble = Array.from({ length: 48 }, () => ({ a: -Math.PI * r(), v: 30 + r() * 80, c: M[Math.floor(r() * M.length)], dl: r() * .3, sz: r() < .3 ? 3 : 2 }));
    if (o.el && o.img) o.img.style.visibility = 'hidden';
    return play({ k: o.k || 1, dur,
      frame(t, O) {
        if (t > out && !o.el && (fr(t) % 2 || t > out + .2)) return;   // the figure blinks out as its banner comes
        const dim = t < out ? seq(t, 0, [.2, .35, .5, .58], 2 / FPS) : seq(t, out, [.45, .3, .15, 0], 2 / FPS);
        if (dim) shade(O, Math.round(B.x), Math.round(B.y), Math.ceil(B.x + B.w), Math.ceil(B.y + B.h), C('#050408'), dim, { x0: Math.ceil(Q.x), y0: Math.ceil(Q.y - Q.h * .4), x1: Math.ceil(Q.x + Q.w), y1: Math.ceil(Q.y + Q.h) });
        for (let i = 0; i < 4; i++) { const s = t - .15 - i * .22; if (s >= 0 && s < .8) { ring(O, cx, cy, 6 + s * 150, C(i % 2 ? '#e8c8f0' : '#c48ad4'), .85 - s, .55); ring(O, cx, cy + 1, 6 + s * 150, C('#5a2a6a'), .6 - s, .55); } }
        const rise = t < .35 ? 1 : seq(t, .35, [.92, .82, .7, .58, .46, .34, .24, .15, .08, .03, 0], 1 / 16);
        if (fb && t >= .35) {
          const cut = Math.round(fb.h * rise);
          drawSprite({ px: (x, y, c, a) => { if (y < fb.y + fb.h) O.px(x, y, c, a); } }, sp, { ...fb, y: fb.y + cut }, { white: t < .45 ? '#e8c8f0' : null });
          for (const g of rubble) { const s = t - .35 - g.dl; if (s < 0 || s > .7) continue; O.rect(cx + Math.cos(g.a) * g.v * s * 1.4, cy + Math.sin(g.a) * g.v * s + 160 * s * s, g.sz, g.sz, C(g.c)); }
        }
      },
      end() { if (o.el && o.img) o.img.style.visibility = ''; } });
  }
  // A lost fight: the window goes dark from its edges in round the end of the fight (keep: the card that says so,
  // never darkened), holds, and lifts in steps. o: { board, keep, k }.
  function defeat(o) {
    const O0 = overlay(), W = O0.W, H = O0.H, kr = o.keep && o.keep.getBoundingClientRect();
    const K = kr && kr.width ? { x0: kr.left / 2, y0: kr.top / 2, x1: kr.right / 2, y1: kr.bottom / 2 } : null;
    const hk = K && { x0: Math.ceil(K.x0), y0: Math.ceil(K.y0), x1: Math.ceil(K.x1), y1: Math.ceil(K.y1) };
    return play({ k: o.k || 1, dur: 2.3,
      frame(t, O) {
        const p = t < 1.9 ? Math.floor(clamp(t / 1.1, 0, 1) * 12) / 12 : Math.max(0, 1 - Math.ceil((t - 1.9) / .1) / 4);
        if (!p) return;
        // The dark at a distance m from the nearest edge, as a level; then each row in runs of one level.
        const c = C('#050408'), half = Math.min(W, H) / 2, M = Math.ceil(half) + 1, lv = new Uint8Array(M + 1);
        for (let m = 0; m <= M; m++) lv[m] = lvl(clamp(p * 1.6 - m / half * 1.2, 0, .72));
        const at = (x, my) => lv[Math.min(M, x, W - 1 - x, my)];
        for (let y = 0; y < H; y++) {
          const my = Math.min(y, H - 1 - y), hole = hk && y >= hk.y0 && y < hk.y1;
          for (let x = 0; x < W;) {
            const l = at(x, my);
            let x2 = x + 1;
            if (Math.min(x, W - 1 - x) >= my) x2 = Math.max(x2, W - my);   // the middle of the row: one distance
            while (x2 < W && at(x2, my) === l) x2++;
            if (l) { if (hole) { O.spanL(y, x, Math.min(x2, hk.x0), c, l); O.spanL(y, Math.max(x, hk.x1), x2, c, l); } else O.spanL(y, x, x2, c, l); }
            x = x2;
          }
        }
      },
      end() { if (o.board) o.board.classList.add('lost'); } });
  }

  /* ---------- away from the board ---------- */
  // The map's walk: the floor's matter kicked up at the head of the way being inked, and rings at the room reached.
  // o: { pts [[x, y] CSS px in order], dur (s), to (the room), floor, k }.
  function walk(o) {
    if (!o.pts || !o.pts.length) return null;
    const M = matterOf(o.floor), r = rng(7), dur = o.dur || .3, tr = o.to && o.to.getBoundingClientRect();
    const end = tr && tr.width ? { x: (tr.left + tr.width / 2) / 2, y: (tr.top + tr.height / 2) / 2, rr: Math.max(tr.width, tr.height) / 4 + 2 } : null;
    const flecks = Array.from({ length: 80 }, (_, i) => ({ at: i / 80, dx: gauss(r) * 7, dy: gauss(r) * 5 - 2, c: M[Math.floor(r() * M.length)], v: 10 + r() * 16, sz: r() < .3 ? 3 : 2 }));
    // The room is entered as the way reaches it, so all of it happens on the way: the rings close on the room as the
    // ink nears it.
    return play({ k: 1, dur: dur + 2 / FPS,
      frame(t, O) {
        const p = Math.min(1, t / dur), n = o.pts.length;
        for (const f of flecks) {
          if (f.at > p) continue;
          const s = t - f.at * dur, [x, y] = o.pts[Math.min(n - 1, Math.floor(f.at * (n - 1)))];
          O.rect(x / 2 + f.dx, y / 2 + f.dy - f.v * s + 40 * s * s, f.sz, f.sz, C(f.c), 1 - s / dur);
        }
        if (end) for (let i = 0; i < 2; i++) { const q = (t / dur - .45 - i * .15) / .4; if (q >= 0 && q < 1) ring(O, end.x, end.y, end.rr + (1 - q) * 18, C(i ? M[0] : '#f2eee4'), .9, 1); }
      } });
  }
  // The descent: the old floor's matter falls over the window in columns, then falls away below to show the new floor.
  // The title is the caller's. o: { from (floor), to (floor), k, hold (s the window stays covered) }.
  function descent(o) {
    const O0 = overlay(), W = O0.W, H = O0.H, M = matterOf(o.from), cw = 12, cols = Math.ceil(W / cw), hold = o.hold || .9;
    const delay = Array.from({ length: cols }, (_, i) => hash(i, 3, 7) * .28), speed = H * 2.6;
    // Masonry in the floor's matter: courses eight pixels high, blocks sixteen long and offset a half on every other
    // course, lit on their top and left edges, a few grains in each.
    const tex = (x, y) => {
      const by = Math.floor(y / 8), sx = x + (by & 1) * 8, bx = Math.floor(sx / 16), lx = sx & 15, ly = ((y % 8) + 8) % 8;
      if (lx === 0 || ly === 0) return C('#0b0a0e');
      if (lx === 1 || ly === 1) return C(M[0]);
      if (lx === 15 || ly === 7) return C('#1a1410');
      const h = hash(bx, by, 5), g = hash(x, y, 9);
      return C(g < .06 ? M[0] : g > .94 ? '#1a1410' : h < .5 ? M[1] : M[2] || M[1]);
    };
    // The masonry is worked out a row at a time as the columns first need it (rows -H..-1 above a column's foot), and
    // kept: a frame copies it.
    const TX = new Uint32Array(W * H), done = new Uint8Array(H), dark = C('#0b0a0e');
    const texRow = v => { const n = v + H; if (!done[n]) { done[n] = 1; for (let x = 0; x < W; x++) TX[n * W + x] = tex(x, v); } return n * W; };
    return play({ k: o.k || 1, dur: .5 + hold + .6,
      frame(t, O) {
        const b = O.buf, OW = O.W;
        for (let i = 0; i < cols; i++) {
          const fall = clamp((t - delay[i]) * speed, 0, H), leave = clamp((t - .3 - hold - delay[i]) * speed, 0, H);
          const top = Math.floor(leave / 4) * 4, bot = Math.floor(fall / 4) * 4, x0 = i * cw, x1 = Math.min((i + 1) * cw, W, OW);
          if (bot > top && x1 > x0) {
            for (let y = top; y < bot && y < O.H; y++) {
              const row = y * OW;
              if (y >= bot - 2 && bot < H) b.fill(dark, row + x0, row + x1);
              else { const src = texRow(y - bot); for (let x = x0; x < x1; x++) b[row + x] = TX[src + x]; }
            }
            O.mark(x0, top, x1, bot);
          }
          if (bot > 0 && bot < H) for (let k = 0; k < 3; k++) O.rect(i * cw + 2 + k * 4, bot + 4 + ((k * 5 + fr(t)) % 9), 2, 2, C(M[k % M.length]));
          if (top > 0 && top < H) for (let k = 0; k < 3; k++) O.rect(i * cw + 2 + k * 4, top - 8 - ((k * 3 + fr(t)) % 7), 2, 2, C(M[(k + 1) % M.length]));
        }
      } });
  }
  // Where an outcome is written (the line under a screen's title), in logical px; else the window's middle.
  function spotOf(el) {
    const r = el && el.getBoundingClientRect && el.getBoundingClientRect();
    if (r && r.width) return { x: (r.left + r.width / 2) / 2, y: (r.top + r.height / 2) / 2, w: r.width / 2, h: r.height / 2 };
    const O = overlay();
    return { x: O.W / 2, y: O.H / 3, w: 120, h: 12 };
  }
  // A promotion: two chevrons rise over the line that says so, stars burst at its ends.
  function promote(o) {
    const S = spotOf(o.el);
    return play({ k: o.k || 1, dur: 1.2,
      frame(t, O) {
        const up = Math.min(20, t * 34);
        if (t < 1 && !(t > .8 && fr(t) % 2)) for (let i = 0; i < 2; i++) { const x = S.x, y = S.y - S.h / 2 - 10 - up + i * 7; for (let j = 0; j < 9; j++) for (const sd of [-1, 1]) { O.rect(x + sd * j * 2, y + j, 2, 2, C('#3a2a06')); O.rect(x + sd * j * 2, y + j - 2, 2, 2, C('#e3b236')); O.rect(x + sd * j * 2, y + j - 4, 2, 2, C('#f6dc8a')); } }
        const k = fr(t);
        if (k >= 2 && k < 9) for (let i = 0; i < 4; i++) star(O, S.x + [-1, 1, -1, 1][i] * (S.w / 2 + 8 + i * 2), S.y + [-6, -4, 6, 4][i], [1, 2, 4, 3, 4, 2, 1][k - 2], C('#e3b236'), C('#fff6e0'));
      } });
  }
  // A mutation takes: veins grow out from the line that says so and sink back, a ripple of flesh across it.
  function mutate(o) {
    const S = spotOf(o.el), r = rng(o.seed || 23), veins = [];
    for (let v = 0; v < 10; v++) {
      let x = S.x + (r() - .5) * S.w, y = S.y + (r() < .5 ? -1 : 1) * S.h / 2, dy = y < S.y ? -1 : 1; const pts = [];
      for (let i = 0; i < 30; i++) { pts.push([Math.round(x), Math.round(y)]); x += gauss(r) * 1.6; y += dy * (.8 + r() * .7); }
      veins.push({ pts, at: v * .04 });
    }
    return play({ k: o.k || 1, dur: 1.9,
      frame(t, O) {
        for (const v of veins) {
          const n = t < v.at ? 0 : Math.floor(Math.min(v.pts.length, (t - v.at) * 50) * clamp(1 - (t - 1.2) / .5, 0, 1));
          for (let i = 0; i < n; i++) { const [x, y] = v.pts[i]; O.rect(x, y, 2, 2, C(i > n - 3 ? '#eab0a8' : '#b45a6a')); O.px(x + 2, y, C('#6a2a3a'), .7); }
        }
        const s = t - .3;
        if (s >= 0 && s < .5) ring(O, S.x, S.y, S.w / 2 + s * 70, C('#b45a6a'), .8 - s * 1.5, .4);
        if (o.el && s >= 0 && s < 8 / FPS) sty(o.el, 'transform', `translate(${[3, -3, 2, -2, 1, -1, 1, 0][fr(s)]}px,0)`);
        else if (o.el) sty(o.el, 'transform', '');
      },
      end() { if (o.el) o.el.style.transform = ''; } });
  }
  // A rite is read: its sigil drawn stroke by stroke in violet ink, a flare, a ring. o: { el, seed, k }.
  function sigil(o) {
    const S = spotOf(o.el), cx = S.x, cy = Math.max(44, S.y - S.h / 2 - 46), r = rng(o.seed || 5), strokes = [];
    const circ = (rad, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]; });
    strokes.push(circ(30, -Math.PI / 2, Math.PI * 1.5, 64));
    const sides = 3 + Math.floor(r() * 4), rot = r() * Math.PI;
    const step = sides >= 5 ? 2 : 1;   // a star for five or six points, else a plain figure
    strokes.push(Array.from({ length: sides + 1 }, (_, i) => { const a = rot + i * Math.PI * 2 * step / sides; return [cx + Math.cos(a) * 24, cy + Math.sin(a) * 24]; }));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + rot; strokes.push([[cx + Math.cos(a) * 31, cy + Math.sin(a) * 31], [cx + Math.cos(a) * 37, cy + Math.sin(a) * 37]]); }
    strokes.push(circ(40, -Math.PI / 2 + .35, Math.PI * 1.5 - .35, 50));
    const total = strokes.reduce((n, s) => n + s.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - s[i][0], p[1] - s[i][1]), 0), 0);
    return play({ k: o.k || 1, dur: 2.2,
      frame(t, O) {
        const flare = t >= 1.35 && t < 1.35 + 3 / FPS, fade = t > 1.7 ? fr(t) % 2 : 0;
        if (fade) return;
        let left = Math.floor(clamp((t - .05) / 1.25, 0, 1) * total * 8) / 8, head = null;
        const ink = flare ? '#f6e6f8' : '#c48ad4';
        for (const s of strokes) for (let i = 1; i < s.length && left > 0; i++) {
          const [x0, y0] = s[i - 1], [x1, y1] = s[i], l = Math.hypot(x1 - x0, y1 - y0), f = Math.min(1, left / l), xe = lerp(x0, x1, f), ye = lerp(y0, y1, f);
          O.line(x0 + 1, y0 + 1, xe + 1, ye + 1, C('#3a1a48')); O.line(x0, y0, xe, ye, C(ink)); O.line(x0 + 1, y0, xe + 1, ye, C(ink));
          left -= l; head = [xe, ye];
        }
        if (head && t < 1.3) O.rect(head[0] - 2, head[1] - 2, 4, 4, C('#f6e6f8'));
        const fs = t - 1.35;
        if (fs >= 0 && fs < .5) ring(O, cx, cy, 42 + fs * 100, C('#c48ad4'), .85 - fs * 1.4, 1);
      } });
  }
  // A pact is sealed: a wax seal comes down beside the line that says so, the pact's sign pressed in it, the wax
  // spreads and spatters and cools darker. o: { el, icon (an <img> of the pact's sign), k }.
  function seal(o) {
    const S = spotOf(o.el), cx = Math.round(Math.min(overlay().W - 30, S.x + S.w / 2 + 26)), cy = Math.round(S.y), RAD = 17, r = rng(41);
    const lobes = Array.from({ length: 7 }, () => [r() * 6.28, 2 + r() * 3]), drops = Array.from({ length: 12 }, () => [r() * 6.28, 22 + r() * 14, r() < .4 ? 3 : 2]);
    const icon = o.icon && pixelsOf(o.icon), SG = 18, sign = [];
    if (icon) {
      let x0 = icon.w, y0 = icon.h, x1 = 0, y1 = 0;
      for (let j = 0; j < icon.h; j++) for (let i = 0; i < icon.w; i++) if (icon.d[(j * icon.w + i) * 4 + 3] > 128) { x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j); }
      for (let j = 0; j < SG; j++) for (let i = 0; i < SG; i++) { const sx = x0 + Math.floor(i * (x1 - x0 + 1) / SG), sy = y0 + Math.floor(j * (y1 - y0 + 1) / SG), k = (sy * icon.w + sx) * 4; sign.push(icon.d[k + 3] > 128 ? (icon.d[k] * .3 + icon.d[k + 1] * .55 + icon.d[k + 2] * .15) / 255 : -1); }
    }
    const at = (i, j) => i < 0 || j < 0 || i >= SG || j >= SG || !sign.length ? -1 : sign[j * SG + i];
    const HOT = { hi: '#f6a07a', body: '#e0603c', lo: '#b8323a', dark: '#6a1a22' }, SET = { hi: '#d4705a', body: '#b8323a', lo: '#8a242c', dark: '#4e1218' };
    return play({ k: o.k || 1, dur: 2.2,
      frame(t, O) {
        const s = t - .1;
        if (s < 0 || (t > 1.9 && fr(t) % 2)) return;
        const k = fr(s), sc = [2.0, 1.7, 1.4, 1.18, 1.05, 1][Math.min(5, k)], dy = [-70, -46, -26, -12, -4, 0][Math.min(5, k)], land = k >= 5;
        const W = s > 1.0 ? SET : HOT, rad = RAD * sc, spread = land ? Math.min(1, (k - 5) / 4) : 0, ext = Math.ceil(rad + 8);
        for (let y = -ext; y <= ext; y++) for (let x = -ext; x <= ext; x++) {
          const a = Math.atan2(y, x), d = Math.hypot(x, y);
          let lim = rad; if (land) for (const [la, lr] of lobes) lim = Math.max(lim, rad + spread * lr * Math.max(0, Math.cos(a - la)) ** 8);
          if (d > lim) continue;
          const diag = (x + y) / Math.max(1, d);
          let c = W.body;
          if (d > lim - 1.5) c = W.dark;
          else if (d > lim - 3.5) c = diag < -.3 ? W.hi : diag > .3 ? W.lo : W.body;
          else if (land && Math.abs(d - (RAD - 3)) < .8) c = diag < 0 ? W.lo : W.hi;
          O.px(cx + x, cy + dy + y, C(c));
        }
        if (land) for (let j = 0; j < SG; j++) for (let i = 0; i < SG; i++) { const v = at(i, j); if (v < 0) continue; const ul = at(i - 1, j) < 0 || at(i, j - 1) < 0; O.px(cx - SG / 2 + i, cy - SG / 2 + j, C(ul ? W.dark : v > .55 ? W.hi : v > .3 ? W.body : W.lo)); }
        if (land) for (const [a, d, sz] of drops) { const q = Math.min(1, (s - 5 / FPS) * 7); if (q > 0) O.rect(cx + Math.cos(a) * d * q, cy + Math.sin(a) * d * q * .8, sz, sz, C(W.lo)); }
        if (k === 5 || k === 6) for (let i = 0; i < 4; i++) star(O, cx + [-1, 1, -1, 1][i] * (rad + 5), cy + [-1, -1, 1, 1][i] * (rad + 3), k === 5 ? 4 : 2, C('#fff6e0'), C(HOT.hi));
      } });
  }
  // A twinkle of brass stars round an element (the wheel settling on an expedition). o: { el, k, n }.
  function twinkle(o) {
    const S = spotOf(o.el), n = o.n || 4;
    return play({ k: o.k || 1, dur: 7 / FPS,
      frame(t, O) { const k = fr(t); for (let i = 0; i < n; i++) star(O, S.x + [-1, 1, -1, 1][i % 4] * (S.w / 2 + 6 + (i >> 2) * 6), S.y + [-4, -4, 4, 4][i % 4], [1, 2, 3, 4, 3, 2, 1][k] || 1, C('#e3b236'), C('#fff6e0')); } });
  }

  FD.FX = {
    FPS, play, skip, busy, overlay, stains, addStain, drawStains,
    kill, trap, crumble, blow, flash, deal, meter, develop, beam, brackets, trail, wake, defeat, walk, descent, promote, mutate, sigil, seal, twinkle,
    lib: { raster, col, C, rng, gauss, hash, fr, seq, clamp, lerp, star, blowStar, ring, chevron, splat, spike, splash, makeSplash, pool, drawSprite, rim, pixelsOf, shatterGeo, drawShatter, grainGeo, drawGrains, bloodGeo, drawBlood, FRESH, DRY, MATTER, matterOf, logical, boardPlace },
  };
})(typeof self !== 'undefined' ? self : this);
