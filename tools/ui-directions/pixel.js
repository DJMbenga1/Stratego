/* UI directions prototype: a small pixel-art kit for drawing each direction's interface art.
 * Everything is drawn at one logical pixel = U (2) CSS pixels, lit from the top left, and handed to CSS as
 * nine-slice border-images and repeating textures (the same rules js/skin.js follows in the game). */
(function (root) {
  'use strict';
  const U = 2;
  const grid = (w, h) => ({ w, h, px: new Array(w * h).fill(null) });
  const put = (g, x, y, c) => { if (c && x >= 0 && y >= 0 && x < g.w && y < g.h) g.px[y * g.w + x] = c; };
  const get = (g, x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h) ? null : g.px[y * g.w + x];
  const clear = (g, x, y) => { if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.px[y * g.w + x] = null; };
  function hash(a, b, c) {
    let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul((c | 0) + 7, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const mod = (a, n) => ((a % n) + n) % n;
  function url(g) {
    const c = document.createElement('canvas');
    c.width = g.w; c.height = g.h;
    const ctx = c.getContext('2d');
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const v = g.px[y * g.w + x];
      if (!v) continue;
      ctx.fillStyle = v; ctx.fillRect(x, y, 1, 1);
    }
    return c.toDataURL('image/png');
  }
  function rect(g, x0, y0, w, h, c) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(g, x, y, c); }
  // Stamp pixel rows: each char looked up in pal; '.' empty. flipX/flipY mirror.
  function stamp(g, rows, pal, ox, oy, fx, fy) {
    const h = rows.length, w = rows[0].length;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = rows[fy ? h - 1 - y : y][fx ? w - 1 - x : x];
      if (ch && ch !== '.' && pal[ch]) put(g, ox + x, oy + y, pal[ch]);
    }
  }

  /* frame(): a nine-slice frame. t r b l: slice widths; e: the edge tile's length; sides: outside-in colour lists
   * (entries may be fn(along, depth) for patterned edges); fill: colour, fn(x, y), or null; corner(g, W, H): drawn
   * over the corners (ornaments). Returns { url, t, r, b, l, fill }. */
  function frame(spec) {
    const { t, r, b, l } = spec, e = spec.e || 8;
    const W = l + e + r, H = t + e + b, g = grid(W, H), P = spec.sides;
    const PRI = { bottom: 0, right: 1, top: 2, left: 3 };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const cand = [];
      if (y < t) cand.push(['top', y]);
      if (H - 1 - y < b) cand.push(['bottom', H - 1 - y]);
      if (x < l) cand.push(['left', x]);
      if (W - 1 - x < r) cand.push(['right', W - 1 - x]);
      if (!cand.length) {
        const f = spec.fill;
        put(g, x, y, typeof f === 'function' ? f(mod(x - l, e), mod(y - t, e)) : f || null);
        continue;
      }
      cand.sort((p, q) => p[1] - q[1] || PRI[p[0]] - PRI[q[0]]);
      const [side, d] = cand[0], prof = P[side];
      const v = prof[d];
      const along = side === 'top' || side === 'bottom' ? mod(x - l, e) : mod(y - t, e);
      put(g, x, y, typeof v === 'function' ? v(along, d, x, y) : v);
    }
    if (spec.corner) spec.corner(g, W, H);
    return { url: url(g), t, r, b, l, fill: !!spec.fill };
  }
  // A material bevel: outline, then light on the top/left and dark on the bottom/right, then the inner ring.
  function bevel(m, depth = 3, opts = {}) {
    const o = m.o;
    const lit = [m.h, m.l, m.m, m.m, m.m, m.m].slice(0, depth - 1);
    const lit2 = [m.l, m.m, m.m, m.m, m.m, m.m].slice(0, depth - 1);
    const dark = [m.d, m.m, m.m, m.m, m.m, m.m].slice(0, depth - 1);
    const inner = opts.inner ? [opts.inner] : [];
    return {
      top: [o, ...lit, ...inner], left: [o, ...lit2, ...inner],
      bottom: [o, ...dark, ...(opts.innerLit ? [opts.innerLit] : inner)], right: [o, ...dark, ...(opts.innerLit ? [opts.innerLit] : inner)],
    };
  }
  // CSS for a frame: border-image + border-width.
  function bi(f, rep = 'repeat') {
    return `url(${f.url}) ${f.t} ${f.r} ${f.b} ${f.l}${f.fill ? ' fill' : ''} / ${f.t * U}px ${f.r * U}px ${f.b * U}px ${f.l * U}px / 0 ${rep}`;
  }
  const bw = f => `${f.t * U}px ${f.r * U}px ${f.b * U}px ${f.l * U}px`;
  // A repeating texture: fn(x, y) -> colour over a w x h tile.
  function tex(w, h, fn) {
    const g = grid(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(g, x, y, fn(x, y));
    return { url: url(g), w, h };
  }
  const texCss = t => `url(${t.url}) 0 0 / ${t.w * U}px ${t.h * U}px repeat`;
  // An image (not nine-sliced).
  function img(w, h, draw) { const g = grid(w, h); draw(g); return { url: url(g), w, h }; }
  // Fill a disc / ellipse.
  function ellipse(g, cx, cy, rx, ry, fn) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry, d = dx * dx + dy * dy;
      if (d <= 1) put(g, x, y, typeof fn === 'function' ? fn(x, y, d, dx, dy) : fn);
    }
  }
  // Outline every empty pixel that touches a filled one.
  function outline(g, c) {
    const src = g.px.slice(), at = (x, y) => (x < 0 || y < 0 || x >= g.w || y >= g.h) ? null : src[y * g.w + x];
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) put(g, x, y, c);
  }
  root.PX = { U, grid, put, get, clear, hash, mod, url, rect, stamp, frame, bevel, bi, bw, tex, texCss, img, ellipse, outline };
})(typeof self !== 'undefined' ? self : this);
