/* None of Us May Wake: the marketing banners. The title beside the hooded horror (the face-down piece, e_hidden, the
 * game's mascot) in a stone hallway lit by torches, drawn as pixel art on a logical grid and scaled up whole.
 * tools/banners/index.html shows every format; tools/banners/render.js writes them to marketing/banners/.
 * Nothing here is part of the game. */
(function (root) {
  'use strict';
  const FD = root.FD;
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map(r => r.map(v => (v + 0.5) / 16));
  const bayer = (x, y) => BAYER[y & 3][x & 3];
  function hash(x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1013904223)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /* The formats: size in screen px, s screen px to a logical pixel, q logical px to a pixel of the title. */
  /* Each format's layout, in fractions of the logical grid: vp the hallway's vanishing point, camX where the eye stands
   * across the hallway, f its lens, q the title's pixel, tag the tagline's lines, title its top left (ty 'mid' to
   * centre the block), m the horror's size, x and feet. */
  const TAG2 = ['HIDDEN PIECES. HIDDEN HORRORS.', 'SIX FLOORS DOWN.'], TAG3 = ['HIDDEN PIECES.', 'HIDDEN HORRORS.', 'SIX FLOORS DOWN.'];
  const FORMATS = [
    { id: 'header-1500x500', w: 1500, h: 500, s: 4, use: 'X (Twitter) header, itch.io page banner',
      vp: [0.66, 0.44], camX: -0.35, f: 0.62, q: 3, tag: TAG2, title: [0.06, 'mid'], m: 72, mx: 0.73, feet: 0.93 },
    { id: 'social-1200x630', w: 1200, h: 630, s: 4, use: 'link preview (Open Graph), Facebook, Bluesky, Reddit',
      vp: [0.66, 0.45], camX: -0.35, f: 0.6, q: 2, tag: TAG2, title: [0.06, 'mid'], m: 96, mx: 0.74, feet: 0.94 },
    { id: 'capsule-920x430', w: 920, h: 430, s: 4, use: 'store header capsule',
      vp: [0.72, 0.44], camX: -0.4, f: 0.62, q: 2, tag: TAG3, title: [0.045, 'mid'], m: 72, mx: 0.8, feet: 0.94 },
    { id: 'wide-1920x1080', w: 1920, h: 1080, s: 6, use: 'video thumbnail, trailer card, desktop wallpaper',
      vp: [0.66, 0.45], camX: -0.35, f: 0.6, q: 3, tag: TAG2, title: [0.06, 'mid'], m: 96, mx: 0.76, feet: 0.94 },
    { id: 'cover-630x500', w: 630, h: 500, s: 4, use: 'itch.io cover',
      vp: [0.58, 0.55], camX: -0.2, f: 0.6, q: 2, tag: [], title: [0.06, 0.07], m: 72, mx: 0.7, feet: 0.96 },
    { id: 'square-1080x1080', w: 1080, h: 1080, s: 6, use: 'Instagram, Discord, Mastodon',
      vp: [0.58, 0.56], camX: -0.2, f: 0.6, q: 2, tag: TAG3, title: [0.08, 0.07], m: 96, mx: 0.66, feet: 0.95 },
  ];

  /* The world: eye at y 0, the floor below, the vault above, the hallway's walls at x = ±HW. */
  const EYE = 1.55, CEIL = 2.35, HW = 1.9, BAY = 3.2, PIER = 0.55, BRICK_L = 0.62, BRICK_H = 0.27, FLAG = 0.8, END = 30;

  // Light: a ramp from the dark's cool violet to the torches' warm white, as multipliers of a material's colour.
  const RAMP = (() => {
    const out = [], n = 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n, warm = Math.min(1, Math.max(0, (t - 0.12) / 0.6));
      const cool = [0.55, 0.5, 0.78], hot = [1.55, 1.08, 0.62];
      const b = 0.06 + t * 1.25;
      out.push(cool.map((c, k) => b * (c + (hot[k] - c) * warm)));
    }
    return out;
  })();

  const MAT = {
    brick: ['#5d5568', '#544c60', '#665d70', '#4d465a'].map(hex),
    pier: ['#6c6478', '#625a6f'].map(hex),
    plinth: ['#3f3a4a', '#38333f'].map(hex),
    flagA: ['#58505f', '#524a59'].map(hex),
    flagB: ['#3e3846', '#38323f'].map(hex),
    vault: ['#3a3444', '#34303e'].map(hex),
    rib: ['#5a5266'].map(hex),
    mortar: hex('#18151f'),
  };

  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* The hooded horror, three times as large: the sprite's own pixels scaled by Scale3x (no outline), then outlined, its
   * eyes kindled and its edges caught by the torchlight. */
  function scale3x(px, w, h) {
    const W = w * 3, H = h * 3, out = Array.from({ length: H }, () => Array(W).fill(null));
    const at = (y, x) => (y < 0 || y >= h || x < 0 || x >= w) ? null : px[y][x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const A = at(y - 1, x - 1), B = at(y - 1, x), C = at(y - 1, x + 1), D = at(y, x - 1), E = at(y, x), F = at(y, x + 1);
      const G = at(y + 1, x - 1), Hh = at(y + 1, x), I = at(y + 1, x + 1);
      let e;
      if (B !== Hh && D !== F) {
        e = [
          D === B ? D : E,
          (D === B && E !== C) || (B === F && E !== A) ? B : E,
          B === F ? F : E,
          (D === B && E !== G) || (D === Hh && E !== A) ? D : E,
          E,
          (B === F && E !== I) || (Hh === F && E !== C) ? F : E,
          D === Hh ? D : E,
          (D === Hh && E !== I) || (Hh === F && E !== G) ? Hh : E,
          Hh === F ? F : E,
        ];
      } else e = [E, E, E, E, E, E, E, E, E];
      for (let k = 0; k < 9; k++) out[y * 3 + (k / 3 | 0)][x * 3 + k % 3] = e[k];
    }
    return { px: out, w: W, h: H };
  }
  function scale2x(px, w, h) {
    const out = Array.from({ length: h * 2 }, () => Array(w * 2).fill(null));
    const at = (y, x) => (y < 0 || y >= h || x < 0 || x >= w) ? null : px[y][x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const B = at(y - 1, x), D = at(y, x - 1), E = at(y, x), F = at(y, x + 1), Hh = at(y + 1, x);
      let e0 = E, e1 = E, e2 = E, e3 = E;
      if (B !== Hh && D !== F) { e0 = D === B ? D : E; e1 = B === F ? F : E; e2 = D === Hh ? D : E; e3 = Hh === F ? F : E; }
      out[y * 2][x * 2] = e0; out[y * 2][x * 2 + 1] = e1; out[y * 2 + 1][x * 2] = e2; out[y * 2 + 1][x * 2 + 1] = e3;
    }
    return { px: out, w: w * 2, h: h * 2 };
  }

  function mascot(size, light) {
    const def = FD.SpriteData.e_hidden;
    const base = def.rows.map(r => [...r].map(ch => ch === '.' ? null : ch));
    let big = size === 72 ? scale3x(base, 24, 24) : size === 96 ? (() => { const a = scale2x(base, 24, 24); return scale2x(a.px, a.w, a.h); })()
      : scale2x(base, 24, 24);
    const { w, h } = big, px = big.px, k = w / 24;
    const pal = Object.assign({}, def.pal, { E: '#8fc26a' });
    const col = Array.from({ length: h }, () => Array(w).fill(null));
    const filled = (y, x) => y >= 0 && y < h && x >= 0 && x < w && px[y][x];
    // The eyes: a hot core in each, the green spilling a pixel into the dark of the hood.
    const eyeCells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y][x] === 'E') eyeCells.push([y, x]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = px[y][x];
      if (!ch) continue;
      let c = pal[ch];
      // Folds: a pixel of the cloak's shadow dithered in along its creases (the sprite's own 'c' and 'a' lines).
      if (ch === 'b' && (px[y][x + 1] === 'a' || (filled(y, x + 2) && px[y][x + 2] === 'a')) && bayer(x, y) < 0.5) c = pal.a;
      if (ch === 'b' && px[y][x - 1] === 'c' && bayer(x, y) < 0.25) c = '#34293f';
      if (ch === 'v') {
        let near = 99;
        for (const [ey, ex] of eyeCells) near = Math.min(near, Math.max(Math.abs(ey - y), Math.abs(ex - x)));
        if (near <= 1) c = '#2f4a2a';
        else if (near <= Math.max(2, k - 1) && bayer(x, y) < 0.5) c = '#1f2c1d';
      }
      if (ch === 'E') {
        const ey = eyeCells.filter(([yy, xx]) => Math.abs(yy - y) <= 1 && Math.abs(xx - x) <= 1).length;
        c = ey >= 9 || (k === 2 && y % 2 === 0 && x % 2 === 0) ? '#e4ffb8' : '#a6dc78';
      }
      col[y][x] = c;
    }
    // Torchlight on the rims (both sides; light.l and light.r from 0 to 1), on the hood and shoulders more than the mist.
    const warmL = ['#7a5146', '#a86b46', '#d08a4a'], warmR = ['#6a4848', '#94603f', '#c07a42'];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = px[y][x];
      if (!ch || ch === 'E' || ch === 'v' || ch === 'f') continue;
      const up = 1 - y / h;
      if (!filled(y, x - 1) && light.l > 0) { const lv = Math.min(2, Math.floor(light.l * (0.6 + up) * 2.2)); if (lv >= 0) col[y][x] = warmL[lv]; }
      else if (!filled(y, x - 2) && light.l > 0.45 && bayer(x, y) < light.l * up * 0.9) col[y][x] = warmL[0];
      if (!filled(y, x + 1) && light.r > 0) { const lv = Math.min(2, Math.floor(light.r * (0.6 + up) * 2.2)); if (lv >= 0) col[y][x] = warmR[lv]; }
      else if (!filled(y, x + 2) && light.r > 0.45 && bayer(x, y) < light.r * up * 0.9) col[y][x] = warmR[0];
    }
    // A pixel of outline all round, at the new size.
    const out = Array.from({ length: h + 2 }, () => Array(w + 2).fill(null));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y + 1][x + 1] = col[y][x];
    for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) {
      if (out[y][x]) continue;
      const n = (yy, xx) => yy >= 0 && yy < h + 2 && xx >= 0 && xx < w + 2 && out[yy][xx] && out[yy][xx] !== '#07060b';
      if (n(y - 1, x) || n(y + 1, x) || n(y, x - 1) || n(y, x + 1)) out[y][x] = '#07060b';
    }
    return { px: out, w: w + 2, h: h + 2 };
  }

  /* The title and the line under it, in the game's lettering, set on the logical grid (Silkscreen is exact at 8 px). */
  function textMask(str, weight, q) {
    const size = 8 * q, c = makeCanvas(Math.ceil(str.length * 9 * q) + 8, 10 * q + 4), x = c.getContext('2d');
    x.font = `${weight} ${size}px Silkscreen`; x.textBaseline = 'top'; x.fillStyle = '#fff';
    x.fillText(str, 2, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    const m = [];
    for (let y = 0; y < c.height; y++) { m.push([]); for (let xx = 0; xx < c.width; xx++) { const on = d[(y * c.width + xx) * 4 + 3] > 127; m[y].push(on); if (on) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } }
    if (x1 < 0) return { w: 0, h: 0, at: () => false };
    return { w: x1 - x0 + 1, h: y1 - y0 + 1, at: (y, xx) => !!(m[y + y0] && m[y + y0][xx + x0]) };
  }

  /* One banner. f: the format. Returns a canvas at its full size. */
  function render(f) {
    const s = f.s, Lw = Math.ceil(f.w / s), Lh = Math.ceil(f.h / s), q = f.q;
    const L = { vx: Math.round(Lw * f.vp[0]), vy: Math.round(Lh * f.vp[1]), camX: f.camX, f: Lh * f.f };
    const mSize = f.m, mFeet = Math.round(Lh * f.feet), mX = Math.round(Lw * f.mx);

    const img = new Array(Lw * Lh);
    const ids = new Int32Array(Lw * Lh), zbuf = new Float32Array(Lw * Lh);
    const lights = [];
    // Torches on both walls, a bay apart, between the piers; the near ones kept off the title's side.
    for (let k = 0; k < 9; k++) {
      const z = 2.2 + k * BAY;
      if (z > END - 2) break;
      lights.push({ x: -HW + 0.28, y: 0.62, z: z + BAY / 2 - 0.15, side: -1, i: 1 });
      lights.push({ x: HW - 0.28, y: 0.62, z: z + BAY / 2 + 0.15, side: 1, i: 1 });
    }
    const lightAt = (X, Y, Z) => {
      let s2 = 0;
      for (const t of lights) {
        const d2 = (X - t.x) ** 2 + (Y - t.y) ** 2 + (Z - t.z) ** 2;
        s2 += t.i / (1 + d2 * 1.2) ** 1.4;
      }
      return s2;
    };

    // The hallway: one ray per logical pixel.
    for (let py = 0; py < Lh; py++) for (let px = 0; px < Lw; px++) {
      const dx = (px + 0.5 - L.vx) / L.f, dy = -(py + 0.5 - L.vy) / L.f;
      let t = 1e9, surf = 'void';
      if (dx < 0) { const tt = (-HW - L.camX) / dx; if (tt < t) { t = tt; surf = 'wallL'; } }
      if (dx > 0) { const tt = (HW - L.camX) / dx; if (tt < t) { t = tt; surf = 'wallR'; } }
      if (dy < 0) { const tt = -EYE / dy; if (tt < t) { t = tt; surf = 'floor'; } }
      if (dy > 0) { const tt = CEIL / dy; if (tt < t) { t = tt; surf = 'vault'; } }
      const Z = t, X = L.camX + dx * Z, Y = dy * Z;
      const i = py * Lw + px;
      zbuf[i] = Z;
      if (Z > END || surf === 'void') { ids[i] = -1; img[i] = { mat: null, Z, X, Y, surf: 'void' }; continue; }
      let mat, id, v = 0;
      const bay = ((Z % BAY) + BAY) % BAY, inPier = bay < PIER, bayN = Math.floor(Z / BAY);
      if (surf === 'wallL' || surf === 'wallR') {
        const h = Y + EYE;
        if (inPier) {
          const row = Math.floor(h / (BRICK_H * 2));
          mat = 'pier'; id = 100000 + bayN * 100 + row; v = row + bayN;
        } else if (h < 0.32) { mat = 'plinth'; id = 200000 + bayN; v = bayN; }
        else {
          const row = Math.floor(h / BRICK_H), off = row % 2 ? BRICK_L / 2 : 0, colN = Math.floor((Z + off) / BRICK_L);
          mat = 'brick'; id = (surf === 'wallL' ? 1 : 2) * 1000000 + row * 997 + colN; v = Math.floor(hash(row, colN, 5) * 4);
        }
        if (surf === 'wallR') id += 5000000;
      } else if (surf === 'floor') {
        const ix = Math.floor((X + HW) / FLAG), iz = Math.floor(Z / FLAG);
        mat = (ix + iz) % 2 ? 'flagB' : 'flagA'; id = 7000000 + ix * 1000 + iz; v = Math.floor(hash(ix, iz, 9) * 2);
      } else {
        mat = inPier ? 'rib' : 'vault'; id = inPier ? 8000000 + bayN : 8500000 + Math.floor(Z / 0.9) * 10 + Math.floor((X + HW) / 0.9); v = 0;
      }
      ids[i] = id;
      img[i] = { mat, v, Z, X, Y, surf, small: L.f * BRICK_H / Z < 1.6 };
    }
    // Colour: a material lit by the torches and the dark, banded and dithered; mortar where one stone meets the next.
    const out = new Uint8ClampedArray(Lw * Lh * 4);
    const put = (x, y, rgb) => { if (x < 0 || y < 0 || x >= Lw || y >= Lh) return; const k = (y * Lw + x) * 4; out[k] = rgb[0]; out[k + 1] = rgb[1]; out[k + 2] = rgb[2]; out[k + 3] = 255; };
    const VOID = hex('#030206');
    for (let py = 0; py < Lh; py++) for (let px = 0; px < Lw; px++) {
      const i = py * Lw + px, c = img[i];
      if (!c.mat) { put(px, py, VOID); continue; }
      const fog = Math.exp(-c.Z / 11) * Math.min(1, (END - c.Z) / 7);
      let S = (0.08 + lightAt(c.X, c.Y, c.Z) * 1.3) * fog;
      // Each stone a touch apart, and a crack or two.
      const n = hash(px, py, 3);
      if (n < 0.06) S *= 0.78;
      const lvl = Math.max(0, Math.min(RAMP.length - 1, Math.floor(S * (RAMP.length - 1) + bayer(px, py))));
      const mortar = !c.small && ((px > 0 && ids[i - 1] !== ids[i] && img[i - 1].mat) || (py > 0 && ids[i - Lw] !== ids[i] && img[i - Lw].mat));
      const base = mortar ? MAT.mortar : MAT[c.mat][c.v % MAT[c.mat].length];
      const m = RAMP[lvl];
      put(px, py, base.map((b, k) => Math.round(Math.min(255, b * m[k]))));
    }

    // The title: cream lettering with a pixel of black round it and its shadow under, as on the title screen.
    const ink = hex('#ece3c8'), black = hex('#000000'), outline = hex('#07060b'), muted = hex('#bdb49c'), signal = hex('#e3b236');
    const lines = [textMask('NONE OF US', 700, q), textMask('MAY WAKE', 700, q)];
    const lead = 8 * q;
    const tagQ = Math.max(1, Math.round(q / 3));
    const tags = f.tag.map(t => textMask(t, 400, tagQ));
    const tagLead = 9 * tagQ;
    const blockH = lead + lines[1].h + (tags.length ? 6 * tagQ + tagLead * (tags.length - 1) + tags[0].h : 0);
    const tx0 = Math.round(Lw * f.title[0]);
    const ty0 = f.title[1] === 'mid' ? Math.round((Lh - blockH) * 0.42) : Math.round(Lh * f.title[1]);
    const mask = new Uint8Array(Lw * Lh);
    const stamp = (m, x0, y0, val) => { for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.at(y, x)) { const X = x0 + x, Y = y0 + y; if (X >= 0 && Y >= 0 && X < Lw && Y < Lh) mask[Y * Lw + X] = val; } };
    stamp(lines[0], tx0, ty0, 1);
    stamp(lines[1], tx0, ty0 + lead, 1);
    const tagY = ty0 + lead + lines[1].h + 6 * tagQ;
    tags.forEach((t, k) => stamp(t, tx0, tagY + k * tagLead, k === tags.length - 1 ? 3 : 2));
    // The lettering's box: no torch is drawn under it (its light still falls there).
    let bx0 = Lw, by0 = Lh, bx1 = -1, by1 = -1;
    for (let y = 0; y < Lh; y++) for (let x = 0; x < Lw; x++) if (mask[y * Lw + x]) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
    const underTitle = (x0, y0, x1, y1) => x1 >= bx0 - 3 && x0 <= bx1 + 3 && y1 >= by0 - 3 && y0 <= by1 + 3;
    // Nothing small (a spark, a far eye) lands within two pixels of the lettering.
    const clear = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < Lw && Y < Lh && mask[Y * Lw + X]) return false; } return true; };
    // Things standing in the hallway, far to near: the torches, the horror, eyes in the dark.
    const things = [];
    for (const t of lights) things.push({ z: t.z, draw: () => drawTorch(t) });
    const proj = (X, Y, Z) => [L.vx + L.f * (X - L.camX) / Z, L.vy - L.f * Y / Z];
    function drawTorch(t) {
      const k = L.f / t.z;
      if (k < 2.2) return;
      const [bx, by] = proj(t.x - t.side * 0.0, 0.18, t.z);
      const [tx, ty] = proj(t.x - t.side * 0.0, 0.62, t.z);
      if (underTitle(tx - k * 0.3, ty - k * 0.9, tx + k * 0.3, by + k * 0.3)) return;
      // The iron bracket on the wall and its stem.
      const bw = Math.max(1, Math.round(k * 0.09)), bh = Math.max(2, Math.round(k * 0.3));
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) put(Math.round(bx) - (bw >> 1) + x, Math.round(by) + y - (bh >> 1), y === 0 ? hex('#4b4559') : hex('#1c1927'));
      const sh = Math.max(2, Math.round(by - ty)), sw = Math.max(1, Math.round(k * 0.07));
      for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
        const lit = x === 0 && sw > 1;
        put(Math.round(tx) - (sw >> 1) + x, Math.round(ty) + y, lit ? hex('#d8b77d') : y < 2 ? hex('#3d3750') : hex('#79543c'));
      }
      // The cup.
      const cw = Math.max(2, Math.round(k * 0.17)), ch = Math.max(1, Math.round(k * 0.07));
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) put(Math.round(tx) - (cw >> 1) + x, Math.round(ty) - y, y === ch - 1 ? hex('#5f5870') : hex('#2a2636'));
      // The flame: a teardrop, white at the heart, its tip licking aside.
      const fh = Math.max(2, Math.round(k * 0.42)), fw = Math.max(1, Math.round(k * 0.2));
      const fx0 = Math.round(tx), fy1 = Math.round(ty) - ch;
      const ph = hash(Math.round(t.z * 10), t.side, 77) * 6.28;
      for (let y = 0; y < fh; y++) {
        const ny = y / fh;                        // 0 at the tip, 1 at the base
        const r = (ny < 0.62 ? Math.pow(ny / 0.62, 0.8) : Math.sqrt(Math.max(0, 1 - ((ny - 0.62) / 0.38) ** 2) * 0.75 + 0.25)) * fw / 2 + 0.35;
        const wob = Math.sin(ny * 5 + ph) * (1 - ny) * fw * 0.32;
        for (let x = -fw; x <= fw; x++) {
          const dxw = Math.abs(x - wob);
          if (dxw > r) continue;
          const heat = (1 - dxw / (r + 0.01)) * (0.35 + ny * 0.8);
          const c = heat > 0.62 ? '#fff1b8' : heat > 0.38 ? '#f6c859' : heat > 0.18 ? '#f2a93b' : ny < 0.3 ? '#b8471f' : '#e98b39';
          put(fx0 + x, fy1 - fh + y, hex(c));
        }
      }
      // Sparks over the nearer flames.
      if (k > 9) for (let e = 0; e < 3; e++) {
        const h1 = hash(Math.round(t.z * 7), e, 31), h2 = hash(e, Math.round(t.z * 13), 41);
        const sx = fx0 + Math.round((h1 - 0.5) * fw * 3), sy = fy1 - fh - 2 - Math.round(h2 * k * 0.5);
        if (clear(sx, sy)) put(sx, sy, hex(h1 > 0.5 ? '#f2a93b' : '#e98b39'));
      }
    }
    // The horror: where its feet meet the floor sets its depth, for the order things are drawn in and its light.
    const mZ = EYE * L.f / (mFeet - L.vy);
    const mXw = L.camX + (mX - L.vx) * mZ / L.f;
    const nearSide = side => Math.min(1, lights.filter(t => t.side === side).reduce((a, t) => a + 1 / (1 + ((t.z - mZ) ** 2 + (t.x - mXw) ** 2) * 0.35), 0) * 1.3);
    const fig = mascot(mSize, { l: nearSide(-1), r: nearSide(1) });
    things.push({ z: mZ, draw: () => {
      const x0 = mX - (fig.w >> 1), y0 = mFeet - fig.h + Math.round(fig.h * 0.04);
      // Its shadow on the flags: a dithered pool.
      const rw = fig.w * 0.62, rh = Math.max(2, fig.h * 0.06);
      for (let y = -Math.ceil(rh); y <= Math.ceil(rh); y++) for (let x = -Math.ceil(rw); x <= Math.ceil(rw); x++) {
        const d = (x / rw) ** 2 + (y / rh) ** 2;
        if (d > 1) continue;
        const X = mX + x, Y = mFeet - Math.round(fig.h * 0.03) + y;
        if (X < 0 || Y < 0 || X >= Lw || Y >= Lh) continue;
        if (d < 0.55 || bayer(X, Y) < 0.5) { const k2 = (Y * Lw + X) * 4; out[k2] = out[k2] * 0.35; out[k2 + 1] = out[k2 + 1] * 0.32; out[k2 + 2] = out[k2 + 2] * 0.42; }
      }
      for (let y = 0; y < fig.h; y++) for (let x = 0; x < fig.w; x++) if (fig.px[y][x]) put(x0 + x, y0 + y, hex(fig.px[y][x]));
    } });
    // Others of its kind, far down the hall where the light gives out: only their eyes.
    const eyes = [];
    const deep = [[0.18, 0.12], [-0.55, 0.05], [0.7, 0.1], [-0.15, 0.22]];
    for (let e = 0; e < deep.length; e++) {
      const Z = END - 3 - e * 1.6, [X, Y] = deep[e];
      const [ex, ey] = proj(L.camX + X * HW, -EYE + 1.25 + Y, Z);
      eyes.push([Math.round(ex), Math.round(ey)]);
    }
    for (const [ex, ey] of eyes) {
      const i = ey * Lw + ex;
      if (ex < 1 || ex >= Lw - 2 || ey < 0 || ey >= Lh || img[i] && img[i].mat || img[i + 2] && img[i + 2].mat || !clear(ex + 1, ey)) continue;
      if (Math.abs(ex + 1 - mX) < (fig.w >> 1) + 4 && ey > mFeet - fig.h - 4) continue;   // not peering round the horror
      put(ex, ey, hex('#8fc26a')); put(ex + 2, ey, hex('#8fc26a'));
    }
    things.sort((a, b) => b.z - a.z).forEach(t => t.draw());

    // Shadow (down and right by a pixel of the lettering), then the outline, then the letters.
    const sh = Math.max(1, Math.round(q * 0.75));
    const isText = (x, y) => x >= 0 && y >= 0 && x < Lw && y < Lh && mask[y * Lw + x] > 0;
    for (let y = 0; y < Lh; y++) for (let x = 0; x < Lw; x++) {
      if (mask[y * Lw + x]) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (isText(x + dx, y + dy)) { near = true; break; }
      let shadow = false;
      for (let d = 1; d <= sh + 1 && !shadow; d++) for (let dy = -1; dy <= 1 && !shadow; dy++) for (let dx = -1; dx <= 1; dx++) if (isText(x - d + dx, y - d + dy)) { shadow = true; break; }
      if (near) put(x, y, outline); else if (shadow) put(x, y, black);
    }
    for (let y = 0; y < Lh; y++) for (let x = 0; x < Lw; x++) {
      const m = mask[y * Lw + x];
      if (m === 1) put(x, y, ink); else if (m === 2) put(x, y, muted); else if (m === 3) put(x, y, signal);
    }

    // Up to full size, a logical pixel to s screen px, cropped to the format.
    const small = makeCanvas(Lw, Lh);
    small.getContext('2d').putImageData(new ImageData(out, Lw, Lh), 0, 0);
    const big = makeCanvas(f.w, f.h), bx = big.getContext('2d');
    bx.imageSmoothingEnabled = false;
    bx.drawImage(small, 0, 0, Lw * s, Lh * s);
    return big;
  }

  root.Banners = { FORMATS, render };
})(typeof self !== 'undefined' ? self : this);
